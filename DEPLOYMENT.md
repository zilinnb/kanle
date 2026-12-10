# kanle 前后端分离部署说明

生成日期：2026-12-02

## 1. 最终架构

```text
用户浏览器
   │
   ├── 页面 / SSR / 静态资源
   │       └── EdgeOne：https://kanle.net
   │
   └── API / 上传文件 / 音乐流
           └── 独立服务器：https://admin.kanle.net
```

生产环境：

| 项目 | 地址 |
|---|---|
| 前端 | `https://kanle.net` |
| 后端 API | `https://admin.kanle.net/api` |
| 上传文件 | `https://admin.kanle.net/uploads` |
| 数据库 | 服务器本机 MySQL |
| 前端宿主 | 腾讯 EdgeOne Makers |
| 后端宿主 | 自己的 Linux 服务器 / PM2 |

前端不再占用服务器上的 Node 进程，服务器只保留后端、数据库、Nginx 和上传目录。

---

## 2. 两个源码包

```text
kanle-frontend-20261202.zip
kanle-backend-20261202.zip
```

### 前端包

包含：

- Next.js 前端完整源码
- EdgeOne 部署 README
- `.env.production`（公开后端地址）
- `.env.example`
- 前端静态资源、字体、表情包

不包含：

- `node_modules`
- `.next`
- 后端代码
- 数据库
- 上传文件

### 后端包

包含：

- Express + TypeScript 后端源码
- MusicFree 插件
- `.env.example`
- `database/kanle.sql`（只有表结构，没有数据）
- PM2 配置
- `admin.kanle.net` 的 Nginx 示例配置

不包含：

- `node_modules`
- `dist`
- `.env`
- 用户上传的图片/视频/音频
- 用户数据库数据

---

## 3. EdgeOne 前端部署

### 3.1 项目类型

必须使用：

```text
EdgeOne Makers → 导入 Git 仓库 → Next.js
```

不要使用：

- 静态 Pages Drop
- 直接上传一个已经静态导出的 `out/`
- `output: "export"`

本项目包含 SSR、动态路由、后台、评论等，必须使用 Next.js SSR / 全栈模式。

### 3.2 构建设置

```text
框架：Next.js
根目录：/
构建命令：pnpm build
输出目录：默认（不要改成 out）
Node.js：20+
```

### 3.3 环境变量

优先在 EdgeOne：

```text
项目设置 → 环境管理 → 环境变量
```

添加：

```dotenv
NEXT_PUBLIC_API_URL=https://admin.kanle.net/api
NEXT_PUBLIC_BACKEND_ORIGIN=https://admin.kanle.net
BACKEND_URL=https://admin.kanle.net
NEXT_PUBLIC_SITE_URL=https://kanle.net

NEXT_PUBLIC_REVALIDATE_SECRET=与后端一致
REVALIDATE_SECRET=与后端一致
```

如果 EdgeOne 没有环境变量入口，源码包根目录的 `.env.production` 会被 Next.js 自动读取。当前文件内容：

```dotenv
NEXT_PUBLIC_API_URL=https://admin.kanle.net/api
NEXT_PUBLIC_BACKEND_ORIGIN=https://admin.kanle.net
BACKEND_URL=https://admin.kanle.net
NEXT_PUBLIC_SITE_URL=https://kanle.net
```

注意：

- `NEXT_PUBLIC_*` 是构建时变量，改完必须重新构建/部署
- 不要在前端放 JWT、数据库密码等敏感信息
- `.env.production` 中只有公开地址和一个占位的 revalidate secret

### 3.4 上传/部署

Git 方式：

```text
仓库：ziln_cn/kanle-frontend
分支：main
```

或使用前端 zip：

```text
kanle-frontend-20261202.zip
```

zip 解压后的根目录必须直接有：

```text
package.json
next.config.ts
src/
public/
.env.production
```

不能在根目录外面再套一层 `kanle-frontend/`，否则 EdgeOne 找不到项目。

### 3.5 自定义域名

EdgeOne 控制台添加：

```text
kanle.net
```

按控制台提示添加 CNAME / A / AAAA / TXT 记录。

---

## 4. 后端服务器部署

### 4.1 目录建议

```text
/www/wwwroot/kanle/backend
```

上传后：

```bash
cd /www/wwwroot/kanle/backend
```

### 4.2 安装依赖

```bash
pnpm install
```

如果服务器内存较小，建议在本地或 CI 构建，然后只上传 `dist/` 和必要文件。

### 4.3 环境变量

```bash
cp .env.example .env
```

关键配置：

```dotenv
NODE_ENV=production
PORT=4000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=你的数据库密码
DB_NAME=kanle

JWT_SECRET=至少32位随机字符串
JWT_EXPIRES_IN=7d

CLIENT_URL=https://kanle.net,https://你的-edgeone-域名
PUBLIC_API_ORIGIN=https://admin.kanle.net
COOKIE_SAME_SITE=none

REVALIDATE_SECRET=与前端一致
```

说明：

- `CLIENT_URL` 可以填多个前端域名，逗号分隔
- `PUBLIC_API_ORIGIN` 用于豆瓣图片代理返回绝对地址
- `COOKIE_SAME_SITE=none` 用于跨域携带 `visitorId`
- `admin.kanle.net` 必须是 HTTPS

### 4.4 数据库

导入结构：

```bash
mysql -u kanle -p kanle < database/kanle.sql
```

初始化管理员：

```bash
pnpm build
node dist/scripts/seed.js
```

如果要重置管理员密码：

```bash
node dist/scripts/reset-password.js
```

### 4.5 构建与启动

```bash
pnpm build
pm2 start ecosystem.config.js
pm2 save
```

或者：

```bash
pm2 start dist/index.js --name kanle-backend
pm2 save
```

检查：

```bash
pm2 status
pm2 logs kanle-backend
```

---

## 5. Nginx 配置

`admin.kanle.net` 只做后端入口，不需要前端页面。

参考：

```text
deploy/nginx-admin.kanle.net.conf
```

关键点：

```text
/api/        → 127.0.0.1:4000
/uploads/    → backend/public/uploads/
/api/music/stream → 保留 Range
/            → 404
```

SSL 证书：

```text
/www/server/panel/vhost/cert/admin.kanle.net/fullchain.pem
/www/server/panel/vhost/cert/admin.kanle.net/privkey.pem
```

注意：

- 不要开启 HTTP/2，音乐流 Range 在 HTTP/2 下可能卡住
- 宝塔面板里不要重新保存 `admin.kanle.net` 站点，否则可能覆盖自定义反向代理
- 根路径 `/` 返回 404 是正常的，它只是 API 域名

验证：

```bash
curl -I https://admin.kanle.net/api/settings
curl -I https://admin.kanle.net/uploads/任意图片.jpg
```

预期：

```text
/api/settings    200
/uploads/...     200
/                404
```

---

## 6. DNS

最终建议：

```text
kanle.net        → EdgeOne 控制台给出的 CNAME/A 记录
admin.kanle.net  → 服务器公网 IP（A 记录）
```

不要删除 `admin.kanle.net`，否则 EdgeOne 前端会失去 API。

切换顺序：

1. 先保证 `admin.kanle.net/api/settings` 返回 200
2. 再让 EdgeOne 预览页有数据
3. 再绑定 `kanle.net` 自定义域名
4. 最后修改 DNSPod 的 `kanle.net` 记录
5. 保留旧 A 记录一段时间，方便回滚

---

## 7. 数据和媒体流

### 上传

前端调用：

```text
https://admin.kanle.net/api/upload
```

后端返回：

```text
/uploads/2026/12/xxxx.jpg
```

前端通过 `NEXT_PUBLIC_BACKEND_ORIGIN` 补成：

```text
https://admin.kanle.net/uploads/2026/12/xxxx.jpg
```

### 图片

前端 `getImageUrl()` 会处理：

- `/uploads/...` → 后端域名
- `/api/...` → 后端域名
- 外部图片 → 原地址或 CDN

### 豆瓣封面

后端返回绝对代理地址：

```text
https://admin.kanle.net/api/douban/proxy?url=...
```

不要让它变成 EdgeOne 域名下的 `/api/douban/proxy`，否则会 504。

### 音乐

音乐流接口：

```text
https://admin.kanle.net/api/music/stream
```

Nginx 必须保留：

```nginx
proxy_set_header Range $http_range;
proxy_set_header If-Range $http_if_range;
```

并保持 HTTP/1.1。

---

## 8. CORS 和 Cookie

当前后端支持多域名：

```dotenv
CLIENT_URL=https://kanle.net,https://kanle-dpjkavqxf4it.edgeone.cool
```

跨域时：

```dotenv
COOKIE_SAME_SITE=none
```

后端会返回：

```text
Access-Control-Allow-Origin: https://kanle.net
Access-Control-Allow-Credentials: true
Set-Cookie: visitorId=...; SameSite=None; Secure
```

注意：

- 如果换了新的 EdgeOne 预览域名，需要把它加入 `CLIENT_URL`
- 自定义域名 `https://kanle.net` 已在白名单中
- 浏览器可能限制第三方 Cookie，这只影响访客统计，不影响主要数据

---

## 9. 常见问题

### 页面能打开但没数据

F12 → Network → 看 `/api/settings` 请求地址。

错误：

```text
https://edgeone域名/api/settings
```

说明 `NEXT_PUBLIC_API_URL` 没有生效。

正确：

```text
https://admin.kanle.net/api/settings
```

### 504 Gateway Time-out

常见原因：

- `/api/douban/proxy` 被错误解析到 EdgeOne 域名
- 后端代理超时

检查：

```bash
curl -I "https://admin.kanle.net/api/douban/proxy?url=..."
```

应该是 200。

### 豆瓣 418

豆瓣图片有防盗链，不能直接引用 `img*.doubanio.com`，必须走：

```text
https://admin.kanle.net/api/douban/proxy?url=...
```

### 401 Unauthorized（EdgeOne 预览）

这是 EdgeOne 预览保护，不是应用错误。需要从控制台点「预览」获取带 `eo_token` 的完整链接。

### 图片不显示

检查：

- `NEXT_PUBLIC_BACKEND_ORIGIN` 是否为 `https://admin.kanle.net`
- `/uploads/` 是否 200
- Nginx `alias` 路径是否正确

### 后台登录后接口 401/403

检查：

- `CLIENT_URL` 是否包含当前前端域名
- 浏览器请求是否发到 `admin.kanle.net`
- 是否被 CORS 拦截
- 后端 `.env` 修改后是否 `pm2 restart --update-env`

---

## 10. 回滚

如果 EdgeOne 出现问题：

1. DNS 把 `kanle.net` 改回服务器 A 记录
2. 重新部署前端到服务器
3. 启动原来的 `kanle-frontend`
4. 后端 `admin.kanle.net` 保持不变

当前服务器上的前端 Node 进程已经停止，`.next` 和 `node_modules` 已删除。回滚需要重新上传构建产物或重新安装依赖。

因此建议：

- 保留 `kanle-frontend` 源码
- 保留旧 Nginx 配置
- 保留最近一份前端构建备份
- 观察 EdgeOne 稳定后再彻底清理

---

## 11. 安全检查

- `.env` 不进入 Git
- 数据库密码、JWT、DeepSeek Key 不进入前端
- 上传文件不放入前端仓库
- `database/kanle.sql` 只有表结构
- 后端接口域名 `admin.kanle.net` 使用 HTTPS
- Nginx 不开启 HTTP/2，避免音乐流卡住
- 宝塔面板不要覆盖 `admin.kanle.net` 自定义配置

---

## 12. 相关地址

```text
前端：https://kanle.net
后端：https://admin.kanle.net
API：https://admin.kanle.net/api
上传：https://admin.kanle.net/uploads
```

源码仓库：

```text
Gitee: https://gitee.com/ziln_cn/kanle-frontend
分支:  main（前端独立部署）
```

---

## 13. 上传自动压缩

后端上传接口现在会自动压缩：

- JPG / JPEG：最长边 2560，JPEG 质量约 82
- PNG：使用 pngquant 65–85 质量压缩
- MP4 / MOV / M4V：最长边 1280×720，H.264 CRF 28，AAC 128k，faststart
- GIF、WebP、音频不处理

如果压缩后体积没有变小，则保留原文件。

上传压缩代码：

```text
backend/src/services/media-compress.ts
```

服务器需要的命令：

```bash
ffmpeg
pngquant
```

本次已对历史上传文件执行压缩：

```text
压缩前：约 70 MB
压缩后：约 14 MB
```

原文件备份：

```text
/www/backup/uploads-before-compress-20261203.tar.gz
```

恢复：

```bash
cd /www/wwwroot/kanle/backend/public
tar -xzf /www/backup/uploads-before-compress-20261203.tar.gz
```

压缩后图片/视频 URL 不变，但 CDN 可能缓存旧文件。建议在 EdgeOne / 后端 CDN 刷新：

```text
/uploads/
/_next/image
```

否则部分访客短时间内还会看到旧的大图。

