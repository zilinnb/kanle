# kanle-frontend-edgeone

kanle 的前端独立部署镜像，用于把 Next.js 前端放到 **腾讯 EdgeOne Pages / Makers**，后端仍部署在自己的服务器上。

这是从主仓库 `kanle` 拆分出来的 **frontend-only** 仓库。主仓库仍然保留完整前后端源码。

## 架构

```text
用户浏览器
   │
   ├── 页面 / SSR / 静态资源 ──> EdgeOne Pages（kanle.net）
   │
   └── /api、/uploads、音视频 ──> 服务器（admin.kanle.net）
```

前端负责：

- 首页 / 归档 / 动态 / 文章 / 后台页面
- SSR、ISR、静态资源
- Next.js 图片优化

后端负责：

- REST API
- MySQL
- 登录鉴权
- 文件上传、图片/视频/音频存储
- 音乐代理
- 邮件通知

## EdgeOne 部署步骤

### 1. 在 EdgeOne 导入仓库

在 EdgeOne Makers / Pages 控制台选择：

```text
导入 Git 仓库
→ 选择本仓库
→ 框架：Next.js
→ 根目录：/
→ 构建命令：pnpm build
→ 输出目录：使用默认值，不要改成 out
```

> 本项目是动态 Next.js 应用，**不要设置 `output: "export"`**，也不要把输出目录改成 `out`。EdgeOne 的 Next.js 预设会处理 SSR / ISR。

### 2. 配置环境变量

复制 [`.env.example`](.env.example)，在 EdgeOne 项目设置里逐项配置：

| 变量 | 说明 | 示例 |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | 浏览器请求后端的完整地址 | `https://admin.kanle.net/api` |
| `NEXT_PUBLIC_BACKEND_ORIGIN` | 后端域名，用于 `/uploads` 媒体 | `https://admin.kanle.net` |
| `BACKEND_URL` | SSR / EdgeOne 服务端访问后端 | `https://admin.kanle.net` |
| `NEXT_PUBLIC_SITE_URL` | 前端最终域名 | `https://kanle.net` |
| `NEXT_PUBLIC_REVALIDATE_SECRET` | 与后端一致 | 随机字符串 |
| `REVALIDATE_SECRET` | 与后端一致 | 随机字符串 |

`NEXT_PUBLIC_*` 变量必须在 **构建时** 配置，修改后要重新部署。

### 3. 后端放行 EdgeOne 域名

后端 `.env`：

```dotenv
# 多个域名用英文逗号分隔
CLIENT_URL=https://kanle.net,https://kanle-dpehffzhb0b6b.edgeone.cool

# 跨域部署必须启用 SameSite=None; Secure
COOKIE_SAME_SITE=none
```

然后重启后端：

```bash
pm2 restart kanle-backend --update-env
```

后端会：

- 对 EdgeOne 域名返回 CORS 允许头
- 允许携带 `visitorId` cookie
- 继续支持原来的 `https://kanle.net`

### 4. 绑定自定义域名

最终结构：

```text
kanle.net          → EdgeOne 前端
admin.kanle.net    → 服务器后端（A 记录 175.178.109.65）
```

在 DNSPod / 域名服务商添加：

```text
admin.kanle.net    A      175.178.109.65
kanle.net          CNAME  使用 EdgeOne 控制台给出的 CNAME 目标
```

`kanle.net` 的 CNAME 目标请以 EdgeOne 控制台显示为准；如果服务商不支持根域名 CNAME，使用 EdgeOne 给出的 A 记录或 CNAME 扁平化方案。

切换顺序很重要：

1. 先添加 `admin.kanle.net` A 记录
2. 给 `admin.kanle.net` 签发 SSL 证书
3. 验证 `https://admin.kanle.net/api/settings` 正常
4. EdgeOne 环境变量改成 `https://admin.kanle.net`
5. 最后再把 `kanle.net` 切到 EdgeOne

不要在 `admin.kanle.net` 还没 HTTPS 时就切 `kanle.net`，否则前端和后端会一起不可用。

后台「站点设置 → 域名」保持：

```text
https://kanle.net
```


## 媒体和上传怎么工作

后端上传接口返回的是：

```text
/uploads/2026/12/xxxx.jpg
```

前端通过 `NEXT_PUBLIC_BACKEND_ORIGIN` 自动补成：

```text
https://admin.kanle.net/uploads/2026/12/xxxx.jpg
```

所以：

- 图片、视频、音频仍由服务器提供
- EdgeOne 只负责前端页面和 Next.js 图片优化
- 不需要把 uploads 搬到 EdgeOne

## 重要注意事项

1. **不要使用静态导出**
   项目包含 SSR、动态路由、后台、API 数据，必须使用 EdgeOne 的 Next.js 全栈/SSR 预设。

2. **后端必须是公网 HTTPS**
   EdgeOne 的 SSR 节点需要能访问 `BACKEND_URL`；不能用 `127.0.0.1`、`localhost` 或内网 IP。

3. **CORS 必须放行前端域名**
   否则登录、评论、上传、后台接口都会被浏览器拦截。

4. **Cookie**
   跨域时 `visitorId` 使用 `SameSite=None; Secure`。部分浏览器会限制第三方 Cookie，这只会影响访客统计，不影响评论/登录主体功能。

5. **重新构建**
   修改 `NEXT_PUBLIC_*` 环境变量后必须重新部署，不能只重启。

## 本地构建验证

```bash
pnpm install
pnpm build
```

本地默认仍可使用：

```dotenv
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_BACKEND_ORIGIN=
BACKEND_URL=http://127.0.0.1:4000
```

## 上游项目

完整前后端源码：`https://gitee.com/ziln_cn/kanle`

## License

MIT，见 [LICENSE](LICENSE)。
