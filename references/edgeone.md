# EdgeOne 前端部署教程

本项目前端是 **Next.js 16 App Router**，包含 SSR、动态路由、后台、评论等，不能使用 `output: "export"` 纯静态导出。

推荐使用腾讯云 **EdgeOne Pages / Makers** 导入 Git 仓库。

---

## 1. 准备前端仓库

把本包的 `frontend/` 作为仓库根目录，不要在外面再套一层 `frontend/`：

```text
repo/
├── package.json
├── next.config.ts
├── postcss.config.mjs
├── src/
├── public/
└── .env.example
```

推送到 GitHub / Gitee / GitLab 均可。

---

## 2. EdgeOne 新建项目

1. 登录 EdgeOne 控制台
2. 进入 **Pages / Makers**
3. 新建项目 → 导入 Git 仓库
4. 选择前端仓库和分支（例如 `main`）
5. 框架选择 **Next.js**
6. 根目录：`/`
7. 安装命令：`pnpm install --frozen-lockfile`
8. 构建命令：`pnpm build`
9. Node.js 版本：`20` 或更高
10. 输出目录：保持默认（不要填 `out`）

> 每次推送到该分支，EdgeOne 会自动重新构建部署。实际构建分支以控制台为准。

---

## 3. 配置环境变量

在 EdgeOne 项目：

```text
项目设置 → 环境变量
```

添加：

```dotenv
NEXT_PUBLIC_API_URL=https://api.example.com/api
BACKEND_URL=https://api.example.com
NEXT_PUBLIC_SITE_URL=https://www.example.com

NEXT_PUBLIC_REVALIDATE_SECRET=与后端一致的随机字符串
REVALIDATE_SECRET=与后端一致的随机字符串
```

说明：

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | 必须填后端完整 API 地址，含 `/api` |
| `BACKEND_URL` | 后端 Origin，用于 SSR 和 rewrites |
| `NEXT_PUBLIC_SITE_URL` | 前端正式域名 |
| `NEXT_PUBLIC_REVALIDATE_SECRET` | 可公开的刷新密钥，与后端一致 |
| `REVALIDATE_SECRET` | 服务端刷新密钥，与后端一致 |

`NEXT_PUBLIC_*` 是**构建时变量**，修改后必须重新部署才生效。

---

## 4. 绑定域名

在 EdgeOne 控制台：

```text
域名管理 → 添加域名
```

按提示配置 CNAME / TXT / AAAA 记录。

建议：

```text
www.example.com   → EdgeOne
example.com       → 301 到 www.example.com
```

开启 HTTPS 证书。

---

## 5. 后端允许前端域名

回到后端 `.env`：

```dotenv
CLIENT_URL=https://www.example.com
```

如果同时使用 EdgeOne 预览域名：

```dotenv
CLIENT_URL=https://www.example.com,https://your-project.pages.dev
```

修改后重启后端：

```bash
pm2 restart kanle-backend --update-env
```

---

## 6. 构建缓存与刷新

- Next.js 静态资源带 hash，可长期缓存
- 部署后建议清理一次 EdgeOne 缓存：

```text
缓存管理 → 清除缓存 → 全站 /
```

如果只改了 HTML/SSR 页面，至少清理：

```text
/
/admin
/articles/
/moments/
```

---

## 7. 验证

部署完成后依次检查：

```text
1. 首页正常打开
2. /admin 能登录
3. 动态列表能加载（说明 API 地址正确）
4. 上传图片/视频成功（说明 /uploads 和 Nginx 正确）
5. 发布动态、评论、点赞正常（说明 CORS 和 cookie 正确）
```

浏览器控制台如果出现：

```text
Access to fetch at 'https://api.example.com/api/...' from origin 'https://www.example.com'
has been blocked by CORS policy
```

就是后端 `CLIENT_URL` 没加当前前端域名。

---

## 8. 常见问题

### API 返回 404 / 502

- `NEXT_PUBLIC_API_URL` 是否写成了 `https://api.example.com`（少了 `/api`）
- 后端 Nginx 是否正确代理到 `127.0.0.1:4000`
- `curl https://api.example.com/api/health` 是否正常

### 修改环境变量后没生效

`NEXT_PUBLIC_*` 在构建时注入，必须在 EdgeOne 重新构建部署。

### 登录成功但刷新后掉登录

- 后端 `COOKIE_SAME_SITE=none`
- 必须 HTTPS
- 前端和后端不能一个是 HTTP

### 上传大文件失败

- 后端 Nginx `client_max_body_size`
- EdgeOne 请求体大小限制（如使用 EdgeOne 代理上传）
- 建议大文件直接上传到后端域名，不经过前端域名

### 视频代理

后端 `.env`：

```dotenv
PUBLIC_API_ORIGIN=https://api.example.com
```

前端设置页可选择直链 / 本站代理 / 第三方代理。
