import { z } from 'zod';

export const NotificationEvent = z.enum([
  'ACCOUNT_STATUS_CHANGED',
  'PROPERTY_STATUS_CHANGED',
  'ENQUIRY_RECEIVED',
  'LEAD_ASSIGNED',
  'VISIT_SCHEDULED',
  'NEW_MATCHES',
  'VISIT_REMINDER',
  'OFFER_RECEIVED',
  'PAYMENT_RECORDED',
]);
export type NotificationEvent = z.infer<typeof NotificationEvent>;

export const NotificationChannel = z.enum(['IN_APP', 'EMAIL', 'SMS']);
export type NotificationChannel = z.infer<typeof NotificationChannel>;

export const Notification = z.object({
  id: z.string().uuid(),
  event: NotificationEvent,
  title: z.string(),
  body: z.string(),
  data: z.unknown().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Notification = z.infer<typeof Notification>;

/** One row per channel the user has explicitly chosen to change. */
export const NotificationPreference = z.object({
  event: NotificationEvent,
  channel: NotificationChannel,
  enabled: z.boolean(),
});
export type NotificationPreference = z.infer<typeof NotificationPreference>;

export const UpdatePreferencesRequest = z.object({
  preferences: z.array(NotificationPreference).max(100),
});
export type UpdatePreferencesRequest = z.infer<typeof UpdatePreferencesRequest>;
