import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";
import GlobalMusicManager from "@/components/GlobalMusicManager";
import MusicFloatingCard from "@/components/MusicFloatingCard";
import AnalyticsInjector from "@/components/AnalyticsInjector";
import SiteSettingsSync from "@/components/SiteSettingsSync";
import DesktopDecorationsGate from "@/components/DesktopDecorationsGate";
import RouteLoading from "@/components/RouteLoading";
import RouteTransition from "@/components/RouteTransition";
import ExternalLinkGuard from "@/components/ExternalLinkGuard";
import AvatarFallback from "@/components/AvatarFallback";
import ScrollPerformance from "@/components/ScrollPerformance";
import SiteIntro from "@/components/SiteIntro";
import EmojiFadeController from "@/components/EmojiFadeController";
import { getApiUrl } from "@/lib/api-fetch";

export const revalidate = 60;

const API_URL = getApiUrl();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export async function generateMetadata(): Promise<Metadata> {
  // Fetch site settings first; fall back to owner profile, then defaults.
  let siteName = "朋友圈博客";
  let description = "一个像微信朋友圈一样的个人博客";
  let keywords = "";
  let domain = "";
  let ogImage = "";
  let faviconUrl = "";

  try {
    const [settingsRes, ownerRes] = await Promise.all([
      fetch(`${API_URL}/settings`, { next: { revalidate: 60 } }),
      fetch(`${API_URL}/users/owner`, { next: { revalidate: 60 } }),
    ]);

    if (settingsRes.ok) {
      const settings = await settingsRes.json();
      if (settings.siteName) siteName = settings.siteName;
      if (settings.description) description = settings.description;
      if (settings.keywords) keywords = settings.keywords;
      if (settings.domain) domain = settings.domain;
      if (settings.ogImage) ogImage = settings.ogImage;
      if (settings.faviconUrl) faviconUrl = settings.faviconUrl;
    }

    if (ownerRes.ok) {
      const owner = await ownerRes.json();
      // If site settings are at defaults, use owner's nickname/bio as fallback
      if (siteName === "朋友圈博客" && owner.nickname) siteName = owner.nickname;
      if (description === "一个像微信朋友圈一样的个人博客" && owner.bio) {
        description = owner.bio;
      }
    }
  } catch {
    // use defaults
  }

  const metadata: Metadata = {
    title: siteName,
    description,
  };

  // EdgeOne 等前后端分离部署：媒体资源在后端域名，页面/域名在前端。
  const assetOrigin = (process.env.NEXT_PUBLIC_BACKEND_ORIGIN || "").replace(/\/$/, "") || domain;
  const absoluteAsset = (url: string) => (url.startsWith("http") ? url : `${assetOrigin}${url}`);

  if (faviconUrl) {
    const faviconFullUrl = absoluteAsset(faviconUrl);
    metadata.icons = {
      icon: faviconFullUrl,
      shortcut: faviconFullUrl,
      apple: faviconFullUrl,
    };
  }

  if (keywords) {
    metadata.keywords = keywords.split(",").map((k) => k.trim()).filter(Boolean);
  }

  if (domain) {
    metadata.metadataBase = new URL(domain);
  }

  if (ogImage) {
    const ogImageUrl = absoluteAsset(ogImage);
    metadata.openGraph = {
      title: siteName,
      description,
      images: [{ url: ogImageUrl }],
    };
  }

  return metadata;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // 获取站点设置中的自定义字体链接；留空则使用内嵌 HarmonyOS Sans 字体（globals.css 中的 @font-face）
  let fontUrl = "";
  let rssEnabled = true;
  let analyticsCode = "";
  let introAnimationMode = "ai";
  try {
    const settingsRes = await fetch(`${API_URL}/settings`, { next: { revalidate: 60 } });
    if (settingsRes.ok) {
      const settings = await settingsRes.json();
      if (settings.fontUrl) fontUrl = settings.fontUrl;
      if (typeof settings.rssEnabled === "boolean") rssEnabled = settings.rssEnabled;
      if (settings.analyticsCode) analyticsCode = settings.analyticsCode;
      if (settings.introAnimationMode) introAnimationMode = String(settings.introAnimationMode);
    }
  } catch {
    // use default embedded font
  }

  return (
    <html lang="zh-CN" className="h-full antialiased" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/HarmonyOS_Sans_Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {rssEnabled && (
          <link rel="alternate" type="application/rss+xml" title="RSS 订阅" href="/feed" />
        )}
        {fontUrl && (
          <link rel="stylesheet" href={fontUrl} />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{
  if(location.pathname.indexOf('/admin')===0)return;
  var d=document.documentElement;
  var introPreview=null;
  try{introPreview=sessionStorage.getItem('kanle-intro-mode-preview');}catch(e){}
  window.__KANLE_INTRO_MODE__=(introPreview==='ai'||introPreview==='blur'||introPreview==='off')?introPreview:${JSON.stringify(introAnimationMode)};
  if(window.__KANLE_INTRO_MODE__==='off')return;
  var skipIntro=false;
  try{if(sessionStorage.getItem('kanle-skip-intro')==='1')skipIntro=true;}catch(e){}
  var navEntry=performance.getEntriesByType('navigation')[0];
  if(skipIntro||(navEntry&&navEntry.type==='back_forward')){
    // 返回时不要 AI 对话动画，但不能白屏：盖一层纯呼吸遮罩
    var veil=document.createElement('div');
    veil.style.cssText='position:fixed;inset:0;z-index:9999;pointer-events:none;background:var(--wechat-bg,#f5f5f5)';
    d.appendChild(veil);
    try{veil.animate([{opacity:0.55},{opacity:1}],{duration:900,direction:'alternate',iterations:Infinity});}catch(e){}
    var removeVeil=function(){if(veil.parentNode)veil.parentNode.removeChild(veil);};
    if(document.readyState==='complete')setTimeout(removeVeil,300);
    else window.addEventListener('load',function(){setTimeout(removeVeil,300);},{once:true});
    setTimeout(removeVeil,5000);
    return;
  }
  if(window.__KANLE_INTRO_MODE__==='blur'){
    d.classList.add('site-intro-blur-active');
    var revealBlur=function(){
      if(!d.classList.contains('site-intro-blur-active'))return;
      d.classList.add('site-intro-blur-revealing');
      setTimeout(function(){d.classList.remove('site-intro-blur-active','site-intro-blur-revealing')},1500);
    };
    if(document.readyState==='complete')setTimeout(revealBlur,500);
    else window.addEventListener('load',function(){setTimeout(revealBlur,300)},{once:true});
    setTimeout(revealBlur,3500);
    return;
  }
  d.classList.add('site-intro-active');
  var root=document.getElementById('site-intro');
  if(!root){
    root=document.createElement('div');
    root.id='site-intro';
    root.className='site-intro';
    root.setAttribute('aria-hidden','true');
    root.innerHTML='<div class="site-intro-mask" style="position:absolute;inset:0;background:var(--wechat-bg,#f5f5f5)"></div>'
      +'<div class="site-intro-chat">'
      +'<div class="site-intro-row site-intro-row--user"><div class="site-intro-bubble site-intro-bubble--user">'
      +'<span id="site-intro-prefix"></span><span id="site-intro-tail" class="site-intro-underline"></span>'
      +'<span id="site-intro-cursor" class="site-intro-cursor"></span></div></div>'
      +'<div class="site-intro-row site-intro-row--ai"><div class="site-intro-bubble site-intro-bubble--ai">'
      +'<span id="site-intro-dot" class="site-intro-dot"></span></div></div></div>';
    d.appendChild(root);
  }
  setTimeout(function(){if(d.classList.contains('site-intro-active')&&!d.classList.contains('site-intro-revealing')){d.classList.add('site-intro-revealing');setTimeout(function(){d.classList.remove('site-intro-active','site-intro-revealing')},2600)}},12000);
}catch(e){}})();`,
          }}
        />
      </head>
      <body suppressHydrationWarning className="min-h-full bg-white text-wechat-text dark:bg-wechat-bg">
        {/* 统计 SDK 被网络拦截时，防止 LA.init 抛错影响页面脚本。 */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.LA=window.LA||{init:function(){},track:function(){},event:function(){},pageview:function(){}};",
          }}
        />
        <AnalyticsInjector code={analyticsCode} />
        <SiteSettingsSync />
        <AvatarFallback />
        <ScrollPerformance />
        <script dangerouslySetInnerHTML={{ __html: `(function(){var r=sessionStorage.getItem('__chunkReload');if(r){try{var t=parseInt(r);if(Date.now()-t<60000){sessionStorage.removeItem('__chunkReload');return}}catch(e){}}window.addEventListener('error',function(e){var m=e&&e.message||'';var t=e&&e.target&&e.target.tagName;if((m.indexOf('ChunkLoadError')>=0||m.indexOf('Loading chunk')>=0||m.indexOf('Loading CSS chunk')>=0)&&(e.target&&(e.target.src||e.target.href))){sessionStorage.setItem('__chunkReload',Date.now().toString());window.location.reload()}});window.addEventListener('unhandledrejection',function(e){var m=e&&e.reason&&(e.reason.message||e.reason)||'';if(m.indexOf('ChunkLoadError')>=0||m.indexOf('Loading chunk')>=0){sessionStorage.setItem('__chunkReload',Date.now().toString());window.location.reload()}})})();` }} />
        <ThemeProvider>
          <DesktopDecorationsGate />
          <RouteLoading />
          <RouteTransition />
          <ExternalLinkGuard />
          <GlobalMusicManager />
          <MusicFloatingCard />
          <div id="site-shell">{children}</div>
          <EmojiFadeController />
        </ThemeProvider>

        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
  try {
    if (location.pathname.indexOf('/admin') === 0) return;
    if (window.__KANLE_INTRO_MODE__ !== 'ai') return;
    try {
      if (sessionStorage.getItem('kanle-skip-intro') === '1') {
        sessionStorage.removeItem('kanle-skip-intro');
        return;
      }
    } catch (e) {}
    var navEntry = performance.getEntriesByType('navigation')[0];
    if (navEntry && navEntry.type === 'back_forward') return;
    var doc = document.documentElement;
    // head 里已经先创建了遮罩，确保首屏不会先闪出页面内容。
    var root = document.getElementById('site-intro');
    if (!root) {
      root = document.createElement('div');
      root.id = 'site-intro';
      root.className = 'site-intro';
      root.setAttribute('aria-hidden', 'true');
      root.innerHTML = '<div class="site-intro-mask"></div>'
        + '<div class="site-intro-chat">'
        + '<div class="site-intro-row site-intro-row--user">'
        + '<div class="site-intro-bubble site-intro-bubble--user">'
        + '<span id="site-intro-prefix"></span>'
        + '<span id="site-intro-tail" class="site-intro-underline"></span>'
        + '<span id="site-intro-cursor" class="site-intro-cursor"></span>'
        + '</div></div>'
        + '<div class="site-intro-row site-intro-row--ai">'
        + '<div class="site-intro-bubble site-intro-bubble--ai">'
        + '<span id="site-intro-dot" class="site-intro-dot"></span>'
        + '</div></div></div>';
      doc.appendChild(root);
    }
    var finished = false;
    doc.classList.add('site-intro-active');
    var classObserver = new MutationObserver(function() {
      if (!finished && !doc.classList.contains('site-intro-active')) {
        doc.classList.add('site-intro-active');
      }
    });
    classObserver.observe(doc, { attributes: true, attributeFilter: ['class'] });
    var prefixEl = document.getElementById('site-intro-prefix');
    var tailEl = document.getElementById('site-intro-tail');
    var cursorEl = document.getElementById('site-intro-cursor');
    var dotEl = document.getElementById('site-intro-dot');
    if (!prefixEl || !tailEl || !dotEl) return;

    // 等页面真正加载完再展开，避免动画结束后才看到页面闪一下。
    var pageReady = document.readyState === 'complete';
    if (!pageReady) {
      window.addEventListener('load', function() { pageReady = true; }, { once: true });
      setTimeout(function() { pageReady = true; }, 4000);
    }

    function clipText(value, count) {
      var clean = String(value || '').replace(/^[\\s:：,，。.!！?？]+/, '').replace(/\\s+/g, ' ').trim();
      var all = Array.from(clean);
      var chars = all.slice(0, count || 5).join('');
      if (!chars) chars = '内容';
      return all.length > (count || 5) ? chars + '...' : chars;
    }

    function buildMessage() {
      var path = location.pathname;
      var hash = '';
      try { hash = decodeURIComponent(location.hash || ''); } catch (e) { hash = location.hash || ''; }
      if (path === '/') return { prefix: '', tail: '打开朋友圈' };
      if (path.indexOf('/archives') === 0) return { prefix: '', tail: '打开归档' };
      if (hash.indexOf('#comment-') === 0) {
        var comment = document.getElementById(hash.slice(1));
        var contentEl = comment && comment.querySelector('[data-comment-content]');
        var content = contentEl ? (contentEl.textContent || '').trim() : '';
        if (!content) return null;
        return { prefix: '', tail: '打开' + clipText(content, 5) + '评论' };
      }
      if (path.indexOf('/articles/') === 0 || path.indexOf('/moments/') === 0) {
        var h1 = document.querySelector('h1');
        var title = (h1 && h1.textContent ? h1.textContent : document.title || '').trim();
        if (!title || title === 'kanle' || title.length < 2) return null;
        return { prefix: '打开', tail: clipText(title, 12) };
      }
      return { prefix: '', tail: '打开' + clipText(document.title, 12) };
    }

    var started = false;
    function start(message) {
      if (started) return;
      started = true;
      prefixEl.textContent = message.prefix;
      tailEl.textContent = '';
      var chars = Array.from(message.tail);
      var index = 0;
      var typeTimer = setInterval(function() {
        index += 1;
        tailEl.textContent = chars.slice(0, index).join('');
        if (index >= chars.length) {
          clearInterval(typeTimer);
          if (cursorEl) cursorEl.style.display = 'none';
          var enterAi = function() {
            if (!pageReady) {
              setTimeout(enterAi, 120);
              return;
            }
            root.classList.add('site-intro-ai-visible');
            try {
              var rect = dotEl.getBoundingClientRect();
              doc.style.setProperty('--site-intro-x', (rect.left + rect.width / 2) + 'px');
              doc.style.setProperty('--site-intro-y', (rect.top + rect.height / 2) + 'px');
            } catch (e) {}
            setTimeout(function() {
              doc.classList.add('site-intro-revealing');
              root.classList.add('site-intro--reveal');
              setTimeout(function() {
                finished = true;
                classObserver.disconnect();
                doc.classList.remove('site-intro-active', 'site-intro-revealing');
                doc.style.removeProperty('--site-intro-x');
                doc.style.removeProperty('--site-intro-y');
                if (root.parentNode) root.parentNode.removeChild(root);
              }, 2300);
            }, 2200);
          };
          setTimeout(enterAi, 260);
        }
      }, 95);
    }

    var tries = 0;
    function resolve() {
      var message = buildMessage();
      if (message) { start(message); return; }
      tries += 1;
      if (tries < 25) setTimeout(resolve, 120);
      else start({ prefix: '', tail: '打开' + clipText(document.title, 12) });
    }
    setTimeout(resolve, 80);
  } catch (e) {}
})();`,
          }}
        />
      </body>
    </html>
  );
}
