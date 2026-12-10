import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import path from "path";
import { sequelize } from "./models";
import authRoutes from "./routes/auth";
import postsRoutes from "./routes/posts";
import usersRoutes from "./routes/users";
import adminRoutes from "./routes/admin";
import uploadRoutes from "./routes/upload";
import friendsRoutes from "./routes/friends";
import settingsRoutes from "./routes/settings";
import musicRoutes from "./routes/music";
import notificationsRoutes from "./routes/notifications";
import adsRoutes from "./routes/ads";
import mediaRoutes from "./routes/media";
import locationRoutes from "./routes/location";
import urlPreviewRoutes from "./routes/url-preview";
import videoParseRoutes from "./routes/video-parse";
import pluginsRoutes from "./routes/plugins";
import doubanRoutes from "./routes/douban";
import rssRoutes from "./routes/rss";
import analyticsRoutes from "./routes/analytics";
import aiRoutes from "./routes/ai";
import avatarRoutes from "./routes/avatar";
import { visitorCookieMiddleware } from "./middleware/visitor-cookie";
import { backupDirtyMiddleware } from "./middleware/backup-dirty";
import { sendBackupAlert } from "./services/email-service";
import { loadAllPlugins, watchPluginsDir } from "./music-sources/mf-manager";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

const clientOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin:
      process.env.NODE_ENV === "production"
        ? (origin, callback) => {
            // 无 Origin 的请求（SSR、curl、服务端调用）直接放行；
            // kanle.net 及其子域始终允许，避免 CLIENT_URL 配置遗漏导致线上 CORS。
            const normalized = origin?.replace(/\/$/, "") || "";
            const isKanleOrigin = /^https:\/\/([a-z0-9-]+\.)?kanle\.net$/i.test(normalized);
            if (!origin || clientOrigins.includes(normalized) || isKanleOrigin) {
              callback(null, true);
            } else {
              callback(null, false);
            }
          }
        : true,
    credentials: true,
  })
);
// CDN 可能缓存来自 SSR/curl（没有 Origin）的响应，再把这份响应返回给
// 浏览器；此时 cors 中间件不会写 Access-Control-Allow-Origin，导致前端
// 偶发 CORS 报错。这里给无 Origin 的响应补上生产站点，并声明 Vary: Origin。
app.use((req, res, next) => {
  res.setHeader("Vary", "Origin");
  if (!req.headers.origin) {
    res.setHeader("Access-Control-Allow-Origin", "https://kanle.net");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  }
  next();
});

// 秀米/135/公众号富文本可能包含大量内联样式和图片，默认 100kb 会直接 413
// 评论/登录接口在 JSON 解析前限制请求体，避免公开接口被超大 body 拖垮
app.use((req, res, next) => {
  const length = Number(req.headers["content-length"] || 0);
  const isCommentPost =
    req.method === "POST" && /^\/api\/posts\/[^/]+\/comments\/?$/.test(req.path);
  const isAuthPost =
    req.method === "POST" &&
    (req.path === "/api/auth/login" || req.path === "/api/auth/register");
  if ((isCommentPost && length > 200 * 1024) || (isAuthPost && length > 20 * 1024)) {
    res.status(413).json({ message: "请求体过大" });
    return;
  }
  next();
});
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(cookieParser());
app.use(visitorCookieMiddleware);
// 任何写接口成功后标记一次备份 dirty；由服务器定时任务合并上传
app.use("/api", backupDirtyMiddleware);
app.use("/uploads", (req, res, next) => {
  // SVG/HTML 同源打开可执行脚本，上传目录禁止直接渲染这类文件
  if (/\.(?:svg|svgz|html?|xhtml|xht|js|mjs|xml)$/i.test(req.path)) {
    res.status(404).json({ message: "文件类型不允许直接访问" });
    return;
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
// API 域只提供 API；生产环境媒体统一走 img.kanle.net（Nginx 静态站）。
// 本地开发未配置 PUBLIC_MEDIA_ORIGIN 时仍由后端提供 /uploads，方便调试。
if (!process.env.PUBLIC_MEDIA_ORIGIN) {
  app.use("/uploads", express.static(path.join(__dirname, "../public/uploads")));
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// 备份脚本内部告警入口（不需要用户登录，但需要独立 secret）
app.post("/api/internal/backup-alert", async (req, res) => {
  const secret = process.env.BACKUP_ALERT_SECRET || "";
  if (!secret || req.headers["x-backup-secret"] !== secret) {
    res.status(403).json({ message: "forbidden" });
    return;
  }
  const message = String(req.body?.message || "备份失败").slice(0, 4000);
  const sent = await sendBackupAlert(message);
  res.json({ ok: sent });
});

// API routes
// API 数据必须实时，禁止 CDN/浏览器缓存（静态上传资源由 Nginx 单独长缓存）
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/posts", postsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/friends", friendsRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/music", musicRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/ads", adsRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/location", locationRoutes);
app.use("/api/url-preview", urlPreviewRoutes);
app.use("/api/video", videoParseRoutes);
app.use("/api/admin/plugins", pluginsRoutes);
app.use("/api/douban", doubanRoutes);
app.use("/api/rss", rssRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/avatar", avatarRoutes);

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    const limitMB = Math.round((err.limit || 0) / 1024 / 1024);
    res.status(400).json({ message: `文件过大，最大支持 ${limitMB}MB` });
    return;
  }
  if (err?.name === "MulterError") {
    res.status(400).json({ message: err.message || "文件上传失败" });
    return;
  }
  console.error(err.stack);
  res.status(500).json({ message: err.message || "服务器内部错误" });
});

async function bootstrap() {
  try {
    await sequelize.authenticate();
    console.log("Database connected.");
    // sync() only creates missing tables — does NOT alter existing tables.
    // Schema changes are managed manually via SQL to avoid duplicate-index
    // accumulation and ENUM leading-space bugs caused by sync({alter:true}).
    await sequelize.sync();
    console.log("Models synchronized.");

    // Migration: AI 写作/概括/绘图配置
    const ensureColumn = async (table: string, column: string, definition: string) => {
      const [rows] = await sequelize.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${table}' AND COLUMN_NAME = '${column}'`
      );
      if (Array.isArray(rows) && rows.length === 0) {
        await sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
        console.log(`Migration: ${column} added to ${table}.`);
      }
    };

    try {
      await ensureColumn("site_settings", "aiProtocol", "VARCHAR(20) NOT NULL DEFAULT 'openai'");
      await ensureColumn("site_settings", "aiBaseUrl", "VARCHAR(500) NOT NULL DEFAULT 'https://api.deepseek.com'");
      await ensureColumn("site_settings", "aiModel", "VARCHAR(200) NOT NULL DEFAULT 'deepseek-chat'");
      await ensureColumn("site_settings", "aiApiKey", "VARCHAR(500) NOT NULL DEFAULT ''");
      await ensureColumn("site_settings", "aiImageProtocol", "VARCHAR(20) NOT NULL DEFAULT 'openai'");
      await ensureColumn("site_settings", "aiImageBaseUrl", "VARCHAR(500) NOT NULL DEFAULT ''");
      await ensureColumn("site_settings", "aiImageApiKey", "VARCHAR(500) NOT NULL DEFAULT ''");
      await ensureColumn("site_settings", "aiImageModel", "VARCHAR(200) NOT NULL DEFAULT 'gpt-image-1'");
      await ensureColumn("site_settings", "aiImageSize", "VARCHAR(50) NOT NULL DEFAULT '1024x1024'");
      await ensureColumn("site_settings", "aiSummaryEnabled", "TINYINT(1) NOT NULL DEFAULT 1");
      await ensureColumn("site_settings", "seasonBackgrounds", "TEXT NULL");
      await sequelize.query("UPDATE `site_settings` SET `seasonBackgrounds` = '{}' WHERE `seasonBackgrounds` IS NULL");
      await ensureColumn("site_settings", "aiSkills", "TEXT NOT NULL");
      await ensureColumn("posts", "aiSummary", "TEXT NOT NULL");
    } catch (err) {
      console.error("Migration AI columns failed:", err);
    }

    // Migration: ensure minimalMode column exists (sidebars: minimal balls vs legacy)
    try {
      const [minimalCols] = await sequelize.query(
        "SHOW COLUMNS FROM `site_settings` LIKE 'minimalMode'"
      );
      if ((minimalCols as unknown[]).length === 0) {
        await sequelize.query(
          "ALTER TABLE `site_settings` ADD COLUMN `minimalMode` TINYINT(1) NOT NULL DEFAULT 1"
        );
        console.log("Migration: minimalMode column added to site_settings.");
      }
    } catch (err) {
      console.error("Migration minimalMode failed:", err);
    }
    // Migration: ensure cdnProxyUrl column exists (added after initial table creation)
    // sequelize.sync() only creates missing tables, not missing columns on existing tables
    // Note: actual table name is `site_settings` (lowercase, defined in SiteSetting.ts tableName)
    try {
      const [results] = await sequelize.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_settings' AND COLUMN_NAME = 'cdnProxyUrl'"
      );
      if (Array.isArray(results) && results.length === 0) {
        await sequelize.query(
          "ALTER TABLE `site_settings` ADD COLUMN `cdnProxyUrl` VARCHAR(500) NOT NULL DEFAULT ''"
        );
        console.log("Migration: cdnProxyUrl column added to site_settings.");
      }
    } catch (e) {
      console.warn("Migration check for cdnProxyUrl skipped:", (e as Error).message);
    }

    // Migration: video proxy mode (local / custom / direct)
    try {
      await ensureColumn("site_settings", "videoProxyMode", "VARCHAR(20) NOT NULL DEFAULT 'local'");
      await ensureColumn("site_settings", "videoProxyUrl", "TEXT NULL");
      await sequelize.query("UPDATE `site_settings` SET `videoProxyUrl` = '' WHERE `videoProxyUrl` IS NULL");
      await ensureColumn("site_settings", "backgroundVideoSources", "TEXT NULL");
      await sequelize.query("UPDATE `site_settings` SET `backgroundVideoSources` = '{}' WHERE `backgroundVideoSources` IS NULL");
    } catch (e) {
      console.warn("Migration check for video proxy columns skipped:", (e as Error).message);
    }

    // Migration: backgroundFixed 从 VARCHAR(500) 扩成 TEXT。
    // 抖音解析直链带大量签名参数，超过 500 会导致后台保存 400。
    try {
      const [bgCols] = await sequelize.query(
        "SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_settings' AND COLUMN_NAME = 'background_fixed'"
      );
      const dataType = Array.isArray(bgCols) && bgCols[0] ? String((bgCols[0] as any).DATA_TYPE || "") : "";
      if (dataType && dataType.toLowerCase() !== "text") {
        await sequelize.query("ALTER TABLE `site_settings` MODIFY COLUMN `background_fixed` TEXT NULL");
        console.log("Migration: background_fixed changed to TEXT.");
      }
      await sequelize.query("UPDATE `site_settings` SET `background_fixed` = '' WHERE `background_fixed` IS NULL");
    } catch (e) {
      console.warn("Migration backgroundFixed to TEXT skipped:", (e as Error).message);
    }

    // Migration: ensure analyticsCode column exists
    // MySQL does not allow DEFAULT on TEXT/BLOB columns, so add without DEFAULT.
    // Sequelize model still supplies defaultValue("") at the ORM layer for inserts.
    try {
      const [results] = await sequelize.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_settings' AND COLUMN_NAME = 'analyticsCode'"
      );
      if (Array.isArray(results) && results.length === 0) {
        await sequelize.query(
          "ALTER TABLE `site_settings` ADD COLUMN `analyticsCode` TEXT NULL"
        );
        console.log("Migration: analyticsCode column added to site_settings.");
      }
      // Backfill NULL rows with empty string so NOT NULL model constraint holds
      await sequelize.query(
        "UPDATE `site_settings` SET `analyticsCode` = '' WHERE `analyticsCode` IS NULL"
      );
    } catch (e) {
      console.warn("Migration check for analyticsCode skipped:", (e as Error).message);
    }

    // Migration: ensure 51.la OpenAPI config columns (laAccessKey, laSecretKey, laMaskId) exist.
    // These store the user credentials for fetching 51.la statistics in the admin dashboard.
    try {
      const cols = ["laAccessKey", "laSecretKey", "laMaskId"];
      for (const col of cols) {
        const [rows] = await sequelize.query(
          `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_settings' AND COLUMN_NAME = '${col}'`
        );
        if (Array.isArray(rows) && rows.length === 0) {
          await sequelize.query(
            `ALTER TABLE \`site_settings\` ADD COLUMN \`${col}\` VARCHAR(255) NOT NULL DEFAULT ''`
          );
          console.log(`Migration: ${col} column added to site_settings.`);
        }
      }
    } catch (e) {
      console.warn("Migration check for 51.la config columns skipped:", (e as Error).message);
    }

    // 启动时清理已过期的黑名单记录
    try {
      const { blacklistService } = await import("./services/blacklist-service");
      const cleaned = await blacklistService.cleanupExpired();
      if (cleaned > 0) console.log(`Cleaned ${cleaned} expired blacklist entries.`);
    } catch (e) {
      console.warn("Blacklist cleanup skipped:", (e as Error).message);
    }

    // 加载 MusicFree 音源插件（酷狗/QQ/网易云/酷我/咪咕等）
    try {
      const result = await loadAllPlugins();
      console.log(`[plugins] loaded ${result.loaded} music source plugin(s)`);
      if (result.failed.length > 0) {
        console.warn("[plugins] failed:", result.failed);
      }
      watchPluginsDir();
    } catch (e) {
      console.warn("[plugins] load failed:", (e as Error).message);
    }

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Unable to bootstrap backend:", error);
    process.exit(1);
  }
}

bootstrap();
