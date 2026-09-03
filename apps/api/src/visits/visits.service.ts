import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type {
  ProposeVisitRequest,
  RescheduleVisitRequest,
  SiteVisit,
  TransitionVisitRequest,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import {
  allowedVisitTransitions,
  canReschedule,
  canTransitionVisit,
  type VisitStatus,
} from '../domain/visit-status';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type VisitRow = Prisma.SiteVisitGetPayload<{
  include: { property: true; client: true; brokerProfile: { include: { user: true } } };
}>;

const INCLUDE = {
  property: true,
  client: true,
  brokerProfile: { include: { user: true } },
} satisfies Prisma.SiteVisitInclude;

@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private toDto(user: AuthenticatedUser, visit: VisitRow): SiteVisit {
    return {
      id: visit.id,
      propertyId: visit.propertyId,
      propertyTitle: visit.property.title,
      requirementId: visit.requirementId,
      clientId: visit.clientId,
      clientName: visit.client.fullName,
      brokerProfileId: visit.brokerProfileId,
      brokerName: visit.brokerProfile.user.fullName,
      scheduledAt: visit.scheduledAt.toISOString(),
      status: visit.status,
      confirmedAt: visit.confirmedAt?.toISOString() ?? null,
      completedAt: visit.completedAt?.toISOString() ?? null,
      interestLevel: visit.interestLevel,
      feedback: visit.feedback,
      notes: visit.notes,
      allowedTransitions: allowedVisitTransitions(visit.status as VisitStatus, user.role),
      createdAt: visit.createdAt.toISOString(),
    };
  }

  /** Everyone involved in a visit can see it; nobody else can. */
  private scopeFor(user: AuthenticatedUser): Prisma.SiteVisitWhereInput {
    if (user.role === 'ADMIN') return {};
    if (user.role === 'CLIENT') return { clientId: user.id };
    if (user.role === 'BROKER' && user.brokerProfileId) {
      return { brokerProfileId: user.brokerProfileId };
    }
    if (user.role === 'OWNER') return { property: { ownerId: user.id } };
    return { id: '00000000-0000-4000-8000-000000000000' };
  }

  async list(user: AuthenticatedUser): Promise<SiteVisit[]> {
    const visits = await this.prisma.client.siteVisit.findMany({
      where: this.scopeFor(user),
      include: INCLUDE,
      orderBy: { scheduledAt: 'asc' },
      take: 200,
    });
    return visits.map((visit) => this.toDto(user, visit));
  }

  async propose(user: AuthenticatedUser, input: ProposeVisitRequest): Promise<SiteVisit> {
    const property = await this.prisma.client.property.findUnique({
      where: { id: input.propertyId },
    });
    if (!property) throw new BadRequestException(`No property ${input.propertyId}`);
    if (new Date(input.scheduledAt) < new Date()) {
      throw new BadRequestException('A visit cannot be scheduled in the past');
    }

    const requirement = input.requirementId
      ? await this.prisma.client.requirement.findUnique({ where: { id: input.requirementId } })
      : null;
    if (input.requirementId && !requirement) {
      throw new BadRequestException(`No requirement ${input.requirementId}`);
    }

    // The client is whoever the requirement belongs to. Falling back to the
    // caller here is only correct when a client books for themselves — a broker
    // proposing a visit is never the client, and an earlier version of this
    // recorded the broker as their own client.
    const clientId = requirement?.clientId ?? input.clientId ?? user.id;

    // The broker is the introduction of record (FR-11), so it comes from the
    // caller or from the requirement — never supplied freely by the client.
    const brokerProfileId =
      user.role === 'BROKER' && user.brokerProfileId
        ? user.brokerProfileId
        : (requirement?.assignedBrokerProfileId ?? null);

    if (!brokerProfileId) {
      throw new BadRequestException(
        'No broker is attached to this visit. A client must book against an assigned requirement.',
      );
    }
    if (user.role === 'CLIENT' && clientId !== user.id) {
      throw new ForbiddenException('You may only book a visit for yourself');
    }

    const visit = await this.prisma.client.siteVisit.create({
      data: {
        propertyId: input.propertyId,
        requirementId: input.requirementId,
        clientId,
        brokerProfileId,
        scheduledAt: new Date(input.scheduledAt),
        proposedById: user.id,
        notes: input.notes,
      },
      include: INCLUDE,
    });

    await this.notifyCounterparty(visit, user, 'A site visit has been proposed');
    return this.toDto(user, visit);
  }

  async transition(
    user: AuthenticatedUser,
    id: string,
    input: TransitionVisitRequest,
  ): Promise<SiteVisit> {
    const visit = await this.prisma.client.siteVisit.findFirst({
      where: { AND: [{ id }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!visit) throw new NotFoundException(`No visit ${id}`);

    const check = canTransitionVisit(visit.status as VisitStatus, input.to, user.role);
    if (!check.allowed) throw new BadRequestException(check.reason);

    // FR-08 asks for the outcome, not just the fact that it happened.
    if (input.to === 'COMPLETED' && !input.interestLevel) {
      throw new BadRequestException('Recording a completed visit requires an interest level');
    }

    const now = new Date();
    const updated = await this.prisma.client.siteVisit.update({
      where: { id },
      data: {
        status: input.to,
        ...(input.to === 'CONFIRMED' ? { confirmedAt: now } : {}),
        ...(input.to === 'CANCELLED' ? { cancelledAt: now } : {}),
        ...(input.to === 'COMPLETED'
          ? { completedAt: now, interestLevel: input.interestLevel, feedback: input.feedback }
          : {}),
      },
      include: INCLUDE,
    });

    await this.notifyCounterparty(updated, user, `Site visit ${input.to.toLowerCase()}`);
    return this.toDto(user, updated);
  }

  /**
   * Rescheduling creates a replacement rather than moving the original, so the
   * fact that a visit was moved survives in the record.
   */
  async reschedule(
    user: AuthenticatedUser,
    id: string,
    input: RescheduleVisitRequest,
  ): Promise<SiteVisit> {
    const visit = await this.prisma.client.siteVisit.findFirst({
      where: { AND: [{ id }, this.scopeFor(user)] },
      include: INCLUDE,
    });
    if (!visit) throw new NotFoundException(`No visit ${id}`);
    if (!canReschedule(visit.status as VisitStatus)) {
      throw new BadRequestException(`A ${visit.status} visit cannot be moved`);
    }
    if (new Date(input.scheduledAt) < new Date()) {
      throw new BadRequestException('A visit cannot be scheduled in the past');
    }

    const replacement = await this.prisma.client.siteVisit.create({
      data: {
        propertyId: visit.propertyId,
        requirementId: visit.requirementId,
        clientId: visit.clientId,
        brokerProfileId: visit.brokerProfileId,
        scheduledAt: new Date(input.scheduledAt),
        proposedById: user.id,
        notes: input.reason ? `Rescheduled: ${input.reason}` : visit.notes,
      },
      include: INCLUDE,
    });

    await this.prisma.client.siteVisit.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date(), rescheduledToId: replacement.id },
    });

    await this.notifyCounterparty(replacement, user, 'A site visit has been rescheduled');
    return this.toDto(user, replacement);
  }

  /** Tells whichever side did not act. */
  private async notifyCounterparty(
    visit: VisitRow,
    actor: AuthenticatedUser,
    title: string,
  ): Promise<void> {
    const recipients = new Set([visit.clientId, visit.brokerProfile.userId]);
    recipients.delete(actor.id);

    for (const userId of recipients) {
      await this.notifications.notify({
        userId,
        event: 'VISIT_SCHEDULED',
        title,
        body: `${visit.property.title} — ${visit.scheduledAt.toLocaleString('en-IN')}`,
        data: { visitId: visit.id, status: visit.status },
      });
    }
  }
}
