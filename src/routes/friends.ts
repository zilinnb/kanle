import { Router, Request, Response } from "express";
import { body, validationResult } from "express-validator";
import { Sequelize } from "sequelize";
import { FriendLink } from "../models";
import { authenticate, requireAdmin, AuthRequest } from "../middleware/auth";

const router = Router();

const ALIVE_TTL = 30 * 60 * 1000;
const aliveCache = new Map<string, { ok: boolean; at: number }>();

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

/**
 * 友链是否还能打开。
 * 只在前台公开列表里做过滤：管理后台分页接口仍返回全部，方便编辑。
 * 结果缓存 30 分钟，避免每次刷新都去探测。
 */
async function isFriendLinkAlive(rawUrl: string): Promise<boolean> {
  const url = String(rawUrl || "").trim();
  if (!/^https?:\/\//i.test(url)) return false;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(parsed.protocol) || isPrivateHost(parsed.hostname)) return false;

  const cacheKey = parsed.toString();
  const cached = aliveCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ALIVE_TTL) return cached.ok;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(cacheKey, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        Range: "bytes=0-2048",
      },
    });

    // 403/401 往往是站点拦截了探测请求，但浏览器仍能打开，算存活。
    // 404/410 说明页面已经不存在，隐藏；5xx 可能是临时故障，也先隐藏。
    const ok = response.status < 400 || response.status === 401 || response.status === 403;
    if (response.body) {
      response.body.cancel().catch(() => {});
    }
    aliveCache.set(cacheKey, { ok, at: Date.now() });
    return ok;
  } catch {
    aliveCache.set(cacheKey, { ok: false, at: Date.now() });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function filterAliveFriends<T extends { url?: string | null }>(links: T[]): Promise<T[]> {
  const alive: T[] = [];
  await Promise.all(
    links.map(async (link) => {
      if (await isFriendLinkAlive(String(link.url || ""))) alive.push(link);
    })
  );
  return alive;
}

// GET /api/friends - public list (random order, refresh-shuffled)
// 不带分页参数时返回全部并随机排序；带 ?page=&limit= 时按创建时间分页（管理后台用）
router.get("/", async (req: Request, res: Response) => {
  const page = parseInt(String(req.query.page || "0")) || 0;
  const limit = page > 0 ? Math.max(1, Math.min(100, parseInt(String(req.query.limit || "10")) || 10)) : 0;

  if (page > 0) {
    const { rows, count } = await FriendLink.findAndCountAll({
      order: [["createdAt", "ASC"], ["id", "ASC"]],
      offset: (page - 1) * limit,
      limit,
    });
    res.json({
      data: rows,
      pagination: { page, limit, total: count, hasMore: page * limit < count },
    });
    return;
  }

  const links = await FriendLink.findAll({
    order: [Sequelize.literal("RAND()")],
  });
  const alive = await filterAliveFriends(links);
  res.json({
    data: alive,
    pagination: { page: 1, limit: alive.length, total: alive.length, hasMore: false },
  });
});

// POST /api/friends - create (admin only)
router.post(
  "/",
  authenticate,
  requireAdmin,
  [
    body("name").trim().isLength({ min: 1, max: 100 }),
    body("url").trim().isLength({ min: 1, max: 500 }),
    body("desc").optional().trim().isLength({ max: 255 }),
    body("email").optional().trim().isLength({ max: 255 }),
    body("avatar").optional().trim().isLength({ max: 512 }),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }
    const link = await FriendLink.create({
      name: req.body.name,
      url: req.body.url,
      desc: req.body.desc || "",
      email: req.body.email || "",
      avatar: req.body.avatar || "",
    });
    res.status(201).json(link);
  }
);

// PUT /api/friends/:id - update (admin only)
router.put(
  "/:id",
  authenticate,
  requireAdmin,
  [
    body("name").optional().trim().isLength({ min: 1, max: 100 }),
    body("url").optional().trim().isLength({ min: 1, max: 500 }),
    body("desc").optional().trim().isLength({ max: 255 }),
    body("email").optional().trim().isLength({ max: 255 }),
    body("avatar").optional().trim().isLength({ max: 512 }),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }
    const link = await FriendLink.findByPk(String(req.params.id));
    if (!link) {
      res.status(404).json({ message: "友链不存在" });
      return;
    }
    await link.update({
      name: req.body.name ?? link.name,
      url: req.body.url ?? link.url,
      desc: req.body.desc ?? link.desc,
      email: req.body.email ?? link.email,
      avatar: req.body.avatar ?? link.avatar,
    });
    res.json(link);
  }
);

// DELETE /api/friends/:id - delete (admin only)
router.delete(
  "/:id",
  authenticate,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const link = await FriendLink.findByPk(String(req.params.id));
    if (!link) {
      res.status(404).json({ message: "友链不存在" });
      return;
    }
    await link.destroy();
    res.json({ message: "已删除" });
  }
);

export default router;
