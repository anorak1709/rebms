# 0005 — pg-boss instead of Redis and BullMQ

Status: Accepted · 2026-08-27

## Context

Requirement–inventory matching (FR-07), notifications (FR-12), visit reminders
(FR-08), PDF rendering (FR-10, FR-11), search reindexing and the 90-day
re-verification sweep all need to run outside the request cycle, with retries
and scheduling.

BullMQ on Redis is the conventional Node answer and has a better dashboard. It
also means a second managed datastore, at a cost the project budget notices.

## Decision

pg-boss, using the Postgres instance already provisioned. The worker runs the
same Docker image as the API with a different entrypoint, so it scales
horizontally by adding replicas.

## Consequences

- No additional service, no additional cost, and jobs participate in the same
  backups and the same transactional guarantees as the domain data.
- Throughput is bounded by Postgres. At this project's volume that bound is
  nowhere near reach.
- **Accepted cost:** no Bull Board. A small admin page listing queue depth,
  failures and recent completions is a week-8 task.
- Job load and query load share one database. If jobs ever become noisy
  neighbours, the escape hatch is a separate Postgres instance for pg-boss —
  cheaper than migrating to a different queue.
