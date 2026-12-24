# 一事 · Docker Compose 单机部署

适用于全新的 Linux 服务器。准备一个指向服务器的域名，放通 TCP 80、443，按需开放 UDP 443。Caddy 会申请 HTTPS 证书。若这两个端口已经由面板、Nginx 或 Traefik 占用，先安排独立入口，不要直接停掉其他站点。

需要常规的 Docker Engine、支持 `up --wait` 的 Compose v2 或更新版本、Bash、flock 和 GNU coreutils。安装包包含当前源码，首次构建需联网下载镜像和依赖，无需 Git、Node、Kite 或集群权限。默认使用普通 Linux 本地磁盘和 rootful Docker。

## 首次启动

在新目录上传并解压安装包。下面的域名和邮箱换成自己的，域名只填主机名。

```bash
tar -xzf onething-compose.tar.gz
cd onething-compose
sudo bash scripts/compose-install.sh focus.example.com admin@example.com
```

安装时先构建 Web、API 和备份镜像。数据库迁移和健康检查通过后，终端会提示创建首个管理员，密码隐藏输入两次。随后启动备份和 Caddy。安装中断后可在同一目录使用相同参数重试。脚本不会覆盖不同的配置、重置密码或导入旧数据。

在浏览器打开 `https://你的域名/api/health/ready`，应看到 `{"status":"ok"}`。再访问网站根目录登录。首次签发证书可能需要一点时间。只对外开放 Caddy，Web、API 和 SQLite 不需要映射其他端口。

## 维护

以下命令在安装目录执行。首次安装后的日常启动无需重新运行安装脚本。

```bash
sudo docker compose ps
sudo docker compose logs --tail=80 caddy api backup
sudo docker compose exec -T backup /app/scripts/backup.sh manual
sudo docker compose stop
sudo docker compose up -d --wait
```

数据库保存在 `data/`，备份在 `backups/`，证书和代理配置在 `caddy-data/`、`caddy-config/`。备份服务启动后会先备份一次，默认每天北京时间 03:00 在线备份，保留 30 天。定期将校验通过的压缩备份另存到其他设备。保留这些目录和 `.env`，不要把运行中的 SQLite 文件直接拷走。

安装包适用于新装。升级前务必先备份，避免新旧进程同时写库。恢复会覆盖当前数据，先确认备份和日期，按需使用 `sudo bash scripts/restore.sh --legacy-compose 备份文件名`。该兼容参数仅选择独立 Compose 实例。旧集群的 `scripts/update.sh` 不适用于本部署。
