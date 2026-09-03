import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type {
  DisputeInvoiceRequest,
  Invoice,
  MarkInvoicePaidRequest,
  RaiseInvoiceRequest,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import {
  applicableBand,
  commissionFor,
  toPaise,
  toRupees,
  type CommissionBand,
} from '../domain/commission';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type InvoiceRow = Prisma.InvoiceGetPayload<{
  include: {
    deal: { include: { property: true; client: true } };
    brokerProfile: { include: { user: true } };
  };
}>;

const INCLUDE = {
  deal: { include: { property: true, client: true } },
  brokerProfile: { include: { user: true } },
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private toDto(invoice: InvoiceRow): Invoice {
    return {
      id: invoice.id,
      number: invoice.number,
      dealId: invoice.dealId,
      propertyTitle: invoice.deal.property.title,
      clientName: invoice.deal.client.fullName,
      brokerName: invoice.brokerProfile.user.fullName,
      slabName: invoice.slabName,
      rateBasisPoints: invoice.rateBasisPoints,
      dealValue: invoice.dealValue.toString(),
      totalCommission: invoice.totalCommission.toString(),
      firmShare: invoice.firmShare.toString(),
      brokerShare: invoice.brokerShare.toString(),
      status: invoice.status,
      issuedAt: invoice.issuedAt.toISOString(),
      dueAt: invoice.dueAt.toISOString(),
      paidAt: invoice.paidAt?.toISOString() ?? null,
      paymentReference: invoice.paymentReference,
      disputeReason: invoice.disputeReason,
    };
  }

  private scopeFor(user: AuthenticatedUser): Prisma.InvoiceWhereInput {
    if (user.role === 'ADMIN') return {};
    if (user.role === 'BROKER' && user.brokerProfileId) {
      return { brokerProfileId: user.brokerProfileId };
    }
    // Owners and clients are not party to brokerage settlement.
    return { id: '00000000-0000-4000-8000-000000000000' };
  }

  async list(user: AuthenticatedUser): Promise<Invoice[]> {
    const invoices = await this.prisma.client.invoice.findMany({
      where: this.scopeFor(user),
      include: INCLUDE,
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
    return invoices.map((invoice) => this.toDto(invoice));
  }

  /**
   * FR-11. Computes from the broker's configured slab and stores the result.
   *
   * Everything about the calculation is recorded — slab name, band rate, both
   * shares — because an invoice is the artefact a commission dispute is argued
   * over, and "recompute it and see" is not an answer once the slab has changed.
   */
  async raise(user: AuthenticatedUser, input: RaiseInvoiceRequest): Promise<Invoice> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Only an administrator raises an invoice');
    }

    const deal = await this.prisma.client.deal.findUnique({
      where: { id: input.dealId },
      include: {
        invoice: true,
        property: true,
        brokerProfile: {
          include: { commissionSlab: { include: { bands: { orderBy: { minValue: 'asc' } } } } },
        },
      },
    });
    if (!deal) throw new NotFoundException(`No deal ${input.dealId}`);
    if (deal.status !== 'COMPLETED') {
      throw new BadRequestException('Commission is only billed once a deal has closed');
    }
    if (deal.invoice) throw new BadRequestException(`Already invoiced as ${deal.invoice.number}`);

    const slab = deal.brokerProfile.commissionSlab;
    if (!slab) {
      throw new BadRequestException(
        `${deal.brokerProfile.id} has no commission slab configured; set one before invoicing`,
      );
    }

    const bands: CommissionBand[] = slab.bands.map((band) => ({
      minValue: toPaise(band.minValue.toString()),
      maxValue: band.maxValue === null ? null : toPaise(band.maxValue.toString()),
      rateBasisPoints: Math.round(Number(band.ratePercent) * 100),
    }));

    const dealValuePaise = toPaise(deal.agreedAmount.toString());
    const band = applicableBand(bands, dealValuePaise);
    if (!band) {
      throw new BadRequestException(
        `Slab "${slab.name}" has no band covering ₹${deal.agreedAmount.toString()}`,
      );
    }

    const split = commissionFor(
      {
        bands,
        firmSharePercent: Number(slab.firmSharePercent),
        brokerSharePercent: Number(slab.brokerSharePercent),
      },
      dealValuePaise,
    );

    // Atomic and race-free; see the invoice_number_sequence migration.
    const rows = await this.prisma.client.$queryRaw<{ nextval: bigint }[]>`
      SELECT nextval('invoice_number_seq')`;
    const sequence = rows[0]?.nextval;
    if (sequence === undefined) {
      throw new BadRequestException('Could not allocate an invoice number');
    }
    const number = `INV-${new Date().getFullYear()}-${String(sequence).padStart(5, '0')}`;

    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + input.dueInDays);

    const invoice = await this.prisma.client.invoice.create({
      data: {
        number,
        dealId: deal.id,
        brokerProfileId: deal.brokerProfileId,
        slabId: slab.id,
        slabName: slab.name,
        rateBasisPoints: band.rateBasisPoints,
        dealValue: deal.agreedAmount,
        totalCommission: new Prisma.Decimal(toRupees(split.total)),
        firmShare: new Prisma.Decimal(toRupees(split.firm)),
        brokerShare: new Prisma.Decimal(toRupees(split.broker)),
        dueAt,
      },
      include: INCLUDE,
    });

    await this.notifications.notify({
      userId: invoice.brokerProfile.userId,
      event: 'PAYMENT_RECORDED',
      title: `Invoice ${invoice.number} raised`,
      body: `Your share is ₹${invoice.brokerShare.toString()} of ₹${invoice.totalCommission.toString()} brokerage.`,
      data: { invoiceId: invoice.id },
    });
    return this.toDto(invoice);
  }

  async markPaid(
    user: AuthenticatedUser,
    id: string,
    input: MarkInvoicePaidRequest,
  ): Promise<Invoice> {
    if (user.role !== 'ADMIN')
      throw new ForbiddenException('Only an administrator records payment');
    const invoice = await this.prisma.client.invoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException(`No invoice ${id}`);
    if (invoice.status === 'PAID') throw new BadRequestException('Already paid');
    if (invoice.status === 'CANCELLED') throw new BadRequestException('This invoice was cancelled');

    const updated = await this.prisma.client.invoice.update({
      where: { id },
      data: { status: 'PAID', paidAt: new Date(), paymentReference: input.paymentReference },
      include: INCLUDE,
    });
    return this.toDto(updated);
  }

  /** FR-11 dispute flagging. Either side of the settlement can raise one. */
  async dispute(
    user: AuthenticatedUser,
    id: string,
    input: DisputeInvoiceRequest,
  ): Promise<Invoice> {
    const invoice = await this.prisma.client.invoice.findFirst({
      where: { AND: [{ id }, this.scopeFor(user)] },
    });
    if (!invoice) throw new NotFoundException(`No invoice ${id}`);
    if (invoice.status === 'PAID') {
      throw new BadRequestException('A paid invoice cannot be disputed here — raise a credit note');
    }

    const updated = await this.prisma.client.invoice.update({
      where: { id },
      data: { status: 'DISPUTED', disputeReason: input.reason },
      include: INCLUDE,
    });
    return this.toDto(updated);
  }
}
