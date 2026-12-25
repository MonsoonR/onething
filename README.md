# 一事

> 此刻，只做一事。

一事（英文名 **OneThing**）是一个支持离线使用和多设备同步的专注学习网页应用，把“记下要做的事、专注、休息、回顾”串成一个简单闭环。

## 功能

- 此刻：当前这件事、计时和今天的清单在同一屏，太阳离海平面的高度就是剩余时间
- 今天：一行文字加任务，用 `#科目` 分类，科目可自定义；可排序、编辑、删除和打钩
- 长期任务库：存放常做的事，一键加入今天
- 昨日遗留：没做完的任务可以一次带到今天
- 计时模式：25/5、50/10、自定义；开始前可临时换时长
- 自动衔接：专注结束后自动进入休息，并按设置的间隔安排长休息；停在任何页面都会照常结束并记录
- 提醒：结束时响提示音，也可以开启桌面通知（需要保持网页打开）
- 专注时点「氛围」可选海岸、窗边雨、营火夜。自动模式按设备当地时间切换，早上 6 点起是海岸，中午 12 点起是窗边雨，晚上 6 点起是营火夜。无需定位。总音量独立于天气强度，展开「微调」可自由搭配八种声音。偏好保存在本机，暂停和休息时环境音自动淡出。
- 在「设置 → 提醒」里统一开关计时提示音。开始专注、主动结束、专注到时、休息到时各有一种声音。所有音效支持离线使用，详见[音效来源](apps/web/src/assets/sounds/CREDITS.md)。
- 海上风景：完成的专注越多，海上的东西越多，从小船到流星共八样；一只海豹在专注时睡觉，暂停和休息时醒来。全部由专注记录算出，各设备一致。每一样都可以单独收起，默认全部显示，选择只存在当前设备
- 记下杂念：专注时想到别的事，先记进今天的清单
- 提前退出：退出专注时记录原因
- 周回顾：每天和各科目的专注时长、中断原因，以及某一天的记录
- 异常恢复：两台设备状态不一致时，说明原因并给出可选的处理方式
- 数据导出：把任务、记录和设置下载成 JSON
- 邀请注册：管理员创建一次性邀请链接，不开放公开注册
- 多用户隔离：任务、计时、设置、统计、同步、冲突、设备和会话按账号隔离
- 离线可用：登录后的数据保存在当前账号的浏览器副本中，联网后继续同步
- 响应式界面：支持桌面和手机浏览器

## 运行源码

需要 Node.js 22 和 pnpm 10。

```bash
git clone https://github.com/MonsoonR/onething.git
cd onething
pnpm install
pnpm dev
```

浏览器打开终端中显示的地址。完整自托管环境还需要 API、SQLite 和 `APP_ORIGIN`，见部署文档。

### 本地实时开发

首次使用时安装依赖并交互式创建本地管理员，之后一条命令同时启动 Web 和 API：

```bash
pnpm install
pnpm local:account:init
pnpm dev:local
```

浏览器固定打开 <http://localhost:5273>。修改前端代码后 Vite 会自动热更新；修改 API 代码后 `tsx watch` 会自动重启 API。本地数据仅存放在项目的 `.local-data/`，不会使用生产数据库。按 `Ctrl+C` 会同时停止前后端。

## 生产构建

```bash
pnpm build
pnpm --dir apps/web preview
```

Web 与 API 分别构建；同步版不能只部署静态文件。

## 测试

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

端到端测试使用 Playwright Chromium。普通开发环境首次运行前，可执行：

```bash
pnpm exec playwright install chromium
```

## 字体

界面字体可选系统默认、宋体（思源宋体）和手写体（[霞鹜文楷屏幕阅读版](https://github.com/lxgw/LxgwWenKai-Screen)）。首次打开使用手写体，旧版黑体偏好回退到系统默认，选择仅保存在本机。时钟数字使用 Barlow Semi Condensed。应用自带的字体按 SIL OFL 1.1 授权。

## 项目结构

- `apps/api`：认证、邀请码、业务 API、同步服务与 SQLite 迁移
- `apps/web`：React PWA、IndexedDB 离线副本与同步客户端
- `packages/contracts`：前后端共享的请求、响应与数据校验
- `scripts`：Docker Compose 安装与恢复、容器集成测试及历史集群维护工具

## 自托管同步版

推荐用 [Docker Compose 单机部署](docs/compose.md)。准备好域名和开放 80、443 端口的 Linux 主机，装好 Docker 后执行以下命令，按提示创建管理员。

```bash
sudo git clone --depth 1 https://github.com/MonsoonR/onething.git /opt/onething
cd /opt/onething
sudo bash scripts/compose-install.sh focus.example.com admin@example.com
```

替换示例域名和邮箱。新安装会使用空数据库。更新用 `git pull` 加 `scripts/compose-update.sh`。旧库迁移先读 [多用户迁移说明](docs/multi-user-migration-runbook.md)。历史 [Kubernetes 操作手册](docs/deployment.md) 和 `scripts/update.sh` 仅供原集群维护使用。

初始化得到的原始账号是管理员。管理员登录后可在“邀请管理”创建一次性链接。本地开发时按用户名安全重置密码：

```bash
pnpm local:account:reset-password --username <username>
```

密码会在终端中隐藏输入两次；命令不会接受密码参数，完成后该用户的已有会话全部失效，并要求下次登录后修改密码。
