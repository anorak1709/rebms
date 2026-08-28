import { Injectable } from '@nestjs/common';
import type { NotificationChannel } from '@rebms/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationSender, type OutboundNotification } from './channel';

/**
 * Writes the row the user reads in the application. This is the only channel
 * that cannot be switched off, because it *is* the notification record.
 */
@Injectable()
export class InAppSender extends NotificationSender {
  readonly channel: NotificationChannel = 'IN_APP';

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async deliver(notification: OutboundNotification): Promise<void> {
    await this.prisma.client.notification.create({
      data: {
        userId: notification.userId,
        event: notification.event,
        title: notification.title,
        body: notification.body,
        data: notification.data ? JSON.parse(JSON.stringify(notification.data)) : undefined,
      },
    });
  }
}
