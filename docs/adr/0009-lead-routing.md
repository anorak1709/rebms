# 0009 — Lead routing as a pure, explained decision

Status: Accepted · 2026-09-01

## Context

FR-05 says a client requirement is assigned "to a broker using territory and
current-load rules", with manual re-assignment by an administrator.

Assignment is the most contested decision this system makes. Commission follows
the lead, so a broker who believes they should have received an enquiry has a
direct financial stake in the answer. Whatever chose the broker has to be
inspectable months later.

## Decision

**Routing is a pure function**, `routeLead(request, candidates)`, in
`apps/api/src/domain/lead-routing.ts`. It takes plain data — no Prisma rows, no
request context — and returns either a broker with a reason, or a refusal with
a reason. It is not an `ORDER BY` in a query, because a query cannot explain
itself and cannot be unit-tested against a hundred arrangements of brokers.

**Every assignment stores why.** `lead_assignments.reason` holds the routing
rule's explanation ("Lowest load among 2 eligible brokers (1/3 active)") or the
administrator's stated justification.

**Ranking is by share of capacity, not raw lead count.** Five leads against a
cap of ten is a heavier load than eight against fifty; ranking by count alone
would keep feeding the largest desk until it filled. Ties break on absolute
count, then on broker id — so the outcome is reproducible, and a disputed
assignment can be replayed rather than argued about.

**Eligibility is checked in a fixed order** — licence, availability, capacity,
territory, category — so the reported reason is the root cause rather than
whichever check happened to run first.

**An unroutable requirement is still recorded.** It stays `NEW` with an
explanation naming what to fix ("1 already at their active-lead limit; 1 RERA
licence is not verified"), and appears in the administrator's unassigned queue.
Rejecting the client's brief because no broker is free would lose the enquiry.

**An administrator may override load and territory, but never the licence.**
Routing an unlicensed broker is the single thing FR-04's verification step
exists to prevent, so it is refused at the service boundary regardless of role.

**A broker with no configured categories handles all of them.** Categories are
optional FR-04 configuration; treating "unconfigured" as "handles nothing" would
mean a freshly onboarded broker silently receives no leads, which reads as a
routing bug rather than a setup gap.

## Consequences

- 22 unit tests cover the rule at 100% branch coverage, including the cases that
  matter most: never assigning to an unverified broker even when it is the only
  candidate, and staying deterministic under reordered input.
- The database enforces what the service assumes: a partial unique index permits
  **one live assignment per requirement**, so two brokers cannot both believe
  they hold a lead. That is the exact condition a commission dispute grows from.
- Load is counted from requirements in `ASSIGNED` or `IN_PROGRESS`, in one
  grouped query rather than per candidate.
- **Accepted cost:** routing reads every broker on each assignment. At a
  brokerage's scale — tens, not thousands — that is cheaper and far clearer than
  pushing the rule into SQL. If it ever stops being true, the candidate query
  gets a territory pre-filter; the rule itself does not change.
- Client contact details are masked until a lead is formally assigned, per the
  security NFR. This is its own predicate rather than a reuse of "can this
  caller see the requirement" — see ADR-0008 for why that distinction earned its
  own rule the hard way.
