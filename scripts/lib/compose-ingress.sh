# shellcheck shell=bash
# Source from the project root. All Compose operations use the exact files checked here.
unset DOMAIN APP_ORIGIN CADDY_EMAIL DATA_DIR BACKUP_DIR CADDY_CONFIG_DIR CADDY_DATA_DIR IMAGE_TAG COMPOSE_PROJECT_NAME
compose_env=.env

compose_model() {
  docker compose --env-file "$compose_env" -f compose.yml -f compose.override.yml "$@"
}

compose_preflight() {
  local file
  if [[ -n ${COMPOSE_FILE:-} || -n ${COMPOSE_PROFILES:-} || -n ${COMPOSE_ENV_FILES:-} ]]; then
    echo "入口检查失败：请清除 Compose 文件或 profile 覆盖变量。" >&2
    return 1
  fi
  for file in "$compose_env" compose.yml compose.override.yml Caddyfile.traefik; do
    if [[ ! -f $file || ! -s $file || -L $file ]]; then
      echo "入口检查失败：缺少常规非空文件 $file，参见 docs/compose.md。" >&2
      return 1
    fi
  done
  if grep -Eq '^[[:space:]]*(export[[:space:]]+)?COMPOSE_(FILE|PROFILES|ENV_FILES)[[:space:]]*=' "$compose_env"; then
    echo "入口检查失败：环境文件不允许指定其他 Compose 文件或 profile。" >&2
    return 1
  fi
  for file in compose.override.yml Caddyfile.traefik; do
    if ! cmp -s "deploy/traefik/$file" "$file"; then
      echo "入口检查失败：$file 与版本库模板不同，请先备份并人工核对，禁止自动覆盖。" >&2
      return 1
    fi
  done
  if ! ip -4 -o addr show dev cni0 | grep -Eq '[[:space:]]inet[[:space:]]+10\.42\.1\.1/'; then
    echo "入口检查失败：cni0 上没有 10.42.1.1，请核对节点与 EndpointSlice。" >&2
    return 1
  fi
  # Never print the rendered model, even when interpolation fails. Include inactive profiles.
  if ! compose_model --profile '*' config --format json 2>/dev/null |
      python3 scripts/lib/check-compose-ingress.py; then
    echo "入口检查失败，停止操作。请检查 Compose 版本、合并配置与运行环境。" >&2
    return 1
  fi
}

compose() {
  # Pull/build/backup may take minutes. Recheck before stopping or starting services,
  # including recovery paths invoked from EXIT traps where errexit cannot be relied on.
  case "$1" in
    up|start|run) compose_preflight || return 1 ;;
  esac
  compose_model "$@"
}
