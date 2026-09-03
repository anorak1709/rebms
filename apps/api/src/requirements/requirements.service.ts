import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type {
  AssignRequirementRequest,
  CreateRequirementRequest,
  RequirementDetail,
  RequirementListQuery,
  RequirementPage,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { BrokersService } from '../brokers/brokers.service';
import { routeLead, type RoutingCandidate } from '../domain/lead-routing';
import { QueueService } from '../jobs/queue.service';
import { QUEUES } from '../jobs/queues';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type RequirementRow = Prisma.RequirementGetPayload<{
  include: {
    client: true;
    localities: { include: { locality: true } };
    assignedBrokerProfile: { include: { user: true } };
    assignments: { include: { brokerProfile: { include: { user: true } } } };
  };
}>;

const INCLUDE = {
  client: true,
  localities: { include: { locality: true } },
  assignedBrokerProfile: { include: { user: true } },
  assignments: {
    include: { brokerProfile: { include: { user: true } } },
    orderBy: { assignedAt: 'desc' },
  },
} satisfies Prisma.RequirementInclude;

@Injectable()
export class RequirementsService {
  private readonly logger = new Logger(RequirementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly brokers: BrokersService,
    private readonly notifications: NotificationsService,
    private readonly queue: QueueService,
  ) {}

  /**
   * Security NFR: "masking of client contact details until a lead is formally
   * assigned".
   *
   * Its own predicate, deliberately. Twice already in this codebase a
   * visibility rule was accidentally answered with "can they see the parent
   * record" — see ADR-0008. Being able to *see* a requirement is not the same
   * as being entitled to the client's phone number.
   */
  private canSeeClientContact(user: AuthenticatedUser, requirement: RequirementRow): boolean {
    if (user.role === 'ADMIN') return true;
    if (requirement.clientId === user.id) return true;
    return (
      user.role === 'BROKER' &&
      user.brokerProfileId !== null &&
      requirement.assignedBrokerProfileId === user.brokerProfileId
    );
  }

  private toDetail(
    user: AuthenticatedUser,
    requirement: RequirementRow,
    routingNote: string | null = null,
  ): RequirementDetail {
    const unmasked = this.canSeeClientContact(user, requirement);

    return {
      id: requirement.id,
      clientId: requirement.clientId,
      clientName: requirement.client.fullName,
      clientPhone: unmasked ? requirement.client.phone : null,
      clientEmail: unmasked ? requirement.client.email : null,
      listingType: requirement.listingType,
      propertyType: requirement.propertyType,
      bhkMin: requirement.bhkMin,
      bhkMax: requirement.bhkMax,
      budgetMin: requirement.budgetMin?.toString() ?? null,
      budgetMax: requirement.budgetMax.toString(),
      minAreaSqft: requirement.minAreaSqft,
      furnishing: requirement.furnishing,
      possessionStatus: requirement.possessionStatus,
      loanRequired: requirement.loanRequired,
      notes: requirement.notes,
      status: requirement.status,
      localities: requirement.localities.map((entry) => ({
        id: entry.locality.id,
        name: entry.locality.name,
        city: entry.locality.city,
        state: entry.locality.state,
      })),
      assignedBrokerProfileId: requirement.assignedBrokerProfileId,
      assignedBrokerName: requirement.assignedBrokerProfile?.user.fullName ?? null,
      assignedAt: requirement.assignedAt?.toISOString() ?? null,
      routingNote,
      assignments: requirement.assignments.map((entry) => ({
        id: entry.id,
        brokerProfileId: entry.brokerProfileId,
        brokerName: entry.brokerProfile.user.fullName,
        assignedBy: entry.assignedBy,
        reason: entry.reason,
        assignedAt: entry.assignedAt.toISOString(),
        unassignedAt: entry.unassignedAt?.toISOString() ?? null,
      })),
      createdAt: requirement.createdAt.toISOString(),
    };
  }

  private scopeFor(user: AuthenticatedUser): Prisma.RequirementWhereInput {
    if (user.role === 'ADMIN') return {};
    if (user.role === 'CLIENT') return { clientId: user.id };
    if (user.role === 'BROKER' && user.brokerProfileId) {
      return { assignedBrokerProfileId: user.brokerProfileId };
    }
    // An owner has no business in the lead pipeline.
    return { id: '00000000-0000-4000-8000-000000000000' };
  }

  async list(user: AuthenticatedUser, query: RequirementListQuery): Promise<RequirementPage> {
    const where: Prisma.RequirementWhereInput = {
      AND: [
        this.scopeFor(user),
        query.status ? { status: query.status } : {},
        query.unassignedOnly ? { assignedBrokerProfileId: null } : {},
      ],
    };

    const [total, rows] = await this.prisma.client.$transaction([
      this.prisma.client.requirement.count({ where }),
      this.prisma.client.requirement.findMany({
        where,
        include: INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      items: rows.map((row) => this.toDetail(user, row)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async findOne(user: AuthenticatedUser, id: string): Promise<RequirementDetail> {
    const requirement = await this.prisma.client.requirement.findFirst({
      where: { AND: [{ id }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!requirement) throw new NotFoundException(`No requirement ${id}`);
    return this.toDetail(user, requirement);
  }

  async create(
    user: AuthenticatedUser,
    input: CreateRequirementRequest,
  ): Promise<RequirementDetail> {
    if (user.role !== 'CLIENT' && user.role !== 'ADMIN') {
      throw new ForbiddenException('Only a client may record a requirement');
    }
    if (input.bhkMin !== undefined && input.bhkMax !== undefined && input.bhkMax < input.bhkMin) {
      throw new BadRequestException('bhkMax cannot be below bhkMin');
    }
    if (input.budgetMin !== undefined && input.budgetMax < input.budgetMin) {
      throw new BadRequestException('budgetMax cannot be below budgetMin');
    }

    const localities = await this.prisma.client.locality.count({
      where: { id: { in: input.localityIds } },
    });
    if (localities !== new Set(input.localityIds).size) {
      throw new BadRequestException('One or more localities do not exist');
    }

    const { localityIds, budgetMin, budgetMax, ...rest } = input;

    const created = await this.prisma.client.requirement.create({
      data: {
        ...rest,
        clientId: user.id,
        budgetMax: new Prisma.Decimal(budgetMax),
        ...(budgetMin !== undefined ? { budgetMin: new Prisma.Decimal(budgetMin) } : {}),
        localities: { create: localityIds.map((localityId) => ({ localityId })) },
      },
      include: INCLUDE,
    });

    // FR-07 runs off the queue: a slow match sweep must not slow down capture.
    await this.queue.publish(QUEUES.matching, { requirementId: created.id });
    return this.autoAssign(user, created.id);
  }

  /**
   * Runs the FR-05 routing rule and records the outcome.
   *
   * A requirement nobody can take stays NEW with an explanation rather than
   * failing the request: the client's brief is captured either way, and an
   * administrator picks it up from the unassigned queue.
   */
  async autoAssign(user: AuthenticatedUser, requirementId: string): Promise<RequirementDetail> {
    const requirement = await this.prisma.client.requirement.findUniqueOrThrow({
      where: { id: requirementId },
      include: { localities: true },
    });

    const brokers = await this.prisma.client.brokerProfile.findMany({
      include: { territories: true, categories: true },
    });
    const loads = await this.brokers.activeLeadCounts(brokers.map((b) => b.id));

    const candidates: RoutingCandidate[] = brokers.map((broker) => ({
      brokerProfileId: broker.id,
      licenceVerified: broker.licenceVerifiedAt !== null,
      isAcceptingLeads: broker.isAcceptingLeads,
      maxActiveLeads: broker.maxActiveLeads,
      activeLeadCount: loads.get(broker.id) ?? 0,
      territoryLocalityIds: broker.territories.map((t) => t.localityId),
      categories: broker.categories.map((c) => c.propertyType),
    }));

    const outcome = routeLead(
      {
        localityIds: requirement.localities.map((l) => l.localityId),
        propertyType: requirement.propertyType,
      },
      candidates,
    );

    if (!outcome.assigned) {
      this.logger.warn(`Requirement ${requirementId} left unassigned: ${outcome.reason}`);
      const row = await this.prisma.client.requirement.findUniqueOrThrow({
        where: { id: requirementId },
        include: INCLUDE,
      });
      return this.toDetail(user, row, outcome.reason);
    }

    await this.attach(requirementId, outcome.brokerProfileId, 'AUTO', null, outcome.reason);

    const row = await this.prisma.client.requirement.findUniqueOrThrow({
      where: { id: requirementId },
      include: INCLUDE,
    });
    return this.toDetail(user, row, outcome.reason);
  }

  /** FR-05: manual re-assignment by an administrator. */
  async assign(
    user: AuthenticatedUser,
    requirementId: string,
    input: AssignRequirementRequest,
  ): Promise<RequirementDetail> {
    const requirement = await this.prisma.client.requirement.findUnique({
      where: { id: requirementId },
    });
    if (!requirement) throw new NotFoundException(`No requirement ${requirementId}`);

    const broker = await this.prisma.client.brokerProfile.findUnique({
      where: { id: input.brokerProfileId },
    });
    if (!broker) throw new BadRequestException(`No broker profile ${input.brokerProfileId}`);
    if (broker.licenceVerifiedAt === null) {
      // An administrator may override load and territory, but not the licence:
      // routing an unlicensed broker is the one thing FR-04 exists to prevent.
      throw new BadRequestException(
        'That broker has no verified RERA licence and cannot hold a lead',
      );
    }
    if (requirement.assignedBrokerProfileId === input.brokerProfileId) {
      throw new BadRequestException('That broker already holds this lead');
    }

    await this.attach(requirementId, input.brokerProfileId, 'MANUAL', user.id, input.reason);

    const row = await this.prisma.client.requirement.findUniqueOrThrow({
      where: { id: requirementId },
      include: INCLUDE,
    });
    return this.toDetail(user, row);
  }

  /**
   * Closes any live assignment and opens a new one, atomically.
   *
   * The partial unique index permits only one live assignment per requirement,
   * so doing this outside a transaction would be a race that the database
   * would reject rather than silently allow — but a rejected write in the
   * middle of reassignment would leave the lead with nobody holding it.
   */
  private async attach(
    requirementId: string,
    brokerProfileId: string,
    assignedBy: 'AUTO' | 'MANUAL',
    assignedById: string | null,
    reason: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.client.$transaction([
      this.prisma.client.leadAssignment.updateMany({
        where: { requirementId, unassignedAt: null },
        data: { unassignedAt: now },
      }),
      this.prisma.client.leadAssignment.create({
        data: { requirementId, brokerProfileId, assignedBy, assignedById, reason, assignedAt: now },
      }),
      this.prisma.client.requirement.update({
        where: { id: requirementId },
        data: { assignedBrokerProfileId: brokerProfileId, assignedAt: now, status: 'ASSIGNED' },
      }),
    ]);

    const broker = await this.prisma.client.brokerProfile.findUniqueOrThrow({
      where: { id: brokerProfileId },
      select: { userId: true },
    });

    // A newly assigned broker needs the current matches, not just future ones.
    await this.queue.publish(QUEUES.matching, { requirementId });

    await this.notifications.notify({
      userId: broker.userId,
      event: 'LEAD_ASSIGNED',
      title: 'A new client requirement has been assigned to you',
      body: reason,
      data: { requirementId, assignedBy },
    });
  }
}
