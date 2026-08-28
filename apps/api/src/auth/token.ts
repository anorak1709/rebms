import { z } from 'zod';

/**
 * The claim subset this API relies on. Shaped after Supabase's access token so
 * the local issuer and the real one are interchangeable.
 */
export const TokenClaims = z.object({
  sub: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  exp: z.number().optional(),
  iat: z.number().optional(),
});
export type TokenClaims = z.infer<typeof TokenClaims>;

/**
 * What `sub` refers to. Local tokens name the application user directly;
 * Supabase names its own auth user, which `users.supabase_user_id` points at.
 * Keeping this explicit avoids an ambiguous "id could be either" lookup.
 */
export type SubjectKind = 'app' | 'supabase';

export interface VerifiedToken {
  claims: TokenClaims;
  subjectKind: SubjectKind;
}

export abstract class TokenVerifier {
  abstract verify(token: string): Promise<VerifiedToken>;
}
