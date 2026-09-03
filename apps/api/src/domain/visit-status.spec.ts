import type { UserRole } from '@rebms/shared';
import { describe, expect, it } from 'vitest';
import {
  allowedVisitTransitions,
  canReschedule,
  canTransitionVisit,
  TERMINAL_VISIT_STATUSES,
  VISIT_TRANSITIONS,
  type VisitStatus,
} from './visit-status';

const ALL: VisitStatus[] = ['PROPOSED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

describe('canTransitionVisit', () => {
  it('lets a client confirm a proposed visit', () => {
    expect(canTransitionVisit('PROPOSED', 'CONFIRMED', 'CLIENT').allowed).toBe(true);
  });

  it('lets the owner confirm — it is their property being viewed', () => {
    expect(canTransitionVisit('PROPOSED', 'CONFIRMED', 'OWNER').allowed).toBe(true);
  });

  it('only lets a broker or admin record the outcome', () => {
    expect(canTransitionVisit('CONFIRMED', 'COMPLETED', 'BROKER').allowed).toBe(true);
    expect(canTransitionVisit('CONFIRMED', 'COMPLETED', 'CLIENT').allowed).toBe(false);
    expect(canTransitionVisit('CONFIRMED', 'NO_SHOW', 'CLIENT').allowed).toBe(false);
  });

  it('cannot complete a visit that was never confirmed', () => {
    expect(canTransitionVisit('PROPOSED', 'COMPLETED', 'ADMIN').allowed).toBe(false);
  });

  it('treats completed, cancelled and no-show as terminal', () => {
    for (const from of TERMINAL_VISIT_STATUSES) {
      for (const to of ALL) {
        expect(canTransitionVisit(from, to, 'ADMIN').allowed).toBe(false);
      }
    }
  });

  it('refuses a no-op', () => {
    expect(canTransitionVisit('CONFIRMED', 'CONFIRMED', 'ADMIN')).toEqual({
      allowed: false,
      reason: 'The visit is already CONFIRMED',
    });
  });

  it('refuses every pair not in the table', () => {
    for (const from of ALL) {
      for (const to of ALL) {
        if (from === to) continue;
        if (VISIT_TRANSITIONS.some((t) => t.from === from && t.to === to)) continue;
        expect(canTransitionVisit(from, to, 'ADMIN').allowed).toBe(false);
      }
    }
  });

  it('lets everyone involved cancel', () => {
    for (const role of ['CLIENT', 'BROKER', 'OWNER', 'ADMIN'] as UserRole[]) {
      expect(canTransitionVisit('CONFIRMED', 'CANCELLED', role).allowed).toBe(true);
    }
  });
});

describe('allowedVisitTransitions', () => {
  it('offers a client confirm and cancel from proposed', () => {
    expect(allowedVisitTransitions('PROPOSED', 'CLIENT').sort()).toEqual([
      'CANCELLED',
      'CONFIRMED',
    ]);
  });

  it('offers a client only cancel once confirmed', () => {
    expect(allowedVisitTransitions('CONFIRMED', 'CLIENT')).toEqual(['CANCELLED']);
  });

  it('offers nothing from a terminal state', () => {
    expect(allowedVisitTransitions('COMPLETED', 'ADMIN')).toEqual([]);
  });
});

describe('canReschedule', () => {
  it('allows moving a visit that has not happened yet', () => {
    expect(canReschedule('PROPOSED')).toBe(true);
    expect(canReschedule('CONFIRMED')).toBe(true);
  });

  it('refuses to move one that already concluded', () => {
    for (const status of TERMINAL_VISIT_STATUSES) {
      expect(canReschedule(status)).toBe(false);
    }
  });
});
