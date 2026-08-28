# 0001 — pnpm workspaces and Turborepo

Status: Accepted · 2026-08-27

## Context

The API and the web client share request and response shapes. Kept in separate
repositories, those shapes drift, and the drift is discovered at runtime by a
user rather than at compile time by the author.

## Decision

One repository. `apps/api`, `apps/web`, `packages/shared` (zod schemas and the
types inferred from them), `packages/db` (Prisma schema, migrations, client).
pnpm workspaces for linking, Turborepo for task orchestration and caching.

`packages/shared` is published as CommonJS so NestJS can require it directly;
Vite pre-bundles it via `optimizeDeps.include`.

## Consequences

- A contract change is one pull request, and breaking one consumer fails the
  other's typecheck in the same CI run.
- Turbo's `dependsOn: ["^build"]` means `shared` and `db` must be built before
  anything that imports them. `./dev.sh install` does this once.
- The repository cannot be split later without unpicking `packages/shared`.
- pnpm's isolated `node_modules` occasionally produces TS2742 ("inferred type
  cannot be named") on re-exported Prisma types. The fix is an explicit type
  annotation, as in `apps/api/src/prisma/prisma.service.ts`.
