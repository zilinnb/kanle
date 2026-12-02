# Windows 部署 kanle

适用于 Windows 10 / Windows 11 / Windows Server 2019+。

最终结构：

```text
C:\Kanle\
├─ app\kanle\              # 前后端项目
├─ database\kanle.sql      # 数据库备份
├─ mysql\
│  ├─ my.ini
│  └─ data\                # MySQL 数据目录
├─ service-host\           # Windows 服务宿主
│  ├─ KanleService.exe
│  ├─ backend.ini
│  └─ frontend.ini
├─ logs\
├─ uploads-backup\         # 可选
└─ start-kanle.cmd / stop-kanle.cmd / status-kanle.cmd
```

架构：

```text
浏览器
  │
  ├─ http://localhost/          （本机）
  └─ https://kanle.example.com  （公网，可选 Caddy/Cloudflare）
              │
              ▼
       前端 127.0.0.1:3003
              │
              ├─ /api/*     → 后端 127.0.0.1:4000
              └─ /uploads/* → backend\public\uploads
                                   │
                                   ▼
                              MySQL 127.0.0.1:3306
```

> Windows 不需要 Nginx。前端 Next.js 自带 `/api`、`/uploads` 的 rewrites；公网域名可以用 Caddy 或 Cloudflare 代理。

## 1. 安装 Node.js 和 pnpm

下载并安装 Node.js 22 LTS 或 24 LTS：

```text
https://nodejs.org/
```

安装时勾选 “Add to PATH”。

检查：

```powershell
node -v
npm -v
```

安装 pnpm：

```powershell
npm install -g pnpm@10.34.5
pnpm -v
```

如果没有 `pnpm` 命令，检查：

```powershell
npm config get prefix
```

把输出目录加入系统 PATH。

## 2. 安装 MySQL 8.4

### 2.1 安装 MySQL Server

下载 MySQL Community Server 8.4 MSI：

```text
https://dev.mysql.com/downloads/mysql/
```

安装类型选择 **Custom**，只安装 MySQL Server 即可，不需要 MySQL Workbench。

默认安装目录：

```text
C:\Program Files\MySQL\MySQL Server 8.4
```

### 2.2 创建目录

```powershell
New-Item -ItemType Directory -Force C:\Kanle\mysql\data
New-Item -ItemType Directory -Force C:\Kanle\logs
New-Item -ItemType Directory -Force C:\Kanle\app
New-Item -ItemType Directory -Force C:\Kanle\service-host
New-Item -ItemType Directory -Force C:\Kanle\database
```

### 2.3 创建 `my.ini`

新建：

```text
C:\Kanle\mysql\my.ini
```

内容：

```ini
[mysqld]
basedir=C:/Program Files/MySQL/MySQL Server 8.4
datadir=C:/Kanle/mysql/data
port=3306
bind-address=127.0.0.1
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
mysqlx=0
sql_mode=STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
log-error=C:/Kanle/mysql/error.log

[client]
port=3306
default-character-set=utf8mb4
```

### 2.4 初始化 MySQL

以管理员 PowerShell 执行：

```powershell
$base = "C:\Program Files\MySQL\MySQL Server 8.4"
$ini  = "C:\Kanle\mysql\my.ini"

& "$base\bin\mysqld.exe" --defaults-file="$ini" --initialize-insecure --console
```

> `--defaults-file` 必须放在前面。如果提示 data 目录不可用，确认 `C:\Kanle\mysql\data` 是空目录。

### 2.5 注册 Windows 服务

```powershell
& "$base\bin\mysqld.exe" --install KanleMySQL --defaults-file="$ini"
Start-Service KanleMySQL
Get-Service KanleMySQL
```

设置数据目录权限：

```powershell
icacls C:\Kanle /grant "SYSTEM:(OI)(CI)F" /T
```

### 2.6 设置 root 密码并创建数据库

```powershell
$mysql = "$base\bin\mysql.exe"

& $mysql --user=root --skip-password --host=127.0.0.1 `
  --execute="ALTER USER 'root'@'localhost' IDENTIFIED BY '你的root密码';"

& $mysql --user=root --password=你的root密码 --host=127.0.0.1 `
  --execute="
    CREATE DATABASE IF NOT EXISTS kanle
      CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    CREATE USER IF NOT EXISTS 'kanle'@'localhost' IDENTIFIED BY '你的数据库密码';
    CREATE USER IF NOT EXISTS 'kanle'@'127.0.0.1' IDENTIFIED BY '你的数据库密码';
    GRANT ALL PRIVILEGES ON kanle.* TO 'kanle'@'localhost';
    GRANT ALL PRIVILEGES ON kanle.* TO 'kanle'@'127.0.0.1';
    FLUSH PRIVILEGES;
  "
```

### 2.7 导入数据库

把 `kanle.sql` 放到：

```text
C:\Kanle\database\kanle.sql
```

导入（cmd 的重定向比 PowerShell 管道更稳）：

```powershell
cmd /c '"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" --user=kanle --password=你的数据库密码 --host=127.0.0.1 --default-character-set=utf8mb4 kanle < "C:\Kanle\database\kanle.sql"'
```

检查：

```powershell
& $mysql --user=kanle --password=你的数据库密码 --host=127.0.0.1 --database=kanle `
  --execute="SELECT COUNT(*) FROM posts; SELECT COUNT(*) FROM users;"
```

## 3. 配置项目

把项目解压到：

```text
C:\Kanle\app\kanle
```

结构：

```text
C:\Kanle\app\kanle\
├─ backend\
├─ frontend\
├─ deploy\
└─ docs\
```

### 3.1 后端 `.env`

编辑：

```text
C:\Kanle\app\kanle\backend\.env
```

```env
PORT=4000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kanle
DB_PASSWORD=你的数据库密码
DB_NAME=kanle
JWT_SECRET=请用随机长字符串
CLIENT_URL=http://localhost:3003
REVALIDATE_SECRET=请用随机字符串
```

如果以后绑定正式域名，把 `CLIENT_URL` 改成：

```env
CLIENT_URL=https://kanle.example.com
```

### 3.2 前端 `.env.production`

编辑：

```text
C:\Kanle\app\kanle\frontend\.env.production
```

```env
NEXT_PUBLIC_API_URL=/api
BACKEND_URL=http://127.0.0.1:4000
NEXT_PUBLIC_REVALIDATE_SECRET=与后端一致
REVALIDATE_SECRET=与后端一致
NEXT_PUBLIC_TWIKOO_ENV_ID=
NEXT_PUBLIC_SITE_URL=http://localhost:3003
```

正式域名：

```env
NEXT_PUBLIC_SITE_URL=https://kanle.example.com
```

> `NEXT_PUBLIC_SITE_URL` 是构建时变量，改完必须重新 `pnpm build`。

### 3.3 安装依赖和构建

后端：

```powershell
cd C:\Kanle\app\kanle\backend
pnpm install --frozen-lockfile
pnpm build

# 可选：减小体积
pnpm prune --prod
```

前端：

```powershell
cd C:\Kanle\app\kanle\frontend
pnpm install --frozen-lockfile
pnpm build
```

构建成功后确认：

```powershell
Test-Path .next\standalone\server.js
Test-Path .next\standalone\.next\static
Test-Path .next\standalone\public
```

## 4. 注册 Windows 服务

项目里的 `deploy\windows\KanleService.exe` 是一个轻量 Windows 服务宿主，会把 Node 作为子进程启动，并在停止服务时结束整个进程树。

把下面文件复制到：

```text
C:\Kanle\service-host\
```

```text
deploy\windows\KanleService.exe   → C:\Kanle\service-host\KanleService.exe
deploy\windows\backend.ini.sample → C:\Kanle\service-host\backend.ini
deploy\windows\frontend.ini.sample → C:\Kanle\service-host\frontend.ini
```

然后按下面内容修改两个 `.ini` 文件。

### 4.1 `backend.ini`

```ini
command=C:\Program Files\nodejs\node.exe
arguments=dist/index.js
workingdir=C:\Kanle\app\kanle\backend
env.NODE_ENV=production
stdout=C:\Kanle\logs\backend-service.out.log
stderr=C:\Kanle\logs\backend-service.err.log
servicelog=C:\Kanle\logs\backend-service.log
```

### 4.2 `frontend.ini`

```ini
command=C:\Program Files\nodejs\node.exe
arguments=.next/standalone/server.js
workingdir=C:\Kanle\app\kanle\frontend
env.NODE_ENV=production
env.PORT=3003
env.HOSTNAME=127.0.0.1
stdout=C:\Kanle\logs\frontend-service.out.log
stderr=C:\Kanle\logs\frontend-service.err.log
servicelog=C:\Kanle\logs\frontend-service.log
```

### 4.3 安装服务

以管理员 PowerShell 执行：

```powershell
$exe = "C:\Kanle\service-host\KanleService.exe"
$backendCfg  = "C:\Kanle\service-host\backend.ini"
$frontendCfg = "C:\Kanle\service-host\frontend.ini"

$backendBin  = "`"$exe`" --service-name KanleBackend --config `"$backendCfg`""
$frontendBin = "`"$exe`" --service-name KanleFrontend --config `"$frontendCfg`""

New-Service -Name KanleBackend `
  -BinaryPathName $backendBin `
  -DisplayName "Kanle Backend (Node/Express)" `
  -StartupType Automatic

New-Service -Name KanleFrontend `
  -BinaryPathName $frontendBin `
  -DisplayName "Kanle Frontend (Next.js)" `
  -StartupType Automatic

sc.exe description KanleBackend "kanle backend API"
sc.exe description KanleFrontend "kanle Next.js frontend"

sc.exe config KanleBackend depend= KanleMySQL
sc.exe config KanleFrontend depend= KanleMySQL

sc.exe failure KanleBackend reset= 86400 actions= restart/5000/restart/10000/restart/30000
sc.exe failure KanleFrontend reset= 86400 actions= restart/5000/restart/10000/restart/30000

Start-Service KanleBackend
Start-Service KanleFrontend

Get-Service KanleMySQL,KanleBackend,KanleFrontend
```

检查端口：

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3306,4000,3003 |
  Select-Object LocalAddress,LocalPort,OwningProcess
```

检查日志：

```powershell
Get-Content C:\Kanle\logs\backend-service.log -Tail 30
Get-Content C:\Kanle\logs\frontend-service.log -Tail 30
```

> 如果服务启动失败，先看 `C:\Kanle\logs\backend-service.err.log` 和服务日志；常见原因是 Node 路径、工作目录、端口占用。

### 4.4 如果没有 `KanleService.exe`

项目源码在：

```text
deploy\windows\KanleService.cs
```

在 Windows 上编译：

```powershell
cd C:\Kanle\service-host
& "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" `
  /target:exe /out:KanleService.exe `
  /r:System.ServiceProcess.dll `
  KanleService.cs
```

## 5. 配置 80 端口访问

如果只想用 `http://localhost:3003`，可以跳过本节。

把 80 转发到 3003：

```powershell
netsh interface portproxy add v4tov4 `
  listenaddress=0.0.0.0 listenport=80 `
  connectaddress=127.0.0.1 connectport=3003
```

确认 IP Helper 服务自动启动：

```powershell
Get-Service iphlpsvc
Set-Service iphlpsvc -StartupType Automatic
Start-Service iphlpsvc
```

防火墙放行：

```powershell
New-NetFirewallRule -DisplayName "kanle HTTP 80" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow
```

访问：

```text
http://localhost/
```

> 如果 80 被 IIS、Skype 或其他程序占用，先停止占用程序。

## 6. 正式域名和 HTTPS（可选）

### 方案 A：Caddy（推荐，自动证书）

1. 下载 Windows 版 Caddy：

```text
https://caddyserver.com/download
```

2. 创建 `C:\Kanle\Caddyfile`：

```caddyfile
kanle.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3003
}
```

3. 先删除 80 端口代理，避免冲突：

```powershell
netsh interface portproxy delete v4tov4 listenport=80 listenaddress=0.0.0.0
```

4. 运行：

```powershell
cd C:\Kanle
.\caddy.exe run --config C:\Kanle\Caddyfile
```

首次运行会自动申请 Let's Encrypt 证书。需要：

- 域名 A 记录指向本机公网 IP
- 路由器/防火墙放行 80、443
- 80/443 没有被 IIS 等占用

5. 用任务计划程序或 NSSM 把 Caddy 注册为开机启动服务。

### 方案 B：Cloudflare 代理

1. 域名 NS 接入 Cloudflare
2. 添加 A 记录指向服务器 IP，开启橙色云朵
3. SSL/TLS 模式选择 **Full** 或 **Full (strict)**
4. 源站继续使用 80 端口的 portproxy
5. 后端 `.env` 和前端 `.env.production` 的域名改成 `https://kanle.example.com`
6. 重新 `pnpm build` 前端

### 方案 C：只在本机使用

不配置域名和 SSL，直接访问：

```text
http://localhost:3003/
```

## 7. 验证

```powershell
Get-Service KanleMySQL,KanleBackend,KanleFrontend

Invoke-WebRequest http://127.0.0.1:4000/api/settings -UseBasicParsing
Invoke-WebRequest http://127.0.0.1:3003/ -UseBasicParsing
Invoke-WebRequest http://localhost/ -UseBasicParsing

Get-NetTCPConnection -State Listen -LocalPort 3306,4000,3003
```

浏览器打开：

```text
http://localhost/
http://localhost/admin/login
```

管理员账号：`admin`，密码为原数据库密码。

如果绑定正式域名，登录后台 → 站点设置 → 域名，改成：

```text
https://kanle.example.com
```

如果忘记密码：

```powershell
cd C:\Kanle\app\kanle\backend
$env:ADMIN_EMAIL="原管理员邮箱"
$env:ADMIN_PASSWORD="新密码"
node dist\scripts\reset-password.js
```

如果后端已经 `pnpm prune --prod`，仍可直接运行 `dist\scripts\reset-password.js`。

## 8. 备份

数据库：

```powershell
$dump = "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqldump.exe"
& $dump --user=kanle --password=你的数据库密码 --host=127.0.0.1 `
  --single-transaction --default-character-set=utf8mb4 kanle `
  > C:\Kanle\backups\kanle-$(Get-Date -Format yyyyMMdd).sql
```

上传文件和插件：

```powershell
Compress-Archive -Path C:\Kanle\app\kanle\backend\public\uploads `
  -DestinationPath C:\Kanle\backups\uploads-$(Get-Date -Format yyyyMMdd).zip

Compress-Archive -Path C:\Kanle\app\kanle\backend\plugins `
  -DestinationPath C:\Kanle\backups\plugins-$(Get-Date -Format yyyyMMdd).zip
```

## 9. 更新

```powershell
# 1. 备份数据库和 uploads

# 2. 停止服务
Stop-Service KanleFrontend,KanleBackend

# 3. 替换代码（保留 .env、uploads、plugins）

# 4. 构建
cd C:\Kanle\app\kanle\backend
pnpm install --frozen-lockfile
pnpm build

cd ..\frontend
pnpm install --frozen-lockfile
pnpm build

# 5. 启动
Start-Service KanleBackend,KanleFrontend
```

## 10. 常见问题

### 服务启动后 3003/4000 没有监听

```powershell
Get-Content C:\Kanle\logs\backend-service.err.log -Tail 50
Get-Content C:\Kanle\logs\backend-service.log -Tail 50
Get-Content C:\Kanle\logs\frontend-service.err.log -Tail 50
```

常见原因：

- Node 路径不对
- `workingdir` 写错
- 端口被占用
- `.env` 或数据库连接失败

### MySQL 服务启动失败

```powershell
Get-Content C:\Kanle\mysql\error.log -Tail 50
```

检查 `my.ini` 的 `basedir`、`datadir` 是否存在，路径中不要有多余引号。

### 80 端口打不开

```powershell
netsh interface portproxy show v4tov4
Get-NetTCPConnection -State Listen -LocalPort 80
```

确认 80 没有被 IIS 等程序占用，`iphlpsvc` 正在运行。

### 上传图片 404

检查：

```powershell
Test-Path C:\Kanle\app\kanle\backend\public\uploads
```

前端 Next.js 会把 `/uploads` 转发到后端，后端静态目录必须是：

```text
C:\Kanle\app\kanle\backend\public\uploads
```

### 保存动态 400

F12 → Network → `posts/...` → Response，查看具体字段错误。常见是旧数据的 `location` 不是对象。

### 音乐没有声音

1. 确认 `backend\plugins` 有当前音源插件
2. 后台 → 音乐管理 → 重新选择音源并保存
3. 某些平台曲目会 403/404，播放器会自动跳到下一首
4. 浏览器禁止自动播放时，第一次点击页面后才会开始播放
