# Architecture decision records

One file per decision that would be expensive to reverse. Written when the
decision is made, not reconstructed afterwards.

Format: Context (the forces), Decision (what we chose), Consequences (what we
accept, including the bad parts). A record is never edited once accepted — it
is superseded by a new one that links back.

| ADR                                    | Decision                                             | Status   |
| -------------------------------------- | ---------------------------------------------------- | -------- |
| [0001](0001-monorepo.md)               | pnpm workspaces + Turborepo                          | Accepted |
| [0002](0002-api-and-spa.md)            | Separate NestJS API and React SPA                    | Accepted |
| [0003](0003-auth-and-authorization.md) | Supabase Auth, authorization in the application tier | Accepted |
| [0004](0004-search-index.md)           | Meilisearch as a derived index                       | Accepted |
| [0005](0005-background-jobs.md)        | pg-boss instead of Redis and BullMQ                  | Accepted |
| [0006](0006-pwa-not-native.md)         | PWA instead of native mobile apps                    | Accepted |
