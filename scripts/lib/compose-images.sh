# shellcheck shell=bash
# 供 compose-install.sh 和 compose-update.sh 使用：下载 main 对应的正式镜像，改成 compose.yml 使用的本地名称。
ONETHING_COMPONENTS=(web api backup)

release_image() { printf '%s/monsoonr/kaoyan-pomodoro-%s:sha-%s' "$1" "$2" "$3"; }

pull_release() {
  local registry=$1 revision=$2 component
  for component in "${ONETHING_COMPONENTS[@]}"; do
    docker pull "$(release_image "$registry" "$component" "$revision")" || return 1
  done
}

use_release() {
  local registry=$1 revision=$2 component image
  for component in "${ONETHING_COMPONENTS[@]}"; do
    image=$(release_image "$registry" "$component" "$revision")
    docker tag "$image" "kaoyan-pomodoro-$component:onething" || return 1
    docker image rm "$image" >/dev/null || true
  done
}

pull_help() {
  cat >&2 <<EOT
镜像下载失败（版本 $1）。常见原因：
  1. 服务器连 GitHub 镜像仓库太慢或不通：在命令末尾加 --registry ghcr.nju.edu.cn 改走南京大学镜像站。
  2. 这个版本刚合并，镜像还没发布：到 https://github.com/MonsoonR/onething/actions 看是否已完成，等几分钟再试。
  3. 当前代码不是 main 分支上的版本，或服务器不是 x86_64：在命令末尾加 --build 改为在本机构建。
EOT
}
