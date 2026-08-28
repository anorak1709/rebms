# 0004 — Meilisearch as a derived index

Status: Accepted · 2026-08-27

## Context

FR-06 requires multi-criteria search with sorting and pagination, and the
performance NFR sets it at 100,000 listings with a first page in under two
seconds. Postgres with the right indexes meets that number. Meilisearch adds
typo tolerance, instant faceting and native geo-bounding-box queries — which
make the difference between a filter form and something that feels like a
product.

## Decision

Meilisearch, self-hosted as a private Render service. **Postgres remains the
source of truth**; the index is derived and disposable. A pg-boss job
reindexes a listing on every publish, verification and status transition, and
`reindex:all` rebuilds the index from scratch.

When Meilisearch is unreachable, the API falls back to the Postgres query path
and readiness reports `degraded` rather than `error`.

## Consequences

- Search is eventually consistent, by a second or two.
- A silently failing sync job hides listings from search, which looks exactly
  like data loss. A nightly count reconciliation alerts on mismatch. This is the
  main operational risk of the decision and is accepted knowingly.
- One more service to run, at roughly $7/month.
- Nothing is lost if it is deleted: the index rebuilds from Postgres.
