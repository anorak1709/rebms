import { Injectable, UnauthorizedException } from '@nestjs/common';
import { jwtVerify } from 'jose';
import { env } from '../config/env';
import { TokenClaims, TokenVerifier, type VerifiedToken } from './token';

/**
 * Verifies HS256 tokens minted by this API's own dev endpoint, so the entire
 * stack runs without a Supabase project. Rejected outright in production by the
 * environment schema.
 */
@Injectable()
export class LocalTokenVerifier extends TokenVerifier {
  private readonly secret = new TextEncoder().encode(env.LOCAL_JWT_SECRET);

  async verify(token: string): Promise<VerifiedToken> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        issuer: 'rebms-local',
        audience: 'rebms',
      });
      return { claims: TokenClaims.parse(payload), subjectKind: 'app' };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
