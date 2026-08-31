import type { SearchQuery } from '@rebms/shared';

/**
 * The statuses the public catalogue exposes. Mirrors isPubliclySearchable in
 * property-status, and is asserted against it in the tests.
 */
export const PUBLIC_STATUSES = ['AVAILABLE', 'UNDER_NEGOTIATION'] as const;

/**
 * Builds the Meilisearch filter expression for a search.
 *
 * Pure, and separated from the service for two reasons: the status clause is a
 * security control that deserves a test of its own, and string values are
 * embedded into a filter DSL, which is a place where quoting mistakes turn into
 * injection.
 */
export function buildSearchFilters(query: SearchQuery): string[] {
  // Always first, and never derived from user input: whatever else a caller
  // asks for, they only ever search public inventory.
  const filters: string[] = [`status IN [${PUBLIC_STATUSES.join(', ')}]`];

  // JSON.stringify quotes and escapes; concatenating raw user text here would
  // let a crafted city name close the string and append its own clause.
  if (query.city) filters.push(`city = ${JSON.stringify(query.city)}`);
  if (query.localityId) filters.push(`localityId = ${JSON.stringify(query.localityId)}`);

  // These come from zod enums, so they are already constrained to known values.
  if (query.listingType) filters.push(`listingType = ${query.listingType}`);
  if (query.propertyType) filters.push(`propertyType = ${query.propertyType}`);
  if (query.furnishing) filters.push(`furnishing = ${query.furnishing}`);
  if (query.possessionStatus) filters.push(`possessionStatus = ${query.possessionStatus}`);

  if (query.bhk !== undefined) filters.push(`bhk = ${query.bhk}`);
  if (query.minPrice !== undefined) filters.push(`expectedPriceValue >= ${query.minPrice}`);
  if (query.maxPrice !== undefined) filters.push(`expectedPriceValue <= ${query.maxPrice}`);
  if (query.minArea !== undefined) filters.push(`carpetAreaSqft >= ${query.minArea}`);

  // Radius search needs all three parts; a partial set is ignored rather than
  // guessed at.
  if (query.lat !== undefined && query.lng !== undefined && query.radiusMetres !== undefined) {
    filters.push(`_geoRadius(${query.lat}, ${query.lng}, ${query.radiusMetres})`);
  }

  return filters;
}

/** Meilisearch sort expressions per supported sort order. */
export const SORT_EXPRESSIONS: Record<SearchQuery['sort'], string[] | undefined> = {
  relevance: undefined,
  price_asc: ['expectedPriceValue:asc'],
  price_desc: ['expectedPriceValue:desc'],
  newest: ['publishedAtTs:desc'],
  area_desc: ['carpetAreaSqft:desc'],
};
