import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuditEntry, AuthUser } from '@rebms/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(): Promise<AuthUser[]> {
    const users = await this.prisma.client.user.findMany({
      orderBy: { createdAt: 'asc' },
      include: { brokerProfile: { select: { id: true } } },
    });

    return users.map((user) => ({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
      brokerProfileId: user.brokerProfile?.id ?? null,
    }));
  }

  /**
   * FR-01. Deactivation is the supported alternative to deletion: the audit
   * trail references users, and removing one would break the evidence chain a
   * commission dispute depends on.
   */
  async setActive(id: string, isActive: boolean): Promise<AuthUser> {
    const existing = await this.prisma.client.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`No user with id ${id}`);
    }

    // The audit row is written by the Prisma extension, with the actor taken
    // from the request context the auth guard populated.
    const user = await this.prisma.client.user.update({
      where: { id },
      data: { isActive },
      include: { brokerProfile: { select: { id: true } } },
    });

    // Queued, not sent: the response does not wait on a mail provider.
    await this.notifications.notify({
      userId: user.id,
      event: 'ACCOUNT_STATUS_CHANGED',
      title: isActive ? 'Your account has been reactivated' : 'Your account has been deactivated',
      body: isActive
        ? 'You can sign in to REBMS again.'
        : 'An administrator has deactivated your REBMS account. Contact support if this is unexpected.',
      data: { isActive },
    });

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
      brokerProfileId: user.brokerProfile?.id ?? null,
    };
  }

  async auditTrailFor(id: string, take = 50): Promise<AuditEntry[]> {
    const entries = await this.prisma.client.auditLog.findMany({
      where: { entityType: 'User', entityId: id },
      orderBy: { occurredAt: 'desc' },
      take,
    });

    return entries.map((entry) => ({
      id: entry.id,
      actorId: entry.actorId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      occurredAt: entry.occurredAt.toISOString(),
    }));
  }
}
