import { SearchQuery } from '@rebms/shared';
import { describe, expect, it } from 'vitest';
import { isPubliclySearchable } from './property-status';
import { buildSearchFilters, PUBLIC_STATUSES, SORT_EXPRESSIONS } from './search-filters';

const parse = (input: Record<string, unknown>) => SearchQuery.parse(input);

describe('buildSearchFilters', () => {
  it('always constrains to public statuses, even with no filters', () => {
    expect(buildSearchFilters(parse({}))[0]).toBe('status IN [AVAILABLE, UNDER_NEGOTIATION]');
  });

  it('keeps the status clause no matter what the caller asks for', () => {
    const filters = buildSearchFilters(
      parse({ city: 'Pune', bhk: 3, minPrice: 100, propertyType: 'VILLA' }),
    );
    expect(filters[0]).toContain('status IN');
  });

  it('agrees with the property-status domain rule about what is public', () => {
    for (const status of PUBLIC_STATUSES) {
      expect(isPubliclySearchable(status)).toBe(true);
    }
    for (const status of ['DRAFT', 'PENDING_VERIFICATION', 'REJECTED', 'SOLD'] as const) {
      expect(isPubliclySearchable(status)).toBe(false);
      expect(PUBLIC_STATUSES).not.toContain(status);
    }
  });

  it('quotes string values so a crafted city cannot inject a clause', () => {
    const filters = buildSearchFilters(parse({ city: 'Pune" OR status = "DRAFT' }));
    const cityClause = filters.find((f) => f.startsWith('city ='));
    expect(cityClause).toBe('city = "Pune\\" OR status = \\"DRAFT"');
    // The injected text stays inside the quoted literal: exactly one clause is
    // an actual status constraint, and it is the one the builder added.
    const statusClauses = filters.filter((f) => f.startsWith('status '));
    expect(statusClauses).toEqual(['status IN [AVAILABLE, UNDER_NEGOTIATION]']);
  });

  it('passes enum filters through unquoted, since zod already constrained them', () => {
    const filters = buildSearchFilters(
      parse({
        listingType: 'RENT',
        propertyType: 'OFFICE',
        furnishing: 'SEMI_FURNISHED',
        possessionStatus: 'UNDER_CONSTRUCTION',
        localityId: '11111111-1111-4111-8111-111111111111',
      }),
    );
    expect(filters).toContain('listingType = RENT');
    expect(filters).toContain('propertyType = OFFICE');
    expect(filters).toContain('furnishing = SEMI_FURNISHED');
    expect(filters).toContain('possessionStatus = UNDER_CONSTRUCTION');
    expect(filters).toContain('localityId = "11111111-1111-4111-8111-111111111111"');
  });

  it('omits every optional clause when nothing is supplied', () => {
    expect(buildSearchFilters(parse({}))).toHaveLength(1);
  });

  it('emits numeric comparisons for price and area', () => {
    const filters = buildSearchFilters(parse({ minPrice: 500000, maxPrice: 900000, minArea: 700 }));
    expect(filters).toContain('expectedPriceValue >= 500000');
    expect(filters).toContain('expectedPriceValue <= 900000');
    expect(filters).toContain('carpetAreaSqft >= 700');
  });

  it('includes bhk = 0, which is falsy but meaningful', () => {
    expect(buildSearchFilters(parse({ bhk: 0 }))).toContain('bhk = 0');
  });

  it('adds a geo clause only when the point and radius are all present', () => {
    const full = buildSearchFilters(parse({ lat: 18.5, lng: 73.8, radiusMetres: 5000 }));
    expect(full).toContain('_geoRadius(18.5, 73.8, 5000)');

    for (const partial of [{ lat: 18.5 }, { lat: 18.5, lng: 73.8 }, { radiusMetres: 5000 }]) {
      expect(buildSearchFilters(parse(partial)).some((f) => f.includes('_geoRadius'))).toBe(false);
    }
  });
});

describe('SORT_EXPRESSIONS', () => {
  it('leaves relevance to the engine', () => {
    expect(SORT_EXPRESSIONS.relevance).toBeUndefined();
  });

  it('covers every sort the contract allows', () => {
    for (const sort of SearchQuery.shape.sort.removeDefault().options) {
      expect(sort in SORT_EXPRESSIONS).toBe(true);
    }
  });

  it('sorts price in both directions on the numeric field', () => {
    expect(SORT_EXPRESSIONS.price_asc).toEqual(['expectedPriceValue:asc']);
    expect(SORT_EXPRESSIONS.price_desc).toEqual(['expectedPriceValue:desc']);
  });
});
