# 0002 — Separate NestJS API and React SPA

Status: Accepted · 2026-08-27

## Context

The obvious alternative was a single Next.js application with Server Actions
and route handlers. It reaches a deployed URL faster and gives server-rendered
public listing pages, which matter for a real-estate site's search ranking.

REBMS is being built as a portfolio project. Its most interesting property is
not its rendering strategy — it is a layered backend with an auditable domain
core, and a maintainability requirement of 70% unit-test coverage on business
logic.

## Decision

Two deployables. NestJS on Fastify exposing a versioned REST API, and a React
SPA built with Vite consuming it. Domain logic lives in `apps/api/src/domain`,
imports nothing from NestJS, and is unit-testable without a running framework.

## Consequences

- The architecture that gets demonstrated is the one worth demonstrating: the
  module boundaries are real, and the coverage gate points at a directory of
  pure functions rather than at controllers.
- The API is independently deployable and independently load-testable, which is
  what makes the performance NFR measurable.
- **Accepted cost:** no server-side rendering, so public listing pages will not
  rank. For a portfolio build this is acceptable; it is recorded here so it is a
  known limitation rather than an oversight.
- Roughly one extra week versus the Next.js route.
