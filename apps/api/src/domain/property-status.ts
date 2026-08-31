import type { ListingType, PropertyStatus, UserRole } from '@rebms/shared';

/**
 * The property lifecycle, as a table rather than as scattered `if` statements.
 *
 * Every arrow the product allows is listed here with the roles that may take
 * it. Anything absent is refused — a listing cannot reach a state by an
 * unforeseen route, and adding a route is a visible edit to this file.
 */
interface Transition {
  from: PropertyStatus;
  to: PropertyStatus;
  roles: readonly UserRole[];
  /** Human-readable reason, surfaced when a caller asks for a bad move. */
  label: string;
}

const OWNER_OR_ADMIN = ['OWNER', 'ADMIN'] as const;
const BROKER_OR_ADMIN = ['BROKER', 'ADMIN'] as const;

export const TRANSITIONS: readonly Transition[] = [
  // Owner prepares and submits.
  {
    from: 'DRAFT',
    to: 'PENDING_VERIFICATION',
    roles: OWNER_OR_ADMIN,
    label: 'submit for verification',
  },
  { from: 'DRAFT', to: 'WITHDRAWN', roles: OWNER_OR_ADMIN, label: 'withdraw' },

  // FR-03: the administrator decides.
  { from: 'PENDING_VERIFICATION', to: 'AVAILABLE', roles: ['ADMIN'], label: 'verify' },
  { from: 'PENDING_VERIFICATION', to: 'REJECTED', roles: ['ADMIN'], label: 'reject' },

  // A rejected listing is fixed and resubmitted rather than recreated, so its
  // history and its identity survive.
  { from: 'REJECTED', to: 'PENDING_VERIFICATION', roles: OWNER_OR_ADMIN, label: 'resubmit' },
  { from: 'REJECTED', to: 'WITHDRAWN', roles: OWNER_OR_ADMIN, label: 'withdraw' },

  // Live inventory.
  { from: 'AVAILABLE', to: 'UNDER_NEGOTIATION', roles: BROKER_OR_ADMIN, label: 'open negotiation' },
  { from: 'AVAILABLE', to: 'WITHDRAWN', roles: OWNER_OR_ADMIN, label: 'withdraw' },
  // The 90-day idle rule sends a listing back for re-verification.
  { from: 'AVAILABLE', to: 'PENDING_VERIFICATION', roles: ['ADMIN'], label: 're-verify' },

  {
    from: 'UNDER_NEGOTIATION',
    to: 'AVAILABLE',
    roles: BROKER_OR_ADMIN,
    label: 'negotiation ended',
  },
  { from: 'UNDER_NEGOTIATION', to: 'BOOKED', roles: BROKER_OR_ADMIN, label: 'record booking' },
  { from: 'UNDER_NEGOTIATION', to: 'WITHDRAWN', roles: OWNER_OR_ADMIN, label: 'withdraw' },

  { from: 'BOOKED', to: 'SOLD', roles: BROKER_OR_ADMIN, label: 'close sale' },
  { from: 'BOOKED', to: 'RENTED', roles: BROKER_OR_ADMIN, label: 'close rental' },
  { from: 'BOOKED', to: 'AVAILABLE', roles: BROKER_OR_ADMIN, label: 'booking cancelled' },

  // A withdrawn listing returns as a draft, so it goes through verification again.
  { from: 'WITHDRAWN', to: 'DRAFT', roles: OWNER_OR_ADMIN, label: 'relist' },
];

/** SOLD and RENTED are terminal: the transaction they record already happened. */
export const TERMINAL_STATUSES: readonly PropertyStatus[] = ['SOLD', 'RENTED'];

export interface TransitionRequest {
  from: PropertyStatus;
  to: PropertyStatus;
  role: UserRole;
  listingType: ListingType;
  /**
   * FR-03 has the administrator review the ownership document, so a listing
   * cannot enter the queue without one to review.
   */
  hasOwnershipDocument?: boolean;
}

export type TransitionCheck = { allowed: true } | { allowed: false; reason: string };

export function canTransition(request: TransitionRequest): TransitionCheck {
  const { from, to, role, listingType, hasOwnershipDocument } = request;

  if (from === to) {
    return { allowed: false, reason: `The listing is already ${from}` };
  }

  const match = TRANSITIONS.find((t) => t.from === from && t.to === to);
  if (!match) {
    return { allowed: false, reason: `A listing cannot move from ${from} to ${to}` };
  }

  if (!match.roles.includes(role)) {
    return {
      allowed: false,
      reason: `Only ${match.roles.join(' or ')} may ${match.label}`,
    };
  }

  if (to === 'PENDING_VERIFICATION' && hasOwnershipDocument === false) {
    return {
      allowed: false,
      reason: 'Upload an ownership document before submitting for verification',
    };
  }

  // A sale does not end in RENTED, and a rental does not end in SOLD.
  if (to === 'SOLD' && listingType !== 'SALE') {
    return { allowed: false, reason: 'Only a sale listing can be marked SOLD' };
  }
  if (to === 'RENTED' && listingType !== 'RENT') {
    return { allowed: false, reason: 'Only a rental listing can be marked RENTED' };
  }

  return { allowed: true };
}

/** The moves this actor may take right now — drives the buttons the UI shows. */
export function allowedTransitions(
  from: PropertyStatus,
  role: UserRole,
  listingType: ListingType,
): PropertyStatus[] {
  return TRANSITIONS.filter((t) => t.from === from && t.roles.includes(role))
    .map((t) => t.to)
    .filter((to) => canTransition({ from, to, role, listingType }).allowed);
}

/**
 * FR-03: only verified listings are publicly searchable.
 *
 * A listing under negotiation is included because it has been verified and is
 * still marketable — the negotiation may fall through. Booked, sold, rented,
 * withdrawn, draft, pending and rejected listings are not public.
 */
export function isPubliclySearchable(status: PropertyStatus): boolean {
  return status === 'AVAILABLE' || status === 'UNDER_NEGOTIATION';
}

export const REVERIFICATION_IDLE_DAYS = 90;

/**
 * Domain rule: a listing with no activity for 90 days is flagged for
 * re-verification. Only live listings qualify — a withdrawn or sold one going
 * quiet is expected, not stale.
 */
export function needsReverification(
  status: PropertyStatus,
  lastActivityAt: Date,
  now: Date = new Date(),
): boolean {
  if (status !== 'AVAILABLE') return false;
  const idleMs = now.getTime() - lastActivityAt.getTime();
  return idleMs >= REVERIFICATION_IDLE_DAYS * 24 * 60 * 60 * 1000;
}
