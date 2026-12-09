import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../config/database";

interface SiteSettingAttributes {
  id: number;
  siteName: string;
  description: string;
  keywords: string;
  domain: string;
  /** 头像服务：auto=WeAvatar 优先失败切 Cravatar，weavatar，cravatar */
  avatarProvider: string;
  beian: string;
  faviconUrl: string;
  ogImage: string;
  musicUrl: string;
  musicId: string;
  musicSource: string;
  playlistId: string;
  backgroundImages: string;
  /** 背景模式：fixed=单张固定，random=多张随机 */
  backgroundMode: string;
  /** 固定背景：单张图片或视频 URL */
  backgroundFixed: string;
  /** 随机背景：JSON 数组，每项为图片或视频 URL */
  backgroundRandom: string;
  darkModeEnabled: boolean;
  darkModeStartTime: string;
  darkModeEndTime: string;
  emailNotifyEnabled: boolean;
  notifyEmail: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  emailTemplate: string;
  upyunEnabled: boolean;
  upyunBucket: string;
  upyunOperator: string;
  upyunPassword: string;
  upyunDomain: string;
  upyunPath: string;
  amapJsKey: string;
  amapSecurityJsCode: string;
  amapKey: string;
  beianUrl: string;
  socialLinks: string;
  postCollapseLength: number;
  fontUrl: string;
  adOnArchives: boolean;
  /** 评论防刷（限流 + 黑名单）总开关，默认开启 */
  commentAntiSpamEnabled: boolean;
  /** 评论审核：开启后新评论先进入待审核 */
  commentModerationEnabled: boolean;
  /** 开屏动画：ai / blur / off */
  introAnimationMode: string;
  /** RSS 订阅总开关，关闭后 /feed 返回 404 */
  rssEnabled: boolean;
  /** RSS 是否包含动态（moment），关闭后只订阅文章（article） */
  rssIncludeMoments: boolean;
  /** 是否启用简约侧栏（小球模式） */
  minimalMode: boolean;
  /** 豆瓣用户 ID，用于抓取电影/图书/音乐收藏 */
  doubanId: string;
  /** 评论违禁词列表，JSON 数组字符串 */
  bannedWords: string | null;
  /** 进入网站是否自动播放歌单音乐 */
  musicAutoplay: boolean;
  /** 图片 CDN 代理地址（为空则用原图）。格式：https://cdn.example.com/src= （直接拼接原图地址） */
  cdnProxyUrl: string;
  /** 视频播放代理模式：direct=直链，local=本站代理，custom=第三方代理 */
  videoProxyMode: string;
  /** 第三方视频代理地址，支持以 ?url= 或 {url} 结尾 */
  videoProxyUrl: string;
  /** 背景视频播放地址 -> 原始解析链接，用于 403 后自动重新解析 */
  backgroundVideoSources: string;
  /** 网站统计代码（如 51.la、百度统计等），注入到 </head> 之前 */
  analyticsCode: string;
  /** 51.la OpenAPI 用户标识码（accessKey），用于仪表盘展示统计数据 */
  laAccessKey: string;
  /** 51.la OpenAPI 密钥（secretKey），用于签名认证 */
  laSecretKey: string;
  /** 51.la 应用掩码 ID（应用标识），用于请求统计数据 */
  laMaskId: string;
  /** DeepSeek API Key，仅后台使用，用于文章校对和 AI 改文 */
  deepseekApiKey: string;
  /** AI 接口协议：openai / claude */
  aiProtocol: string;
  /** OpenAI 兼容或 Claude 兼容接口基础地址 */
  aiBaseUrl: string;
  /** AI 模型名，如 deepseek-chat / gpt-4o-mini / claude-sonnet-4-5 */
  aiModel: string;
  /** 通用 AI Key，优先于 deepseekApiKey */
  aiApiKey: string;
  /** 图片生成协议：openai / custom */
  aiImageProtocol: string;
  /** 图片生成接口地址 */
  aiImageBaseUrl: string;
  /** 图片生成 Key */
  aiImageApiKey: string;
  /** 图片模型 */
  aiImageModel: string;
  /** 图片尺寸 */
  aiImageSize: string;
  /** 是否自动生成文章 AI 概括 */
  aiSummaryEnabled: boolean;
  /** 全站是否开启文章赞赏（喜欢作者） */
  appreciationEnabled: boolean;
  /** 赞赏收款码图片 URL */
  appreciationQr: string;
  /** 赞赏按钮下方自定义文案 */
  appreciationText: string;
  /** 自定义技能 JSON 数组 */
  aiSkills: string;
  /** 四季自定义背景 JSON：{ spring: [...], summer: [...], autumn: [...], winter: [...] } */
  seasonBackgrounds: string;
}

interface SiteSettingCreationAttributes extends Optional<
  SiteSettingAttributes,
  "id" | "siteName" | "description" | "keywords" | "domain" | "avatarProvider" | "beian" | "faviconUrl" | "ogImage" | "musicUrl" | "musicId" | "musicSource" | "playlistId" | "backgroundImages" | "backgroundMode" | "backgroundFixed" | "backgroundRandom" | "darkModeEnabled" | "darkModeStartTime" | "darkModeEndTime" | "emailNotifyEnabled" | "notifyEmail" | "smtpHost" | "smtpPort" | "smtpSecure" | "smtpUser" | "smtpPass" | "smtpFrom" | "emailTemplate" | "upyunEnabled" | "upyunBucket" | "upyunOperator" | "upyunPassword" | "upyunDomain" | "upyunPath" | "amapJsKey" | "amapSecurityJsCode" | "amapKey" | "beianUrl" | "socialLinks" | "postCollapseLength" | "fontUrl" | "adOnArchives" | "commentAntiSpamEnabled" | "rssEnabled" | "rssIncludeMoments" | "minimalMode" | "doubanId" | "bannedWords" | "musicAutoplay" | "cdnProxyUrl" | "videoProxyMode" | "videoProxyUrl" | "backgroundVideoSources" | "analyticsCode" | "laAccessKey" | "laSecretKey" | "laMaskId" | "deepseekApiKey" | "aiProtocol" | "aiBaseUrl" | "aiModel" | "aiApiKey" | "aiImageProtocol" | "aiImageBaseUrl" | "aiImageApiKey" | "aiImageModel" | "aiImageSize" | "aiSummaryEnabled" | "appreciationEnabled" | "appreciationQr" | "appreciationText" | "aiSkills" | "seasonBackgrounds" | "commentModerationEnabled" | "introAnimationMode"
> {}

class SiteSetting
  extends Model<SiteSettingAttributes, SiteSettingCreationAttributes>
  implements SiteSettingAttributes
{
  declare id: number;
  declare siteName: string;
  declare description: string;
  declare keywords: string;
  declare domain: string;
  declare avatarProvider: string;
  declare beian: string;
  declare faviconUrl: string;
  declare ogImage: string;
  declare musicUrl: string;
  declare musicId: string;
  declare musicSource: string;
  declare playlistId: string;
  declare backgroundImages: string;
  declare backgroundMode: string;
  declare backgroundFixed: string;
  declare backgroundRandom: string;
  declare darkModeEnabled: boolean;
  declare darkModeStartTime: string;
  declare darkModeEndTime: string;
  declare emailNotifyEnabled: boolean;
  declare notifyEmail: string;
  declare smtpHost: string;
  declare smtpPort: number;
  declare smtpSecure: boolean;
  declare smtpUser: string;
  declare smtpPass: string;
  declare smtpFrom: string;
  declare emailTemplate: string;
  declare upyunEnabled: boolean;
  declare upyunBucket: string;
  declare upyunOperator: string;
  declare upyunPassword: string;
  declare upyunDomain: string;
  declare upyunPath: string;
  declare amapJsKey: string;
  declare amapSecurityJsCode: string;
  declare amapKey: string;
  declare beianUrl: string;
  declare socialLinks: string;
  declare postCollapseLength: number;
  declare fontUrl: string;
  declare adOnArchives: boolean;
  declare commentAntiSpamEnabled: boolean;
  declare commentModerationEnabled: boolean;
  declare introAnimationMode: string;
  declare rssEnabled: boolean;
  declare rssIncludeMoments: boolean;
  declare minimalMode: boolean;
  declare doubanId: string;
  declare bannedWords: string | null;
  declare musicAutoplay: boolean;
  declare cdnProxyUrl: string;
  declare videoProxyMode: string;
  declare videoProxyUrl: string;
  declare backgroundVideoSources: string;
  declare analyticsCode: string;
  declare laAccessKey: string;
  declare laSecretKey: string;
  declare laMaskId: string;
  declare deepseekApiKey: string;
  declare aiProtocol: string;
  declare aiBaseUrl: string;
  declare aiModel: string;
  declare aiApiKey: string;
  declare aiImageProtocol: string;
  declare aiImageBaseUrl: string;
  declare aiImageApiKey: string;
  declare aiImageModel: string;
  declare aiImageSize: string;
  declare aiSummaryEnabled: boolean;
  declare appreciationEnabled: boolean;
  declare appreciationQr: string;
  declare appreciationText: string;
  declare aiSkills: string;
  declare seasonBackgrounds: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

SiteSetting.init(
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      defaultValue: 1,
    },
    siteName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "朋友圈博客",
    },
    description: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "一个像微信朋友圈一样的个人博客",
    },
    keywords: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    domain: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    avatarProvider: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "auto",
      field: "avatarProvider",
    },
    beian: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "",
    },
    faviconUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
    },
    ogImage: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
    },
    musicUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
    },
    musicId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "",
    },
    musicSource: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "netease",
    },
    playlistId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "",
      field: "playlistId",
    },
    backgroundImages: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "[]",
    },
    backgroundMode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "random",
    },
    backgroundFixed: {
      // 解析出的抖音/快手直链经常超过 500 字符，用 TEXT 避免保存 400。
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: "",
    },
    backgroundRandom: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "[]",
    },
    darkModeEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    darkModeStartTime: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: "18:00",
    },
    darkModeEndTime: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: "06:00",
    },
    emailNotifyEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    notifyEmail: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    smtpHost: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    smtpPort: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 465,
    },
    smtpSecure: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    smtpUser: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    smtpPass: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    smtpFrom: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    emailTemplate: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "",
    },
    upyunEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    upyunBucket: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "",
    },
    upyunOperator: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "",
    },
    upyunPassword: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    upyunDomain: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    upyunPath: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    amapJsKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    amapSecurityJsCode: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    amapKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
    },
    beianUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
    },
    socialLinks: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "[]",
      field: "socialLinks",
    },
    postCollapseLength: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 150,
    },
    fontUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
    },
    adOnArchives: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    commentAntiSpamEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    commentModerationEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    introAnimationMode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "ai",
    },
    rssEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    rssIncludeMoments: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    minimalMode: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "minimalMode",
    },
    doubanId: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "",
    },
    bannedWords: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: null,
    },
    musicAutoplay: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    cdnProxyUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
      field: "cdnProxyUrl",
    },
    videoProxyMode: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "local",
      field: "videoProxyMode",
    },
    videoProxyUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: "",
      field: "videoProxyUrl",
    },
    backgroundVideoSources: {
      type: DataTypes.TEXT,
      allowNull: true,
      defaultValue: "{}",
      field: "backgroundVideoSources",
    },
    analyticsCode: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "",
      field: "analyticsCode",
    },
    laAccessKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
      field: "laAccessKey",
    },
    laSecretKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
      field: "laSecretKey",
    },
    laMaskId: {
      type: DataTypes.STRING(100),
      allowNull: false,
      defaultValue: "",
      field: "laMaskId",
    },
    deepseekApiKey: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: "",
      field: "deepseekApiKey",
    },
    aiProtocol: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "openai",
      field: "aiProtocol",
    },
    aiBaseUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "https://api.deepseek.com",
      field: "aiBaseUrl",
    },
    aiModel: {
      type: DataTypes.STRING(200),
      allowNull: false,
      defaultValue: "deepseek-chat",
      field: "aiModel",
    },
    aiApiKey: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
      field: "aiApiKey",
    },
    aiImageProtocol: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "openai",
      field: "aiImageProtocol",
    },
    aiImageBaseUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
      field: "aiImageBaseUrl",
    },
    aiImageApiKey: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
      field: "aiImageApiKey",
    },
    aiImageModel: {
      type: DataTypes.STRING(200),
      allowNull: false,
      defaultValue: "gpt-image-1",
      field: "aiImageModel",
    },
    aiImageSize: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "1024x1024",
      field: "aiImageSize",
    },
    aiSummaryEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "aiSummaryEnabled",
    },
    appreciationEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "appreciationEnabled",
    },
    appreciationQr: {
      type: DataTypes.STRING(500),
      allowNull: false,
      defaultValue: "",
      field: "appreciationQr",
    },
    appreciationText: {
      type: DataTypes.STRING(200),
      allowNull: false,
      defaultValue: "请我喝杯咖啡吧",
      field: "appreciationText",
    },
    aiSkills: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "[]",
      field: "aiSkills",
    },
    seasonBackgrounds: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: "{}",
      field: "seasonBackgrounds",
    },
  },
  {
    sequelize,
    tableName: "site_settings",
  }
);

export default SiteSetting;
