# 后端部署教程

适用于 Ubuntu / Debian / 宝塔 / 1Panel。下面以 Ubuntu 22.04 + PM2 + Nginx 为例。

---

## 1. 安装基础环境

```bash
apt update && apt upgrade -y
apt install -y curl git nginx mysql-server build-essential
```

### Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

node -v    # v20.x
npm -v
```

### pnpm + PM2

```bash
corepack enable
corepack prepare pnpm@latest --activate
npm install -g pm2

pnpm -v
pm2 -v
```

---

## 2. 创建数据库

```bash
mysql -u root -p
```

```sql
CREATE DATABASE moment_blog
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'kanle'@'localhost' IDENTIFIED BY '换成你的强密码';
GRANT ALL PRIVILEGES ON moment_blog.* TO 'kanle'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

---

## 3. 上传后端代码

把本包的 `backend/` 上传到服务器，例如：

```text
/www/wwwroot/kanle/backend
```

或者使用 Git：

```bash
mkdir -p /www/wwwroot/kanle
cd /www/wwwroot/kanle
git clone <你的后端仓库地址> backend
```

---

## 4. 配置环境变量

```bash
cd /www/wwwroot/kanle/backend
cp .env.example .env
```

编辑 `.env`：

```dotenv
NODE_ENV=production
PORT=4000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=你的数据库密码
DB_NAME=moment_blog

# 生成：openssl rand -hex 32
JWT_SECRET=换成一串随机长字符串
JWT_EXPIRES_IN=7d

# 首次启动创建管理员；创建后再改这里不会覆盖已有密码
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=换成你的后台密码
ADMIN_USERNAME=admin

# 前端地址，多个用英文逗号分隔
CLIENT_URL=https://www.example.com

# 后端对外地址
PUBLIC_API_ORIGIN=https://api.example.com

# 前后端不同站点时使用 none；同站可以删掉这一行
COOKIE_SAME_SITE=none

# 和前端保持一致
REVALIDATE_SECRET=换成一串随机字符串
```

> `.env` 不要提交到 Git，也不要在前端放数据库密码、JWT 密钥。

---

## 5. 安装依赖并构建

```bash
pnpm install --frozen-lockfile

# 编译 TypeScript 到 dist/
pnpm build

# 创建数据库表 + 首次管理员账号（可重复执行）
pnpm db:seed
```

`pnpm db:seed` 只做：

- `sequelize.sync()` 创建缺失的表
- 管理员不存在时创建管理员

它**不会**修改已有管理员密码，也不会清空数据。

---

## 6. 启动后端

```bash
mkdir -p logs public/uploads

pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

`pm2 startup` 会输出一条命令，复制执行，确保服务器重启后自动启动。

查看状态：

```bash
pm2 status
pm2 logs kanle-backend
```

健康检查：

```bash
curl http://127.0.0.1:4000/api/health
```

---

## 7. 配置 Nginx 反向代理

创建 `/etc/nginx/sites-available/kanle-api`：

```nginx
server {
    listen 80;
    server_name api.example.com;

    client_max_body_size 200m;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

启用：

```bash
ln -s /etc/nginx/sites-available/kanle-api /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
```

### HTTPS

宝塔 / 1Panel 可以直接申请证书；命令行可用 certbot：

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d api.example.com
```

---

## 8. 上传目录权限

```bash
mkdir -p public/uploads
chown -R www-data:www-data public/uploads   # 或者运行 PM2 的用户
chmod -R 755 public/uploads
```

如果使用宝塔 / 1Panel，在面板里给 `public/uploads` 设置可写权限即可。

---

## 9. 验证

```bash
# 后端健康
curl https://api.example.com/api/health

# 设置接口
curl https://api.example.com/api/settings

# 上传目录
curl -I https://api.example.com/uploads/
```

然后打开前端 `/admin` 登录后台。

---

## 10. 常见问题

### CORS 报错

后端 `.env` 的 `CLIENT_URL` 必须包含前端完整 Origin，例如：

```dotenv
CLIENT_URL=https://www.example.com,https://your-preview.pages.dev
```

不要带路径和末尾 `/`。

### 上传失败 / 413

检查 Nginx：

```nginx
client_max_body_size 200m;
```

以及后端运行用户对 `public/uploads` 的写权限。

### 登录后 cookie 不生效

前后端不同站点时：

```dotenv
COOKIE_SAME_SITE=none
```

必须使用 HTTPS。

### 视频/图片代理地址

后端默认提供：

```text
/api/video/proxy?url=
```

后端 `.env` 的 `PUBLIC_API_ORIGIN` 用于生成公开资源地址，填后端域名即可。
