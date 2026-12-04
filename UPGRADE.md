# 升级与回滚

前后端独立升级。升级前先备份。

---

## 1. 升级前备份

### 数据库

```bash
cd /www/wwwroot/kanle/backend

mysqldump -u kanle -p \
  --single-transaction \
  --routines \
  --triggers \
  moment_blog > backup-$(date +%F-%H%M).sql
```

### 上传文件

```bash
tar -czf uploads-$(date +%F).tar.gz public/uploads
```

### 环境变量

```bash
cp .env .env.backup-$(date +%F)
```

把 `.env` 单独保存，不要提交到 Git。

---

## 2. 后端升级

### 2.1 拉代码

```bash
cd /www/wwwroot/kanle/backend

# Git 部署
git fetch --all
git checkout main
git pull

# 或者：解压新版本覆盖，但不要覆盖 .env 和 public/uploads
```

### 2.2 安装依赖并构建

```bash
pnpm install --frozen-lockfile
pnpm build
```

### 2.3 数据库更新

大多数版本只需要执行：

```bash
pnpm db:seed
```

它负责：

- 创建新增的表
- 创建缺失的管理员
- 不会清空数据

如果本次发布说明写了“数据库结构变更”，再执行：

```bash
# 会使用 Sequelize alter 修改表结构，请务必先备份
pnpm db:migrate
```

> `db:migrate` 使用 `sync({ alter: true })`，可能改动列/索引。生产环境执行前必须备份。

### 2.4 重启

```bash
pm2 restart kanle-backend --update-env
pm2 save
```

验证：

```bash
curl http://127.0.0.1:4000/api/health
pm2 logs kanle-backend --lines 50
```

---

## 3. 前端升级

### 3.1 推送代码

```bash
cd frontend
git pull
git push origin main
```

EdgeOne 会自动构建；也可以手动点一次“构建部署”。

### 3.2 环境变量变化

如果 `NEXT_PUBLIC_API_URL`、`NEXT_PUBLIC_SITE_URL` 等有变化：

1. 在 EdgeOne 环境变量更新
2. 重新构建部署
3. 清理缓存

`NEXT_PUBLIC_*` 是构建时变量，不重建不会生效。

### 3.3 验证

```text
- 首页能打开
- /admin 能登录
- 动态 / 文章能加载
- 上传、评论、点赞正常
```

---

## 4. 回滚

### 后端

```bash
cd /www/wwwroot/kanle/backend

git log --oneline -5
git checkout <上一个稳定提交>
pnpm install --frozen-lockfile
pnpm build
pm2 restart kanle-backend --update-env
```

如果新版本改过数据库结构：

```bash
mysql -u kanle -p moment_blog < backup-2026-xx-xx.sql
```

### 前端

EdgeOne 控制台：

```text
部署记录 → 选择上一个稳定部署 → 回滚
```

或者：

```bash
git revert <提交>
git push
```

---

## 5. 不停机升级（可选）

后端单实例时，PM2 reload 会有极短中断；要完全零停机可以：

```bash
pm2 start ecosystem.config.js -i 2
pm2 reload kanle-backend
```

注意：

- 多实例需要保证上传目录共享（本机目录即可）
- 定时任务 / 内存缓存需要确认不会重复执行
- 小站点单实例 + 几秒重启通常足够

---

## 6. 升级检查表

- [ ] 已备份数据库
- [ ] 已备份 `public/uploads`
- [ ] 已备份 `.env`
- [ ] 后端 `pnpm install && pnpm build` 成功
- [ ] 已按发布说明执行数据库迁移
- [ ] `pm2 restart` 后 `/api/health` 正常
- [ ] 前端 EdgeOne 构建成功
- [ ] 已清理 CDN 缓存
- [ ] 首页、后台、上传、评论验证通过
