import { Notification, NotificationPreference, type NotificationEvent } from '@rebms/shared';
import { z } from 'zod';
import { apiGet, apiSend, apiVoid } from './api';

const NotificationList = z.array(Notification);
const PreferenceList = z.array(NotificationPreference);

export const fetchNotifications = () => apiGet('/notifications', NotificationList);
export const fetchPreferences = () => apiGet('/notifications/preferences', PreferenceList);

export const savePreferences = (preferences: NotificationPreference[]) =>
  apiSend('/notifications/preferences', PreferenceList, {
    method: 'PUT',
    body: { preferences },
  });

export const markNotificationRead = (id: string) =>
  apiVoid(`/notifications/${id}/read`, { method: 'PATCH' });

/**
 * What each event means to the person receiving it, in their words rather than
 * the enum's. Ordered as the journey runs, not alphabetically.
 */
export const EVENT_LABELS: { event: NotificationEvent; label: string; blurb: string }[] = [
  {
    event: 'ACCOUNT_STATUS_CHANGED',
    label: 'Account changes',
    blurb: 'Your account is activated, deactivated or has its role changed.',
  },
  {
    event: 'PROPERTY_STATUS_CHANGED',
    label: 'Listing decisions',
    blurb: 'A listing is verified, rejected, or sent back for re-verification.',
  },
  {
    event: 'ENQUIRY_RECEIVED',
    label: 'Enquiries',
    blurb: 'Someone asks about one of your listings.',
  },
  {
    event: 'LEAD_ASSIGNED',
    label: 'Lead assignments',
    blurb: 'A client requirement is routed to you.',
  },
  { event: 'NEW_MATCHES', label: 'New matches', blurb: 'Fresh inventory fits a requirement.' },
  {
    event: 'VISIT_SCHEDULED',
    label: 'Site visits',
    blurb: 'A visit is proposed, confirmed, moved or cancelled.',
  },
  { event: 'VISIT_REMINDER', label: 'Visit reminders', blurb: 'A confirmed visit is coming up.' },
  {
    event: 'OFFER_RECEIVED',
    label: 'Offers',
    blurb: 'An offer or counter-offer arrives on a negotiation you are part of.',
  },
  {
    event: 'PAYMENT_RECORDED',
    label: 'Bookings and invoices',
    blurb: 'A token is recorded, an agreement is ready, or an invoice is raised.',
  },
];

/** Mirrors domain/notification-policy: absent means the default applies. */
export const CHANNEL_DEFAULTS = { EMAIL: true, SMS: false } as const;
