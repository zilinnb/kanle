import fs from "fs";
import path from "path";
import type { NextFunction, Request, Response } from "express";

/**
 * 数据变更标记。
 *
 * 点赞、评论、发文、改文章、后台上传、设置保存等最终都会经过写请求；
 * 这里只在写请求成功返回后落一个 dirty 标记，绝不阻塞接口。
 * 真正的 mysqldump / 媒体同步 / 夸克上传由系统定时任务异步执行。
 */
const BACKUP_DIR = process.env.KANLE_BACKUP_DIR || "/www/backup/kanle";
const DIRTY_FILE = path.join(BACKUP_DIR, ".dirty.tmp");
const DIRTY_TARGET = path.join(BACKUP_DIR, ".dirty");

let lastWriteErrorAt = 0;

function markDirty(req: Request): void {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const payload = JSON.stringify({
      reason: `${req.method} ${req.originalUrl.split("?")[0]}`,
      at: new Date().toISOString(),
    });
    // 先写 tmp 再 rename，避免备份脚本读到半截 JSON
    fs.writeFileSync(DIRTY_FILE, payload, "utf8");
    fs.renameSync(DIRTY_FILE, DIRTY_TARGET);
  } catch (error) {
    // 备份失败不能影响业务接口；每 10 分钟最多打一次日志
    const now = Date.now();
    if (now - lastWriteErrorAt > 10 * 60 * 1000) {
      lastWriteErrorAt = now;
      console.error("[backup] 写入变更标记失败:", error);
    }
  }
}

export function backupDirtyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        markDirty(req);
      }
    });
  }
  next();
}
