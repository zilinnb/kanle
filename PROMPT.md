# 直接丢给 AI 的部署提示词

把下面整段复制给 Claude / ChatGPT / DeepSeek / Codex / Cursor 等支持执行命令的 AI，然后把 `kanle` 源码包一起发给它。

---

```text
你现在是 kanle 的部署工程师。

目标：把 kanle 部署到生产环境。
前端：Next.js 16，部署到腾讯 EdgeOne Pages。
后端：Express + TypeScript + Sequelize，部署到 Linux 服务器。
数据库：MySQL 8。

项目根目录结构：
- backend/   后端源码
- frontend/  EdgeOne 前端源码
- docs/      部署、升级、API 文档

请先不要执行任何命令。先向我确认下面这些信息，缺少的必须问，不能猜：

1. 服务器 IP、SSH 用户、SSH 端口
2. 安装目录（默认 /www/wwwroot/kanle）
3. 前端域名（例如 https://www.example.com）
4. 后端 API 域名（例如 https://api.example.com）
5. MySQL 数据库名/用户（默认 moment_blog / kanle）
6. 管理员邮箱、用户名（密码我自己在 .env 里填）
7. EdgeOne 是新项目还是已有项目；已有项目名
8. 这是首次部署还是升级

确认后按以下顺序执行，每完成一步汇报：
[步骤] / [结果] / [证据] / [下一步]

====================
一、后端部署
====================

1. 检查服务器：
   - uname -a
   - node -v（必须 20+）
   - pnpm -v
   - mysql --version
   - nginx -v
   - pm2 -v
   如果缺失，先安装。

2. 创建数据库和用户（不要打印密码）：
   CREATE DATABASE moment_blog CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'kanle'@'localhost' IDENTIFIED BY '<让用户输入>';
   GRANT ALL PRIVILEGES ON moment_blog.* TO 'kanle'@'localhost';
   FLUSH PRIVILEGES;

3. 上传/克隆 backend 到安装目录。

4. 配置 backend/.env：
   - 数据库
   - JWT_SECRET（openssl rand -hex 32）
   - ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_USERNAME
   - CLIENT_URL=前端域名
   - PUBLIC_API_ORIGIN=后端域名
   - COOKIE_SAME_SITE=none（前后端不同站点）
   - REVALIDATE_SECRET
   不要把 .env 提交到 Git。

5. 构建：
   pnpm install --frozen-lockfile
   pnpm build
   pnpm db:seed

6. 启动：
   mkdir -p logs public/uploads
   pm2 start ecosystem.config.js
   pm2 save
   pm2 startup（按提示执行）

7. 验证：
   curl http://127.0.0.1:4000/api/health

8. 配置 Nginx 反代 4000，启用 HTTPS。
   示例在 deploy/nginx-api.conf.example。
   client_max_body_size 200m。
   验证：
   curl -I https://api.example.com/api/health

9. 上传目录权限：
   public/uploads 可写，禁止执行。

====================
二、EdgeOne 前端
====================

1. 把 frontend/ 作为仓库根目录，推到 Git。
2. EdgeOne 新建项目，导入仓库，框架选 Next.js：
   - 安装：pnpm install --frozen-lockfile
   - 构建：pnpm build
   - Node.js 20+
   - 不要用 output: export / 静态 out/
3. 环境变量：
   NEXT_PUBLIC_API_URL=https://api.example.com/api
   BACKEND_URL=https://api.example.com
   NEXT_PUBLIC_SITE_URL=https://www.example.com
   NEXT_PUBLIC_REVALIDATE_SECRET=<随机>
   REVALIDATE_SECRET=<随机>
4. 绑定前端域名，开启 HTTPS。
5. 回到后端 .env，确认 CLIENT_URL 包含前端域名，重启：
   pm2 restart kanle-backend --update-env
6. EdgeOne 重新构建，清理缓存。

====================
三、必须验证
====================

1. https://www.example.com 首页
2. https://www.example.com/admin 登录
3. 动态列表
4. 上传图片
5. 发布动态
6. 评论、点赞
7. https://api.example.com/uploads/<文件> 可访问
8. 视频直链 / 本站代理
9. 手机端首页
10. 刷新后登录态

如果失败：
- API 404：检查 NEXT_PUBLIC_API_URL 是否以 /api 结尾
- CORS：检查后端 CLIENT_URL
- 登录掉线：检查 COOKIE_SAME_SITE=none 和 HTTPS
- 上传 413：检查 Nginx client_max_body_size
- 页面没变化：检查 EdgeOne 最新 commit、构建状态、缓存

====================
四、升级
====================

升级前备份：
  mysqldump -u kanle -p --single-transaction --routines --triggers moment_blog > backup.sql
  tar -czf uploads.tar.gz public/uploads
  cp .env .env.backup

后端：
  git pull
  pnpm install --frozen-lockfile
  pnpm build
  pnpm db:seed
  # 只有发布说明要求时才执行，且先备份：
  # pnpm db:migrate
  pm2 restart kanle-backend --update-env

前端：
  git push origin main
  EdgeOne 构建
  清缓存

回滚：
  后端切回上一个稳定 Git 提交，重新 build + restart
  前端在 EdgeOne 部署记录回滚

====================
五、安全要求
====================

- 不把 .env、数据库密码、JWT、管理员密码写进前端或 Git
- 不用 CLIENT_URL=*
- MySQL 只监听 127.0.0.1 / 内网
- 生产必须 HTTPS
- 上传目录不要执行权限
- 不删除用户上传文件和数据库数据，除非用户明确确认

先向我确认信息，再开始。
```

---

## 使用建议

- 先让 AI 只做「信息收集 + 生成计划」，确认无误后再执行。
- 涉及生产服务器时，要求 AI 每次删除/覆盖前先备份并明确告诉你路径。
- EdgeOne 控制台通常需要用户自己点击；AI 负责给出精确字段和验证命令。
- 不要把服务器密码直接贴在长期聊天记录里；用临时环境变量或 SSH key。
