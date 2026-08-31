#!/usr/bin/env bash
#
# Every command in this repo runs inside Docker, because the host is not
# assumed to have Node or pnpm. Run ./dev.sh with no arguments for help.
set -euo pipefail
cd "$(dirname "$0")"

C="docker compose"
TOOLBOX="$C run --rm toolbox"

ensure_env() {
  if [ ! -f .env ]; then
    cp .env.example .env
    echo "→ created .env from .env.example"
  fi
}

case "${1:-help}" in
  install)
    ensure_env
    $C build
    $TOOLBOX sh -lc "pnpm install && pnpm --filter @rebms/shared run build && pnpm --filter @rebms/db run generate && pnpm --filter @rebms/db run build"
    ;;

  up)
    ensure_env
    $C up --build api worker web
    ;;

  down)    $C down ;;
  reset)   $C down -v && echo "→ volumes removed; run ./dev.sh install next" ;;
  logs)    shift; $C logs -f "${@:-api}" ;;
  ps)      $C ps ;;

  migrate)
    ensure_env
    shift || true
    $TOOLBOX pnpm --filter @rebms/db run migrate "$@"
    ;;

  seed)      ensure_env; $TOOLBOX pnpm --filter @rebms/db run seed ;;
  reindex)   ensure_env; $TOOLBOX pnpm --filter @rebms/api run reindex ;;
  seed:bulk) ensure_env; shift; $TOOLBOX pnpm --filter @rebms/db run seed:bulk "$@" ;;

  bench)
    shift
    docker run --rm -i --network rebms_default \
      -e BASE_URL="${BASE_URL:-http://api:3000}" -e VUS="${VUS:-50}" -e DURATION="${DURATION:-30s}" \
      grafana/k6:latest run - < infra/k6/search.js
    ;;
  studio)    ensure_env; $C run --rm --service-ports toolbox pnpm --filter @rebms/db run studio ;;
  psql)      $C exec postgres psql -U rebms -d rebms ;;

  test)      $TOOLBOX pnpm test ;;
  lint)      $TOOLBOX pnpm lint ;;
  typecheck) $TOOLBOX pnpm typecheck ;;
  # Safe to run while the dev servers are up: nest-cli has deleteOutDir off, so
  # a build overwrites dist rather than removing it. See apps/api/README.md.
  build)     $TOOLBOX pnpm build ;;

  # --force-recreate, not `restart`: a restarted container keeps the environment
  # it was created with, so edits to .env are silently ignored.
  restart)   $C up -d --force-recreate api worker web ;;
  format)    $TOOLBOX pnpm format ;;

  pnpm)      shift; $TOOLBOX pnpm "$@" ;;
  sh)        $TOOLBOX bash ;;

  *)
    cat <<'USAGE'
REBMS — development commands (all run in Docker)

  ./dev.sh install     install dependencies, generate the Prisma client, build packages
  ./dev.sh up          start the API (:3000), worker, and web (:5173) with Postgres and Meilisearch
  ./dev.sh down        stop everything
  ./dev.sh reset       stop and delete all data volumes

  ./dev.sh migrate     prisma migrate dev   (e.g. ./dev.sh migrate --name add_properties)
  ./dev.sh seed        load the demo users, localities and broker profile
  ./dev.sh reindex     rebuild the Meilisearch index from Postgres
  ./dev.sh seed:bulk [n]  generate n listings (default 100000) for benchmarking
  ./dev.sh bench       k6 load test against the search NFR (VUS=, DURATION= to override)
  ./dev.sh studio      open Prisma Studio on :5555
  ./dev.sh psql        psql shell on the dev database

  ./dev.sh test        run the test suites
  ./dev.sh lint        eslint
  ./dev.sh typecheck   tsc --noEmit across the workspace
  ./dev.sh build       build every package
  ./dev.sh restart     restart the api and web containers

  ./dev.sh pnpm <...>  run an arbitrary pnpm command in the workspace
  ./dev.sh logs [svc]  follow logs (default: api)
  ./dev.sh sh          shell inside the toolbox container

First run:  ./dev.sh install && ./dev.sh migrate --name init && ./dev.sh seed && ./dev.sh up
USAGE
    ;;
esac
