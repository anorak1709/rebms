import { z } from 'zod';

/** `z.coerce.boolean()` treats the string "false" as true, which is a trap. */
const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/**
 * An unset variable and an empty one mean the same thing.
 *
 * `.env` files and CI secret stores routinely produce `FOO=""` for a value
 * nobody has filled in yet, and `z.string().url().optional()` reads that as
 * present-and-invalid rather than absent.
 */
export function withoutEmptyValues(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
}

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    MEILI_HOST: z.string().url(),
    MEILI_MASTER_KEY: z.string().min(1, 'MEILI_MASTER_KEY is required'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),

    /**
     * `local` verifies HS256 tokens this API issues itself, so the whole stack
     * runs with no Supabase project. `supabase` verifies RS256 tokens against
     * the project's JWKS endpoint. Same guard, same claims, different verifier.
     */
    AUTH_MODE: z.enum(['local', 'supabase']).default('local'),
    LOCAL_JWT_SECRET: z.string().min(16).default('dev-only-insecure-secret-change-me'),
    LOCAL_JWT_TTL_SECONDS: z.coerce.number().int().positive().default(3600),

    SUPABASE_JWKS_URL: z.string().url().optional(),
    SUPABASE_JWT_ISSUER: z.string().url().optional(),

    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    /** Requests per minute per caller, before 429s start. */
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** The much smaller budget for sign-in and registration attempts. */
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(10),

    /** Exposes POST /api/auth/dev-token, which mints a token for any seeded user. */
    DEV_AUTH_ENABLED: booleanFlag,

    // --- Notifications (FR-12) -------------------------------------------
    EMAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default('REBMS <noreply@rebms.dev>'),
    /** Only "console" is implemented; a live gateway needs DLT registration. */
    SMS_PROVIDER: z.enum(['console', 'msg91']).default('console'),

    // --- Object storage (FR-02 images, FR-03 documents) -------------------
    /** MinIO locally; Cloudflare R2 or Supabase Storage in production. */
    S3_ENDPOINT: z.string().url(),
    /**
     * The endpoint presigned URLs are signed for, when it differs from the one
     * the API itself talks to. The host is part of the signature, so a URL
     * signed for an internal hostname cannot be used by a browser.
     *
     * Locally: the API reaches MinIO at http://minio:9000 inside the compose
     * network, while the browser needs http://localhost:9000. In production
     * both are the same and this is left unset.
     */
    S3_PUBLIC_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.string().min(1),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    /** MinIO needs path-style addressing; R2 and S3 use virtual-host style. */
    S3_FORCE_PATH_STYLE: booleanFlag,
    /** Never long: a leaked link to an ownership document should expire fast. */
    S3_URL_TTL_SECONDS: z.coerce.number().int().positive().max(3600).default(300),
    /** Development convenience only; refused in production below. */
    S3_AUTO_CREATE_BUCKET: booleanFlag,

    /** pg-boss keeps its queue tables here; created by migration, not by pg-boss. */
    QUEUE_SCHEMA: z.string().default('pgboss'),
    /**
     * pg-boss relies on LISTEN/NOTIFY and session state, neither of which
     * survives a transaction-mode connection pooler. Locally this is the same
     * database as everything else; on Supabase it must be the direct :5432
     * connection, still as the restricted application role.
     */
    QUEUE_DATABASE_URL: z.string().optional(),
    WORKER_BATCH_SIZE: z.coerce.number().int().positive().default(10),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === 'supabase' && !env.SUPABASE_JWKS_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_JWKS_URL'],
        message: 'is required when AUTH_MODE is "supabase"',
      });
    }

    // A backdoor that mints tokens for arbitrary users must be impossible to
    // switch on in production, including by accident.
    if (env.NODE_ENV === 'production' && env.DEV_AUTH_ENABLED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DEV_AUTH_ENABLED'],
        message: 'cannot be enabled when NODE_ENV is "production"',
      });
    }

    if (env.EMAIL_PROVIDER === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['RESEND_API_KEY'],
        message: 'is required when EMAIL_PROVIDER is "resend"',
      });
    }

    if (env.NODE_ENV === 'production' && env.S3_AUTO_CREATE_BUCKET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_AUTO_CREATE_BUCKET'],
        message: 'must be false in production; provision the bucket deliberately',
      });
    }

    if (env.NODE_ENV === 'production' && env.AUTH_MODE === 'local') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_MODE'],
        message: 'must be "supabase" in production; "local" issues its own tokens',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;
