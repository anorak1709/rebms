import { describe, expect, it } from 'vitest';
import { EnvSchema, withoutEmptyValues } from './env.schema';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  MEILI_HOST: 'http://localhost:7700',
  MEILI_MASTER_KEY: 'key',
};

describe('EnvSchema', () => {
  it('applies defaults for optional variables', () => {
    const env = EnvSchema.parse(valid);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.AUTH_MODE).toBe('local');
    expect(env.DEV_AUTH_ENABLED).toBe(false);
  });

  it('coerces PORT from a string', () => {
    expect(EnvSchema.parse({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a missing DATABASE_URL', () => {
    const { DATABASE_URL: _omitted, ...rest } = valid;
    expect(EnvSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects a MEILI_HOST that is not a URL', () => {
    expect(EnvSchema.safeParse({ ...valid, MEILI_HOST: 'nope' }).success).toBe(false);
  });

  it('reads DEV_AUTH_ENABLED="false" as false, not as a truthy string', () => {
    expect(EnvSchema.parse({ ...valid, DEV_AUTH_ENABLED: 'false' }).DEV_AUTH_ENABLED).toBe(false);
    expect(EnvSchema.parse({ ...valid, DEV_AUTH_ENABLED: 'true' }).DEV_AUTH_ENABLED).toBe(true);
  });

  it('requires SUPABASE_JWKS_URL when AUTH_MODE is supabase', () => {
    expect(EnvSchema.safeParse({ ...valid, AUTH_MODE: 'supabase' }).success).toBe(false);
    expect(
      EnvSchema.safeParse({
        ...valid,
        AUTH_MODE: 'supabase',
        SUPABASE_JWKS_URL: 'https://x.supabase.co/auth/v1/.well-known/jwks.json',
      }).success,
    ).toBe(true);
  });

  it('refuses to enable the dev token endpoint in production', () => {
    const result = EnvSchema.safeParse({
      ...valid,
      NODE_ENV: 'production',
      AUTH_MODE: 'supabase',
      SUPABASE_JWKS_URL: 'https://x.supabase.co/auth/v1/.well-known/jwks.json',
      DEV_AUTH_ENABLED: 'true',
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('DEV_AUTH_ENABLED');
  });

  it('treats an empty variable as unset rather than as an invalid value', () => {
    const cleaned = withoutEmptyValues({
      ...valid,
      SUPABASE_JWKS_URL: '',
      SUPABASE_JWT_ISSUER: '',
    });
    expect('SUPABASE_JWKS_URL' in cleaned).toBe(false);
    expect(EnvSchema.safeParse(cleaned).success).toBe(true);
    // Without the cleaning step this is exactly the failure it prevents.
    expect(EnvSchema.safeParse({ ...valid, SUPABASE_JWKS_URL: '' }).success).toBe(false);
  });

  it('refuses local auth mode in production', () => {
    const result = EnvSchema.safeParse({ ...valid, NODE_ENV: 'production', AUTH_MODE: 'local' });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('AUTH_MODE');
  });
});
