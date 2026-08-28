import { Injectable, NotFoundException } from '@nestjs/common';
import type { Notification, NotificationPreference } from '@rebms/shared';
import { isSettablePreference } from '../domain/notification-policy';
import { QUEUES } from '../jobs/queues';
import { QueueService } from '../jobs/queue.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationJob } from './notification-job';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  /**
   * Raises an event. Returns as soon as the job is durably queued — delivery is
   * the worker's problem, so a slow mail provider never slows a request.
   */
  async notify(job: NotificationJob): Promise<void> {
    await this.queue.publish(QUEUES.notifications, NotificationJob.parse(job));
  }

  async listFor(userId: string, take = 50): Promise<Notification[]> {
    const rows = await this.prisma.client.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return rows.map((row) => ({
      id: row.id,
      event: row.event,
      title: row.title,
      body: row.body,
      data: row.data ?? null,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async markRead(userId: string, id: string): Promise<void> {
    // Scoped by userId so one user cannot mark another's notification read.
    const { count } = await this.prisma.client.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });

    if (count === 0) {
      const exists = await this.prisma.client.notification.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!exists) throw new NotFoundException(`No notification ${id} for this user`);
      // Already read: nothing to do, and not an error.
    }
  }

  async preferencesFor(userId: string): Promise<NotificationPreference[]> {
    const rows = await this.prisma.client.notificationPreference.findMany({ where: { userId } });
    return rows.map((row) => ({ event: row.event, channel: row.channel, enabled: row.enabled }));
  }

  /**
   * Upserts only the preferences the caller sent. Anything absent keeps whatever
   * it had, or the channel default — see domain/notification-policy.
   */
  async setPreferences(
    userId: string,
    preferences: NotificationPreference[],
  ): Promise<NotificationPreference[]> {
    const settable = preferences.filter(isSettablePreference);

    await this.prisma.client.$transaction(
      settable.map((preference) =>
        this.prisma.client.notificationPreference.upsert({
          where: {
            userId_event_channel: {
              userId,
              event: preference.event,
              channel: preference.channel,
            },
          },
          update: { enabled: preference.enabled },
          create: {
            userId,
            event: preference.event,
            channel: preference.channel,
            enabled: preference.enabled,
          },
        }),
      ),
    );

    return this.preferencesFor(userId);
  }
}
