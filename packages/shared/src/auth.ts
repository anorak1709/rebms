import { z } from 'zod';
import { UserRole } from './enums';

/** The caller's own identity, as returned by GET /api/auth/me. */
export const AuthUser = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string(),
  role: UserRole,
  isActive: z.boolean(),
  emailVerifiedAt: z.string().nullable(),
  phoneVerifiedAt: z.string().nullable(),
  brokerProfileId: z.string().nullable(),
});
export type AuthUser = z.infer<typeof AuthUser>;

/** Development only; the endpoint does not exist unless DEV_AUTH_ENABLED. */
export const DevTokenRequest = z.object({ email: z.string().email() });
export type DevTokenRequest = z.infer<typeof DevTokenRequest>;

export const DevTokenResponse = z.object({
  accessToken: z.string(),
  expiresIn: z.number().int().positive(),
});
export type DevTokenResponse = z.infer<typeof DevTokenResponse>;

/**
 * Completes a hosted sign-up: the caller already holds a verified access token
 * from the identity provider, and this attaches an application account to it.
 *
 * The email is taken from the token, never from this body — a client that
 * could name its own address could claim someone else's account. ADMIN is
 * absent from the role list for the same reason: administrators are
 * provisioned by administrators.
 */
export const RegisterRequest = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    role: z.enum(['OWNER', 'BROKER', 'CLIENT']),
    phone: z.string().trim().min(8).max(20).optional(),
    /** FR-04: a broker is registered against a RERA licence from the start. */
    licenceNumber: z.string().trim().min(3).max(60).optional(),
    licenceState: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2,3}$/)
      .optional(),
    firmName: z.string().trim().max(160).optional(),
  })
  .refine((body) => body.role !== 'BROKER' || (body.licenceNumber && body.licenceState), {
    message: 'A broker needs a RERA licence number and the state that issued it',
    path: ['licenceNumber'],
  });
export type RegisterRequest = z.infer<typeof RegisterRequest>;

export const UpdateUserStatusRequest = z.object({ isActive: z.boolean() });
export type UpdateUserStatusRequest = z.infer<typeof UpdateUserStatusRequest>;

/** One entry of the FR-14 trail, as exposed to administrators. */
export const AuditEntry = z.object({
  id: z.number().int(),
  actorId: z.string().nullable(),
  entityType: z.string(),
  entityId: z.string(),
  action: z.string(),
  occurredAt: z.string(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;
