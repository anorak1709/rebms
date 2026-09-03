import { Injectable, Logger } from '@nestjs/common';
import type { RequirementMatch } from '@rebms/shared';
import { rankMatches, type MatchableProperty } from '../domain/matching';
import { toSummary } from '../properties/properties.mapper';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * ponytail: candidate listings are pre-filtered in SQL on the hard criteria
 * that are cheap to express (status, listing type, locality, budget ceiling),
 * then scored in memory. Ceiling is a few thousand candidates per requirement;
 * if a locality ever holds more than that, push the scoring into the search
 * index instead of the database.
 */
const CANDIDATE_LIMIT = 2_000;

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Recomputes matches for one requirement and tells the assigned broker about
   * anything genuinely new.
   *
   * "New" is why matches are stored: without a previous row there is no way to
   * distinguish a fresh match from one the broker has already seen, and the
   * notification would repeat on every run.
   */
  async refresh(requirementId: string): Promise<number> {
    const requirement = await this.prisma.client.requirement.findUnique({
      where: { id: requirementId },
      include: { localities: true },
    });
    if (!requirement || requirement.status === 'CANCELLED') return 0;

    const localityIds = requirement.localities.map((l) => l.localityId);

    const candidates = await this.prisma.client.property.findMany({
      where: {
        status: { in: ['AVAILABLE', 'UNDER_NEGOTIATION'] },
        listingType: requirement.listingType,
        expectedPrice: { lte: requirement.budgetMax },
        ...(localityIds.length ? { localityId: { in: localityIds } } : {}),
      },
      take: CANDIDATE_LIMIT,
    });

    const ranked = rankMatches(
      {
        listingType: requirement.listingType,
        propertyType: requirement.propertyType,
        bhkMin: requirement.bhkMin,
        bhkMax: requirement.bhkMax,
        budgetMin: requirement.budgetMin ? Number(requirement.budgetMin) : null,
        budgetMax: Number(requirement.budgetMax),
        minAreaSqft: requirement.minAreaSqft,
        furnishing: requirement.furnishing,
        possessionStatus: requirement.possessionStatus,
        localityIds,
      },
      candidates.map((p): MatchableProperty => ({
        id: p.id,
        status: p.status,
        listingType: p.listingType,
        propertyType: p.propertyType,
        bhk: p.bhk,
        carpetAreaSqft: p.carpetAreaSqft,
        expectedPrice: Number(p.expectedPrice),
        furnishing: p.furnishing,
        possessionStatus: p.possessionStatus,
        localityId: p.localityId,
      })),
    );

    const existing = new Set(
      (
        await this.prisma.client.requirementMatch.findMany({
          where: { requirementId },
          select: { propertyId: true },
        })
      ).map((m) => m.propertyId),
    );

    const fresh = ranked.filter((r) => !existing.has(r.propertyId));

    for (const match of ranked) {
      await this.prisma.client.requirementMatch.upsert({
        where: { requirementId_propertyId: { requirementId, propertyId: match.propertyId } },
        update: { score: match.score, reasons: match.reasons },
        create: {
          requirementId,
          propertyId: match.propertyId,
          score: match.score,
          reasons: match.reasons,
        },
      });
    }

    if (fresh.length > 0 && requirement.assignedBrokerProfileId) {
      const broker = await this.prisma.client.brokerProfile.findUnique({
        where: { id: requirement.assignedBrokerProfileId },
        select: { userId: true },
      });
      if (broker) {
        await this.prisma.client.requirementMatch.updateMany({
          where: { requirementId, propertyId: { in: fresh.map((f) => f.propertyId) } },
          data: { notifiedAt: new Date() },
        });
        await this.notifications.notify({
          userId: broker.userId,
          event: 'NEW_MATCHES',
          title: `${fresh.length} new match${fresh.length > 1 ? 'es' : ''} for a client requirement`,
          body: `Top match scores ${fresh[0]!.score}/100: ${fresh[0]!.reasons.join(', ')}.`,
          data: { requirementId, propertyIds: fresh.map((f) => f.propertyId) },
        });
      }
    }

    this.logger.debug(
      `Requirement ${requirementId}: ${ranked.length} matches, ${fresh.length} new`,
    );
    return fresh.length;
  }

  /** Every open requirement that could plausibly want this listing. */
  async refreshForProperty(propertyId: string): Promise<void> {
    const property = await this.prisma.client.property.findUnique({ where: { id: propertyId } });
    if (!property) return;

    const requirements = await this.prisma.client.requirement.findMany({
      where: {
        status: { in: ['NEW', 'ASSIGNED', 'IN_PROGRESS'] },
        listingType: property.listingType,
        budgetMax: { gte: property.expectedPrice },
        localities: { some: { localityId: property.localityId } },
      },
      select: { id: true },
      take: CANDIDATE_LIMIT,
    });

    for (const requirement of requirements) {
      await this.refresh(requirement.id);
    }
  }

  async listFor(requirementId: string): Promise<RequirementMatch[]> {
    const matches = await this.prisma.client.requirementMatch.findMany({
      where: { requirementId, dismissedAt: null },
      include: { property: { include: { locality: true, images: true } } },
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }],
      take: 100,
    });

    return matches.map((match) => ({
      id: match.id,
      score: match.score,
      reasons: match.reasons,
      notifiedAt: match.notifiedAt?.toISOString() ?? null,
      dismissedAt: match.dismissedAt?.toISOString() ?? null,
      createdAt: match.createdAt.toISOString(),
      property: toSummary(match.property),
    }));
  }
}
