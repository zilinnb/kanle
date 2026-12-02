# Linux + 1Panel 部署 kanle（Docker Compose）

1Panel 本身适合管理 Docker。kanle 这套项目用 **MySQL + Node 后端 + Next.js 前端 + Caddy** 四个容器最稳，HTTPS 由 Caddy 自动申请。

> 推荐新服务器、以后还要重复部署时使用本方案。
>
> 如果 1Panel 已经装了 OpenResty 并占用了 80/443，请先停掉对应网站，或者改用文末的“宿主机 Node + 1Panel 反向代理”方案。

## 0. 最终结构

```text
/opt/kanle/
├─ backend/
├─ frontend/
├─ deploy/linux/
│  ├─ docker-compose.yml
│  ├─ Dockerfile.backend
│  ├─ Dockerfile.frontend
│  ├─ Caddyfile
│  ├─ .env
│  └─ database/
│     └─ kanle.sql
└─ docs/
```

运行后：

```text
Caddy(80/443)
  ├─ /          → frontend:3003
  ├─ /api/*     → backend:4000
  └─ /uploads/* → backend:4000
                       │
                       ▼
                    mysql:3306
```

## 1. 安装 1Panel

使用 1Panel 官网最新的一键安装命令。安装完成后登录面板。

确认 Docker 正常：

```bash
docker version
docker compose version
```

如果没装 Compose 插件：

```bash
apt-get update
apt-get install -y docker-compose-plugin
```

> 1Panel 的默认面板端口不是 80/443，不会和 Caddy 冲突；但 1Panel 的网站/OpenResty 可能会占用 80/443。

## 2. 上传项目

```bash
mkdir -p /opt/kanle
cd /opt/kanle
```

把项目解压到这里，确认存在：

```bash
ls -la
ls -la backend frontend deploy/linux
```

准备数据库目录和上传目录：

```bash
mkdir -p deploy/linux/database
cp /path/to/kanle.sql deploy/linux/database/kanle.sql
mkdir -p backend/public/uploads backend/plugins
```

把原来的上传文件放进：

```text
/opt/kanle/backend/public/uploads
```

把音乐插件放进：

```text
/opt/kanle/backend/plugins
```

确认：

```bash
find backend/public/uploads -type f | wc -l
find backend/plugins -maxdepth 1 -name '*.js' -print
```

## 3. 配置 `.env`

```bash
cd /opt/kanle/deploy/linux
cp .env.example .env
nano .env
```

填写：

```env
DOMAIN=kanle.example.com
DB_PASSWORD=你的数据库密码
JWT_SECRET=openssl rand -hex 32 的结果
REVALIDATE_SECRET=另一个随机字符串
```

注意：

- `DOMAIN` 不要带 `https://`，也不要带末尾 `/`
- `DB_PASSWORD` 会同时作为 MySQL root 密码和 `kanle` 用户密码
- `.env` 不要提交到公开仓库

```bash
chmod 600 .env
```

## 4. 检查 Compose 文件

项目已提供：

- `deploy/linux/docker-compose.yml`
- `deploy/linux/Dockerfile.backend`
- `deploy/linux/Dockerfile.frontend`
- `deploy/linux/Caddyfile`

Compose 会：

- 启动 MySQL 8.4
- 首次启动自动导入 `deploy/linux/database/kanle.sql`
- 构建后端镜像
- 构建前端镜像
- 挂载 `backend/public/uploads`
- 挂载 `backend/plugins`
- 启动 Caddy 并自动申请 HTTPS 证书

确认 `.next` 和 `node_modules` 不会被带进镜像：项目根目录已有 `.dockerignore`。

## 5. 启动

```bash
cd /opt/kanle/deploy/linux
docker compose --env-file .env up -d --build
```

第一次构建需要下载 Node 基础镜像和前端依赖，时间会比较长。

如果服务器内存只有 1 GB，构建 Next.js 可能 OOM，建议先加 2 GB swap，或在本地构建好镜像后推送。

查看状态：

```bash
docker compose ps
docker compose logs -f mysql
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f caddy
```

正常状态：

```text
mysql      healthy / running
backend    running
frontend   running
caddy      running
```

## 6. 用 1Panel 管理

启动后，1Panel → 容器，可以看到 `kanle` 项目下的：

```text
kanle-mysql-1
kanle-backend-1
kanle-frontend-1
kanle-caddy-1
```

以后可以直接在 1Panel 里：

- 查看日志
- 重启容器
- 查看 CPU/内存
- 进入终端

也可以在 1Panel 的「容器 → 编排」里创建项目，指向：

```text
/opt/kanle/deploy/linux/docker-compose.yml
```

## 7. DNS 和端口

域名添加 A 记录：

```text
kanle.example.com → 服务器公网 IP
```

云服务器安全组放行：

```text
22    SSH
80    HTTP
443   HTTPS
```

不要放行 3306、3003、4000。

Caddy 会自动向 Let's Encrypt 申请证书。首次访问如果证书还没签发，等 1～2 分钟：

```bash
docker compose logs -f caddy
```

## 8. 验证

```bash
# 容器
docker compose ps

# 后端（容器内部）
docker compose exec backend node -e "fetch('http://127.0.0.1:4000/api/settings').then(r=>r.text()).then(console.log)"

# 前端（容器内部）
docker compose exec frontend node -e "fetch('http://127.0.0.1:3003/').then(r=>r.text()).then(t=>console.log(t.slice(0,120)))"

# 域名
curl -I https://kanle.example.com
```

浏览器访问：

```text
https://kanle.example.com/
https://kanle.example.com/admin/login
```

后台账号：`admin`，密码使用原数据库密码。

首次进入后，把后台“站点设置 → 域名”改成：

```text
https://kanle.example.com
```

也可以直接执行：

```bash
docker compose exec mysql mysql -uroot -p kanle \
  -e "UPDATE site_settings SET domain='https://kanle.example.com' LIMIT 1;"
```

如果忘记密码：

```bash
cd /opt/kanle/deploy/linux
docker compose exec \
  -e ADMIN_EMAIL=原管理员邮箱 \
  -e ADMIN_PASSWORD=新密码 \
  backend node dist/scripts/reset-password.js
```

## 9. 数据库操作

进入 MySQL：

```bash
docker compose exec mysql mysql -uroot -p kanle
```

手动重新导入：

```bash
docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" kanle' < database/kanle.sql
```

> 自动导入只在 MySQL 数据卷第一次创建时执行。如果已经启动过一次，再改 `database/kanle.sql` 不会自动重新导入，需要手动执行上面的命令。

备份：

```bash
mkdir -p /opt/kanle/backups
docker compose exec -T mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --default-character-set=utf8mb4 kanle' \
  > /opt/kanle/backups/kanle-$(date +%F).sql
```

上传文件备份：

```bash
tar -czf /opt/kanle/backups/uploads-$(date +%F).tar.gz \
  -C /opt/kanle/backend/public uploads
```

## 10. 更新版本

```bash
cd /opt/kanle

# 先备份
docker compose -f deploy/linux/docker-compose.yml exec -T mysql \
  sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction kanle' \
  > backups/before-update.sql

# 替换 backend/frontend 源码（保留 .env、uploads、plugins）
# 然后重新构建
cd deploy/linux
docker compose --env-file .env up -d --build

# 查看日志
docker compose logs -f backend
```

只改前端时也可以：

```bash
docker compose --env-file .env build frontend
docker compose --env-file .env up -d frontend
```

## 11. 常见问题

### 80/443 端口被占用

1Panel 的 OpenResty 或其他网站占用了：

```bash
ss -lntp | grep -E ':80|:443'
```

停掉 1Panel 里的对应网站，或改用文末的宿主机 Node 方案。

### Caddy 申请证书失败

确认：

```bash
dig +short kanle.example.com
```

必须解析到当前服务器；80/443 必须能从公网访问。

### 后端启动失败

```bash
docker compose logs backend
```

检查：

- `DB_PASSWORD` 是否和 MySQL 一致
- `database/kanle.sql` 是否存在
- MySQL 是否 healthy

### 图片 404

检查宿主机目录：

```bash
ls -la /opt/kanle/backend/public/uploads
```

Compose 已经把该目录挂载到容器 `/app/public/uploads`。

### 前端页面 502

```bash
docker compose logs frontend
docker compose ps
```

确认 `frontend` 容器是 running，Caddy 的上游是 `frontend:3003`。

### 修改域名

1. 修改 `.env` 的 `DOMAIN`
2. 重新构建前端，让 `NEXT_PUBLIC_SITE_URL` 更新：

```bash
docker compose --env-file .env build frontend
docker compose --env-file .env up -d
```

3. 进入后台“站点设置”把域名也改成新域名

## 12. 备选：宿主机 Node + 1Panel 反向代理

如果不想用 Docker 跑 Node，也可以：

1. 1Panel 应用商店安装 MySQL 8.x、OpenResty/Nginx
2. 宿主机安装 Node 22、pnpm、PM2
3. 按《[linux-bt.md](linux-bt.md)》的第 4～8 节操作
4. 1Panel 创建网站，反向代理到：

```text
http://127.0.0.1:3003
```

如果 1Panel 的 OpenResty 是容器，容器里的 `127.0.0.1` 不是宿主机，需要把上游改成宿主机内网 IP（例如 `http://172.17.0.1:3003`）或使用 `host.docker.internal`，并在 Docker 配置里加 host-gateway。

> 对新手更推荐本文前面的 Docker Compose 方案，所有服务在同一网络里，不需要处理宿主机/容器网络问题。
