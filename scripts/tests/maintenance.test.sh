#!/usr/bin/env bash
# shellcheck disable=SC2016,SC2251 # Fake scripts delay expansion and use negative assertions.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
scratch="$(mktemp -d)"
cleanup() {
  status=$?
  rm -rf -- "$scratch"
  exit "$status"
}
trap cleanup EXIT HUP INT TERM

fake_bin="$scratch/bin"
mkdir -p "$fake_bin"
unset COMPOSE_FILE COMPOSE_PROFILES COMPOSE_ENV_FILES
# Use only a temporary fixture, never the operator's .env, overlay or maintenance lock.
mkdir -p "$scratch/project/docker"
cp -R "$ROOT/scripts" "$ROOT/deploy" "$ROOT/compose.yml" "$scratch/project/"
cp -R "$ROOT/docker/backup" "$scratch/project/docker/"
ROOT="$scratch/project"
cp "$ROOT"/deploy/traefik/* "$ROOT/"
printf 'COMPOSE_PROJECT_NAME=onething\n' >"$ROOT/.env"
touch "$ROOT/.compose-installed"
cat >"$fake_bin/ip" <<'FAKE_IP'
#!/usr/bin/env bash
[[ $* == '-4 -o addr show dev cni0' ]] || exit 1
echo "1: cni0 inet ${FAKE_CNI:-10.42.1.1}/24 scope global cni0"
FAKE_IP
chmod +x "$fake_bin/ip"
cat >"$fake_bin/docker" <<'FAKE_DOCKER'
#!/usr/bin/env bash
set -u
case "$*" in
  'compose version'|info|'ps -aq --filter label=com.docker.compose.project=onething') exit 0 ;;
  'image inspect '*) echo "image-before"; exit 0 ;;
  'pull '*|'tag '*|'image rm '*)
    printf '%s\n' "$*" >>"$FAKE_DOCKER_LOG"
    if [[ $1 == pull && ${FAKE_DRIFT:-} == pull ]]; then touch .drift; fi
    exit 0 ;;
esac
[[ $1 == compose && $2 == --env-file && $3 == .env* && "$4 $5 $6 $7" == '-f compose.yml -f compose.override.yml' ]] || exit 64
shift 7
if [[ "$*" == '--profile * config --format json' ]]; then
  if [[ -f .drift || ${FAKE_INVALID:-} == 1 ]]; then
    echo '{"services":{},"private":"hidden-config-value"}'
    exit 0
  fi
  cat <<JSON
{"name":"onething","services":{"web":{},"backup":{},"api":{"environment":{"APP_ORIGIN":"https://focus.example.com"}},"caddy":{
"environment":{"DOMAIN":"focus.example.com"},"ports":[{"host_ip":"10.42.1.1","published":"18080","target":80,"protocol":"tcp"}],
"volumes":[{"type":"bind","source":"$PWD/Caddyfile.traefik","target":"/etc/caddy/Caddyfile","read_only":true}]}}}
JSON
  exit 0
fi
printf '%s\n' "$*" >>"$FAKE_DOCKER_LOG"
case "$*" in
  'exec -T api node dist/cli/account.js status') echo initialized ;;
  'up -d --no-build --wait --wait-timeout 150 api web backup')
    if [[ ${FAKE_DRIFT:-} == up ]]; then touch .drift; fi ;;
  'ps --status running --services backup')
    state="${FAKE_BACKUP_RUNNING:-1}"
    [[ -f "${FAKE_BACKUP_STATE:-}" ]] && read -r state <"$FAKE_BACKUP_STATE"
    [[ "$state" == 1 ]] && printf 'backup\n'
    ;;
  'stop backup'|'stop api backup')
    [[ -n "${FAKE_BACKUP_STATE:-}" ]] && printf '0\n' >"$FAKE_BACKUP_STATE"
    ;;
  'up -d backup')
    [[ -n "${FAKE_BACKUP_STATE:-}" ]] && printf '1\n' >"$FAKE_BACKUP_STATE"
    ;;
  'run --rm --no-deps backup /app/scripts/backup.sh pre-update'|'run --rm --no-deps -T backup /app/scripts/backup.sh pre-update')
    printf '/backups/kaoyan-20260713T120000000000000Z-pre-update.sqlite.gz\n'
    ;;
  'run --rm --no-deps backup /app/scripts/backup.sh pre-restore')
    [[ "${FAKE_PRE_RESTORE_FAIL:-0}" == 0 ]] || exit 41
    printf '/backups/kaoyan-20260713T120100000000000Z-pre-restore.sqlite.gz\n'
    ;;
  'run --rm --no-deps api node dist/db/migrate.js')
    exit "${FAKE_MIGRATION_STATUS:-0}"
    ;;
  'exec -T api node -e '*)
    count=0
    [[ -f "$FAKE_READY_COUNT" ]] && read -r count <"$FAKE_READY_COUNT"
    count=$((count + 1))
    printf '%s\n' "$count" >"$FAKE_READY_COUNT"
    ready_after="${FAKE_READY_AFTER:-1}"
    (( ready_after > 0 && count >= ready_after ))
    ;;
  'run --rm --no-deps backup /app/scripts/restore-db.sh '*)
    count=0
    [[ -f "${FAKE_RESTORE_COUNT:-}" ]] && read -r count <"$FAKE_RESTORE_COUNT"
    count=$((count + 1))
    printf '%s\n' "$count" >"$FAKE_RESTORE_COUNT"
    [[ "${FAKE_ROLLBACK_FAIL:-0}" == 0 || "$count" -lt 2 ]]
    ;;
  *'SELECT count(*) FROM users WHERE role = char(97,100,109,105,110)'*)
    [[ "${FAKE_POSTCHECK_FAIL:-0}" == 0 ]]
    ;;
esac
FAKE_DOCKER
chmod +x "$fake_bin/docker"
cat >"$fake_bin/git" <<'FAKE_GIT'
#!/bin/sh
test "${1:-}" = rev-parse && printf '2727d1547b04617b1b9695291d08c9e5a31d5ffe\n'
FAKE_GIT
chmod +x "$fake_bin/git"

# Exercise production entrypoints as an ordinary CI user. Only the copied scripts
# omit the Linux root check. All Docker, Git and network-interface calls are fake.
(
  cd "$ROOT"
  export PATH="$fake_bin:$PATH" FAKE_DOCKER_LOG="$scratch/docker.log" FAKE_BACKUP_STATE="$scratch/backup.state"
  sed -i '/^\[\[ \$EUID == 0 \]\]/d' scripts/compose-{install,update}.sh
  denied() {
    local output
    : >"$FAKE_DOCKER_LOG"
    if output=$(bash "$@" 2>&1); then echo "Unexpected success: $1" >&2; exit 1; fi
    [[ $output == *入口检查失败* && $output != *hidden-config-value* ]]
    test ! -s "$FAKE_DOCKER_LOG"
  }
  bash scripts/compose-check.sh | grep -q '入口配置检查通过'
  sha=1111111111111111111111111111111111111111
  FAKE_CNI=10.42.2.1 denied scripts/compose-update.sh
  COMPOSE_FILE=compose.yml denied scripts/compose-update.sh
  FAKE_INVALID=1 denied scripts/compose-update.sh --rollback "$sha"
  FAKE_INVALID=1 denied scripts/legacy-compose-update.sh --execute-legacy-compose
  FAKE_INVALID=1 denied scripts/restore.sh --legacy-compose kaoyan-20260713T120000000000000Z-manual.sqlite.gz
  mv compose.override.yml saved-overlay
  denied scripts/compose-update.sh
  mv saved-overlay compose.override.yml
  echo '# drift' >> Caddyfile.traefik
  denied scripts/compose-update.sh
  cp deploy/traefik/Caddyfile.traefik .
  for phase in pull up; do
    : >"$FAKE_DOCKER_LOG"
    if FAKE_DRIFT=$phase bash scripts/compose-update.sh --rollback "$sha" >"$scratch/result" 2>&1; then exit 1; fi
    grep -q '入口检查失败' "$scratch/result" || { cat "$scratch/result" "$FAKE_DOCKER_LOG" >&2; exit 1; }
    if grep -q 'force-recreate' "$FAKE_DOCKER_LOG"; then exit 1; fi
    if [[ $phase == pull ]] && grep -q '^stop ' "$FAKE_DOCKER_LOG"; then exit 1; fi
    rm .drift
  done
  : >"$FAKE_DOCKER_LOG"
  bash scripts/compose-update.sh --rollback "$sha" >"$scratch/result"
  test "$(grep -c "^pull .*:sha-$sha$" "$FAKE_DOCKER_LOG")" = 3
  grep -q 'force-recreate .* caddy$' "$FAKE_DOCKER_LOG"
  rm .env .compose-installed
  FAKE_INVALID=1 denied scripts/compose-install.sh focus.example.com admin@example.com
  test ! -e .env
  test ! -e data
  # Simulate ownership only in this subshell. Never chown a developer's files.
  install() { mkdir -p -- "${!#}"; }
  stat() {
    case "${!#}" in
      data|backups) echo '10001:10001:750' ;;
      caddy-data|caddy-config) echo '1000:1000:750' ;;
      *) command stat "$@" ;;
    esac
  }
  export -f install stat
  bash scripts/compose-install.sh focus.example.com admin@example.com --build >"$scratch/result"
  test -f .compose-installed
  grep -q '^APP_ORIGIN=https://focus.example.com$' .env
  test "$(command stat -c %a .env)" = 600
  grep -q '^up .*backup caddy$' "$FAKE_DOCKER_LOG"
  : >"$FAKE_DOCKER_LOG"
  bash scripts/compose-update.sh >"$scratch/result"
  test "$(grep -c '^pull .*:sha-2727d1547b04617b1b9695291d08c9e5a31d5ffe$' "$FAKE_DOCKER_LOG")" = 3
  grep -q '^up .*force-recreate .* caddy$' "$FAKE_DOCKER_LOG"
  echo 'Compose ingress guard tests passed'
)

run_update() {
  printf '1\n' >"$scratch/backup.state"
  env PATH="$fake_bin:$PATH" \
    FAKE_DOCKER_LOG="$scratch/docker.log" \
    FAKE_READY_COUNT="$scratch/ready.count" \
    FAKE_BACKUP_STATE="$scratch/backup.state" \
    READINESS_ATTEMPTS="${READINESS_ATTEMPTS:-3}" \
    READINESS_DELAY_SECONDS=0 \
    FAKE_READY_AFTER="${FAKE_READY_AFTER:-1}" \
    FAKE_MIGRATION_STATUS="${FAKE_MIGRATION_STATUS:-0}" \
    bash "$ROOT/scripts/legacy-compose-update.sh" --execute-legacy-compose
}

run_restore() {
  printf '1\n' >"$scratch/backup.state"
  : >"$scratch/restore.count"
  env PATH="$fake_bin:$PATH" \
    FAKE_DOCKER_LOG="$scratch/docker.log" \
    FAKE_READY_COUNT="$scratch/ready.count" \
    FAKE_RESTORE_COUNT="$scratch/restore.count" \
    FAKE_BACKUP_STATE="$scratch/backup.state" \
    READINESS_ATTEMPTS=3 READINESS_DELAY_SECONDS=0 \
    FAKE_READY_AFTER=1 \
    FAKE_PRE_RESTORE_FAIL="${FAKE_PRE_RESTORE_FAIL:-0}" \
    FAKE_POSTCHECK_FAIL="${FAKE_POSTCHECK_FAIL:-0}" \
    FAKE_ROLLBACK_FAIL="${FAKE_ROLLBACK_FAIL:-0}" \
    bash "$ROOT/scripts/restore.sh" --legacy-compose kaoyan-20260713T120000000000000Z-manual.sqlite.gz
}

: >"$scratch/docker.log"
FAKE_READY_AFTER=3 output="$(run_update 2>&1)"
grep -q '^Legacy Compose deployment completed ' <<<"$output"
test "$(cat "$scratch/ready.count")" = 3
caddy_line="$(grep -n '^up -d caddy$' "$scratch/docker.log" | cut -d: -f1)"
backup_line="$(grep -n '^up -d backup$' "$scratch/docker.log" | tail -n 1 | cut -d: -f1)"
test "$caddy_line" -gt "$backup_line"

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
set +e
FAKE_READY_AFTER=0 READINESS_ATTEMPTS=3 output="$(run_update 2>&1)"
status=$?
set -e
test "$status" -ne 0
test "$(cat "$scratch/ready.count")" = 3
! grep -q '^Legacy Compose deployment completed ' <<<"$output"
! grep -q '^up -d caddy$' "$scratch/docker.log"
grep -q 'Verified pre-update backup: /backups/kaoyan-' <<<"$output"
grep -q 'legacy Compose API and scheduled backup remain stopped' <<<"$output"

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
output="$(run_restore 2>&1)"
grep -q '^Restore completed ' <<<"$output"
test "$(cat "$scratch/backup.state")" = 1
test "$(cat "$scratch/restore.count")" = 1

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
set +e
FAKE_PRE_RESTORE_FAIL=1 output="$(run_restore 2>&1)"
status=$?
set -e
test "$status" -ne 0
test "$(cat "$scratch/backup.state")" = 1
grep -q '^up -d backup$' "$scratch/docker.log"

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
set +e
FAKE_PRE_RESTORE_FAIL=0 FAKE_POSTCHECK_FAIL=1 FAKE_ROLLBACK_FAIL=0 output="$(run_restore 2>&1)"
status=$?
set -e
test "$status" -ne 0
test "$(cat "$scratch/backup.state")" = 1
test "$(cat "$scratch/restore.count")" = 2
grep -q 'original database was rolled back and API is ready' <<<"$output"

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
set +e
FAKE_PRE_RESTORE_FAIL=0 FAKE_POSTCHECK_FAIL=1 FAKE_ROLLBACK_FAIL=1 output="$(run_restore 2>&1)"
status=$?
set -e
test "$status" -ne 0
test "$(cat "$scratch/backup.state")" = 0
test "$(cat "$scratch/restore.count")" = 2
grep -q 'ROLLBACK FAILED. API and backup remain stopped' <<<"$output"

: >"$scratch/docker.log"
rm -f "$scratch/ready.count"
set +e
FAKE_MIGRATION_STATUS=42 output="$(run_update 2>&1)"
status=$?
set -e
test "$status" -ne 0
! grep -q '^up -d api web$' "$scratch/docker.log"
! grep -q '^Legacy Compose deployment completed ' <<<"$output"
grep -q 'Verified pre-update backup: /backups/kaoyan-' <<<"$output"

hold_release="$scratch/release-maintenance"
hold_ready="$scratch/maintenance-held"
flock "$ROOT/.maintenance.lock" bash -c 'touch "$1"; while [[ ! -e "$2" ]]; do sleep 0.05; done' _ "$hold_ready" "$hold_release" &
holder=$!
while [[ ! -e "$hold_ready" ]]; do sleep 0.05; done
: >"$scratch/docker.log"
set +e
lock_output="$(env PATH="$fake_bin:$PATH" FAKE_DOCKER_LOG="$scratch/docker.log" bash "$ROOT/scripts/restore.sh" --legacy-compose kaoyan-20260713T120000000000000Z-manual.sqlite.gz 2>&1)"
restore_status=$?
update_output="$(env PATH="$fake_bin:$PATH" FAKE_DOCKER_LOG="$scratch/docker.log" bash "$ROOT/scripts/legacy-compose-update.sh" --execute-legacy-compose 2>&1)"
update_status=$?
set -e
test "$restore_status" = 75
test "$update_status" = 75
grep -q 'Another restore or update is already running' <<<"$lock_output"
grep -q 'Another restore or update is already running' <<<"$update_output"
test ! -s "$scratch/docker.log"
touch "$hold_release"
wait "$holder"

cat >"$fake_bin/sqlite3" <<'FAKE_SQLITE'
#!/usr/bin/env bash
set -eu
if [[ "${3:-}" == .backup\ \'* ]]; then
  target="${3#.backup \'}"
  target="${target%\'}"
  if [[ -n "${FAKE_BACKUP_SIGNAL:-}" ]]; then
    touch "$FAKE_BACKUP_SIGNAL"
    while [[ ! -e "$FAKE_RELEASE" ]]; do sleep 0.05; done
  fi
  cp -- "$1" "$target"
  exit 0
fi
if [[ "$1" == */.restore-*.sqlite && -n "${FAKE_RESTORE_SIGNAL:-}" ]]; then
  touch "$FAKE_RESTORE_SIGNAL"
  while [[ ! -e "$FAKE_RELEASE" ]]; do sleep 0.05; done
fi
printf 'ok\n'
FAKE_SQLITE
chmod +x "$fake_bin/sqlite3"

backup_root="$scratch/backups"
data_root="$scratch/data"
mkdir -p "$backup_root" "$data_root"
database="$data_root/kaoyan.sqlite"
archive="$backup_root/kaoyan-20260713T120000000000000Z-manual.sqlite.gz"
printf 'original-database\n' >"$database"
printf 'restored-database\n' | gzip -c >"$archive"

backup_signal="$scratch/backup-held"
backup_release="$scratch/release-backup"
env PATH="$fake_bin:$PATH" BACKUP_DIR="$backup_root" DATABASE_PATH="$database" \
  FAKE_BACKUP_SIGNAL="$backup_signal" FAKE_RELEASE="$backup_release" \
  RETENTION_DAYS=30 sh "$ROOT/docker/backup/scripts/backup.sh" manual >/dev/null &
backup_pid=$!
while [[ ! -e "$backup_signal" ]]; do sleep 0.05; done
env PATH="$fake_bin:$PATH" BACKUP_DIR="$backup_root" DATABASE_PATH="$database" \
  sh "$ROOT/docker/backup/scripts/restore-db.sh" "$archive" &
restore_pid=$!
sleep 0.2
kill -0 "$restore_pid"
grep -q '^original-database$' "$database"
touch "$backup_release"
wait "$backup_pid"
wait "$restore_pid"
grep -q '^restored-database$' "$database"

printf 'original-again\n' >"$database"
restore_signal="$scratch/restore-held"
restore_release="$scratch/release-restore"
env PATH="$fake_bin:$PATH" BACKUP_DIR="$backup_root" DATABASE_PATH="$database" \
  FAKE_RESTORE_SIGNAL="$restore_signal" FAKE_RELEASE="$restore_release" \
  sh "$ROOT/docker/backup/scripts/restore-db.sh" "$archive" &
restore_pid=$!
while [[ ! -e "$restore_signal" ]]; do sleep 0.05; done
set +e
env PATH="$fake_bin:$PATH" BACKUP_DIR="$backup_root" DATABASE_PATH="$database" \
  RETENTION_DAYS=30 sh "$ROOT/docker/backup/scripts/backup.sh" manual >/dev/null 2>&1
backup_status=$?
set -e
test "$backup_status" = 75
touch "$restore_release"
wait "$restore_pid"

echo 'Deployment maintenance script tests passed'
