> [!IMPORTANT]
> **本项目不再在 GitHub 更新。**
>
> 最新代码仅维护于国内代码托管平台：
>
> - Gitee 前端：https://gitee.com/ziln_cn/kanle-frontend
> - Gitee 后端：https://gitee.com/ziln_cn/kanle
> - CNB 前端：https://cnb.cool/zilinnb/kanle-frontend
> - CNB 后端：https://cnb.cool/zilinnb/kanle-backend

# kanle backend

Express 5 + TypeScript + Sequelize + MySQL。

## 快速启动

```bash
pnpm install
cp .env.example .env
# 编辑 .env
pnpm build
pnpm db:seed
pnpm start
```

默认端口：`4000`。

## 目录

```text
src/
├── index.ts
├── models/
├── routes/
├── middleware/
├── music-sources/
├── services/
└── scripts/
public/uploads/     # 上传文件
```

> 本仓库不附带第三方 MusicFree 插件文件。部署后登录后台 → 音乐管理，上传或启用你自己的插件即可。

## 命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 开发模式 |
| `pnpm build` | 编译到 `dist/` |
| `pnpm start` | 生产启动 |
| `pnpm db:seed` | 建表 + 初始管理员 |
| `pnpm db:migrate` | Sequelize alter 迁移（先备份） |

完整部署、升级、Nginx、PM2 说明见根目录：

- [`DEPLOYMENT.md`](DEPLOYMENT.md)
- [`UPGRADE.md`](UPGRADE.md)
