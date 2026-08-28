import { Injectable, Logger } from '@nestjs/common';
import type { NotificationChannel } from '@rebms/shared';
import { env } from '../../config/env';
import { NotificationSender, type OutboundNotification } from './channel';

/**
 * Console driver only, for now.
 *
 * A live Indian SMS gateway needs a paid plan and DLT template registration, so
 * the MSG91 path is deliberately left unimplemented rather than written blind
 * and left untested. The seam is here; the provider is not.
 */
@Injectable()
export class SmsSender extends NotificationSender {
  readonly channel: NotificationChannel = 'SMS';
  private readonly logger = new Logger(SmsSender.name);

  async deliver(notification: OutboundNotification): Promise<void> {
    if (!notification.phone) {
      this.logger.warn(`No phone number on record for user ${notification.userId}; skipping SMS`);
      return;
    }

    if (env.SMS_PROVIDER === 'console') {
      this.logger.log(`[sms:console] to=${notification.phone} text="${notification.body}"`);
      return;
    }

    throw new Error(
      `SMS_PROVIDER="${env.SMS_PROVIDER}" is configured but no live gateway is implemented. ` +
        'See README Known limitations.',
    );
  }
}
