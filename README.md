# REBMS — Real Estate cum Broker Management System

A single source of truth for property inventory and brokerage activity, built
so that every enquiry, site visit and negotiation is traceable to a specific
broker. That evidence chain is the point: commission disputes exist because
nobody can prove who introduced whom.

> **Status: all eight build weeks complete.** Every requirement has an API and
> an interface: listings and verification, search over 1,30,002 records
> answering in **49 ms at p95** ([benchmarks](docs/benchmarks.md)), lead
> routing, matching, site visits, negotiation, bookings, commission, invoicing
> and reporting — plus the operational pass in week 8. Four requirements are
> marked partial rather than done, and each is named in
> [the roadmap](#roadmap).

## Quick start

Requires Docker. Nothing else — there is no Node or pnpm on the host.

```bash
./dev.sh install                      # build image, install deps, generate Prisma client
./dev.sh migrate --name init          # create and apply the first migration
./dev.sh seed                         # four demo users, one per role
./dev.sh up                           # API on :3000, web on :5173
```

Then open <http://localhost:5173> and sign in as any seeded account — the login
screen lists them. The Status tab calls `/api/health/ready` and parses it with the
same zod schema the API validates it against, so a green board means the whole
stack is wired end to end.

Run `./dev.sh` with no arguments for the full command list.

### Editing

The named volumes that hold `node_modules` live inside the containers, so on
the host every `node_modules` directory is empty and an editor cannot resolve a
single import. Open the repository in VS Code and choose **Reopen in
Container** — the [dev container](.devcontainer/devcontainer.json) attaches to
the same volumes, so the TypeScript server, ESLint and Prettier all see the
real dependency tree. Still no Node on the host.

## Architecture

```
React 19 PWA  ──REST──▶  NestJS API  ──▶  Supabase Postgres   (source of truth)
                              │                    ▲
                              │                    │ pg-boss jobs
                              ▼                    │
                        Meilisearch  ◀─────────────┘  (derived, rebuildable)
                              │
                        Supabase Storage · Resend · Web Push
```

| Layer | Choice                                                                          |
| ----- | ------------------------------------------------------------------------------- |
| Repo  | pnpm workspaces + Turborepo                                                     |
| API   | NestJS 11 on Fastify, Prisma 6, CASL                                            |
| Web   | React 19, Vite, Tailwind v4, shadcn/ui, MapLibre, Recharts                      |
| Data  | Supabase Postgres + PostGIS, Meilisearch, S3-compatible storage (MinIO locally) |
| Auth  | Supabase Auth, verified in the API via JWKS                                     |
| Jobs  | pg-boss on the same Postgres                                                    |
| Tests | Vitest, Testcontainers, Playwright, k6                                          |

Every one of those is written up with its trade-offs in
[`docs/adr/`](docs/adr/README.md).

## Layout

```
apps/api        NestJS API — also the worker entrypoint
  src/domain    pure business logic; the coverage gate points here
apps/web        React PWA
packages/shared zod schemas and inferred types, used by both sides
packages/db     Prisma schema, migrations, seed
infra/          docker, render.yaml, terraform, k6
docs/adr/       architecture decision records
```

## Turning on hosted authentication

The stack ships on a local token issuer so it runs with nothing to sign up for.
To use real accounts, create a Supabase project and fill in five values in
`.env` — no code changes:

```bash
AUTH_MODE="supabase"
DEV_AUTH_ENABLED="false"
SUPABASE_JWKS_URL="https://<ref>.supabase.co/auth/v1/.well-known/jwks.json"
SUPABASE_JWT_ISSUER="https://<ref>.supabase.co/auth/v1"
VITE_SUPABASE_URL="https://<ref>.supabase.co"
VITE_SUPABASE_ANON_KEY="<the project's anon key>"
```

Then `./dev.sh restart`. The API swaps `LocalTokenVerifier` for
`SupabaseTokenVerifier` — same guard, same claims, different signature check —
and the browser gets a real sign-up, email confirmation and session refresh.

**How an identity becomes an account.** Supabase verifies the address and
issues a session; it does not know whether the person is an owner, a client or
a broker. So a token that names an unknown identity is not an error — the web
app treats it as a sign-up to finish, and `POST /api/auth/register` attaches an
application account to it. Three rules make that safe:

- The email comes from the verified token, never from the request body.
- `ADMIN` is not in the role list the endpoint accepts. Administrators are
  provisioned by administrators.
- If the address already matches a user with no identity attached, the two are
  linked and **the role on file wins**. That is what stops a seeded
  administrator being downgraded, or a client promoting themselves by
  registering a second time.

A broker registers against a RERA licence number and its issuing state, and
starts unverified, so FR-04 still refuses to route leads until an administrator
confirms the licence.

## Week 8: the operational pass

**Installable.** A manifest, real icons and a small service worker that caches
the shell and static assets — and never anything under `/api`. A broker must not
be shown yesterday's lead list, an invoice that has since been paid, or a
listing that has been withdrawn; the app opens offline and then says plainly
that it cannot reach the server.

**Lighter.** The map and the reporting charts are the two heaviest things in the
build and most sessions open neither, so both are split out. The initial
download went from **603 kB to 225 kB gzipped**; search adds 259 kB and
reporting 116 kB when someone actually opens them.

**Multilingual.** English, Hindi and Marathi, through a thirty-line provider
rather than a library — see [ADR-0010](docs/adr/0010-translation-without-a-library.md)
for what that does not cover.

**Security.** Helmet headers with a `default-src 'none'` policy (the API serves
JSON, so nothing should ever be rendering it), and rate limiting keyed on the
caller with sign-in on its own much smaller budget — 10 attempts a minute
against 300 for everything else. The two counters are deliberately separate: one
shared counter means a burst of anonymous requests spends the allowance for
signing in.

**Observability.** Every request carries an id, taken from `x-request-id` when a
proxy supplies one and generated otherwise. It appears in the log line and in
the error response, so a user reporting "it said something went wrong" hands
over an id that finds the exact stack trace. Server faults log a stack and
answer with a generic message; a 4xx logs one line and answers with the reason.

**The 90-day rule, on a clock.** `needsReverification` has been written and
tested since week 2 with nothing running it. A nightly sweep at 02:15 IST now
flags idle listings, records the change against a null actor — the clock did it,
not a person — de-indexes them immediately, and notifies the owner.

## Reading the project

| Document                                       | What it answers                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| [docs/decisions.md](docs/decisions.md)         | Every decision, why it was taken, what was rejected, and what it costs      |
| [docs/flow.md](docs/flow.md)                   | How a request executes, and how a property moves from draft to paid invoice |
| [docs/adr/](docs/adr/)                         | Long form for the decisions that would be expensive to reverse              |
| [docs/benchmarks.md](docs/benchmarks.md)       | The performance NFR, measured, with the caveats kept in                     |
| [docs/design/linear.md](docs/design/linear.md) | The design language the interface is built to                               |

## Known limitations

Stated up front rather than discovered later.

- **Localities are administrator-managed, but not deletable.** A locality with
  listings against it cannot be removed without taking their addresses with it,
  so the screen offers add and rename only.
- **Phone OTP is not implemented yet.** The `users` table records
  `phone_verified_at`, but the send-and-verify flow is still to come, and a real
  Indian SMS gateway needs a paid plan plus DLT template registration. Email is
  the live verification channel.
- **Audit rows are appended just after the audited write, not inside its
  transaction.** A crash in that gap loses the record; the table itself is
  already immutable. See [ADR-0007](docs/adr/0007-audit-trail.md).
- **Notification delivery is not retried per channel.** If email fails, the
  failure is logged and the job completes, because retrying it would duplicate
  the recipient's in-app entry. Independent retry needs a delivery-attempt table;
  that is a deliberate omission, not an oversight.
- **A listing's photographs are visible to anyone who can see the listing.**
  That is deliberate — a photograph is not evidence the way an ownership deed
  is — but it means the one public route in the API is the cover-shot redirect,
  because an `<img>` tag cannot present a bearer token. It answers only for
  listings that are already publicly searchable; a draft's photographs are
  reachable only through the signed URLs the authenticated gallery returns.
- **Agreements are generated as HTML, not server-rendered PDFs.** The document
  is a complete printable page with A4 print styles, so the browser's own
  print-to-PDF produces the file. A server-side renderer (puppeteer) is only
  needed once an agreement has to be emailed unattended.
- **Invoices print from the browser rather than downloading a PDF.** The
  invoice view carries A4 print styles, so Ctrl+P saves it; there is no
  server-rendered PDF, for the same reason agreements have none.
- **Reports export as CSV, not xlsx.** CSV is what Excel opens, and PDF is the
  browser's print dialogue on the rendered report. A spreadsheet library earns
  its place only once a report needs formulas or multiple sheets.
- **The web client keeps its token in `localStorage`.** Readable by any script on
  the origin, and therefore the wrong place for a production token. It is
  acceptable only because the token comes from the local dev issuer; the Supabase
  client owns session storage once real auth is wired in.
- **No native mobile apps.** The portability NFR asks for them; this release
  ships an installable PWA instead. See [ADR-0006](docs/adr/0006-pwa-not-native.md).
- **No server-side rendering,** so public listing pages will not rank. See
  [ADR-0002](docs/adr/0002-api-and-spa.md).
- **Load-test numbers are measured locally.** The 100,000-listing benchmark runs
  against Docker Compose on one laptop — API, database, index and load generator
  all on the same machine — because Supabase's free tier caps at 500 MB. The
  figures and their conditions are published in
  [docs/benchmarks.md](docs/benchmarks.md) rather than claimed. At 500 concurrent
  users, 0.14% of requests exceeded 2 seconds; that tail is recorded there too.
- **There is no broker or lead UI yet.** Broker configuration, the unassigned
  queue and a broker's own lead list all work over the API, but the web app
  does not surface them.
- **Commission slabs are configured and stored but never computed against.**
  The bands and the firm/broker split exist, with a database constraint that
  the split totals 100%; FR-11 does the arithmetic in week 7.
- **The map uses raster OpenStreetMap tiles with no API key.** Fine for a demo,
  but OSM's tile usage policy is not a production CDN; a real deployment wants
  MapTiler or Mapbox, which is a change to one style object.
- **The map does not cluster markers.** It plots one pin per result on the
  current page (at most 60), which is legible; plotting thousands would not be.
- **Search results do not link through to the listing detail yet.** Selecting a
  result highlights its pin; opening it still goes through the Listings tab.

### Property lifecycle

A listing is created as a `DRAFT`, gains an ownership document, and is submitted
for verification. Only an administrator moves it to `AVAILABLE`, and only then is
it searchable by clients. Every move goes through one state machine
([`domain/property-status.ts`](apps/api/src/domain/property-status.ts)) and
leaves a history row.

```
DRAFT ─▶ PENDING_VERIFICATION ─▶ AVAILABLE ─▶ UNDER_NEGOTIATION ─▶ BOOKED ─▶ SOLD / RENTED
             │        ▲                                              │
             ▼        │                                              │
          REJECTED ───┘                    WITHDRAWN ◀───────────────┘
```

Supporting documents are uploaded straight to object storage through a
short-lived presigned URL; the API verifies size and type against the bucket
rather than trusting the request. **Document access is a separate rule from
listing access** — a verified listing is public; the ownership deed behind it,
and the administrator's rejection remarks, are not. See
[ADR-0008](docs/adr/0008-document-storage.md).

### Search

Meilisearch is a derived index, not a second source of truth: it is rebuilt from
Postgres with `./dev.sh reindex`, kept current by a queue job on every listing
change, and only ever holds public inventory. If it is unreachable, search falls
back to Postgres, readiness reports `degraded` rather than `error`, and the
response says which engine answered.

```bash
curl 'localhost:3000/api/search/properties?city=Pune&bhk=3&maxPrice=9000000&sort=price_asc'
```

The endpoint is deliberately public — it can only return listings that already
passed verification, which is why nothing else may ever enter the index.

The Search tab pairs it with facet counts that come from the engine rather than
a hard-coded list — so a filter value with no matches is never offered — and a
MapLibre map that follows the results and supports "search this area" radius
queries against the GiST index.

Measured over 100,002 listings: **p95 64 ms at 50 concurrent users, 334 ms at
500**, against a 2-second requirement. See
[docs/benchmarks.md](docs/benchmarks.md).

### Lead routing

A client records a requirement; the routing rule assigns it immediately, or
records why it could not. Eligibility is checked in a fixed order — RERA licence
verified, accepting leads, under capacity, covers the locality, handles the
category — and among those eligible the least _proportionally_ loaded broker
wins, so a small desk is not buried by a large one.

```
requirement ─▶ routeLead() ─┬─▶ assigned + reason  ─▶ lead_assignments (AUTO)
                            └─▶ unassigned + reason ─▶ admin queue ─▶ manual assign (MANUAL)
```

Every assignment records why it happened. An administrator may override load and
territory, but never the licence. The database permits **one live assignment per
requirement**, so two brokers cannot both believe they hold a lead — the exact
condition a commission dispute grows from. See
[ADR-0009](docs/adr/0009-lead-routing.md).

Client contact details are masked until a lead is formally assigned, per the
security NFR.

### Money

Commission arithmetic runs entirely in **integer paise**
([`domain/commission.ts`](apps/api/src/domain/commission.ts)) — never a float.
The broker's share is computed as the remainder of the firm's, so the two always
add back to the total exactly, and a database CHECK constraint proves that held
through every write path.

An invoice stores what it was computed from — slab name, band rate, both shares —
rather than recomputing on read: a slab edited next quarter must not silently
restate an invoice that has already been paid. Invoice numbers come from a
Postgres sequence, so two brokers closing at the same moment cannot collide.

```
deal ₹47,00,000 → band 2.00% → ₹94,000 → firm ₹56,400 + broker ₹37,600
```

## Roadmap

| Phase | Week | Scope                                          | Requirements               |
| ----- | ---- | ---------------------------------------------- | -------------------------- |
| 00    | —    | Monorepo, local stack, CI, ADRs                | groundwork — done          |
| 01    | 1    | Identity, RBAC, audit spine, notifications     | FR-01, FR-12, FR-14 — done |
| 02    | 2    | Property lifecycle and admin verification      | FR-02, FR-03 — done        |
| 03    | 3    | Search, facets, map, 100k seed, benchmark      | FR-06 — done               |
| 04    | 4    | Brokers, clients, lead routing                 | FR-04, FR-05 — done        |
| 05    | 5    | Matching engine and site visits                | FR-07, FR-08 — done        |
| 06    | 6    | Offers, deals, agreements                      | FR-09, FR-10 — done        |
| 07    | 7    | Commission, invoicing, reporting               | FR-11, FR-13 — done        |
| 08    | 8    | PWA, i18n, security pass, observability, proof | FR-12, NFRs — done         |

## Demo accounts and signing in

Seeded by `./dev.sh seed`:

| Role   | Email              |
| ------ | ------------------ |
| Admin  | `admin@rebms.dev`  |
| Broker | `broker@rebms.dev` |
| Owner  | `owner@rebms.dev`  |
| Client | `client@rebms.dev` |

With `AUTH_MODE=local` the API issues and verifies its own tokens, so the stack
runs with no Supabase project:

```bash
TOKEN=$(curl -s localhost:3000/api/auth/dev-token \
  -H 'content-type: application/json' \
  -d '{"email":"admin@rebms.dev"}' | jq -r .accessToken)

curl -s localhost:3000/api/auth/me -H "authorization: Bearer $TOKEN"
```

`POST /api/auth/dev-token` exists only when `DEV_AUTH_ENABLED=true`, and the
environment schema refuses that flag — and `AUTH_MODE=local` — when `NODE_ENV`
is `production`. Pointing the API at a real project is two variables:
`AUTH_MODE=supabase` and `SUPABASE_JWKS_URL`.

### Authorization

Routes are authenticated by default; anonymous ones carry an explicit
`@Public()`. `@Roles('ADMIN')` gates by role, and a CASL ability decides whether
a user may act on a particular record. See
[ADR-0003](docs/adr/0003-auth-and-authorization.md).

### Audit trail

Every write to an audited model records actor, timestamp and before/after
values. The table is immutable at the database level rather than by convention:
the application connects as a role with `UPDATE`, `DELETE` and `TRUNCATE`
revoked on it, and CI asserts all three are refused. See
[ADR-0007](docs/adr/0007-audit-trail.md).

```bash
curl -s localhost:3000/api/users/<id>/audit -H "authorization: Bearer $TOKEN"
```
