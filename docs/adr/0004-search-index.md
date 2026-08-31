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
- **The fallback needs its own tests, because it only runs when the index is
  already down.** Comparing both engines on identical queries (recorded in
  [benchmarks.md](../benchmarks.md)) found two defects that would otherwise have
  surfaced only during an outage: a radius pre-filter capped at 5,000 ids, and a
  free-text path that matched the whole query as one literal substring. A
  fallback that quietly disagrees with the primary engine is worse than one that
  is merely slower.
- The two engines do not return identical result _sets_ for free text, and are
  not expected to: Meilisearch ranks documents matching any term, the fallback
  requires every term. The fallback is a strict subset — never a superset — so a
  degraded search can never surface something the index would have hidden.
- A silently failing sync job hides listings from search, which looks exactly
  like data loss. A nightly count reconciliation alerts on mismatch. This is the
  main operational risk of the decision and is accepted knowingly.
- One more service to run, at roughly $7/month.
- Nothing is lost if it is deleted: the index rebuilds from Postgres.
