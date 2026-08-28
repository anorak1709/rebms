import { z } from 'zod';

/** FR-01 — the four roles the whole permission model hangs off. */
export const UserRole = z.enum(['OWNER', 'BROKER', 'CLIENT', 'ADMIN']);
export type UserRole = z.infer<typeof UserRole>;

/**
 * FR-02 / FR-03 — the listing lifecycle.
 *
 * These are the states from the scope document, plus the two verification
 * states FR-03 implies. Transitions are NOT free-form: the state machine in
 * apps/api/src/domain/state-machine owns the legal moves, and every move
 * writes a property_status_history row and an audit_log row.
 */
export const PropertyStatus = z.enum([
  'DRAFT',
  'PENDING_VERIFICATION',
  'REJECTED',
  'AVAILABLE',
  'UNDER_NEGOTIATION',
  'BOOKED',
  'SOLD',
  'RENTED',
  'WITHDRAWN',
]);
export type PropertyStatus = z.infer<typeof PropertyStatus>;

/**
 * Domain rule: a property may be represented by more than one broker only if
 * the owner granted a non-exclusive mandate. Enforced by a partial unique
 * index, not just by service code.
 */
export const MandateType = z.enum(['EXCLUSIVE', 'NON_EXCLUSIVE']);
export type MandateType = z.infer<typeof MandateType>;
