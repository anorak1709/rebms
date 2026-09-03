import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import type { RegisterRequest } from '@rebms/shared';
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
   * Attaches an application account to an identity the provider has already
   * verified, and is safe to call more than once — a retried sign-up returns
   * the same account rather than failing.
   *
   * Everything identifying comes from the token: the body carries only what
   * the provider does not know, such as which role the person is signing up
   * as and, for a broker, their licence.
   */
  async register(token: string, input: RegisterRequest): Promise<AuthenticatedUser> {
    const { claims, subjectKind } = await this.verifier.verify(token);
    if (subjectKind !== 'supabase') {
      throw new BadRequestException('Registration is only for hosted identities');
    }
    if (!claims.email) {
      throw new BadRequestException('The access token carries no email address');
    }

    const existing = await this.prisma.client.user.findFirst({
      where: { OR: [{ supabaseUserId: claims.sub }, { email: claims.email }] },
    });

    // Already linked — the sign-up was retried, or two tabs raced.
    if (existing?.supabaseUserId === claims.sub) {
      return this.authenticate(token);
    }

    // An account the administrator created ahead of time, now claimed by its
    // owner. The email matched and no identity was attached, so this is a link
    // rather than a new registration: the role on file wins over the requested
    // one, which is what stops a seeded administrator being downgraded — or a
    // client promoting themselves by re-registering.
    if (existing) {
      if (existing.supabaseUserId) {
        throw new ConflictException('That email is already linked to another sign-in');
      }
      await this.prisma.client.user.update({
        where: { id: existing.id },
        data: {
          supabaseUserId: claims.sub,
          emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
        },
      });
      return this.authenticate(token);
    }

    try {
      await this.prisma.client.user.create({
        data: {
          supabaseUserId: claims.sub,
          email: claims.email,
          fullName: input.fullName,
          role: input.role,
          phone: input.phone,
          // The provider does not issue a session until the address is
          // confirmed, so holding this token is the proof.
          emailVerifiedAt: new Date(),
          ...(input.role === 'BROKER'
            ? {
                brokerProfile: {
                  create: {
                    licenceNumber: input.licenceNumber!,
                    licenceState: input.licenceState!,
                    firmName: input.firmName,
                    // FR-04: unverified, so no lead can route here until an
                    // administrator confirms the licence.
                    licenceVerifiedAt: null,
                  },
                },
              }
            : {}),
        },
      });
    } catch (caught) {
      if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === 'P2002') {
        throw new ConflictException('That licence number or phone is already registered');
      }
      throw caught;
    }

    return this.authenticate(token);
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
