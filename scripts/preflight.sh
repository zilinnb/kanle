#!/usr/bin/env bash
# kanle 部署前检查：只读，不修改系统
set -euo pipefail

echo "== kanle preflight =="
echo

section() { printf "\n-- %s --\n" "$1"; }

section "OS"
uname -a || true

section "Node / pnpm / pm2"
for cmd in node pnpm pm2; do
  if command -v "$cmd" >/dev/null 2>&1; then
    printf "%-6s %s\n" "$cmd" "$($cmd -v 2>/dev/null || $cmd --version 2>/dev/null)"
  else
    printf "%-6s MISSING\n" "$cmd"
  fi
done

section "MySQL client"
if command -v mysql >/dev/null 2>&1; then
  mysql --version
else
  echo "mysql client missing"
fi

section "Nginx"
if command -v nginx >/dev/null 2>&1; then
  nginx -v 2>&1 || true
else
  echo "nginx missing"
fi

section "Ports"
if command -v ss >/dev/null 2>&1; then
  ss -lntp 2>/dev/null | grep -E ':(3000|3003|4000|3306|80|443)\b' || true
fi

section "Questions"
cat <<'EOF'
请确认：
- 服务器可以访问外网（npm、GitHub/Gitee、后端 API）
- 安全组已放行 80/443
- 数据库密码不是示例密码
- JWT_SECRET 至少 32 位随机字符
- 管理员密码不是 123456
- 后端 public/uploads 可写
EOF
