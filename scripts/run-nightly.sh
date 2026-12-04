#!/bin/sh
set -eu

project=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$project"

case "${1:-}" in
    '')
        case "$(TZ=America/Sao_Paulo date +%H)" in
            21|22) ;;
            *) exit 0 ;;
        esac
        exec flock -n -E 0 /run/lock/radar-oportunidades-nightly.lock \
            docker compose exec -T app node server/nightly.js
        ;;
    --check)
        [ "$(TZ=America/Sao_Paulo date +%H:%M)" = 23:05 ] || exit 0
        exec docker compose exec -T app node server/nightly.js --check
        ;;
    *) exit 2 ;;
esac
