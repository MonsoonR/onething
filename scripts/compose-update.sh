#!/usr/bin/env bash
# 更新由 compose-install.sh 安装的单机实例。先用 git pull 取得新代码，再执行本脚本。
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/lib/compose-images.sh
source scripts/lib/compose-images.sh
fail() { printf '%s\n' "$*" >&2; exit 1; }
usage="用法：sudo bash scripts/compose-update.sh [--registry 镜像站 | --build]"
registry=ghcr.io
build=0
while (( $# )); do
  case $1 in
    --registry) [[ ${2:-} =~ ^[a-z0-9.-]+(:[0-9]+)?$ ]] || fail "$usage"; registry=$2; shift 2 ;;
    --build) build=1; shift ;;
    *) fail "$usage" ;;
  esac
done
[[ $EUID == 0 ]] || fail "请在 Linux 服务器上用 sudo 执行。"
umask 077
exec 9>.maintenance.lock
flock -n 9 || fail "已有安装、更新或恢复操作正在执行。"
[[ -e .compose-installed ]] || fail "尚未完成安装，请先运行 scripts/compose-install.sh。"
unset DOMAIN APP_ORIGIN CADDY_EMAIL DATA_DIR BACKUP_DIR CADDY_CONFIG_DIR CADDY_DATA_DIR IMAGE_TAG COMPOSE_PROJECT_NAME COMPOSE_FILE
docker compose config --quiet

old_images=()
for component in "${ONETHING_COMPONENTS[@]}"; do
  old_images+=("$(docker image inspect --format '{{.Id}}' "kaoyan-pomodoro-$component:onething")")
done

backup=
stage=before-stop
on_exit() {
  local status=$?
  (( status == 0 )) && return
  case $stage in
    before-stop) echo "更新没有开始，原版本仍在运行。" >&2 ;;
    stopped)
      docker compose start api backup || true
      echo "更新前的备份失败，已重新启动原版本。" >&2 ;;
    switched)
      echo "新版本没有正常启动。查看原因：sudo docker compose logs --tail=80 api web" >&2
      echo "更新前的备份：$backup" >&2 ;;
  esac
}
trap on_exit EXIT

# 下载或构建全部完成后才停服务，失败时不影响正在运行的版本。
revision=
if (( build )); then
  for service in "${ONETHING_COMPONENTS[@]}"; do docker compose build "$service"; done
else
  revision=$(git rev-parse HEAD) || fail "这里不是 git 仓库，请加 --build。"
  pull_release "$registry" "$revision" || { pull_help "$revision"; exit 1; }
fi

# 停止写入后再备份，保证备份包含更新前的全部数据。
stage=stopped
docker compose stop api backup
backup=$(docker compose run --rm --no-deps -T backup /app/scripts/backup.sh pre-update | tail -n 1)
backup=$(basename "$backup")
[[ $backup == kaoyan-*-pre-update.sqlite.gz ]] || fail "备份没有生成。"

stage=switched
(( build )) || use_release "$registry" "$revision"
docker compose up -d --no-build --wait --wait-timeout 150 api web backup
# Caddyfile 以单文件挂载，git 更新后要重建容器才能读到新内容。
docker compose up -d --no-build --force-recreate --wait --wait-timeout 150 caddy
stage=done
for image in "${old_images[@]}"; do docker image rm "$image" >/dev/null 2>&1 || true; done
docker compose ps
echo "更新完成。更新前的备份：backups/$backup"
