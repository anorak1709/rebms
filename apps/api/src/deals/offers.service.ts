import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type { Offer, PlaceOfferRequest, RespondToOfferRequest } from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import {
  availableActions,
  canRespond,
  counterParty,
  statusAfter,
  type Negotiator,
  type OfferStatus,
} from '../domain/negotiation';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type OfferRow = Prisma.OfferGetPayload<{
  include: {
    property: { include: { owner: true } };
    client: true;
    placedBy: true;
    brokerProfile: { include: { user: true } };
  };
}>;

const INCLUDE = {
  property: { include: { owner: true } },
  client: true,
  placedBy: true,
  brokerProfile: { include: { user: true } },
} satisfies Prisma.OfferInclude;

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Where the caller stands in this particular negotiation. */
  private negotiator(user: AuthenticatedUser, offer: OfferRow): Negotiator {
    return {
      isClient: offer.clientId === user.id,
      isOwnerSide:
        offer.property.ownerId === user.id ||
        (user.brokerProfileId !== null && offer.brokerProfileId === user.brokerProfileId),
      isAdmin: user.role === 'ADMIN',
    };
  }

  private toDto(user: AuthenticatedUser, offer: OfferRow): Offer {
    return {
      id: offer.id,
      propertyId: offer.propertyId,
      propertyTitle: offer.property.title,
      requirementId: offer.requirementId,
      clientId: offer.clientId,
      clientName: offer.client.fullName,
      brokerName: offer.brokerProfile.user.fullName,
      amount: offer.amount.toString(),
      party: offer.party,
      status: offer.status,
      message: offer.message,
      parentOfferId: offer.parentOfferId,
      placedByName: offer.placedBy.fullName,
      createdAt: offer.createdAt.toISOString(),
      respondedAt: offer.respondedAt?.toISOString() ?? null,
      availableActions: availableActions(
        { status: offer.status as OfferStatus, party: offer.party },
        this.negotiator(user, offer),
      ),
    };
  }

  /** Everyone in the negotiation sees it; nobody else does. */
  private scopeFor(user: AuthenticatedUser): Prisma.OfferWhereInput {
    if (user.role === 'ADMIN') return {};
    if (user.role === 'CLIENT') return { clientId: user.id };
    if (user.role === 'OWNER') return { property: { ownerId: user.id } };
    if (user.role === 'BROKER' && user.brokerProfileId) {
      return { brokerProfileId: user.brokerProfileId };
    }
    return { id: '00000000-0000-4000-8000-000000000000' };
  }

  async list(user: AuthenticatedUser, propertyId?: string): Promise<Offer[]> {
    const offers = await this.prisma.client.offer.findMany({
      where: { AND: [this.scopeFor(user), propertyId ? { propertyId } : {}] },
      include: INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return offers.map((offer) => this.toDto(user, offer));
  }

  async place(user: AuthenticatedUser, input: PlaceOfferRequest): Promise<Offer> {
    const property = await this.prisma.client.property.findUnique({
      where: { id: input.propertyId },
    });
    if (!property) throw new BadRequestException(`No property ${input.propertyId}`);
    if (property.status !== 'AVAILABLE' && property.status !== 'UNDER_NEGOTIATION') {
      throw new BadRequestException(`This listing is ${property.status} and is not taking offers`);
    }

    // The broker of record comes from the requirement, so a negotiation always
    // carries the introduction it belongs to (FR-11).
    const requirement = input.requirementId
      ? await this.prisma.client.requirement.findUnique({ where: { id: input.requirementId } })
      : null;
    const brokerProfileId =
      user.role === 'BROKER' && user.brokerProfileId
        ? user.brokerProfileId
        : (requirement?.assignedBrokerProfileId ?? null);
    if (!brokerProfileId) {
      throw new BadRequestException(
        'An offer needs a broker of record. Place it against an assigned requirement.',
      );
    }
    if (user.role !== 'CLIENT' && user.role !== 'ADMIN' && user.role !== 'BROKER') {
      throw new ForbiddenException('Only a client or their broker may open a negotiation');
    }

    const clientId = requirement?.clientId ?? (user.role === 'CLIENT' ? user.id : null);
    if (!clientId) throw new BadRequestException('Cannot determine the client for this offer');

    const offer = await this.prisma.client.offer.create({
      data: {
        propertyId: input.propertyId,
        requirementId: input.requirementId,
        clientId,
        brokerProfileId,
        amount: new Prisma.Decimal(input.amount),
        party: 'CLIENT',
        message: input.message,
        placedById: user.id,
      },
      include: INCLUDE,
    });

    // The listing is now in play.
    if (property.status === 'AVAILABLE') {
      await this.prisma.client.property.update({
        where: { id: property.id },
        data: { status: 'UNDER_NEGOTIATION', lastActivityAt: new Date() },
      });
    }

    await this.notify(offer, offer.property.ownerId, 'A new offer has been made');
    return this.toDto(user, offer);
  }

  async respond(
    user: AuthenticatedUser,
    offerId: string,
    input: RespondToOfferRequest,
  ): Promise<Offer> {
    const offer = await this.prisma.client.offer.findFirst({
      where: { AND: [{ id: offerId }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!offer) throw new NotFoundException(`No offer ${offerId}`);

    const who = this.negotiator(user, offer);
    const check = canRespond(
      { status: offer.status as OfferStatus, party: offer.party },
      input.action,
      who,
    );
    if (!check.allowed) throw new BadRequestException(check.reason);

    if (input.action === 'COUNTER' && input.amount === undefined) {
      throw new BadRequestException('A counter-offer needs an amount');
    }

    const now = new Date();
    await this.prisma.client.offer.update({
      where: { id: offerId },
      data: { status: statusAfter(input.action), respondedAt: now },
    });

    // A counter is a new offer answering the old one — never an edit, so the
    // history FR-09 asks for stays intact.
    if (input.action === 'COUNTER') {
      const counter = await this.prisma.client.offer.create({
        data: {
          propertyId: offer.propertyId,
          requirementId: offer.requirementId,
          clientId: offer.clientId,
          brokerProfileId: offer.brokerProfileId,
          amount: new Prisma.Decimal(input.amount!),
          party: counterParty(offer.party),
          message: input.message,
          parentOfferId: offer.id,
          placedById: user.id,
        },
        include: INCLUDE,
      });
      await this.notify(
        counter,
        counter.party === 'OWNER' ? counter.clientId : counter.property.ownerId,
        'A counter-offer has been made',
      );
      return this.toDto(user, counter);
    }

    const updated = await this.prisma.client.offer.findUniqueOrThrow({
      where: { id: offerId },
      include: INCLUDE,
    });
    await this.notify(
      updated,
      updated.party === 'CLIENT' ? updated.clientId : updated.property.ownerId,
      `Your offer was ${input.action.toLowerCase()}ed`,
    );
    return this.toDto(user, updated);
  }

  private async notify(offer: OfferRow, userId: string, title: string): Promise<void> {
    await this.notifications.notify({
      userId,
      event: 'OFFER_RECEIVED',
      title,
      body: `${offer.property.title} — ₹${offer.amount.toString()}`,
      data: { offerId: offer.id, propertyId: offer.propertyId },
    });
  }
}
