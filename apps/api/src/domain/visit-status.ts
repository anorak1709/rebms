import type { UserRole } from '@rebms/shared';

export type VisitStatus = 'PROPOSED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

/**
 * FR-08: propose, confirm, reschedule and cancel; capture the outcome.
 *
 * Same table-of-arrows shape as the property lifecycle, for the same reason:
 * every legal move is listed, anything absent is refused, and adding one is a
 * visible edit here rather than a new branch buried in a service.
 */
interface Transition {
  from: VisitStatus;
  to: VisitStatus;
  roles: readonly UserRole[];
  label: string;
}

const ANYONE_INVOLVED = ['CLIENT', 'BROKER', 'OWNER', 'ADMIN'] as const;
const BROKER_OR_ADMIN = ['BROKER', 'ADMIN'] as const;

export const VISIT_TRANSITIONS: readonly Transition[] = [
  // Whoever did not propose it confirms it; the owner has to agree to a viewing
  // of their property, so they can confirm too.
  { from: 'PROPOSED', to: 'CONFIRMED', roles: ANYONE_INVOLVED, label: 'confirm' },
  { from: 'PROPOSED', to: 'CANCELLED', roles: ANYONE_INVOLVED, label: 'cancel' },

  { from: 'CONFIRMED', to: 'COMPLETED', roles: BROKER_OR_ADMIN, label: 'record the outcome' },
  { from: 'CONFIRMED', to: 'CANCELLED', roles: ANYONE_INVOLVED, label: 'cancel' },
  // Only the broker was there to know nobody turned up.
  { from: 'CONFIRMED', to: 'NO_SHOW', roles: BROKER_OR_ADMIN, label: 'record a no-show' },
];

export const TERMINAL_VISIT_STATUSES: readonly VisitStatus[] = [
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

export type VisitCheck = { allowed: true } | { allowed: false; reason: string };

export function canTransitionVisit(from: VisitStatus, to: VisitStatus, role: UserRole): VisitCheck {
  if (from === to) return { allowed: false, reason: `The visit is already ${from}` };

  const match = VISIT_TRANSITIONS.find((t) => t.from === from && t.to === to);
  if (!match) return { allowed: false, reason: `A visit cannot move from ${from} to ${to}` };
  if (!match.roles.includes(role)) {
    return { allowed: false, reason: `Only ${match.roles.join(' or ')} may ${match.label}` };
  }
  return { allowed: true };
}

export function allowedVisitTransitions(from: VisitStatus, role: UserRole): VisitStatus[] {
  return VISIT_TRANSITIONS.filter((t) => t.from === from && t.roles.includes(role)).map(
    (t) => t.to,
  );
}

/** A visit can only be moved while it has not already happened. */
export function canReschedule(status: VisitStatus): boolean {
  return status === 'PROPOSED' || status === 'CONFIRMED';
}
