import { NotificationEvent } from '@rebms/shared';
import { z } from 'zod';

/**
 * Validated on the way out *and* on the way in. A job sits in the database
 * across deploys, so the consumer that reads it may be a different version of
 * the code than the producer that wrote it.
 */
export const NotificationJob = z.object({
  userId: z.string().uuid(),
  event: NotificationEvent,
  title: z.string().min(1),
  body: z.string().min(1),
  data: z.unknown().optional(),
});
export type NotificationJob = z.infer<typeof NotificationJob>;
