import type { PropertyType } from '@rebms/shared';

/**
 * FR-05: "assign it to a broker using territory and current-load rules".
 *
 * Everything the rule needs, and nothing else — no Prisma rows, no request
 * context. The routing decision is the part of this system most likely to be
 * argued about after the fact, so it is a pure function with an explained
 * outcome rather than a query with an ORDER BY.
 */
export interface RoutingCandidate {
  brokerProfileId: string;
  /** RERA licence checked by an administrator (FR-04). */
  licenceVerified: boolean;
  isAcceptingLeads: boolean;
  maxActiveLeads: number;
  activeLeadCount: number;
  territoryLocalityIds: readonly string[];
  /** Empty means no category restriction — see `matchesCategory`. */
  categories: readonly PropertyType[];
}

export interface RoutingRequest {
  localityIds: readonly string[];
  propertyType?: PropertyType | null;
}

export type Ineligibility =
  | 'licence-unverified'
  | 'not-accepting-leads'
  | 'at-capacity'
  | 'no-territory-overlap'
  | 'category-not-handled';

export const INELIGIBILITY_REASONS: Record<Ineligibility, string> = {
  'licence-unverified': 'RERA licence is not verified',
  'not-accepting-leads': 'not currently accepting leads',
  'at-capacity': 'already at their active-lead limit',
  'no-territory-overlap': 'does not cover any of the requested localities',
  'category-not-handled': 'does not handle this property category',
};

/**
 * A broker with no categories configured handles everything.
 *
 * FR-05 routes on territory and load; categories come from FR-04's optional
 * configuration. Treating "unconfigured" as "handles nothing" would mean a
 * freshly onboarded broker silently receives no leads, which looks like a bug
 * in routing rather than a gap in setup.
 */
export function matchesCategory(
  candidate: RoutingCandidate,
  propertyType: PropertyType | null | undefined,
): boolean {
  if (!propertyType) return true;
  if (candidate.categories.length === 0) return true;
  return candidate.categories.includes(propertyType);
}

export function coversTerritory(
  candidate: RoutingCandidate,
  localityIds: readonly string[],
): boolean {
  if (localityIds.length === 0) return true;
  return localityIds.some((id) => candidate.territoryLocalityIds.includes(id));
}

/** Why a candidate cannot take this lead, or null if they can. */
export function ineligibilityOf(
  candidate: RoutingCandidate,
  request: RoutingRequest,
): Ineligibility | null {
  if (!candidate.licenceVerified) return 'licence-unverified';
  if (!candidate.isAcceptingLeads) return 'not-accepting-leads';
  if (candidate.activeLeadCount >= candidate.maxActiveLeads) return 'at-capacity';
  if (!coversTerritory(candidate, request.localityIds)) return 'no-territory-overlap';
  if (!matchesCategory(candidate, request.propertyType)) return 'category-not-handled';
  return null;
}

/**
 * Share of a broker's own capacity that is already committed.
 *
 * Ranking on this rather than on the raw count spreads work fairly between
 * brokers of different sizes: 5 leads out of 10 is busier than 8 out of 50, and
 * ranking by count alone would keep feeding the larger desk until it filled.
 */
export function utilisation(candidate: RoutingCandidate): number {
  if (candidate.maxActiveLeads <= 0) return 1;
  return candidate.activeLeadCount / candidate.maxActiveLeads;
}

export type RoutingOutcome =
  { assigned: true; brokerProfileId: string; reason: string } | { assigned: false; reason: string };

/**
 * Picks the broker for a requirement, or explains why nobody qualifies.
 *
 * Deterministic: given the same candidates it always returns the same broker,
 * so a disputed assignment can be replayed rather than guessed at.
 */
export function routeLead(
  request: RoutingRequest,
  candidates: readonly RoutingCandidate[],
): RoutingOutcome {
  if (candidates.length === 0) {
    return { assigned: false, reason: 'No brokers are registered' };
  }

  const eligible: RoutingCandidate[] = [];
  const rejected = new Map<Ineligibility, number>();

  for (const candidate of candidates) {
    const reason = ineligibilityOf(candidate, request);
    if (reason === null) eligible.push(candidate);
    else rejected.set(reason, (rejected.get(reason) ?? 0) + 1);
  }

  if (eligible.length === 0) {
    // Summarised so an administrator can see what to fix — widen a territory,
    // raise a cap, verify a licence — rather than just "unassigned".
    const summary = [...rejected.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => `${count} ${INELIGIBILITY_REASONS[reason]}`)
      .join('; ');
    return { assigned: false, reason: `No eligible broker: ${summary}` };
  }

  const [winner] = [...eligible].sort(
    (a, b) =>
      utilisation(a) - utilisation(b) ||
      a.activeLeadCount - b.activeLeadCount ||
      // Final tie-break on id, purely to make the outcome reproducible.
      a.brokerProfileId.localeCompare(b.brokerProfileId),
  );

  const chosen = winner!;
  return {
    assigned: true,
    brokerProfileId: chosen.brokerProfileId,
    reason:
      `Lowest load among ${eligible.length} eligible broker${eligible.length > 1 ? 's' : ''} ` +
      `(${chosen.activeLeadCount}/${chosen.maxActiveLeads} active)`,
  };
}
