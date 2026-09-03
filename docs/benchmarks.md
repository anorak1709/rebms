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

- **Dataset:** 130,002 listings; 122,193 public (`AVAILABLE` /
  `UNDER_NEGOTIATION`) and therefore indexed, 7,807 drafts correctly excluded.
- **Queries:** a mix of five shapes — free text, filtered, filtered + facets,
  geo radius, and deep pagination (pages 20–50). A benchmark that repeats one
  query measures the cache, not the system.
- **Generator:** deterministic (fixed PRNG seed), so a rerun benchmarks the same
  catalogue.

## Results

| Concurrency | Requests | p50    | p90    | p95        | max    | Errors |
| ----------- | -------- | ------ | ------ | ---------- | ------ | ------ |
| 50 VUs      | 48,016   | 29 ms  | 43 ms  | **49 ms**  | 379 ms | 0      |
| 500 VUs     | 45,787   | 293 ms | 436 ms | **615 ms** | 3.12 s | 0      |

Per query shape at 50 VUs (p95): free text 43 ms, filtered 45 ms, faceted
43 ms, geo radius 58 ms, deep pagination 42 ms.

**Verdict: the NFR is met, with the following caveat stated plainly.** At 50
concurrent users every one of 48,016 requests finished within 2 seconds. At 500
concurrent users the p95 was 615 ms — comfortably inside the requirement — but
**171 of 45,787 requests (0.37%) exceeded 2 seconds**, with a worst case of
3.12 s. Zero requests failed. That tail is a single-container API on a laptop
saturating, and it is precisely what the stateless-scaling requirement exists to
solve; it is recorded here rather than rounded away.

### These numbers replaced better-looking ones, twice

The first run measured a catalogue whose price bands were clustered into a few
localities by a correlated PRNG, so filtered queries were matching near-empty
sets. Replacing the generator with mulberry32 made the numbers worse and the
benchmark real.

The second correction was larger. The index held **213,851 documents for
122,193 public listings** — a full reindex upserted every current listing but
never removed documents for listings that no longer existed, so roughly 91,000
stale entries had accumulated across rebuilds. Facet counts were inflated by
exactly that number, and the benchmark was searching a catalogue nearly twice
the real size. `reindexAll` now builds into a scratch index and swaps it in, so
a rebuild is a replacement rather than an addition, and the figures above were
measured after the index and the database agreed exactly.

## Index reconciliation

Database and index agreed exactly at the time of measurement:

|                              | Count   |
| ---------------------------- | ------- |
| Listings in Postgres         | 130,002 |
| Public listings in Postgres  | 122,193 |
| Documents in Meilisearch     | 122,193 |
| Drafts leaked into the index | 0       |

This table is the reason the index-drift bug above was caught: it is checked
after every rebuild, and the two numbers stopped matching.
