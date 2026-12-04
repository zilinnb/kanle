# kanle AI 部署 Skill

给 AI 用的 kanle 部署包：包含 **SKILL.md、可直接粘贴的提示词、后端/EdgeOne/升级参考、环境变量模板、Nginx 模板和预检脚本**。

## 三种用法

### 1. 直接丢给任意 AI（最简单）

打开 [`PROMPT.md`](PROMPT.md)，复制整段提示词，连同 `kanle-open-source` 源码包一起发给 AI。

适合：

- ChatGPT
- Claude
- DeepSeek
- Codex
- Cursor / Trae
- 其他支持执行命令的 Agent

### 2. 安装为 DSH Skill

复制整个目录到：

```text
~/.dsh/skills/kanle-deploy/
```

目录结构：

```text
kanle-deploy/
├── SKILL.md
├── PROMPT.md
├── references/
├── templates/
└── scripts/
```

之后对 DSH 说：

```text
用 kanle-deploy 帮我部署
```

### 3. 作为团队交付文档

把 `SKILL.md` + `references/` 放进你的仓库，任何人拿到项目都能让 AI 按同一套流程部署。

---

## 文件说明

| 文件 | 用途 |
| --- | --- |
| `SKILL.md` | Skill 入口：部署顺序、安全规则、验证清单 |
| `PROMPT.md` | 复制给 AI 的完整提示词 |
| `references/backend.md` | 后端部署详细教程 |
| `references/edgeone.md` | EdgeOne 前端部署详细教程 |
| `references/upgrade.md` | 升级与回滚 |
| `references/development.md` | 本地开发 |
| `references/verification.md` | 上线验证 |
| `references/troubleshooting.md` | 常见故障 |
| `templates/backend.env.example` | 后端环境变量模板 |
| `templates/edgeone.env.example` | EdgeOne 环境变量模板 |
| `templates/nginx-api.conf` | Nginx 反向代理模板 |
| `scripts/preflight.sh` | 服务器部署前检查 |
| `scripts/verify.sh` | 部署后验证 |

---

## 推荐给 AI 的开场白

```text
请先读取 kanle-ai-deploy-skill/SKILL.md 和 references/ 下的文档。
然后按 PROMPT.md 的流程，先向我收集信息，不要直接执行。
```

---

## 注意

- `templates` 里没有真实密码、JWT、数据库地址
- `.env` 需要用户自己填写
- EdgeOne 的域名、项目、构建配置通常要在控制台操作
- 生产操作前先备份数据库和 `public/uploads`
