// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/generated/**',
      '**/*.tsbuildinfo',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // TypeScript already resolves globals and imports; the base rule only
      // produces false positives here (`fetch`, `document`, `process`), and
      // typescript-eslint explicitly recommends disabling it.
      'no-undef': 'off',

      // `consistent-type-imports` is deliberately NOT enabled. NestJS resolves
      // constructor dependencies from emitDecoratorMetadata, and a provider
      // rewritten to `import type` is erased at compile time — which turns a
      // lint autofix into a runtime dependency-injection failure.

      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
);
