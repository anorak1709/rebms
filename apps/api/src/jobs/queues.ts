/** Queue names are values, not string literals scattered across call sites. */
export const QUEUES = {
  notifications: 'notifications.dispatch',
  searchSync: 'search.sync',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
