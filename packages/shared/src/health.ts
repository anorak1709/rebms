import { z } from 'zod';

export const DependencyStatus = z.enum(['up', 'down']);
export type DependencyStatus = z.infer<typeof DependencyStatus>;

export const DependencyCheck = z.object({
  status: DependencyStatus,
  latencyMs: z.number().nonnegative(),
  detail: z.string().optional(),
});
export type DependencyCheck = z.infer<typeof DependencyCheck>;

/**
 * Readiness payload. The API produces it and the web dashboard parses it with
 * this exact schema — a contract change that breaks one side fails typecheck
 * on the other.
 */
export const ReadinessReport = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  uptimeSeconds: z.number().nonnegative(),
  version: z.string(),
  checkedAt: z.string(),
  dependencies: z.object({
    postgres: DependencyCheck,
    meilisearch: DependencyCheck,
  }),
});
export type ReadinessReport = z.infer<typeof ReadinessReport>;

export const LivenessReport = z.object({
  status: z.literal('ok'),
  checkedAt: z.string(),
});
export type LivenessReport = z.infer<typeof LivenessReport>;
