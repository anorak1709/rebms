import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      // The maintainability NFR asks for 70% on business logic, not on wiring.
      // Pointing the gate at src/domain keeps it honest: controllers and modules
      // would inflate the number without testing a single rule.
      include: ['src/domain/**'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
