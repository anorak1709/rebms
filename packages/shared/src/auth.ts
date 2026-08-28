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
