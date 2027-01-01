#!/usr/bin/env bash
# Run only against an isolated Compose project, after startup. Health and image
# rollback need independent checks. This drill tests replica failover only.
set -euo pipefail
export BASE_URL=http://127.0.0.1:8080 PACE=495
id="demo-$(date +%s)"
export READ_ID="$id"
node --env-file=.env scripts/field.cjs data/hearing.json "$id"
node --env-file=.env scripts/load.cjs healthy
trap 'docker compose start east' EXIT
node --env-file=.env scripts/load.cjs interrupted &
load=$!
sleep 7
date -u > evidence/incident.txt
docker compose stop east
sleep 14
curl -fsS http://127.0.0.1:9090/api/v1/alerts >evidence/alert.json
docker compose start east
date -u >>evidence/incident.txt
wait "$load"
sleep 8
curl -fsS http://127.0.0.1:9090/api/v1/alerts >evidence/recovery.json
docker compose ps
docker compose logs --no-log-prefix east west | grep '^{' > evidence/requests.ndjson
docker compose exec -T db psql -At -U evidence -d evidence -c 'SELECT json_build_object($$request$$,"requestId",$$folio$$,folio,$$version$$,version,$$key$$,key) FROM decision' >evidence/decisions.ndjson
