import { Router, Request, Response } from "express";
import { body, validationResult } from "express-validator";
import { Sequelize } from "sequelize";
import { FriendLink } from "../models";
import { authenticate, authenticateOptional, requireAdmin, AuthRequest } from "../middleware/auth";

const OFFLINE_HIDE_DAYS = 10;
const CHECK_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
let healthCheckRunning = false;

/** 友链健康检查：最多 3 天跑一次；连续离线 10 天自动隐藏。 */
async function checkFriendLinksHealth() {
  if (healthCheckRunning) return;
  healthCheckRunning = true;
  try {
  const links = await FriendLink.findAll();
  const now = Date.now();
  for (const link of links) {
    const last = link.lastCheckedAt ? new Date(link.lastCheckedAt).getTime() : 0;
    if (now - last < CHECK_INTERVAL_MS) {
      if (link.isOnline === false && link.offlineSince) {
        const offlineDays = (now - new Date(link.offlineSince).getTime()) / 86400000;
        if (offlineDays >= OFFLINE_HIDE_DAYS && link.isVisible) {
          await link.update({ isVisible: false });
        }
      }
      continue;
    }
    let online = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(link.url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; kanle-friend-check/1.0)" },
      });
      clearTimeout(timer);
      online = response.status >= 200 && response.status < 500;
    } catch {
      online = false;
    }
    const offlineSince = online ? null : link.offlineSince || new Date();
    await link.update({ lastCheckedAt: new Date(), isOnline: online, offlineSince });
    if (!online && offlineSince) {
      const offlineDays = (now - new Date(offlineSince).getTime()) / 86400000;
      if (offlineDays >= OFFLINE_HIDE_DAYS && link.isVisible) {
        await link.update({ isVisible: false });
      }
    }
  }
  } finally {
    healthCheckRunning = false;
  }
}
setTimeout(() => void checkFriendLinksHealth(), 15000).unref?.();
setInterval(() => void checkFriendLinksHealth(), 6 * 60 * 60 * 1000).unref?.();
const router = Router();

// GET /api/friends - public list (random order, refresh-shuffled)
// 不带分页参数时返回全部并随机排序；带 ?page=&limit= 时按创建时间分页（管理后台用）
router.get("/", authenticateOptional, async (req: AuthRequest, res: Response) => {
  const isAdmin = req.user?.role === "admin";
  void checkFriendLinksHealth();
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
    where: isAdmin ? undefined : { isVisible: true },
    order: [Sequelize.literal("RAND()")],
  });
  // 前台展示数据库中的全部友链，不做服务端探测过滤。
  // 探测受超时、Cloudflare、403、网络波动影响，曾导致正常友链被随机隐藏。
  res.json({
    data: links,
    pagination: { page: 1, limit: links.length, total: links.length, hasMore: false },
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
    body("category").optional().trim().isLength({ max: 50 }),
    body("isVisible").optional().isBoolean(),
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
      category: req.body.category || "",
      isVisible: req.body.isVisible !== false,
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
    body("category").optional().trim().isLength({ max: 50 }),
    body("isVisible").optional().isBoolean(),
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
      category: req.body.category ?? link.category,
      isVisible: req.body.isVisible ?? link.isVisible,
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
