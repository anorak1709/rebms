# Execution flow

How a request moves through REBMS, and how a property moves from an owner's
draft to a paid brokerage invoice. Companion to [decisions.md](decisions.md),
which says _why_ each piece is shaped this way.

---

## 1. The processes

Six services in development, three of which run this codebase — the API, the
worker, and the browser bundle Vite serves.

```mermaid
flowchart LR
  Browser["Browser<br/>React SPA"]
  API["API<br/>NestJS on Fastify"]
  Worker["Worker<br/>same image, no HTTP"]
  PG[("Postgres<br/>+ PostGIS + pg-boss")]
  Meili[("Meilisearch")]
  S3[("MinIO / S3")]

  Browser -->|"REST, bearer token"| API
  Browser -->|"presigned PUT / GET"| S3
  API --> PG
  API -->|"read"| Meili
  API -->|"enqueue"| PG
  Worker -->|"consume"| PG
  Worker -->|"write"| Meili
  Worker -->|"email"| Outbox["Email provider"]
  API --> S3
```

The API and the worker are the **same image with different entrypoints**
(`main.ts` and `worker.ts`). The API never does slow work; the worker never
serves HTTP. The queue is a set of tables inside the same Postgres, so there is
no second datastore to run or lose.

---

## 2. A request, end to end

Every authenticated call takes the same path. The guard denies by default —
an anonymous endpoint is visible as an explicit `@Public()`.

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as Fastify
  participant G as AuthGuard
  participant R as RolesGuard
  participant P as ZodValidationPipe
  participant S as Service
  participant DB as Postgres

  B->>F: GET /api/deals  (Bearer …)
  Note over F: request id assigned<br/>rate limit checked
  F->>G: token → TokenVerifier
  G->>DB: user by subject
  G-->>F: 401 if unknown / 403 if deactivated
  F->>R: @Roles metadata
  R-->>F: 403 if role not listed
  F->>P: body parsed against the shared zod schema
  P-->>F: 400 with field paths if invalid
  F->>S: typed input + AuthenticatedUser
  S->>DB: query scoped by CASL ability
  DB-->>S: rows the caller may see
  S-->>B: DTO, parsed by the same schema in the browser
```

Two details that matter:

- **The same zod schema validates both ends.** `packages/shared` is imported by
  the API and by the browser, so a response the API mis-shapes fails in the
  client rather than rendering as `undefined`.
- **A record the caller may not read returns 404, not 403.** Confirming an id
  exists is itself a leak.

When anything throws, one filter turns it into both a log line and a response
carrying the same request id:

```
{"statusCode":404,"error":"NotFound","message":"No property …","requestId":"trace-me-123"}
404 GET /api/properties/… id=trace-me-123 user=ca8af79f-… — "No property …"
```

---

## 3. Write, then derive

No request waits on search indexing or email. A write commits to Postgres,
enqueues, and returns.

```mermaid
flowchart TD
  W["Service writes to Postgres"] --> A["Audit row<br/>(Prisma extension)"]
  W --> Q{"enqueue"}
  Q --> N["notifications.dispatch"]
  Q --> SS["search.sync"]
  Q --> M["matching.refresh"]
  N --> ND["Worker: resolveChannels()<br/>in-app row + email"]
  SS --> SD["Worker: index / de-index one listing"]
  M --> MD["Worker: re-rank a requirement"]
  Cron["pg-boss schedule<br/>02:15 IST"] --> RV["properties.reverification-sweep"]
  RV --> RD["Worker: flag idle listings"]
```

`notify()` **only enqueues**. The worker resolves which channels apply for that
user and that event, writes the in-app record, and sends email. That is why the
90-day sweep can flag 500 listings and return immediately while notifications
drain behind it.

---

## 4. The business flow

The whole system, in the order a property actually moves through it. Each
requirement is marked where it applies.

```mermaid
flowchart TD
  subgraph Inventory
    D["DRAFT<br/>owner creates · FR-02"] --> PV["PENDING_VERIFICATION<br/>needs an ownership document"]
    PV -->|"admin verifies · FR-03"| AV["AVAILABLE<br/>publicly searchable"]
    PV -->|"admin rejects, with remarks"| RJ["REJECTED"]
    RJ -->|"owner fixes"| PV
    AV -->|"idle 90 days"| PV
  end

  subgraph Demand
    RQ["Requirement captured · FR-05"] --> LA["Assigned to a broker<br/>territory + current load"]
    LA --> MT["Ranked matches · FR-07"]
  end

  AV --> SR["Search + facets + map · FR-06"]
  MT --> SV["Site visit · FR-08<br/>outcome: interest + feedback"]
  SR --> SV
  SV --> OF["Offer · FR-09"]
  OF -->|"counter (a new offer)"| OF
  OF -->|"accepted"| BK["Booking + token · FR-10"]
  BK --> AG["Agreement generated<br/>from a template"]
  AG --> AK["Both parties acknowledge"]
  AK --> CL["Deal closed<br/>listing → SOLD / RENTED"]
  CL --> IN["Commission + invoice · FR-11"]
  IN --> RP["Management reports · FR-13"]
```

Everything above writes an audit row (FR-14) and may raise a notification
(FR-12).

### Two rules that shape this flow

**A listing idle for 90 days goes back for re-verification.** A nightly sweep
finds `AVAILABLE` listings whose `lastActivityAt` is past the cutoff, re-checks
the pure `needsReverification` rule, moves them to `PENDING_VERIFICATION` with a
**null actor** — the clock did it, not a person — de-indexes them, and notifies
the owner.

**Commission follows the first verified site visit.** The broker of record
travels with the requirement, which is why an offer must be placed against an
assigned requirement: that is what carries the introduction the brokerage is
owed against.

---

## 5. Money, precisely

```mermaid
flowchart LR
  DV["Deal value<br/>₹1,60,00,000"] --> B{"applicable band"}
  B --> R["rate 1.50%<br/>= 150 basis points"]
  R --> T["total ₹2,40,000"]
  T --> F["firm 60% → ₹1,44,000"]
  T --> BR["broker = remainder → ₹96,000"]
  F --> CK{{"CHECK: firm + broker = total"}}
  BR --> CK
```

All of it in integer paise. The broker's share is the **remainder** of the
firm's, not a second rounded percentage, so the two always reconstitute the
total — and a database constraint proves that held through every write path.

---

## 6. Uploading a file

Documents and photographs take the same three steps. The file never passes
through the API.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant S as Object storage

  B->>A: POST …/images/upload-url
  Note over A: checks write permission<br/>and the per-listing cap
  A-->>B: storageKey + short-lived signed PUT URL
  B->>S: PUT the file directly
  S-->>B: 200
  B->>A: POST …/images  { storageKey }
  Note over A: key must belong to this property<br/>HeadObject reads real size + MIME
  A->>S: HeadObject
  A-->>B: record created — or the object deleted and a 400
```

Size and type come **from the bucket, never from the request body**. A file
that fails the check is removed rather than left orphaned.

Reading them differs, because a photograph is not evidence:

|                       | Who may read                                      | How it is served                           |
| --------------------- | ------------------------------------------------- | ------------------------------------------ |
| Documents             | Owner, administrator, broker with a live mandate  | Signed URL from an authenticated route     |
| Photographs (gallery) | Anyone who may read the listing                   | Signed URL from an authenticated route     |
| Cover shot on a card  | Anyone, **if the listing is publicly searchable** | One public route that 302s to a signed URL |

The last row exists because an `<img>` tag cannot present a bearer token. A
draft's photographs are reachable at no public address at all.

---

## 7. Signing in

Two modes behind one interface. The API picks its verifier from `AUTH_MODE`;
the browser picks its path from whether a Supabase project is configured.

```mermaid
flowchart TD
  Start["Open the app"] --> Cfg{"Supabase configured?"}
  Cfg -->|no| Dev["Local issuer:<br/>pick a seeded account"]
  Cfg -->|yes| Sup["Supabase sign-in / sign-up"]
  Sup --> Conf{"email confirmed?"}
  Conf -->|no| Wait["'Confirm your email' screen<br/>+ resend"]
  Conf -->|yes| Sess["Session issued"]
  Sess --> Me["GET /api/auth/me"]
  Me -->|200| App["Signed in"]
  Me -->|401 with a live session| Reg["'Finish setting up'<br/>POST /api/auth/register"]
  Reg --> App
  Dev --> App
```

A valid token that names an identity with no application account is **not an
error** — it is a sign-up to finish. Registration takes the email from the
verified token, refuses to grant `ADMIN`, and when it links to an existing
account the role already on file wins.

---

## 8. Moving around the interface

There is no router — the user declined one — so navigation is a discriminated
union in `App`'s state, and three inputs write to it.

```mermaid
flowchart TD
  K["Keydown anywhere"] --> T{"typing?<br/>input · textarea · select · contenteditable"}
  T -->|yes| Ignore["ignored — never steal a keystroke"]
  T -->|no| M{"modifier held?"}
  M -->|yes| Ignore
  M -->|no| E{"which key"}
  E -->|"Escape"| Close["close sheets, drop any pending chord"]
  E -->|"?"| Help["toggle the shortcut sheet"]
  E -->|"g"| Arm["arm the chord · expires in 1.5s"]
  Arm --> Second{"next key in the map?"}
  Second -->|yes| Nav["setView(target)"]
  Second -->|no| Drop["chord dropped"]
  Click["Rail / bottom bar / More sheet"] --> Nav
  Deep["In-page navigation<br/>a search hit, a listing row"] --> Local["local detail state<br/>search results stay mounted"]
```

Opening a listing from search sets local state inside `SearchPage` rather than
replacing the view, which is why **Back returns to the same page of the same
search** with no refetch — the query, the filters and the results were never
unmounted.

### Breakpoints

| Width   | Navigation                                         | Wide tables                                 |
| ------- | -------------------------------------------------- | ------------------------------------------- |
| ≥ 768px | Rail, with each destination's chord shown on hover | Full columns                                |
| < 768px | Fixed bottom bar — four destinations plus **More** | Full columns                                |
| < 640px | Fixed bottom bar                                   | Stacked key-value pairs, header row dropped |

---

## 9. Search

```mermaid
flowchart TD
  Q["Query + filters"] --> H{"Meilisearch healthy?"}
  H -->|yes| M["Meilisearch:<br/>facets, typo tolerance, geo"]
  H -->|no| P["Postgres fallback:<br/>same semantics, degraded"]
  M --> F["status IN (AVAILABLE, UNDER_NEGOTIATION)<br/>always applied first"]
  P --> F
  F --> Res["Page of hits + facet counts"]
```

The status filter is emitted first and unconditionally, so an unverified
listing cannot reach a search result by any combination of parameters. String
values are JSON-encoded into the filter expression — an injection guard with a
test behind it.

The index is derived and disposable. A full rebuild builds into a scratch index
and swaps it in, because upserting alone never removes documents for listings
that no longer exist.

---

## 10. Where each requirement lives

|       | Requirement                 | Entry point                   | Rule                            |
| ----- | --------------------------- | ----------------------------- | ------------------------------- |
| FR-01 | Roles and sign-up           | `auth/`                       | `authenticated-user.ts`         |
| FR-02 | Listings, documents, images | `properties/`                 | `domain/property-status.ts`     |
| FR-03 | Administrator verification  | `properties/`                 | `domain/property-status.ts`     |
| FR-04 | Broker onboarding           | `brokers/`                    | licence verified before routing |
| FR-05 | Lead capture and routing    | `requirements/`               | `domain/lead-routing.ts`        |
| FR-06 | Search                      | `search/`                     | `domain/search-filters.ts`      |
| FR-07 | Matching                    | `matching/`                   | `domain/matching.ts`            |
| FR-08 | Site visits                 | `visits/`                     | `domain/visit-status.ts`        |
| FR-09 | Offers                      | `deals/offers.service.ts`     | `domain/negotiation.ts`         |
| FR-10 | Bookings and agreements     | `deals/deals.service.ts`      | `domain/agreement-template.ts`  |
| FR-11 | Commission and invoicing    | `finance/invoices.service.ts` | `domain/commission.ts`          |
| FR-12 | Notifications               | `notifications/`              | `domain/notification-policy.ts` |
| FR-13 | Reporting                   | `finance/reports.service.ts`  | `domain/csv.ts`                 |
| FR-14 | Audit trail                 | `packages/db/src/audit.ts`    | database role, not code         |

The right-hand column is the point: every rule that a reader would want to
argue with lives in a pure module with no database, and is tested to 100%.
