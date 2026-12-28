# 一事 · Docker Compose 接入 Traefik

这份手册适用于共享 K3s 节点。Traefik 独占公网 HTTP/HTTPS，负责跳转和 TLS。应用仍由 Docker Compose 运行。**已有站点走“现有站点接入或更新”，无需重新安装。**

> 公网 → Traefik → Service / EndpointSlice → `10.42.1.1:18080` → 内部 Caddy 的 80/tcp → API 或 Web。

所有服务合计只能有上面这一条宿主机映射。不能给 Docker 发布公网 80、443、UDP 443 或通配地址。仅用 `ss`、`docker ps` 或番茄钟首页无法证明其他业务正常。K3s 的流量可能由 NAT 规则转发。

## 先确认环境

- 使用已经配置好的 Debian x86_64 节点、Docker Engine、支持 `!override` 的 Compose 2.24.4 或更高版本、Python 3、Bash、git、flock、iproute2、GNU coreutils 和 curl。沿用本机 Docker，不重启 Docker 或主机，不修改 DNS、全局防火墙、iptables 或集群。
- 由运维确认该节点的 `cni0` 有 `10.42.1.1`，Traefik 的 Pod 网段为 `10.42.0.0/16`，现有路由、证书、低优先级 HTTP 跳转和 EndpointSlice 仍有效。其他节点和网段需另行评审，不能改绑公网绕过检查。
- 仅使用已审查、已合并且带本手册和入口检查的版本。核对 GitHub Actions 的 **Build container images** 来自 `push/main`，目标完整 SHA 与成功构建一致。记录 web、api、backup 三个 `ghcr.io/monsoonr/kaoyan-pomodoro-<组件>:sha-<完整SHA>` 及各自摘要。不要用浮动标签。
- 下文示例中的域名、邮箱和节点地址须替换为实际值。只在已授权的维护窗口执行变更。需要输入密码时由本人操作，不输出完整环境、Compose JSON 或凭据。

## 现有站点接入或更新

1. 进入 `/opt/onething`，核对已安装标记、工作树、当前提交、四个容器、实际端口和下文的两个业务域名。发现异常先停在这里。记录实际镜像 ID 和对应发布 SHA，回滚后它们可能与 Git HEAD 不同。

```bash
cd /opt/onething
sudo test -f .compose-installed
sudo git status --short --branch
sudo git rev-parse HEAD
sudo docker compose ps
sudo docker port onething-caddy-1
```

2. **拉取代码前**，把现场文件备份到仓库外。复制失败或文件缺失时停止。保留 `.env`、`.compose-installed`、`data/`、`backups/` 和 Caddy 数据目录。不要清理工作树、重新克隆、重写环境或复制运行中的 SQLite 主文件。

```bash
sudo bash -eu -o pipefail <<'BACKUP'
cd /opt/onething
umask 077
dest=$(mktemp -d /opt/onething-ingress.XXXXXXXX)
for f in compose.override.yml Caddyfile.traefik; do
  test -f "$f" && test -s "$f" && test ! -L "$f" || exit 1
  cp -p -- "$f" "$dest/$f"
  cmp -- "$f" "$dest/$f"
done
printf '入口配置备份目录 %s\n' "$dest"
BACKUP
```

3. 确认目标已包含保护脚本，核对差异后只快进到批准的修订。将参数换为已核实的完整 SHA。若远端 main 已变化、存在未审查的改动或不能快进，停止。此阶段不启动容器。

```bash
sudo bash -eu -o pipefail -s -- '替换为40位目标SHA' <<'UPDATE'
cd /opt/onething
[[ $1 =~ ^[0-9a-f]{40}$ ]] || exit 1
git fetch --no-tags origin main
[[ $(git rev-parse FETCH_HEAD) == "$1" ]] || exit 1
git cat-file -e "$1:scripts/compose-check.sh"
git cat-file -e "$1:deploy/traefik/compose.override.yml"
git cat-file -e "$1:deploy/traefik/Caddyfile.traefik"
git diff HEAD "$1" -- compose.yml Caddyfile deploy/traefik scripts
UPDATE
```

人工审查通过后，使用同一个 SHA 执行 `sudo git merge --ff-only 目标完整SHA`，再用 `sudo git rev-parse HEAD` 确认结果与目标完全相同。

4. 根目录的 `compose.override.yml` 和 `Caddyfile.traefik` 是运行副本，Git 跟踪的原件在 [deploy/traefik](../deploy/traefik/)。这样首次升级不会覆盖同名现场文件。两份副本须与本次发布模板逐字节一致。先核对差异，包括安全头、缓存、`/api`、`/api/*`、可信代理、客户端地址和外部 HTTPS。**出现差异即暂停，不能直接覆盖。** 经人工审核并批准后，只同步核准的文件，随后重新检查。新文件首次加载靠更新脚本重建 Caddy。

```bash
sudo diff -u compose.override.yml deploy/traefik/compose.override.yml
sudo diff -u Caddyfile.traefik deploy/traefik/Caddyfile.traefik
sudo bash scripts/compose-check.sh
```

5. 仅当返回码是 0 且看到“入口配置检查通过”时继续。

```bash
sudo bash scripts/compose-update.sh
```

脚本会取得维护锁，检查所有服务、网络、唯一端口、挂载和 HTTPS 来源。下载后、停写前再次检查，先备份再切换镜像，最后只强制重建 Caddy。预检失败时不切换。若中途失败，先查实际容器状态，不能假设原版本仍在线。成功后按下节验收。

## 每次变更前后都要验收

节点上检查四个服务均为 `healthy`，仅 Caddy 有一条主机端口。镜像声明的裸端口不等于发布端口。

```bash
cd /opt/onething
sudo docker compose ps
sudo docker port onething-caddy-1
```

从能直连节点的运维机执行。前两项固定到同一节点，保留域名、SNI 和证书校验，禁用环境代理以防误测其他节点。后两项按正常公网解析检查。同节点的另一项业务为 Kite。

```bash
set -o pipefail
node_ip=192.0.2.10
app=focus.example.com
kite=deploy.example.com
curl --noproxy '*' -fsS --max-time 20 --resolve "$kite:443:$node_ip" "https://$kite/" | grep -Fo '<title>Kite</title>'
curl --noproxy '*' -fsS --max-time 20 -w '\nHTTP %{http_code}\n' --resolve "$app:443:$node_ip" "https://$app/api/health/ready"
curl -sSI --max-time 20 "http://$app/" | grep -Ei '^(HTTP/|Location:)'
curl -fsS --max-time 20 -D - -o /dev/null "https://$app/" | grep -Ei '^(HTTP/|Via:)'
```

通过条件为 Kite 标题匹配，番茄钟 ready 返回 HTTP 200 和 `{"status":"ok"}`，HTTP 首页返回 308 跳转到同域 HTTPS，HTTPS 首页返回 200 并保留 Caddy 的 Via。检查响应头时不要保存 Cookie。任一失败都不能宣布成功。首次接入时若模板有差异，停止自动化，在比对备份与模板后由运维单独处理。Kite 异常时优先核对入口，番茄钟单独 502/504 时核对 Caddy、cni0、EndpointSlice，不要重启集群。

## 首次安装（仅限全新目录）

确认已有 Traefik 路由和证书安排，无同名项目、历史数据或现有安装目录。使用已核验的 main 版本，核实实际 HEAD 后再执行下一组命令。命令失败即停止。

```bash
sudo git clone --depth 1 --branch main https://github.com/MonsoonR/onething.git /opt/onething
cd /opt/onething
sudo git rev-parse HEAD
```

仅在两个运行文件都不存在时复制模板。安装脚本会用临时环境预检，只有通过后才写入新环境和创建数据目录。

```bash
sudo bash -eu <<'SETUP'
cd /opt/onething
for f in compose.override.yml Caddyfile.traefik; do
  [[ ! -e $f && ! -L $f ]] || exit 1
done
for f in compose.override.yml Caddyfile.traefik; do
  install -m 0644 "deploy/traefik/$f" "$f"
done
SETUP
sudo bash scripts/compose-install.sh focus.example.com admin@example.com
```

域名只填主机名，保留邮箱参数以兼容现有环境格式。证书由入口侧管理。创建管理员时本人输入凭据，随后检查两个业务域名。中断后仅在确认是本次未完成安装时，用相同参数重试。

## 回滚、备份与恢复

- **回滚应用**需要另行批准，先确认旧版本兼容现有数据库、已知可用的备份和旧版完整发布信息。保留当前脚本和入口文件，用 `sudo bash scripts/compose-update.sh --rollback 旧版40位完整SHA`。它执行相同的预检、停写备份和镜像切换，不切换 Git 版本，不恢复数据库，不做降级迁移。禁止与 `--build` 合用。
- **备份**默认北京时间 03:00，保留 30 天。手动备份用 `sudo docker compose exec -T backup /app/scripts/backup.sh manual`。检查压缩包非空并另存到其他受控位置。
- **恢复数据库**会替换现有数据。仅在明确授权并核对文件名后执行 `sudo bash scripts/restore.sh --legacy-compose 备份文件名`。先验入口，再校验备份、创建回退点并恢复。恢复后的校验失败会尝试还原回退点。失败时检查停写状态，禁止重复盲试。
- 以上每次操作均在安装目录进行。不要单独使用基础文件、设置 `COMPOSE_FILE`、执行旧版启动脚本、删除卷或用 `config --quiet` 代替预检。回滚后同样检查两个域名。
