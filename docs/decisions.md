# Decisions

Every choice in REBMS that had a real alternative, why this one was taken, and
what it costs. The ten [architecture decision records](adr/) hold the long form
for the load-bearing ones; this is the complete register, including the many
decisions too small for an ADR and the handful that evidence reversed.

Format for each: **what was decided**, why, what was rejected, and what it
costs. A decision with no cost listed is one that has not been thought about
hard enough.

---

## 1. Stack and shape

### TypeScript everywhere, one language

**Why.** The contracts between the API and the browser are zod schemas in
`packages/shared`, parsed on both sides. One language is what makes that
possible: the same object that validates a request body validates the response
the browser receives.

**Rejected.** Python or Go on the API. Both are better at some things than
Node; neither lets the frontend import the backend's validator.

**Cost.** Node's single-threaded runtime is the weakest link under load — the
500-user benchmark tail is a single API container saturating.

### pnpm workspaces and Turborepo ([ADR-0001](adr/0001-monorepo.md))

**Why.** Shared contracts need to live in one repository with the code that
uses them. Turborepo caches per package, so a change to the web app does not
re-run API tests.

**Rejected.** Separate repositories with a published contracts package —
correct at a larger scale, and a versioning tax at this one. Nx, which brings
more than this project needs.

**Cost.** A workspace-aware install step, and pnpm's strict `node_modules`
occasionally hides a transitive dependency that a package actually imports —
which is exactly how the duplicate Fastify problem in week 8 appeared.

### Separate API and SPA, two deployables ([ADR-0002](adr/0002-api-and-spa.md))

**Why.** The stateless-scaling NFR is about the API tier. Keeping the browser
application a static bundle means it scales on a CDN and the API scales
separately.

**Rejected.** Next.js with server components — one deployable, and a blurrier
answer to "what exactly is the stateless tier".

**Cost.** CORS configuration, and two things to deploy instead of one.

### Everything runs in Docker

**Why.** The machine this was built on has no Node and no pnpm installed at
all. `./dev.sh` wraps every command so the toolchain is the container's, not
the host's.

**Rejected.** nvm plus a documented setup — a README paragraph that goes stale
and a laptop-specific bug report six weeks later.

**Cost.** Every command pays container start-up. File watching needs polling,
because bind mounts on macOS do not deliver filesystem events into a container.

---

## 2. Data and correctness

### Invariants belong in the database, not in a service

This is the single most repeated decision in the project, so it is stated once:
**where a rule can be a constraint, it is a constraint.** Application code can
be bypassed by a migration script, a console session, or the next feature that
forgets. A constraint cannot.

| Rule                                        | How it is enforced                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| Audit rows are never altered                | The application connects as a role with no `UPDATE`/`DELETE` grant on `audit_log` |
| One live exclusive mandate per property     | Partial unique index, so non-exclusive mandates stay unrestricted                 |
| An assigned requirement always has a broker | `CHECK` plus `ON DELETE RESTRICT`                                                 |
| Commission shares total 100%                | `CHECK` on the slab                                                               |
| Invoice shares reconstitute the total       | `CHECK` on every write                                                            |
| Invoice numbers never collide               | Postgres sequence                                                                 |
| A listing references a known locality       | Foreign key — there is no free-text city                                          |

**Rejected.** Service-layer validation alone, which is where most applications
put these and where they quietly stop being true.

**Cost.** A constraint violation surfaces as a database error that has to be
translated into a decent message — see `guardDuplicate` in the localities
controller for the pattern.

### Money is integer paise, and crosses the wire as a decimal string

**Why.** FR-11 splits a commission between a firm and a broker. Doing that in
binary floating point is how rounding disputes are created. The broker's share
is computed as the _remainder_ of the firm's rather than a second rounded
percentage, so the two always reconstitute the total exactly.

**Rejected.** `number` in JSON (loses precision above 2^53 and rounds badly at
2 decimal places); a decimal library on the client (a dependency to do
arithmetic the client should not be doing).

**Cost.** Every money field is a string in the API contract, and the browser
formats rather than calculates.

### PostGIS geography derived by a trigger

**Why.** Prisma cannot write PostGIS columns. A trigger derives `geography`
from the latitude and longitude Prisma does write, so there is exactly one
source of truth and no way to save a row whose point disagrees with its
coordinates.

**Rejected.** Raw SQL for every property write, which would mean bypassing
Prisma — and with it the audit extension — on the most important table.

**Cost.** A hand-written migration, and a rule that is invisible from the
schema file.

### An unverified listing is _missing_, not _forbidden_

**Why.** Returning 403 for a specific id confirms that the id exists. Every
read the caller is not entitled to returns 404.

**Rejected.** Honest status codes, which leak the existence of records.

**Cost.** A developer debugging a permission problem sees "not found" and has
to check the logs to learn it was a permission problem. The log line says so.

---

## 3. Search

### Meilisearch as a derived, disposable index ([ADR-0004](adr/0004-search-index.md))

**Why.** Postgres full-text search does not do typo tolerance or faceting well
at 100k+ rows within the 2-second NFR. The index holds no truth of its own: it
can be deleted and rebuilt from Postgres at any time.

**Rejected.** Elasticsearch (an operational commitment out of scale for this),
and Postgres-only search (measured; it does not meet the faceting requirement
comfortably).

**Cost.** A second service to run, and a synchronisation path that can drift —
which it did, see §11.

### A Postgres fallback that returns the same results

**Why.** The availability NFR is 99.5%. If Meilisearch is down, search degrades
rather than failing, and readiness reports `degraded` rather than `error`.

**Cost.** Two implementations of the same query semantics, which have to be
kept in agreement. Comparing them found two real bugs in the fallback (a radius
prefilter capped at 5,000 ids, and free text matching the whole phrase
literally).

### A full rebuild builds into a scratch index and swaps

**Why.** `addDocuments` upserts but never deletes, so rebuilding in place
leaves a document behind for every listing that has since been withdrawn or
removed. That is drift, not a rebuild.

**Rejected.** Deleting all documents and re-adding — simpler, but search
returns nothing for the duration.

**Cost.** The rebuild waits for each batch to be ingested before swapping, so
it takes 19 seconds instead of 4. Correctness is worth 15 seconds of a
maintenance command.

---

## 4. Background work

### pg-boss on the same Postgres ([ADR-0005](adr/0005-background-jobs.md))

**Why.** A durable queue with no second datastore. The transactional database
is already there, already backed up, and already monitored.

**Rejected.** Redis with BullMQ — faster, and a second thing to run, pay for
and lose data in.

**Cost.** Queue throughput is bounded by the same database serving requests.
At this scale that is not close to the limit.

### A separate worker process, same image

**Why.** A slow match sweep must not slow down a request. The worker runs the
same modules and the same code, with a different entrypoint.

**Rejected.** In-process background jobs, which make the API's latency depend
on its background work.

**Cost.** A second container.

### `notify()` only enqueues

**Why.** Nothing user-facing waits on email delivery. The API publishes a job;
the worker resolves channels and writes the in-app record. The 90-day sweep
flagging 500 listings returns immediately and the notifications drain behind
it.

**Cost.** An in-app notification appears a moment after the action, not
synchronously with it.

### The nightly sweep is scheduled by pg-boss, not by `setInterval`

**Why.** The schedule lives in Postgres, so it survives a restart and does not
fire twice when a second worker is running.

**Rejected.** A timer in each container, which multiplies by the number of
containers.

**Cost.** A cron expression in code rather than in infrastructure.

---

## 5. Identity and access

### A `TokenVerifier` seam, with Supabase behind it ([ADR-0003](adr/0003-auth-and-authorization.md))

**Why.** Authentication is a hosted concern; authorization is not. The API
verifies a token through an interface with two implementations — a local issuer
so the whole stack runs with nothing to sign up for, and Supabase's JWKS in
production. Switching is a config change.

**Rejected.** Rolling password authentication from scratch (more security
surface than this project should own), and coupling directly to Supabase's SDK
in the API (which would make the local path impossible).

**Cost.** Two code paths to keep working, and the hosted one cannot be
exercised without a real project.

### Registration takes the email from the token and refuses to grant ADMIN

**Why.** Three rules make an open sign-up safe: the email comes from the
verified token and never from the request body; `ADMIN` is absent from the
accepted role list; and if the address matches an existing user with no
identity attached, the two are linked and **the role on file wins**. That last
one is what stops a seeded administrator being downgraded, or a client
promoting themselves by registering a second time.

**Rejected.** Reading the role from Supabase `user_metadata`, which is
client-writable — a self-service path to ADMIN.

**Cost.** Administrators must be provisioned by an administrator. That is the
point.

### CASL abilities filter at query level

**Why.** `accessibleBy(ability, 'read').Property` becomes a `WHERE` clause, so
a caller cannot fetch what the interface never shows them — the filter is in
the query, not applied to results afterwards.

**Rejected.** Checking permissions after loading, which reads rows the caller
may not see and relies on nobody forgetting the check.

**Cost.** Ability rules and Prisma filters are coupled; a schema change can
silently widen a rule.

### Listing visibility is not document visibility

**Why.** A verified listing is public. The ownership deed behind it is not, and
neither is the administrator's rejection note telling the owner their sale deed
was illegible. `canAccessPrivateDetail` is a separate predicate from "can read
this listing".

**Cost.** Two predicates where a careless implementation has one — and getting
this wrong twice (§11) is what earned it a dedicated function.

---

## 6. Files

### Three-step presigned upload ([ADR-0008](adr/0008-document-storage.md))

**Why.** The file goes straight from the browser to object storage. The API
issues a short-lived signed URL, then verifies with `HeadObject` what actually
landed — size and MIME type are read **from the bucket, never from the request
body**, and a file that fails the check is deleted rather than orphaned.

**Rejected.** Multipart upload through the API, which puts every megabyte
through the request tier and makes the body limit a file-size limit.

**Cost.** Three round trips instead of one, and a storage key format the API
has to validate belongs to the property being written.

### Photographs are public; documents are not

**Why.** A photograph is not evidence the way an ownership deed is. Anyone who
can see a listing can see its photographs.

**Cost.** An `<img>` tag cannot present a bearer token, so the cover shot needs
one public route. It answers **only** for listings that are already publicly
searchable; a draft's photographs are reachable only through the signed URLs
the authenticated gallery returns, and summaries return `null` so the card
falls back to its placeholder.

**Rejected.** A public bucket (photographs of unverified listings would leak),
and presigning inside the list mapper (an expiring URL cannot be cached or
stored in the search index).

---

## 7. Domain modelling

### Business rules are pure functions in `src/domain`

**Why.** Ten modules — lifecycle, routing, matching, negotiation, commission,
CSV escaping and the rest — with no database, no queue and no framework. They
are at 100% coverage, and the maintainability NFR's 70% floor is enforced
against exactly this directory.

**Rejected.** Rules inside services, which need a database to test and
therefore get tested less.

**Cost.** A mapping layer between the pure functions and the persistence code.

### The property lifecycle is a table, not a chain of `if`s

**Why.** Every allowed arrow is a row with the roles that may take it. Anything
absent is refused, and adding a route is a visible edit to one file.

**Cost.** A transition that needs extra context (an ownership document must
exist before verification) carries it as an explicit field on the request.

### Lead routing explains its refusals ([ADR-0009](adr/0009-lead-routing.md))

**Why.** "No eligible broker" is useless to an administrator. Ineligibility is
checked in a fixed order — licence, accepting, capacity, territory, category —
and the first failure is the reason returned.

**Cost.** More code than a boolean filter, and the order is a product decision
that has to be maintained deliberately.

### Matching separates membership from ranking

**Why.** Hard filters decide whether a property qualifies at all; the score
only orders what qualified. A high score can never smuggle in a property that
fails a requirement.

**Rejected.** A single weighted score with a threshold, where a strong match on
four criteria compensates for being in the wrong city.

### A counter-offer is a new offer, never an edit

**Why.** FR-09 asks for the full history with timestamps and the acting party.
An edit destroys exactly that.

**Cost.** Reading a negotiation means walking a parent chain, which the UI does
when it groups offers into threads.

### Commission bands are flat, not progressive

**Why.** "The applicable slab" is ambiguous. This reads it as a banded flat
rate — the containing band sets one rate for the whole value — rather than
progressive tiers. The difference is material, so it is stated in the code
rather than left for someone to discover from the numbers.

### An invoice stores what it was computed from

**Why.** Slab name, band rate, deal value and both shares are written onto the
invoice. A slab edited next quarter must not silently restate an invoice that
has already been paid.

**Rejected.** Recomputing on read, which is smaller and wrong.

---

## 8. Documents and reporting

### Agreements and invoices print; they are not rendered server-side

**Why.** Both are complete A4-styled pages, so the browser's own print dialogue
is the PDF generator.

**Rejected.** Puppeteer (a headless browser to run and keep alive) or a
layout-by-hand PDF library (a rendering pipeline to maintain). Either becomes
necessary the day a document has to be emailed unattended.

**Cost.** No server-side PDF. A viewer must press Ctrl+P.

### Reports export CSV, not xlsx

**Why.** CSV is what Excel opens. A spreadsheet library earns its place when a
report needs formulas or multiple sheets.

**Cost.** No formatting, no formulas, no second sheet.

### Recharts for the reporting page, after asking

The charting library was a deliberate exception to the "no dependency for what
a few lines can do" rule — a pipeline funnel genuinely reads better as a shape
than as six numbers — and it was put to the user as a choice rather than
assumed. It is loaded lazily, so nobody pays 116 kB for a page they do not
open.

---

## 9. The web application

### View state, not a router

**Why.** The user declined `react-router-dom`. Navigation is a discriminated
union in component state.

**Cost.** No deep links, no browser back button, and no way to share a URL to a
listing. This is the largest single limitation in the interface, and it is a
respected user decision rather than an oversight.

### The design language is Linear's editorial minimalism ([docs/design/linear.md](design/linear.md))

**Why.** The reference was supplied: calm neutrals, one surgical purple accent,
1px borders, 8px maximum radius, Inter throughout, high information density,
keyboard-first. It replaced the green property-portal look built the week
before.

**How.** The same technique as before — Tailwind's `slate` and `emerald` ramps
were redefined in `@theme`, so every existing class picked up the new colour
without twenty files being rewritten. `slate` now carries the neutral scale
from `#fafafa` to `#0f0f14`; `emerald` is the accent, `#5e6ad2`.

**Cost.** A `slate-500` in this codebase is not Tailwind's `slate-500`, and an
`emerald-600` is purple. The override is commented where it is defined, and it
is the reason the whole restyle was a day rather than a week.

### Status colour is a dot, and is not the accent

**Why.** The accent was already doing two jobs — brand _and_ "success" — so
"Available" was rendering in the same colour as the primary button. The spec
allows exactly one accent and rejects multi-colour palettes, but state still
has to be legible at a glance in a grid of listings.

**Decided.** Every status renders as a neutral chip with a small semantic dot,
from five tones: positive, pending, active, negative, neutral. Semantic colour
is a separate axis from brand colour, so this satisfies "one accent" without
flattening five states into one grey.

**Rejected.** Coloured pills (the previous design — rejected by the spec on
both counts: rounded pills and a second palette), and text-only status labels,
which are not scannable in a list.

**Cost.** Five dot colours to keep meaningful, and a chip that is slightly
wider than a bare label.

### Keyboard shortcuts as `g` chords, surfaced in the interface

**Why.** "Ship keyboard shortcuts. Surface them in the UI" is an explicit
instruction in the reference, and a shortcut nobody can discover is not a
feature. Every destination has a `g`-prefixed chord; the rail shows each chord
on hover, and `?` opens the full list.

**Rejected.** A `Cmd+K` command palette — more capable, and a search box, a
fuzzy matcher and a result list to build and maintain for an application whose
navigation is thirteen fixed destinations.

**Cost.** A key handler that has to know when _not_ to fire: it ignores every
keystroke aimed at an input, textarea, select or contenteditable, and the chord
expires after 1.5 seconds so a stray `g` cannot swallow the next keypress.

### A bottom bar below 768px, not a drawer

**Why.** The reference specifies it. Four destinations plus "More" reach the
bar; the rest open in a sheet.

**Cost.** Only four destinations are one tap away on a phone, and which four is
a judgement — Dashboard, Search, Listings, Deals.

### Wide tables become key-value pairs below 640px

**Why.** Six columns of broker performance are unreadable on a phone, and
horizontal scrolling in a report hides data rather than showing it. Each cell
names its own column through `data-label`, so the header row is dropped without
the numbers losing their meaning.

**Cost.** Every cell in a stacked table needs that attribute, and forgetting
one produces a number with no label — which is exactly what happened once, on
the locality table's closed-deal count, because the cell was textually
identical to one already handled.

### No gradients, and no hero illustration

**Why.** Both are explicit rejections in the reference. The sign-in panel is
now typographic with three real figures from the system, and the listing card's
photo placeholder is a flat surface with the property type set in mono.

**Cost.** A less immediately colourful first screen. The figures earn it back:
they are true and they are current.

### A rail and a drawer, not a tab strip

**Why.** Twelve destinations do not fit on one row; the previous tab strip
wrapped onto three lines on a phone.

### The map and the charts are code-split

**Why.** Most sessions open neither, and the mobile-first NFR means a client on
a phone should not pay for MapLibre and Recharts before the dashboard paints.
Initial download went from 603 kB to 225 kB gzipped.

**Cost.** A brief loading state on first opening search or reporting.

### Translation without an i18n library ([ADR-0010](adr/0010-translation-without-a-library.md))

**Why.** The features an i18n library exists for — interpolation, plural rules,
namespaces, lazy catalogues — are not what this interface needs, and the bundle
was being trimmed for phones in the same week.

**Cost.** No plural rules, no RTL. Only the navigation and sign-in screens are
translated so far, and the Hindi and Marathi catalogues have not been reviewed
by a native speaker.

### The service worker never caches `/api`

**Why.** A broker must not be shown yesterday's lead list, an invoice that has
since been paid, or a listing that has been withdrawn. The shell and static
assets are cached so the app opens offline; then it says plainly that it cannot
reach the server.

**Rejected.** Stale-while-revalidate on API reads, which is a correctness
hazard on money and on lead ownership.

---

## 10. Operations

### Rate limiting keyed on the caller, with sign-in on its own counter

**Why.** Behind a load balancer every request shares one socket address, so an
IP-only key throttles all authenticated users together. Sign-in gets 10 a
minute against 300 for everything else — and a **separate counter**, because
one shared counter means a burst of anonymous requests spends the allowance for
signing in.

### A `default-src 'none'` content policy

**Why.** The API serves JSON and never HTML. Nothing should ever be rendering
these responses, so nothing is allowed to load.

### One request id, in the log line and in the response

**Why.** A user reporting "it said something went wrong" hands over an id that
finds the exact stack trace. It is taken from `x-request-id` when a proxy
supplies one, generated otherwise.

**Cost.** An id in every error body, which is one more field for a client to
ignore.

### 5xx logs a stack; 4xx logs a line

**Why.** A 400 is the caller being told no. Logging a stack for each one buries
the real failures.

---

## 11. Decisions the evidence reversed

The useful half of this document. Each of these was believed, then measured.

### The seeded catalogue was clustered, and the benchmark was measuring nothing

A correlated LCG drew locality and price back to back, so most localities had no
cheap listings and filtered queries were matching near-empty sets. Replacing it
with mulberry32 made the p95 **worse** — and real. The benchmark document says
so, because the better-looking numbers were meaningless.

### The search index had accumulated 91,000 stale documents

Meilisearch held **213,851 documents for 122,193 listings**. A full reindex
upserted every current listing and removed nothing, so documents for listings
that no longer existed had piled up across rebuilds. Facet counts were inflated
by exactly that number and the benchmark was searching a catalogue nearly twice
the real size. The rebuild now swaps a freshly built index in. The
reconciliation table in [benchmarks.md](benchmarks.md) is what caught it.

### `maxTotalHits` was set below the size of the catalogue it counts

The cap was 100,000 against 122,193 listings, so the interface reported a
smaller catalogue than existed. Raised, and commented with why it has to stay
ahead of the data.

### Document access was conflated with listing access — twice

Any client could fetch a signed URL for an ownership deed. Fixed. Then the
status history leaked an administrator's rejection remarks to clients the same
way. [ADR-0008](adr/0008-document-storage.md) records that the mistake was made
twice, which is why both now go through one predicate.

### Seven requirements were assigned to nobody

`onDelete: SetNull` orphaned them: the requirement stayed `ASSIGNED` with a null
broker. A `CHECK` constraint and `ON DELETE RESTRICT` now make that state
unrepresentable, and the orphans were returned to the queue.

### `leadToVisitRatio` meant two different things

The broker report said 2 and the summary said 0.267 — the same name for a
count-per-lead and a conversion rate, one of them unbounded. A ratio someone
acts on cannot do that. Both now compute the share of leads that produced a
viewing, bounded at 1.

### A broker was recorded as their own client

An `else if` meant the requirement's client was only read when a client
proposed the visit.

### `ENQUIRY_RECEIVED` was reused for property status changes

Muting enquiries would have silently muted verification results — two unrelated
things behind one switch. `PROPERTY_STATUS_CHANGED` was added.

### The reports API returned numbers as strings

`ROUND()` returns `numeric`, which Prisma hands back as a string, and
`$queryRaw<BrokerPerformanceRow[]>` is a type assertion the compiler cannot
check — so the API had been serving the wrong type since week 7 with nothing
noticing. Cast to `float8`, and both raw reports now parse through their own
zod schema before returning.

### `min={1} step={1000}` made every round rupee amount unsubmittable

Valid values were 1, 1001, 2001 … so ₹15,00,000 was silently refused by native
validation. Only a real click found it.

### The seed made 62,924 listings idle

The generator spread activity over 200 days, so the 90-day re-verification
sweep would have emptied half the search index over its first few months. The
window was narrowed so the rule has honest work rather than a demolition job.

### `visitToDealRatio` could exceed 100%, exactly as its sibling had

Caught by reading the restyled dashboard: **Visit → deal 200.0%**. Closed deals
were being divided by completed visits, but a deal can close without a viewing
ever being recorded, so the numerator was not a subset of the denominator — the
same flaw fixed in `leadToVisitRatio` in week 7, still sitting in the metric
next to it. Both the summary and the per-broker report now count _completed
visits that led to a closure_, and a broker with no completed visits gets
`null` rather than a misleading zero.

The lesson generalises: fixing one instance of a bug is not fixing the bug.
Its siblings needed the same grep, and did not get it.

### One rate-limit counter served two different budgets

Fifteen anonymous requests had already eaten into the sign-in allowance — a page
of listing photographs would have locked someone out of logging in. The buckets
are now separate.
