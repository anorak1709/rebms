import { describe, expect, it } from 'vitest';
import {
  rankMatches,
  scoreMatch,
  type MatchableProperty,
  type MatchableRequirement,
} from './matching';

const KOTHRUD = 'loc-kothrud';
const BANER = 'loc-baner';

const req = (o: Partial<MatchableRequirement> = {}): MatchableRequirement => ({
  listingType: 'SALE',
  budgetMax: 10_000_000,
  localityIds: [KOTHRUD],
  ...o,
});

const prop = (o: Partial<MatchableProperty> = {}): MatchableProperty => ({
  id: 'p1',
  status: 'AVAILABLE',
  listingType: 'SALE',
  propertyType: 'APARTMENT',
  bhk: 3,
  carpetAreaSqft: 1200,
  expectedPrice: 9_000_000,
  furnishing: 'UNFURNISHED',
  possessionStatus: 'READY_TO_MOVE',
  localityId: KOTHRUD,
  ...o,
});

describe('scoreMatch — hard filters', () => {
  it('matches a listing that clears every filter', () => {
    expect(scoreMatch(req(), prop()).matched).toBe(true);
  });

  it('never matches a listing that is not on the market', () => {
    for (const status of ['DRAFT', 'PENDING_VERIFICATION', 'REJECTED', 'SOLD', 'WITHDRAWN']) {
      expect(scoreMatch(req(), prop({ status })).matched).toBe(false);
    }
    expect(scoreMatch(req(), prop({ status: 'UNDER_NEGOTIATION' })).matched).toBe(true);
  });

  it('never matches across listing types', () => {
    expect(scoreMatch(req({ listingType: 'RENT' }), prop({ listingType: 'SALE' })).matched).toBe(
      false,
    );
  });

  it('never matches outside the requested localities', () => {
    expect(scoreMatch(req(), prop({ localityId: BANER })).matched).toBe(false);
  });

  it('never matches above budget, and allows exactly on budget', () => {
    expect(
      scoreMatch(req({ budgetMax: 8_000_000 }), prop({ expectedPrice: 9_000_000 })).matched,
    ).toBe(false);
    expect(
      scoreMatch(req({ budgetMax: 9_000_000 }), prop({ expectedPrice: 9_000_000 })).matched,
    ).toBe(true);
  });

  it('respects a budget floor when one is given', () => {
    expect(
      scoreMatch(req({ budgetMin: 9_500_000 }), prop({ expectedPrice: 9_000_000 })).matched,
    ).toBe(false);
  });

  it('imposes no locality filter when the requirement names none', () => {
    expect(scoreMatch(req({ localityIds: [] }), prop({ localityId: BANER })).matched).toBe(true);
  });
});

describe('scoreMatch — ranking', () => {
  it('scores a perfect fit at 100', () => {
    const result = scoreMatch(
      req({
        propertyType: 'APARTMENT',
        bhkMin: 3,
        bhkMax: 3,
        minAreaSqft: 1000,
        furnishing: 'UNFURNISHED',
        possessionStatus: 'READY_TO_MOVE',
      }),
      prop(),
    );
    expect(result.score).toBe(100);
  });

  it('scores an unspecific requirement at 100 too — nothing was asked for', () => {
    expect(scoreMatch(req(), prop()).score).toBe(100);
  });

  it('deducts for a category the client did not ask for', () => {
    const result = scoreMatch(req({ propertyType: 'VILLA' }), prop({ propertyType: 'APARTMENT' }));
    expect(result.matched).toBe(true);
    expect(result.score).toBe(85);
  });

  it('deducts for BHK outside the requested range', () => {
    expect(scoreMatch(req({ bhkMin: 4 }), prop({ bhk: 2 })).score).toBe(85);
  });

  it('deducts for area below the requested minimum', () => {
    expect(scoreMatch(req({ minAreaSqft: 2000 }), prop({ carpetAreaSqft: 900 })).score).toBe(90);
  });

  it('treats an unknown bhk as failing a stated range', () => {
    expect(scoreMatch(req({ bhkMin: 2 }), prop({ bhk: null })).score).toBe(85);
  });

  it('explains why it matched', () => {
    const result = scoreMatch(req({ propertyType: 'APARTMENT', minAreaSqft: 1000 }), prop());
    expect(result.reasons).toContain('Property type matches');
    expect(result.reasons).toContain('Meets the area requirement');
  });

  it('explains why it did not', () => {
    expect(scoreMatch(req({ budgetMax: 100 }), prop()).reasons).toEqual(['Above budget']);
  });
});

describe('rankMatches', () => {
  it('drops non-matches and orders best first', () => {
    const ranked = rankMatches(req({ propertyType: 'VILLA' }), [
      prop({ id: 'apartment', propertyType: 'APARTMENT' }),
      prop({ id: 'villa', propertyType: 'VILLA' }),
      prop({ id: 'too-dear', expectedPrice: 99_000_000 }),
    ]);
    expect(ranked.map((r) => r.propertyId)).toEqual(['villa', 'apartment']);
  });

  it('is reproducible when scores tie', () => {
    const properties = [prop({ id: 'zeta' }), prop({ id: 'alpha' })];
    expect(rankMatches(req(), properties).map((r) => r.propertyId)).toEqual(['alpha', 'zeta']);
    expect(rankMatches(req(), [...properties].reverse()).map((r) => r.propertyId)).toEqual([
      'alpha',
      'zeta',
    ]);
  });

  it('returns nothing when nothing fits', () => {
    expect(rankMatches(req({ budgetMax: 1 }), [prop()])).toEqual([]);
  });
});
