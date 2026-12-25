#!/usr/bin/env bash
# Fresh Linux host. An interrupted installation can resume with the same arguments.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
fail() { printf '%s\n' "$*" >&2; exit 1; }
# shellcheck source=scripts/lib/compose-images.sh
source scripts/lib/compose-images.sh
usage="用法：sudo bash scripts/compose-install.sh 域名 邮箱 [--registry 镜像站 | --build]"
[[ $# -ge 2 ]] || fail "$usage"
domain=$1
email=$2
shift 2
registry=ghcr.io
# 解压的源码包没有 git 版本信息，只能在本机构建。
build=0
[[ -e .git ]] || build=1
while (( $# )); do
  case $1 in
    --registry) [[ ${2:-} =~ ^[a-z0-9.-]+(:[0-9]+)?$ ]] || fail "$usage"; registry=$2; shift 2 ;;
    --build) build=1; shift ;;
    *) fail "$usage" ;;
  esac
done
host_re='^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$'
[[ $domain =~ $host_re && ${#domain} -le 253 ]] || fail "请填写小写域名，省略 https://、端口和路径。"
[[ $email =~ ^[A-Za-z0-9._%+-]+@[^@]+$ && ${email#*@} =~ $host_re ]] || fail "请填写证书联系邮箱。"
[[ $EUID == 0 ]] || fail "请在 Linux 服务器上用 sudo 执行。"
umask 077
exec 9>.maintenance.lock
flock -n 9 || fail "已有安装或恢复操作正在执行。"
[[ ! -e .compose-installed ]] || fail "已完成安装。日常启动请用 docker compose up -d。"
docker compose version >/dev/null
docker info >/dev/null
unset DOMAIN APP_ORIGIN CADDY_EMAIL DATA_DIR BACKUP_DIR CADDY_CONFIG_DIR CADDY_DATA_DIR IMAGE_TAG COMPOSE_PROJECT_NAME COMPOSE_FILE
settings() {
  printf '%s\n' "COMPOSE_PROJECT_NAME=onething" "DOMAIN=$domain" "APP_ORIGIN=https://$domain" \
    "CADDY_EMAIL=$email" "TZ=Asia/Shanghai" "BACKUP_HOUR=3" "RETENTION_DAYS=30" "IMAGE_TAG=onething"
}
if [[ -e .env || -L .env ]]; then
  [[ -f .env && ! -L .env ]] && settings | cmp -s - .env || fail "已有不同的 .env，未覆盖。请使用独立的空目录。"
else
  [[ ! -e data && ! -e backups && ! -e caddy-data && ! -e caddy-config ]] || fail "已存在数据目录，停止首次安装。"
  [[ -z $(docker ps -aq --filter label=com.docker.compose.project=onething) ]] || fail "本机已有同名 Compose 项目，请检查原安装目录。"
  settings > .env
fi
docker compose config --quiet
prepare_dir() {
  local dir=$1 uid=$2
  if [[ ! -e $dir && ! -L $dir ]]; then
    install -d -m 0750 -o "$uid" -g "$uid" "$dir"
  fi
  [[ -d $dir && ! -L $dir && $(stat -c '%u:%g:%a' "$dir") == "$uid:$uid:750" ]] || fail "$dir 目录权限不符，未修改原数据。"
}
prepare_dir data 10001
prepare_dir backups 10001
prepare_dir caddy-data 1000
prepare_dir caddy-config 1000

docker compose pull caddy
if (( build )); then
  # Build sequentially to limit peak memory on a small host.
  for service in "${ONETHING_COMPONENTS[@]}"; do docker compose build "$service"; done
else
  revision=$(git rev-parse HEAD)
  pull_release "$registry" "$revision" || { pull_help "$revision"; exit 1; }
  use_release "$registry" "$revision"
fi
docker compose up -d --no-build --wait --wait-timeout 150 api web
account_status() { docker compose exec -T api node dist/cli/account.js status; }
case "$(account_status)" in
  not-initialized) docker compose exec api node dist/cli/account.js init ;;
  initialized) echo "已有管理员，跳过初始化。" ;;
  *) fail "无法确认管理员状态，未启动公网入口。" ;;
esac
[[ $(account_status) == initialized ]] || fail "管理员尚未创建。"
docker compose up -d --no-build --wait --wait-timeout 150 backup caddy
docker compose ps
touch .compose-installed
echo "本机服务已就绪。请等待 HTTPS 证书签发，访问 https://$domain/api/health/ready 检查外网连通性。"
