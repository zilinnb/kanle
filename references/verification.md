# 部署验证

每一步都要有证据，不要只看浏览器截图。

---

## 1. 后端健康

```bash
curl -i http://127.0.0.1:4000/api/health
curl -i https://api.example.com/api/health
```

期望 HTTP 200。

---

## 2. 后端设置接口

```bash
curl -s https://api.example.com/api/settings | head -c 500
```

返回 JSON，不是 HTML 404。

---

## 3. 数据库

```bash
mysql -u kanle -p -e "USE moment_blog; SHOW TABLES;"
```

至少应有：

```text
users
posts
comments
likes
site_settings
friend_links
```

---

## 4. PM2

```bash
pm2 status
pm2 logs kanle-backend --lines 30
```

`status` 必须是 `online`，日志没有循环报错。

---

## 5. Nginx

```bash
nginx -t
curl -I https://api.example.com/uploads/
```

上传目录至少返回 403/404 而不是 502。

---

## 6. 前端

```bash
curl -I https://www.example.com
```

期望 200。

浏览器验证：

1. 首页动态
2. 文章详情
3. 图片/视频
4. 移动端
5. 深色模式

---

## 7. 后台登录

访问：

```text
https://www.example.com/admin
```

用 `.env` 中 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 登录。

如果登录失败：

- 确认 `pnpm db:seed` 已执行
- 确认后端 CORS 包含前端域名
- 检查 `/api/auth/login` 的响应
- 必要时重置密码

---

## 8. 上传

后台发一条带图片的动态。

然后检查：

```bash
curl -I https://api.example.com/uploads/<文件名>
```

必须 200。

---

## 9. 评论 / 点赞

- 发一条动态
- 用另一个浏览器/无痕窗口评论
- 点赞
- 刷新页面，数据仍在

---

## 10. 视频

- 使用直链模式测试
- 切换本站代理测试
- 拖动进度条，松手后进度不应回到 0
- 打开视频预览，检查自动播放

---

## 11. 登录态

- 登录后台
- 刷新页面
- 直接访问 `/admin`
- 关闭浏览器再打开

如果掉登录，检查：

```dotenv
COOKIE_SAME_SITE=none
```

以及前后端是否都 HTTPS。

---

## 12. EdgeOne 部署确认

在 EdgeOne 控制台确认：

- 最新部署 commit 是这次提交
- 构建状态成功
- 域名绑定正确
- 缓存已清理

如果页面没变化，先查这三项，不要重复改代码。
