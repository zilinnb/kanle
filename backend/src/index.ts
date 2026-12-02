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
import { visitorCookieMiddleware } from "./middleware/visitor-cookie";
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
            // 无 Origin 的请求（SSR、curl、服务端调用）直接放行
            if (!origin || clientOrigins.includes(origin.replace(/\/$/, ""))) {
              callback(null, true);
            } else {
              callback(null, false);
            }
          }
        : true,
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 公开 GET 接口允许 CDN / 浏览器短缓存。不要缓存需要登录或带 visitorId 的接口。
const publicCachePaths = new Set(["/api/settings", "/api/ads", "/api/douban"]);
app.use((req, res, next) => {
  if (req.method === "GET" && !req.headers.authorization && publicCachePaths.has(req.path)) {
    res.locals.publicCache = true;
    res.setHeader(
      "Cache-Control",
      "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
    );
  }
  next();
});

app.use(visitorCookieMiddleware);
app.use("/uploads", express.static(path.join(__dirname, "../public/uploads")));

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API routes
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
