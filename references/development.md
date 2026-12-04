# 本地开发

## 1. 依赖

- Node.js 20+
- pnpm 9+
- MySQL 8

---

## 2. 数据库

```sql
CREATE DATABASE moment_blog
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'kanle'@'localhost' IDENTIFIED BY 'dev-password';
GRANT ALL PRIVILEGES ON moment_blog.* TO 'kanle'@'localhost';
FLUSH PRIVILEGES;
```

---

## 3. 后端

```bash
cd backend
pnpm install
cp .env.example .env
```

`.env` 本地示例：

```dotenv
NODE_ENV=development
PORT=4000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=dev-password
DB_NAME=moment_blog

JWT_SECRET=local-dev-secret
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin123456
ADMIN_USERNAME=admin

CLIENT_URL=http://localhost:3003
REVALIDATE_SECRET=dev-revalidate
```

启动：

```bash
pnpm db:seed
pnpm dev
```

后端地址：

```text
http://localhost:4000/api
```

---

## 4. 前端

```bash
cd frontend
pnpm install
cp .env.example .env.local
```

`.env.local` 本地示例：

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:4000/api
BACKEND_URL=http://localhost:4000
NEXT_PUBLIC_SITE_URL=http://localhost:3003
NEXT_PUBLIC_REVALIDATE_SECRET=dev-revalidate
REVALIDATE_SECRET=dev-revalidate
```

启动：

```bash
pnpm dev
```

打开：

```text
http://localhost:3003
```

后台：

```text
http://localhost:3003/admin
```

---

## 5. 生产构建预览

```bash
pnpm build
pnpm start
```

后端：

```bash
pnpm build
pnpm start
```

---

## 6. 目录说明

### 后端

```text
backend/src/
├── index.ts              # Express 入口、CORS、路由挂载
├── models/               # Sequelize 模型
├── routes/               # API 路由
│   ├── auth.ts
│   ├── posts.ts
│   ├── comments.ts
│   ├── friends.ts
│   ├── douban.ts
│   ├── music.ts
│   ├── rss.ts
│   ├── settings.ts
│   └── ...
├── middleware/           # 鉴权、cookie、限流
├── music-sources/        # MusicFree 插件加载
├── services/             # 邮件、AI、解析
└── scripts/              # seed / migrate / 重置密码
```

### 前端

```text
frontend/src/
├── app/                  # Next.js App Router 页面
│   ├── page.tsx          # 首页动态
│   ├── articles/         # 文章
│   ├── moments/          # 动态详情
│   └── admin/            # 后台
├── components/           # 播放器、动态卡片、侧栏、编辑器
├── lib/                  # API、设置、工具
└── app/globals.css       # 全局样式
```

---

## 7. 常用命令

### 重置管理员密码

```bash
cd backend
node dist/scripts/reset-password.js
```

### 查看数据库

```bash
mysql -u kanle -p moment_blog
```

### 清理构建

```bash
rm -rf .next dist
```
