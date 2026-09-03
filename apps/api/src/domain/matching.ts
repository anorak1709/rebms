import type { Furnishing, ListingType, PossessionStatus, PropertyType } from '@rebms/shared';
import { isPubliclySearchable } from './property-status';

/**
 * FR-07: "ranks available listings against a stored requirement".
 *
 * Two-stage on purpose. Hard filters decide *membership* — a listing that fails
 * one is not a weak match, it is not a match, and showing it would waste the
 * broker's time and the client's. The score only orders what survived.
 */
export interface MatchableRequirement {
  listingType: ListingType;
  propertyType?: PropertyType | null;
  bhkMin?: number | null;
  bhkMax?: number | null;
  budgetMin?: number | null;
  budgetMax: number;
  minAreaSqft?: number | null;
  furnishing?: Furnishing | null;
  possessionStatus?: PossessionStatus | null;
  localityIds: readonly string[];
}

export interface MatchableProperty {
  id: string;
  status: string;
  listingType: ListingType;
  propertyType: PropertyType;
  bhk: number | null;
  carpetAreaSqft: number | null;
  expectedPrice: number;
  furnishing: Furnishing;
  possessionStatus: PossessionStatus;
  localityId: string;
}

export interface MatchResult {
  matched: boolean;
  score: number;
  reasons: string[];
}

/** Points awarded per soft criterion. They sum to 100 with the base. */
const WEIGHTS = {
  base: 50,
  propertyType: 15,
  bhk: 15,
  area: 10,
  furnishing: 5,
  possession: 5,
} as const;

const NO_MATCH = (reason: string): MatchResult => ({ matched: false, score: 0, reasons: [reason] });

export function scoreMatch(
  requirement: MatchableRequirement,
  property: MatchableProperty,
): MatchResult {
  // --- hard filters ---------------------------------------------------------
  if (!isPubliclySearchable(property.status as Parameters<typeof isPubliclySearchable>[0])) {
    return NO_MATCH('Listing is not on the market');
  }
  if (property.listingType !== requirement.listingType) {
    return NO_MATCH('Wrong listing type');
  }
  if (
    requirement.localityIds.length > 0 &&
    !requirement.localityIds.includes(property.localityId)
  ) {
    return NO_MATCH('Outside the requested localities');
  }
  if (property.expectedPrice > requirement.budgetMax) {
    return NO_MATCH('Above budget');
  }
  if (requirement.budgetMin != null && property.expectedPrice < requirement.budgetMin) {
    return NO_MATCH('Below the stated budget floor');
  }

  // --- scoring --------------------------------------------------------------
  let score = WEIGHTS.base;
  const reasons: string[] = ['In budget and in a requested locality'];

  if (!requirement.propertyType || requirement.propertyType === property.propertyType) {
    score += WEIGHTS.propertyType;
    if (requirement.propertyType) reasons.push('Property type matches');
  }

  const bhkOk =
    (requirement.bhkMin == null || (property.bhk != null && property.bhk >= requirement.bhkMin)) &&
    (requirement.bhkMax == null || (property.bhk != null && property.bhk <= requirement.bhkMax));
  if (bhkOk) {
    score += WEIGHTS.bhk;
    if (requirement.bhkMin != null || requirement.bhkMax != null) reasons.push('BHK in range');
  }

  if (
    requirement.minAreaSqft == null ||
    (property.carpetAreaSqft != null && property.carpetAreaSqft >= requirement.minAreaSqft)
  ) {
    score += WEIGHTS.area;
    if (requirement.minAreaSqft != null) reasons.push('Meets the area requirement');
  }

  if (!requirement.furnishing || requirement.furnishing === property.furnishing) {
    score += WEIGHTS.furnishing;
    if (requirement.furnishing) reasons.push('Furnishing matches');
  }

  if (!requirement.possessionStatus || requirement.possessionStatus === property.possessionStatus) {
    score += WEIGHTS.possession;
    if (requirement.possessionStatus) reasons.push('Possession status matches');
  }

  return { matched: true, score: Math.min(score, 100), reasons };
}

/** Best matches first; ties broken by id so the ranking is reproducible. */
export function rankMatches(
  requirement: MatchableRequirement,
  properties: readonly MatchableProperty[],
): (MatchResult & { propertyId: string })[] {
  return properties
    .map((property) => ({ ...scoreMatch(requirement, property), propertyId: property.id }))
    .filter((result) => result.matched)
    .sort((a, b) => b.score - a.score || a.propertyId.localeCompare(b.propertyId));
}
