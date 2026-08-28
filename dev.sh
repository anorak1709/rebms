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
  studio)    ensure_env; $C run --rm --service-ports toolbox pnpm --filter @rebms/db run studio ;;
  psql)      $C exec postgres psql -U rebms -d rebms ;;

  test)      $TOOLBOX pnpm test ;;
  lint)      $TOOLBOX pnpm lint ;;
  typecheck) $TOOLBOX pnpm typecheck ;;
  build)
    # `nest build` sets deleteOutDir, so a full build wipes apps/api/dist while
    # `nest start --watch` is serving from it — the dev server dies and does not
    # come back on its own.
    if $C ps --services --filter status=running 2>/dev/null | grep -qxE 'api|worker'; then
      echo "The api dev server is running and shares apps/api/dist with this build."
      echo "Stop it first (./dev.sh down), or run ./dev.sh restart afterwards."
      printf 'Continue anyway? [y/N] '
      read -r reply
      [ "$reply" = "y" ] || [ "$reply" = "Y" ] || exit 1
    fi
    $TOOLBOX pnpm build
    ;;

  restart)   $C restart api worker web ;;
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
  ./dev.sh seed        load the demo users
  ./dev.sh studio      open Prisma Studio on :5555
  ./dev.sh psql        psql shell on the dev database

  ./dev.sh test        run the test suites
  ./dev.sh lint        eslint
  ./dev.sh typecheck   tsc --noEmit across the workspace
  ./dev.sh build       build every package (stop the dev server first)
  ./dev.sh restart     restart the api and web containers

  ./dev.sh pnpm <...>  run an arbitrary pnpm command in the workspace
  ./dev.sh logs [svc]  follow logs (default: api)
  ./dev.sh sh          shell inside the toolbox container

First run:  ./dev.sh install && ./dev.sh migrate --name init && ./dev.sh seed && ./dev.sh up
USAGE
    ;;
esac
