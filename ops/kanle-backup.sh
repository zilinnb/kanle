#!/usr/bin/env bash
#
# kanle 自动备份
# - 由宝塔计划任务每分钟执行
# - 只有后端写接口成功后生成的 .dirty 标记才会触发
# - 先落本地，再上传夸克网盘（OpenList WebDAV + rclone）
#
# 可选环境变量：
#   KANLE_BACKUP_FORCE=1  忽略 dirty 标记强制执行一次
#   KANLE_BACKUP_KEEP_DAYS=7 本地数据库快照保留天数

set -uo pipefail

DIR="${KANLE_BACKUP_DIR:-/www/backup/kanle}"
APP="${KANLE_APP_DIR:-/www/wwwroot/kanle/backend}"
UPLOADS="$APP/public/uploads"
FLAG="$DIR/.dirty"
LOCK="$DIR/.backup.lock"
LOG="$DIR/backup.log"
REMOTE="${KANLE_BACKUP_REMOTE:-quark:kanle-backup}"
KEEP_DAYS="${KANLE_BACKUP_KEEP_DAYS:-3}"

mkdir -p "$DIR/db" "$DIR/stage" "$DIR/manifest"
exec 9>"$LOCK"
flock -n 9 || exit 0

# OpenList / 邮件告警配置
if [ -f /etc/kanle-backup.env ]; then
  set -a
  . /etc/kanle-backup.env
  set +a
fi

# 每天只创建一份完整媒体镜像索引；实际上传仍然增量
STAMP="$(date '+%Y%m%d-%H%M%S')"
START_MTIME=""
if [ -f "$FLAG" ]; then
  START_MTIME="$(stat -c %Y "$FLAG" 2>/dev/null || true)"
elif [ "${KANLE_BACKUP_FORCE:-0}" != "1" ]; then
  exit 0
fi

# 避免备份脚本异常时疯狂重试
ERROR_MARK="$DIR/.last-error"
if [ -f "$ERROR_MARK" ] && [ "$(( $(date +%s) - $(stat -c %Y "$ERROR_MARK") ))" -lt 60 ]; then
  exit 0
fi

log() {
  echo "[$(date '+%F %T')] $*" | tee -a "$LOG"
}

send_alert() {
  [ -n "${BACKUP_ALERT_SECRET:-}" ] || return 0
  local last=0
  [ -f "$DIR/.last-alert" ] && last="$(stat -c %Y "$DIR/.last-alert" 2>/dev/null || echo 0)"
  local now
  now="$(date +%s)"
  # 同一个故障 6 小时内只发一封，避免每分钟炸邮箱
  [ $((now - last)) -lt 1800 ] && return 0

  local msg
  msg="$(printf '%s' "$*" | tr '\n\r"' '   ' | cut -c1-1500)"
  local response
  response="$(curl -s -m 15 -X POST http://127.0.0.1:4000/api/internal/backup-alert \
    -H 'Content-Type: application/json' \
    -H "x-backup-secret: ${BACKUP_ALERT_SECRET}" \
    -d "{\"message\":\"${msg}\"}" 2>/dev/null || true)"
  if printf '%s' "$response" | grep -q '"ok":true'; then
    touch "$DIR/.last-alert"
    log "backup alert email sent"
  else
    log "backup alert email failed: $response"
  fi
}

fail() {
  log "ERROR: $*"
  send_alert "$*"
  touch "$ERROR_MARK"
  exit 1
}

get_env() {
  local key="$1"
  local value
  value="$(grep -E "^${key}=" "$APP/.env" 2>/dev/null | tail -n 1 | cut -d= -f2-)"
  value="${value%$'\r'}"
  value="${value%\"}"
  value="${value#\"}"
  value="${value%\'}"
  value="${value#\'}"
  printf '%s' "$value"
}

DB_HOST="$(get_env DB_HOST)"; DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="$(get_env DB_PORT)"; DB_PORT="${DB_PORT:-3306}"
DB_USER="$(get_env DB_USER)"; DB_USER="${DB_USER:-kanle}"
DB_PASSWORD="$(get_env DB_PASSWORD)"
DB_NAME="$(get_env DB_NAME)"; DB_NAME="${DB_NAME:-kanle}"

DBSQL="$DIR/db/kanle-$STAMP.sql.gz"
STAGE="$DIR/stage/$STAMP"
mkdir -p "$STAGE"

# 1) 数据库快照（事务一致性，不锁表）
CNF="$(mktemp)"
chmod 600 "$CNF"
cat > "$CNF" <<EOF
[client]
host=$DB_HOST
port=$DB_PORT
user=$DB_USER
password=$DB_PASSWORD
default-character-set=utf8mb4
EOF

if ! /www/server/mysql/bin/mysqldump \
  --defaults-extra-file="$CNF" \
  --single-transaction --quick --skip-lock-tables --no-tablespaces \
  --routines --triggers --events \
  "$DB_NAME" 2>>"$LOG" | gzip -9 > "$DBSQL"; then
  rm -f "$CNF" "$DBSQL"
  fail "mysqldump failed"
fi
rm -f "$CNF"

DB_SIZE="$(stat -c %s "$DBSQL" 2>/dev/null || echo 0)"
if [ "$DB_SIZE" -lt 1024 ]; then
  rm -f "$DBSQL"
  fail "database dump too small: $DB_SIZE bytes"
fi
log "database dump ok: $(basename "$DBSQL") ($DB_SIZE bytes)"

# 2) 代码版本 / 清单
COMMIT="$(git -C "$APP" rev-parse HEAD 2>/dev/null || echo unknown)"
REASON="manual"
if [ -f "$FLAG" ]; then
  REASON="$(cat "$FLAG" 2>/dev/null | tr -d '\n' | cut -c1-300 || echo unknown)"
fi

cat > "$STAGE/manifest-$STAMP.json" <<EOF
{
  "createdAt": "$(date -Iseconds)",
  "reason": $(printf '%s' "$REASON" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))' 2>/dev/null || echo '"unknown"'),
  "commit": "$COMMIT",
  "database": "$(basename "$DBSQL")",
  "uploads": "$UPLOADS"
}
EOF

# 3) 逐个网盘上传（OpenList /api/fs/put，避免 WebDAV 写 403）
CLOUD_UPLOAD="/usr/local/bin/kanle-quark-upload.js"
if [ ! -f "$CLOUD_UPLOAD" ]; then
  fail "missing $CLOUD_UPLOAD"
fi
if [ -z "${OPENLIST_PASSWORD:-}" ]; then
  fail "OPENLIST_PASSWORD not configured in /etc/kanle-backup.env"
fi

MEDIA_ARGS=""
# 媒体文件按需同步：上传请求或强制备份时同步，避免每次点赞都扫全量媒体
SYNC_MEDIA=0
if [ "${KANLE_BACKUP_FORCE:-0}" = "1" ] || printf '%s' "$REASON" | grep -Eqi 'upload|media|video|audio|image'; then
  SYNC_MEDIA=1
fi

TARGET_FAILED=0
TARGET_DONE=0
FAILED_TARGETS=""
run_target() {
  local label="$1"
  local root="$2"
  local state="$3"
  local args="--root $root --db $DBSQL --manifest $STAGE/manifest-$STAMP.json --prune-days $KEEP_DAYS"
  if [ "$SYNC_MEDIA" = "1" ]; then
    args="$args --media $UPLOADS --media-remote $root/media/uploads --state $state"
    if [ "${KANLE_BACKUP_FORCE:-0}" = "1" ] || [ ! -f "$state" ]; then
      args="$args --full-media"
    fi
  fi
  log "uploading to $label ($root)"
  # shellcheck disable=SC2086
  if node "$CLOUD_UPLOAD" $args >>"$LOG" 2>&1; then
    TARGET_DONE=$((TARGET_DONE + 1))
    log "$label upload ok"
  else
    TARGET_FAILED=1
    FAILED_TARGETS="$FAILED_TARGETS $label"
    log "ERROR: $label upload failed"
  fi
}

# 夸克
if [ "${BACKUP_TARGET_QUARK:-1}" = "1" ]; then
  run_target "quark" "/kanle-backup" "$DIR/media-state-quark.json"
fi
# 阿里云盘（在 OpenList 中挂载到 /aliyun 后启用）
if [ "${BACKUP_TARGET_ALIYUN:-0}" = "1" ]; then
  run_target "aliyun" "/aliyun/kanle-backup" "$DIR/media-state-aliyun.json"
fi

if [ "$TARGET_DONE" -eq 0 ]; then
  fail "no backup target configured or all targets failed"
fi
if [ "$TARGET_FAILED" -ne 0 ]; then
  fail "以下网盘备份失败:${FAILED_TARGETS:- unknown}。请检查 OpenList 中对应网盘登录/Cookie。"
fi

# 4) 备份期间如果又有新变更，保留 dirty 等下一分钟；否则清除
if [ -n "$START_MTIME" ] && [ -f "$FLAG" ] && [ "$(stat -c %Y "$FLAG" 2>/dev/null || echo 0)" = "$START_MTIME" ]; then
  rm -f "$FLAG"
fi

rm -f "$DIR/.last-alert"
rm -rf "$STAGE"
find "$DIR/db" -type f -name '*.sql.gz' -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
find "$DIR/manifest" -type f -name 'manifest-*.json' -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
find "$DIR/stage" -mindepth 1 -maxdepth 1 -mtime +2 -exec rm -rf {} + 2>/dev/null || true
log "backup finished $STAMP"
