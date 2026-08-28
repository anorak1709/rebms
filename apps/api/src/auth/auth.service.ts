import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { SignJWT } from 'jose';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './authenticated-user';
import { TokenVerifier } from './token';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verifier: TokenVerifier,
  ) {}

  async authenticate(token: string): Promise<AuthenticatedUser> {
    const { claims, subjectKind } = await this.verifier.verify(token);

    // `sub` reaches a uuid column, and a malformed one would surface as a
    // Prisma error rather than a 401.
    if (!/^[0-9a-f-]{36}$/i.test(claims.sub)) {
      throw new UnauthorizedException('Invalid token subject');
    }

    const user = await this.prisma.client.user.findUnique({
      where: subjectKind === 'app' ? { id: claims.sub } : { supabaseUserId: claims.sub },
      include: { brokerProfile: { select: { id: true } } },
    });

    if (!user) {
      throw new UnauthorizedException('Token does not correspond to a known user');
    }
    if (!user.isActive) {
      throw new ForbiddenException('This account has been deactivated');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      brokerProfileId: user.brokerProfile?.id ?? null,
    };
  }

  /**
   * Development only. Guarded twice: the environment schema refuses to set
   * DEV_AUTH_ENABLED in production, and the controller is not registered when
   * the flag is off.
   */
  async issueDevToken(email: string): Promise<{ accessToken: string; expiresIn: number }> {
    const user = await this.prisma.client.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException(`No seeded user with email ${email}`);
    }

    const accessToken = await new SignJWT({ email: user.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer('rebms-local')
      .setAudience('rebms')
      .setIssuedAt()
      .setExpirationTime(`${env.LOCAL_JWT_TTL_SECONDS}s`)
      .sign(new TextEncoder().encode(env.LOCAL_JWT_SECRET));

    return { accessToken, expiresIn: env.LOCAL_JWT_TTL_SECONDS };
  }
}
