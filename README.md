# REBMS — Real Estate cum Broker Management System

A single source of truth for property inventory and brokerage activity, built
so that every enquiry, site visit and negotiation is traceable to a specific
broker. That evidence chain is the point: commission disputes exist because
nobody can prove who introduced whom.

> **Status: week 3 complete.** Faceted search over 100,002 listings answers in
> **39 ms at p95** against a 2-second requirement, with a Postgres fallback when
> the index is down — and a search UI with live facet counts and a map.
> Numbers and conditions in [docs/benchmarks.md](docs/benchmarks.md).
> See [the roadmap](#roadmap).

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
| Web   | React 19, Vite, Tailwind v4, shadcn/ui, MapLibre                                |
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

## Known limitations

Stated up front rather than discovered later.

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
- **Property images are modelled but have no upload route.** Documents do;
  images reuse the same storage seam and land with the search UI.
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

Measured over 100,002 listings: **p95 39 ms at 50 concurrent users, 334 ms at
500**, against a 2-second requirement. See
[docs/benchmarks.md](docs/benchmarks.md).

## Roadmap

| Phase | Week | Scope                                          | Requirements               |
| ----- | ---- | ---------------------------------------------- | -------------------------- |
| 00    | —    | Monorepo, local stack, CI, ADRs                | groundwork — done          |
| 01    | 1    | Identity, RBAC, audit spine, notifications     | FR-01, FR-12, FR-14 — done |
| 02    | 2    | Property lifecycle and admin verification      | FR-02, FR-03 — done        |
| 03    | 3    | Search, facets, map, 100k seed, benchmark      | FR-06 — done               |
| 04    | 4    | Brokers, clients, lead routing                 | FR-04, FR-05               |
| 05    | 5    | Matching engine and site visits                | FR-07, FR-08               |
| 06    | 6    | Offers, deals, agreement PDFs                  | FR-09, FR-10               |
| 07    | 7    | Commission, invoicing, reporting               | FR-11, FR-13               |
| 08    | 8    | PWA, i18n, security pass, observability, proof | FR-12, NFRs                |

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
