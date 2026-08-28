import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env';
import { TokenClaims, TokenVerifier, type VerifiedToken } from './token';

/**
 * Verifies Supabase access tokens against the project's JWKS endpoint.
 *
 * The key set is fetched lazily and cached by jose, which also handles key
 * rotation — so the service role key never has to be present just to check a
 * signature.
 */
@Injectable()
export class SupabaseTokenVerifier extends TokenVerifier {
  private readonly jwks = createRemoteJWKSet(new URL(env.SUPABASE_JWKS_URL!));

  async verify(token: string): Promise<VerifiedToken> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: env.SUPABASE_JWT_ISSUER,
        audience: 'authenticated',
      });
      return { claims: TokenClaims.parse(payload), subjectKind: 'supabase' };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
