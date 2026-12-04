# 常见故障排查

## API 404 / 502

检查顺序：

```bash
curl http://127.0.0.1:4000/api/health
curl https://api.example.com/api/health
```

- 本机 4000 正常、域名 502：Nginx 反代错误
- 域名返回 404：路径少了 `/api`
- EdgeOne 请求到自身域名：`NEXT_PUBLIC_API_URL` 还是相对 `/api`

正确：

```dotenv
NEXT_PUBLIC_API_URL=https://api.example.com/api
```

---

## CORS

浏览器报：

```text
No 'Access-Control-Allow-Origin' header
```

后端 `.env`：

```dotenv
CLIENT_URL=https://www.example.com
```

多个来源：

```dotenv
CLIENT_URL=https://www.example.com,https://preview.pages.dev
```

注意：

- 不要带路径
- 不要带末尾 `/`
- 改完重启后端
- EdgeOne 缓存可能导致旧响应，清 API 缓存或加时间戳测试

---

## 登录掉线 / cookie 不生效

前后端不同站点：

```dotenv
COOKIE_SAME_SITE=none
```

要求：

- 前后端都是 HTTPS
- 浏览器允许第三方 cookie
- 反向代理传递 `X-Forwarded-Proto`

同站部署可以删除该变量。

---

## 上传失败

### 413

Nginx：

```nginx
client_max_body_size 200m;
```

### 权限

```bash
chown -R <运行用户>:<运行用户> public/uploads
chmod -R 755 public/uploads
```

### 图片能上传但不能显示

检查：

- 后端 `PUBLIC_API_ORIGIN`
- Nginx `/uploads` 是否可访问
- 前端 `next.config.ts` 是否允许后端图片域名

---

## 视频不能播放

三种模式：

1. 直链：抖音/快手 CDN，可能被防盗链拦截
2. 本站代理：`/api/video/proxy?url=`
3. 第三方代理：`https://your-proxy/?url=`

排查：

```bash
curl -I "https://api.example.com/api/video/proxy?url=<编码后的视频地址>"
```

如果 403，检查来源站点防盗链、Referer、过期时间。

---

## 部署后页面没变化

按顺序查：

1. EdgeOne 最新部署 commit 是不是新提交
2. 构建是否成功
3. 是否清了缓存
4. 是否改了 `NEXT_PUBLIC_*` 但没重新构建

不要先怀疑代码。

---

## 数据库字段缺失

升级后报 `Unknown column`：

1. 先备份
2. 查看发布说明是否要求迁移
3. 按说明执行：

```bash
pnpm db:migrate
```

`db:migrate` 使用 `sequelize.sync({ alter: true })`，会改表结构，生产环境谨慎。

---

## 首页正常但后台 404

- EdgeOne 构建是否包含 `/admin` 路由
- 是否被 `output: export` 静态化
- 是否只部署了错误的 `out/` 目录

kanle 必须使用 Next.js SSR / 全栈模式。

---

## 音乐搜索不能滚动

这是桌面滚轮转发导致的历史问题。确认前端版本已包含：

```text
DesktopWheelBridge 排除 [data-modal]
```

以及音乐列表容器：

```text
overflow-y-auto overscroll-contain
```

如果仍复现，检查是否有其他全局 `wheel` 监听调用了 `preventDefault()`。
