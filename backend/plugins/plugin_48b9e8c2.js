/*!
 * @name         蓝克音乐
 * @version      1.0.9
 * @description  合集版 MusicFree 音源插件：星海音乐源（v2.1.0）全部能力 + 酷狗源 + 汽水的匹配排序规则。
 * @author       glory
 * @license      仅供学习交流，请支持正版
 *
 * ================ 这份插件是怎么来的 ================
 * 由三个文件合成：
 *   1) 星海音乐源-MusicFree.js（v2.1.0）—— 作为主体骨架，提供酷我 / 网易云 / QQ 全部能力；
 *   2) 独家音源-MusicFree.js（v7.1.0）—— 提供酷狗源的搜索、榜单、歌单、歌词、跨源播放与评论；
 *   3) 汽水_onemusic.js（one-汽水 v1.2.0）—— 混淆包，其「智能匹配排序规则」已并入酷狗跨源取链，见下方「关于汽水」。
 * 相同的函数只保留一份，平台名统一为「蓝克音乐」，所以三个源的结果都会出现在同一个插件里。
 *
 * ================ 已实现能力 ================
 * · 搜索：单曲（酷我 + 网易云 + QQ + 酷狗 混排，每页 120 条）
 *         专辑 / 歌手 / 歌单（网易云，每页 90 条）
 * · 播放（1.0.9 起改为免登录直连，不再依赖星海后端 / 卡密）：
 *         酷我直连（128k / 320k / FLAC 多通道轮询）、网易云官方播放接口直连、QQ vkey 直连、酷狗跨源；
 *         任一源拿不到地址自动跨源到酷我同名，歌名 / 歌手 / 时长 / 版本四重校验，宁可失败也不乱配；
 * · 播放（旧实现保留作最后兜底）：酷我直连、网易云（后端 → 官方 outer 兜底）、
 *         QQ（后端 / 跨源兜底）、酷狗（跨源取链：歌名+歌手去酷我找同一首）
 * · 歌词：酷我 / 网易云 / QQ / 酷狗（酷狗走 krcs 官方歌词库，失败再跨源；
 *         所有歌词统一校验时间轴，缺时间轴或对不上会按「歌名+歌手+时长」换源补，详见「1.0.1 歌词修复」）
 * · 榜单：「网易云榜单」65 个 + 「QQ音乐榜单」25 个 + 「酷狗榜单」56 个，三组并列、各自分页
 * · 推荐歌单：网易云 + QQ 标签分组，酷狗提供「热门歌单」一栏（默认页三源混排 40 个）
 * · 歌单详情：按歌单所属源分别取曲目
 * · 歌手：歌手作品 + 歌手专辑；专辑：专辑详情与曲目分页（酷我/QQ 的专辑卡片会按歌名反查网易云专辑）
 * · 评论：按歌曲来源分流 —— 网易云歌取网易云评论、QQ 歌取 QQ 评论、酷我/酷狗歌跨源匹配
 *
 * ================ 使用说明 ================
 * 1. MusicFree → 侧边栏「插件」→ 右上角 ⊕ → 从本地安装 → 选本 js，插件名显示为「蓝克音乐」。
 * 2. 搜索页可切 单曲 / 专辑 / 歌手 / 歌单 四个 tab；「榜单」页三组；「推荐歌单」标签带源前缀。
 * 3. 插件详情页可「导入单曲」/「导入歌单」：把网易云、QQ音乐、酷狗、酷我的分享链接粘进来即可。
 *
 * ================ 关于汽水（重要，已实测） ================
 * 汽水_onemusic.js 是 4 行重度混淆代码（javascript-obfuscator 风格，CJK 私用区字符做标识符 + 自解密字符串表），
 * 无法静态读出任何接口。实测跑通它的运行过程后得到的事实：
 *   · 它只会发一个请求：POST https://moro.cn.mt/api/qs  body {"action":"open"}；
 *   · 返回的是一份「配置」，内容是酷我的取链模板
 *     （nmobi.kuwo.cn/mobi.s?...type=convert_url_with_sign&rid={rid}&br={br}）与音质映射；
 *   · 它的 search() 不产生任何网络请求，直接从这份配置拼结果 → 实测返回 0 条；
 *   · 按它配置里的那个酷我通道直接请求（rid=228908, br=320kmp3），返回 {"code":200,"url":""} —— 空链接。
 * 也就是说汽水源的内核就是酷我，它自己的搜索是空的、取链通道也已被风控，硬塞进来只会多出一个
 * 「搜不到任何歌」的源。所以本插件没有把它做成独立音源，而是把它配置里两个真正有价值的机制并了进来：
 *   1) 酷我内核通道（本插件酷我取链本来就用同一套 mobi.s 接口）；
 *   2) 汽水的「智能匹配排序规则」rank（歌名权重 0.6 / 歌手权重 0.4、命中阈值 0.8、
 *      自动排除 live版 / DJ版 / 伴奏版等翻录）—— 本插件用它来给酷狗歌曲做跨源取链匹配，
 *      所以酷狗的《天龙八部之宿敌》会优先命中许嵩原版，而不是随便一条同名翻唱。
 * 如果以后拿到可用的汽水接口或卡密，可以直接在本文件里补一个 source='qs' 的分支。
 *
 * ================ 已知限制 ================
 * · 酷我官方接口 2026 年已加风控：榜单/歌单详情/单曲评论无公开入口，故由网易云 + QQ + 酷狗提供，
 *   酷我歌曲的评论自动跨源匹配。
 * · 酷狗官方取链已关闭（playInfo 返回空 url、play/getdata 报 30020），播放走跨源；小众歌曲可能取链失败。
 * · 酷狗评论接口需要客户端签名（无签名 err_code:10002），故酷狗歌曲评论跨源取网易云同名歌曲评论。
 * · 酷狗歌单详情只吐前 10 首（page 参数被服务端忽略），分类筛选 tagid 同样被忽略，因此只提供「热门歌单」。
 * · 网易云缺版权的曲目（如部分周杰伦作品）会返回翻唱，此时请改点酷我/QQ/酷狗的同一条结果。
 *
 * ================ 1.0.1 封面修复 ================
 * 这次只改封面，不动搜索/取链/歌词/评论逻辑。三处根因：
 *   1) 酷我：接口给的 web_albumpic_short 自带 "120/" 尺寸目录，旧代码又拼了一层
 *      /star/albumcover/300/，真实请求变成 .../300/120/xxx.jpg → 404；而且用的
 *      img1.kwcdn.kuwo.cn 在 https 下返回 514。现在统一剥掉尺寸目录、改走 img1.kuwo.cn。
 *   2) 网易云/酷狗：封面是 http 直链，Android 明文流量被拦 → 显示空白。现在统一 https，
 *      网易云还加了 ?param=500y500，避免列表里拉 5MB 原图。
 *   3) QQ 无专辑单曲（albummid 为空）、酷狗部分 UGC 曲目：接口本身没有封面。现在按
 *      「同源精确补（酷我 rid_pic / 酷狗 playInfo / 网易云 song/detail / QQ 单曲详情）→
 *       同页同名复用 → 跨源按歌名+歌手搜同名 → 歌手头像保底」的顺序补齐，
 *      所以即使接口一条封面都不给，列表里也不会再出现灰块。
 *   4) 顺带修了两个由同一批字段缺失引起的小问题：酷狗榜单/歌单详情只给 filename（"歌手 - 歌名"），
 *      旧代码会把整串当歌名（如「郑亦辰 - 错的时间遇见对的你」），现在拆成歌名 + 歌手；
 *      酷狗榜单/歌单改用 album_sizable_cover 和 authors[].sizable_avatar 补图。
 *
 * ================ 1.0.7 合并「碳酸歌词」+「歌词网」两个歌词源 ================
 * 歌词链变成四级：本平台自带歌词 → 跨源（网易云/QQ/酷我/酷狗）匹配带时间轴的词 →
 * 汽水音乐（碳酸歌词主源，api-vehicle.volcengine.com，直接给 timed LRC）→
 * 歌词网 followlyrics.com（表格检索 + div#lyrics 抓取）。
 * 这样蓝克音源里的歌即使原平台没词，也会自动去这两个歌词库找同名词，播放时不再空白。
 * 同时修了歌词返回值契约：以前 getLyric 返回裸字符串，MusicFree 只认 { rawLrc }，
 * 所以「取到词但页面还是空」的情况一并解决。
 *
 * ================ 1.0.11 酷狗 gcid 歌单取全量（乐库精选集通道） ================
 * 分享页只内联 10 首（服务端模板 pagesize:10），但同一个歌单在酷狗乐库里有一份完整页面：
 * www.kugou.com/yy/special/single/collection_3_<uid>_<n>_0.html，页面里内联全部曲目
 * （<li><a title="歌手 - 歌名" ... data="HASH|时长">）并带 "encode_gcid" 可校验。
 * 规律：gcid 尾 5 位的第一位（36 进制）就是 n，例如 gcid_3z78xs7vz6z039 -> n=6（我的歌单2，15 首）、
 * gcid_3z78xs7vz1z0ed -> n=1（默认收藏，48 首）。命中就换成全量清单；不命中再退回搜索，
 * 最后才用 10 首预览。顺带支持直接粘乐库精选集链接导入。
 *
      * ================ 1.0.10 酷狗 gcid 分享页 + 网易云榜单卡片 ================
 * 1) 酷狗新版分享链接 m.kugou.com/songlist/gcid_xxx/ 不再带数字 specialid，数据内联在
 *    window.$output 里（listinfo + 前 10 首预览）。现在直接解析这份内联 JSON：
 *    首屏能拿到歌单名/封面/首歌数/创建者 + 10 首；首歌数大于 10 时，再用「歌名 + 首歌数」
 *    精确匹配搜索接口，命中同名数字歌单就换成 specialid 取全量（否则导入这 10 首预览）。
 *    同时把酷狗歌单分页从早已 301 的 m.kugou.com/plist/list 换成 mobiles special/song。
 * 2) 网易云 163cn.tv 短链 302 后落到 st.music.163.com/mp-share-out/...component=rn-city-style-playlist
 *    &targetId=440500_1000 —— 这是网易云「城市曲风榜」的榜单卡片（440500 是城市行政区划码，
 *    不是歌单 id），卡片里不带任何歌单/曲目 id，公开接口也查不到榜单曲目，所以按「不是歌单」
 *    给出明确提示，而不是含糊的「解析失败」。
 *
 * ================ 1.0.9 QQ 歌单页链接形态 ================
 * 自建歌单分享到微博得到的 c6.y.qq.com 短链，302 后落到
 * y.qq.com/n3/other/pages/details/playlist.html?...&id=3019569936，旧规则只认 taoge.html / disstid，
 * 于是短链解析完成后仍然「暂不支持这个链接」。现在补齐 playlist.html、details/playlist 等形态，
 * 统一按 disstid 走 musicu 的 uniform_get_Dissinfo 取歌单。
 *
 * ================ 1.0.8 导入返回值契约修复（真正的根因） ================
 * 拿参考插件 one-QQ 在受控环境里跑同一条链接发现：它的 importMusicSheet 返回的是「歌曲数组」，
 * 而 MusicFree 也正是按数组消费——本插件从 1.0.0 起一直返回「歌单对象」（含 musicList），
 * 双方契约不匹配，App 拿不到数组就统一判成「解析失败，请检查链接或 ID」。所以不是链接错、
 * 不是没登录，也不是平台风控：所有平台才会一起失败。
 * 现在 importMusicSheet 改为返回 IMusicItem[]（必要时自动翻页，最多 200 首），importMusicItem 仍返回单个对象。
 *
 * ================ 1.0.7 网络层兼容修复（导入全失败） ================
 * 有用户反馈「几个平台的歌单全都导入不了」。根因不在链接解析，而在 HTTP 适配层：以前只认
 * axios.request，而部分宿主注入的 axios 是带 default 的模块对象（只有 axios.default.request），
 * 于是每次请求都抛 _axios.request is not a function，所有平台一起失败，还统一显示成「解析失败」。
 * 现在按「axios 实例 → axios.default → 宿主 request() → fetch」逐级挑可用的实现；封面补齐等
 * 收尾步骤失败不再连累导入本身；短链跟随也改用同一套请求层，不再依赖 fetch 是否存在。
 *
 * ================ 1.0.6 QQ 专辑分享链接 ================
 * 用户反馈 c6.y.qq.com/base/fcgi-bin/u?__=xxx 这类 QQ 短链导入一直「解析失败」。实测它 302 到的是
 * i2.y.qq.com/n3/other/pages/details/album.html?albumId=1528143 —— 是「专辑」不是歌单，旧版只认
 * taoge/disstid，自然匹配不到。现在：短链跟随后再从 HTML 里兜底抠 albumId/disstid/songmid；
 * 新增 QQ 专辑导入（fcg_v8_album_info_cp 一次取全曲目，当歌单导入）；专辑 id/mid 两种链接都认。
 *
 * ================ 1.0.5 歌单 id 缺位自动修复 ================
 * 实测发现「导入失败」并不都是私密：网易云分享链接里偶尔会掉一位数字，例如真实 id 是
 * 18586762612，链接里却是 1858672612，服务端只会回一句 404「歌单不存在」，很难看出是 id 写错。
 * 现在遇到 404 时，用链接里带的 creatorId/userid 去拉这个账号的歌单列表，按「只差一位数字」
 * 匹配出唯一候选并自动改用它导入；匹配不到再提示私密/已删除，并给出候选 id 方便核对。
 *
 * ================ 1.0.4 私密歌单与报错提示 ================
 * 1) 网易云链接格式已在 1.0.3 修好，但仍有用户报「解析失败」，实际是服务端对私密歌单返回
 *    code=404「歌单不存在」——匿名接口永远取不到私密歌单，这不是解析问题。现在把这类返回
 *    单独翻译成人话：提示「歌单不存在或为私密歌单」，并给出两条解法（设为公开，或填 Cookie）。
 * 2) 新增 CONFIG.neteaseCookie：填上登录 Cookie 后，私密歌单 / 私密单曲也能导入。
 * 3) 单曲导入遇到 404/无版权时也给出同样的明确提示，不再只报一句「解析失败」。
 *
 * ================ 1.0.3 导入链接修复 ================
 * 上一版「导入单曲 / 导入歌单」只认 PC 路径，手机端分享出来的链接一律解析失败：
 *   1) 网易云手机端是 music.163.com/m/song?id= / /m/playlist?id=，域名还可能是
 *      y.music.163.com，旧正则要求「域名后直接跟 song/playlist」，中间的 /m/ 就匹配不到。
 *      现在改成「域名 → 任意路径段 → song/playlist → id」，PC / 手机 / #/ 三种形式都吃。
 *   2) 同时支持只粘贴纯数字 ID（网易云单曲 ID、歌单 ID），不用非得带域名。
 *   3) 链接被转成短链（163cn.tv 之类）时，先跟随一次 302 拿真实地址再解析。
 *
 * ================ 1.0.2 歌词匹配修复 ================
 * 上一版仍有「歌名带版本后缀就匹配不到词」「同名不同歌串词」两类问题，这一版补：
 *   1) 歌名先剥版本尾巴再比对：(黑胶版) (Remastered) (Live) (DJ版) (伴奏) (纯音乐) (女声版)
 *      「- 原曲：《…》」「— 电视剧主题曲」这类后缀统一去掉，拿主歌名去搜、去比，
 *      所以「超快感 (黑胶版)」能对上库里叫「超快感」的那首歌。
 *   2) 相似度不再用「一方包含另一方就算 0.8」：那会把《大懒觉》当成《大懒觉交响曲》，
 *      这就是「大懒觉交响曲」点开串到别的歌的原因。现在主歌名完全一致才算同名，
 *      不完全一致就按字符重合比例算，并且必须歌手或时长兜住才收。
 *   3) 搜索词改成主歌名优先：主歌名+歌手 → 主歌名+括号内名字 → 主歌名 → 原名，
 *      括号里是翻唱者的（"起风了(林俊杰)"）也能捞到。
 *   4) 跨源取词并行多取 5 个候选、干净歌名优先，避开「同名但有歌没词」的条目占名额；
 *      网易云歌词空包会再要一次，QQ 歌词加了老接口兜底（含 JSONP 拆壳与 &#58; 数字实体解码）。
 *   5) 酷狗歌词候选也改用主歌名比对，与上面的口径一致。
 * ================ 1.0.1 歌词修复 ================
 * 只动歌词，不改搜索 / 取链 / 封面 / 评论。四类问题与对策：
 *   1) 歌词不滚动、和唱的对不上：酷我歌词原来按秒四舍五入拼时间，会拼出 [00:60.00] 这种非法时间，
 *      播放器解析失败就整句丢掉；现在统一按百分之一秒生成 [mm:ss.xx]，并正确处理 [offset]。
 *   2) 只有一串没时间轴的纯文本：这类词放出来不会滚动，现在判定为「不合格」，继续去别的源找带时间轴的词。
 *   3) 取到的是别的歌 / 别的版本的词：跨源取词不再拿搜索结果第一条，改成按「歌名 0.6 + 歌手 0.25 + 时长 0.15」
 *      打分，歌名相似度低于 0.8 或总分低于 0.75 一律不用；酷狗歌词候选也按歌名 / 歌手 / 时长挑，
 *      不再是 cands[0]。
 *   4) 词对、歌不对：QQ、酷狗走跨源兜底播放时（实际放的是酷我 / 网易云那条音频），
 *      会把实际播放源记下来，歌词改从那条音源取，避免「词是原版、放的是另一个版本」的整首错位。
 */

'use strict';

// ==================== 用户配置区（可改） ====================
var CONFIG = {
	enableNetease: true,      // 网易云 搜索 + 播放
	enableKuwo: true,         // 酷我 搜索 + 播放（本地直连，免令牌）
	enableQQ: true,           // QQ 搜索 + 播放
	enableKugou: true,        // 酷狗 搜索 + 榜单 + 歌单（播放走跨源：酷我/网易云）
	chkszApiKey: '',          // 可选：api.chksz.com 的 apikey，填了会优先用 chksz 取网易/QQ 链接
	licenseCode: '',          // 可选：星海卡密，填了才能解锁 QQ 无损/母带
	losslessAsHires: false,   // 无损请求时是否优先尝试 Hi-Res（4000kflac），流量更大
	qqFallbackToOther: true,  // QQ 取不到链接时，自动用「歌名+歌手」去酷我/网易云找同一首歌
	neteaseCookie: ''         // 可选：网易云登录 Cookie（形如 MUSIC_U=xxxx），填了才能导入「私密歌单」
};
// ============================================================

var PLUGIN_PLATFORM = '蓝克音乐';
var PLUGIN_VERSION = '1.0.9';

var BACKEND_HOST = 'https://yy.zddyr.top/lx/api/';
var CHKSZ_HOST = 'https://api.chksz.com';
var GD_HOST = 'https://music-api.gdstudio.xyz/api.php';
var GD_PARAMS = 'use_xbridge3=true&loader_name=forest&need_sec_link=1&sec_link_scene=im&theme=light';

var UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
var UA_MOBI = 'okhttp/3.10.0';
var UA_LX = 'LX-Music-Mobile';
// 分享短链要走浏览器 UA：QQ 的 c6.y.qq.com 分享页对 okhttp UA 直接返回 "null"
var UA_IOS_BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';

var TIMEOUT = 15000;
var SEARCH_LIMIT = 30;

// 歌单分页：几个平台一次能给 100 首以上，大页能把 2000 首的请求数从 60+ 页压到 20 页
var SHEET_PAGE_SIZE = 100;

// 酷我返回的多为 http 直链，其域名支持 https；升级为 https 可规避 Android 明文流量限制
function secureUrl(url) {
	var u = String(url || '');
	if (u.indexOf('http://') !== 0) return u;
	if (/kuwo\.cn/i.test(u)) return 'https://' + u.slice(7);
	return u;
}

var CLIENT_HEADER = 'XingHaiMusicSource/v3.2.17 (MusicFree)';
var DEVICE_ID = 'mf-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

// ==================== 超时 / 取消（MusicFree 会注入 setTimeout 等） ====================
function withTimeout(promise, ms, tag) {
	if (typeof setTimeout !== 'function') return promise;
	return new Promise(function (resolve, reject) {
		var done = false;
		var timer = setTimeout(function () {
			if (done) return;
			done = true;
			reject(new Error((tag || '请求') + '超时'));
		}, ms || TIMEOUT);
		promise.then(function (v) {
			if (done) return;
			done = true;
			try { clearTimeout(timer); } catch (e) {}
			resolve(v);
		}, function (e) {
			if (done) return;
			done = true;
			try { clearTimeout(timer); } catch (e) {}
			reject(e);
		});
	});
}

// ==================== HTTP 适配层（axios 优先，fetch 兜底） ====================
// 不同宿主给的 axios 形态不同：有的是实例（axios.request 可用），有的是模块对象
// （只有 axios.default.request 可用）。以前直接当实例用，导致每个请求都报
// "_axios.request is not a function"，所有平台的导入一起失败。
function pickAxiosInstance(cand) {
	if (!cand) return null;
	if (typeof cand.request === 'function') return cand;
	if (cand.default && typeof cand.default.request === 'function') return cand.default;
	if (typeof cand === 'function' && typeof cand.request === 'function') return cand;
	return null;
}

var _axios = null;
try {
	if (typeof axios !== 'undefined') _axios = pickAxiosInstance(axios);
} catch (e) { _axios = null; }
if (!_axios) {
	try { _axios = pickAxiosInstance(require('axios')); } catch (e) { _axios = null; }
}

// MusicFree 官方插件 API 有全局 request(url, options)，拿不到 axios 时用它兜底
function hostRequest() {
	try {
		if (typeof request === 'function') return request;
	} catch (e) {}
	return null;
}

function parseMaybeJson(text) {
	if (typeof text !== 'string') return text;
	var t = text.trim();
	// 酷我/QQ 有些接口会返回 JSONP 或前面带空白
	var p = t.indexOf('(');
	if (t.charAt(0) !== '{' && t.charAt(0) !== '[' && p > 0 && /callback|jsonp/i.test(t.slice(0, p))) {
		var q = t.lastIndexOf(')');
		if (q > p) t = t.slice(p + 1, q).trim();
	}
	if (t.charAt(0) === '{' || t.charAt(0) === '[' || t.charAt(0) === '"') {
		try { return JSON.parse(t); } catch (e) {}
	}
	return text;
}

function req(opt) {
	var url = opt.url;
	var method = (opt.method || 'GET').toUpperCase();
	var headers = opt.headers || {};
	var timeout = opt.timeout || TIMEOUT;
	var body = opt.data;

	function finish(status, raw, finalUrl) {
		return { status: status, data: parseMaybeJson(raw), raw: raw, url: String(finalUrl || '') };
	}

	// axios 跟随 302 后，真实地址藏在 request.responseURL / request.res.responseUrl
	function axiosFinalUrl(res) {
		try {
			var rq = res && res.request;
			if (!rq) return '';
			return String(rq.responseURL || (rq.res && rq.res.responseUrl) || '');
		} catch (e) { return ''; }
	}

	if (_axios) {
		return withTimeout(new Promise(function (resolve, reject) {
			var cfg = {
				url: url,
				method: method,
				headers: headers,
				timeout: timeout,
				responseType: 'text',
				transformResponse: [function (d) { return d; }],
				validateStatus: function () { return true; }
			};
			if (body != null) {
				cfg.data = body;
				if (!headers['Content-Type'] && !headers['content-type']) {
					cfg.headers['Content-Type'] = 'application/x-www-form-urlencoded';
				}
			}
			_axios.request(cfg).then(function (res) {
				resolve(finish(res.status, res.data, axiosFinalUrl(res)));
			}, function (err) {
				if (err && err.response) return resolve(finish(err.response.status, err.response.data, axiosFinalUrl(err.response)));
				reject(err);
			});
		}), timeout + 2000, '网络');
	}

	var host = hostRequest();
	if (host) {
		return withTimeout(new Promise(function (resolve, reject) {
			var opts = { method: method, headers: headers, timeout: timeout, responseType: 'text' };
			if (body != null) { opts.body = body; opts.data = body; }
			Promise.resolve(host(url, opts)).then(function (raw) {
				resolve(finish(200, raw));
			}, reject);
		}), timeout + 2000, '网络');
	}

	if (typeof fetch === 'function') {
		return withTimeout(new Promise(function (resolve, reject) {
			fetch(url, { method: method, headers: headers, body: body })
				.then(function (r) {
					return r.text().then(function (t) { resolve(finish(r.status, t, (r && r.url) || '')); });
				})
				.then(null, reject);
		}), timeout + 2000, '网络');
	}

	return Promise.reject(new Error('当前运行环境没有可用的网络请求库'));
}

function getQuery(arr) {
	var parts = [];
	for (var i = 0; i < arr.length; i++) {
		var k = arr[i][0];
		var v = arr[i][1];
		if (v === undefined || v === null) v = '';
		parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
	}
	return parts.join('&');
}

// ==================== 星海后端令牌 ====================
var _token = '';
var _tokenTs = 0;
var _tokenPromise = null;
var TOKEN_TTL = 4 * 60 * 1000;

function fetchToken() {
	var url = BACKEND_HOST + 'token.php?device_id=' + encodeURIComponent(DEVICE_ID);
	return req({
		url: url,
		headers: { 'User-Agent': 'lx-music', 'X-Client': CLIENT_HEADER },
		timeout: 8000
	}).then(function (r) {
		var d = r.data;
		var tk = d && d.data && d.data.token;
		return typeof tk === 'string' ? tk : '';
	}, function () { return ''; });
}

function ensureToken() {
	if (_token && (Date.now() - _tokenTs) <= TOKEN_TTL) return Promise.resolve(_token);
	if (!_tokenPromise) _tokenPromise = fetchToken();
	return _tokenPromise.then(function (tk) {
		_tokenPromise = null;
		if (tk) {
			_token = tk;
			_tokenTs = Date.now();
		}
		return _token;
	}, function () {
		_tokenPromise = null;
		return _token;
	});
}

function backendFetch(queryArr, retried) {
	return ensureToken().then(function (tk) {
		if (!tk) throw new Error('获取星海后端令牌失败，请检查网络后重试');
		var headers = { 'User-Agent': 'lx-music', 'X-Client': CLIENT_HEADER, 'X-Token': tk };
		if (CONFIG.licenseCode) headers['X-License'] = String(CONFIG.licenseCode).trim();
		var url = BACKEND_HOST + '?' + getQuery(queryArr);
		return req({ url: url, headers: headers, timeout: TIMEOUT }).then(function (r) {
			var body = r.data || {};
			var auth = body.auth || {};
			if (!retried && (auth.tk_mismatch === true || auth.device_id === 'untrusted-token' || auth.tk_error)) {
				_token = '';
				_tokenTs = 0;
				_tokenPromise = null;
				return backendFetch(queryArr, true);
			}
			return { status: r.status, body: body };
		});
	});
}

// ==================== 质量映射 ====================
// MusicFree 传入的 quality：low / standard / high / super / lossless
function normQuality(q) {
	var v = String(q || '').toLowerCase();
	if (v === 'low') return 'low';
	if (v === 'high') return 'high';
	if (v === 'super') return 'lossless';
	if (v === 'lossless' || v === 'lossless ') return 'lossless';
	return 'standard';
}

function backendQuality(q) {
	if (q === 'low') return '128k';
	if (q === 'standard') return '128k';
	if (q === 'high') return '320k';
	return CONFIG.losslessAsHires ? 'hires' : 'flac';
}

function kwChain(q) {
	if (q === 'high') {
		return [
			{ br: '320kmp3', format: 'mp3', lossless: false },
			{ br: '192kmp3', format: 'mp3', lossless: false },
			{ br: '128kmp3', format: 'mp3', lossless: false }
		];
	}
	if (q === 'lossless') {
		var list = [];
		if (CONFIG.losslessAsHires) list.push({ br: '4000kflac', format: 'flac', lossless: true });
		list.push({ br: '2000kflac', format: 'flac', lossless: true });
		list.push({ br: '320kmp3', format: 'mp3', lossless: false });
		list.push({ br: '128kmp3', format: 'mp3', lossless: false });
		return list;
	}
	return [{ br: '128kmp3', format: 'mp3', lossless: false }];
}

// ==================== 酷我：本地直连（免令牌） ====================
var KW_CHANNELS = [
	{ host: 'https://mobi.kuwo.cn/mobi.s', source: 'kwplayer_ar_8.5.5.0_apk_keluze.apk' },
	{ host: 'http://nmobi.kuwo.cn/mobi.s', source: 'kwplayercar_ar_6.1.0.0_B_jiakong_vh.apk' },
	{ host: 'http://mobi.kuwo.cn/mobi.s', source: 'kwplayer_ar_8.5.5.0_apk_keluze.apk' }
];

var _kwCache = Object.create(null);
var KW_CACHE_TTL = 30 * 60 * 1000;

function kwTryChannel(ch, rid, br, format) {
	var query = getQuery([
		['user', '0'],
		['source', ch.source],
		['type', 'convert_url_with_sign'],
		['br', br],
		['format', format],
		['sig', '0'],
		['rid', rid],
		['network', 'WIFI'],
		['f', 'web']
	]);
	var url = ch.host + '?' + query;
	return req({ url: url, headers: { 'User-Agent': UA_MOBI }, timeout: 10000 }).then(function (r) {
		var d = r.data;
		if (d && d.code === 200 && d.data && d.data.url && String(d.data.url).indexOf('http') === 0) {
			return {
				url: secureUrl(d.data.url),
				format: String(d.data.format || format || '').toLowerCase(),
				bitrate: d.data.bitrate || ''
			};
		}
		return null;
	}, function () { return null; });
}

function kwGetUrl(rid, quality) {
	var cacheKey = rid + '|' + quality;
	var cached = _kwCache[cacheKey];
	if (cached && Date.now() - cached.ts < KW_CACHE_TTL) return Promise.resolve(cached.value);

	var chain = kwChain(quality);
	var fallback = null;

	function step(idx) {
		if (idx >= chain.length) return Promise.resolve(fallback);
		var item = chain[idx];

		function tryCh(ci) {
			if (ci >= KW_CHANNELS.length) return Promise.resolve(null);
			return kwTryChannel(KW_CHANNELS[ci], rid, item.br, item.format).then(function (info) {
				if (info) {
					var fmt = String(info.format || '').toLowerCase();
					if (item.lossless && fmt !== 'flac') {
						if (!fallback) fallback = info;
						return tryCh(ci + 1);
					}
					return info;
				}
				return tryCh(ci + 1);
			});
		}

		return tryCh(0).then(function (hit) {
			if (hit) return hit;
			return step(idx + 1);
		});
	}

	return step(0).then(function (hit) {
		if (hit) {
			_kwCache[cacheKey] = { value: hit, ts: Date.now() };
			return hit;
		}
		return null;
	});
}

// ==================== 搜索：网易云 ====================
function searchNetease(keyword, page) {
	var offset = (page - 1) * SEARCH_LIMIT;
	var body = getQuery([['s', keyword], ['type', '1'], ['limit', SEARCH_LIMIT], ['offset', offset]]);
	return req({
		url: 'https://music.163.com/api/cloudsearch/pc',
		method: 'POST',
		data: body,
		headers: {
			'User-Agent': UA_PC,
			'Referer': 'https://music.163.com/',
			'Cookie': 'appver=2.0.2; os=pc',
			'Content-Type': 'application/x-www-form-urlencoded'
		},
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		var songs = (d.result && d.result.songs) || [];
		var list = [];
		for (var i = 0; i < songs.length; i++) {
			var s = songs[i];
			var ar = (s.ar && s.ar[0]) || (s.artists && s.artists[0]) || {};
			var al = s.al || s.album || {};
			var pic = httpsPic(al.picUrl || s.picUrl || '');
			list.push({
				id: 'wy|' + s.id,
				platform: PLUGIN_PLATFORM,
				title: String(s.name || ''),
				artist: String(ar.name || ''),
				album: String(al.name || ''),
				artwork: pic,
				duration: Math.round(Number(s.dt || 0) / 1000),
				// 以下作为 extra 交给 getMediaSource 使用
				sourceId: String(s.id),
				source: 'wy',
				singer: String(ar.name || ''),
				albumName: String(al.name || '')
			});
		}
		return { list: list, total: Number(d.result && d.result.songCount) || list.length };
	});
}

// ==================== 封面补全（统一封面质量 + 缺图兜底） ====================
// 细节见文件头「1.0.1 封面修复」。这里集中做四件事：
//   1) 所有封面地址统一成 https，并修正各平台已知的尺寸 / 域名坑；
//   2) 每首歌按「专辑图 → 歌手图」取同步封面，保证列表里先不出现空白；
//   3) 同一批结果里同名歌曲的封面互相复用，跨页走 6 小时缓存；
//   4) 仍没有封面的（QQ 无专辑单曲、酷狗 UGC 曲目等），按源精确补 / 跨源搜同名异步补齐。

var KW_IMG_BASE = 'https://img1.kuwo.cn/star/';
var KW_ALBUM_SIZE = 300;
var KW_HEAD_SIZE = 300;
var KG_IMG_SIZE = 300;
var WY_PIC_PARAM = '?param=500y500';
var COVER_TTL = 6 * 60 * 60 * 1000;
var COVER_MAX_LOOKUP = 12;     // 单个列表最多替多少首缺图歌曲发补图请求
var COVER_DEADLINE = 6000;     // 补图总耗时上限（毫秒），超时先返回已有结果

var _coverCache = Object.create(null);    // "歌名|歌手" → { url, ts }
var _coverTitleCache = Object.create(null); // "歌名（去掉括号后缀）" → { url, ts }

// 统一封面地址：补协议、补尺寸、修正酷我路径、给网易云加缩略参数
function fixPicUrl(u) {
	var s = String(u || '').trim();
	if (!s) return '';
	if (s.indexOf('//') === 0) s = 'https:' + s;
	if (!/^https?:\/\//i.test(s)) return '';
	s = s.replace(/\{size\}/gi, String(KG_IMG_SIZE));
	// 酷我图片有两种路径族：
	//   /star/albumcover/300/xxx.jpg、/star/starheads/300/xxx.jpg —— 老的封面库；
	//   /pic_music/300/xxx.jpg —— rid_pic 接口返回的新图，路径本身已带尺寸。
	// 同时 kwcdn 的 https 会 514，统一换到 img1.kuwo.cn。
	if (/kwcdn\.kuwo\.cn|img[0-9]*\.kuwo\.cn/i.test(s)) {
		var m = /^https?:\/\/[^/]+(\/.*)$/i.exec(s);
		if (m) {
			var path = String(m[1] || '').replace(/^\/+/, '');
			if (path.indexOf('star/') === 0) {
				var rest = path.slice(5);
				// star/pic_music/... 这种是错误组合，pic_music 不能带 star 前缀
				path = (rest.indexOf('albumcover/') === 0 || rest.indexOf('starheads/') === 0) ? ('star/' + rest) : rest;
			}
			s = 'https://img1.kuwo.cn/' + path;
		}
	}
	// 网易云原图动辄 5MB，列表里统一用 500x500
	if (/music\.126\.net/i.test(s) && s.indexOf('?') < 0) s += WY_PIC_PARAM;
	return s.replace(/^http:/i, 'https:');
}

// 把酷我给的各种 pic 字段（short / 完整 URL）还原成 /star/ 之后的路径
function kwPicPath(v) {
	var s = String(v || '').trim();
	if (!s) return '';
	if (/^https?:\/\//i.test(s)) {
		var m = /^https?:\/\/[^/]+(\/.*)$/i.exec(s);
		s = m ? String(m[1]) : '';
	}
	s = s.replace(/^\/+/, '');
	if (s.indexOf('star/') === 0) s = s.slice(5);
	var segs = s.split('/');
	if (segs.length > 2 && /^\d{2,4}$/.test(segs[0])) segs = segs.slice(1);
	return segs.join('/');
}

function kwAlbumPic(v) {
	var p = kwPicPath(v);
	if (!p) return '';
	if (p.indexOf('albumcover/') === 0) return KW_IMG_BASE + p;
	if (p.indexOf('pic_music/') === 0) return 'https://img1.kuwo.cn/' + p;
	return KW_IMG_BASE + 'albumcover/' + KW_ALBUM_SIZE + '/' + p;
}

function kwSingerPic(v) {
	var p = kwPicPath(v);
	if (!p) return '';
	if (p.indexOf('starheads/') === 0) return KW_IMG_BASE + p;
	if (p.indexOf('pic_music/') === 0) return 'https://img1.kuwo.cn/' + p;
	return KW_IMG_BASE + 'starheads/' + KW_HEAD_SIZE + '/' + p;
}

function qqAlbumPic(albumMid) {
	var mid = String(albumMid || '').trim();
	if (!/^[0-9A-Za-z]{6,40}$/.test(mid)) return '';
	return 'https://y.qq.com/music/photo_new/T002R500x500M000' + mid + '.jpg';
}

// QQ 无专辑的单曲（albummid 为空）没有官方封面，先用歌手头像占位
// 注意：歌手头像只有 300x300 这一个尺寸，500 会 404
function qqSingerPic(singerMid) {
	var mid = String(singerMid || '').trim();
	if (!/^[0-9A-Za-z]{6,40}$/.test(mid)) return '';
	return 'https://y.qq.com/music/photo_new/T001R300x300M000' + mid + '.jpg';
}

function kgCoverOf(s) {
	if (!s) return '';
	var u = String(s.album_img || s.AlbumImage || s.img || s.Image || s.albumImage ||
		s.album_sizable_cover || s.AlbumSizableCover || '');
	if (/default_singer/i.test(u)) u = '';
	return fixPicUrl(u);
}

function wyCoverOf(s) {
	var al = (s && (s.al || s.album)) || {};
	return fixPicUrl(al.picUrl || (s && s.picUrl) || '');
}

function coverKeyOf(item) {
	if (!item) return '';
	var title = qsNorm(item.title || item.name || '');
	if (!title) return '';
	var artist = qsNorm(String(item.artist || item.singer || '').split('/')[0]);
	return title + '|' + artist;
}

// 去掉「(Live)」「（DJ版）」「- 电视剧插曲」这类后缀，得到主歌名
function coverBaseTitle(t) {
	var s = String(t || '');
	s = s.replace(/[（(][^）)]*[）)]/g, ' ');
	s = s.replace(/【[^】]*】/g, ' ');
	s = s.split(' - ')[0];
	return qsNorm(s);
}

// 主歌名的多个候选 key：完整主歌名 + 开头的中文段
// 例："沙漠骆驼 desert camel" → "沙漠骆驼desertcamel" / "沙漠骆驼"
function coverBaseKeysOf(item) {
	var raw = String((item && (item.title || item.name)) || '');
	var clean = raw.replace(/[（(][^）)]*[）)]/g, ' ').replace(/【[^】]*】/g, ' ').split(' - ')[0].trim();
	var keys = [];
	var k1 = qsNorm(clean);
	if (k1) keys.push(k1);
	var m = /^([^\x00-\x7F]{2,})/.exec(clean);
	if (m) {
		var k2 = qsNorm(m[1]);
		if (k2 && k2 !== k1) keys.push(k2);
	}
	return keys;
}

function titleCacheGet(item) {
	var keys = coverBaseKeysOf(item), i, hit;
	for (i = 0; i < keys.length; i++) {
		hit = cacheGet(_coverTitleCache, keys[i]);
		if (hit) return hit;
	}
	return '';
}

function titleCacheSet(item, url) {
	var keys = coverBaseKeysOf(item), i;
	for (i = 0; i < keys.length; i++) cacheSet(_coverTitleCache, keys[i], url);
}

function cacheGet(cache, key) {
	if (!key) return '';
	var hit = cache[key];
	if (hit && Date.now() - hit.ts < COVER_TTL) return hit.url;
	return '';
}

function cacheSet(cache, key, url) {
	if (!key || !url) return;
	cache[key] = { url: url, ts: Date.now() };
	// 长时间使用后缓存会一直涨，超过 2000 条时清一次过期项
	if (Object.keys(cache).length <= 2000) return;
	var now = Date.now(), keys = Object.keys(cache), i;
	for (i = 0; i < keys.length; i++) {
		if (now - cache[keys[i]].ts > COVER_TTL) delete cache[keys[i]];
	}
	if (Object.keys(cache).length > 2400) {
		keys = Object.keys(cache).sort(function (a, b) { return cache[a].ts - cache[b].ts; });
		for (i = 0; i < Math.floor(keys.length / 2); i++) delete cache[keys[i]];
	}
}

// ---- 按源精确补：拿这首歌自己的封面，不靠搜索猜 ----
function kwCoverByRid(rid) {
	if (!rid) return Promise.resolve('');
	var url = 'https://artistpicserver.kuwo.cn/pic.web?corp=kuwo&type=rid_pic&size=300&pictype=song&rid=' + encodeURIComponent(rid);
	return req({ url: url, headers: { 'User-Agent': UA_MOBI }, timeout: 8000 }).then(function (r) {
		var t = String((r && (r.raw || r.data)) || '').trim();
		if (!/^https?:\/\//i.test(t)) return '';
		return fixPicUrl(t);
	}, function () { return ''; });
}

function kgCoverByHash(hash) {
	if (!hash) return Promise.resolve('');
	var url = 'https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=' + encodeURIComponent(hash);
	return kgApi(url).then(function (d) {
		var u = String((d && (d.album_img || d.imgUrl || d.img_url)) || '');
		if (!u || /default_singer/i.test(u)) return '';
		return fixPicUrl(u);
	}, function () { return ''; });
}

function qqAlbumMidBySongMid(mid) {
	if (!mid) return Promise.resolve('');
	var url = 'https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg?songmid=' + encodeURIComponent(mid) +
		'&platform=yqq&format=json&g_tk=5381';
	return qqApi(url).then(function (d) {
		var s = (d.data || [])[0] || {};
		var al = s.album || {};
		return String(s.albummid || al.mid || '');
	}, function () { return ''; });
}

// 网易云 song/detail 只认 POST
function wyCoverById(id) {
	if (!id) return Promise.resolve('');
	var body = 'ids=' + encodeURIComponent('[' + id + ']');
	return req({
		url: 'https://music.163.com/api/song/detail',
		method: 'POST',
		data: body,
		headers: {
			'User-Agent': UA_PC,
			'Referer': 'https://music.163.com/',
			'Cookie': 'appver=2.0.2; os=pc',
			'Content-Type': 'application/x-www-form-urlencoded'
		},
		timeout: 10000
	}).then(function (r) {
		var d = r.data || {};
		var s = (d.songs || [])[0];
		return s ? wyCoverOf(s) : '';
	}, function () { return ''; });
}

// ---- 跨源补：用「歌名 + 歌手」搜同名歌曲，借它的封面 ----
function coverFromWySearch(kw, title, artist) {
	if (!kw) return Promise.resolve('');
	return wyCloudSearch(kw, 1, 1, 5).then(function (res) {
		var songs = (res && res.songs) || [];
		var cands = [];
		for (var i = 0; i < songs.length; i++) {
			var s = songs[i] || {};
			var al = s.al || s.album || {};
			var ar = (s.ar && s.ar[0]) || (s.artists && s.artists[0]) || {};
			var pic = fixPicUrl(al.picUrl || '');
			if (!pic) continue;
			cands.push({ title: String(s.name || ''), artist: String(ar.name || ''), artwork: pic });
		}
		var best = qsPickBest(cands, title, artist);
		// 宁可留空重试，也不要把别的歌的封面配上去
		if (!best || qsSim(title, best.title) < 0.8) return '';
		return best.artwork;
	}, function () { return ''; });
}

function coverFromKwSearch(kw, title, artist) {
	if (!kw) return Promise.resolve('');
	return searchKuwo(kw, 1).then(function (r) {
		var best = qsPickBest((r && r.list) || [], title, artist);
		if (!best || qsSim(title, best.title) < 0.8) return '';
		return fixPicUrl(best.artwork);
	}, function () { return ''; });
}

function resolveCoverFor(item, budget) {
	var info = parseItemId(item);
	var title = String(item.title || '').trim();
	var artist = String(item.artist || item.singer || '').split('/')[0].trim();
	var ms = Math.max(1500, Math.min(4500, budget || 4000));

	function exact() {
		if (info.source === 'kw') return kwCoverByRid(info.id);
		if (info.source === 'kg') return kgCoverByHash(info.id);
		if (info.source === 'wy') return wyCoverById(info.id);
		if (info.source === 'tx') {
			return qqAlbumMidBySongMid(info.id).then(function (albumMid) {
				return albumMid ? qqAlbumPic(albumMid) : '';
			});
		}
		return Promise.resolve('');
	}

	function cross() {
		var kw = (title + ' ' + artist).trim();
		if (!kw) return Promise.resolve('');
		return coverFromWySearch(kw, title, artist).then(function (u) {
			if (u) return u;
			return coverFromKwSearch(kw, title, artist).then(function (u2) {
				if (u2) return u2;
				// 最后一招：只按歌名找。翻唱 / 片段 / UGC 曲目往往只有歌名能对上
				return coverFromWySearch(title, title, artist).then(function (u3) {
					if (u3) return u3;
					// 名字里带一堆「(作业版)(奥特曼版)」的，再退回主标题找一次
					var base = String(title).split(/[（(\[【]/)[0].trim();
					if (!base || base === title) return coverFromKwSearch(title, title, '');
					return coverFromWySearch(base, base, artist).then(function (u4) {
						return u4 || coverFromKwSearch(base, base, '');
					});
				});
			});
		});
	}

	return withTimeout(exact(), ms, '封面').then(null, function () { return ''; })
		.then(function (u) {
			if (u) return u;
			return withTimeout(cross(), ms, '封面').then(null, function () { return ''; });
		});
}

// 按来源轮流排队：避免某一源（比如排在最后的酷狗）把补图名额全吃掉
function interleaveBySource(items) {
	var buckets = {}, order = [], i, src;
	for (i = 0; i < items.length; i++) {
		src = String(items[i].source || parseItemId(items[i]).source || '?');
		if (!buckets[src]) {
			buckets[src] = [];
			order.push(src);
		}
		buckets[src].push(items[i]);
	}
	var out = [], round = 0, added = true;
	while (added) {
		added = false;
		for (i = 0; i < order.length; i++) {
			var b = buckets[order[i]];
			if (round < b.length) {
				out.push(b[round]);
				added = true;
			}
		}
		round++;
	}
	return out;
}

// 给一批歌曲补齐封面：同步能补的先补，剩下的按并发 3 异步补，到点即返回
// 优先级：完全没图的 > 只有歌手头像占位的（后者至少已经能看，不抢前面的名额）
function fillCovers(list, opts) {
	var arr = list || [];
	var i, it, key, soft, hit;
	var empty = [], softList = [], restEmpty = [], restSoft = [];

	// 第一遍：统一地址，并用有封面的歌给同页同名歌曲做示范
	for (i = 0; i < arr.length; i++) {
		it = arr[i];
		if (!it) continue;
		soft = false;
		it.artwork = fixPicUrl(it.artwork);
		if (!it.artwork && it.coverFallback) {
			it.artwork = fixPicUrl(it.coverFallback);
			soft = !!it.artwork;
		}
		key = coverKeyOf(it);
		if (!it.artwork) {
			empty.push(it);
		} else if (soft) {
			softList.push(it);
		} else {
			cacheSet(_coverCache, key, it.artwork);
			titleCacheSet(it, it.artwork);
		}
	}

	// 第二遍：同页 / 缓存里已有同名歌曲的封面直接复用（先精确歌名+歌手，再按主歌名）
	for (i = 0; i < empty.length; i++) {
		it = empty[i];
		hit = cacheGet(_coverCache, coverKeyOf(it)) || titleCacheGet(it);
		if (hit) { it.artwork = hit; it.coverFallback = ''; continue; }
		restEmpty.push(it);
	}
	for (i = 0; i < softList.length; i++) {
		it = softList[i];
		hit = cacheGet(_coverCache, coverKeyOf(it)) || titleCacheGet(it);
		if (hit) { it.artwork = hit; it.coverFallback = ''; continue; }
		restSoft.push(it);
	}

	if (!restEmpty.length && !restSoft.length) return Promise.resolve(arr);

	var maxLookup = (opts && opts.maxLookup) || COVER_MAX_LOOKUP;
	var deadline = (opts && opts.deadline) || COVER_DEADLINE;
	// 先保证「完全没图」的补齐，剩下的名额再拿去升级歌手头像
	var queue = interleaveBySource(restEmpty).slice(0, maxLookup)
		.concat(interleaveBySource(restSoft).slice(0, 4));
	var started = Date.now();

	function runNext() {
		if (!queue.length) return Promise.resolve();
		if (Date.now() - started > deadline) return Promise.resolve();
		var cur = queue.shift();
		var curKey = coverKeyOf(cur);
		var cached = cacheGet(_coverCache, curKey) || titleCacheGet(cur);
		if (cached) {
			cur.artwork = cached;
			cur.coverFallback = '';
			return runNext();
		}
		return resolveCoverFor(cur, deadline - (Date.now() - started)).then(function (url) {
			if (url) {
				cur.artwork = url;
				cur.coverFallback = '';
				cacheSet(_coverCache, curKey, url);
				titleCacheSet(cur, url);
			}
			return runNext();
		}, function () { return runNext(); });
	}

	var workers = [];
	for (i = 0; i < 3; i++) workers.push(runNext());
	return Promise.all(workers).then(function () { return arr; });
}

// 给各种「列表类」返回结果统一补封面：musicList 补歌曲图，卡片补标题图
function withCoversResult(promise) {
	return promise.then(function (res) {
		if (!res) return res;
		var fixes = [];
		if (res.musicList && res.musicList.length) {
			fixes.push(fillCovers(res.musicList, { deadline: 4000 }));
		}
		if (!fixes.length) return res;
		return Promise.all(fixes).then(function () {
			if (res.albumItem) res.albumItem.artwork = fixPicUrl(res.albumItem.artwork);
			if (res.sheetItem) res.sheetItem.artwork = fixPicUrl(res.sheetItem.artwork);
			if (res.topListItem) res.topListItem.artwork = fixPicUrl(res.topListItem.artwork);
			return res;
		});
	});
}

// ==================== 搜索：酷我 ====================

function searchKuwo(keyword, page) {
	var pn = Math.max(0, page - 1);
	var query = getQuery([
		['client', 'kt'],
		['all', keyword],
		['pn', pn],
		['rn', SEARCH_LIMIT],
		['uid', '0'],
		['ver', 'kwplayer_ar_9.2.2.1'],
		['vipver', '1'],
		['show_copyright_off', '1'],
		['newver', '1'],
		['ft', 'music'],
		['cluster', '0'],
		['strategy', '2012'],
		['encoding', 'utf8'],
		['rformat', 'json'],
		['verinfo', '1'],
		['mobi', '1']
	]);
	return req({
		url: 'http://search.kuwo.cn/r.s?' + query,
		headers: { 'User-Agent': UA_MOBI },
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		var arr = d.abslist || [];
		var list = [];
		for (var i = 0; i < arr.length; i++) {
			var it = arr[i];
			var rid = String(it.DC_TARGETID || String(it.MUSICRID || '').replace('MUSIC_', ''));
			if (!rid) continue;
			var duration = parseInt(it.DURATION, 10);
			list.push({
				id: 'kw|' + rid,
				platform: PLUGIN_PLATFORM,
				title: String(it.SONGNAME || it.NAME || '').trim(),
				artist: String(it.ARTIST || '').trim(),
				album: String(it.ALBUM || '').trim(),
				// 专辑图优先；没有专辑图的再用歌手图占位，缩略接口后面会再补真专辑图
				artwork: kwAlbumPic(it.web_albumpic_short || it.web_albumpic || ''),
				coverFallback: kwSingerPic(it.web_artistpic_short || it.web_artistpic || ''),
				duration: isNaN(duration) ? 0 : duration,
				sourceId: rid,
				source: 'kw',
				singer: String(it.ARTIST || '').trim(),
				albumName: String(it.ALBUM || '').trim()
			});
		}
		var total = parseInt(d.TOTAL, 10) || list.length;
		return { list: list, total: total };
	});
}

// ==================== 搜索：QQ ====================
function searchQQ(keyword, page) {
	var query = getQuery([
		['w', keyword],
		['format', 'json'],
		['n', SEARCH_LIMIT],
		['p', page],
		['cr', '1'],
		['g_tk', '5381'],
		['t', '0'],
		['aggr', '1'],
		['lossless', '1'],
		['flag_qc', '0'],
		['platform', 'yqq']
	]);
	return req({
		url: 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp?' + query,
		headers: { 'User-Agent': UA_PC, 'Referer': 'https://y.qq.com/' },
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		var list = (d.data && d.data.song && d.data.song.list) || [];
		var out = [];
		for (var i = 0; i < list.length; i++) {
			var s = list[i];
			var singerArr = s.singer || [];
			var singers = [];
			for (var j = 0; j < singerArr.length; j++) singers.push(singerArr[j].name);
			var albumMid = String(s.albummid || '');
			var singerMid = String((singerArr[0] && singerArr[0].mid) || '');
			var pic = qqAlbumPic(albumMid);
			var softPic = pic ? '' : qqSingerPic(singerMid);
			var item = {
				id: 'tx|' + String(s.songmid || ''),
				platform: PLUGIN_PLATFORM,
				title: String(s.songname || '').trim(),
				artist: singers.join(' / '),
				album: String(s.albumname || '').trim(),
				artwork: pic,
				duration: parseInt(s.interval, 10) || 0,
				sourceId: String(s.songmid || ''),
				source: 'tx',
				singer: singers.join(' / '),
				albumName: String(s.albumname || ''),
				albumMid: albumMid,
				singerMid: singerMid,
				songIdNum: Number(s.songid || 0) || 0
			};
			if (softPic) item.coverFallback = softPic;
			out.push(item);
		}
		return { list: out, total: Number(d.data && d.data.song && d.data.song.totalnum) || out.length };
	});
}

// ==================== 搜索聚合（多源混排） ====================
function searchMusicAll(query, page) {
	var keyword = String(query || '').trim();
	var p = Math.max(1, parseInt(page, 10) || 1);
	if (!keyword) return Promise.resolve({ isEnd: true, data: [] });

	var tasks = [];
	if (CONFIG.enableKuwo) tasks.push(searchKuwo(keyword, p).then(function (r) { return r; }, function () { return { list: [], total: 0 }; }));
	if (CONFIG.enableNetease) tasks.push(searchNetease(keyword, p).then(function (r) { return r; }, function () { return { list: [], total: 0 }; }));
	if (CONFIG.enableQQ) tasks.push(searchQQ(keyword, p).then(function (r) { return r; }, function () { return { list: [], total: 0 }; }));
	if (CONFIG.enableKugou) tasks.push(searchKugou(keyword, p).then(function (r) { return r; }, function () { return { list: [], total: 0 }; }));

	return Promise.all(tasks).then(function (results) {
		var data = [];
		var maxTotal = 0;
		for (var i = 0; i < results.length; i++) {
			var r = results[i];
			if (r.total > maxTotal) maxTotal = r.total;
			for (var k = 0; k < r.list.length; k++) data.push(r.list[k]);
		}
		// 一个源都没返回结果
		if (data.length === 0 && p === 1) {
			throw new Error('没有搜索到结果，请检查网络或换个关键词');
		}
		// 各源封面格式不同，返回前统一补一遍，避免列表里出现灰块
		return fillCovers(data).then(function () {
			return {
				isEnd: data.length < 10 && maxTotal <= p * SEARCH_LIMIT,
				data: data
			};
		});
	});
}

// ==================== 音源：免登录直连引擎 ====================
// v8 的"音源"本体是服务端下发的配置 + 中转取流，本地只有混淆壳，搬不进 MusicFree；
// 这里按它覆盖的四个平台（网易云 / QQ / 酷狗 / 酷我）各做一条免登录直连：
//   原平台能取到就用原平台（免费歌音质、歌词都对得上），取不到就跨源到酷我同名，
//   全程不依赖星海后端、卡密或任何第三方中转服务器。

var BX_WY_HEADERS = {
	'User-Agent': UA_PC,
	'Referer': 'https://music.163.com/',
	'Cookie': 'appver=2.0.2; os=pc'
};

function bxText(v) {
	return String(v == null ? '' : v);
}

function bxMainArtist(s) {
	return bxText(s).split(/[/、,&，;；]|feat|ft\./i)[0].trim();
}

function bxDurationOf(mi) {
	var d = Number((mi && (mi.duration || mi.interval)) || 0);
	if (!d) return 0;
	return d > 3600 ? Math.round(d / 1000) : Math.round(d);
}

function bxNorm(s) {
	return bxText(s)
		.toLowerCase()
		.replace(/（[^）]*）/g, ' ')
		.replace(/\([^)]*\)/g, ' ')
		.replace(/【[^】]*】/g, ' ')
		.replace(/\[[^\]]*\]/g, ' ')
		.replace(/[\s\-_/\\|·、,，.。:：;；'"“”‘’!！?？《》<>~`@#$%^&*+=]/g, '');
}

function bxCoreTitle(s) {
	return bxNorm(bxText(s).split(/[(&（\[]/)[0]);
}

function bxSim(a, b) {
	a = bxText(a); b = bxText(b);
	if (!a || !b) return 0;
	if (a === b) return 1;
	var setB = {}, i, hit = 0;
	for (i = 0; i < b.length; i++) setB[b.charAt(i)] = (setB[b.charAt(i)] || 0) + 1;
	for (i = 0; i < a.length; i++) {
		if (setB[a.charAt(i)]) { hit++; setB[a.charAt(i)]--; }
	}
	var ratio = hit / Math.max(a.length, b.length);
	if (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) ratio = Math.max(ratio, 0.9);
	return ratio;
}

function bxArtistSim(a, b) {
	var na = bxNorm(bxMainArtist(a));
	var nb = bxNorm(bxMainArtist(b));
	if (!na || !nb) return 0;
	if (na === nb) return 1;
	return bxSim(na, nb);
}

function bxVerTag(t) {
	var s = bxNorm(t);
	var tags = [];
	if (/live|演唱会|现场/.test(s)) tags.push('live');
	if (/伴奏|纯音乐|instrumental|karaoke/.test(s)) tags.push('inst');
	if (/remix|混音|dj|加速|慢速/.test(s)) tags.push('remix');
	if (/片段|试听|铃声|clip/.test(s)) tags.push('cut');
	return tags.join('|');
}

// 在酷我搜索结果里挑同版本：歌名像、歌手像、时长接近、版本标签一致
function bxPickKw(list, name, artist, duration, strict) {
	var best = null, bestScore = 0;
	var cn = bxNorm(name), cc = bxCoreTitle(name);
	for (var i = 0; i < list.length; i++) {
		var it = list[i] || {};
		var t = Math.max(bxSim(cn, bxNorm(it.title)), bxSim(cc, bxCoreTitle(it.title)));
		var a = artist ? bxArtistSim(artist, it.artist) : 0.5;
		if (t < (strict ? 0.85 : 0.66)) continue;
		if (artist && a < 0.4 && t < 0.95) continue;
		if (strict && artist && a < 0.4) continue;
		if (duration && it.duration && Math.abs(duration - it.duration) > 60) continue;
		var score = t * 0.65 + a * 0.35;
		if (duration && it.duration) {
			var diff = Math.abs(duration - it.duration);
			if (diff <= 3) score += 0.12;
			else if (diff > 25) score -= 0.15;
		}
		if (bxVerTag(name) !== bxVerTag(it.title)) score -= 0.12;
		if (score > bestScore) { bestScore = score; best = it; }
	}
	return (best && bestScore >= 0.55) ? best : null;
}

// 跨源兜底：拿歌名 + 歌手 + 时长去酷我找同一首，找不到就明确失败（绝不乱配）
function bxCrossKw(musicItem, q) {
	var title = bxText(musicItem && musicItem.title).trim();
	if (!title) return Promise.reject(new Error('缺少歌名，无法跨源兜底'));
	var artist = bxMainArtist(musicItem && (musicItem.artist || musicItem.singer));
	var dur = bxDurationOf(musicItem);

	function pick(list, strict) {
		return bxPickKw(list || [], title, artist, dur, strict);
	}

	return searchKuwo((title + ' ' + artist).trim(), 1).then(function (r) {
		var hit = pick((r && r.list) || []);
		if (hit) return hit;
		return searchKuwo(title, 1).then(function (r2) {
			return pick((r2 && r2.list) || [], true);
		});
	}).then(function (hit) {
		if (!hit) throw new Error('《' + title + '》没找到可播放的同名歌曲');
		lxRemember(musicItem, 'kw', hit.sourceId);
		return kwGetUrl(hit.sourceId, q).then(function (h) {
			if (h && h.url) return h.url;
			throw new Error('酷我未返回播放地址');
		});
	});
}

// 网易云：官方播放地址接口直连（免登录，免费歌有 320k/FLAC，VIP 歌拿不到地址）
function bxWyNative(mid, mq) {
	mid = bxText(mid).replace(/\D/g, '');
	if (!mid) return Promise.resolve('');
	var br = (mq === 'flac' || mq === 'hires') ? 999000 : (mq === '320k' ? 320000 : 128000);
	return req({
		url: 'https://music.163.com/api/song/enhance/player/url?ids=[' + mid + ']&br=' + br,
		headers: BX_WY_HEADERS,
		timeout: 10000
	}).then(function (r) {
		var d = (r && r.data) || {};
		var u = d.data && d.data[0] && d.data[0].url;
		if (!u || String(u).indexOf('http') !== 0) return '';
		return String(u).replace(/^http:\/\//, 'https://');
	}, function () { return ''; });
}

// QQ：vkey 直连（免登录，免费歌能拿到 purl，VIP 歌 purl 为空）
function bxTxNative(mid) {
	mid = bxText(mid);
	if (!mid) return Promise.resolve('');
	var payload = {
		comm: { ct: 24, cv: 0 },
		req: {
			module: 'vkey.GetVkeyServer',
			method: 'CgiGetVkey',
			param: { guid: '10000', songmid: [mid], songtype: [0], uin: '0', loginflag: 1, platform: '20' }
		}
	};
	return req({
		url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
		method: 'POST',
		headers: {
			'User-Agent': UA_PC,
			'Referer': 'https://y.qq.com/',
			'Content-Type': 'application/json'
		},
		data: JSON.stringify(payload),
		timeout: 10000
	}).then(function (r) {
		var d = (r && r.data) || {};
		var data = (d.req && d.req.data) || {};
		var info = data.midurlinfo && data.midurlinfo[0];
		var purl = info && info.purl;
		if (!purl) return '';
		purl = String(purl);
		if (purl.indexOf('http') === 0) return purl.replace(/^http:\/\//, 'https://');
		var sip = String((data.sip && data.sip[0]) || 'https://dl.stream.qqmusic.qq.com/');
		sip = sip.replace(/\/+$/, '').replace(/^http:\/\//, 'https://');
		return sip + '/' + purl.replace(/^\/+/, '');
	}, function () { return ''; });
}

// ---- 三个源的播放入口：直连优先 → 跨源 → 旧实现兜底 ----
function bxWySong(musicItem, q) {
	var mid = parseItemId(musicItem).id;
	if (!mid) return Promise.reject(new Error('缺少网易云歌曲 ID'));
	var mq = backendQuality(q);
	return bxWyNative(mid, mq).then(function (u) {
		if (u) return { url: u };
		return bxCrossKw(musicItem, q).then(function (u2) { return { url: u2 }; });
	}).then(null, function (e) {
		// 没配 chksz 卡密时，旧链路只剩「官方 outer 占位链接」（VIP 歌会 404），不如直接报无源
		if (CONFIG.chkszApiKey) return getMediaSourceWyLegacy(musicItem, q);
		throw e;
	});
}

function bxTxSong(musicItem, q) {
	var mid = parseItemId(musicItem).id;
	if (!mid) return Promise.reject(new Error('缺少 QQ 歌曲 mid'));
	return bxTxNative(mid).then(function (u) {
		if (u) return { url: u };
		return bxCrossKw(musicItem, q).then(function (u2) { return { url: u2 }; });
	}).then(null, function () {
		return getMediaSourceTxLegacy(musicItem, q);
	});
}

function bxKgSong(musicItem, q) {
	return bxCrossKw(musicItem, q).then(function (u) {
		return { url: u };
	}).then(null, function () {
		return getMediaSourceKgLegacy(musicItem, q);
	});
}

// ==================== 取播放链接 ====================
function parseItemId(musicItem) {
	var raw = String((musicItem && musicItem.id) || '');
	var idx = raw.indexOf('|');
	if (idx > 0) {
		return { source: raw.slice(0, idx), id: raw.slice(idx + 1) };
	}
	var src = String((musicItem && musicItem.source) || '');
	var sid = String((musicItem && musicItem.sourceId) || '');
	if (src && sid) return { source: src, id: sid };
	return { source: '', id: raw };
}

function kwBackendUrl(rid, mq) {
	return backendFetch([
		['source', 'kw'],
		['name', ''],
		['singer', ''],
		['songmid', rid],
		['quality', mq === 'lossless' ? 'flac' : '128k']
	]).then(function (r) {
		var b = r.body || {};
		if (b.code === 200 && b.url) return secureUrl(b.url);
		throw new Error(b.msg || ('酷我后端状态' + r.status));
	});
}

function getMediaSourceKw(musicItem, q) {
	var rid = parseItemId(musicItem).id;
	if (!rid) return Promise.reject(new Error('缺少酷我歌曲 ID'));
	return kwGetUrl(rid, q).then(function (hit) {
		if (hit && hit.url) return { url: hit.url };
		// 本地直连失败 → 走星海后端转链
		return kwBackendUrl(rid, q).then(function (url) {
			return { url: url };
		});
	});
}

function getMediaSourceWyLegacy(musicItem, q) {
	var mid = parseItemId(musicItem).id;
	if (!mid) return Promise.reject(new Error('缺少网易云歌曲 ID'));
	var mq = backendQuality(q);

	var chksz = '';
	if (CONFIG.chkszApiKey) {
		var levelMap = { '128k': 'standard', '320k': 'exhigh', 'flac': 'lossless', 'hires': 'hires' };
		chksz = 'https://api.chksz.com/api/163_music?id=' + encodeURIComponent(mid) +
			'&level=' + encodeURIComponent(levelMap[mq] || 'standard') +
			'&apikey=' + encodeURIComponent(CONFIG.chkszApiKey);
	}

	function viaChksz() {
		if (!chksz) return Promise.reject(new Error('未配置 chksz apikey'));
		return req({ url: chksz, headers: { 'User-Agent': UA_LX }, timeout: 10000 }).then(function (r) {
			var d = r.data || {};
			if (d.code === 200 && d.data && d.data.url) return { url: d.data.url, artwork: d.data.picUrl };
			throw new Error('chksz 未返回链接');
		});
	}

	function viaBackend() {
		return backendFetch([
			['source', 'wy'],
			['name', String(musicItem.title || '')],
			['singer', String(musicItem.artist || musicItem.singer || '')],
			['songmid', mid],
			['interval', String(musicItem.duration || musicItem.interval || '')],
			['albumName', String(musicItem.album || musicItem.albumName || '')],
			['quality', mq]
		]).then(function (r) {
			var b = r.body || {};
			if (b.code === 200 && b.url) return { url: String(b.url), artwork: b.picture || '' };
			throw new Error(b.msg || ('网易云后端状态' + r.status));
		});
	}

	function viaOuter() {
		// 官方 outer 直链兜底：非 VIP 曲目 302 到 128k mp3，MusicFree 会自动跟随跳转
		return Promise.resolve({ url: 'https://music.163.com/song/media/outer/url?id=' + encodeURIComponent(mid) + '.mp3' });
	}

	return viaChksz().then(null, function () { return viaBackend(); }).then(null, function () { return viaOuter(); });
}

function getMediaSourceTxLegacy(musicItem, q) {
	var mid = parseItemId(musicItem).id;
	if (!mid) return Promise.reject(new Error('缺少 QQ 歌曲 mid'));
	var mq = backendQuality(q);

	var sizeMap = { '128k': '128k', '320k': '320k', 'flac': 'flac', 'hires': 'hires' };
	var chksz = '';
	if (CONFIG.chkszApiKey) {
		chksz = CHKSZ_HOST + '/api/qq_music?mid=' + encodeURIComponent(mid) +
			'&size=' + encodeURIComponent(sizeMap[mq] || '128k') +
			'&type=json&apikey=' + encodeURIComponent(CONFIG.chkszApiKey);
	}

	function viaChksz() {
		if (!chksz) return Promise.reject(new Error('未配置 chksz apikey'));
		return req({ url: chksz, headers: { 'User-Agent': UA_LX }, timeout: 10000 }).then(function (r) {
			var d = r.data || {};
			if (d.code === 200 && d.url) return { url: d.url };
			throw new Error('chksz QQ 未返回链接');
		});
	}

	function viaBackend() {
		return backendFetch([
			['source', 'tx'],
			['name', String(musicItem.title || '')],
			['singer', String(musicItem.artist || musicItem.singer || '')],
			['songmid', mid],
			['interval', String(musicItem.duration || musicItem.interval || '')],
			['albumName', String(musicItem.album || musicItem.albumName || '')],
			['quality', mq]
		]).then(function (r) {
			var b = r.body || {};
			if (b.code === 200 && b.url) return { url: String(b.url) };
			throw new Error(b.msg || ('QQ 后端状态' + r.status));
		});
	}

	// QQ 后端常被风控拒绝，这里按「歌名 + 歌手」跨源兜底，保证点歌能出声
	function crossSourceFallback() {
		var kw = String(musicItem.title || '').trim() + ' ' + String(musicItem.artist || musicItem.singer || '').trim();
		var title = String(musicItem.title || '').trim();
		var artist = String(musicItem.artist || musicItem.singer || '').split('/')[0].trim();
		return searchKuwo(kw, 1).then(function (r) {
			var list = (r && r.list) || [];
			if (list.length) {
				var hit = qsPickBest(list, title, artist) || list[0];
				return kwGetUrl(String(hit.sourceId), q).then(function (h) {
					if (h && h.url) {
						// 实际放的是酷我这一条，歌词也跟着它走
						lxRemember(musicItem, 'kw', hit.sourceId);
						return { url: h.url };
					}
					throw new Error('兜底转酷我失败');
				});
			}
			throw new Error('兜底没找到同名歌曲');
		}).then(null, function () {
			return searchNetease(kw, 1).then(function (r) {
				var list = (r && r.list) || [];
				if (list.length) {
					var hit = qsPickBest(list, title, artist) || list[0];
					lxRemember(musicItem, 'wy', hit.sourceId);
					return getMediaSourceWy(hit, q);
				}
				throw new Error('兜底没找到同名歌曲');
			});
		});
	}

	return viaChksz().then(null, function () { return viaBackend(); }).then(null, function (e) {
		if (!CONFIG.qqFallbackToOther) {
			throw new Error('QQ 音源受限（' + (e && e.message ? e.message : '后端拒绝') + '），QQ 部分歌曲需星海卡密，建议换个网易云/酷我结果');
		}
		return crossSourceFallback().then(null, function () {
			throw new Error('QQ 音源受限（' + (e && e.message ? e.message : '后端拒绝') + '），且跨源兜底未找到同名歌曲');
		});
	});
}

function getMediaSource(musicItem, quality) {
	var q = normQuality(quality);
	var info = parseItemId(musicItem);
	var task;
	if (info.source === 'kw') task = getMediaSourceKw(musicItem, q);
	else if (info.source === 'wy') task = bxWySong(musicItem, q);
	else if (info.source === 'tx') task = bxTxSong(musicItem, q);
	else if (info.source === 'kg') task = bxKgSong(musicItem, q);
	else return Promise.reject(new Error('未知音源：' + info.source));

	// 播放页的背景图也用这里的 artwork：列表里的封面已经补过，直接透传即可
	return task.then(function (res) {
		if (res && !res.artwork) {
			var pic = fixPicUrl((musicItem && (musicItem.artwork || musicItem.coverFallback)) || '');
			if (pic) res.artwork = pic;
		}
		return res;
	});
}

// ==================== 歌词 ====================
// 1.0.1 歌词修复，四件事：
//   1) 时间轴统一成 [mm:ss.xx]：原代码按秒四舍五入会拼出 [00:60.00] 这类非法时间，
//      播放器解析不了就整句丢掉，表现就是「唱到某句歌词不动 / 对不上」；
//   2) 丢掉没有时间轴的纯文本歌词（这种词放出来不会滚动），改去找带时间轴的同名歌词；
//   3) 跨源取词不再直接拿搜索结果第一条，改成按「歌名 + 歌手 + 时长」打分，低于阈值宁可不给，
//      避免出现「歌词是另一首歌 / 另一个版本」；
//   4) 播放走了跨源兜底（QQ、酷狗实际放的是酷我 / 网易云那条音频）时，歌词也跟着换到实际音源，
//      否则词是原版的、歌是另一个版本，句句差半拍。

function pad2(n) {
	return n < 10 ? '0' + n : String(n);
}

var LYR_TTL = 6 * 60 * 60 * 1000;
var _lyricCache = Object.create(null);     // 歌曲 id + 歌名 → { raw, translation, ts }
var _lyricHint = Object.create(null);      // 歌曲 id → { source, id }：跨源播放时实际用的源

// 取链兜底到别的源时记一笔，取歌词时优先跟实际播放的音频走
function lxRemember(item, source, id) {
	var key = String((item && item.id) || '');
	if (key && source && id) _lyricHint[key] = { source: String(source), id: String(id) };
}

// 各源 duration 单位不统一（酷狗是毫秒，其余是秒），统一成秒
function lxDurSec(item) {
	var d = Number((item && (item.duration || item.interval)) || 0);
	if (!d) return 0;
	d = d > 3600 ? Math.round(d / 1000) : Math.round(d);
	return d > 0 && d < 6 * 60 * 60 ? d : 0;
}

// 百分之一秒 → [mm:ss.xx]
function lxFmtTime(cs) {
	if (!isFinite(cs) || cs < 0) cs = 0;
	cs = Math.round(cs);
	var mm = Math.floor(cs / 6000);
	var ss = Math.floor((cs % 6000) / 100);
	var xx = cs % 100;
	return '[' + pad2(mm) + ':' + pad2(ss) + '.' + pad2(xx) + ']';
}

function lxDecode(s) {
	return String(s || '')
		.replace(/^\uFEFF/, '')
		.replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
		.replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); })
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&apos;/g, "'")
		.replace(/&nbsp;/g, ' ')
		.trim();
}

// 统一歌词：解 base64 / 去 BOM / 处理 [offset] / 规整时间戳 / 丢弃无时间轴的行
function lxNormalize(raw) {
	var text = lxDecode(raw);
	// QQ 的 nobase64 参数有时不生效，会直接吐 base64
	if (text.indexOf('[') < 0 && text.length > 80 && /^[A-Za-z0-9+/=\s]+$/.test(text)) {
		var dec = b64ToUtf8(text.replace(/\s/g, ''));
		if (dec) text = lxDecode(dec);
	}
	text = String(text || '').replace(/\r/g, '');
	var lines = text.split('\n');
	var offsetCs = 0;
	var entries = [], plain = [], timedCount = 0;
	var i, j;
	for (i = 0; i < lines.length; i++) {
		var line = lines[i].replace(/^\s+/, '');
		if (!line) continue;
		var om = /^\[offset\s*:\s*(\-?\d+)\]/i.exec(line);
		if (om) {
			offsetCs = Math.round(Number(om[1]) / 10);
			continue;
		}
		var csList = [], m, rest = line;
		while ((m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/.exec(rest))) {
			var mm = Number(m[1]), ss = Number(m[2]);
			var frac = String(m[3] || '');
			var xx = frac ? (frac.length === 1 ? Number(frac) * 10 : Number(frac.slice(0, 2))) : 0;
			csList.push(mm * 6000 + ss * 100 + xx);
			rest = rest.slice(m[0].length);
		}
		if (!csList.length) {
			// [ti:] [ar:] 这类元信息丢掉；纯文本行留作最后兜底
			if (line.charAt(0) !== '[') plain.push(line);
			continue;
		}
		for (j = 0; j < csList.length; j++) entries.push({ cs: csList[j] + offsetCs, text: rest });
		timedCount++;
	}
	if (!timedCount) return { raw: plain.join('\n'), timed: false };
	// 有的源（尤其网页抓的）时间轴是乱序的，App 按「上一条时间 <= 进度」高亮会来回跳，
	// 这里统一按时间升序排列，并去掉完全重复的「同一时间同一句」。
	entries.sort(function (a, b) { return a.cs - b.cs; });
	var out = [], lastKey = '';
	for (i = 0; i < entries.length; i++) {
		var key = entries[i].cs + '|' + entries[i].text;
		if (key === lastKey) continue;
		lastKey = key;
		out.push(lxFmtTime(entries[i].cs) + entries[i].text);
	}
	return { raw: out.join('\n'), timed: true };
}

// 只有纯文本歌词时，按歌曲时长把句子均匀铺开，让高亮至少跟着唱走（总比一直停在第 1 句好）
function lxSynthesizeTimed(raw, durationSec) {
	var lines = String(raw || '').split('\n').map(function (x) { return String(x).trim(); }).filter(Boolean);
	var dur = Number(durationSec) || 0;
	if (lines.length < 3 || dur < 30) return '';
	var start = Math.min(8, Math.round(dur * 0.08));
	var end = Math.max(start + 10, dur - Math.round(Math.min(12, dur * 0.07)));
	var step = (end - start) / Math.max(1, lines.length - 1);
	var out = [];
	for (var i = 0; i < lines.length; i++) {
		out.push(lxFmtTime(Math.round((start + step * i) * 100)) + lines[i]);
	}
	return out.join('\n');
}

// 各源取词函数的统一出口：规整时间轴、附带翻译
function lxWrap(res) {
	if (!res || !res.raw) return null;
	var n = lxNormalize(res.raw);
	if (!n.raw) return null;
	var o = { raw: n.raw, timed: n.timed };
	if (res.artwork) o.artwork = res.artwork;
	if (res.translation) {
		var t = lxNormalize(res.translation);
		if (t.timed) o.translation = t.raw;
	}
	return o;
}

function lxFetchBySource(source, id, item) {
	if (!id) return Promise.resolve(null);
	if (source === 'kw') return getLyricKw(id);
	if (source === 'wy') return getLyricWy(id);
	if (source === 'tx') return getLyricTx(id);
	if (source === 'kg') return getLyricKg(id, item);
	return Promise.resolve(null);
}

function getLyricKwOnce(rid) {
	return req({
		url: 'https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=' + encodeURIComponent(rid) + '&httpsStatus=1&reqId=' + Math.random().toString(36).slice(2, 10),
		headers: { 'User-Agent': UA_MOBI },
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		var data = d.data || {};
		var lines = data.lrclist || [];
		if (!lines.length) return null;
		var out = [];
		for (var i = 0; i < lines.length; i++) {
			var t = parseFloat(lines[i].time || '0') || 0;
			var text = lines[i].lineLyric || lines[i].lyric || '';
			// 用百分之一秒统一格式化，避免出现 [00:60.00] 这种非法时间
			out.push(lxFmtTime(t * 100) + text);
		}
		var pic = fixPicUrl((data.songinfo && data.songinfo.pic) || '');
		return { raw: out.join('\n'), artwork: pic, timed: true };
	}, function () { return null; });
}

// 酷我歌词接口是「多节点轮询」，同一个 rid 有时返回正常词、有时直接 data:null（音乐查询失败），
// 失败响应很快，所以串行重试 3 次（每次约 0.2 秒）比等 5 秒更划算。
function getLyricKw(rid, attempt) {
	var n = attempt || 0;
	return getLyricKwOnce(rid).then(function (res) {
		if (res && res.raw) return res;
		if (n >= 2) return null;
		return getLyricKw(rid, n + 1);
	}, function () {
		if (n >= 2) return null;
		return getLyricKw(rid, n + 1);
	});
}

function getLyricWy(id, attempt) {
	var n = attempt || 0;
	var body = 'id=' + encodeURIComponent(id) + '&lv=-1&kv=-1&tv=-1';
	return req({
		url: 'https://music.163.com/api/song/lyric?' + body,
		headers: { 'User-Agent': UA_PC, 'Referer': 'https://music.163.com/', 'Cookie': 'appver=2.0.2' },
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		var raw = (d.lrc && d.lrc.lyric) || '';
		if (!raw) {
			// 偶发返回空（尤其首包被限流），再要一次；确实没词的歌接口很快就会回空
			if (n >= 1) return null;
			return sleep(200).then(function () { return getLyricWy(id, n + 1); });
		}
		var trans = (d.tlyric && d.tlyric.lyric) || '';
		return { raw: raw, translation: trans || undefined };
	}, function () {
		if (n >= 1) return null;
		return sleep(200).then(function () { return getLyricWy(id, n + 1); });
	});
}

// QQ 歌词有新旧两个接口：新版直接给 JSON，老版会包一层 MusicJsonCallback(...) 且用 &#58; 这类数字实体转义
function getLyricTxNew(mid) {
	return req({
		url: 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=' + encodeURIComponent(mid) +
			'&format=json&nobase64=1&g_tk=5381',
		headers: { 'User-Agent': UA_PC, 'Referer': 'https://y.qq.com/portal/player.html' },
		timeout: 12000
	}).then(function (r) {
		var d = r.data;
		if (typeof d === 'string') {
			var m = /^[\w$.]+\s*\(([\s\S]*)\)\s*;?\s*$/.exec(d.trim());
			if (!m) return null;
			try { d = JSON.parse(m[1]); } catch (e) { return null; }
		}
		return d || null;
	}, function () { return null; });
}

function getLyricTxOld(mid) {
	return req({
		url: 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric.fcg?songmid=' + encodeURIComponent(mid) +
			'&format=json&nobase64=1&g_tk=5381',
		headers: { 'User-Agent': UA_PC, 'Referer': 'https://y.qq.com/portal/player.html' },
		timeout: 12000
	}).then(function (r) {
		var d = r.data;
		if (typeof d === 'string') {
			var m = /^[\w$.]+\s*\(([\s\S]*)\)\s*;?\s*$/.exec(d.trim());
			if (!m) return null;
			try { d = JSON.parse(m[1]); } catch (e) { return null; }
		}
		return d || null;
	}, function () { return null; });
}

function getLyricTx(mid) {
	return getLyricTxNew(mid).then(function (d) { return d || getLyricTxOld(mid); }).then(function (d) {
		if (!d) return null;
		var raw = d.lyric || '';
		if (!raw) return null;
		// 部分情况仍会给 base64
		if (raw.indexOf('[') < 0) {
			var dec = b64ToUtf8(String(raw).replace(/\s/g, ''));
			if (dec && dec.indexOf('[') >= 0) raw = dec;
		}
		var trans = d.trans || '';
		if (trans && trans.indexOf('[') < 0) {
			var dec2 = b64ToUtf8(String(trans).replace(/\s/g, ''));
			if (dec2 && dec2.indexOf('[') >= 0) trans = dec2;
		}
		return { raw: raw, translation: trans || undefined };
	}, function () { return null; });
}

// ---- 跨源找带时间轴的歌词 ----
// ---- 歌名归一：把「(黑胶版)」「(Live)」「- 原曲：…」「Remastered」这类版本尾巴剥掉 ----
var LX_NOISE_RE = /(live|现场|演唱会|concert|伴奏|纯音乐|off.?vocal|dj版|remix|混音|电音版|翻唱|cover|翻自|片段|试听|完整版|高清|无损|升调|降调|加速版|慢速|女声|男声|童声|烟嗓|重制|remaster(ed)?|黑胶|vinyl|unplugged|instrumental|demo|新版|旧版|原版|正式版|单曲版|single ?version|album ?version|radio ?edit|acoustic|karaoke|剪辑版|铃声|彩铃|抖音版|热歌版|网红版)/i;

function lxFirstArtist(item) {
	var a = String((item && (item.artist || item.singer)) || '');
	return a.split(' / ')[0].split('/')[0].split('、')[0].split('&')[0].trim();
}

// 可读版本（用来拼搜索词）
function lxCoreTitleText(t) {
	var s = String(t || '');
	s = s.replace(/（/g, '(').replace(/）/g, ')').replace(/［/g, '[').replace(/］/g, ']')
		.replace(/【/g, '[').replace(/】/g, ']');
	// 砍掉「- 原曲：《…》」「-《…》」「— 电视剧主题曲」这类尾巴
	s = s.replace(/\s*[-—–]{1,3}\s*(原曲|原唱|原版|电影|电视剧|动画|主题曲|《|\[)[\s\S]*$/, ' ');
	s = s.replace(/\s*[(（]\s*原唱\s*[:：][^)）]*[)）]\s*$/g, ' ');
	// 括号里的版本信息整段去掉（支持嵌套一层）
	var guard = 0;
	while (guard++ < 4 && /\([^()]*\)|\[[^\]]*\]/.test(s)) s = s.replace(/\([^()]*\)|\[[^\]]*\]/g, ' ');
	s = s.replace(LX_NOISE_RE, ' ');
	s = s.replace(/\s*(版|版本)\s*$/, ' ');
	s = s.replace(/[\s·・,，。.!！?？:：;；'"“”‘’]+/g, ' ').trim();
	return s;
}

// 归一化版本（用来比对）
function lxCoreTitle(t) {
	return qsNorm(lxCoreTitleText(t));
}

// 括号里可能是翻唱者 / 另一个版本名（如「起风了(林俊杰)」），单独拎出来当搜索词
function lxBracketNames(t) {
	var out = [], re = /[（(【\[]([^）)】\]]{2,24})[）)】\]]/g, m;
	var s = String(t || '');
	while ((m = re.exec(s))) {
		var inner = m[1].trim();
		if (!inner) continue;
		if (LX_NOISE_RE.test(inner) || /原唱|cover|翻自|版|remix|伴奏/.test(inner)) continue;
		out.push(inner);
	}
	return out;
}

// 歌名相似度：先按「去掉版本后缀」的主歌名比，完全一致才算同名；
// 不再沿用「一方包含另一方就给 0.8」的宽松规则 —— 那会把《大懒觉》当成《大懒觉交响曲》。
function lxTitleSim(a, b) {
	var ca = lxCoreTitle(a), cb = lxCoreTitle(b);
	if (!ca || !cb) return 0;
	if (ca === cb) return 1;
	var short = ca.length <= cb.length ? ca : cb;
	var long = ca.length <= cb.length ? cb : ca;
	var hit = 0, i;
	for (i = 0; i < short.length; i++) if (long.indexOf(short.charAt(i)) >= 0) hit++;
	var ratio = hit / Math.max(1, long.length);
	if (ratio >= 0.9) return 0.9;
	if (ratio >= 0.8) return 0.8;
	return ratio * 0.8;
}

function lxArtistSim(a, b) {
	var A = String(a || '').split(/[\/、,，&;；|＋+]/).map(function (x) { return x.trim(); }).filter(Boolean);
	var B = String(b || '').split(/[\/、,，&;；|＋+]/).map(function (x) { return x.trim(); }).filter(Boolean);
	var best = 0, i, j;
	if (!A.length || !B.length) return 0;
	for (i = 0; i < A.length; i++) {
		for (j = 0; j < B.length; j++) best = Math.max(best, qsSim(A[i], B[j]));
	}
	return best;
}

function lxSearchKeys(item) {
	var title = String(item.title || '').trim();
	var core = lxCoreTitleText(title) || title;
	var artist = lxFirstArtist(item);
	var brackets = lxBracketNames(title);
	var keys = [];
	function add(k) {
		k = String(k || '').trim();
		if (k && keys.indexOf(k) < 0) keys.push(k);
	}
	// 主歌名优先：带版本后缀的原名在多数平台搜不出东西
	if (core && artist) add(core + ' ' + artist);
	for (var i = 0; i < brackets.length; i++) if (core) add(core + ' ' + brackets[i]);
	add(core);
	if (title && title !== core && artist) add(title + ' ' + artist);
	if (title && title !== core) add(title);
	return keys.slice(0, 4);
}

// 单个搜索最多等 2.5 秒：QQ 搜索偶发 5 秒无结果，不能让它拖住整条歌词链
function lxRace(promise, ms, fallback) {
	return Promise.race([
		promise.then(null, function () { return fallback; }),
		new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })
	]);
}

function lxCollectCandidates(keyword, skipSource) {
	var tasks = [];
	if (skipSource !== 'wy') tasks.push(lxRace(searchNetease(keyword, 1).then(function (r) { return ((r && r.list) || []).map(function (x) { x.__src = 'wy'; return x; }); }), 2500, []));
	if (skipSource !== 'tx') tasks.push(lxRace(searchQQ(keyword, 1).then(function (r) { return ((r && r.list) || []).map(function (x) { x.__src = 'tx'; return x; }); }), 2500, []));
	if (skipSource !== 'kw') tasks.push(lxRace(searchKuwo(keyword, 1).then(function (r) { return ((r && r.list) || []).map(function (x) { x.__src = 'kw'; return x; }); }), 2500, []));
	if (skipSource !== 'kg') tasks.push(lxRace(searchKugou(keyword, 1).then(function (r) { return ((r && r.list) || []).map(function (x) { x.__src = 'kg'; return x; }); }), 2500, []));
	return Promise.all(tasks).then(function (lists) {
		var all = [];
		for (var i = 0; i < lists.length; i++) {
			for (var j = 0; j < lists[i].length; j++) all.push(lists[i][j]);
		}
		return all;
	}, function () { return []; });
}

// 歌名 0.6 / 歌手 0.25 / 时长 0.15
function lxScoreItem(item, cand) {
	var t = lxTitleSim(item.title, cand.title);
	var a = lxArtistSim(item.artist || item.singer, cand.artist || cand.singer);
	var d1 = lxDurSec(item), d2 = lxDurSec(cand), durS = 0.4, diff = 0;
	if (d1 && d2) {
		diff = Math.abs(d1 - d2);
		durS = diff <= 3 ? 1 : diff <= 8 ? 0.7 : diff <= 20 ? 0.3 : 0;
	}
	// 同分时优先「干净版」歌名：带 (黑胶版)(LP版)(伴奏) 的条目很多在歌词库里根本没有词，
	// 排前会白白占掉取词名额
	var pen = (lxCoreTitle(cand.title) === qsNorm(cand.title)) ? 0 : 0.03;
	// Live / 伴奏 / Remix / 片段 这类版本标签不一致时，歌词时间轴基本对不上（句句差半拍），要压分
	if (lxVerTag(item.title) !== lxVerTag(cand.title)) pen += 0.12;
	return { score: 0.6 * t + 0.25 * a + 0.15 * durS - pen, t: t, a: a, durS: durS, diff: diff };
}

// 从歌名里抽版本标签：live / 伴奏 / remix / 片段 / 纯音乐
function lxVerTag(title) {
	var s = qsNorm(title || '');
	var tags = [];
	if (/live|演唱会|现场|音乐会/.test(s)) tags.push('live');
	if (/伴奏|纯音乐|instrumental|karaoke|offvocal|消音/.test(s)) tags.push('inst');
	if (/remix|混音|dj|加速|慢速/.test(s)) tags.push('remix');
	if (/片段|试听|铃声|clip/.test(s)) tags.push('clip');
	return tags.join('|');
}

// 入门槛：主歌名完全一致时，歌手或时长有一项对得上就收（括号版本、Remastered 都能过）；
// 只部分重合的，必须歌手很像 + 时长接近，避免串到同名前缀的别的歌。
function lxAcceptCandidate(m) {
	if (m.t >= 0.99) return m.a >= 0.5 || m.durS >= 0.7;
	if (m.t >= 0.8) return m.score >= 0.8 && (m.a >= 0.6 || m.durS >= 0.7);
	if (m.t >= 0.6) return m.score >= 0.85 && m.a >= 0.85 && m.durS >= 0.7;
	return false;
}

function lxFindTimed(item, skipSource, budget) {
	var keys = lxSearchKeys(item);
	var tried = {};
	var i = 0;
	var deadline = Date.now() + (budget || 6000);

	function tryKey() {
		if (i >= keys.length || Date.now() > deadline) return Promise.resolve(null);
		var keyword = keys[i++];
		return lxCollectCandidates(keyword, skipSource).then(function (list) {
			var scored = [];
			for (var j = 0; j < list.length; j++) {
				var c = list[j];
				var m = lxScoreItem(item, c);
				if (!lxAcceptCandidate(m)) continue;
				scored.push({ item: c, score: m.score, diff: m.diff });
			}
			// 分数高的优先，同分时时长更接近的优先
			scored.sort(function (a, b) {
				if (Math.abs(b.score - a.score) > 0.02) return b.score - a.score;
				return a.diff - b.diff;
			});
			var top = [];
			for (var k = 0; k < scored.length && top.length < 5; k++) {
				var c = scored[k].item;
				var cid = String(c.id || '');
				if (tried[cid]) continue;
				tried[cid] = true;
				top.push(c);
			}
			if (!top.length) return tryKey();
			// 候选词并行取，按分数顺序取第一个带时间轴的，避免一个个排队干等
			// 并行多取几个：同名不同版本的条目经常「有歌没词」，只取 3 个容易全军覆没
			var tasks = [];
			for (var q = 0; q < top.length; q++) {
				(function (cand) {
					var info = parseItemId(cand);
					tasks.push(lxFetchBySource(cand.__src || info.source, info.id, cand).then(lxWrap, function () { return null; }));
				})(top[q]);
			}
			return Promise.all(tasks).then(function (results) {
				for (var r = 0; r < results.length; r++) {
					if (results[r] && results[r].timed) return results[r];
				}
				// 都是无时间轴 / 取不到，换下一个关键词再试
				if (Date.now() <= deadline) return tryKey();
				// 至少留一份无时间轴的词兜底
				for (var r2 = 0; r2 < results.length; r2++) {
					if (results[r2] && results[r2].raw) return results[r2];
				}
				return null;
			});
		});
	}
	return tryKey();
}


// ==================== 合并「碳酸歌词」「歌词网」：汽水音乐 + followlyrics 兜底 ====================
// 汽水音乐（碳酸歌词里的主源）：搜索 → item_id → custom/contents 里拿 lyric_info.lyric_text（本身就是 LRC）
function lxQishuiSearch(keyword) {
	return lxRace(req({
		url: 'https://api-vehicle.volcengine.com/v2/search/type?keyword=' + encodeURIComponent(keyword) +
			'&search_type=music&limit=10&real_offset=0&search_source=qishui',
		headers: { 'User-Agent': UA_MOBI },
		timeout: 10000
	}).then(function (r) {
		var d = parseMaybeJson(r.data) || {};
		return ((d.data || {}).list) || [];
	}, function () { return []; }), 4000, []);
}

function lxQishuiLyric(item) {
	var keys = lxSearchKeys(item);
	if (!keys.length) return Promise.resolve(null);
	return lxQishuiSearch(keys[0]).then(function (list) {
		var best = null, bestScore = 0;
		for (var i = 0; i < list.length; i++) {
			var x = list[i] || {};
			if (!x.item_id) continue;
			var m = lxScoreItem(item, {
				title: x.title || '',
				artist: ((x.author_info || {}).name) || '',
				duration: 0
			});
			if (!lxAcceptCandidate(m)) continue;
			if (m.score > bestScore) { bestScore = m.score; best = x; }
		}
		if (!best) return null;
		return req({
			url: 'https://api-vehicle.volcengine.com/v2/custom/contents?sources=qishui&need_author=1&need_album=1&need_ugc=1&need_stat=1&item_ids=' +
				encodeURIComponent(best.item_id),
			headers: { 'User-Agent': UA_MOBI },
			timeout: 10000
		}).then(function (r) {
			var d = parseMaybeJson(r.data) || {};
			var det = ((d.data || {}).list || [])[0] || {};
			var txt = String(((det.lyric_info || {}).lyric_text) || '');
			if (!txt) return null;
			return { raw: txt, artwork: best.cover_url || '', timed: /\[\d{1,2}:\d{2}/.test(txt) };
		}, function () { return null; });
	}, function () { return null; });
}

// 歌词网 followlyrics.com：搜索结果是一个 4 列表格（歌曲 / 歌手 / 专辑 / 歌词）
function lxParseGeciwangRows(body) {
	var out = [];
	var trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi, tr;
	while ((tr = trRe.exec(body))) {
		var cells = [], tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi, td;
		while ((td = tdRe.exec(tr[1]))) cells.push(td[1]);
		if (cells.length < 3) continue;
		var hrefM = /<a[^>]+href="([^"]+)"/i.exec(cells[0]);
		if (!hrefM) continue;
		var title = kgClean(kgHtmlDecode(cells[0]));
		var artist = kgClean(kgHtmlDecode(cells[1]));
		var album = kgClean(kgHtmlDecode(cells[2]));
		if (!title) continue;
		var href = hrefM[1].replace(/&amp;/g, '&');
		if (!/^http/i.test(href)) href = 'https://zh.followlyrics.com' + (href.charAt(0) === '/' ? href : '/' + href);
		out.push({ title: title, artist: artist, album: album, url: href });
	}
	return out;
}

// 歌词页里 div#lyrics 是一张 [时间] / 歌词 两列表；没有时间轴时退回纯文本
function lxParseGeciwangLyric(body) {
	var i = body.search(/id="lyrics"/i);
	if (i < 0) return null;
	var seg = body.slice(i, body.indexOf('</div>', i) > i ? body.indexOf('</div>', i) : body.length);
	var timed = [], plain = [];
	var trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi, tr;
	while ((tr = trRe.exec(seg))) {
		var cells = [], tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi, td;
		while ((td = tdRe.exec(tr[1]))) cells.push(kgClean(kgHtmlDecode(td[1])).trim());
		if (!cells.length) continue;
		var tc = cells[0] || '';
		if (/^\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(tc)) timed.push(tc + (cells[1] || ''));
		else if (cells.length >= 2 && cells[1]) plain.push(cells[1]);
		else if (tc) plain.push(tc);
	}
	if (timed.length) return { raw: timed.join('\n'), timed: true };
	if (plain.length) return { raw: plain.join('\n'), timed: false };
	var txt = kgClean(kgHtmlDecode(seg.replace(/<[^>]+>/g, '\n'))).replace(/\s{2,}/g, ' ');
	if (!txt) return null;
	return { raw: txt.replace(/(\]|】)/g, '$1\n'), timed: false };
}

function lxGeciwangLyric(item) {
	var keys = lxSearchKeys(item);
	if (!keys.length) return Promise.resolve(null);

	function byKey(n) {
		if (n >= keys.length) return Promise.resolve(null);
		return lxRace(req({
			url: 'https://zh.followlyrics.com/search?name=' + encodeURIComponent(keys[n]) + '&type=song',
			headers: { 'User-Agent': UA_MOBI, 'Accept': 'text/html,application/xhtml+xml' },
			timeout: 10000
		}).then(function (r) {
			return lxParseGeciwangRows(String((r && (r.raw || r.data)) || ''));
		}, function () { return []; }), 4000, []).then(function (rows) {
			var best = null, bestScore = 0;
			for (var i = 0; i < rows.length; i++) {
				var m = lxScoreItem(item, { title: rows[i].title, artist: rows[i].artist, duration: 0 });
				if (!lxAcceptCandidate(m)) continue;
				if (m.score > bestScore) { bestScore = m.score; best = rows[i]; }
			}
			if (!best) return byKey(n + 1);
			return req({
				url: best.url,
				headers: { 'User-Agent': UA_MOBI, 'Accept': 'text/html,application/xhtml+xml' },
				timeout: 10000
			}).then(function (r2) {
				var got = lxParseGeciwangLyric(String((r2 && (r2.raw || r2.data)) || ''));
				if (got && got.raw) return got;
				return byKey(n + 1);
			}, function () { return byKey(n + 1); });
		});
	}
	return byKey(0);
}

// 歌词搜索：汽水音乐 + 歌词网 两个歌词库的结果合并
function lxLyricSearch(keyword, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	if (p > 1) return Promise.resolve({ isEnd: true, data: [] });

	var qs = lxQishuiSearch(keyword).then(function (list) {
		var data = [];
		for (var i = 0; i < list.length; i++) {
			var x = list[i] || {};
			if (!x.item_id) continue;
			data.push({
				id: 'qs|' + x.item_id,
				platform: PLUGIN_PLATFORM,
				title: x.title || '',
				artist: ((x.author_info || {}).name) || '',
				album: ((x.album_info || {}).name) || '',
				artwork: x.cover_url || '',
				duration: 0,
				source: 'qs'
			});
		}
		return data;
	}, function () { return []; });

	var gw = req({
		url: 'https://zh.followlyrics.com/search?name=' + encodeURIComponent(keyword) + '&type=song',
		headers: { 'User-Agent': UA_MOBI, 'Accept': 'text/html,application/xhtml+xml' },
		timeout: 10000
	}).then(function (r) {
		var rows = lxParseGeciwangRows(String((r && (r.raw || r.data)) || ''));
		var data = [];
		for (var i = 0; i < rows.length; i++) {
			if (!rows[i].url) continue;
			data.push({
				id: rows[i].url,
				platform: PLUGIN_PLATFORM,
				title: rows[i].title,
				artist: rows[i].artist,
				album: rows[i].album,
				artwork: '',
				duration: 0,
				source: 'gw'
			});
		}
		return data;
	}, function () { return []; });

	return Promise.all([qs, gw]).then(function (arr) {
		var data = [], i;
		for (i = 0; i < arr[0].length; i++) data.push(arr[0][i]);
		for (i = 0; i < arr[1].length; i++) data.push(arr[1][i]);
		return { isEnd: true, data: data };
	});
}

// 两个歌词库并行查，优先带时间轴的
function lxExtraLyric(item) {
	return Promise.all([
		lxRace(lxQishuiLyric(item), 6000, null),
		lxRace(lxGeciwangLyric(item), 7000, null)
	]).then(function (res) {
		var plain = null;
		for (var i = 0; i < res.length; i++) {
			var r = res[i] ? lxWrap(res[i]) : null;
			if (!r) continue;
			if (r.timed) return r;
			if (!plain) plain = r;
		}
		return plain;
	}, function () { return null; });
}

function getLyric(musicItem) {
	var info = parseItemId(musicItem);
	var idKey = String((musicItem && musicItem.id) || '');
	if (!idKey) return Promise.resolve(null);

	// 歌词搜索结果：歌词网页面地址 / 汽水 item_id
	if (/^http/i.test(idKey) && /followlyrics\.com/i.test(idKey)) {
		return req({
			url: idKey,
			headers: { 'User-Agent': UA_MOBI, 'Accept': 'text/html,application/xhtml+xml' },
			timeout: 10000
		}).then(function (r) {
			var got = lxParseGeciwangLyric(String((r && (r.raw || r.data)) || ''));
			return got && got.raw ? { rawLrc: got.raw } : null;
		}, function () { return null; });
	}
	if (/^qs\|/.test(idKey)) {
		return req({
			url: 'https://api-vehicle.volcengine.com/v2/custom/contents?sources=qishui&need_author=1&need_album=1&need_ugc=1&need_stat=1&item_ids=' +
				encodeURIComponent(idKey.slice(3)),
			headers: { 'User-Agent': UA_MOBI },
			timeout: 10000
		}).then(function (r) {
			var d = parseMaybeJson(r.data) || {};
			var det = ((d.data || {}).list || [])[0] || {};
			var txt = String(((det.lyric_info || {}).lyric_text) || '');
			return txt ? { rawLrc: txt } : null;
		}, function () { return null; });
	}

	var cacheKey = idKey + '|' + qsNorm(musicItem.title || '');
	var hit = _lyricCache[cacheKey];
	if (hit && Date.now() - hit.ts < LYR_TTL) {
		if (!hit.value) return Promise.resolve(null);
		return Promise.resolve(hit.value.translation ? { rawLrc: hit.value.raw, translation: hit.value.translation } : { rawLrc: hit.value.raw });
	}

	var hint = _lyricHint[idKey];
	var primary = lxFetchBySource(hint ? hint.source : info.source, hint ? hint.id : info.id, musicItem);

	return primary.then(lxWrap).then(function (res) {
		if (res && res.timed) return res;
		// 没有词 / 只有不带时间轴的纯文本 → 跨源找带时间轴的
		return lxFindTimed(musicItem, info.source).then(function (cross) {
			// 跨源拿到带时间轴的词就够了；只有纯文本时继续去下面两个歌词库碰运气
			if (cross && cross.timed) return cross;
			// 汽水音乐 + 歌词网（碳酸歌词 / 歌词网 两个插件的能力）
			return lxExtraLyric(musicItem).then(function (extra) {
				if (extra && extra.timed) return extra;
				return cross || extra || res || null;
			});
		});
	}).then(function (res) {
		var value = res && res.raw ? { raw: res.raw, translation: res.translation || '' } : null;
		// 拿到的是纯文本（没有时间轴）时，按歌长补一条时间轴，避免高亮完全不跟唱
		if (value && res && !res.timed) {
			var syn = lxSynthesizeTimed(value.raw, lxDurSec(musicItem));
			if (syn) value.raw = syn;
		}
		_lyricCache[cacheKey] = { value: value, ts: Date.now() };
		if (!value) return null;
		// MusicFree 的歌词契约是 { rawLrc }，返回裸字符串 App 端解析不出词
		return value.translation ? { rawLrc: value.raw, translation: value.translation } : { rawLrc: value.raw };
	}, function () {
		_lyricCache[cacheKey] = { value: null, ts: Date.now() };
		return null;
	});
}

// ==================== 酷狗（榜单 / 歌单 / 搜索 / 歌词） ====================
// 说明：酷狗官方取链接口已对第三方关闭（playInfo 返回空 url、play/getdata 报 30020），
// 所以酷狗的歌曲播放采用「跨源取链」：拿歌名+歌手去酷我/网易云找同一首，再取直链。
var KG_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';
var KG_HEADERS = {
	'User-Agent': KG_UA,
	'Referer': 'https://m.kugou.com/'
};

function kgApi(url) {
	return req({ url: url, headers: KG_HEADERS, timeout: 12000 }).then(function (r) {
		var d = parseMaybeJson(r.data);
		if (!d || typeof d !== 'object') throw new Error('酷狗接口返回异常');
		return d;
	});
}

function kgImg(u) {
	var s = String(u || '');
	if (!s) return '';
	return fixPicUrl(s);
}

function b64ToUtf8(b64) {
	var s = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
	if (typeof atob === 'function') {
		try {
			var bin = atob(s);
			var out = '';
			for (var i = 0; i < bin.length; i++) out += '%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2);
			return decodeURIComponent(out);
		} catch (e) { /* ignore */ }
	}
	if (typeof Buffer !== 'undefined') {
		try { return Buffer.from(s, 'base64').toString('utf8'); } catch (e) { /* ignore */ }
	}
	return '';
}

function kgClean(t) {
	var s = String(t || '');
	s = s.replace(/<[^>]+>/g, '');
	s = s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
	return s.replace(/\s+/g, ' ').trim();
}

function kgSongItem(s) {
	if (!s) return null;
	var hash = String(s.hash || s.HQFileHash || s.SQFileHash || s.FileHash || '');
	if (!hash) return null;

	// 酷狗不同接口给的字段差别很大：搜索接口有 songname/singername，
	// 榜单和歌单详情只给 filename（"歌手 - 歌名"）或 authors 数组。
	// 这里统一按「songname → filename 后半段」取歌名，「singername → authors → filename 前半段」取歌手，
	// 否则标题会变成 "郑亦辰 - 错的时间遇见对的你" 这种整串。
	var fileName = String(s.filename || s.FileName || s.fileName || '').replace(/\.[a-z0-9]{2,5}$/i, '').trim();
	var fnArtist = '', fnName = '';
	if (fileName) {
		var fnParts = fileName.split(' - ');
		if (fnParts.length > 1) {
			fnArtist = fnParts[0].trim();
			fnName = fnParts.slice(1).join(' - ').trim();
		} else {
			fnName = fileName;
		}
	}
	var name = kgClean(s.songname || s.SongName || fnName);
	if (!name) return null;

	var authors = s.authors || [];
	var artist0 = String((authors[0] && (authors[0].author_name || authors[0].name)) || '');
	var artist = kgClean(s.singername || s.SingerName || s.singer_name || artist0 || fnArtist);
	var dur = Number(s.duration || s.Duration || s.timeLength || 0);
	if (dur > 100000) dur = Math.round(dur / 1000);
	var pic = kgCoverOf(s);
	// 没有专辑图时，用作者头像占位（榜单接口的 authors[].sizable_avatar）
	var softPic = pic ? '' : fixPicUrl(String((authors[0] && authors[0].sizable_avatar) || ''));
	var item = {
		id: 'kg|' + hash,
		platform: PLUGIN_PLATFORM,
		title: name,
		artist: artist,
		artwork: pic,
		album: String(s.album_name || s.AlbumName || s.albumname || ''),
		duration: dur > 0 ? dur * 1000 : 0,
		source: 'kg'
	};
	if (softPic) item.coverFallback = softPic;
	return item;
}

function searchKugou(keyword, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var url = 'https://songsearch.kugou.com/song_search_v2?keyword=' + encodeURIComponent(keyword) +
		'&page=' + p + '&pagesize=' + SEARCH_LIMIT + '&platform=WebFilter&userid=0&clientver=2000' +
		'&iscorrection=1&privilege_filter=0&filter=10&area_code=1&tag=em';
	return kgApi(url).then(function (d) {
		var lists = (d.data && d.data.lists) || [];
		var out = [];
		for (var i = 0; i < lists.length; i++) {
			var it = kgSongItem(lists[i]);
			if (it) out.push(it);
		}
		var total = Number((d.data && (d.data.total || d.data.total_count)) || 0);
		return { list: out, total: total };
	});
}

function kgTopListGroup() {
	return kgApi('https://mobiles.kugou.com/api/v3/rank/list?version=8000&plat=0&pagesize=30&parentid=0&area_code=1&musician=0&withsong=1').then(function (d) {
		var info = (d.data && d.data.info) || [];
		var sheets = [];
		for (var i = 0; i < info.length; i++) {
			var r = info[i] || {};
			if (!r.rankid) continue;
			sheets.push({
				id: 'kgtop|' + String(r.rankid),
				platform: PLUGIN_PLATFORM,
				title: String(r.rankname || ''),
				artwork: kgImg(r.album_img_9 || r.banner_9 || r.base_img || ''),
				playCount: Number((r.playtimes || r.visits || 0)),
				description: String(r.intro || ''),
				worksNum: Number(r.songcount || r.rank_count || 0),
				source: 'kg',
				kgRankId: Number(r.rankid) || 0
			});
		}
		return { title: '酷狗榜单', data: sheets };
	}, function () { return null; });
}

function kgTopListDetail(topListItem, page) {
	var rankId = Number((topListItem && topListItem.kgRankId) || String((topListItem && topListItem.id) || '').replace('kgtop|', ''));
	var p = Math.max(1, parseInt(page, 10) || 1);
	var url = 'https://mobiles.kugou.com/api/v3/rank/song?rankid=' + rankId + '&page=' + p +
		'&pagesize=' + SEARCH_LIMIT + '&plat=0&version=8000';
	return kgApi(url).then(function (d) {
		var info = (d.data && d.data.info) || [];
		var total = Number((d.data && (d.data.total || d.data.rank_count)) || 0);
		var list = [];
		for (var i = 0; i < info.length; i++) {
			var it = kgSongItem(info[i]);
			if (it) list.push(it);
		}
		return {
			isEnd: total ? (p * SEARCH_LIMIT >= total) : (list.length < SEARCH_LIMIT),
			topListItem: topListItem,
			musicList: list
		};
	});
}

function kgTagGroups() {
	return Promise.resolve([
		{
			title: '酷狗 · 歌单',
			data: [
				{ id: 'kg|hot', title: '热门歌单', source: 'kg' }
			]
		}
	]);
}

function gTagFallback() {
	return { title: '酷狗 · 热门分类', data: [
		{ id: 'kg|14', title: '80后', source: 'kg' },
		{ id: 'kg|15', title: '90后', source: 'kg' },
		{ id: 'kg|16', title: '00后', source: 'kg' }
	] };
}

function kgSheetList(tagId, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var url = 'https://m.kugou.com/plist/index?json=true&page=' + p + (tagId ? ('&tagid=' + tagId) : '');
	return kgApi(url).then(function (d) {
		var info = (((d.plist || {}).list) || {}).info || [];
		var total = Number((((d.plist || {}).list) || {}).total || 0);
		var out = [];
		for (var i = 0; i < info.length; i++) {
			var s = info[i] || {};
			if (!s.specialid) continue;
			out.push({
				id: 'kgsheet|' + String(s.specialid),
				platform: PLUGIN_PLATFORM,
				title: String(s.specialname || s.special_name || ''),
				artwork: kgImg(s.specialimg || s.special_img || s.imgurl || ''),
				playCount: Number(s.playcount || 0),
				description: String(s.intro || ''),
				worksNum: Number(s.songcount || 0),
				source: 'kg',
				kgSpecialId: Number(s.specialid) || 0,
				creatorName: String(s.nickname || '')
			});
		}
		return { data: out, total: total };
	});
}

function kgSheetDetail(specialId, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	// 旧的 m.kugou.com/plist/list/<id>?json=true 现在直接 301，改走 mobiles 的分页接口
	var url = 'https://mobiles.kugou.com/api/v3/special/song?specialid=' + encodeURIComponent(specialId) +
		'&page=' + p + '&pagesize=' + SHEET_PAGE_SIZE + '&version=8000&plat=0&area_code=1';
	return kgApi(url).then(function (d) {
		var raw = (((d || {}).data || {}).info) || [];
		var total = Number(((d || {}).data || {}).total || 0);
		var list = [];
		for (var i = 0; i < raw.length; i++) {
			var it = kgSongItem(raw[i]);
			if (it) list.push(it);
		}
		return {
			isEnd: total ? (p - 1) * SHEET_PAGE_SIZE + raw.length >= total : raw.length < SHEET_PAGE_SIZE,
			list: list,
			total: total
		};
	});
}

function kgSheetItemObj(s) {
	if (!s) return null;
	return {
		id: 'kgsheet|' + String(s.specialid || ''),
		platform: PLUGIN_PLATFORM,
		title: String(s.specialname || s.special_name || ''),
		artwork: kgImg(s.imgurl || s.specialimg || ''),
		playCount: Number(s.playcount || 0),
		worksNum: Number(s.songcount || 0),
		source: 'kg'
	};
}

function kgLyricSearch(keyword, durSec, hash) {
	var url = 'https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=' + encodeURIComponent(keyword || '') +
		'&duration=' + (durSec ? durSec * 1000 : '') + '&hash=' + encodeURIComponent(hash || '');
	return kgApi(url).then(function (d) { return (d && d.candidates) || []; }, function () { return []; });
}

// 候选歌词按「歌名 + 歌手 + 时长」挑，不能像原来那样直接拿第一条：
// 同一个 hash 下常挂着好几个版本的词，时长差几秒就会整首错位。
function kgPickLyricCandidate(cands, item) {
	if (!cands.length) return null;
	if (!item) return cands[0];
	var title = String(item.title || '').trim();
	var artist = String(item.artist || item.singer || '').split(' / ')[0].split('/')[0].trim();
	var dur = lxDurSec(item);
	var best = null, bestScore = -1;
	for (var i = 0; i < cands.length; i++) {
		var c = cands[i] || {};
		var score = 0.45 * (title ? lxTitleSim(title, c.song) : 0.5) + 0.3 * (artist && c.singer ? lxArtistSim(artist, c.singer) : 0.5);
		if (dur && c.duration) {
			var diff = Math.abs(Number(c.duration) / 1000 - dur);
			score += 0.25 * (diff <= 3 ? 1 : diff <= 8 ? 0.65 : diff <= 20 ? 0.25 : 0);
		} else {
			score += 0.1;
		}
		if (score > bestScore) { bestScore = score; best = c; }
	}
	return best || cands[0];
}

function kgDownloadLrc(c) {
	var url = 'https://lyrics.kugou.com/download?ver=1&client=pc&id=' + encodeURIComponent(c.id) +
		'&accesskey=' + encodeURIComponent(c.accesskey) + '&fmt=lrc&charset=utf8';
	return kgApi(url).then(function (d) {
		if (!d || !d.content) return null;
		var lrc = String(d.content);
		if (lrc.indexOf('[') < 0) lrc = b64ToUtf8(lrc);
		if (!lrc || lrc.indexOf('[') < 0) return null;
		return { raw: lrc };
	}, function () { return null; });
}

function getLyricKg(hash, item) {
	// 带「(黑胶版)」这类后缀的原名在歌词库里搜不到，改用去掉版本尾巴的主歌名
	var title = (item && (lxCoreTitleText(item.title) || item.title)) || '';
	var dur = lxDurSec(item);
	return kgLyricSearch(title, dur, hash).then(function (cands) {
		if (!cands.length && title) {
			// hash 查不到（UGC / 翻唱曲目常见）时，用「歌名 + 时长」再搜一次
			return kgLyricSearch(title, dur, '').then(function (c2) {
				var c = kgPickLyricCandidate(c2, item);
				return c ? kgDownloadLrc(c) : null;
			});
		}
		var c = kgPickLyricCandidate(cands, item);
		return c ? kgDownloadLrc(c) : null;
	}, function () { return null; });
}

// ===== 汽水源的「智能匹配排序规则」（取自汽水插件下发的 rank 配置）=====
// w:[0.6,0.4] = 歌名权重 0.6 / 歌手权重 0.4；m:0.8 命中阈值；e = 需要排除的翻录版本关键词
var QS_RANK = {
	nameWeight: 0.6,
	artistWeight: 0.4,
	minScore: 0.8,
	banWords: [
		{ tag: 'live', re: /live|演唱会|现场|concert/i },
		{ tag: 'dj', re: /dj|remix|混音|电音/i },
		{ tag: 'banzou', re: /伴奏|off.?vocal|纯音乐/i }
	]
};

function qsNorm(t) {
	return String(t || '')
		.toLowerCase()
		.replace(/&amp;/g, '&')
		.replace(/[\s\-_·、,，。.!！?？:：;；'\"“”‘’()（）[\]【】<>《》]/g, '');
}

function qsSim(a, b) {
	var x = qsNorm(a), y = qsNorm(b);
	if (!x || !y) return 0;
	if (x === y) return 1;
	if (x.length >= 2 && y.length >= 2 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) {
		return 0.8;
	}
	// 字符重合度（Jaccard 近似）
	var set = {}, hit = 0, total = 0, i;
	for (i = 0; i < x.length; i++) set[x.charAt(i)] = true;
	for (i = 0; i < y.length; i++) {
		if (!set[y.charAt(i)]) total++;
		else { hit++; total++; }
	}
	for (i = 0; i < x.length; i++) { if (y.indexOf(x.charAt(i)) < 0) total++; }
	if (!total) return 0;
	return (2 * Math.min(hit, Math.min(x.length, y.length))) / (x.length + y.length) * 0.7;
}

// 按汽水的排序规则，从候选列表里挑最像原曲的一条
function qsPickBest(list, title, artist) {
	var best = null, bestScore = -1;
	var srcHasBan = {};
	var i, k;
	for (k = 0; k < QS_RANK.banWords.length; k++) {
		srcHasBan[QS_RANK.banWords[k].tag] = QS_RANK.banWords[k].re.test(String(title || ''));
	}
	for (i = 0; i < list.length; i++) {
		var c = list[i] || {};
		var banned = false;
		for (k = 0; k < QS_RANK.banWords.length; k++) {
			var bw = QS_RANK.banWords[k];
			if (!srcHasBan[bw.tag] && bw.re.test(String(c.title || ''))) { banned = true; break; }
		}
		if (banned) continue;
		var score = QS_RANK.nameWeight * qsSim(title, c.title) +
			QS_RANK.artistWeight * (artist ? qsSim(artist, c.artist) : 0.5);
		if (score > bestScore) { bestScore = score; best = c; }
	}
	if (best && bestScore >= QS_RANK.minScore) return best;
	if (best && bestScore >= 0.55) return best;
	return null;
}

// 酷狗歌曲跨源取链：用汽水的排序规则在酷我里挑最匹配的一条
function getMediaSourceKgLegacy(musicItem, q) {
	var title = String(musicItem.title || '').trim();
	var artist = String(musicItem.artist || musicItem.singer || '').split('/')[0].trim();
	var key = (title + ' ' + artist).trim();
	if (!key) return Promise.reject(new Error('缺少歌名'));
	return searchKuwo(key, 1).then(function (r) {
		var list = (r && r.list) || [];
		if (!list.length) throw new Error('未匹配到可播放源');
		var best = qsPickBest(list, title, artist) || list[0];
		musicItem.__kgMatched = best.title + ' / ' + best.artist;
		// 酷狗放的是酷我这条音频，歌词改从它取，时间轴才对得上
		lxRemember(musicItem, 'kw', best.sourceId);
		return getMediaSourceKw(best, q);
	});
}

// ==================== 网易云通用接口层（榜单/歌单/歌手/专辑/评论） ====================
var WY_HEADERS = {
	'User-Agent': UA_PC,
	'Referer': 'https://music.163.com/',
	'Cookie': 'appver=2.0.2; os=pc'
};
// 填了 CONFIG.neteaseCookie（如 MUSIC_U=xxxx）就能取私密歌单/私密歌曲
(function () {
	var extra = String(CONFIG.neteaseCookie || '').trim();
	if (!extra) return;
	WY_HEADERS.Cookie = WY_HEADERS.Cookie + '; ' + extra;
})();

function sleep(ms) {
	return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function wyApi(path, extra, retried) {
	var headers = {};
	var k;
	for (k in WY_HEADERS) headers[k] = WY_HEADERS[k];
	if (extra) { for (k in extra) headers[k] = extra[k]; }
	return req({ url: 'https://music.163.com' + path, headers: headers, timeout: 12000 }).then(function (r) {
		var d = r.data;
		if (typeof d === 'string') throw new Error('网易云接口返回异常');
		if (d && d.code && d.code !== 200 && !d.result && !d.playlist && !d.album && !d.songs) {
			throw new Error('网易云接口 code=' + d.code);
		}
		return d || {};
	}, function (e) {
		// 网易云偶发限流，重试一次
		if (retried) throw e;
		return sleep(400).then(function () { return wyApi(path, extra, true); });
	});
}

function httpsPic(u) {
	return fixPicUrl(u);
}

// 兼容 cloudsearch 与 song/detail 两种歌曲结构
function wySongItem(s) {
	if (!s || s.id == null) return null;
	var ar = s.ar || s.artists || [];
	var al = s.al || s.album || {};
	var names = [];
	for (var i = 0; i < ar.length; i++) names.push(String(ar[i].name || ''));
	var durMs = Number(s.dt || s.duration || 0);
	return {
		id: 'wy|' + s.id,
		platform: PLUGIN_PLATFORM,
		title: String(s.name || ''),
		artist: names.join(' / '),
		album: String(al.name || ''),
		artwork: wyCoverOf(s),
		duration: Math.round(durMs / 1000),
		source: 'wy',
		sourceId: String(s.id),
		singer: names.join(' / '),
		albumName: String(al.name || ''),
		albumId: al.id ? String(al.id) : '',
		artistId: ar.length && ar[0].id ? String(ar[0].id) : ''
	};
}

function wyAlbumItem(al) {
	if (!al || al.id == null) return null;
	var ar = al.artists || al.ar || [];
	var names = [];
	for (var i = 0; i < ar.length; i++) names.push(String(ar[i].name || ''));
	if (!names.length && al.artist) names.push(String(al.artist.name || al.artist || ''));
	return {
		id: String(al.id),
		platform: PLUGIN_PLATFORM,
		title: String(al.name || ''),
		artist: names.join(' / '),
		artwork: httpsPic(al.picUrl || al.coverImgUrl),
		description: String(al.description || ''),
		worksNum: Number(al.size || al.trackCount || 0),
		date: al.publishTime ? new Date(Number(al.publishTime)).toISOString().slice(0, 10) : '',
		source: 'wy'
	};
}

function wyArtistItem(a) {
	if (!a || a.id == null) return null;
	return {
		id: String(a.id),
		platform: PLUGIN_PLATFORM,
		name: String(a.name || ''),
		avatar: httpsPic(a.picUrl || a.img1v1Url || a.cover),
		description: String(a.briefDesc || ''),
		fans: Number(a.fans || 0),
		albumSize: Number(a.albumSize || 0),
		musicSize: Number(a.musicSize || 0),
		source: 'wy'
	};
}

function wySheetItem(pl) {
	if (!pl || pl.id == null) return null;
	var creator = pl.creator || {};
	return {
		id: String(pl.id),
		platform: PLUGIN_PLATFORM,
		title: String(pl.name || ''),
		artwork: httpsPic(pl.coverImgUrl || pl.picUrl),
		description: String(pl.description || ''),
		worksNum: Number(pl.trackCount || 0),
		playCount: Number(pl.playCount || 0),
		artist: String(creator.nickname || ''),
		source: 'wy'
	};
}

// 按类型搜索（1 单曲 / 10 专辑 / 100 歌手 / 1000 歌单）
function wyCloudSearch(keyword, type, page, limit) {
	var size = limit || SEARCH_LIMIT;
	var offset = (page - 1) * size;
	var body = getQuery([['s', keyword], ['type', String(type)], ['limit', size], ['offset', offset]]);
	return req({
		url: 'https://music.163.com/api/cloudsearch/pc',
		method: 'POST',
		data: body,
		headers: {
			'User-Agent': UA_PC,
			'Referer': 'https://music.163.com/',
			'Cookie': 'appver=2.0.2; os=pc',
			'Content-Type': 'application/x-www-form-urlencoded'
		},
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		if (typeof d === 'string') throw new Error('网易云搜索返回异常');
		return d.result || {};
	});
}

function wySongDetailBatch(ids) {
	if (!ids || !ids.length) return Promise.resolve([]);
	return wyApi('/api/song/detail?ids=[' + ids.join(',') + ']').then(function (d) {
		return d.songs || [];
	}, function () { return []; });
}

// 歌单/榜单里的完整 trackId 列表
var _wyPlCache = Object.create(null);
var WY_PL_CACHE_TTL = 5 * 60 * 1000;
function _wyPlCachePut(key, value) {
	var keys = Object.keys(_wyPlCache);
	if (keys.length >= 6) delete _wyPlCache[keys[0]];
	_wyPlCache[key] = { value: value, ts: Date.now() };
}
// 歌单详情（含全部 trackIds）响应很大，几千首有 2MB+；导入时每页都重下一次会拖成几分钟，
// 这里按歌单 id 缓存 5 分钟，一次导入只真正下载一次。
function wyPlaylistTrackIds(id) {
	var _k = String(id || '');
	var _hit = _wyPlCache[_k];
	if (_hit && Date.now() - _hit.ts < WY_PL_CACHE_TTL) return Promise.resolve(_hit.value);
	return wyApi('/api/v6/playlist/detail?id=' + encodeURIComponent(id) + '&n=200&s=0').then(function (d) {
		var pl = d.playlist || d.result || {};
		var ids = [];
		var raw = pl.trackIds || [];
		for (var i = 0; i < raw.length; i++) ids.push(raw[i].id);
		if (!ids.length && pl.tracks) {
			for (var j = 0; j < pl.tracks.length; j++) ids.push(pl.tracks[j].id);
		}
		var value = { playlist: pl, ids: ids, tracks: pl.tracks || [] };
		_wwyPlCachePutSafe(_k, value);
		return value;
	});
}

function _wwyPlCachePutSafe(k, v) {
	try { _wyPlCachePut(k, v); } catch (e) {}
}

// 分页取歌单歌曲
function wyPlaylistSongsPage(id, page) {
	var pageSize = SHEET_PAGE_SIZE;
	return wyPlaylistTrackIds(id).then(function (info) {
		var start = (page - 1) * pageSize;
		var sliceIds = info.ids.slice(start, start + pageSize);
		var result = { playlist: info.playlist, total: info.ids.length };
		if (!sliceIds.length) {
			result.list = [];
			return result;
		}
		return wySongDetailBatch(sliceIds).then(function (songs) {
			var list = [];
			var byId = {};
			var i;
			for (i = 0; i < songs.length; i++) byId[String(songs[i].id)] = songs[i];
			for (i = 0; i < sliceIds.length; i++) {
				var s = byId[String(sliceIds[i])];
				var item = s ? wySongItem(s) : null;
				if (item) list.push(item);
			}
			result.list = list;
			return result;
		});
	});
}

// ==================== 搜索（按类型分发） ====================
function search(query, page, type) {
	var keyword = String(query || '').trim();
	var p = Math.max(1, parseInt(page, 10) || 1);
	if (!keyword) return Promise.resolve({ isEnd: true, data: [] });

	// 歌词搜索（合并「碳酸歌词」「歌词网」的能力）：返回可直接看词的条目
	if (type === 'lyric') return lxLyricSearch(keyword, p);

	if (type === 'album') {
		return wyCloudSearch(keyword, 10, p, SEARCH_LIMIT).then(function (res) {
			var arr = res.albums || [];
			var data = [];
			for (var i = 0; i < arr.length; i++) {
				var it = wyAlbumItem(arr[i]);
				if (it) data.push(it);
			}
			if (!data.length) throw new Error('没有搜索到专辑');
			return { isEnd: data.length < SEARCH_LIMIT, data: data };
		});
	}

	if (type === 'artist') {
		return wyCloudSearch(keyword, 100, p, SEARCH_LIMIT).then(function (res) {
			var arr = res.artists || [];
			var data = [];
			for (var i = 0; i < arr.length; i++) {
				var it = wyArtistItem(arr[i]);
				if (it) data.push(it);
			}
			if (!data.length) throw new Error('没有搜索到歌手');
			return { isEnd: data.length < SEARCH_LIMIT, data: data };
		});
	}

	if (type === 'sheet') {
		return wyCloudSearch(keyword, 1000, p, SEARCH_LIMIT).then(function (res) {
			var arr = res.playlists || [];
			var data = [];
			for (var i = 0; i < arr.length; i++) {
				var it = wySheetItem(arr[i]);
				if (it) data.push(it);
			}
			if (!data.length) throw new Error('没有搜索到歌单');
			return { isEnd: data.length < SEARCH_LIMIT, data: data };
		});
	}

	return searchMusicAll(keyword, p);
}

// ==================== 榜单（网易云 + QQ 多源） ====================
function wyTopListGroup() {
	return wyApi('/api/toplist').then(function (d) {
		var list = d.list || [];
		var sheets = [];
		for (var i = 0; i < list.length; i++) {
			var it = wySheetItem(list[i]);
			if (it && it.id) {
				it.source = 'wy';
				sheets.push(it);
			}
		}
		return { title: '网易云榜单', data: sheets };
	}, function () { return null; });
}

function qqTopListGroup() {
	return qqApi('https://c.y.qq.com/v8/fcg-bin/fcg_myqq_toplist.fcg?format=json&g_tk=5381&uin=0&needNewCode=1&platform=h5').then(function (d) {
		var tl = (d.data && d.data.topList) || [];
		var sheets = [];
		for (var i = 0; i < tl.length; i++) {
			var t = tl[i];
			sheets.push({
				id: 'txtop|' + String(t.id),
				platform: PLUGIN_PLATFORM,
				title: String(t.topTitle || ''),
				artwork: httpsPic(t.picUrl),
				playCount: Number(t.listenCount || 0),
				description: '',
				worksNum: 0,
				source: 'tx',
				qqTopId: Number(t.id) || 0
			});
		}
		return { title: 'QQ音乐榜单', data: sheets };
	}, function () { return null; });
}

function getTopLists() {
	return Promise.all([wyTopListGroup(), qqTopListGroup(), CONFIG.enableKugou ? kgTopListGroup() : Promise.resolve(null)]).then(function (res) {
		var groups = [];
		if (res[0] && res[0].data.length) groups.push(res[0]);
		if (res[1] && res[1].data.length) groups.push(res[1]);
		if (res[2] && res[2].data.length) groups.push(res[2]);
		if (!groups.length) throw new Error('榜单加载失败，请检查网络');
		return groups;
	});
}

function qqTopListDetail(topListItem, page) {
	var topId = Number((topListItem && topListItem.qqTopId) || String((topListItem && topListItem.id) || '').replace('txtop|', ''));
	var p = Math.max(1, parseInt(page, 10) || 1);
	var begin = (p - 1) * SHEET_PAGE_SIZE;
	var size = SEARCH_LIMIT;
	var url = 'https://c.y.qq.com/v8/fcg-bin/fcg_v8_toplist_cp.fcg?topid=' + topId +
		'&format=json&page=' + (p - 1) + '&type=top&song_begin=' + begin + '&song_num=' + size + '&g_tk=5381';
	return qqApi(url).then(function (d) {
		var raw = d.songlist || [];
		var status = d.topinfo && d.topinfo.topinfo ? d.topinfo.topinfo : {};
		var total = Number(status.total_song_num || d.total_song_num || 0);
		var list = [];
		for (var i = 0; i < raw.length; i++) {
			var s = raw[i].data || raw[i];
			var it = qqSongItem(s);
			if (it) list.push(it);
		}
		var head = Object.assign({}, topListItem || {});
		head.worksNum = total;
		head.description = status.info ? String(status.info).replace(/<[^>]+>/g, '') : String(head.description || '');
		return {
			isEnd: total ? begin + size >= total : raw.length < size,
			topListItem: head,
			musicList: list
		};
	});
}

function getTopListDetail(topListItem, page) {
	return withCoversResult(getTopListDetailRaw(topListItem, page));
}

function getTopListDetailRaw(topListItem, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var src = String((topListItem && topListItem.source) || '');
	var rawId = String((topListItem && topListItem.id) || '');
	if (!rawId) return Promise.resolve({ isEnd: true, topListItem: topListItem, musicList: [] });

	if (src === 'tx' || rawId.indexOf('txtop|') === 0) {
		return qqTopListDetail(topListItem, p);
	}
	if (src === 'kg' || rawId.indexOf('kgtop|') === 0) {
		return kgTopListDetail(topListItem, p);
	}

	var id = rawId.replace(/^wy\|/, '');
	return wyPlaylistSongsPage(id, p).then(function (res) {
		var item = wySheetItem(res.playlist) || { id: id, platform: PLUGIN_PLATFORM, title: (topListItem && topListItem.title) || '', source: 'wy' };
		item.source = 'wy';
		return {
			isEnd: res.total <= p * SHEET_PAGE_SIZE,
			topListItem: item,
			musicList: res.list
		};
	});
}

// ==================== 推荐歌单（网易云 + QQ 多源） ====================
var WY_TAG_GROUPS = [
	{ title: '语种', data: ['华语', '欧美', '日语', '韩语', '粤语', '小语种'] },
	{ title: '风格', data: ['流行', '摇滚', '民谣', '电子', '说唱', '爵士', '古典', '轻音乐', 'R&B', '金属'] },
	{ title: '场景', data: ['清晨', '夜晚', '学习', '工作', '午休', '旅途'] },
	{ title: '情感', data: ['怀旧', '清新', '浪漫', '治愈', '伤感', '快乐'] },
	{ title: '主题', data: ['影视原声', 'ACG', '综艺', '儿童', '校园', '游戏'] }
];

// QQ 歌单分类真实分类 id（抓自官方分类配置）
var QQ_TAG_GROUPS = [
	{ title: '语种', data: [['165', '国语'], ['167', '英语'], ['168', '韩语'], ['166', '粤语'], ['169', '日语'], ['170', '小语种']] },
	{ title: '流派', data: [['6', '流行'], ['11', '摇滚'], ['28', '民谣'], ['24', '电子'], ['153', '嘻哈'], ['21', '爵士'], ['27', '古典'], ['15', '轻音乐']] },
	{ title: '主题', data: [['133', '影视'], ['39', 'ACG'], ['136', '经典'], ['148', '情歌'], ['145', '中国风'], ['131', '儿歌'], ['141', 'KTV热歌'], ['194', '古风']] }
];

function wyTagList(names) {
	var arr = [];
	for (var i = 0; i < names.length; i++) arr.push({ id: 'wy|' + names[i], title: names[i] });
	return arr;
}

function qqTagList(pairs) {
	var arr = [];
	for (var i = 0; i < pairs.length; i++) arr.push({ id: 'tx|' + pairs[i][0] + '|3', title: pairs[i][1] });
	return arr;
}

function getRecommendSheetTags() {
	var groups = [];
	var i;

	for (i = 0; i < WY_TAG_GROUPS.length; i++) {
		groups.push({ title: '网易云 · ' + WY_TAG_GROUPS[i].title, data: wyTagList(WY_TAG_GROUPS[i].data) });
	}
	groups.push({ title: 'QQ音乐 · 综合', data: [
		{ id: 'tx|10000000|3', title: '最热' },
		{ id: 'tx|10000000|2', title: '最新' }
	] });
	for (i = 0; i < QQ_TAG_GROUPS.length; i++) {
		groups.push({ title: 'QQ音乐 · ' + QQ_TAG_GROUPS[i].title, data: qqTagList(QQ_TAG_GROUPS[i].data) });
	}

	var wyPinned = wyApi('/api/personalized/playlist?limit=6').then(function (d) {
		var pinned = [];
		var arr = d.result || [];
		for (var j = 0; j < arr.length; j++) {
			var it = wySheetItem(arr[j]);
			if (it) { it.source = 'wy'; pinned.push(it); }
		}
		return pinned;
	}, function () { return []; });

	var qqPinned = qqDissListPage(1, '10000000', '3').then(function (ids) {
		return qqDissDetailBatch(ids.slice(0, 6));
	}, function () { return []; });

	var kgTags = CONFIG.enableKugou ? kgTagGroups() : Promise.resolve([]);
	var kgPinned = CONFIG.enableKugou ? kgSheetList('', 1).then(function (r) {
		return (r.data || []).slice(0, 6);
	}, function () { return []; }) : Promise.resolve([]);

	return Promise.all([wyPinned, qqPinned, kgTags, kgPinned]).then(function (res) {
		var allGroups = groups.concat(res[2] || []);
		return { pinned: (res[0] || []).concat(res[1] || [], res[3] || []), data: allGroups };
	});
}

function getRecommendSheetsByTag(tag, page) {
	var t = tag || {};
	var p = Math.max(1, parseInt(page, 10) || 1);
	var raw = String(t.id || '').trim();

	// 默认「推荐」：网易云个性化 + QQ 最热混合展示
	if (!raw) {
		var wyPart = wyApi('/api/personalized/playlist?limit=20').then(function (d) {
			var arr = d.result || [];
			var data = [];
			for (var i = 0; i < arr.length; i++) {
				var it = wySheetItem(arr[i]);
				if (it) { it.source = 'wy'; data.push(it); }
			}
			return data;
		}, function () { return []; });
		var qqPart = qqDissListPage(1, '10000000', '3').then(function (ids) {
			return qqDissDetailBatch(ids.slice(0, 10));
		}, function () { return []; });
		var kgPart = CONFIG.enableKugou ? kgSheetList('', 1).then(function (r) {
			return (r.data || []).slice(0, 10);
		}, function () { return []; }) : Promise.resolve([]);
		return Promise.all([wyPart, qqPart, kgPart]).then(function (res) {
			var data = res[0].concat(res[1], res[2] || []);
			if (!data.length) throw new Error('推荐歌单加载失败');
			return { isEnd: true, data: data };
		});
	}

	// 网易云标签
	if (raw.indexOf('wy|') === 0) {
		var cat = raw.slice(3);
		var offset = (p - 1) * SEARCH_LIMIT;
		var path = '/api/playlist/list?cat=' + encodeURIComponent(cat) + '&order=hot&offset=' + offset + '&limit=' + SEARCH_LIMIT + '&total=true';
		return wyApi(path).then(function (d) {
			var arr = d.playlists || [];
			var total = Number(d.total || 0);
			var data = [];
			for (var j = 0; j < arr.length; j++) {
				var it = wySheetItem(arr[j]);
				if (it) { it.source = 'wy'; data.push(it); }
			}
			return { isEnd: offset + data.length >= total || data.length === 0, data: data };
		});
	}

	// 酷狗标签：kg|<special_tag_id>
	if (raw.indexOf('kg|') === 0) {
		var kgTag = raw.slice(3);
		return kgSheetList(kgTag, p).then(function (r) {
			if (!r.data.length) throw new Error('酷狗歌单加载失败');
			return { isEnd: r.total ? (p * SEARCH_LIMIT >= r.total) : (r.data.length < SEARCH_LIMIT), data: r.data };
		});
	}

	// QQ 标签：tx|分类id|排序id
	var parts = raw.split('|');
	var catId = parts[1] || '10000000';
	var sortId = parts[2] || '3';
	return qqDissListPage(p, catId, sortId).then(function (ids) {
		return qqDissDetailBatch(ids);
	}).then(function (data) {
		if (!data.length) throw new Error('QQ音乐歌单获取失败');
		return { isEnd: data.length < 20, data: data };
	});
}

function getMusicSheetInfo(sheetItem, page) {
	return withCoversResult(getMusicSheetInfoRaw(sheetItem, page));
}

function getMusicSheetInfoRaw(sheetItem, page) {
	var id = String((sheetItem && sheetItem.id) || '');
	var p = Math.max(1, parseInt(page, 10) || 1);
	if (!id) return Promise.resolve(null);

	if (id.indexOf('kgsheet|') === 0 || String((sheetItem && sheetItem.source) || '') === 'kg') {
		var kgSid = Number(String(id).replace('kgsheet|', '') || (sheetItem && sheetItem.kgSpecialId) || 0);
		return kgSheetDetail(kgSid, p).then(function (res) {
			return {
				isEnd: res.isEnd,
				sheetItem: sheetItem,
				musicList: res.list
			};
		});
	}

	if (id.indexOf('txalbum|') === 0) {
		var albKey = id.replace(/^txalbum\|/, '');
		return Promise.resolve({ isEnd: true, sheetItem: sheetItem, musicList: [] });
	}

	if (id.indexOf('txdiss|') === 0 || String((sheetItem && sheetItem.source) || '') === 'tx') {
		return qqSheetDetail(id.replace(/^txdiss\|/, ''), p);
	}

	id = id.replace(/^wy\|/, '');
	return wyPlaylistSongsPage(id, p).then(function (res) {
		var item = wySheetItem(res.playlist) || sheetItem;
		if (item) item.source = 'wy';
		return {
			isEnd: res.total <= p * SHEET_PAGE_SIZE,
			sheetItem: item,
			musicList: res.list
		};
	});
}

// ==================== 歌手 ====================
// 用名字反查网易云歌手 id（酷我/QQ 来源的歌手没有网易云 id）
function resolveWyArtistId(artistItem) {
	var rawId = String((artistItem && artistItem.id) || '');
	var name = String((artistItem && (artistItem.name || artistItem.title)) || '');
	if (/^\d+$/.test(rawId)) return Promise.resolve(rawId);
	var key = name || rawId;
	if (!key) return Promise.resolve('');
	return wyCloudSearch(key, 100, 1, 5).then(function (res) {
		var arr = res.artists || [];
		return arr.length ? String(arr[0].id) : '';
	}, function () { return ''; });
}

function getArtistWorks(artistItem, page, type) {
	return withCoversResult(getArtistWorksRaw(artistItem, page, type));
}

function getArtistWorksRaw(artistItem, page, type) {
	var p = Math.max(1, parseInt(page, 10) || 1);

	return resolveWyArtistId(artistItem).then(function (id) {
		if (type === 'album') {
			var name = String((artistItem && (artistItem.name || artistItem.title)) || '');
			return wyCloudSearch(name, 10, p, SEARCH_LIMIT).then(function (res) {
				var arr = res.albums || [];
				var data = [];
				for (var i = 0; i < arr.length; i++) {
					var it = wyAlbumItem(arr[i]);
					if (it) data.push(it);
				}
				return { isEnd: data.length < SEARCH_LIMIT, data: data };
			});
		}

		if (!id) {
			var kw = String((artistItem && (artistItem.name || artistItem.title)) || '');
			return wyCloudSearch(kw, 1, p, SEARCH_LIMIT).then(function (res) {
				var arr = res.songs || [];
				var data = [];
				for (var k = 0; k < arr.length; k++) {
					var s = wySongItem(arr[k]);
					if (s) data.push(s);
				}
				return { isEnd: data.length < SEARCH_LIMIT, data: data };
			});
		}

		var offset = (p - 1) * SEARCH_LIMIT;
		var path = '/api/v2/artist/songs?id=' + encodeURIComponent(id) + '&limit=' + SEARCH_LIMIT + '&offset=' + offset;
		return wyApi(path).then(function (d) {
			var arr = d.songs || [];
			var total = Number(d.total || 0);
			var data = [];
			for (var m = 0; m < arr.length; m++) {
				var it = wySongItem(arr[m]);
				if (it) data.push(it);
			}
			return { isEnd: !(d.more === true) || data.length === 0, data: data };
		});
	});
}

// ==================== 专辑 ====================
function getAlbumInfo(albumItem, page) {
	return withCoversResult(getAlbumInfoRaw(albumItem, page));
}

function getAlbumInfoRaw(albumItem, page) {
	// 专辑卡片可能来自酷我/QQ（id 形如 kw|xxx、tx|xxx），网易云专辑接口只认纯数字 id
	var raw = String((albumItem && albumItem.id) || '').replace(/^[a-z]+\|/i, '');
	var name = String((albumItem && (albumItem.title || albumItem.name)) || '');
	var artist = String((albumItem && albumItem.artist) || '');
	var p = Math.max(1, parseInt(page, 10) || 1);

	function build(list0, albumObj, fallbackItem) {
		var songs = list0 || [];
		var start = (p - 1) * SEARCH_LIMIT;
		var slice = songs.slice(start, start + SEARCH_LIMIT);
		var out = [];
		for (var i = 0; i < slice.length; i++) {
			var it = wySongItem(slice[i]);
			if (it) out.push(it);
		}
		return {
			isEnd: start + slice.length >= songs.length,
			albumItem: (albumObj && wyAlbumItem(albumObj)) || fallbackItem,
			musicList: out
		};
	}

	function singleTrack(song) {
		var it = wySongItem(song);
		var al = song.al || song.album || {};
		return {
			isEnd: true,
			albumItem: (al.id && wyAlbumItem(al)) || albumItem,
			musicList: it ? [it] : []
		};
	}

	function byId(id) {
		return wyApi('/api/album/' + encodeURIComponent(id)).then(function (d) {
			var al = d.album || {};
			if (!al.songs || !al.songs.length) throw new Error('empty');
			return build(al.songs, al, albumItem);
		});
	}

	function bySongName() {
		var key = (name + ' ' + artist).trim();
		if (!key) return Promise.resolve(null);
		return wyCloudSearch(key, 1, 1, 10).then(function (res) {
			var songs = res.songs || [];
			var i, best = null, soft = null;
			for (i = 0; i < songs.length; i++) {
				var sc = songs[i] || {};
				var nm = String(sc.name || '');
				var ar = '';
				if (sc.ar && sc.ar.length) { ar = sc.ar.map(function (x) { return x.name; }).join(','); }
				else if (sc.artists && sc.artists.length) { ar = sc.artists.map(function (x) { return x.name; }).join(','); }
				if (nm === name && (!artist || ar.indexOf(artist) >= 0)) { best = sc; break; }
				if (!soft && nm === name) soft = sc;
			}
			var strict = !!best;
			if (!best) best = soft;
			if (!best) return null;
			var albumId = String(((best.al || best.album || {}).id) || '');
			var albumName = String(((best.al || best.album || {}).name) || '');
			// 非严格命中（多半是同名翻唱）时，只有专辑名也叫这个名字才展开整张专辑，否则只给这一首
			if (!strict) return singleTrack(best);
			if (!albumId) return singleTrack(best);
			return byId(albumId).then(null, function () { return singleTrack(best); });
		}, function () { return null; });
	}

	if (/^\d+$/.test(raw)) {
		return byId(raw).then(null, function () {
			return bySongName().then(function (r) { return r || null; });
		});
	}
	return bySongName();
}

// ==================== 评论 ====================
function mapComment(c) {
	var user = c.user || {};
	var replies = [];
	var rawReplies = c.beReplied || [];
	for (var i = 0; i < rawReplies.length; i++) {
		var r = rawReplies[i];
		var ru = r.user || {};
		replies.push({
			id: String(r.beRepliedCommentId || ''),
			nickName: String(ru.nickname || ''),
			avatar: httpsPic(ru.avatarUrl),
			comment: String(r.content || ''),
			like: Number(r.likedCount || 0),
			createAt: Number(r.time || 0)
		});
	}
	var loc = c.ipLocation || {};
	var item = {
		id: String(c.commentId || ''),
		nickName: String(user.nickname || '匿名用户'),
		avatar: httpsPic(user.avatarUrl),
		comment: String(c.content || ''),
		like: Number(c.likedCount || 0),
		createAt: Number(c.time || 0),
		location: String(loc.location || '')
	};
	if (replies.length) item.replies = replies;
	return item;
}

// 非网易云歌曲，用「歌名+歌手」去网易云找同款后再取评论
function resolveWyIdForComments(musicItem) {
	var info = parseItemId(musicItem);
	if (info.source === 'wy' && info.id) return Promise.resolve(info.id);
	var kw = String((musicItem && musicItem.title) || '').trim() + ' ' + String((musicItem && (musicItem.artist || musicItem.singer)) || '').trim();
	return wyCloudSearch(kw, 1, 1, 5).then(function (res) {
		var arr = res.songs || [];
		return arr.length ? String(arr[0].id) : '';
	}, function () { return ''; });
}

function buildCommentResult(d, p, size, offset) {
	var data = [];
	var i;
	if (p === 1) {
		var hot = d.hotComments || [];
		for (i = 0; i < hot.length; i++) {
			var h = mapComment(hot[i]);
			if (h && h.comment) data.push(h);
		}
	}
	var list = d.comments || [];
	for (i = 0; i < list.length; i++) {
		var c = mapComment(list[i]);
		if (c && c.comment) data.push(c);
	}
	var total = Number(d.total || 0);
	return { isEnd: !(d.more === true) || offset + size >= total, data: data };
}

function getMusicComments(musicItem, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var size = 20;
	var offset = (p - 1) * size;

	// 按歌曲来源分流：QQ 歌曲取 QQ 评论，网易云取网易云评论
	var info = parseItemId(musicItem);
	if (info.source === 'tx') {
		return getQQComments(musicItem, p);
	}

	return resolveWyIdForComments(musicItem).then(function (id) {
		if (!id) return { isEnd: true, data: [] };
		return wyApi('/api/v1/resource/comments/R_SO_4_' + encodeURIComponent(id) + '?limit=' + size + '&offset=' + offset).then(function (d) {
			var gotHot = (d.hotComments || []).length;
			var gotList = (d.comments || []).length;
			// 偶发空返回（限流）时补一次重试
			if (!gotHot && !gotList && p === 1 && !d.__retried) {
				return sleep(500).then(function () {
					return wyApi('/api/v1/resource/comments/R_SO_4_' + encodeURIComponent(id) + '?limit=' + size + '&offset=0');
				}).then(function (d2) { d = d2 || d; return buildCommentResult(d, p, size, offset); });
			}
			return buildCommentResult(d, p, size, offset);
		});
	});
}


// ==================== QQ 音乐浏览接口层 ====================
var QQ_HEADERS = {
	'User-Agent': UA_PC,
	'Referer': 'https://y.qq.com/'
};

function qqApi(url) {
	return req({ url: url, headers: QQ_HEADERS, timeout: 12000 }).then(function (r) {
		var d = r.data;
		if (typeof d === 'string') throw new Error('QQ 音乐接口返回异常');
		if (!d || typeof d !== 'object') throw new Error('QQ 音乐接口空返回');
		return d;
	});
}

// QQ 榜单 / 歌单里的歌曲 → MusicFree 歌曲对象
function qqSongItem(s) {
	if (!s) return null;
	var mid = String(s.songmid || s.mid || '');
	if (!mid) return null;
	var singers = [];
	var sg = s.singer || s.singers || [];
	for (var i = 0; i < sg.length; i++) singers.push(String(sg[i].name || ''));
	var albumMid = String(s.albummid || (s.album && s.album.mid) || '');
	var singerMid = String((sg[0] && sg[0].mid) || '');
	var pic = qqAlbumPic(albumMid);
	var softPic = pic ? '' : qqSingerPic(singerMid);
	var item = {
		id: 'tx|' + mid,
		platform: PLUGIN_PLATFORM,
		title: String(s.songname || s.name || '').trim(),
		artist: singers.join(' / '),
		album: String(s.albumname || (s.album && s.album.name) || ''),
		artwork: pic,
		duration: Number(s.interval || 0),
		source: 'tx',
		sourceId: mid,
		songIdNum: Number(s.songid || 0) || 0,
		singer: singers.join(' / '),
		albumName: String(s.albumname || ''),
		albumMid: albumMid,
		singerMid: singerMid
	};
	if (softPic) item.coverFallback = softPic;
	return item;
}

function qqSheetItem(c) {
	if (!c || !c.disstid) return null;
	return {
		id: 'txdiss|' + String(c.disstid),
		platform: PLUGIN_PLATFORM,
		title: String(c.dissname || ''),
		artwork: httpsPic(c.logo || c.picurl || ''),
		description: String(c.desc || c.introduction || '').slice(0, 120),
		worksNum: Number(c.songnum || c.total_song_num || 0),
		playCount: Number(c.visitnum || c.listennum || 0),
		artist: String(c.nickname || c.nick || ''),
		source: 'tx'
	};
}

// 歌单广场：这个接口返回 GB2312 编码，只用来取 dissid，标题由详情接口（UTF-8）补
function qqDissListPage(page, catId, sortId) {
	var sin = (page - 1) * 20;
	var ein = sin + 19;
	var url = 'https://c.y.qq.com/splcloud/fcgi-bin/fcg_get_diss_by_tag.fcg?categoryId=' + catId +
		'&sortId=' + sortId + '&sin=' + sin + '&ein=' + ein + '&format=json&g_tk=5381';
	return req({ url: url, headers: QQ_HEADERS, timeout: 12000 }).then(function (r) {
		var raw = typeof r.data === 'string' ? r.data : String(r.raw || '');
		var ids = [];
		var re = /"dissid":"?([0-9]+)"?/g;
		var m;
		while ((m = re.exec(raw))) {
			if (ids.indexOf(m[1]) < 0) ids.push(m[1]);
			if (ids.length >= 20) break;
		}
		return ids;
	});
}

// 一次性批量取多个歌单的标题/封面/曲数（UTF-8，也不会带歌曲列表）
function qqDissDetailBatch(ids) {
	if (!ids || !ids.length) return Promise.resolve([]);
	var url = 'https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=' +
		ids.join(',') + '&format=json&g_tk=5381';
	return qqApi(url).then(function (d) {
		var out = [];
		var cl = d.cdlist || [];
		for (var i = 0; i < cl.length; i++) {
			var it = qqSheetItem(cl[i]);
			if (it) out.push(it);
		}
		return out;
	}, function () { return []; });
}

// 单个歌单详情 + 分页歌曲
// MusicFree 自带的旧接口 fcg_ucc_getcdinfo_byids_cp 现在对多数歌单返回
// {"subcode":4000,"msg":"check privacy error"}，所以改走 musicu 的 uniform_get_Dissinfo，
// 旧接口只作为失败兜底。
function qqSheetDetail(dissid, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var begin = (p - 1) * SEARCH_LIMIT;
	var payload = {
		comm: { ct: 24, cv: 0 },
		req: {
			module: 'music.srfDissInfo.aiDissInfo',
			method: 'uniform_get_Dissinfo',
			param: {
				disstid: Number(dissid) || 0,
				song_begin: begin,
				song_num: SHEET_PAGE_SIZE,
				userinfo: 1,
				tag: 1,
				order: 1,
				area_code: 1
			}
		}
	};
	return req({
		url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
		method: 'POST',
		data: JSON.stringify(payload),
		headers: { 'User-Agent': UA_PC, 'Referer': 'https://y.qq.com/', 'Content-Type': 'application/json' },
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		if (typeof d === 'string') throw new Error('QQ 音乐接口返回异常');
		var data = (d.req && d.req.data) || {};
		var dir = data.dirinfo || {};
		var songs = data.songlist || [];
		if (!songs.length) throw new Error('QQ音乐歌单为空');
		var total = Number(dir.songnum || data.total_song_num || 0);
		var list = [];
		for (var i = 0; i < songs.length; i++) {
			var s = songs[i] || {};
			var sg = s.singer || [];
			var al = s.album || {};
			var it = qqSongItem({
				songmid: s.mid,
				songname: s.name || s.title,
				singer: sg,
				albummid: al.mid,
				albumname: al.name,
				interval: s.interval,
				songid: s.id
			});
			if (it) list.push(it);
		}
		return {
			isEnd: total ? begin + songs.length >= total : songs.length < SHEET_PAGE_SIZE,
			sheetItem: {
				id: 'txdiss|' + String(dissid),
				platform: PLUGIN_PLATFORM,
				title: String(dir.title || ''),
				artwork: httpsPic(dir.picurl || ''),
				description: String(dir.desc || '').slice(0, 120),
				worksNum: total,
				playCount: Number(dir.listennum || 0),
				artist: String(dir.host_nick || ''),
				source: 'tx'
			},
			musicList: list
		};
	}, function (e) {
		return qqSheetDetailLegacy(dissid, page);
	});
}

// 旧版歌单详情接口（2026 年大量歌单会返回 check privacy error，仅作兜底）
function qqSheetDetailLegacy(dissid, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var begin = (p - 1) * SHEET_PAGE_SIZE;
	var url = 'https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=' +
		dissid + '&song_begin=' + begin + '&song_num=' + SHEET_PAGE_SIZE + '&format=json&g_tk=5381';
	return qqApi(url).then(function (d) {
		var c = (d.cdlist || [])[0] || {};
		var songs = c.songlist || [];
		var total = Number(c.songnum || c.total_song_num || 0);
		var list = [];
		for (var i = 0; i < songs.length; i++) {
			var it = qqSongItem(songs[i]);
			if (it) list.push(it);
		}
		return {
			isEnd: total ? begin + songs.length >= total : songs.length < SHEET_PAGE_SIZE,
			sheetItem: qqSheetItem(c) || { id: dissid, platform: PLUGIN_PLATFORM, title: '', source: 'tx' },
			musicList: list
		};
	});
}

// 歌曲数字 id（QQ 评论接口只认数字 id）
function resolveQQSongIdNum(musicItem) {
	var n = Number((musicItem && musicItem.songIdNum) || 0);
	if (n) return Promise.resolve(n);
	var mid = String((musicItem && musicItem.sourceId) || parseItemId(musicItem).id || '');
	var kw = String((musicItem && musicItem.title) || '').trim() + ' ' + String((musicItem && (musicItem.artist || musicItem.singer)) || '').trim();
	if (!kw.trim()) return Promise.resolve(0);
	return searchQQ(kw, 1).then(function (res) {
		var list = (res && res.list) || [];
		for (var i = 0; i < list.length; i++) {
			if (mid && list[i].sourceId === mid) return Number(list[i].songIdNum || 0);
		}
		return list.length ? Number(list[0].songIdNum || 0) : 0;
	}, function () { return 0; });
}

function mapQQComment(c) {
	var text = String(c.rootcommentcontent || c.commentcontent || '')
		.replace(/\[em\][^[]*\[\/em\]/g, '')
		.trim();
	return {
		id: String(c.commentid || ''),
		nickName: String(c.nick || '匿名用户'),
		avatar: httpsPic(c.avatarurl),
		comment: text,
		like: Number(c.praisenum || 0),
		createAt: Number(c.time || 0),
		location: ''
	};
}

function getQQComments(musicItem, page) {
	var p = Math.max(1, parseInt(page, 10) || 1);
	var size = 20;
	return resolveQQSongIdNum(musicItem).then(function (sid) {
		if (!sid) return { isEnd: true, data: [] };
		var url = 'https://c.y.qq.com/base/fcgi-bin/fcg_global_comment_h5.fcg?g_tk=5381&format=json&hostuin=0' +
			'&biztype=1&topid=' + sid + '&cmd=8&pagenum=' + (p - 1) + '&pagesize=' + size + '&reqtype=2';
		return qqApi(url).then(function (d) {
			var data = [];
			var i;
			if (p === 1) {
				var hot = (d.hot_comment || {}).commentlist || [];
				for (i = 0; i < hot.length; i++) {
					var h = mapQQComment(hot[i]);
					if (h.comment) data.push(h);
				}
			}
			var list = (d.comment || {}).commentlist || [];
			for (i = 0; i < list.length; i++) {
				var c = mapQQComment(list[i]);
				if (c.comment) data.push(c);
			}
			var total = Number((d.comment || {}).commenttotal || 0);
			return { isEnd: total ? p * size >= total : list.length < size, data: data };
		});
	});
}


// ==================== 导入单曲 / 导入歌单（分享链接解析） ====================
// MusicFree 插件详情页的「导入单曲」「导入歌单」按钮，分别对应导出对象里的
// importMusicItem(urlLike) 与 importMusicSheet(urlLike)。
// 用户粘贴的通常是 App 里的整段分享文案，所以这里用正则从文本里抠出 songid / songmid / hash / rid。
function firstMatch(text, rules) {
	for (var i = 0; i < rules.length; i++) {
		var m = text.match(rules[i]);
		if (m && m[1]) return String(m[1]);
	}
	return '';
}

// 网易云对「私密歌单 / 已删除歌单」统一返回 code=404「歌单不存在」，这不是链接格式问题
var WY_404_TIP = '网易云返回「歌单不存在」：该歌单是私密的或已被删除，匿名接口取不到。' +
	'解法一：在网易云 App 里把歌单隐私设为「公开」后重新复制链接；' +
	'解法二：在插件文件开头 CONFIG.neteaseCookie 填上你的登录 Cookie（MUSIC_U=xxx），再导入。';

// 网易云单曲：/api/song/detail 只认 POST
function importWySongById(id) {
	var body = 'ids=' + encodeURIComponent('[' + id + ']');
	var headers = {
		'User-Agent': UA_PC,
		'Referer': 'https://music.163.com/',
		'Cookie': WY_HEADERS.Cookie,
		'Content-Type': 'application/x-www-form-urlencoded'
	};
	return req({
		url: 'https://music.163.com/api/song/detail',
		method: 'POST',
		data: body,
		headers: headers,
		timeout: 12000
	}).then(function (r) {
		var d = r.data || {};
		if (typeof d === 'string') throw new Error('网易云接口返回异常');
		var s = (d.songs || [])[0];
		var it = s ? wySongItem(s) : null;
		if (!it) {
			if (Number(d.code) === 404) throw new Error(WY_404_TIP);
			throw new Error('网易云：没找到这首歌，可能已下架或只有登录后才可见（可在 CONFIG.neteaseCookie 填 Cookie）');
		}
		return it;
	});
}

// QQ 单曲：按 songmid 取详情
function importTxSongByMid(mid) {
	var url = 'https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg?songmid=' + encodeURIComponent(mid) +
		'&platform=yqq&format=json&g_tk=5381';
	return qqApi(url).then(function (d) {
		var s = (d.data || [])[0];
		var it = s ? qqSongItem(s) : null;
		if (!it) throw new Error('QQ音乐：没找到这首歌，链接可能已失效');
		return it;
	});
}

// 酷狗单曲：按 hash 取详情
function importKgSongByHash(hash) {
	var url = 'https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=' + encodeURIComponent(hash);
	return kgApi(url).then(function (d) {
		if (d && d.errcode && Number(d.errcode) !== 0) throw new Error('酷狗：没找到这首歌（' + String(d.error || d.errcode) + '）');
		var it = kgSongItem({
			hash: String(d.hash || hash),
			songname: String(d.songName || d.songname || ''),
			singername: String(d.singerName || d.author_name || ''),
			album_name: String(d.album_name || d.albumName || ''),
			album_img: String(d.album_img || d.imgUrl || ''),
			duration: Number(d.timeLength || 0)
		});
		if (!it) throw new Error('酷狗：没找到这首歌，链接可能已失效');
		return it;
	});
}

// 酷我单曲：h5 单曲信息接口（接口常被风控，失败时给明确提示）
function importKwSongByRid(rid) {
	var url = 'http://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=' + encodeURIComponent(rid) + '&httpsStatus=1';
	return req({ url: url, headers: { 'User-Agent': UA_MOBI }, timeout: 12000 }).then(function (r) {
		var d = r.data || {};
		var info = (d.data && d.data.songinfo) || d.songinfo || {};
		var name = String(info.songName || info.name || info.SONGNAME || '').trim();
		if (!name) throw new Error('酷我：歌曲信息接口被风控，暂时无法用链接导入，请在搜索页搜歌名添加');
		var artistRaw = info.artist || info.artists || info.singer || info.ARTIST || '';
		var artist = '';
		if (typeof artistRaw === 'string') {
			artist = artistRaw;
		} else if (artistRaw && artistRaw.name) {
			artist = String(artistRaw.name);
		} else if (artistRaw && artistRaw.length) {
			var names = [];
			for (var i = 0; i < artistRaw.length; i++) names.push(String((artistRaw[i] || {}).name || ''));
			artist = names.join(' / ');
		}
		var albumName = String(info.album || info.albumName || info.ALBUM || '');
		var pic = String(info.pic || info.albumPic || info.albumpic || '');
		if (pic && !/^https?:\/\//i.test(pic)) {
			pic = kwAlbumPic(pic);
		}
		var dur = Number(info.duration || 0);
		if (dur > 100000) dur = Math.round(dur / 1000);
		return {
			id: 'kw|' + String(rid),
			platform: PLUGIN_PLATFORM,
			title: name,
			artist: artist,
			album: albumName,
			artwork: fixPicUrl(pic),
			coverFallback: kwSingerPic(info.web_artistpic_short || info.artistPic || ''),
			duration: dur > 0 ? dur : 0,
			sourceId: String(rid),
			source: 'kw',
			singer: artist,
			albumName: albumName
		};
	});
}

// 两个数字 id 是否「只差一位」：允许插入/删除/替换一个数字
function oneDigitOff(a, b) {
	a = String(a);
	b = String(b);
	if (!a || !b || a === b) return false;
	if (Math.abs(a.length - b.length) > 1) return false;
	if (a.length === b.length) {
		var diff = 0;
		for (var i = 0; i < a.length; i++) if (a.charAt(i) !== b.charAt(i)) diff++;
		return diff === 1;
	}
	var s1 = a.length > b.length ? a : b;
	var s2 = a.length > b.length ? b : a;
	for (var k = 0; k < s1.length; k++) {
		if (s1.slice(0, k) + s1.slice(k + 1) === s2) return true;
	}
	return false;
}

// 分享链接里的 id 掉了一位时，用 creatorId / userid 反查真实歌单
function repairWySheetId(badId, shareText) {
	var creatorId = firstMatch(shareText, [/[?&]creatorId=(\d+)/i, /[?&]userid=(\d+)/i, /[?&]uid=(\d+)/i]);
	if (!creatorId) return Promise.resolve(null);
	return wyApi('/api/user/playlist?uid=' + creatorId + '&limit=100&offset=0').then(function (d) {
		var arr = d.playlist || [];
		var hits = [];
		for (var i = 0; i < arr.length; i++) {
			var pid = String((arr[i] || {}).id || '');
			if (pid && oneDigitOff(pid, badId)) hits.push(arr[i]);
		}
		if (hits.length === 1) return String(hits[0].id);
		if (hits.length > 1) {
			hits.sort(function (x, y) { return Number(y.trackCount || 0) - Number(x.trackCount || 0); });
			return String(hits[0].id);
		}
		return null;
	}, function () { return null; });
}

// 网易云歌单：取歌单详情 + 第一页曲目
function importWySheetById(id, shareText) {
	return wyPlaylistSongsPage(id, 1).then(null, function (e) {
		var msg = String((e && e.message) || '');
		if (!/code=40[034]/.test(msg) && !/不存在|not.?found/i.test(msg)) throw e;
		// id 可能掉了一位：用 creatorId 反查真实歌单再试一次
		return repairWySheetId(id, String(shareText || '')).then(function (realId) {
			if (!realId) throw new Error(WY_404_TIP);
			return wyPlaylistSongsPage(realId, 1);
		});
	}).then(function (res) {
		var realPlaylistId = String(((res.playlist || {}).id) || id);
		var sheet = wySheetItem(res.playlist) || { id: realPlaylistId, platform: PLUGIN_PLATFORM, title: '' };
		sheet.id = realPlaylistId;
		sheet.platform = PLUGIN_PLATFORM;
		sheet.source = 'wy';
		sheet.worksNum = Number(sheet.worksNum || res.total || 0);
		sheet.musicList = res.list || [];
		return sheet;
	});
}

// QQ 歌单：取歌单详情 + 第一页曲目
function importTxSheetByDissid(dissid) {
	return qqSheetDetail(dissid, 1).then(function (res) {
		if (!res || !res.sheetItem || !res.sheetItem.id) throw new Error('QQ音乐：歌单不存在或不可访问');
		var sheet = res.sheetItem;
		sheet.id = 'txdiss|' + String(dissid);
		sheet.platform = PLUGIN_PLATFORM;
		sheet.source = 'tx';
		sheet.worksNum = Number(sheet.worksNum || 0);
		sheet.musicList = res.musicList || [];
		return sheet;
	});
}

// QQ 专辑：fcg_v8_album_info_cp 支持 albumid / albummid，一次返回整张曲目，直接当歌单导入
function txAlbumDetail(albumId, albumMid) {
	var qs = albumId ? ('albumid=' + encodeURIComponent(albumId)) : ('albummid=' + encodeURIComponent(albumMid || ''));
	var url = 'https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg?' + qs +
		'&platform=yqq&format=json&inCharset=utf8&outCharset=utf-8';
	return qqApi(url);
}

function importTxAlbumById(albumId, albumMid) {
	return txAlbumDetail(albumId, albumMid).then(function (d) {
		var data = (d && d.data) || {};
		var list = data.list || [];
		if (!list.length) throw new Error('QQ音乐：这张专辑不存在或没有可导入的曲目');
		var items = [];
		for (var i = 0; i < list.length; i++) {
			var it = qqSongItem(list[i]);
			if (it) items.push(it);
		}
		if (!items.length) throw new Error('QQ音乐：这张专辑没有可导入的曲目');
		var albumMidStr = String(data.mid || albumMid || (items[0] && items[0].albumMid) || '');
		return {
			id: 'txalbum|' + String(albumId || albumMidStr),
			platform: PLUGIN_PLATFORM,
			title: String(data.name || '') || String(albumMidStr),
			artist: String(data.singername || ''),
			artwork: qqAlbumPic(albumMidStr),
			worksNum: Number(data.total_song_num || items.length) || items.length,
			source: 'tx',
			albumMid: albumMidStr,
			musicList: items
		};
	});
}

// 酷狗新版分享页 m.kugou.com/songlist/gcid_xxx/ 把数据内联在 window.$output 里（只有前 10 首预览）
function extractWindowOutput(body) {
	body = String(body || '');
	var i = body.indexOf('window.$output');
	if (i < 0) return null;
	var s = body.indexOf('{', i);
	if (s < 0) return null;
	var depth = 0, inStr = false, esc = false;
	for (var k = s; k < body.length; k++) {
		var ch = body.charAt(k);
		if (inStr) {
			if (esc) esc = false;
			else if (ch === '\\') esc = true;
			else if (ch === '"') inStr = false;
			continue;
		}
		if (ch === '"') { inStr = true; continue; }
		if (ch === '{') depth++;
		else if (ch === '}') {
			depth--;
			if (depth === 0) {
				try { return JSON.parse(body.slice(s, k + 1)); } catch (e) { return null; }
			}
		}
	}
	return null;
}

function kgPageSongItem(s) {
	if (!s) return null;
	var nm = String(s.name || s.filename || '').trim();
	if (!nm) return null;
	var hash = String(s.hash || ((s.download || [])[0] || {}).hash || '');
	if (!hash) return null;
	return kgSongItem({
		hash: hash,
		filename: nm,
		duration: Number(s.timelen || 0),
		img: s.cover || s.union_cover || '',
		album_name: (s.albuminfo && s.albuminfo.name) || ''
	});
}

// 分享页只给预览，用「歌单名 + 首歌数 / 创建者」去搜同名数字歌单
function kgSearchSpecialByMeta(name, count, creator) {
	if (!name) return Promise.resolve('');
	var url = 'https://mobiles.kugou.com/api/v3/search/special?keyword=' + encodeURIComponent(name) +
		'&page=1&pagesize=10&version=8000&plat=0';
	return kgApi(url).then(function (d) {
		var arr = (((d || {}).data || {}).info) || [];
		for (var i = 0; i < arr.length; i++) {
			var x = arr[i] || {};
			var nm = String(x.specialname || x.special_name || x.name || '');
			var sid = Number(x.specialid || 0);
			if (!sid || nm !== name) continue;
			var sc = Number(x.songcount || 0);
			var nick = String(x.nickname || '');
			if ((sc && count && sc === count) || (creator && nick && nick === creator)) return String(sid);
		}
		return '';
	}, function () { return ''; });
}

// 酷狗「乐库精选集」页面 /yy/special/single/collection_3_<uid>_<n>_0.html 里存的是完整曲目，
// 而 gcid 分享页只内联 10 首预览。规律：gcid 尾 5 位的第一位（36 进制）就是乐库的 n。
// 例：gcid_3z78xs7vz1z0ed -> 默认收藏 n=1；gcid_3z78xs7vz6z039 -> 我的歌单2 n=6。
function kgGcidIndex(gcid) {
	var tail = String(gcid || '').replace(/^gcid_/i, '');
	if (tail.length < 5) return 0;
	var n = parseInt(tail.charAt(tail.length - 5), 36);
	return (n >= 1 && n < 36) ? n : 0;
}

function kgHtmlDecode(t) {
	return String(t || '')
		.replace(/&#x([0-9a-f]+);/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
		.replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(Number(d)); });
}

function kgCollectionUrl(uid, n) {
	return 'https://www.kugou.com/yy/special/single/collection_3_' +
		encodeURIComponent(String(uid)) + '_' + Number(n) + '_0.html';
}

function fetchKgCollection(uid, n) {
	return req({
		url: kgCollectionUrl(uid, n),
		timeout: 12000,
		headers: { 'User-Agent': UA_IOS_BROWSER, 'Accept': 'text/html,application/xhtml+xml' }
	}).then(function (r) {
		return String((r && (r.raw || r.data)) || '');
	}, function () { return ''; });
}

// 精选集页面里每首歌是 <li><a title="歌手 - 歌名" href="..." data="HASH|时长(ms)">
function parseKgCollectionSongs(body) {
	var list = [], seen = {};
	var re = /<li><a title="([^"]*)"[^>]*data="([0-9A-Fa-f]{32})\|(\d+)"/g, m;
	while ((m = re.exec(body))) {
		var it = kgSongItem({
			filename: kgClean(kgHtmlDecode(m[1])),
			hash: m[2],
			duration: Number(m[3] || 0)
		});
		if (it && !seen[it.id]) { seen[it.id] = 1; list.push(it); }
	}
	return list;
}

function kgCollectionGcidOf(body) {
	var m = /"encode_gcid":"(gcid_[a-z0-9]+)"/i.exec(String(body || ''));
	return m ? m[1] : '';
}

function kgCollectionTitleOf(body) {
	return kgClean(kgHtmlDecode((/<title>([^<]*)/i.exec(String(body || '')) || [])[1])).replace(/_精选集.*$/, '');
}

// 用 uid + 页码去乐库取完整曲目，命中后用页面里的 encode_gcid 校验是同一个歌单
function kgTryCollection(uid, idx, gcid, name) {
	var tried = {};
	function one(n) {
		if (!n || tried[n]) return Promise.resolve(null);
		tried[n] = 1;
		return fetchKgCollection(uid, n).then(function (page) {
			if (!page || page.length < 2000) return null;
			var pageGcid = kgCollectionGcidOf(page);
			if (pageGcid) {
				if (pageGcid.toLowerCase() !== String(gcid || '').toLowerCase()) return null;
			} else if (kgCollectionTitleOf(page) !== String(name || '')) {
				return null;
			}
			var songs = parseKgCollectionSongs(page);
			return songs.length ? songs : null;
		}, function () { return null; });
	}
	return one(idx).then(function (hit) {
		if (hit) return hit;
		var jobs = [];
		for (var n = 1; n <= 15; n++) if (n !== idx) jobs.push(one(n));
		return Promise.all(jobs).then(function (res) {
			for (var i = 0; i < res.length; i++) if (res[i] && res[i].length) return res[i];
			return null;
		});
	});
}

// 直接导入乐库精选集链接（collection_3_<uid>_<n>_0.html）
function importKgCollectionSheet(uid, n) {
	return fetchKgCollection(uid, n).then(function (page) {
		if (!page) throw new Error('酷狗歌单：这个精选集页面打不开，链接可能已经失效');
		var list = parseKgCollectionSongs(page);
		if (!list.length) throw new Error('酷狗歌单：没有取到曲目，歌单可能已删除');
		var gcid = kgCollectionGcidOf(page);
		return {
			id: 'kgsheet|' + (gcid || ('collection_3_' + uid + '_' + n)),
			platform: PLUGIN_PLATFORM,
			title: kgCollectionTitleOf(page) || '酷狗歌单',
			worksNum: list.length,
			source: 'kg',
			musicList: list
		};
	});
}

function importKgGcidSheet(gcid, text) {
	var m = /https?:\/\/[^\s"'<>]*songlist\/gcid_[^\s"'<>]*/i.exec(String(text || ''));
	var url = m ? m[0].replace(/&amp;/g, '&') : ('https://m.kugou.com/songlist/' + gcid + '/');
	return req({
		url: url,
		timeout: 12000,
		headers: { 'User-Agent': UA_IOS_BROWSER, 'Accept': 'text/html,application/xhtml+xml' }
	}).then(function (r) {
		var body = String((r && (r.raw || r.data)) || '');
		var obj = extractWindowOutput(body);
		if (!obj || !obj.info) throw new Error('酷狗歌单：这个分享页没取到内容，链接可能已经失效');
		var li = obj.info.listinfo || {};
		var songs = obj.info.songs || [];
		var list = [];
		for (var i = 0; i < songs.length; i++) {
			var it = kgPageSongItem(songs[i]);
			if (it) list.push(it);
		}
		var total = Number(li.count || list.length) || list.length;
		var sheet = {
			id: 'kgsheet|' + gcid,
			platform: PLUGIN_PLATFORM,
			title: kgClean(li.name || '酷狗歌单'),
			artwork: fixPicUrl(String(li.pic || '').replace(/\{size\}/g, '480')),
			worksNum: total,
			source: 'kg',
			musicList: list
		};
		if (!list.length) throw new Error('酷狗歌单：没有取到曲目，歌单可能已删除');
		if (total <= list.length) return sheet;

		var sheetName = kgClean(li.name || '');
		var creator = String(li.list_create_username || '');
		var uid = String(li.list_create_userid || li.userid || '');

		// 1) 乐库精选集页面存的是完整曲目：collection_3_<uid>_<n>_0.html，n 由 gcid 尾数推出
		// 2) 再退回「歌单名 + 首歌数」搜数字歌单
		// 3) 都不行就用分享页的预览曲目
		function bySearch() {
			return kgSearchSpecialByMeta(sheetName, total, creator).then(function (sid) {
				if (!sid) return sheet;
				return importKgSheetById(sid).then(null, function () { return sheet; });
			}, function () { return sheet; });
		}

		var idx = kgGcidIndex(gcid);
		if (!uid || !idx) return bySearch();
		return kgTryCollection(uid, idx, gcid, sheetName).then(function (full) {
			if (!full || full.length <= list.length) return bySearch();
			sheet.musicList = full;
			sheet.worksNum = Math.max(total, full.length);
			return sheet;
		}, function () { return bySearch(); });
	});
}

// 酷狗歌单：用 mobiles 接口取「歌单信息 + 第一页曲目」
// 旧的 m.kugou.com/plist/list 详情接口现在直接 301，所以改走 mobiles 的 special/info + special/song
function importKgSheetById(id) {
	var infoUrl = 'https://mobiles.kugou.com/api/v3/special/info?specialid=' + encodeURIComponent(id) +
		'&version=8000&plat=0&area_code=1';
	var songUrl = 'https://mobiles.kugou.com/api/v3/special/song?specialid=' + encodeURIComponent(id) +
		'&page=1&pagesize=' + SHEET_PAGE_SIZE + '&version=8000&plat=0&area_code=1';
	return Promise.all([
		kgApi(infoUrl).then(function (d) { return d.data || {}; }, function () { return {}; }),
		kgApi(songUrl)
	]).then(function (arr) {
		var meta = arr[0] || {};
		var d = arr[1] || {};
		var raw = ((d.data || {}).info) || [];
		var list = [];
		for (var i = 0; i < raw.length; i++) {
			var it = kgSongItem(raw[i]);
			if (it) list.push(it);
		}
		if (!list.length) throw new Error('酷狗歌单：没有取到曲目，歌单可能已删除或需要登录');
		var sheet = kgSheetItemObj({
			specialid: id,
			specialname: meta.specialname || meta.special_name || meta.name || '',
			imgurl: meta.imgurl || meta.specialimg || meta.special_img || '',
			playcount: meta.playcount || 0,
			songcount: meta.songcount || (d.data || {}).total || list.length
		}) || {
			id: 'kgsheet|' + String(id),
			platform: PLUGIN_PLATFORM,
			title: '酷狗歌单',
			source: 'kg'
		};
		sheet.id = 'kgsheet|' + String(id);
		sheet.platform = PLUGIN_PLATFORM;
		sheet.source = 'kg';
		sheet.kgSpecialId = Number(id) || 0;
		sheet.worksNum = Number(sheet.worksNum || (d.data || {}).total || list.length);
		sheet.musicList = list;
		return sheet;
	});
}

function importMusicItem(urlLike) {
	return importMusicItemRaw(urlLike).then(function (item) {
		if (!item) return item;
		return fillCovers([item], { maxLookup: 2, deadline: 3500 }).then(function () { return item; }, function () { return item; });
	});
}

function importMusicItemRaw(urlLike, resolved) {
	var text = String(urlLike == null ? '' : urlLike);
	if (!text.trim()) return Promise.reject(new Error('导入失败：没有识别到链接'));

	// 只粘纯数字：按网易云歌曲 ID 处理
	var bareId = /^\s*(\d{4,12})\s*$/.exec(text);
	if (bareId) return importWySongById(bareId[1]);

	var wyId = firstMatch(text, [
		/music\.163\.com\/[^\s"'<>]*?song(?:Detail)?[^\s"'<>]*?[?&]id=(\d+)/i,
		/(?:y\.)?music\.163\.com\/[^\s"'<>]*?song(?:Detail)?\/(\d+)/i
	]);
	if (wyId && /163\.com|网易云|y\.music/i.test(text)) return importWySongById(wyId);

	// 专辑链接点是「导入单曲」时，直接说明
	if (/[?&]albumId=\d+|albumDetail\/[0-9A-Za-z]{6,24}|album\.html/i.test(text)) {
		return Promise.reject(new Error('这是 QQ 音乐的专辑链接，请点「导入歌单」导入整张专辑'));
	}

	var txMid = firstMatch(text, [
		/songDetail\/([0-9A-Za-z]{6,24})/i,
		/[?&]songmid=([0-9A-Za-z]{6,24})/i,
		/y\.qq\.com\/[^\s"']*?song\/([0-9A-Za-z]{6,24})/i,
		/qqmusic\.com\/[^\s"']*?songmid=([0-9A-Za-z]{6,24})/i
	]);
	if (txMid) return importTxSongByMid(txMid);

	var kgHash = firstMatch(text, [
		/[?&#]hash=([0-9A-Fa-f]{32})/i,
		/kugou\.com\/song\/([0-9A-Fa-f]{32})/i
	]);
	if (kgHash) return importKgSongByHash(kgHash);

	var kwRid = firstMatch(text, [
		/kuwo\.cn\/(?:[a-z]+\/)*play_detail\/(\d+)/i,
		/[?&]musicId=(\d+)/i,
		/kuwo\.cn\/[^\s"']*?(?:rid|mid)=(\d{5,})/i
	]);
	if (kwRid) return importKwSongByRid(kwRid);

	// 短链兜底：跟随 302 拿到真实地址再解析一次
	if (!resolved) {
		return followShareUrl(text).then(function (realUrl) {
			if (realUrl && realUrl !== text) return importMusicItemRaw(realUrl, true);
			throw new Error('导入单曲失败：暂不支持这个链接，请粘贴网易云 / QQ音乐 / 酷狗 / 酷我的单曲分享链接');
		});
	}
	return Promise.reject(new Error('导入单曲失败：暂不支持这个链接，请粘贴网易云 / QQ音乐 / 酷狗 / 酷我的单曲分享链接'));
}

function importMusicSheet(urlLike) {
	// MusicFree 的契约：importMusicSheet 必须返回「歌曲数组」（IMusicItem[]），
	// 像 one-QQ 那样直接给出曲目列表；返回歌单对象会被 App 判成解析失败。
	// 导入上限：2000 首（各平台统一）。每页约 30 首，最多 ~67 页；
	// 页数多，所以改成「每批 6 页并发」，把 60 多页的等待压到十几秒。
	var IMPORT_MAX_TRACKS = 2000;
	var IMPORT_MAX_PAGE = 22;          // 每页 100 首，22 页封顶 2000+
	var PAGE_BATCH = 5;
	var IMPORT_DEADLINE = 60000;       // 兜底：一分钟还没拉完就先返回已有的，绝不让 App 一直转圈
	var _startedAt = Date.now();
	return importMusicSheetRaw(urlLike).then(function (sheet) {
		if (!sheet) throw new Error('导入歌单失败：没有识别到歌单');
		var list = ((sheet.musicList) || []).slice();
		if (!list.length) throw new Error('导入歌单失败：这个歌单没有取到歌曲');
		var total = Number(sheet.worksNum || list.length) || list.length;
		var page = 1;
		var seen = Object.create(null);
		for (var si = 0; si < list.length; si++) {
			var sid = String((list[si] && list[si].id) || '');
			if (sid) seen[sid] = 1;
		}

		function joinMore(more) {
			for (var i = 0; i < more.length; i++) {
				if (list.length >= IMPORT_MAX_TRACKS) break;
				var mid = String((more[i] && more[i].id) || '');
				if (mid && seen[mid]) continue;
				if (mid) seen[mid] = 1;
				list.push(more[i]);
			}
		}

		// 单页失败重试 2 次（网络抖动很常见，不能因为一页挂了就少 30 首）
		function fetchPage(pg, left) {
			return getMusicSheetInfoRaw(sheet, pg).then(function (res) {
				return res;
			}, function () {
				if (left > 1) {
					return sleep(150).then(function () { return fetchPage(pg, left - 1); });
				}
				return null;
			});
		}

		var emptyBatches = 0;
		function pullBatch(startPage) {
			if (list.length >= total || list.length >= IMPORT_MAX_TRACKS || startPage > IMPORT_MAX_PAGE) {
				return Promise.resolve(list);
			}
			if (Date.now() - _startedAt > IMPORT_DEADLINE) return Promise.resolve(list);
			var jobs = [], pages = [];
			for (var k = 0; k < PAGE_BATCH; k++) {
				var pg = startPage + k;
				if (pg > IMPORT_MAX_PAGE) break;
				pages.push(pg);
				jobs.push(fetchPage(pg, 3));
			}
			if (!jobs.length) return Promise.resolve(list);
			return Promise.all(jobs).then(function (resArr) {
				var ended = false, okCount = 0;
				for (var i = 0; i < resArr.length; i++) {
					var res = resArr[i];
					if (!res) continue;
					okCount++;
					var more = res.musicList || [];
					joinMore(more);
					if (res.isEnd) ended = true;
				}
				emptyBatches = okCount ? 0 : emptyBatches + 1;
				if (ended || emptyBatches >= 2 || list.length >= total || list.length >= IMPORT_MAX_TRACKS) return list;
				return pullBatch(startPage + pages.length);
			});
		}

		return pullBatch(page + 1).then(function (all) {
			// 补封面只是锦上添花，失败也照常返回
			return fillCovers(all, { deadline: 4000 }).then(function () { return all; }, function () { return all; });
		});
	});
}

function importMusicSheetRaw(urlLike, resolved) {
	var text = String(urlLike == null ? '' : urlLike);
	if (!text.trim()) return Promise.reject(new Error('导入失败：没有识别到链接'));
	// 明确是单曲链接就直接提示，避免把歌曲 id 当歌单 id
	if (/\/song(?:Detail)?(?:\?id=|\/)|songmid=|[?&#]hash=|play_detail|[?&]musicId=/i.test(text)) {
		return Promise.reject(new Error('这是单曲链接，请点「导入单曲」'));
	}

	// 只粘纯数字：先按网易云歌单 ID，取不到再试 QQ 歌单 ID
	var bareSheetId = /^\s*(\d{4,14})\s*$/.exec(text);
	if (bareSheetId) {
		return importWySheetById(bareSheetId[1], text).then(null, function () {
			return importTxSheetByDissid(bareSheetId[1]);
		});
	}

	// 网易云 163cn.tv 短链可能落到「城市曲风榜」榜单卡片：卡片里没有歌单 id，取不到曲目
	if (/mp-share-out|rn-city-style-playlist/i.test(text)) {
		var wyCard = /targetId=([0-9]+)_([0-9]+)/i.exec(text);
		return Promise.reject(new Error('这个链接是网易云「城市曲风榜」的榜单卡片' +
			(wyCard ? '（卡片参数 ' + wyCard[1] + '_' + wyCard[2] + '，前半是城市行政区划码，不是歌单 id）' : '') +
			'，卡片本身不含歌单，插件拿不到曲目。想导入歌单，请在网易云 App 里打开歌单，点右上角分享，复制链接后粘进来。'));
	}

	var wyId = firstMatch(text, [
		/music\.163\.com\/[^\s"'<>]*?playlist[^\s"'<>]*?[?&]id=(\d+)/i,
		/(?:y\.)?music\.163\.com\/[^\s"'<>]*?playlist\/(\d+)/i
	]);
	if (wyId) return importWySheetById(wyId, text);

	// QQ 专辑（短链 302 后常落到 album.html?albumId=xxx）
	var txAlbumId = firstMatch(text, [
		/[?&]albumId=(\d+)/i,
		/albumDetail\/([0-9A-Za-z]{6,24})/i,
		/y\.qq\.com\/n\/ryqq\/album\/(\d+)/i,
		/y\.qq\.com\/[^\s"']*?album\/(\d+)/i,
		/[?&]albummid=([0-9A-Za-z]{6,24})/i
	]);
	if (txAlbumId && /qq\.com|qqmusic|qq音乐/i.test(text)) {
		var isAlbumMid = /^[0-9A-Za-z]{6,24}$/.test(txAlbumId) && !/^\d+$/.test(txAlbumId);
		return importTxAlbumById(isAlbumMid ? '' : txAlbumId, isAlbumMid ? txAlbumId : '');
	}

	// QQ 新版歌单页：playlist.html?...&id=xxx（自建歌单分享到微博/微信后 302 到这里）
	var txPlaylistPageId = '';
	if (/playlist\.html|\/details\/playlist|n2\/m\/share\/details/i.test(text)) {
		txPlaylistPageId = firstMatch(text, [
			/playlist\.html\?[^\s"'<>]*?(?:\?|&)id=(\d+)/i,
			/playlist\.html\?id=(\d+)/i,
			/[?&]id=(\d+)/i
		]);
	}
	if (txPlaylistPageId) return importTxSheetByDissid(txPlaylistPageId);

	var txId = firstMatch(text, [
		/taoge\.html\?id=(\d+)/i,
		/y\.qq\.com\/n\/ryqq\/playlist\/(\d+)/i,
		/y\.qq\.com\/[^\s"']*?[?&]disstid=(\d+)/i,
		/[?&]disstid=(\d+)/i
	]);
	if (txId) return importTxSheetByDissid(txId);

	// 酷狗新版分享链接：m.kugou.com/songlist/gcid_xxx/
	var kgGcid = /kugou\.com\/songlist\/(gcid_[a-z0-9]+)/i.exec(text) || /(?:^|[^a-z0-9])(gcid_[a-z0-9]{8,})/i.exec(text);
	if (kgGcid) return importKgGcidSheet(kgGcid[1], text);

	// 酷狗乐库精选集：www.kugou.com/yy/special/single/collection_3_<uid>_<n>_0.html
	var kgColl = /kugou\.com\/yy\/special\/single\/collection_\d+_(\d+)_(\d+)_0\.html/i.exec(text);
	if (kgColl) return importKgCollectionSheet(kgColl[1], kgColl[2]);

	var kgId = firstMatch(text, [
		/kugou\.com\/yy\/special\/single\/(\d+)/i,
		/kugou\.com\/plist\/list\/(\d+)/i,
		/special\/single\/(\d+)/i
	]);
	if (kgId) return importKgSheetById(kgId);

	var kwId = firstMatch(text, [/kuwo\.cn\/(?:[a-z]+\/)*playlist_detail\/(\d+)/i]);
	if (kwId) return Promise.reject(new Error('酷我歌单：官方歌单接口已被风控，暂时无法用链接导入，请在「推荐歌单」里浏览'));

	// 短链兜底：跟随 302 拿到真实地址再解析一次
	if (!resolved) {
		return followShareUrl(text).then(function (realUrl) {
			if (realUrl && realUrl !== text) return importMusicSheetRaw(realUrl, true);
			throw new Error('导入歌单失败：暂不支持这个链接，请粘贴网易云 / QQ音乐 / 酷狗的歌单分享链接');
		});
	}
	return Promise.reject(new Error('导入歌单失败：暂不支持这个链接，请粘贴网易云 / QQ音乐 / 酷狗的歌单分享链接'));
}

// 分享短链（163cn.tv、c6.y.qq.com/base/fcgi-bin/u 等）跟随 302 取真实地址
function followShareUrl(text) {
	var m = /https?:\/\/[^\s"'<>]+/i.exec(String(text || ''));
	if (!m) return Promise.resolve('');
	var u = m[0];

	// 从跳转后的 HTML 里抠目标 id：宿主是否自动跟随 302 都能覆盖
	function idsFromHtml(body) {
		body = String(body || '').slice(0, 300000);
		var hitA = /albumDetail\/([0-9A-Za-z]{6,24})/i.exec(body) || /\/album\/([0-9A-Za-z]{6,24})/i.exec(body);
		if (hitA) return 'https://y.qq.com/x?albumDetail=' + hitA[1];
		var hit = /albumId[^0-9]{0,8}(\d+)/i.exec(body);
		if (hit) return 'https://y.qq.com/x?albumId=' + hit[1];
		var h2 = /disstid[^0-9]{0,8}(\d+)/i.exec(body);
		if (h2) return 'https://y.qq.com/taoge.html?id=' + h2[1];
		var h3 = /songmid[^0-9A-Za-z]{0,8}([0-9A-Za-z]{8,24})/i.exec(body);
		if (h3) return 'https://y.qq.com/x?songmid=' + h3[1];
		var h4 = /(https?:\/\/[^\s"'<>]*(?:albumId|disstid|taoge|playlist)[^\s"'<>]*)/i.exec(body);
		if (h4) return h4[1].replace(/&amp;/g, '&');
		return '';
	}

	// 走统一请求层（axios / 宿主 request / fetch 都行）
	var viaReq = req({ url: u, timeout: 9000, headers: { 'User-Agent': UA_IOS_BROWSER, 'Accept': 'text/html,application/xhtml+xml' } }).then(function (r) {
		var fu = String((r && r.url) || '');
		// 跟随 302 后的真实地址里通常直接带 albumId / disstid
		if (fu && /albumId=|albumDetail|albummid=|disstid=|songmid=|taoge|playlist|special|hash=|musicId=|songDetail/i.test(fu)) return fu;
		var hit = idsFromHtml((r && (r.raw || r.data)) || '');
		if (hit) return hit;
		return fu && /albumId=|albumDetail|disstid=|songmid=/i.test(fu) ? fu : '';
	}, function () { return ''; });

	var viaFetch = (typeof fetch === 'function') ? fetch(u, { method: 'GET' }).then(function (r) {
		var finalUrl = String((r && r.url) || '');
		if (finalUrl && /albumId=|disstid=|songmid=|taoge|playlist|special|hash=|musicId=|songDetail/i.test(finalUrl)) {
			return finalUrl;
		}
		var bodyReader = (r && typeof r.text === 'function') ? r.text() : null;
		if (!bodyReader) return finalUrl;
		return bodyReader.then(function (body) {
			var hit = idsFromHtml(body);
			return hit || finalUrl || '';
		}, function () { return finalUrl; });
	}, function () { return ''; }) : Promise.resolve('');

	return viaReq.then(function (v) { return v || viaFetch; }).then(function (v) { return v || ''; });
}

// ==================== 导出 ====================
module.exports = {
	platform: PLUGIN_PLATFORM,
	version: PLUGIN_VERSION,
	author: 'glory',
	srcUrl: 'https://aka.doubaocdn.com/s/sADJ8VoF8h',
	cacheControl: 'no-cache',
	defaultSearchType: 'music',
	supportedSearchType: ['music', 'album', 'artist', 'sheet', 'lyric'],
	search: search,
	getMediaSource: getMediaSource,
	getLyric: getLyric,
	// 榜单
	getTopLists: getTopLists,
	getTopListDetail: getTopListDetail,
	// 推荐歌单
	getRecommendSheetTags: getRecommendSheetTags,
	getRecommendSheetsByTag: getRecommendSheetsByTag,
	getMusicSheetInfo: getMusicSheetInfo,
	// 歌手 / 专辑
	getArtistWorks: getArtistWorks,
	getAlbumInfo: getAlbumInfo,
	// 歌曲评论
	getMusicComments: getMusicComments,
	// 导入单曲 / 导入歌单
	importMusicItem: importMusicItem,
	importMusicSheet: importMusicSheet
};
