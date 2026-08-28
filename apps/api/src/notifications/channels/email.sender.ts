import { Injectable, Logger } from '@nestjs/common';
import type { NotificationChannel } from '@rebms/shared';
import { env } from '../../config/env';
import { NotificationSender, type OutboundNotification } from './channel';

/**
 * Console driver by default; Resend when EMAIL_PROVIDER=resend and an API key
 * is present. The provider is a runtime switch rather than a build-time one so
 * the demo runs with no third-party account and the same code path is exercised
 * either way.
 */
@Injectable()
export class EmailSender extends NotificationSender {
  readonly channel: NotificationChannel = 'EMAIL';
  private readonly logger = new Logger(EmailSender.name);

  async deliver(notification: OutboundNotification): Promise<void> {
    if (env.EMAIL_PROVIDER === 'console') {
      this.logger.log(
        `[email:console] to=${notification.email} subject="${notification.title}" body="${notification.body}"`,
      );
      return;
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [notification.email],
        subject: notification.title,
        text: notification.body,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      // Thrown so pg-boss retries with backoff rather than dropping the message.
      throw new Error(`Resend returned ${response.status}: ${await response.text()}`);
    }
  }
}
