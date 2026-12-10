"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { BookUser, Bell, Camera, ChevronDown, ChevronUp, Eye, EyeOff, LayoutDashboard, Link2, Lock, LogOut, Maximize2, Minimize2, MoreVertical, Rss, UserRound, Wifi, WifiOff } from "lucide-react";
import { User as UserType } from "@/lib/mock-data";
import { cravatarUrl } from "@/lib/avatar";
import { getImageUrl } from "@/lib/site-settings-store";
import { PublishModal, type LoggedInUser } from "@/components/TopBar";
import { SocialIcon, getSocialPlatform } from "@/components/SocialIcons";
import AdminNotifications from "@/components/AdminNotifications";
import NotificationBadge from "@/components/NotificationBadge";
import { useDockReveal } from "@/lib/use-dock-reveal";
import { getApiUrl } from "@/lib/api-fetch";
import { groupFriendLinks, shuffleFriendLinks } from "@/lib/friend-links";
import FriendCategoryHeader from "@/components/FriendCategoryHeader";

interface FriendLink {
  id: string;
  isOnline?: boolean | null;
  name: string;
  url: string;
  desc: string;
  email: string;
  avatar: string;
  category?: string;
}

interface RssArticleItem {
  id: string;
  title: string;
  link: string;
  desc: string;
  thumbnail: string;
  pubDate: string;
  source?: { id: string; name: string; avatar: string; url: string };
}

/** 解析友链头像：avatar 优先（邮箱→Cravatar，链接/上传→原值），为空回退 email */
function resolveFriendAvatar(link: { avatar?: string; email?: string }, size = 96): string {
  const avatar = (link.avatar || "").trim();
  if (avatar) {
    if (!avatar.startsWith("http") && avatar.includes("@")) {
      return cravatarUrl(avatar, size);
    }
    return getImageUrl(avatar);
  }
  const email = (link.email || "").trim();
  if (email) return cravatarUrl(email, size);
  return "";
}

/** 解析 RSS 订阅源头像：邮箱→Cravatar，链接/上传→绝对 URL，为空返回空 */
function resolveRssSourceAvatar(source: { avatar?: string }, size = 96): string {
  const avatar = (source.avatar || "").trim();
  if (!avatar) return "";
  if (!avatar.startsWith("http") && avatar.includes("@")) {
    return cravatarUrl(avatar, size);
  }
  return getImageUrl(avatar);
}

interface SiteSettings {
  siteName: string;
  description: string;
  domain: string;
  faviconUrl: string;
  socialLinks: string;
}

const API_URL = getApiUrl();

interface SidebarProps {
  owner: UserType;
}

export default function Sidebar({ owner }: SidebarProps) {
  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [collapsedFriendCategories, setCollapsedFriendCategories] = useState<Set<string>>(new Set());
  const friendGroups = useMemo(() => groupFriendLinks(friendLinks), [friendLinks]);
  const friendCategoriesInitializedRef = useRef(false);
  const [friendsLoaded, setFriendsLoaded] = useState(false);
  const [friendsPage, setFriendsPage] = useState(1);
  const [friendsHasMore, setFriendsHasMore] = useState(false);
  const [friendsLoadingMore, setFriendsLoadingMore] = useState(false);
  const [friendsCollapsed, setFriendsCollapsed] = useState(false);
  const friendsLoadingRef = useRef(false);
  const friendsSentinelRef = useRef<HTMLDivElement>(null);
  const friendsPausedRef = useRef(false);
  const allFriendLinksRef = useRef<FriendLink[]>([]);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    if (friendCategoriesInitializedRef.current || friendGroups.length === 0) return;
    friendCategoriesInitializedRef.current = true;
    if (friendGroups.length > 1) {
      setCollapsedFriendCategories(new Set(friendGroups.slice(1).map((group) => group.category)));
    }
  }, [friendGroups]);

  // 友圈（RSS）文章
  const [rssArticles, setRssArticles] = useState<RssArticleItem[]>([]);
  const [rssLoaded, setRssLoaded] = useState(false);
  const [rssPage, setRssPage] = useState(1);
  const [rssHasMore, setRssHasMore] = useState(false);
  const [rssLoadingMore, setRssLoadingMore] = useState(false);
  const rssLoadingRef = useRef(false);
  const rssSentinelRef = useRef<HTMLDivElement>(null);
  const [sidebarTab, setSidebarTab] = useState<"friends" | "rss">("friends");
  const [loggedIn, setLoggedIn] = useState<LoggedInUser | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { revealed, setHovered } = useDockReveal();

  useEffect(() => {
    setAvatarFailed(false);
  }, [loggedIn]);
  const [showLogin, setShowLogin] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  const [activeDock, setActiveDock] = useState<"profile" | "notifications" | "friends" | "all" | null>(null);
  const [renderedDock, setRenderedDock] = useState<"profile" | "notifications" | "friends" | "all" | null>(null);
  const [pinned, setPinned] = useState(false);
  const [allPinned, setAllPinned] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelDockClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openDock = (key: "profile" | "notifications" | "friends") => {
    cancelDockClose();
    setActiveDock(key);
  };

  const scheduleDockClose = () => {
    if (pinned || activeDock === "all") return;
    cancelDockClose();
    closeTimerRef.current = setTimeout(() => setActiveDock(null), 180);
  };

  const toggleDock = (key: "profile" | "notifications" | "friends") => {
    if (activeDock === key && pinned) {
      setPinned(false);
      setActiveDock(null);
      return;
    }
    setActiveDock(key);
    setPinned(true);
  };

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Element;
      if (userMenuPortalRef.current?.contains(target)) return;
      if (target.closest("[data-dock-root]")) return;
      if (dockRef.current && !dockRef.current.contains(target)) {
        setActiveDock(null);
        setPinned(false);
        setAllPinned(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveDock(null);
        setPinned(false);
        setAllPinned(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      cancelDockClose();
    };
  }, []);

  // 桌面端侧边栏不再跟随主内容同步滚动；改为独立面板滚动。

  // 关闭时保留内容到面板收缩结束，避免内容瞬间消失。
  useEffect(() => {
    if (activeDock) {
      setRenderedDock(activeDock);
      return;
    }
    const timer = setTimeout(() => setRenderedDock(null), 520);
    return () => clearTimeout(timer);
  }, [activeDock]);

  // 面板关闭或切换时，三点菜单同步收起。
  useEffect(() => {
    if (activeDock !== "profile" && activeDock !== "all") setShowUserMenu(false);
  }, [activeDock]);

  // 全局“全部打开 / 全部关闭”控制左右两侧 dock。
  useEffect(() => {
    const onAllDocks = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === "open" || detail === "open-pin") {
        cancelDockClose();
        setActiveDock("all");
        setRenderedDock("all");
        setPinned(detail === "open-pin");
        setAllPinned(detail === "open-pin");
      } else {
        setActiveDock(null);
        setPinned(false);
        setAllPinned(false);
      }
    };
    window.addEventListener("kanle:dock-all", onAllDocks);
    return () => window.removeEventListener("kanle:dock-all", onAllDocks);
  }, []);

  // 全部展开时，鼠标可以自由移动到左右任意卡片；离开所有 dock 才自动收起。
  // 点击后 allPinned = true，变成常驻，直到缩小/点击外部/按 Esc。
  useEffect(() => {
    if (activeDock !== "all" || allPinned) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const onMove = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("[data-dock-root]")) {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        return;
      }
      if (timer) return;
      timer = setTimeout(() => {
        window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "close" }));
      }, 450);
    };

    document.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      document.removeEventListener("mousemove", onMove);
      if (timer) clearTimeout(timer);
    };
  }, [activeDock, allPinned]);

  // Inline login form state
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // 三点菜单（后台管理 / 退出登录）
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const userMenuPortalRef = useRef<HTMLDivElement | null>(null);
  const [userMenuPos, setUserMenuPos] = useState<{ top: number; left: number } | null>(null);

  // Site info from backend /api/settings
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);

  // 点击菜单外部关闭三点菜单
  useEffect(() => {
    if (!showUserMenu) return;
    const onClickAway = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        userMenuRef.current?.contains(target) ||
        userMenuPortalRef.current?.contains(target)
      ) {
        return;
      }
      setShowUserMenu(false);
    };
    document.addEventListener("mousedown", onClickAway);
    return () => document.removeEventListener("mousedown", onClickAway);
  }, [showUserMenu]);

  useEffect(() => {
    // 不传 page/limit，后端会用 RAND() 返回全部友链的随机顺序；
    // 首页先展示 5 条，加载更多从同一份随机列表中继续取，避免重复。
    fetch(`${API_URL}/friends?_=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : { data: [], pagination: { hasMore: false } }))
      .then((data: { data: FriendLink[]; pagination?: { hasMore: boolean } }) => {
        const all = shuffleFriendLinks(Array.isArray(data.data) ? data.data : []);
        allFriendLinksRef.current = all;
        setFriendLinks(all.slice(0, 5));
        setFriendsPage(1);
        setFriendsHasMore(all.length > 5);
      })
      .catch(() => {})
      .finally(() => setFriendsLoaded(true));
  }, []);

  // 友圈 RSS 文章首次加载（切换到 rss tab 时触发）
  const loadRssFirst = useCallback(async () => {
    // 每次切到友圈都重新拉第一页，避免新订阅/新文章被 rssLoaded 缓存挡住。
    try {
      const res = await fetch(`${API_URL}/rss/articles?page=1&limit=10`);
      const data = await res.json();
      if (Array.isArray(data.data)) {
        setRssArticles(data.data);
        setRssHasMore(data.pagination?.hasMore || false);
        setRssPage(1);
      }
    } catch {
      // ignore
    } finally {
      setRssLoaded(true);
    }
  }, []);

  // 友圈分页：加载更多
  const loadMoreRss = useCallback(async () => {
    if (rssLoadingRef.current || !rssHasMore) return;
    rssLoadingRef.current = true;
    setRssLoadingMore(true);
    const nextPage = rssPage + 1;
    try {
      const res = await fetch(`${API_URL}/rss/articles?page=${nextPage}&limit=10`);
      const data = await res.json();
      if (Array.isArray(data.data)) {
        setRssArticles((prev) => [...prev, ...data.data]);
        setRssHasMore(data.pagination?.hasMore || false);
        setRssPage(nextPage);
      }
    } catch {
      // ignore
    } finally {
      setRssLoadingMore(false);
      rssLoadingRef.current = false;
    }
  }, [rssPage, rssHasMore]);

  // 切换到友圈 tab 时加载 RSS
  useEffect(() => {
    if (sidebarTab === "rss") loadRssFirst();
  }, [sidebarTab, loadRssFirst]);

  const loadMoreFriends = useCallback(async () => {
    if (friendsLoadingRef.current || !friendsHasMore) return;
    friendsLoadingRef.current = true;
    setFriendsLoadingMore(true);
    const nextPage = friendsPage + 1;
    try {
      const all = allFriendLinksRef.current;
      const next = all.slice(friendsPage * 5, nextPage * 5);
      if (next.length > 0) {
        setFriendLinks((prev) => [...prev, ...next]);
        setFriendsPage(nextPage);
        setFriendsHasMore(nextPage * 5 < all.length);
      } else {
        setFriendsHasMore(false);
      }
    } finally {
      setFriendsLoadingMore(false);
      friendsLoadingRef.current = false;
    }
  }, [friendsPage, friendsHasMore]);

  const collapseFriends = useCallback(() => {
    // 收起后暂停自动加载，否则 sentinel 仍在视口内会立刻再次展开，
    // 表现就是点一下闪一下又回来。
    friendsPausedRef.current = true;
    setFriendsCollapsed(true);
    setFriendsPage(1);
    setFriendLinks(allFriendLinksRef.current.slice(0, 5));
    setFriendsHasMore(allFriendLinksRef.current.length > 5);
  }, []);

  const expandFriends = useCallback(() => {
    friendsPausedRef.current = false;
    setFriendsCollapsed(false);
    const all = allFriendLinksRef.current;
    const firstBatch = Math.min(10, all.length);
    setFriendLinks(all.slice(0, firstBatch));
    setFriendsPage(firstBatch <= 5 ? 1 : 2);
    setFriendsHasMore(all.length > firstBatch);
  }, []);

  // 用户重新滚动友链面板时恢复自动加载
  useEffect(() => {
    const target: HTMLElement | Window = sidebarScrollRef.current || window;
    const resume = () => {
      friendsPausedRef.current = false;
    };
    target.addEventListener("scroll", resume, { passive: true });
    window.addEventListener("wheel", resume, { passive: true });
    window.addEventListener("touchmove", resume, { passive: true });
    return () => {
      target.removeEventListener("scroll", resume);
      window.removeEventListener("wheel", resume);
      window.removeEventListener("touchmove", resume);
    };
  }, []);

  // 友链滚动到底部自动加载
  useEffect(() => {
    if (sidebarTab !== "friends" || !friendsHasMore || friendsLoadingMore) return;
    const sentinel = friendsSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !friendsPausedRef.current) loadMoreFriends();
      },
      { root: null, rootMargin: "160px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sidebarTab, friendsHasMore, friendsLoadingMore, loadMoreFriends]);

  // 友圈滚动到底部自动加载
  useEffect(() => {
    if (sidebarTab !== "rss" || !rssHasMore || rssLoadingMore) return;
    const sentinel = rssSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMoreRss();
      },
      { root: null, rootMargin: "160px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sidebarTab, rssHasMore, rssLoadingMore, loadMoreRss]);

  useEffect(() => {
    fetch(`${API_URL}/settings`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SiteSettings | null) => {
        if (data) setSiteSettings(data);
      })
      .catch(() => {})
      .finally(() => setSettingsLoaded(true));
  }, []);

  // Restore login from localStorage
  useEffect(() => {
    const token = localStorage.getItem("admin_token");
    const nickname = localStorage.getItem("admin_nickname");
    const email = localStorage.getItem("admin_email") || "";
    const avatar = localStorage.getItem("admin_avatar") || "";
    const cover = localStorage.getItem("admin_cover") || "";
    const bio = localStorage.getItem("admin_bio") || "";
    const website = localStorage.getItem("admin_website") || "";
    if (token && nickname) {
      setLoggedIn({ token, nickname, email, avatar, cover, bio, website });
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    localStorage.removeItem("admin_nickname");
    localStorage.removeItem("admin_email");
    localStorage.removeItem("admin_avatar");
    localStorage.removeItem("admin_cover");
    localStorage.removeItem("admin_bio");
    localStorage.removeItem("admin_website");
    setLoggedIn(null);
    window.location.reload();
  };

  const toggleUserMenu = () => {
    if (showUserMenu) {
      setShowUserMenu(false);
      return;
    }
    const rect = userMenuButtonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 144;
    setUserMenuPos({
      top: Math.min(rect.bottom + 6, window.innerHeight - 116),
      left: Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8),
    });
    setShowUserMenu(true);
  };

  const handleLogin = async () => {
    if (!account.trim() || !password.trim()) {
      setLoginError("请输入用户名和密码");
      return;
    }
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.message || "登录失败");
        return;
      }
      localStorage.setItem("admin_token", data.token);
      localStorage.setItem("admin_nickname", data.user.nickname);
      localStorage.setItem("admin_email", data.user.email);
      localStorage.setItem("admin_avatar", data.user.avatar || "");
      localStorage.setItem("admin_cover", data.user.cover || "");
      localStorage.setItem("admin_bio", data.user.bio || "");
      localStorage.setItem("admin_website", data.user.website || "");
      setLoggedIn({
        token: data.token,
        nickname: data.user.nickname,
        email: data.user.email,
        avatar: data.user.avatar || "",
        cover: data.user.cover || "",
        bio: data.user.bio || "",
        website: data.user.website || "",
      });
      setShowLogin(false);
      setAccount("");
      setPassword("");
      setLoginError("");
      // 同步历史点赞记录的昵称为当前登录昵称，并刷新页面以获取最新数据
      if (data.user.email && data.user.nickname) {
        fetch(`${API_URL}/posts/likes/update-name`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: data.user.email, newName: data.user.nickname }),
        }).finally(() => window.location.reload());
      } else {
        window.location.reload();
      }
    } catch {
      setLoginError("网络错误，请稍后重试");
    } finally {
      setLoginLoading(false);
    }
  };

  // Parse social links from JSON
  let socialLinks: Array<{ type: string; url: string }> = [];
  try {
    const parsed = JSON.parse(siteSettings?.socialLinks || "[]");
    if (Array.isArray(parsed)) {
      socialLinks = parsed.filter((l: { type: string; url: string }) => l.type);
    }
  } catch {
    socialLinks = [];
  }

  const dockRevealed = revealed || activeDock !== null;

  return (
    <div
      ref={dockRef}
      data-sidebar
      data-dock-root
      className={`dock-beads hidden xl:flex xl:fixed xl:z-30 xl:items-center xl:gap-3 ${activeDock === "all" ? "xl:left-[calc(50%+308px)] xl:top-6 xl:translate-y-0" : "xl:left-[calc(50%+314px)] xl:top-[35%] xl:-translate-y-1/2"} ${dockRevealed ? "dock-beads--shown dock-revealed" : "dock-beads--hidden pointer-events-none"}`}
      onMouseEnter={() => {
        setHovered(true);
        cancelDockClose();
      }}
      onMouseLeave={() => {
        setHovered(false);
        scheduleDockClose();
      }}
    >
      {/* 右侧圆球：全部打开 / 全部关闭 / 个人资料 / 通知 / 友链 */}
      <div className={activeDock === "all" ? "absolute bottom-3 left-3 z-10" : "flex flex-col items-center gap-3"}>
        {activeDock !== "all" && (
          <>
            <button
              type="button"
              onClick={() => toggleDock("profile")}
              onMouseEnter={() => openDock("profile")}
              aria-label="展开个人资料和登录"
              title={loggedIn ? "个人资料" : "登录"}
              className={`dock-bead ${activeDock === "profile" ? "is-active" : ""}`}
            >
              {loggedIn && (loggedIn.avatar || owner.avatar) && !avatarFailed ? (
                <img
                  src={getImageUrl(loggedIn.avatar || owner.avatar)}
                  alt=""
                  draggable={false}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <UserRound className="relative h-[18px] w-[18px]" />
              )}
            </button>

            {loggedIn && (
              <button
                type="button"
                onClick={() => toggleDock("notifications")}
                onMouseEnter={() => openDock("notifications")}
                aria-label="展开通知"
                title="通知"
                className={`dock-bead ${activeDock === "notifications" ? "is-active" : ""}`}
              >
                <Bell className="relative h-[18px] w-[18px]" />
                <NotificationBadge />
              </button>
            )}

            {(!friendsLoaded || friendLinks.length > 0) && (
              <button
                type="button"
                onClick={() => toggleDock("friends")}
                onMouseEnter={() => openDock("friends")}
                aria-label="展开友链和友圈"
                title="友链 / 友圈"
                className={`dock-bead ${activeDock === "friends" ? "is-active" : ""}`}
              >
                <Link2 className="relative h-[18px] w-[18px]" />
              </button>
            )}

            <div className="my-0.5 h-px w-6 rounded-full bg-black/10 dark:bg-white/15" />
          </>
        )}

        <button
          type="button"
          onClick={() => {
            if (activeDock === "all" && allPinned) {
              window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "close" }));
            } else {
              window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open-pin" }));
            }
          }}
          onMouseEnter={() => {
            if (activeDock !== "all") {
              window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open" }));
            }
          }}
          aria-label={activeDock === "all" ? (allPinned ? "全部收起" : "固定全部展开") : "全部展开"}
          title={activeDock === "all" ? (allPinned ? "全部收起" : "固定全部展开") : "全部展开"}
          className={`dock-bead ${activeDock === "all" ? "is-active" : ""}`}
        >
          {activeDock === "all" ? (
            <Minimize2 className="relative h-[18px] w-[18px]" />
          ) : (
            <Maximize2 className="relative h-[18px] w-[18px]" />
          )}
        </button>
      </div>

      {/* 面板从右侧圆球向左展开 */}
      <div className={activeDock === "all" ? "relative" : "absolute left-full top-1/2 ml-3 -translate-y-1/2"}>
      <div
        className={`kanle-dock-panel ${activeDock === "all" ? "is-all bg-transparent" : "bg-white/70 backdrop-blur-2xl backdrop-saturate-150 dark:bg-[#2b2b30]/65"} relative overflow-hidden rounded-[24px] transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          activeDock === "all" ? "w-[clamp(260px,calc(50vw-390px),320px)]" : "w-[240px] xl:w-[260px]"
        } origin-left ${
          activeDock ? "translate-x-0 scale-100 opacity-100" : "pointer-events-none translate-x-2 scale-[0.98] opacity-0"
        }`}
        onPointerDown={() => {
          if (activeDock === "all") {
            if (!allPinned) window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open-pin" }));
          } else {
            setPinned(true);
          }
        }}
        onFocusCapture={() => {
          if (activeDock === "all") {
            if (!allPinned) window.dispatchEvent(new CustomEvent("kanle:dock-all", { detail: "open-pin" }));
          } else {
            setPinned(true);
          }
        }}
      >
        <div ref={sidebarScrollRef} className={`no-scrollbar ${activeDock === "all" ? "max-h-[calc(100vh-1.5rem)] space-y-3 overflow-y-auto px-3 pb-16 pt-0" : "max-h-[min(72vh,680px)] space-y-3 overflow-y-auto p-3"}`}>
          {/* Owner info card */}
          <div className={`sidebar-card p-4 ${renderedDock === "profile" || renderedDock === "all" ? "" : "hidden"}`}>
          {/* Social links */}
          {!settingsLoaded ? (
            <div className="flex flex-wrap justify-center gap-2.5">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-9 w-9 animate-pulse rounded-xl bg-wechat-bubble dark:bg-white/5" />
              ))}
            </div>
          ) : socialLinks.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-2.5">
              {socialLinks.map((link, idx) => {
                const platform = getSocialPlatform(link.type);
                const hasUrl = !!link.url;
                const href = !hasUrl
                  ? undefined
                  : link.type === "email"
                    ? `mailto:${link.url}`
                    : link.url;
                return (
                  <a
                    key={idx}
                    href={href}
                    target={hasUrl ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    title={platform?.label || link.type}
                    className={`social-icon-link flex h-9 w-9 items-center justify-center rounded-xl bg-wechat-bubble transition-all ${
                      hasUrl
                        ? "hover:scale-110 hover:bg-wechat-hover dark:bg-white/5 dark:hover:bg-white/10 cursor-pointer"
                        : "opacity-60 cursor-default dark:bg-white/5"
                    }`}
                    style={{
                      "--social-color": platform?.color || "#576b95",
                      "--social-color-dark": platform?.darkColor || platform?.color || "#576b95",
                    } as CSSProperties}
                  >
                    <SocialIcon type={link.type} className="h-[18px] w-[18px]" />
                  </a>
                );
              })}
            </div>
          ) : null}

          {/* Auth buttons: login / publish / logout */}
          <div className={socialLinks.length > 0 ? "mt-3 border-t border-black/5 pt-3 dark:border-white/5" : ""}>
            {loggedIn ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPublish(true)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-wechat-nickname/10 px-3 py-2 text-xs font-medium text-wechat-nickname transition-colors hover:bg-wechat-nickname/20"
                >
                  <Camera className="h-3.5 w-3.5" />
                  发表动态
                </button>
                {/* 三点菜单：后台管理 + 退出登录（通过 Portal 渲染，避免被玻璃面板裁切） */}
                <div ref={userMenuRef} className="relative">
                  <button
                    ref={userMenuButtonRef}
                    type="button"
                    onClick={toggleUserMenu}
                    className="flex items-center justify-center rounded-lg bg-wechat-hover px-3 py-2 text-wechat-time transition-colors hover:bg-gray-300 dark:bg-white/5 dark:hover:bg-white/10"
                    title="更多"
                    aria-label="更多操作"
                    aria-expanded={showUserMenu}
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : showLogin ? (
              <div className="space-y-2.5">
                <div className="relative">
                  <UserRound className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-wechat-time" />
                  <input
                    type="text"
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                    placeholder="用户名或邮箱"
                    className="w-full rounded-lg border border-wechat-border bg-wechat-bubble py-2 pl-8 pr-3 text-[13px] text-wechat-text transition-colors placeholder:text-wechat-time focus:border-wechat-nickname focus:bg-wechat-white focus:outline-none"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-wechat-time" />
                  <input
                    type={showPwd ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                    placeholder="密码"
                    className="w-full rounded-lg border border-wechat-border bg-wechat-bubble py-2 pl-8 pr-8 text-[13px] text-wechat-text transition-colors placeholder:text-wechat-time focus:border-wechat-nickname focus:bg-wechat-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-wechat-time hover:text-wechat-text"
                  >
                    {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                {loginError && <p className="text-xs text-red-500">{loginError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleLogin}
                    disabled={loginLoading}
                    className="flex-1 rounded-lg bg-black py-2 text-[13px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50 dark:bg-white dark:text-black"
                  >
                    {loginLoading ? "登录中..." : "登录"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowLogin(false);
                      setLoginError("");
                      setAccount("");
                      setPassword("");
                    }}
                    className="rounded-lg bg-wechat-hover px-3 py-2 text-[13px] font-medium text-wechat-time transition-colors hover:bg-gray-300 dark:bg-white/30 dark:hover:bg-white/30"
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowLogin(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-wechat-nickname/10 px-3 py-2 text-xs font-medium text-wechat-nickname transition-colors hover:bg-wechat-nickname/20"
              >
                <UserRound className="h-3.5 w-3.5" />
                登录
              </button>
            )}
          </div>
        </div>

        {/* Notifications card — 仅登录博主可见 */}
        {loggedIn && (
          <div className={renderedDock === "notifications" || renderedDock === "all" ? "" : "hidden"}>
            <AdminNotifications variant="sidebar" active={renderedDock === "notifications" || renderedDock === "all"} />
          </div>
        )}

        {/* Friend links / RSS card — 仅在有友链时显示 */}
        {(!friendsLoaded || friendLinks.length > 0) && (
          <div className={`sidebar-card p-4 ${renderedDock === "friends" || renderedDock === "all" ? "" : "hidden"}`}>
            {/* 友链/友圈 切换 tab：轻量细线，不再用黑色胶囊 */}
            <div className="mb-2 flex items-center gap-5 border-b border-black/[0.045] dark:border-white/[0.07]">
              <button
                onClick={() => setSidebarTab("friends")}
                className={`relative -mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors ${
                  sidebarTab === "friends"
                    ? "border-wechat-text text-wechat-text"
                    : "border-transparent text-wechat-time hover:text-wechat-text"
                }`}
              >
                友链
              </button>
              <button
                onClick={() => setSidebarTab("rss")}
                className={`relative -mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors ${
                  sidebarTab === "rss"
                    ? "border-wechat-text text-wechat-text"
                    : "border-transparent text-wechat-time hover:text-wechat-text"
                }`}
              >
                友圈
              </button>
            </div>

            {/* 友链列表 */}
            {sidebarTab === "friends" && (
              <>
                {!friendsLoaded ? (
                  <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3 py-2.5">
                        <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-wechat-bubble dark:bg-white/5" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3 w-1/2 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                          <div className="h-2.5 w-3/4 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {friendGroups.map((group) => {
                      const collapsed = collapsedFriendCategories.has(group.category);
                      const showHeader = friendGroups.length > 1 || group.category !== "其他";
                      return (
                        <section key={group.category}>
                          {showHeader && (
                            <FriendCategoryHeader
                              category={group.category}
                              count={group.links.length}
                              expanded={!collapsed}
                              onToggle={() =>
                                setCollapsedFriendCategories((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(group.category)) next.delete(group.category);
                                  else next.add(group.category);
                                  return next;
                                })
                              }
                            />
                          )}
                          <div
                            className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                              collapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
                            }`}
                          >
                            <div className="overflow-hidden">
                              <ul className="divide-y divide-black/[0.04] dark:divide-white/[0.06]">
                                {group.links.map((link) => (
                                  <li key={link.id}>
                                    <a
                                      href={link.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="group flex items-center gap-2.5 py-2 pl-1.5"
                                    >
                                      <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-wechat-bubble dark:bg-white/5">
                                        {resolveFriendAvatar(link, 72) ? (
                                          <Image
                                            src={resolveFriendAvatar(link, 72)}
                                            alt={link.name}
                                            fill
                                            className="friend-avatar-img object-cover"
                                            sizes="32px"
                                            unoptimized
                                            onLoad={(e) => e.currentTarget.classList.add("is-loaded")}
                                            onError={(e) => e.currentTarget.classList.add("is-loaded")}
                                          />
                                        ) : (
                                          <div className="flex h-full w-full items-center justify-center">
                                            <BookUser className="h-4 w-4 text-wechat-time" />
                                          </div>
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-[12px] font-medium text-wechat-text transition-colors group-hover:text-wechat-nickname">
                                          {link.name}
                                        </p>
                                        {link.desc && (
                                          <p className="mt-0.5 truncate text-[10.5px] text-wechat-time">
                                            {link.desc}
                                          </p>
                                        )}
                                      </div>
                                      {link.isOnline === false ? (
  <WifiOff className="h-3.5 w-3.5 shrink-0 text-wechat-time" aria-label="WiFi 离线" />
) : (
  <Wifi
    className={`h-3.5 w-3.5 shrink-0 text-wechat-time ${link.isOnline === true ? "" : "opacity-30"}`}
    aria-label={link.isOnline === true ? "WiFi 在线" : "WiFi 未检测"}
  />
)}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </section>
                      );
                    })}
                    {friendsLoadingMore &&
                      [...Array(2)].map((_, i) => (
                        <div key={`fsk-${i}`} className="flex items-center gap-3 py-2.5 pl-2">
                          <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-wechat-bubble dark:bg-white/5" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3 w-1/2 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                            <div className="h-2.5 w-3/4 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
                {friendsLoadingMore && (
                  <div className="flex items-center justify-center py-3 text-[11px] text-wechat-time">
                    <span className="animate-pulse">正在加载中...</span>
                  </div>
                )}
                <div ref={friendsSentinelRef} className="h-1" />
                {(friendsCollapsed || friendLinks.length > 5) && (
                  <div className="flex items-center justify-center pt-2 text-[11px]">
                    {friendsCollapsed ? (
                      <button
                        type="button"
                        onClick={expandFriends}
                        className="flex items-center gap-0.5 text-wechat-time/70 transition-colors hover:text-wechat-text"
                      >
                        展开全部
                        <ChevronDown className="h-3 w-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={collapseFriends}
                        className="flex items-center gap-0.5 text-wechat-time/70 transition-colors hover:text-wechat-text"
                      >
                        收起
                        <ChevronUp className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            {/* 友圈（RSS）文章列表 */}
            {sidebarTab === "rss" && (
              <>
                {!rssLoaded ? (
                  <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-start gap-3 py-2.5">
                        <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-wechat-bubble dark:bg-white/5" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3 w-2/3 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                          <div className="h-2.5 w-1/2 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : rssArticles.length === 0 ? (
                  <div className="py-6 text-center text-xs text-wechat-time">暂无友圈文章</div>
                ) : (
                  <ul className="divide-y divide-black/[0.04] dark:divide-white/[0.06]">
                    {rssArticles.map((article) => (
                      <li key={article.id}>
                        <a
                          href={article.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-start gap-3 py-2.5"
                        >
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-wechat-bubble dark:bg-white/5">
                            <div className="flex h-full w-full items-center justify-center">
                              <Rss className="h-4 w-4 text-wechat-time" />
                            </div>
                            {(article.thumbnail || (article.source && resolveRssSourceAvatar(article.source, 72))) && (
                              <img
                                src={article.thumbnail || resolveRssSourceAvatar(article.source!, 72)}
                                alt={article.title}
                                className="absolute inset-0 h-full w-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-[13px] font-medium leading-[1.55] text-wechat-text transition-colors group-hover:text-wechat-nickname">
                              {article.title}
                            </p>
                            <div className="mt-1 flex items-center gap-1 text-[10px] text-wechat-time/80">
                              {article.source?.name && <span className="truncate">{article.source.name}</span>}
                              {article.source?.name && article.pubDate && <span>·</span>}
                              {article.pubDate && (
                                <span>{new Date(article.pubDate).toLocaleDateString("zh-CN", { month: "long", day: "numeric" })}</span>
                              )}
                            </div>
                          </div>
                          
                        </a>
                      </li>
                    ))}
                    {rssLoadingMore &&
                      [...Array(2)].map((_, i) => (
                        <li key={`rsk-${i}`} className="flex items-start gap-3 py-2.5">
                          <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-wechat-bubble dark:bg-white/5" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3 w-2/3 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                            <div className="h-2.5 w-1/2 animate-pulse rounded bg-wechat-bubble dark:bg-white/5" />
                          </div>
                        </li>
                      ))}
                  </ul>
                )}
                {rssLoadingMore && (
                  <div className="flex items-center justify-center py-3 text-[11px] text-wechat-time">
                    <span className="animate-pulse">正在加载中...</span>
                  </div>
                )}
                <div ref={rssSentinelRef} className="h-1" />
              </>
            )}
          </div>
        )}
      </div>

      </div>
      </div>

      {/* 三点菜单 Portal：固定在视口上，不受玻璃面板 overflow 裁切 */}
      {showUserMenu && userMenuPos && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={userMenuPortalRef}
            style={{ position: "fixed", top: userMenuPos.top, left: userMenuPos.left }}
            className="animate-dropdown-in z-[10000] w-36 overflow-hidden rounded-xl border border-wechat-border bg-wechat-white shadow-xl dark:border-white/10 dark:bg-[#2c2c30]"
          >
            <Link
              href="/admin"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShowUserMenu(false)}
              className="flex items-center gap-2 px-3.5 py-2.5 text-xs text-wechat-text transition-colors hover:bg-wechat-hover dark:hover:bg-white/10"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              后台管理
            </Link>
            <div className="h-px bg-wechat-border dark:bg-white/30" />
            <button
              type="button"
              onClick={() => {
                setShowUserMenu(false);
                handleLogout();
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2.5 text-xs text-red-500 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              退出登录
            </button>
          </div>,
          document.body
        )}

      {/* Publish Modal */}
      {showPublish && loggedIn && (
        <PublishModal
          token={loggedIn.token}
          onClose={() => setShowPublish(false)}
          onPublished={() => {
            setShowPublish(false);
            window.dispatchEvent(new CustomEvent("post-published"));
          }}
        />
      )}
    </div>
  );
}
