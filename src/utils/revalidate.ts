/**
 * 触发 Next.js 按需重验证（revalidatePath）。
 * fire-and-forget：不阻塞 API 响应，错误静默处理。
 * 后端写操作（发动态/点赞/评论等）后调用，使所有用户刷新即可看到最新数据。
 */
export async function triggerRevalidate(): Promise<void> {
  const rawClientUrl =
    process.env.CLIENT_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const clientUrls = rawClientUrl
    .split(",")
    .map((url) => url.trim().replace(/\/$/, ""))
    .filter((url) => url.startsWith("http"));

  const secrets = Array.from(
    new Set(
      [
        process.env.REVALIDATE_SECRET,
        "change-me-revalidate",
        "kanle-revalidate",
      ].filter((value): value is string => Boolean(value))
    )
  );

  for (const clientUrl of clientUrls) {
    for (const secret of secrets) {
      try {
        const res = await fetch(`${clientUrl}/api/revalidate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secret }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) return;
      } catch {
        // 继续尝试下一个域名/密钥
      }
    }
  }
}