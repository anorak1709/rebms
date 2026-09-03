/** Queue names are values, not string literals scattered across call sites. */
export const QUEUES = {
  notifications: 'notifications.dispatch',
  searchSync: 'search.sync',
  matching: 'matching.refresh',
  reverification: 'properties.reverification-sweep',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
