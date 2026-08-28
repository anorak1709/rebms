# 0003 — Supabase Auth, with authorization in the application tier

Status: Accepted · 2026-08-27

## Context

FR-01 requires role-based sign-up and login for four roles with OTP-based
mobile verification and password recovery. Building session management,
password reset and OTP correctly is a week of work with many ways to be subtly
wrong.

Supabase Auth provides all of it, and lives in the same Postgres instance as
the domain data, so the application's `users` row can reference the identity by
foreign key.

## Decision

Supabase Auth issues tokens. NestJS verifies them against the project's JWKS
endpoint via a Passport JWT strategy. The application's own `users` table holds
role, profile and status; `supabase_user_id` is the only link into the auth
schema.

**Authorization is enforced in the application tier**, not by row-level
security. The API connects with the service role key and therefore bypasses
RLS; route-level role guards and CASL row-level rules are the real control.

RLS is nevertheless enabled with deny-all policies, so a leaked anon key grants
nothing.

## Consequences

- Every authorization decision must go through the guard layer. A query written
  against `prisma` directly in a controller has no protection — this is the
  single most important review check in the codebase.
- Contact masking (client phone and email hidden until a lead is assigned) is a
  response-boundary interceptor rather than a database policy, so it cannot be
  bypassed by a controller that forgets to apply it.
- **Accepted cost:** live phone OTP requires a paid SMS gateway and Indian DLT
  template registration. The OTP flow is implemented behind an `SmsProvider`
  interface with a console driver; email is the live verification path in the
  demo. See ADR-0006's note on honest scope statements.
