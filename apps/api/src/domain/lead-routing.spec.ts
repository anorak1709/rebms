import { describe, expect, it } from 'vitest';
import {
  coversTerritory,
  ineligibilityOf,
  matchesCategory,
  routeLead,
  utilisation,
  type RoutingCandidate,
} from './lead-routing';

const KOTHRUD = 'loc-kothrud';
const BANER = 'loc-baner';
const POWAI = 'loc-powai';

function broker(overrides: Partial<RoutingCandidate> = {}): RoutingCandidate {
  return {
    brokerProfileId: 'broker-a',
    licenceVerified: true,
    isAcceptingLeads: true,
    maxActiveLeads: 10,
    activeLeadCount: 0,
    territoryLocalityIds: [KOTHRUD],
    categories: [],
    ...overrides,
  };
}

const request = { localityIds: [KOTHRUD], propertyType: 'APARTMENT' } as const;

describe('ineligibilityOf', () => {
  it('accepts a verified, available, in-territory broker', () => {
    expect(ineligibilityOf(broker(), request)).toBeNull();
  });

  it('refuses a broker whose RERA licence is not verified', () => {
    expect(ineligibilityOf(broker({ licenceVerified: false }), request)).toBe('licence-unverified');
  });

  it('refuses a broker who has paused lead intake', () => {
    expect(ineligibilityOf(broker({ isAcceptingLeads: false }), request)).toBe(
      'not-accepting-leads',
    );
  });

  it('refuses a broker at their active-lead limit', () => {
    expect(ineligibilityOf(broker({ activeLeadCount: 10, maxActiveLeads: 10 }), request)).toBe(
      'at-capacity',
    );
    expect(ineligibilityOf(broker({ activeLeadCount: 9, maxActiveLeads: 10 }), request)).toBeNull();
  });

  it('refuses a broker with no territory overlap', () => {
    expect(ineligibilityOf(broker({ territoryLocalityIds: [POWAI] }), request)).toBe(
      'no-territory-overlap',
    );
  });

  it('refuses a broker who does not handle the category', () => {
    expect(ineligibilityOf(broker({ categories: ['OFFICE', 'SHOP'] }), request)).toBe(
      'category-not-handled',
    );
  });

  it('checks licence before anything else, so the reason is the root cause', () => {
    const hopeless = broker({
      licenceVerified: false,
      isAcceptingLeads: false,
      activeLeadCount: 99,
      territoryLocalityIds: [],
    });
    expect(ineligibilityOf(hopeless, request)).toBe('licence-unverified');
  });
});

describe('matchesCategory', () => {
  it('treats an unconfigured broker as handling everything', () => {
    expect(matchesCategory(broker({ categories: [] }), 'OFFICE')).toBe(true);
  });

  it('respects an explicit category list', () => {
    expect(matchesCategory(broker({ categories: ['VILLA'] }), 'VILLA')).toBe(true);
    expect(matchesCategory(broker({ categories: ['VILLA'] }), 'PLOT')).toBe(false);
  });

  it('imposes no restriction when the requirement names no category', () => {
    expect(matchesCategory(broker({ categories: ['VILLA'] }), null)).toBe(true);
    expect(matchesCategory(broker({ categories: ['VILLA'] }), undefined)).toBe(true);
  });
});

describe('coversTerritory', () => {
  it('matches on any overlapping locality', () => {
    expect(coversTerritory(broker({ territoryLocalityIds: [BANER, KOTHRUD] }), [KOTHRUD])).toBe(
      true,
    );
    expect(coversTerritory(broker({ territoryLocalityIds: [BANER] }), [KOTHRUD, BANER])).toBe(true);
  });

  it('imposes no restriction when the requirement names no locality', () => {
    expect(coversTerritory(broker({ territoryLocalityIds: [] }), [])).toBe(true);
  });
});

describe('utilisation', () => {
  it('is the share of a broker capacity already committed', () => {
    expect(utilisation(broker({ activeLeadCount: 5, maxActiveLeads: 10 }))).toBe(0.5);
  });

  it('treats a broker with no capacity as fully loaded', () => {
    expect(utilisation(broker({ maxActiveLeads: 0 }))).toBe(1);
  });
});

describe('routeLead', () => {
  it('assigns the least loaded eligible broker', () => {
    const outcome = routeLead(request, [
      broker({ brokerProfileId: 'busy', activeLeadCount: 8, maxActiveLeads: 10 }),
      broker({ brokerProfileId: 'quiet', activeLeadCount: 2, maxActiveLeads: 10 }),
    ]);
    expect(outcome).toMatchObject({ assigned: true, brokerProfileId: 'quiet' });
  });

  it('ranks by share of capacity, not by raw count', () => {
    // 8/50 is a lighter load than 5/10, despite the larger absolute number.
    const outcome = routeLead(request, [
      broker({ brokerProfileId: 'small', activeLeadCount: 5, maxActiveLeads: 10 }),
      broker({ brokerProfileId: 'large', activeLeadCount: 8, maxActiveLeads: 50 }),
    ]);
    expect(outcome).toMatchObject({ assigned: true, brokerProfileId: 'large' });
  });

  it('is deterministic when candidates are otherwise identical', () => {
    const candidates = [broker({ brokerProfileId: 'zeta' }), broker({ brokerProfileId: 'alpha' })];
    expect(routeLead(request, candidates)).toMatchObject({ brokerProfileId: 'alpha' });
    expect(routeLead(request, [...candidates].reverse())).toMatchObject({
      brokerProfileId: 'alpha',
    });
  });

  it('never assigns to an ineligible broker even when it is the only one', () => {
    const outcome = routeLead(request, [broker({ licenceVerified: false })]);
    expect(outcome.assigned).toBe(false);
  });

  it('explains what to fix when nobody qualifies', () => {
    const outcome = routeLead(request, [
      broker({ brokerProfileId: 'a', licenceVerified: false }),
      broker({ brokerProfileId: 'b', licenceVerified: false }),
      broker({ brokerProfileId: 'c', territoryLocalityIds: [POWAI] }),
    ]);
    expect(outcome.assigned).toBe(false);
    expect(outcome.reason).toContain('2 RERA licence is not verified');
    expect(outcome.reason).toContain('1 does not cover any of the requested localities');
  });

  it('says so plainly when there are no brokers at all', () => {
    expect(routeLead(request, [])).toEqual({
      assigned: false,
      reason: 'No brokers are registered',
    });
  });

  it('records why the winner was chosen', () => {
    const outcome = routeLead(request, [broker({ activeLeadCount: 3, maxActiveLeads: 12 })]);
    expect(outcome.assigned).toBe(true);
    if (outcome.assigned) {
      expect(outcome.reason).toBe('Lowest load among 1 eligible broker (3/12 active)');
    }
  });

  it('routes a category-specific requirement to the specialist', () => {
    const outcome = routeLead({ localityIds: [KOTHRUD], propertyType: 'OFFICE' }, [
      broker({ brokerProfileId: 'residential', categories: ['APARTMENT', 'VILLA'] }),
      broker({ brokerProfileId: 'commercial', categories: ['OFFICE', 'SHOP'], activeLeadCount: 9 }),
    ]);
    expect(outcome).toMatchObject({ assigned: true, brokerProfileId: 'commercial' });
  });
});
