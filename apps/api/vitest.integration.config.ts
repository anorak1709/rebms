import { defineConfig } from 'vitest/config';

/**
 * Integration tests need a live Postgres, so they are kept out of `pnpm test`
 * and run separately. CI runs both; a developer running unit tests offline is
 * not blocked by a database.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int-spec.ts'],
    // Shared database state — these must not run concurrently.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
