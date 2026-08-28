import { EnvSchema, withoutEmptyValues, type Env } from './env.schema';

/**
 * Environment is validated once, at import time, so a missing or malformed
 * variable crashes the process on boot rather than surfacing as a confusing
 * runtime failure three screens deep.
 *
 * The schema itself lives in env.schema.ts precisely because this module has
 * that import-time side effect — tests exercise the schema without it.
 */
function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(withoutEmptyValues(process.env));
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
export type { Env };
