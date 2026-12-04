#!/bin/sh
set -eu

exec docker exec nginx_proxy_manager certbot renew \
    --cert-name radar-oportunidades.duckdns.org \
    --config-dir /data/radar-certbot/config \
    --work-dir /data/radar-certbot/work \
    --logs-dir /data/radar-certbot/logs \
    --quiet --no-random-sleep-on-renew \
    --deploy-hook 'nginx -t && nginx -s reload' "$@"
