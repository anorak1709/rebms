import type { NotificationChannel, NotificationEvent } from '@rebms/shared';

export interface OutboundNotification {
  userId: string;
  email: string;
  phone: string | null;
  fullName: string;
  event: NotificationEvent;
  title: string;
  body: string;
  data?: unknown;
}

/** Injection token for the collection of senders. */
export const NOTIFICATION_SENDERS = Symbol('NOTIFICATION_SENDERS');

/**
 * One delivery mechanism.
 *
 * Implementations throw on failure. Whether that failure retries the job is the
 * dispatcher's decision, and it differs per channel — see NotificationDispatcher.
 */
export abstract class NotificationSender {
  abstract readonly channel: NotificationChannel;
  abstract deliver(notification: OutboundNotification): Promise<void>;
}
