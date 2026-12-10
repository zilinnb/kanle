# kanle 朋友圈博客 · 前端

一个微信朋友圈风格的博客前端，支持动态、长文章、归档、评论、音乐、地图位置、四季背景等能力。

- 在线演示：<https://kanle.net>
- Gitee 仓库：<https://gitee.com/ziln_cn/kanle-frontend>
- GitHub 镜像：<https://github.com/zilinnb/kanle-frontend>
- 后端仓库：<https://gitee.com/ziln_cn/kanle>

## 功能

- 朋友圈式动态流，支持文字、图片、视频、音乐、链接卡片、豆瓣书影
- 长文章阅读、目录、AI 概括、评论与回复
- 首页 / 归档双时间线，支持滚动位置记忆
- 微信风格评论、点赞、表情、邮件通知
- 背景音乐、歌词、播放器
- 高德地图选点，支持点击地图与自定义定位针
- 四季桌面背景、下雪/落叶动效
- 深色模式、移动端适配
- 完整管理后台：动态、文章、广告、评论、友链、RSS、音乐、存储、网站设置

## 技术栈

- Next.js 16（App Router）
- React 19
- TypeScript
- Tailwind CSS 4
- Zustand
- Tiptap 富文本编辑器
- ECharts
- 高德地图 JS API

## 本地开发

环境要求：Node.js 20+、pnpm。

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

默认访问：<http://localhost:3000>

请先启动 kanle 后端（默认 `http://localhost:4000`），并确保 `.env.local` 里的后端地址正确。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | 浏览器请求的后端完整 API 地址，必须包含 `/api` |
| `NEXT_PUBLIC_BACKEND_ORIGIN` | 后端站点 Origin，用于补全 `/uploads/...` 地址 |
| `BACKEND_URL` | Next.js 服务端 SSR 和 rewrites 使用的后端地址 |
| `NEXT_PUBLIC_SITE_URL` | 前端正式访问域名 |
| `NEXT_PUBLIC_REVALIDATE_SECRET` | 可公开的刷新密钥，与后端一致 |
| `REVALIDATE_SECRET` | 服务端刷新密钥，与后端一致 |
| `NEXT_PUBLIC_TWIKOO_ENV_ID` | 可选：Twikoo 评论环境 ID |

> `NEXT_PUBLIC_*` 变量在构建时注入，修改后需要重新构建部署。

## 构建

```bash
pnpm build
```

构建产物：

```text
.next/standalone/
```

`postbuild` 会自动把 `.next/static` 和 `public` 复制到 standalone 目录。

本地运行生产构建：

```bash
node .next/standalone/server.js
```

或使用：

```bash
pnpm start
```

## 部署

推荐部署方式：

- 前端：腾讯云 EdgeOne Pages，导入 Gitee 仓库并配置环境变量
- 后端：Node.js + Express + MySQL + PM2 + Nginx

详细说明见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

## 目录结构

```text
src/
├── app/                 # App Router 页面与布局
│   ├── (feed)/          # 首页 / 归档共享布局（封面与顶栏常驻）
│   ├── articles/        # 文章详情
│   ├── moments/         # 动态详情
│   └── admin/           # 管理后台
├── components/          # 通用组件
├── lib/                 # 请求、状态、工具函数
└── app/globals.css      # 全局样式与动效
```

## 说明

- 本项目后端为独立 Express 服务，前端不包含数据库逻辑。
- 管理后台入口：`/admin`
- 首次部署请先初始化后端数据库并创建管理员账号。
- 上传文件、音乐、地图 Key 等均在后端或后台中配置。

## License

[MIT](./LICENSE)
