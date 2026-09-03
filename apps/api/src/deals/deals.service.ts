import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type { Deal, GenerateAgreementRequest, RecordDealRequest } from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { escapeHtml, renderTemplate } from '../domain/agreement-template';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type DealRow = Prisma.DealGetPayload<{
  include: {
    property: { include: { owner: true; locality: true } };
    client: true;
    brokerProfile: { include: { user: true } };
    template: true;
    offer: true;
  };
}>;

const INCLUDE = {
  property: { include: { owner: true, locality: true } },
  client: true,
  brokerProfile: { include: { user: true } },
  template: true,
  offer: true,
} satisfies Prisma.DealInclude;

const inr = (value: Prisma.Decimal) =>
  `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

@Injectable()
export class DealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private toDto(deal: DealRow): Deal {
    return {
      id: deal.id,
      propertyId: deal.propertyId,
      propertyTitle: deal.property.title,
      offerId: deal.offerId,
      clientId: deal.clientId,
      clientName: deal.client.fullName,
      brokerName: deal.brokerProfile.user.fullName,
      agreedAmount: deal.agreedAmount.toString(),
      tokenAmount: deal.tokenAmount.toString(),
      tokenPaidAt: deal.tokenPaidAt.toISOString(),
      status: deal.status,
      templateName: deal.template?.name ?? null,
      agreementGeneratedAt: deal.agreementGeneratedAt?.toISOString() ?? null,
      clientAcknowledgedAt: deal.clientAcknowledgedAt?.toISOString() ?? null,
      ownerAcknowledgedAt: deal.ownerAcknowledgedAt?.toISOString() ?? null,
      closedAt: deal.closedAt?.toISOString() ?? null,
      createdAt: deal.createdAt.toISOString(),
    };
  }

  private scopeFor(user: AuthenticatedUser): Prisma.DealWhereInput {
    if (user.role === 'ADMIN') return {};
    if (user.role === 'CLIENT') return { clientId: user.id };
    if (user.role === 'OWNER') return { property: { ownerId: user.id } };
    if (user.role === 'BROKER' && user.brokerProfileId) {
      return { brokerProfileId: user.brokerProfileId };
    }
    return { id: '00000000-0000-4000-8000-000000000000' };
  }

  async list(user: AuthenticatedUser): Promise<Deal[]> {
    const deals = await this.prisma.client.deal.findMany({
      where: this.scopeFor(user),
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return deals.map((deal) => this.toDto(deal));
  }

  /** FR-10: recording the token amount is what turns an accepted offer into a deal. */
  async record(user: AuthenticatedUser, input: RecordDealRequest): Promise<Deal> {
    if (user.role !== 'BROKER' && user.role !== 'ADMIN') {
      throw new ForbiddenException('Only the broker or an administrator records a booking');
    }

    const offer = await this.prisma.client.offer.findUnique({
      where: { id: input.offerId },
      include: { property: true, deal: true },
    });
    if (!offer) throw new NotFoundException(`No offer ${input.offerId}`);
    if (offer.status !== 'ACCEPTED') {
      throw new BadRequestException('Only an accepted offer can be booked');
    }
    if (offer.deal) throw new BadRequestException('This offer already has a deal');
    if (input.tokenAmount > Number(offer.amount)) {
      throw new BadRequestException('The token cannot exceed the agreed amount');
    }

    const now = new Date();
    const deal = await this.prisma.client.deal.create({
      data: {
        propertyId: offer.propertyId,
        offerId: offer.id,
        clientId: offer.clientId,
        brokerProfileId: offer.brokerProfileId,
        agreedAmount: offer.amount,
        tokenAmount: new Prisma.Decimal(input.tokenAmount),
        tokenPaidAt: now,
      },
      include: INCLUDE,
    });

    await this.prisma.client.property.update({
      where: { id: offer.propertyId },
      data: { status: 'BOOKED', lastActivityAt: now },
    });

    for (const userId of [deal.clientId, deal.property.ownerId]) {
      await this.notifications.notify({
        userId,
        event: 'PAYMENT_RECORDED',
        title: `Booking recorded for "${deal.property.title}"`,
        body: `Token ${inr(deal.tokenAmount)} against ${inr(deal.agreedAmount)}.`,
        data: { dealId: deal.id },
      });
    }
    return this.toDto(deal);
  }

  /**
   * Renders the agreement and stores the result on the deal.
   *
   * The rendered HTML is a snapshot, not a view: editing the template later
   * must not silently change a document the parties already acknowledged.
   */
  async generateAgreement(
    user: AuthenticatedUser,
    dealId: string,
    input: GenerateAgreementRequest,
  ): Promise<Deal> {
    const deal = await this.prisma.client.deal.findFirst({
      where: { AND: [{ id: dealId }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!deal) throw new NotFoundException(`No deal ${dealId}`);
    if (user.role !== 'BROKER' && user.role !== 'ADMIN') {
      throw new ForbiddenException('Only the broker or an administrator generates the agreement');
    }
    if (deal.clientAcknowledgedAt || deal.ownerAcknowledgedAt) {
      throw new BadRequestException(
        'This agreement has already been acknowledged and cannot be regenerated',
      );
    }

    const template = input.templateId
      ? await this.prisma.client.agreementTemplate.findUnique({ where: { id: input.templateId } })
      : await this.prisma.client.agreementTemplate.findFirst({
          where: { listingType: deal.property.listingType, isActive: true },
          orderBy: { createdAt: 'asc' },
        });
    if (!template) {
      throw new BadRequestException(
        `No active agreement template for a ${deal.property.listingType} listing`,
      );
    }

    const { html, missing } = renderTemplate(template.body, {
      today: new Date().toLocaleDateString('en-IN'),
      owner: { name: deal.property.owner.fullName, email: deal.property.owner.email },
      client: { name: deal.client.fullName, email: deal.client.email },
      broker: { name: deal.brokerProfile.user.fullName, licence: deal.brokerProfile.licenceNumber },
      property: {
        title: deal.property.title,
        address: `${deal.property.addressLine}, ${deal.property.locality.name}, ${deal.property.locality.city} ${deal.property.pincode}`,
        rera: deal.property.reraNumber ?? '',
      },
      deal: {
        amount: inr(deal.agreedAmount),
        token: inr(deal.tokenAmount),
        balance: inr(deal.agreedAmount.minus(deal.tokenAmount)),
      },
    });

    const updated = await this.prisma.client.deal.update({
      where: { id: dealId },
      data: {
        templateId: template.id,
        agreementHtml: html,
        agreementGeneratedAt: new Date(),
        status: 'AGREEMENT_GENERATED',
      },
      include: INCLUDE,
    });

    for (const userId of [updated.clientId, updated.property.ownerId]) {
      await this.notifications.notify({
        userId,
        event: 'PAYMENT_RECORDED',
        title: `Agreement ready for "${updated.property.title}"`,
        body:
          missing.length > 0
            ? `Please review — ${missing.length} field(s) could not be filled automatically.`
            : 'Please review and acknowledge it.',
        data: { dealId: updated.id, missing },
      });
    }
    return this.toDto(updated);
  }

  async agreementHtml(user: AuthenticatedUser, dealId: string): Promise<string> {
    const deal = await this.prisma.client.deal.findFirst({
      where: { AND: [{ id: dealId }, this.scopeFor(user)] },
      select: { agreementHtml: true, property: { select: { title: true } } },
    });
    if (!deal?.agreementHtml) throw new NotFoundException('No agreement has been generated yet');

    // Wrapped as a complete document so the browser's own print-to-PDF produces
    // a properly paginated agreement with margins — which is the PDF generator
    // here, in place of a headless browser or a layout-by-hand PDF library.
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Agreement — ${escapeHtml(deal.property.title)}</title>
<style>
  @page { size: A4; margin: 22mm 18mm; }
  body { font: 12pt/1.6 Georgia, 'Times New Roman', serif; color: #111; max-width: 46em; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 18pt; text-align: center; margin-bottom: 1.5rem; }
  h2 { font-size: 13pt; margin-top: 1.6rem; border-bottom: 1px solid #ccc; padding-bottom: .2rem; }
  mark { background: #ffe8a3; padding: 0 .2em; }
  /* Never split a clause across a page break. */
  h2, p { break-inside: avoid; }
  @media print { body { margin: 0; max-width: none; } }
</style></head><body>${deal.agreementHtml}</body></html>`;
  }

  /** FR-10 digital acknowledgement — one per side, and both are needed to close. */
  async acknowledge(user: AuthenticatedUser, dealId: string): Promise<Deal> {
    const deal = await this.prisma.client.deal.findFirst({
      where: { AND: [{ id: dealId }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!deal) throw new NotFoundException(`No deal ${dealId}`);
    if (!deal.agreementGeneratedAt) {
      throw new BadRequestException('There is no agreement to acknowledge yet');
    }

    const isClient = deal.clientId === user.id;
    const isOwner = deal.property.ownerId === user.id;
    if (!isClient && !isOwner) {
      throw new ForbiddenException('Only the client or the owner can acknowledge the agreement');
    }

    const now = new Date();
    const clientAt = isClient ? (deal.clientAcknowledgedAt ?? now) : deal.clientAcknowledgedAt;
    const ownerAt = isOwner ? (deal.ownerAcknowledgedAt ?? now) : deal.ownerAcknowledgedAt;

    const updated = await this.prisma.client.deal.update({
      where: { id: dealId },
      data: {
        clientAcknowledgedAt: clientAt,
        ownerAcknowledgedAt: ownerAt,
        status: clientAt && ownerAt ? 'ACKNOWLEDGED' : deal.status,
      },
      include: INCLUDE,
    });
    return this.toDto(updated);
  }

  /** Closing moves the listing to its terminal state. */
  async complete(user: AuthenticatedUser, dealId: string): Promise<Deal> {
    if (user.role !== 'BROKER' && user.role !== 'ADMIN') {
      throw new ForbiddenException('Only the broker or an administrator closes a deal');
    }
    const deal = await this.prisma.client.deal.findFirst({
      where: { AND: [{ id: dealId }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!deal) throw new NotFoundException(`No deal ${dealId}`);
    if (deal.status !== 'ACKNOWLEDGED') {
      throw new BadRequestException('Both parties must acknowledge the agreement before closing');
    }

    const now = new Date();
    const updated = await this.prisma.client.deal.update({
      where: { id: dealId },
      data: { status: 'COMPLETED', closedAt: now },
      include: INCLUDE,
    });
    await this.prisma.client.property.update({
      where: { id: deal.propertyId },
      data: {
        status: deal.property.listingType === 'SALE' ? 'SOLD' : 'RENTED',
        lastActivityAt: now,
      },
    });
    return this.toDto(updated);
  }
}
