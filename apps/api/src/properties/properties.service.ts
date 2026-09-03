import { subject } from '@casl/ability';
import { accessibleBy } from '@casl/prisma';
import type { Property } from '@rebms/db';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type {
  CreatePropertyRequest,
  PropertyDetail,
  PropertyListQuery,
  PropertyPage,
  PropertyStatus,
  TransitionPropertyRequest,
  UpdatePropertyRequest,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { AbilityFactory } from '../authz/ability.factory';
import { allowedTransitions, canTransition } from '../domain/property-status';
import { QueueService } from '../jobs/queue.service';
import { QUEUES } from '../jobs/queues';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { toDetail, toSummary } from './properties.mapper';

/** Statuses in which an owner may still edit the listing's attributes. */
const OWNER_EDITABLE: PropertyStatus[] = ['DRAFT', 'REJECTED'];

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: AbilityFactory,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
  ) {}

  async list(user: AuthenticatedUser, query: PropertyListQuery): Promise<PropertyPage> {
    const ability = this.abilities.createFor(user);

    // The visibility rules become the WHERE clause, so pagination counts only
    // rows this caller may actually see.
    const visible: Prisma.PropertyWhereInput[] = [accessibleBy(ability, 'read').Property];
    if (user.role === 'BROKER' && user.brokerProfileId) {
      visible.push({
        mandates: { some: { brokerProfileId: user.brokerProfileId, revokedAt: null } },
      });
    }

    const where: Prisma.PropertyWhereInput = {
      AND: [
        { OR: visible },
        query.status ? { status: query.status } : {},
        query.localityId ? { localityId: query.localityId } : {},
        query.listingType ? { listingType: query.listingType } : {},
        query.propertyType ? { propertyType: query.propertyType } : {},
        query.bhk !== undefined ? { bhk: query.bhk } : {},
        query.minPrice !== undefined ? { expectedPrice: { gte: query.minPrice } } : {},
        query.maxPrice !== undefined ? { expectedPrice: { lte: query.maxPrice } } : {},
      ],
    };

    const [total, rows] = await this.prisma.client.$transaction([
      this.prisma.client.property.count({ where }),
      this.prisma.client.property.findMany({
        where,
        include: { locality: true, images: true },
        orderBy: { updatedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      items: rows.map(toSummary),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async findOne(user: AuthenticatedUser, id: string): Promise<PropertyDetail> {
    const property = await this.prisma.client.property.findUnique({
      where: { id },
      include: { locality: true, images: true, documents: true, statusHistory: true },
    });
    if (!property) throw new NotFoundException(`No property ${id}`);

    const ability = this.abilities.createFor(user);
    // A record the caller may not read is reported as missing, not as
    // forbidden: "403" on a specific id confirms that id exists.
    if (
      !ability.can('read', subject('Property', property)) &&
      !(await this.hasLiveMandate(user, id))
    ) {
      throw new NotFoundException(`No property ${id}`);
    }

    const detail = toDetail(
      property,
      allowedTransitions(property.status, user.role, property.listingType),
    );

    // Listing visibility does not imply visibility of the listing's private
    // side. The status history carries the administrator's rejection remarks
    // and the fact that a listing was ever rejected, which are between the
    // administrator and the owner.
    if (!(await this.canAccessPrivateDetail(user, property))) {
      detail.documents = [];
      detail.statusHistory = [];
    }
    return detail;
  }

  async create(user: AuthenticatedUser, input: CreatePropertyRequest): Promise<PropertyDetail> {
    const ability = this.abilities.createFor(user);
    if (!ability.can('create', 'Property')) {
      throw new ForbiddenException('Only an owner may create a listing');
    }

    await this.assertLocalityExists(input.localityId);

    const created = await this.prisma.client.property.create({
      data: {
        ...input,
        ...this.toDecimals(input),
        ownerId: user.id,
        status: 'DRAFT',
        statusHistory: {
          create: { fromStatus: null, toStatus: 'DRAFT', changedById: user.id },
        },
      },
      include: { locality: true, images: true, documents: true, statusHistory: true },
    });

    await this.queueSearchSync(created.id);
    return toDetail(created, allowedTransitions('DRAFT', user.role, created.listingType));
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    input: UpdatePropertyRequest,
  ): Promise<PropertyDetail> {
    const existing = await this.loadForWrite(user, id);

    // Attributes are frozen once a listing is in the verification queue or on
    // the market — otherwise an approved listing could be edited into something
    // the administrator never reviewed.
    if (user.role !== 'ADMIN' && !OWNER_EDITABLE.includes(existing.status)) {
      throw new BadRequestException(
        `A listing in ${existing.status} cannot be edited. Withdraw it first, or ask an administrator.`,
      );
    }

    if (input.localityId) await this.assertLocalityExists(input.localityId);

    const updated = await this.prisma.client.property.update({
      where: { id },
      data: { ...input, ...this.toDecimals(input), lastActivityAt: new Date() },
      include: { locality: true, images: true, documents: true, statusHistory: true },
    });

    await this.queueSearchSync(updated.id);
    return toDetail(updated, allowedTransitions(updated.status, user.role, updated.listingType));
  }

  /**
   * The single door through which status changes. Every caller — owner, broker,
   * administrator — passes the same state machine, and every accepted move
   * leaves a history row.
   */
  async transition(
    user: AuthenticatedUser,
    id: string,
    request: TransitionPropertyRequest,
  ): Promise<PropertyDetail> {
    const property = await this.prisma.client.property.findUnique({
      where: { id },
      include: { documents: { select: { type: true } } },
    });
    if (!property) throw new NotFoundException(`No property ${id}`);

    const ability = this.abilities.createFor(user);
    if (
      !ability.can('read', subject('Property', property)) &&
      !(await this.hasLiveMandate(user, id))
    ) {
      throw new NotFoundException(`No property ${id}`);
    }

    const check = canTransition({
      from: property.status,
      to: request.to,
      role: user.role,
      listingType: property.listingType,
      hasOwnershipDocument: property.documents.some((d) => d.type === 'OWNERSHIP_PROOF'),
    });
    if (!check.allowed) throw new BadRequestException(check.reason);

    // FR-03 is explicit that a rejection carries remarks.
    if (request.to === 'REJECTED' && !request.remarks?.trim()) {
      throw new BadRequestException('Rejecting a listing requires remarks explaining why');
    }

    const now = new Date();
    const updated = await this.prisma.client.property.update({
      where: { id },
      data: {
        status: request.to,
        lastActivityAt: now,
        ...(request.to === 'AVAILABLE' && property.status === 'PENDING_VERIFICATION'
          ? { verifiedAt: now, verifiedById: user.id, rejectionRemarks: null, publishedAt: now }
          : {}),
        ...(request.to === 'REJECTED' ? { rejectionRemarks: request.remarks?.trim() } : {}),
        ...(request.to === 'WITHDRAWN' ? { withdrawnAt: now } : {}),
        statusHistory: {
          create: {
            fromStatus: property.status,
            toStatus: request.to,
            remarks: request.remarks?.trim(),
            changedById: user.id,
          },
        },
      },
      include: { locality: true, images: true, documents: true, statusHistory: true },
    });

    await this.queueSearchSync(updated.id);
    await this.notifyOwner(
      updated.ownerId,
      updated.title,
      property.status,
      request.to,
      request.remarks,
    );

    return toDetail(updated, allowedTransitions(updated.status, user.role, updated.listingType));
  }

  private async notifyOwner(
    ownerId: string,
    title: string,
    from: PropertyStatus,
    to: PropertyStatus,
    remarks?: string,
  ): Promise<void> {
    // Only the outcomes an owner actually cares about; a broker opening a
    // negotiation does not need to page them.
    const messages: Partial<Record<PropertyStatus, { title: string; body: string }>> = {
      AVAILABLE:
        from === 'PENDING_VERIFICATION'
          ? {
              title: `"${title}" is now live`,
              body: 'Your listing passed verification and is searchable.',
            }
          : {
              title: `"${title}" is available again`,
              body: 'The listing has returned to the market.',
            },
      REJECTED: {
        title: `"${title}" was not approved`,
        body: remarks?.trim()
          ? `Reason: ${remarks.trim()}`
          : 'An administrator rejected this listing.',
      },
      BOOKED: {
        title: `"${title}" is booked`,
        body: 'A booking has been recorded against your listing.',
      },
      SOLD: { title: `"${title}" is sold`, body: 'The sale has been recorded.' },
      RENTED: { title: `"${title}" is rented`, body: 'The rental has been recorded.' },
    };

    const message = messages[to];
    if (!message) return;

    await this.notifications.notify({
      userId: ownerId,
      event: 'PROPERTY_STATUS_CHANGED',
      title: message.title,
      body: message.body,
      data: { from, to },
    });
  }

  /**
   * Whether the caller may see this listing at all — the same rule findOne
   * applies, so a photograph is exactly as visible as the listing it belongs
   * to and no more.
   */
  async assertCanRead(user: AuthenticatedUser, propertyId: string): Promise<void> {
    const property = await this.prisma.client.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, status: true },
    });
    if (!property) throw new NotFoundException(`No property ${propertyId}`);

    const ability = this.abilities.createFor(user);
    if (
      !ability.can('read', subject('Property', property as Property)) &&
      !(await this.hasLiveMandate(user, propertyId))
    ) {
      // 404 rather than 403, for the same reason findOne does it.
      throw new NotFoundException(`No property ${propertyId}`);
    }
  }

  /**
   * Whether the caller may attach files to this listing. Delegates to the same
   * write check the listing itself uses, so the two cannot diverge.
   */
  async assertCanAttach(user: AuthenticatedUser, propertyId: string): Promise<void> {
    await this.loadForWrite(user, propertyId);
  }

  /**
   * Whether the caller may see the private side of a listing: its supporting
   * documents and its review history.
   *
   * Deliberately *not* the same question as whether they may see the listing.
   * A verified listing is public; the ownership deed behind it is not, and
   * neither is an administrator's rejection note telling the owner their sale
   * deed was illegible. Only the owner, an administrator, and a broker holding
   * a live mandate are insiders here.
   */
  async canAccessPrivateDetail(
    user: AuthenticatedUser,
    property: { id: string; ownerId: string },
  ): Promise<boolean> {
    if (user.role === 'ADMIN') return true;
    if (property.ownerId === user.id) return true;
    return this.hasLiveMandate(user, property.id);
  }

  async assertCanAccessPrivateDetail(user: AuthenticatedUser, propertyId: string): Promise<void> {
    const property = await this.prisma.client.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true },
    });
    if (!property) throw new NotFoundException(`No property ${propertyId}`);
    if (!(await this.canAccessPrivateDetail(user, property))) {
      // 404 rather than 403: confirming a document exists is itself a leak.
      throw new NotFoundException(`No property ${propertyId}`);
    }
  }

  /**
   * Asks the worker to bring this listing's index entry in line.
   *
   * Enqueued even when the listing is not public: the sync decides whether to
   * add or remove it, so a listing that has just left AVAILABLE is taken out of
   * the index by the same path that puts it in.
   */
  private async queueSearchSync(propertyId: string): Promise<void> {
    await this.queue.publish(QUEUES.searchSync, { propertyId });
    // A listing entering or leaving the market changes who matches it (FR-07).
    await this.queue.publish(QUEUES.matching, { propertyId });
  }

  private async loadForWrite(user: AuthenticatedUser, id: string) {
    const property = await this.prisma.client.property.findUnique({ where: { id } });
    if (!property) throw new NotFoundException(`No property ${id}`);

    const ability = this.abilities.createFor(user);
    const mandated = await this.hasLiveMandate(user, id);

    if (!ability.can('read', subject('Property', property)) && !mandated) {
      throw new NotFoundException(`No property ${id}`);
    }
    if (!ability.can('update', subject('Property', property)) && !mandated) {
      throw new ForbiddenException('You may not edit this listing');
    }
    return property;
  }

  private async assertLocalityExists(localityId: string): Promise<void> {
    const locality = await this.prisma.client.locality.findUnique({ where: { id: localityId } });
    if (!locality) throw new BadRequestException(`Unknown locality ${localityId}`);
  }

  /** Numeric inputs become Decimals; nothing else about the payload changes. */
  private toDecimals(input: UpdatePropertyRequest) {
    const { expectedPrice, securityDeposit, latitude, longitude } = input;
    return {
      ...(expectedPrice !== undefined ? { expectedPrice: new Prisma.Decimal(expectedPrice) } : {}),
      ...(securityDeposit !== undefined
        ? { securityDeposit: new Prisma.Decimal(securityDeposit) }
        : {}),
      ...(latitude !== undefined ? { latitude: new Prisma.Decimal(latitude) } : {}),
      ...(longitude !== undefined ? { longitude: new Prisma.Decimal(longitude) } : {}),
    };
  }

  /**
   * A broker also reaches listings they hold a live mandate on, whatever the
   * status. See the note in AbilityFactory for why this is not a CASL rule.
   */
  private async hasLiveMandate(user: AuthenticatedUser, propertyId: string): Promise<boolean> {
    if (user.role !== 'BROKER' || !user.brokerProfileId) return false;
    const count = await this.prisma.client.propertyMandate.count({
      where: { propertyId, brokerProfileId: user.brokerProfileId, revokedAt: null },
    });
    return count > 0;
  }
}
