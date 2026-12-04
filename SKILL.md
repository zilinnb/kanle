---
name: kanle-deploy
description: Deploy or upgrade the kanle blog with AI assistance — EdgeOne frontend, Express/MySQL backend, environment variables, CORS, uploads, PM2/Nginx, verification, and rollback. Use when someone asks an AI to install, deploy, migrate, or troubleshoot kanle.
---

# kanle 部署助手

把 `kanle` 的 EdgeOne 前端和独立后端部署到生产环境，并完成验证、升级与回滚。

本 skill 适用于：

- 第一次部署 kanle
- 从旧版本升级
- 前后端分离部署
- 排查 CORS / 上传 / 登录 / API 404 / 视频代理问题

---

## 先读这个

在动手前，先向用户收集完整信息。**不要猜域名、密码、路径、仓库地址。**

最少需要：

```yaml
server:
  ip:
  ssh_user:
  ssh_port: 22
  install_dir: # 例如 /www/wwwroot/kanle

domains:
  frontend: # 例如 https://www.example.com
  api: # 例如 https://api.example.com

database:
  host: 127.0.0.1
  port: 3306
  name: moment_blog
  user: kanle
  # 密码让用户自己填，不要写进对话记录

admin:
  email:
  username:
  # 密码让用户自己填

frontend:
  repo:
  branch:
  edgeone_project: # 已有项目名，或“新建”

deployment:
  mode: # split（EdgeOne 前端 + Linux 后端）| same-server
  upgrade: # false 首次 / true 升级
```

如果用户只给了一个域名，先确认是**前端域名**还是**API 域名**。

---

## 部署顺序

### 1. 判断部署模式

| 场景 | 推荐 |
| --- | --- |
| 前端用 EdgeOne | 前端 `frontend/`，后端 `backend/` 独立服务器 |
| 只有一个服务器 | 前端 Next.js 3003 + 后端 4000 + Nginx |
| 没有服务器 | 先准备 Linux VPS，后端不能跑在纯静态 Pages 上 |

前端是 Next.js SSR，**不能** `output: export` 成纯静态。

### 2. 后端

严格按 [`references/backend.md`](references/backend.md) 执行。

关键检查：

- Node.js 20+
- MySQL 8
- `.env` 已配置，且没有提交到 Git
- `pnpm build` 成功
- `pnpm db:seed` 成功
- PM2 进程在线
- `curl http://127.0.0.1:4000/api/health` 返回 200
- Nginx 反代到 4000
- `public/uploads` 可写

### 3. EdgeOne 前端

严格按 [`references/edgeone.md`](references/edgeone.md) 执行。

关键检查：

- EdgeOne 项目类型是 Next.js，不是静态 Pages
- 构建命令 `pnpm build`
- `NEXT_PUBLIC_API_URL` 是**后端绝对地址**
- `BACKEND_URL` 是后端 Origin
- `NEXT_PUBLIC_SITE_URL` 是前端域名
- 每次改 `NEXT_PUBLIC_*` 后重新构建
- 后端 `CLIENT_URL` 包含前端域名
- 域名和 HTTPS 已生效

### 4. 验证

按 [`references/verification.md`](references/verification.md) 逐项检查，不要只看首页 200。

必须验证：

1. `/api/health`
2. `/admin` 登录
3. 动态列表
4. 上传图片
5. 发布动态
6. 评论 / 点赞
7. 上传文件 URL
8. 视频代理
9. 移动端首页
10. 刷新后登录态

### 5. 升级

按 [`references/upgrade.md`](references/upgrade.md)。

升级前必须备份：

```bash
mysqldump ...
tar -czf uploads...
cp .env .env.backup
```

不要无脑执行 `db:migrate`：它会 `alter` 表结构，先备份并确认发布说明。

---

## 安全规则

- 不把 `.env`、数据库密码、JWT、管理员密码写进前端、Git 或聊天记录。
- 不用 `CLIENT_URL=*`。
- MySQL 只监听 `127.0.0.1` 或内网。
- 生产必须 HTTPS。
- 前后端不同站点时：`COOKIE_SAME_SITE=none`。
- 上传目录不要给执行权限。
- 不把用户上传文件、数据库备份打包进开源仓库。
- EdgeOne 环境变量是构建时变量，修改后必须重新部署。

---

## 常见故障

| 现象 | 优先检查 |
| --- | --- |
| API 404 | `NEXT_PUBLIC_API_URL` 少了 `/api`；Nginx 是否代理 4000 |
| CORS | 后端 `CLIENT_URL` 是否包含前端完整 Origin |
| 登录后掉线 | `COOKIE_SAME_SITE=none`、HTTPS、跨站 cookie |
| 上传 413 | Nginx `client_max_body_size`、EdgeOne 请求体限制 |
| 图片裂开 | 后端 `PUBLIC_API_ORIGIN`、`next.config.ts` 图片域名 |
| 视频不能播 | 直链/代理模式、后端 `/api/video/proxy`、平台防盗链 |
| 部署后没变化 | EdgeOne 构建分支/commit、缓存、`NEXT_PUBLIC_*` 未重建 |
| 数据库字段缺失 | 备份后执行发布说明中的迁移，不要默认 `sync alter` |

详细排查见 [`references/troubleshooting.md`](references/troubleshooting.md)。

---

## 回复格式

执行时每完成一步，向用户汇报：

```text
[步骤] 后端依赖
[结果] 成功 / 失败
[证据] 关键命令输出或 HTTP 状态
[下一步] ...
```

不要只说“已完成”。失败时给出**具体命令、错误原文、下一步**。

---

## 参考文件

- [`references/backend.md`](references/backend.md)
- [`references/edgeone.md`](references/edgeone.md)
- [`references/upgrade.md`](references/upgrade.md)
- [`references/development.md`](references/development.md)
- [`references/verification.md`](references/verification.md)
- [`references/troubleshooting.md`](references/troubleshooting.md)
- [`templates/backend.env.example`](templates/backend.env.example)
- [`templates/edgeone.env.example`](templates/edgeone.env.example)
- [`templates/nginx-api.conf`](templates/nginx-api.conf)
- [`scripts/preflight.sh`](scripts/preflight.sh)
- [`scripts/verify.sh`](scripts/verify.sh)
