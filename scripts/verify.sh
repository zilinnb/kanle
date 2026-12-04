#!/usr/bin/env bash
# 部署后验证：需要先设置 API_ORIGIN，例如：
#   API_ORIGIN=https://api.example.com FRONTEND_ORIGIN=https://www.example.com ./verify.sh
set -u

API_ORIGIN="${API_ORIGIN:-}"
FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-}"

if [ -z "$API_ORIGIN" ]; then
  echo "请设置 API_ORIGIN，例如 https://api.example.com"
  exit 1
fi

section() { printf "\n== %s ==\n" "$1"; }

section "Backend health"
curl -fsS "$API_ORIGIN/api/health" || echo "FAIL health"

section "Backend settings"
curl -fsS "$API_ORIGIN/api/settings" | head -c 300 || echo "FAIL settings"
echo

section "Frontend"
if [ -n "$FRONTEND_ORIGIN" ]; then
  curl -fsSI "$FRONTEND_ORIGIN" | head -n 5 || echo "FAIL frontend"
else
  echo "未设置 FRONTEND_ORIGIN，跳过"
fi

section "Uploads"
curl -sI "$API_ORIGIN/uploads/" | head -n 5 || true

section "Manual checks"
cat <<'EOF'
请继续人工验证：
1. /admin 能登录
2. 发一条带图动态
3. 评论 / 点赞
4. 上传文件 URL 可打开
5. 视频播放和拖动进度条
6. 手机端
7. 刷新后登录态
EOF
