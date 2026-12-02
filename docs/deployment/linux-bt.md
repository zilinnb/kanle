# Linux + 宝塔面板部署 kanle

本文以 **Debian 12 / Ubuntu 22.04** 为例，其他 Linux 发行版命令基本一致。

## 0. 部署前确认

- 服务器：2 核 2 GB 以上，磁盘至少 5 GB 可用
- 系统：Debian 12 / Ubuntu 22.04 / CentOS 7+ 均可
- 域名：`kanle.example.com` 已解析到服务器公网 IP
- 端口：80、443 对公网开放；3003、4000、3306 不对公网开放
- 不需要 PHP、Redis，也不需要安装宝塔的 LNMP 全套

架构：

```text
Nginx(80/443)
  ├─ /          → 127.0.0.1:3003  Next.js
  ├─ /api/*     → 127.0.0.1:4000  Express
  └─ /uploads/* → /www/wwwroot/kanle/backend/public/uploads
                        │
                        ▼
                   MySQL 3306
```

## 1. 安装宝塔面板

使用宝塔官网最新安装命令，不要照抄旧教程。安装完成后：

```bash
bt default
```

记录面板地址、用户名、密码。

登录面板后，进入「软件商店」，安装：

| 软件 | 版本 |
| --- | --- |
| Nginx | 1.24 或更高 |
| MySQL | 8.0（8.4 也可以） |
| Node.js 版本管理器 | Node 20.20.2 或 22 LTS |
| PM2 管理器 | 可选，也可以命令行安装 |

**不要安装 PHP**，本项目不使用 PHP。

> 如果宝塔提示安装 LNMP，选择“自定义安装”，只勾选 Nginx + MySQL 即可。

## 2. 创建站点和 SSL

1. 宝塔 → 网站 → 添加站点
2. 域名填写 `kanle.example.com`
3. 根目录填写：

```text
/www/wwwroot/kanle
```

4. PHP 版本选择“纯静态”或“不使用”
5. 创建后进入站点设置 → SSL → Let's Encrypt，申请证书并开启强制 HTTPS

如果使用 CDN/Cloudflare，也可以先在源站用 HTTP，SSL 在 CDN 层配置。

## 3. 上传项目

将部署包解压到：

```text
/www/wwwroot/kanle
```

目录应该是：

```text
/www/wwwroot/kanle/
├─ backend/
├─ frontend/
├─ database/
│  └─ kanle.sql
├─ deploy/
└─ docs/
```

设置权限：

```bash
cd /www/wwwroot/kanle
chown -R www:www .
chmod -R u+rwX,g+rwX backend/public/uploads backend/logs 2>/dev/null || true
mkdir -p backend/logs
chown -R www:www backend/logs
```

> 如果 PM2 用 root 运行，`www` 权限不是必须；但建议用 `www` 运行 Node，权限更安全。

## 4. 创建数据库并导入

### 4.1 宝塔面板创建

宝塔 → 数据库 → 添加数据库：

```text
数据库名：kanle
用户名：kanle
密码：使用强密码
访问权限：本地服务器
字符集：utf8mb4
```

### 4.2 或者命令行创建

```bash
mysql -uroot -p
```

```sql
CREATE DATABASE IF NOT EXISTS kanle
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'kanle'@'localhost' IDENTIFIED BY '你的数据库密码';
CREATE USER IF NOT EXISTS 'kanle'@'127.0.0.1' IDENTIFIED BY '你的数据库密码';

GRANT ALL PRIVILEGES ON kanle.* TO 'kanle'@'localhost';
GRANT ALL PRIVILEGES ON kanle.* TO 'kanle'@'127.0.0.1';
FLUSH PRIVILEGES;
```

导入：

```bash
mysql --default-character-set=utf8mb4 -ukanle -p kanle < /www/wwwroot/kanle/database/kanle.sql
```

检查数量：

```bash
mysql -ukanle -p kanle -e "
SELECT COUNT(*) AS posts FROM posts;
SELECT COUNT(*) AS users FROM users;
SELECT COUNT(*) AS comments FROM comments;
"
```

把站点运行时域名改成正式域名：

```bash
mysql -ukanle -p kanle -e "
UPDATE site_settings SET domain='https://kanle.example.com' LIMIT 1;
"
```

也可以部署完成后登录后台 → 站点设置 → 域名修改。

## 5. 配置后端

```bash
cd /www/wwwroot/kanle/backend
```

创建 `.env`：

```env
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=你的数据库密码
DB_NAME=kanle
JWT_SECRET=请使用openssl rand -hex 32生成
CLIENT_URL=https://kanle.example.com
REVALIDATE_SECRET=请使用openssl rand -hex 32生成
```

设置权限：

```bash
chmod 600 .env
```

安装依赖并构建：

```bash
# 确认 Node 版本
node -v

# 如果没有 pnpm
npm install -g pnpm@10.34.5

pnpm install --frozen-lockfile
pnpm build

# 可选：移除开发依赖，减小体积
pnpm prune --prod

mkdir -p logs
chown -R www:www logs
```

> `qs` 和 `@types/qs` 已经写入 `package.json`，不要手动删除。
>
> 如果构建时报 `Cannot find module 'qs'`，执行 `pnpm add qs`；如果报类型声明错误，执行 `pnpm add -D @types/qs`。

## 6. 配置前端并构建

```bash
cd /www/wwwroot/kanle/frontend
```

创建 `.env.production`：

```env
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://127.0.0.1:4000
NEXT_PUBLIC_REVALIDATE_SECRET=与后端一致的REVALIDATE_SECRET
REVALIDATE_SECRET=与后端一致的REVALIDATE_SECRET
NEXT_PUBLIC_TWIKOO_ENV_ID=
NEXT_PUBLIC_SITE_URL=https://kanle.example.com
```

> `NEXT_PUBLIC_SITE_URL` 末尾不要加 `/`。
>
> 这个值是构建时写入的，修改域名后必须重新执行 `pnpm build`。

安装依赖并构建：

```bash
pnpm install --frozen-lockfile
pnpm build
```

构建成功后会生成：

```text
frontend/.next/standalone/server.js
frontend/.next/static/
frontend/public/
```

`postbuild` 脚本会自动把 `static` 和 `public` 复制进 `standalone`。

> Next 构建会访问后端接口做静态页面生成，**必须先让后端和数据库可用**。
>
> 如果服务器只有 1 GB 内存，建议先加 2 GB swap，否则容易 OOM。

## 7. 用 PM2 启动

```bash
npm install -g pm2

cd /www/wwwroot/kanle

# 后端
pm2 start backend/ecosystem.config.js

# 前端
pm2 start frontend/ecosystem.config.js

pm2 status
pm2 logs kanle-backend --lines 50
pm2 logs kanle-frontend --lines 50
```

如果 PM2 报找不到 `pnpm`：

```bash
which pnpm
# 把 pnpm 所在目录加入 PATH，或把 backend/ecosystem.config.js 改成：
# script: "node", args: "dist/index.js"
```

设置开机自启：

```bash
pm2 startup systemd
# 按终端提示，复制并执行它输出的那一条 sudo 命令
pm2 save
```

如果使用 `www` 用户运行：

```bash
pm2 startup systemd -u www --hp /home/www
```

## 8. 配置 Nginx 反向代理

宝塔 → 网站 → `kanle.example.com` → 设置 → 配置文件。

在 `server { ... }` 内加入下面的 location（如果已有 `location /`，替换掉原来的）：

```nginx
client_max_body_size 100m;

# Next.js 静态资源
location ^~ /_next/static/ {
    proxy_pass http://127.0.0.1:3003/_next/static/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    expires 1y;
    access_log off;
}

# 表情和字体：避免被宝塔的 gif/jpg 静态正则拦截
location ^~ /emoji/ {
    proxy_pass http://127.0.0.1:3003/emoji/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    expires 30d;
    access_log off;
}

location ^~ /fonts/ {
    proxy_pass http://127.0.0.1:3003/fonts/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    expires 30d;
    access_log off;
}

# 上传文件：Nginx 直接读本地目录
location ^~ /uploads/ {
    alias /www/wwwroot/kanle/backend/public/uploads/;
    expires 30d;
    access_log off;
    try_files $uri =404;
}

# 后端 API
location ^~ /api/ {
    proxy_pass http://127.0.0.1:4000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 60s;
    proxy_send_timeout 300s;
    proxy_read_timeout 300s;
    client_max_body_size 100m;
}

# 前端页面
location / {
    proxy_pass http://127.0.0.1:3003;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 60s;
    proxy_read_timeout 60s;
}
```

检查并重载：

```bash
nginx -t
nginx -s reload
```

宝塔也提供了「反向代理」界面，但 `/api`、`/uploads`、`/_next/static` 的优先级容易配错，建议直接使用上面的配置。

完整参考文件：[deploy/nginx.conf](../../deploy/nginx.conf)

> 如果站点配置里还有 PHP 的 `include enable-php-82.conf;`，因为本项目不用 PHP，可以删除；保留也不影响 Node 转发。

## 9. 防火墙和安全组

云服务器安全组放行：

```text
22    SSH
80    HTTP
443   HTTPS
```

**不要放行** 3003、4000、3306。

宝塔 → 安全 → 防火墙，同样只放行 80/443。

## 10. 验证

```bash
# 后端
curl http://127.0.0.1:4000/api/settings

# 前端
curl -I http://127.0.0.1:3003

# 域名
curl -I https://kanle.example.com
curl -I https://kanle.example.com/uploads/你的某个图片.jpg

# PM2
pm2 status
```

浏览器访问：

```text
https://kanle.example.com/
https://kanle.example.com/admin/login
```

后台账号：

```text
admin
```

密码使用原数据库里的密码。如果忘记：

```bash
cd /www/wwwroot/kanle/backend
ADMIN_EMAIL=原管理员邮箱 ADMIN_PASSWORD=新密码 pnpm ts-node src/scripts/reset-password.ts
```

如果已经 `pnpm prune --prod`，改用编译后的脚本：

```bash
ADMIN_EMAIL=原管理员邮箱 ADMIN_PASSWORD=新密码 node dist/scripts/reset-password.js
```

## 11. 备份

数据库：

```bash
mkdir -p /www/backup/kanle
mysqldump -ukanle -p --single-transaction --default-character-set=utf8mb4 \
  kanle > /www/backup/kanle/kanle-$(date +%F).sql
```

上传文件和插件：

```bash
tar -czf /www/backup/kanle/uploads-$(date +%F).tar.gz \
  -C /www/wwwroot/kanle/backend/public uploads
tar -czf /www/backup/kanle/plugins-$(date +%F).tar.gz \
  -C /www/wwwroot/kanle/backend plugins
```

## 12. 更新版本

```bash
# 1. 先备份
mysqldump ... > backup.sql
tar -czf uploads.tar.gz backend/public/uploads

# 2. 替换代码（保留 .env、uploads、plugins）
# 3. 重新安装和构建
cd /www/wwwroot/kanle/backend
pnpm install --frozen-lockfile
pnpm build

cd ../frontend
pnpm install --frozen-lockfile
pnpm build

# 4. 重启
pm2 restart kanle-backend kanle-frontend
pm2 save
```

## 13. 常见问题

### 502 Bad Gateway

```bash
pm2 status
curl -I http://127.0.0.1:3003
curl http://127.0.0.1:4000/api/settings
```

检查 Nginx 里端口是否写成了 3003/4000。

### 页面能打开，但 API 404

检查 `/api/` 是否代理到 `127.0.0.1:4000/api/`，注意末尾的 `/api/` 不能少。

### 图片 403/404

```bash
ls -la /www/wwwroot/kanle/backend/public/uploads
namei -l /www/wwwroot/kanle/backend/public/uploads
```

确保 Nginx 用户（通常是 `www`）有读权限。

### 上传大文件失败

确认 Nginx 有：

```nginx
client_max_body_size 100m;
```

### 保存动态 400

F12 → Network → `posts/...` → Response，查看具体校验字段。常见是旧数据的 `location` 不是对象。

### 音乐显示无音乐

```bash
ls -la /www/wwwroot/kanle/backend/plugins
pm2 logs kanle-backend --lines 100
```

后台“音乐管理”重新选择当前插件音源并保存；某些平台曲目 403/404 时播放器会自动跳到下一首。

### Next 构建 OOM

```bash
free -h
# 临时加 2G swap
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
```
