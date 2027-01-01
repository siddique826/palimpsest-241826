#!/usr/bin/env bash
set -euo pipefail
: "${IMAGE:?use a digest}"
: "${RELEASE_DIR:?private deployment directory}"
: "${REVISION:?approved sha}"
[[ "$IMAGE" == *@sha256:* ]]
test -f "$RELEASE_DIR/.env"
previous=$(cat "$RELEASE_DIR/active" 2>/dev/null || true)
export COMPOSE_PROJECT_NAME="palimpsest-${STAGE:-stage}"
dc(){ docker compose --env-file "$RELEASE_DIR/.env" "$@"; }
launch(){
 export IMAGE="$1"
 dc up --no-build -d --wait --wait-timeout 150 || return 1
 dc exec -T edge nginx -s reload || return 1
 local result
 result=$(curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8080/health) || return 1
 echo "$result"
 [[ "$result" == *"\"release\":\"$2\""* ]] || return 1
 BASE_URL=http://127.0.0.1:8080 node --env-file="$RELEASE_DIR/.env" scripts/rehearsal.cjs || return 1
}
docker pull "$IMAGE"
dc up -d --wait db
dc exec -T db psql -v ON_ERROR_STOP=1 -U evidence -d evidence <ops/002_history.sql
if launch "$IMAGE" "$REVISION"; then
 printf '%s %s\n' "$IMAGE" "$REVISION" > "$RELEASE_DIR/active"
else
 if [[ -n "$previous" ]]; then read -r old sha <<<"$previous"; launch "$old" "$sha"; fi
 exit 1
fi
