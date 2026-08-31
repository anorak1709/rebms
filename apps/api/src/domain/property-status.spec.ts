import type { PropertyStatus, UserRole } from '@rebms/shared';
import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  canTransition,
  isPubliclySearchable,
  needsReverification,
  TERMINAL_STATUSES,
  TRANSITIONS,
} from './property-status';

const sale = { listingType: 'SALE' } as const;
const rent = { listingType: 'RENT' } as const;

const ALL_STATUSES: PropertyStatus[] = [
  'DRAFT',
  'PENDING_VERIFICATION',
  'REJECTED',
  'AVAILABLE',
  'UNDER_NEGOTIATION',
  'BOOKED',
  'SOLD',
  'RENTED',
  'WITHDRAWN',
];

describe('canTransition', () => {
  it('lets an owner submit a draft for verification', () => {
    expect(
      canTransition({ from: 'DRAFT', to: 'PENDING_VERIFICATION', role: 'OWNER', ...sale }).allowed,
    ).toBe(true);
  });

  it('refuses submission without an ownership document', () => {
    const result = canTransition({
      from: 'DRAFT',
      to: 'PENDING_VERIFICATION',
      role: 'OWNER',
      hasOwnershipDocument: false,
      ...sale,
    });
    expect(result).toEqual({
      allowed: false,
      reason: 'Upload an ownership document before submitting for verification',
    });
  });

  it('lets only an admin verify or reject', () => {
    for (const to of ['AVAILABLE', 'REJECTED'] as const) {
      expect(
        canTransition({ from: 'PENDING_VERIFICATION', to, role: 'ADMIN', ...sale }).allowed,
      ).toBe(true);
      for (const role of ['OWNER', 'BROKER', 'CLIENT'] as UserRole[]) {
        expect(canTransition({ from: 'PENDING_VERIFICATION', to, role, ...sale }).allowed).toBe(
          false,
        );
      }
    }
  });

  it('never lets an owner publish their own listing directly', () => {
    expect(canTransition({ from: 'DRAFT', to: 'AVAILABLE', role: 'OWNER', ...sale }).allowed).toBe(
      false,
    );
    expect(
      canTransition({ from: 'PENDING_VERIFICATION', to: 'AVAILABLE', role: 'OWNER', ...sale })
        .allowed,
    ).toBe(false);
  });

  it('lets a rejected listing be fixed and resubmitted', () => {
    expect(
      canTransition({ from: 'REJECTED', to: 'PENDING_VERIFICATION', role: 'OWNER', ...sale })
        .allowed,
    ).toBe(true);
  });

  it('matches the closing state to the listing type', () => {
    expect(canTransition({ from: 'BOOKED', to: 'SOLD', role: 'BROKER', ...sale }).allowed).toBe(
      true,
    );
    expect(canTransition({ from: 'BOOKED', to: 'RENTED', role: 'BROKER', ...sale }).allowed).toBe(
      false,
    );
    expect(canTransition({ from: 'BOOKED', to: 'RENTED', role: 'BROKER', ...rent }).allowed).toBe(
      true,
    );
    expect(canTransition({ from: 'BOOKED', to: 'SOLD', role: 'BROKER', ...rent }).allowed).toBe(
      false,
    );
  });

  it('treats sold and rented as terminal', () => {
    for (const from of TERMINAL_STATUSES) {
      for (const to of ALL_STATUSES) {
        expect(canTransition({ from, to, role: 'ADMIN', ...sale }).allowed).toBe(false);
      }
    }
  });

  it('refuses a no-op transition', () => {
    expect(canTransition({ from: 'AVAILABLE', to: 'AVAILABLE', role: 'ADMIN', ...sale })).toEqual({
      allowed: false,
      reason: 'The listing is already AVAILABLE',
    });
  });

  it('refuses every unlisted pair', () => {
    for (const from of ALL_STATUSES) {
      for (const to of ALL_STATUSES) {
        if (from === to) continue;
        const declared = TRANSITIONS.some((t) => t.from === from && t.to === to);
        if (declared) continue;
        // ADMIN is the most permissive role; if even it is refused, nobody can.
        expect(canTransition({ from, to, role: 'ADMIN', ...sale }).allowed).toBe(false);
      }
    }
  });

  it('gives a client no transition at all', () => {
    for (const { from, to } of TRANSITIONS) {
      expect(canTransition({ from, to, role: 'CLIENT', ...sale }).allowed).toBe(false);
    }
  });
});

describe('allowedTransitions', () => {
  it('offers an owner withdraw and submit from draft', () => {
    expect(allowedTransitions('DRAFT', 'OWNER', 'SALE').sort()).toEqual([
      'PENDING_VERIFICATION',
      'WITHDRAWN',
    ]);
  });

  it('offers nothing from a terminal state', () => {
    expect(allowedTransitions('SOLD', 'ADMIN', 'SALE')).toEqual([]);
  });

  it('omits the closing state that does not match the listing type', () => {
    expect(allowedTransitions('BOOKED', 'BROKER', 'RENT').sort()).toEqual(['AVAILABLE', 'RENTED']);
  });
});

describe('isPubliclySearchable', () => {
  it('exposes only verified, marketable listings', () => {
    expect(isPubliclySearchable('AVAILABLE')).toBe(true);
    expect(isPubliclySearchable('UNDER_NEGOTIATION')).toBe(true);
  });

  it('hides everything that has not passed verification', () => {
    for (const status of ['DRAFT', 'PENDING_VERIFICATION', 'REJECTED'] as PropertyStatus[]) {
      expect(isPubliclySearchable(status)).toBe(false);
    }
  });

  it('hides listings that are no longer on the market', () => {
    for (const status of ['BOOKED', 'SOLD', 'RENTED', 'WITHDRAWN'] as PropertyStatus[]) {
      expect(isPubliclySearchable(status)).toBe(false);
    }
  });
});

describe('needsReverification', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

  it('flags an available listing idle for 90 days', () => {
    expect(needsReverification('AVAILABLE', daysAgo(90), now)).toBe(true);
    expect(needsReverification('AVAILABLE', daysAgo(120), now)).toBe(true);
  });

  it('leaves a recently active listing alone', () => {
    expect(needsReverification('AVAILABLE', daysAgo(89), now)).toBe(false);
  });

  it('ignores listings that are not live', () => {
    for (const status of ['DRAFT', 'WITHDRAWN', 'SOLD', 'BOOKED'] as PropertyStatus[]) {
      expect(needsReverification(status, daysAgo(365), now)).toBe(false);
    }
  });
});
