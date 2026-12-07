import nodemailer from "nodemailer";
import crypto from "crypto";
import { SiteSetting, User, Post, Comment } from "../models";
import { replaceEmojiShortcodes } from "../utils/emoji";

/** 生成 Cravatar 头像 URL */
export function avatarUrl(email: string, size: number = 80): string {
  const hash = crypto
    .createHash("md5")
    .update((email || "").trim().toLowerCase())
    .digest("hex");
  const defaultAvatar = encodeURIComponent("https://kanle.net/default-avatar.webp");
  return `https://cravatar.com/avatar/${hash}?s=${size}&d=${defaultAvatar}&r=g`;
}

/**
 * 默认邮件模板 — 微信聊天对话样式
 *
 * 支持的变量占位符：
 *   {{siteName}}        网站名称
 *   {{actorNickname}}   评论者昵称
 *   {{actorAvatar}}     评论者头像 URL
 *   {{actionText}}      操作描述（"给你发了新评论" / "回复了你的评论"）
 *   {{commentContent}}  评论内容
 *   {{ownerNickname}}   博主昵称
 *   {{ownerAvatar}}     博主头像 URL
 *   {{ownerMessage}}    博主自动回复语
 *   {{postPreview}}     动态内容预览
 *   {{postUrl}}         动态链接
 */
/** 邮件内时间统一按北京时间显示 */
function formatEmailTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}年${get("month")}月${get("day")}日 ${get("hour")}:${get("minute")}:${get("second")}`;
}

export const DEFAULT_EMAIL_TEMPLATE = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{{actorNickname}}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#ffffff;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;max-width:550px;background:#f4f5f8;border-radius:12px;padding:16px;box-sizing:border-box;">

          {{conversationBlock}}

          <!-- 左侧：评论者回复（白色卡片） -->
          <tr>
            <td align="left" style="padding-top:28px;font-size:13px;font-weight:bold;line-height:2;color:#1f1f1f;">{{actorNickname}}</td>
          </tr>
          <tr>
            <td align="left" style="padding:5px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="35" valign="top" style="width:35px;padding:8px 12px 0 0;">
                    <img src="{{actorAvatar}}" width="35" height="35" alt="" style="width:35px;height:35px;border-radius:8px;display:block;object-fit:cover;background:#e5e7eb;">
                  </td>
                  <td valign="top" style="padding:12px 8px 3px 0;">
                    <div style="position:relative;display:inline-block;max-width:340px;">
                      <div style="background:#ffffff;color:#1f1f1f;border-radius:9px;padding:10px;font-size:13px;line-height:1.65;word-break:break-word;">{{commentContent}}</div>
                      <span style="position:absolute;left:-5px;top:12px;z-index:1;display:block;width:0;height:0;border-top:8px solid transparent;border-bottom:8px solid transparent;border-right:8px solid #ffffff;"></span>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="font-size:12px;line-height:1.4;color:#c8c8c8;padding:16px 0 0;">{{commentTime}}</td>
          </tr>

          <!-- 查看回复 -->
          <tr>
            <td align="center" style="padding:140px 0 0;">
              <a href="{{postUrl}}" style="display:inline-block;background:#f8f9fa;background-image:linear-gradient(145deg,rgba(255,255,255,0.96),rgba(255,255,255,0.62));border:1px solid rgba(255,255,255,0.96);color:#2a2a2e;text-decoration:none;text-align:center;padding:8px 22px;border-radius:999px;font-size:12px;font-weight:500;letter-spacing:0.05em;box-shadow:inset 0 1px 0 rgba(255,255,255,0.98),inset 0 -1px 0 rgba(23,33,15,0.05),0 4px 14px rgba(17,24,39,0.06);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);">查看回复</a>
            </td>
          </tr>

          <!-- 底部 -->
          <tr>
            <td align="center" style="padding:24px 0 24px;font-size:12px;line-height:1.7;color:#cccccc;">by {{siteDomain}}</td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

/** 渲染模板：替换所有 {{变量}} 占位符 */
function renderTemplate(templateHtml: string, vars: Record<string, string>): string {
  let html = templateHtml;
  for (const [key, value] of Object.entries(vars)) {
    html = html.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), value || "");
  }
  return html;
}

/** HTML 转义，防止注入 */
function escapeHtml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface CommentNotifyData {
  actorNickname: string;
  actorEmail: string;
  content: string;
  replyTo?: string | null;
  replyToEmail?: string | null;
  /** 被回复评论的作者、内容，用于在邮件里展示原评论 */
  replyToId?: string | null;
  replyToContent?: string | null;
  replyToAuthor?: string | null;
  /** 当前回复之前的完整对话链（根评论 → 直接父评论） */
  threadComments?: Array<{
    authorName: string;
    email: string;
    content: string;
  }>;
  postContent: string;
  postId: string;
  commentId: string;
}

/** 创建 nodemailer transporter */
async function createTransporter(): Promise<{
  transporter: nodemailer.Transporter;
  from: string;
  to: string;
} | null> {
  const setting = await SiteSetting.findByPk(1);
  if (!setting || !setting.emailNotifyEnabled) return null;
  if (!setting.smtpHost || !setting.smtpUser || !setting.smtpPass) return null;

  const owner = await User.findOne({ where: { role: "admin" } });
  if (!owner) return null;

  const toEmail = setting.notifyEmail || owner.email;
  if (!toEmail) return null;

  const transporter = nodemailer.createTransport({
    host: setting.smtpHost,
    port: setting.smtpPort,
    secure: setting.smtpSecure,
    auth: { user: setting.smtpUser, pass: setting.smtpPass },
  });

  const from = setting.smtpFrom || setting.smtpUser;
  return { transporter, from, to: toEmail };
}

/**
 * 备份失败/夸克 Cookie 失效告警。
 * 复用评论通知的 SMTP 配置和 notifyEmail，不另外维护一套邮箱设置。
 */
export async function sendBackupAlert(message: string): Promise<boolean> {
  try {
    const ctx = await createTransporter();
    if (!ctx) return false;
    const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");
    await ctx.transporter.sendMail({
      from: ctx.from,
      to: ctx.to,
      subject: "⚠️ kanle 备份失败 / 夸克网盘需要检查",
      text: `kanle 自动备份失败：\n\n${message}\n\n请登录服务器查看 /www/backup/kanle/backup.log，并检查 OpenList 中的夸克 Cookie 是否过期。`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f7f7f8;border-radius:12px;color:#222;">
          <h2 style="margin:0 0 12px;font-size:18px;">kanle 自动备份失败</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.7;">夸克网盘备份没有成功，最可能是 Cookie 过期或上传接口异常。</p>
          <div style="background:#fff;border:1px solid #eee;border-radius:8px;padding:12px;font-size:13px;line-height:1.7;word-break:break-all;">${safeMessage}</div>
          <p style="margin:16px 0 0;font-size:13px;line-height:1.7;color:#666;">请查看服务器日志：<br><code>/www/backup/kanle/backup.log</code></p>
          <p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:#666;">如果问题是夸克 Cookie 失效，请重新登录夸克网页，更新 OpenList 中的 Cookie。</p>
        </div>
      `,
    });
    return true;
  } catch (error) {
    console.error("[backup-alert] 邮件发送失败:", error);
    return false;
  }
}

/** 构建邮件变量 */
async function buildEmailVars(
  data: CommentNotifyData,
  recipientEmail = ""
): Promise<{
  vars: Record<string, string>;
  subject: string;
}> {
  const setting = await SiteSetting.findByPk(1);
  const owner = await User.findOne({ where: { role: "admin" } });

  const siteName = setting?.siteName || "朋友圈博客";
  const domain = setting?.domain || "";
  // 查找动态的 shortId 和 type 用于构造链接（文章用 /articles/{id}，动态用 /moments/{shortId}）
  const post = await Post.findByPk(data.postId, { attributes: ["shortId", "type", "id", "title"] });
  const postIdForUrl = post?.shortId || data.postId;
  const postPath = post?.type === "article"
    ? `/articles/${post.id}`
    : `/moments/${postIdForUrl}`;
  const postUrl = domain ? `${domain}${postPath}#comment-${data.commentId}` : "#";

  const comment = data.commentId
    ? await Comment.findByPk(data.commentId, { attributes: ["createdAt"] })
    : null;
  const ownerTime = formatEmailTime(new Date());
  const commentTime = formatEmailTime(comment?.createdAt || new Date());
  const siteDomain = (domain || siteName)
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");

  const isReply = !!data.replyTo;
  const actionText = isReply ? "回复了你的评论" : "给你发了新评论";
  const ownerMessage = isReply
    ? `收到啦，已查看 ${data.actorNickname} 的回复 ✓`
    : `感谢 ${data.actorNickname} 的评论，我会尽快回复～`;

  // 邮件里的上传头像需要浏览器可访问的绝对地址。
  // kanle.net 的 /uploads 由后端域名提供，不能直接用前台域名拼。
  const configuredAssetOrigin =
    process.env.BACKEND_PUBLIC_URL ||
    process.env.BACKEND_URL ||
    process.env.EMAIL_ASSET_ORIGIN;
  const assetOrigin = (
    configuredAssetOrigin ||
    (/^(https?:\/\/)?([a-z0-9-]+\.)?kanle\.net$/i.test(domain)
      ? "https://admin.kanle.net"
      : domain)
  ).replace(/\/$/, "");

  const ownerAvatar = owner?.avatar
    ? owner.avatar.startsWith("http")
      ? owner.avatar
      : `${assetOrigin}${owner.avatar}`
    : avatarUrl(owner?.email || "", 80);

  // 多级回复：把整条对话链按“收件人自己的在右、对方在左”渲染成聊天气泡。
  const normalizedRecipient = String(recipientEmail || "").trim().toLowerCase();
  const conversationBlock = (data.threadComments || [])
    .map((item) => {
      const mine =
        normalizedRecipient &&
        String(item.email || "").trim().toLowerCase() === normalizedRecipient;
      const author = escapeHtml(item.authorName || "访客");
      const content = replaceEmojiShortcodes(escapeHtml(item.content || ""), domain);
      const avatar = avatarUrl(item.email || "", 80);

      if (mine) {
        return `<tr>
            <td align="right" style="padding:8px 0 0;font-size:13px;font-weight:bold;line-height:2;color:#1f1f1f;">${author}</td>
          </tr>
          <tr>
            <td align="right" style="padding:5px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right">
                <tr>
                  <td valign="top" style="padding:12px 0 3px 8px;">
                    <div style="position:relative;display:inline-block;max-width:340px;">
                      <div style="background:#95ec69;color:#17210f;border-radius:9px;padding:10px;font-size:13px;line-height:1.65;word-break:break-word;">${content}</div>
                      <span style="position:absolute;right:-5px;top:12px;z-index:1;display:block;width:0;height:0;border-top:8px solid transparent;border-bottom:8px solid transparent;border-left:8px solid #95ec69;"></span>
                    </div>
                  </td>
                  <td width="35" valign="top" style="width:35px;padding:8px 0 0 12px;">
                    <img src="${avatar}" width="35" height="35" alt="" style="width:35px;height:35px;border-radius:8px;display:block;object-fit:cover;background:#e5e7eb;">
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
      }

      return `<tr>
            <td align="left" style="padding:8px 0 0;font-size:13px;font-weight:bold;line-height:2;color:#1f1f1f;">${author}</td>
          </tr>
          <tr>
            <td align="left" style="padding:5px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="35" valign="top" style="width:35px;padding:8px 12px 0 0;">
                    <img src="${avatar}" width="35" height="35" alt="" style="width:35px;height:35px;border-radius:8px;display:block;object-fit:cover;background:#e5e7eb;">
                  </td>
                  <td valign="top" style="padding:12px 8px 3px 0;">
                    <div style="position:relative;display:inline-block;max-width:340px;">
                      <div style="background:#ffffff;color:#1f1f1f;border-radius:9px;padding:10px;font-size:13px;line-height:1.65;word-break:break-word;">${content}</div>
                      <span style="position:absolute;left:-5px;top:12px;z-index:1;display:block;width:0;height:0;border-top:8px solid transparent;border-bottom:8px solid transparent;border-right:8px solid #ffffff;"></span>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
    })
    .join("");

  const vars: Record<string, string> = {
    siteName: escapeHtml(siteName),
    actorNickname: escapeHtml(data.actorNickname),
    actorAvatar: avatarUrl(data.actorEmail, 80),
    actionText,
    commentContent: replaceEmojiShortcodes(escapeHtml(data.content), domain),
    ownerNickname: escapeHtml(owner?.nickname || "博主"),
    ownerAvatar,
    ownerMessage: escapeHtml(ownerMessage),
    conversationBlock,
    postPreview: escapeHtml(
      (post?.type === "article" && post?.title
        ? post.title
        : data.postContent
      ).replace(/\s+/g, " ").trim().slice(0, 120)
    ),
    postUrl,
    ownerTime,
    commentTime,
    siteDomain: escapeHtml(siteDomain),
  };

  const subject = `${data.actorNickname} ${actionText} - ${siteName}`;
  return { vars, subject };
}

/**
 * 发送评论/回复邮件通知
 * 通知规则：
 *   1. 博主：评论者不是博主本人时通知（博主评论自己的文章不发给自己）
 *   2. 被回复者：回复场景下，通知被回复的人（排除自己回复自己、排除博主避免重复）
 * 例：A(博主) 发文章 → B 评论 → A 收通知；C 回复 B → A 和 B 都收通知
 */
export async function sendCommentNotification(data: CommentNotifyData): Promise<void> {
  try {
    const ctx = await createTransporter();
    if (!ctx) return;

    const owner = await User.findOne({ where: { role: "admin" } });
    const ownerEmail = owner?.email?.toLowerCase() || "";
    const actorEmail = data.actorEmail?.toLowerCase() || "";
    const replyToEmail = data.replyToEmail?.toLowerCase() || "";

    const ownerBuilt = await buildEmailVars(data, ownerEmail);
    const setting = await SiteSetting.findByPk(1);
    const templateHtml = setting?.emailTemplate || DEFAULT_EMAIL_TEMPLATE;
    const ownerHtml = renderTemplate(templateHtml, ownerBuilt.vars);
    const subject = ownerBuilt.subject;

    // 1. 通知博主（评论者自己是博主时跳过，避免自己通知自己）
    if (actorEmail && actorEmail !== ownerEmail) {
      await ctx.transporter.sendMail({
        from: ctx.from,
        to: ctx.to,
        subject,
        html: ownerHtml,
      });
      console.log(`[email] 博主通知已发送至 ${ctx.to}: ${subject}`);
    }

    // 2. 通知被回复者（回复场景）：排除自己回复自己、排除博主（已在上面通知过）
    if (replyToEmail && replyToEmail !== actorEmail && replyToEmail !== ownerEmail) {
      // 被回复者版本：自己的历史评论在右侧绿色气泡，对方在左
      const replyBuilt = await buildEmailVars(data, replyToEmail);
      const replyHtml = renderTemplate(templateHtml, replyBuilt.vars);
      await ctx.transporter.sendMail({
        from: ctx.from,
        to: data.replyToEmail!,
        subject,
        html: replyHtml,
      });
      console.log(`[email] 被回复者通知已发送至 ${data.replyToEmail}: ${subject}`);
    }
  } catch (err) {
    console.error("[email] 发送评论通知失败:", err);
  }
}

/**
 * 发送测试邮件
 * @returns 发送结果
 */
export async function sendTestEmail(): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    const ctx = await createTransporter();
    if (!ctx) {
      return { success: false, message: "SMTP 配置不完整或邮件通知未开启" };
    }

    const setting = await SiteSetting.findByPk(1);
    const owner = await User.findOne({ where: { role: "admin" } });
    const siteName = setting?.siteName || "朋友圈博客";
    const domain = setting?.domain || "";

    const vars: Record<string, string> = {
      siteName: escapeHtml(siteName),
      actorNickname: "测试用户",
      actorAvatar: avatarUrl("test@example.com", 80),
      actionText: "这是一封测试邮件",
      commentContent: "你好！这是一封测试邮件，用于验证 SMTP 配置是否正确。",
      ownerNickname: escapeHtml(owner?.nickname || "博主"),
      ownerAvatar: owner?.avatar
        ? owner.avatar.startsWith("http")
          ? owner.avatar
          : `${domain}${owner.avatar}`
        : avatarUrl(owner?.email || "", 80),
      ownerMessage: "测试邮件发送成功，SMTP 配置正常 ✓",
      postPreview: "测试动态内容预览",
      postUrl: domain || "#",
      ownerTime: formatEmailTime(new Date()),
      commentTime: formatEmailTime(new Date()),
      siteDomain: escapeHtml(
        (domain || siteName).replace(/^https?:\/\//i, "").replace(/\/+$/, "")
      ),
    };

    const templateHtml = setting?.emailTemplate || DEFAULT_EMAIL_TEMPLATE;
    const html = renderTemplate(templateHtml, vars);
    const subject = `测试邮件 - ${siteName}`;

    await ctx.transporter.sendMail({ from: ctx.from, to: ctx.to, subject, html });
    return { success: true, message: `测试邮件已发送至 ${ctx.to}` };
  } catch (err) {
    console.error("[email] 测试邮件发送失败:", err);
    return {
      success: false,
      message: err instanceof Error ? err.message : "发送失败",
    };
  }
}
