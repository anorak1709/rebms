import type { NotificationChannel, NotificationEvent, NotificationPreference } from '@rebms/shared';

/**
 * Channel defaults, applied when a user has expressed no preference.
 *
 * IN_APP is absent deliberately — it is not a delivery channel that can be
 * switched off, it is the notification record itself. SMS defaults to off
 * because the gateway is stubbed and, once it is not, each message costs money
 * and is subject to Indian DLT template rules; opting in is the honest default.
 */
const CHANNEL_DEFAULTS: Record<Exclude<NotificationChannel, 'IN_APP'>, boolean> = {
  EMAIL: true,
  SMS: false,
};

/**
 * Which channels a given event should be delivered on for one user.
 *
 * Pure, so the rule is testable without a database, a queue or a mail
 * provider — the three things that make notification logic normally untestable.
 */
export function resolveChannels(
  event: NotificationEvent,
  preferences: readonly NotificationPreference[],
): NotificationChannel[] {
  const channels: NotificationChannel[] = ['IN_APP'];

  for (const channel of ['EMAIL', 'SMS'] as const) {
    const preference = preferences.find((p) => p.event === event && p.channel === channel);
    const enabled = preference ? preference.enabled : CHANNEL_DEFAULTS[channel];
    if (enabled) {
      channels.push(channel);
    }
  }

  return channels;
}

/**
 * A preference row for IN_APP is meaningless and is rejected rather than
 * silently stored, so the API never accepts a setting it will not honour.
 */
export function isSettablePreference(preference: NotificationPreference): boolean {
  return preference.channel !== 'IN_APP';
}
