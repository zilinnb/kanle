# kanle 部署指南

本目录包含三套可直接照做的部署方案：

| 方案 | 适用场景 | 文档 |
| --- | --- | --- |
| Linux + 宝塔面板 | 已经熟悉宝塔，想用宝塔管理 Nginx/MySQL/SSL | [linux-bt.md](linux-bt.md) |
| Linux + 1Panel | 新服务器，想用 Docker Compose 一次拉起 MySQL/后端/前端/Caddy | [linux-1panel.md](linux-1panel.md) |
| Windows | 本机/Windows Server，注册为 Windows 服务 | [windows.md](windows.md) |

## 一、整体架构

```text
浏览器
  │
  ▼
Nginx / Caddy（80 / 443，负责 HTTPS）
  │
  ├── /            → Next.js 前端 127.0.0.1:3003
  ├── /api/*       → Express 后端 127.0.0.1:4000
  └── /uploads/*   → backend/public/uploads
                          │
                          ▼
                     MySQL 127.0.0.1:3306
```

端口约定：

| 服务 | 端口 | 是否对公网开放 |
| --- | --- | --- |
| MySQL | 3306 | 否，只监听本机 |
| 后端 Express | 4000 | 否，由 Nginx/Caddy 转发 |
| 前端 Next.js | 3003 | 否，由 Nginx/Caddy 转发 |
| Nginx/Caddy | 80 / 443 | 是 |

## 二、部署前准备

### 1. 域名

在域名服务商添加 A 记录：

```text
kanle.example.com → 服务器公网 IP
```

等 DNS 生效后再申请 SSL。

### 2. 部署包内容

建议把下面这些内容打包上传：

```text
kanle/
├─ backend/                 # 后端源码
├─ frontend/                # 前端源码
├─ database/
│  └─ kanle.sql             # 当前数据库备份
├─ uploads/                 # 当前上传文件（可选，也可直接覆盖 backend/public/uploads）
└─ plugins/                 # 音乐插件（可选，也可直接覆盖 backend/plugins）
```

当前本机可直接使用的数据库备份：

```text
kanle-local\app\kanle\database\kanle.sql
```

历史备份（排查问题用）：

```text
kanle-local\backups\kanle-after-music-avatar-fix-20261129-185029.sql
```

上传文件目录：

```text
kanle-local\app\kanle\backend\public\uploads
```

音乐插件目录：

```text
kanle-local\app\kanle\backend\plugins
```

### 3. 需要提前准备的密码/密钥

不要直接使用示例值：

```text
DB_PASSWORD          数据库密码
JWT_SECRET           至少 32 位随机字符串
REVALIDATE_SECRET    前后端一致的随机字符串
后台 admin 密码       如果不知道原密码，部署后重置
```

生成随机字符串：

```bash
openssl rand -hex 32
```

> 密码建议使用字母、数字、下划线，尽量避免 `$`、`#`、空格等字符；Docker Compose 和 shell 对这些字符有特殊含义，需要额外转义。

### 4. 环境版本

| 组件 | 推荐版本 |
| --- | --- |
| Node.js | 20.20.2 或 22 LTS |
| pnpm | 10.34.5 |
| MySQL | 8.0 / 8.4 |
| Next.js | 16.2.9（项目已锁定） |
| Nginx | 1.24+ |
| 内存 | 建议 2 GB 以上，Next 构建建议 2 GB + swap |

> 不要直接复制 Windows 的 `node_modules` 或 `.next` 到 Linux。Linux 上要重新 `pnpm install` 和 `pnpm build`，否则可能出现 `sharp` 等原生模块平台不匹配。

### 5. 音乐插件

把 `backend/plugins/*.js` 放好即可。当前项目使用的聚合插件名为：

```text
蓝克音乐
```

后台 → 音乐管理：

1. 音源选择“蓝克音乐”
2. 填歌单 ID 或歌曲 ID
3. 保存

如果更换插件，需要同时：

- 把新插件放进 `backend/plugins`
- 后台重新选择新音源并保存
- 重启后端

## 三、上线前必须修改的配置

### 后端 `.env`

```env
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=你的数据库密码
DB_NAME=kanle
JWT_SECRET=你的随机JWT密钥
CLIENT_URL=https://kanle.example.com
REVALIDATE_SECRET=你的随机重验证密钥
```

### 前端 `.env.production`

```env
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://127.0.0.1:4000
NEXT_PUBLIC_REVALIDATE_SECRET=与后端一致的REVALIDATE_SECRET
REVALIDATE_SECRET=与后端一致的REVALIDATE_SECRET
NEXT_PUBLIC_TWIKOO_ENV_ID=
NEXT_PUBLIC_SITE_URL=https://kanle.example.com
```

> `NEXT_PUBLIC_SITE_URL` 是构建时变量，换域名后必须重新 `pnpm build`。
>
> 后台“站点设置 → 域名”是运行时变量，可以随时改；但为了 canonical、RSS、默认头像等完全一致，建议两处都改。

### 数据库站点域名

导入数据库后执行：

```sql
UPDATE site_settings SET domain = 'https://kanle.example.com' LIMIT 1;
```

或登录后台“站点设置”里修改。

## 四、通用上线检查清单

- [ ] 域名 A 记录已生效
- [ ] MySQL 已创建 `kanle` 库和用户
- [ ] 数据库已导入，文章/用户/评论数量正常
- [ ] `backend/public/uploads` 已放入上传文件，权限可读
- [ ] `backend/plugins` 已放入音乐插件
- [ ] 后端 4000 端口正常
- [ ] 前端 3003 端口正常
- [ ] Nginx/Caddy 反向代理正常
- [ ] `/api/settings` 返回 JSON
- [ ] `/uploads/...` 图片能打开
- [ ] 后台能登录、能保存动态
- [ ] SSL 证书正常
- [ ] 只开放 22/80/443，不开放 3003/4000/3306
- [ ] 已配置数据库和上传目录备份

## 五、常见问题

| 现象 | 优先检查 |
| --- | --- |
| 502 Bad Gateway | 前端/后端进程是否启动；端口是否为 3003/4000 |
| 页面能开但 API 404 | Nginx `/api` 是否转发到 4000 |
| 图片 403/404 | `/uploads` alias 路径、目录权限 |
| 上传大文件失败 | `client_max_body_size 100m` |
| 保存动态 400 | 看浏览器 Network 的 Response；检查 `location` 等 JSON 字段 |
| 音乐显示无音乐 | 插件是否在 `backend/plugins`；后台音源是否选当前插件 |
| 视频黑屏 | 是否有外网访问；后端 `/api/video/proxy` 是否正常 |
| Next 构建 OOM | 增加 swap 或临时升配 |

## 六、目录参考

Linux 宝塔：

```text
/www/wwwroot/kanle
```

Linux 1Panel（Compose）：

```text
/opt/kanle
```

Windows：

```text
C:\Kanle
```
