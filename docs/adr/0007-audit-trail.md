# 0007 — Audit trail: Prisma extension plus database-enforced immutability

Status: Accepted · 2026-08-28

## Context

FR-14 asks for an immutable log of every state change, with user, timestamp and
previous/new value, explicitly so commission disputes can be resolved. The log's
value is entirely in its credibility: a trail that the application could rewrite
proves nothing.

Two questions had to be answered separately — how rows get written, and what
stops them being changed afterwards.

## Decision

**Writing.** A Prisma client extension intercepts create, update and delete on
an allowlist of audited models. The acting user comes from an
`AsyncLocalStorage` scope opened in middleware and populated by the auth guard,
so no service signature carries an actor parameter it would only pass along.

**Immutability.** Enforced by PostgreSQL, not by application code. The
application connects as `rebms_app`, a role that owns nothing and has had
`UPDATE`, `DELETE` and `TRUNCATE` on `audit_log` revoked. Migrations continue to
run as the owner over `DIRECT_URL`.

This matters because an owner cannot be revoked from its own tables — `REVOKE`
against a table owner is silently a no-op. Immutability therefore _requires_ a
separate, non-owning connection role; it is not achievable by privilege changes
alone.

CASL additionally forbids `update` and `delete` on `AuditLog` for every role
including ADMIN, so the same rule holds at the authorization layer.

## Consequences

- The guarantee is verifiable rather than asserted, and it is asserted in CI:
  `apps/api/src/prisma/audit.int-spec.ts` attempts UPDATE, DELETE and TRUNCATE
  and requires all three to be refused by the database. CI connects as
  `rebms_app` precisely so those assertions are not vacuous.
- Two connection strings must stay correct. Pointing `DATABASE_URL` at the owner
  would silently remove the protection — which is why the test exists.
- **Known limitation, accepted for now:** the audit row is appended after the
  audited operation commits, not inside its transaction, so a crash in the gap
  loses the record. Closing it means an `AFTER` trigger reading the actor from a
  transaction-local setting, which requires every write to run inside an explicit
  transaction. That is the upgrade path; it is recorded here rather than left to
  be discovered.
- The allowlist must grow as models are added. A model that is never added is
  silently unaudited — a review checklist item for every new domain table.
