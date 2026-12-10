export interface FriendLinkLike {
  category?: string | null;
}

export interface FriendLinkGroup<T> {
  category: string;
  links: T[];
}

/**
 * 按后台填写的分类整理友链。
 * - 空分类归入「其他」
 * - 有分类的按中文名称排序
 * - 「其他」永远排最后
 * - 组内保持接口返回顺序
 */
export function groupFriendLinks<T extends FriendLinkLike>(
  links: T[]
): FriendLinkGroup<T>[] {
  const map = new Map<string, T[]>();
  for (const link of links) {
    const raw = (link.category || "").trim();
    const category = raw || "其他";
    const group = map.get(category);
    if (group) group.push(link);
    else map.set(category, [link]);
  }
  return Array.from(map.entries())
    .map(([category, groupLinks]) => ({ category, links: groupLinks }))
    .sort((a, b) => {
      if (a.category === "其他") return 1;
      if (b.category === "其他") return -1;
      return a.category.localeCompare(b.category, "zh-CN");
    });
}

/** Fisher-Yates 洗牌，作为后端随机排序的兜底 */
export function shuffleFriendLinks<T>(links: T[]): T[] {
  const next = [...links];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
