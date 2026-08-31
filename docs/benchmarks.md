# Search benchmark

The performance NFR reads:

> A filtered search over 1,00,000 listings should return the first page within
> 2 seconds; the system should support 500 concurrent users at launch.

These are measured numbers, not estimates. Reproduce them with:

```bash
./dev.sh seed:bulk 100000   # ~8s
./dev.sh reindex            # ~5s to submit, ~5s for Meilisearch to settle
VUS=50 DURATION=30s ./dev.sh bench
```

## Conditions

Everything below ran on **Docker Compose on a single developer laptop** — API,
Postgres, Meilisearch and the load generator all sharing one machine. That is
the honest framing: it is not a production topology, and the API had no
horizontal scaling. Numbers on managed infrastructure will differ, and the
public demo carries a smaller dataset because Supabase's free tier caps at
500 MB.

- **Dataset:** 100,002 listings; 91,659 public (`AVAILABLE` /
  `UNDER_NEGOTIATION`) and therefore indexed, 8,343 drafts correctly excluded.
- **Queries:** a mix of five shapes — free text, filtered, filtered + facets,
  geo radius, and deep pagination (pages 20–50). A benchmark that repeats one
  query measures the cache, not the system.
- **Generator:** deterministic (fixed PRNG seed), so a rerun benchmarks the same
  catalogue.

## Results

| Concurrency | Requests | p50    | p90    | p95        | max    | Errors |
| ----------- | -------- | ------ | ------ | ---------- | ------ | ------ |
| 50 VUs      | 62,076   | 22 ms  | 32 ms  | **39 ms**  | 275 ms | 0      |
| 500 VUs     | 58,791   | 247 ms | 310 ms | **334 ms** | 2.64 s | 0      |

Per query shape at 50 VUs (p95): free text 32 ms, filtered 64 ms, faceted
32 ms, geo radius 39 ms, deep pagination 31 ms.

**Verdict: the NFR is met, with the following caveat stated plainly.** At 50
concurrent users every request finished within 2 seconds. At 500 concurrent
users the p95 was 334 ms — comfortably inside the requirement — but **80 of
58,791 requests (0.14%) exceeded 2 seconds**, with a worst case of 2.64 s. Zero
requests failed. That tail is a single-container API on a laptop saturating, and
it is precisely what the stateless-scaling requirement exists to solve; it is
recorded here rather than rounded away.

## Index reconciliation

Database and index agreed exactly at the time of measurement:

|                              | Count   |
| ---------------------------- | ------- |
| Listings in Postgres         | 100,002 |
| Public listings in Postgres  | 91,659  |
| Documents in Meilisearch     | 91,659  |
| Drafts leaked into the index | 0       |

## Postgres fallback

ADR-0004 makes Meilisearch a derived index and requires search to degrade rather
than fail. Measured with Meilisearch stopped:

| Query                                     | Meilisearch        | Postgres fallback   | Totals agree?     |
| ----------------------------------------- | ------------------ | ------------------- | ----------------- |
| Filtered (city + type + BHK + price band) | 16 ms              | 105 ms              | yes — 343         |
| Geo radius (8 km)                         | 15 ms              | 673 ms              | yes — 4,612       |
| Free text ("sunlit villa")                | 8 ms · 10,563 hits | 153 ms · 2,211 hits | **no, by design** |

Readiness reported `degraded` with HTTP 200 throughout, and every search
returned results.

The free-text difference is a genuine semantic difference between the engines,
not a defect: Meilisearch ranks documents matching _any_ term, while the
fallback requires _every_ term to appear. The fallback therefore returns a
strict subset — fewer, more precise results, never results the index would not
have returned. That is the safe direction for a degraded path.

Two fallback bugs were found by running this comparison, and both would have
shipped silently because the fallback only runs when the index is already down:

- The radius pre-filter capped its result set at 5,000 ids, so the fallback
  quietly returned fewer listings than the index for the same query.
- Free text matched the entire phrase as one literal substring, so a two-word
  query returned nothing at all while the index returned ten thousand hits.
