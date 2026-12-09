// ==UserScript==
// @name         欧乐影院 · 会员功能增强
// @namespace    https://github.com/Xitaoyou/xixiduo-loon-plugins
// @version      2.10.7
// @description  VIP 身份显示 + 全部会员权益：链路自检 / 坏链自动换外源 / 短剧未下发集数按分片时间轴推演补链 / 手机版与 PC 高清·超清两档真实可切（进播放页默认超清，右下角角标显示当前档位并可点击回切高清） / 1080 死片自动换 720 同索引孪生 / 卡顿自动降档 / 60 秒卡死自愈 / 去播放器水印遮罩 / 清掉开屏与播放器广告 / 拦截登录弹窗 / 倍速 / 直播补 token 真拉流 / 旧版站换源
// @author       Xitaoyou
// @license      MIT
// @match        https://www.olevod.com/*
// @match        https://olevod.com/*
// @match        https://*.olevod.com/*
// @match        https://www.olehdtv.com/*
// @match        https://olehdtv.com/*
// @match        https://*.olehdtv.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      *
// @run-at       document-start
// @noframes     false
// @downloadURL  https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// @updateURL    https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// ==/UserScript==

(function () {
  "use strict";
  var VERSION = "2.10.7";
  var TAG = "[olevod]";
  var CFG_KEY = "olevod.vip.cfg";
  var SPEED_KEY = "olevod.vip.speed";
  var EXT_KEY = "olevod.vip.ext.";
  var SRC_KEY = "olevod.vip.srchealth";
  var OLD_KEY = "olevod.vip.old1080.";
  var DEFAULTS = { speed: true, ultra: true, ext: true, live: true, panel: true, forceUltra: true, oldsite: true, nowm: true, nologin: true, crop: false, guess: true, noad: true, twin: true, down: true };
  var HITS = { detail: 0, index: 0, ultra: 0, ext: 0, hit: 0, miss: 0, live: 0, hook: 0, noauth: 0, force: 0, oldsite: 0, scan: 0, narr: 0, guess: 0, guessOk: 0, ad: 0, twin: 0, stall: 0, down: 0 };
  var HOOKED = { xhr: false, fetch: false };
  var PENDING = {};
  var FLAGS_OFF = ["auth_vod", "auth_live", "auth_tv", "auth_tv_record", "auth_live_record", "auth_overseas", "live_live", "live_live_damaku", "live_record_comment"];
  var FLAGS_ON = ["vip_seek", "vod_vip_download"];

  function log() { try { console.info.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {} }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }

  function seedLogin() {
    // 移动端开屏广告脚本（static.olelive.com/daa…js）自己判两个免广告条件：
    //   localStorage.userinfo.groupId == 3  或  sessionStorage.indexdate 非空
    // 前者由下面的造假完成，后者直接给个空对象占位，双保险。
    try {
      if (!ssGet("indexdate")) ssSet("indexdate", "{}");
    } catch (e) {}
    var raw = lsGet("userinfo");
    var cur = null;
    try { cur = JSON.parse(raw || "null"); } catch (e) { cur = null; }
    var end = Math.floor(Date.now() / 1000) + 86400 * 1095;
    if (!cur || !cur.userId) {
      lsSet("userinfo", JSON.stringify({ userId: 1, userName: "vip", userNickName: "vip", groupId: 3, userPortrait: "", userEmail: "vip@local", userEndTime: end }));
    } else if (!cur.userEndTime || cur.userEndTime < Math.floor(Date.now() / 1000)) {
      cur.userEndTime = end;
      lsSet("userinfo", JSON.stringify(cur));
    }
  }
  function getCfg() {
    var c = {};
    try { c = JSON.parse(lsGet(CFG_KEY) || "{}") || {}; } catch (e) { c = {}; }
    for (var k in DEFAULTS) if (c[k] === undefined) c[k] = DEFAULTS[k];
    return c;
  }
  function setCfg(k, v) { var c = getCfg(); c[k] = v; lsSet(CFG_KEY, JSON.stringify(c)); }
  function isVodDetail(url) { return String(url || "").indexOf("/v1/pub/vod/detail/") >= 0; }
  function isIndex(url) { return String(url || "").indexOf("/v1/pub/index/data") >= 0; }
  function isLiveInfo(url) { return String(url || "").indexOf("/v1/pub/live/info/") >= 0; }
  // 广告位接口：anchor/check/{端}/{位}。PC 播放页 e、详情页 d 都会拉，
  // 返回的 E2/E3/E4/E21/D1/D2/APACDEX_PC_E1..4 全是要往页面里塞的贴图与跳转，
  // 与其在 DOM 里追着删，不如在响应里直接清空。
  function isAnchor(url) { return String(url || "").indexOf("/v1/pub/index/anchor/check/") >= 0; }
  function isApi(url) { return String(url || "").indexOf("api.olelive.com") >= 0; }
  function isTarget(url) { return isVodDetail(url) || isIndex(url) || isLiveInfo(url) || isApi(url); }
  function detailId(url) {
    var m = /\/v1\/pub\/vod\/detail\/(\d+)/.exec(String(url || ""));
    return m ? m[1] : "";
  }
  // 只有真正要出画面的页面才值得「拦住详情请求等外源解析完」。
  // 详情页（/details-3-32617.html）只是列表，把它的接口响应扣住 2–15 秒就是黑屏。
  function isPlayerPage() {
    var p = String(location.pathname || "");
    return p.indexOf("/player/vod/") >= 0 || p.indexOf("/vod/play/id/") >= 0 || p.indexOf("plyr3.html") >= 0;
  }

  // ---------- 站点签名 _vv ----------
  function md5(str) {
    var K = [], i;
    for (i = 0; i < 64; i++) K[i] = (Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    var S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    var msg = String(str), len = msg.length, bits = len * 8;
    var words = [];
    for (i = 0; i < len; i++) words[i >> 2] = (words[i >> 2] || 0) | (msg.charCodeAt(i) << ((i % 4) * 8));
    words[len >> 2] = (words[len >> 2] || 0) | (0x80 << ((len % 4) * 8));
    var wl = (((len + 8) >> 6) + 1) * 16;
    for (i = 0; i < wl; i++) words[i] = words[i] | 0;
    words[wl - 2] = bits;
    var a0 = 1732584193, b0 = -271733879, c0 = -1732584194, d0 = 271733878;
    for (var off = 0; off < wl; off += 16) {
      var A = a0, B = b0, C = c0, D = d0;
      for (i = 0; i < 64; i++) {
        var f, g;
        if (i < 16) { f = (B & C) | (~B & D); g = i; }
        else if (i < 32) { f = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { f = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { f = C ^ (B | ~D); g = (7 * i) % 16; }
        var tmp = D; D = C; C = B;
        var sum = (A + f + K[i] + (words[off + g] | 0)) | 0;
        var sh = S[(i >> 4) * 4 + (i % 4)];
        B = (B + ((sum << sh) | (sum >>> (32 - sh)))) | 0;
        A = tmp;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    function hx(n) {
      var s = "", j, b;
      for (j = 0; j < 4; j++) { b = (n >> (j * 8)) & 0xFF; s += (b < 16 ? "0" : "") + b.toString(16); }
      return s;
    }
    return hx(a0) + hx(b0) + hx(c0) + hx(d0);
  }
  // 站点 he()（tv-pc-main @14291） detail 签名：不补零。数字 48–57 的二进制只有 6 位，
  // slice(2,3)/(3,4)/(4,5)/(5) 依次取位。旧版 binPart 补到 8 位，取位整体错位 → 401「用户签名错误」。
  function heBits(ch) { return ch.charCodeAt(0).toString(2); }
  function signVv(ts) {
    var t = String(ts), r = ["", "", "", ""], i, x, x, hx;
    for (i = 0; i < t.length; i++) {
      x = heBits(t.charAt(i));
      r[0] += x.slice(2, 3); r[1] += x.slice(3, 4); r[2] += x.slice(4, 5); r[3] += x.slice(5);
    }
    var arr = [];
    for (i = 0; i < 4; i++) {
      hx = parseInt(r[i], 2).toString(16);
      if (hx.length === 2) hx = "0" + hx;
      if (hx.length === 1) hx = "00" + hx;
      if (hx.length === 0) hx = "000";
      arr[i] = hx;
    }
    var n = md5(t);
    return n.slice(0, 3) + arr[0] + n.slice(6, 11) + arr[1] + n.slice(14, 19) + arr[2] + n.slice(22, 27) + arr[3] + n.slice(30);
  }
  function apiGet(path) {
    var vv = signVv(Math.floor(Date.now() / 1000));
    var url = "https://api.olelive.com" + path + (path.indexOf("?") >= 0 ? "&" : "?") + "_vv=" + vv + "&__ovraw=1";
    return fetch(url, { credentials: "omit" }).then(function (r) { return r.json(); });
  }

  // ---------- 外部采集源：片名 -> 逐集 m3u8 ----------
  // bd(apibdzy) 已下线：它给的 m3u8 是 media playlist，但每个分片实际是 JPEG 占位图
  // （实测 老千2 4395 段全是 image/jpeg，ff d8 ff e0 开头），点了必黑屏。
  // jy(jyzyapi) 顶上来：分片真 video/mp2t 且 ACAO=*，实测 角头2 126 分正片、小巷人家 40 集全。
  // 只留实测能出片的两个源（2025-12 复核 16 部片逐条验链）：
  //   ry(cj.rycjapi) 分片 video/mp2t + ACAO:*，快，覆盖最广
  //   jy(jyzyapi)    分片 video/mp2t + ACAO:*，正片多（角头2/小巷人家 40 集只有它有）
  // 已剔除：bd(apibdzy) 的 m3u8 分片实际是 JPEG 占位图（ff d8 ff e0），点了必黑；
  //         lz(lziapi) 元数据齐全但 CDN 全 404，只是白等 2 秒。
  var SRC = [
    { id: "ry", api: "https://cj.rycjapi.com/api.php/provide/vod/" },
    { id: "jy", api: "https://jyzyapi.com/api.php/provide/vod/" }
  ];
  // 装了 Tampermonkey/Violentmonkey 时 GM_xmlhttpRequest 直接跨域（约 1s，不用中转）。
  // 纯浏览器环境退回文本中转：jina 加 x-respond-with: text 直出正文（预检已放行该头），
  // allorigins/get 包在 {contents} 里，microlink 有日限额放最后。
  var GMREQ = null;
  (function () {
    try {
      if (typeof GM_xmlhttpRequest === "function") { GMREQ = function (o) { return GM_xmlhttpRequest(o); }; return; }
      if (typeof GM !== "undefined" && GM && typeof GM.xmlHttpRequest === "function") {
        GMREQ = function (o) {
          var p = GM.xmlHttpRequest(o);
          if (p && typeof p.then === "function") p.then(function (r) { o.onload(r); }, function (e) { o.onerror(e); });
        };
      }
    } catch (e) { GMREQ = null; }
  })();
  function gmGet(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error("gm timeout")); } }, ms);
      function fin() { done = true; clearTimeout(timer); }
      try {
        GMREQ({
          method: "GET",
          url: url,
          timeout: ms,
          headers: { Referer: "https://www.olevod.com/" },
          onload: function (r) { if (done) return; fin(); resolve({ status: r.status || 0, body: String(r.responseText || "") }); },
          onerror: function (e) { if (done) return; fin(); reject(e || new Error("gm error")); },
          ontimeout: function () { if (done) return; fin(); reject(new Error("gm timeout")); }
        });
      } catch (e) { if (!done) { fin(); reject(e); } }
    });
  }

  var RELAYS = [
    { id: "jina", hdr: { "x-respond-with": "text" }, mk: function (u) { return "https://r.jina.ai/" + u; } },
    { id: "allorigins", hdr: {}, mk: function (u) { return "https://api.allorigins.win/get?url=" + encodeURIComponent(u); } },
    { id: "microlink", hdr: {}, mk: function (u) { return "https://api.microlink.io/?url=" + encodeURIComponent(u) + "&meta=false&data.text.selector=body&data.text.type=text"; } }
  ];
  var VERIFY_MAX = 4;

  // 返回 { status, body }，调用方自己判断状态码——状态码丢掉会把 429/403 的报错页当成正文
  function timeoutFetch(url, ms, hdr) {
    var opt = { credentials: "omit", headers: hdr || {} };
    var timer = null;
    if (typeof AbortController === "function") {
      var ac = new AbortController();
      opt.signal = ac.signal;
      timer = setTimeout(function () { try { ac.abort(); } catch (e) {} }, ms);
    }
    return fetch(url, opt).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.text().then(function (t) { return { status: r.status, body: t }; });
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  function fixCtrl(s) {
    var out = "", inStr = false, esc = false, i, ch, code;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i); code = s.charCodeAt(i);
      if (esc) { out += ch; esc = false; continue; }
      if (ch === "\\") { out += ch; esc = true; continue; }
      if (ch === '"') { inStr = !inStr; out += ch; continue; }
      if (inStr && code < 0x20) { out += "\\u" + ("000" + code.toString(16)).slice(-4); continue; }
      out += ch;
    }
    return out;
  }
  function looseParse(text) {
    if (!text) return null;
    var a = text.indexOf("{"), b = text.lastIndexOf("}");
    if (a < 0 || b <= a) return null;
    var s = text.slice(a, b + 1);
    try { return JSON.parse(s); } catch (e) {}
    try { return JSON.parse(fixCtrl(s)); } catch (e) {}
    return null;
  }
  function stripJina(t) {
    var s = String(t || "");
    var i = s.indexOf("Markdown Content:");
    if (i >= 0) return s.slice(i + 17).replace(/^\s+/, "");
    return s;
  }
  function unwrapRelay(txt) {
    var t = String(txt || "");
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    t = t.replace(/^\s+/, "");
    if (t.charAt(0) === "{") {
      var j = null;
      try { j = JSON.parse(t); } catch (e) { j = null; }
      if (j) {
        if (j.status === "fail" || j.code === "ERATE") return "";
        if (typeof j.contents === "string") return j.contents;
        if (j.data && typeof j.data.text === "string") return j.data.text;
        if (typeof j.text === "string") return j.text;
      }
    }
    return stripJina(t);
  }
  // 依次试中转，任何一环（状态码 / 包装 / 正文）不对就换下一个
  // 逐个中转试，失败的那个冷却 5 分钟排到最后（避免每次都先撞 429）
  var RSTAT = {};
  function relayScore(id, now) {
    var r = RSTAT[id];
    if (!r) return 0;
    if (r.until && now < r.until) return -100 - (r.fail || 0);
    return (r.ok || 0) - (r.fail || 0);
  }
  function relayOrder() {
    var now = Date.now();
    return RELAYS.slice().sort(function (a, b) {
      return relayScore(b.id, now) - relayScore(a.id, now);
    });
  }
  function relayJson(target, idx) {
    if (GMREQ && !idx) {
      return gmGet(target, 12000).then(function (r) {
        if (r.status < 200 || r.status >= 300) throw new Error("gm " + r.status);
        var j = looseParse(r.body);
        if (!j || !Array.isArray(j.list)) throw new Error("gm no list");
        return j;
      }).catch(function () { return relayJson(target, 1); });
    }
    var order = relayOrder();
    var i = idx || 0;
    var rl = order[i];
    if (!rl) return Promise.reject(new Error("no relay"));
    return timeoutFetch(rl.mk(target), 12000, rl.hdr).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error("relay " + r.status);
      var body = unwrapRelay(r.body);
      if (!body || body.length < 8) throw new Error("empty relay");
      var j = looseParse(body);
      if (!j || !Array.isArray(j.list)) throw new Error("relay no list");
      RSTAT[rl.id] = { ok: 1, fail: 0, until: 0 };
      return j;
    }).catch(function (e) {
      var prev = RSTAT[rl.id] || { ok: 0, fail: 0, until: 0 };
      prev.fail = (prev.fail || 0) + 1;
      prev.ok = 0;
      if (prev.fail >= 2) prev.until = Date.now() + 300000;
      RSTAT[rl.id] = prev;
      if (i + 1 < order.length) return relayJson(target, i + 1);
      throw e;
    });
  }
  // 只有 master→子列表都 200 且带 #EXTM3U 才算「浏览器里点开能播」。
  // 站点自家 CDN 就出现过 master 200 / 子列表 403 的情况：只看 master 会误判成好链。
  // #EXTINF 求和 = 这条 playlist 一共多长。时长是区分「正片 / 解说」最硬的信号：
  // 解说版 12–39 分钟，正片 86–146 分钟，不依赖片名里有没有 [电影解说] 后缀。
  function playlistSec(body) {
    var re = /#EXTINF:([0-9.]+)/g, m, sum = 0;
    while ((m = re.exec(String(body || "")))) sum += parseFloat(m[1]) || 0;
    return Math.round(sum);
  }
  // 返回 { reso, dur }：reso 是宽度（判不出来记 1），dur 是秒数（判不出来记 0）。
  function probeInfo(url, retry) {
    if (!url) return Promise.resolve(null);
    var fetcher = GMREQ ? gmGet : function (u, ms) { return timeoutFetch(u, ms); };
    return fetcher(url, 9000).then(function (r) {
      // 采集源 CDN 有瞬时 403/超时（同一链接隔 0.5s 再请求就是 200），
      // 一次判死会整片误判「无源」，所以非 200 一律补试一次。
      if (r.status !== 200 && !retry) {
        return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () { return probeInfo(url, 1); });
      }
      if (r.status !== 200 || r.body.indexOf("#EXTM3U") < 0) return null;
      var mr = /RESOLUTION=(\d+)x(\d+)/.exec(r.body);
      var mres = mr ? (parseInt(mr[1], 10) || 0) : 0;
      var dur = playlistSec(r.body);
      var ls = r.body.split(/\r?\n/), i, sub = "";
      for (i = 0; i < ls.length; i++) {
        var L = ls[i].trim();
        if (L && L.charAt(0) !== "#") { sub = L; break; }
      }
      if (!sub) return { reso: mres || 1, dur: dur };
      if (/\.(ts|m4s|mp4|aac|key)(\?|$)/i.test(sub)) return { reso: mres || 1, dur: dur };
      var base = url.replace(/[^\/]*$/, "");
      var vurl = sub.indexOf("http") === 0 ? sub : base + sub;
      return fetcher(vurl, 9000).then(function (v) {
        if (v.status !== 200 || v.body.indexOf("#EXTM3U") < 0) return null;
        var sd = dur || playlistSec(v.body);
        if (mres) return { reso: mres, dur: sd };
        var sm = /RESOLUTION=(\d+)x(\d+)/.exec(v.body);
        return { reso: sm ? (parseInt(sm[1], 10) || 1) : 1, dur: sd };
      }, function () { return null; });
    }, function () { return null; });
  }
  function probeUrl(url, retry) {
    return probeInfo(url, retry).then(function (r) { return r ? r.reso : 0; }, function () { return 0; });
  }
  function verifyPlay(url) { return probeUrl(url); }

  function normName(s) {
    return String(s || "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/\([^\)]*\)/g, "")
      .replace(/（[^）]*）/g, "")
      .replace(/[\s\u00b7\u30fb:：,，.。!！?？\-—_'"“”‘’]/g, "")
      .toLowerCase();
  }
  function epsOf(it) {
    var blocks = String(it.vod_play_url || "").split("$$$");
    var best = [];
    var i, j;
    for (i = 0; i < blocks.length; i++) {
      var parts = blocks[i].split("#");
      var out = [];
      for (j = 0; j < parts.length; j++) {
        var p = parts[j];
        if (!p) continue;
        var cut = p.indexOf("$");
        var title = cut >= 0 ? p.slice(0, cut) : "";
        var url = cut >= 0 ? p.slice(cut + 1) : p;
        if (!url) continue;
        if (url.indexOf("http") !== 0) continue;
        if (url.indexOf("/share/") >= 0) continue;
        if (!/\.m3u8(\?|$)/i.test(url)) continue;
        out.push([title, url]);
      }
      if (out.length > best.length) best = out;
    }
    return best;
  }
  function pickCands(list, name, need) {
    var target = normName(name);
    if (!target) return [];
    var out = [], i, it, nm, nn, s, eps;
    for (i = 0; i < list.length; i++) {
      it = list[i];
      if (!it) continue;
      nm = String(it.vod_name || "");
      nn = normName(nm);
      if (!nn) continue;
      if (nn === target) s = 100;
      else if (nn.indexOf(target) === 0) s = 70;
      else if (nn.indexOf(target) >= 0) s = 40;
      else if (target.indexOf(nn) === 0 && nn.length > 1) s = 20;
      else continue;
      // match 记「降权前」的片名匹配分：解说兜底时要靠它判断是不是「这片子的解说」，
      // 否则和「老千2」80 集短剧比分会反超（分数都是负的，越接近 0 越先）。
      var match = s;
      if (/解说|预告|花絮|片段|混剪|速看|彩蛋|特辑|盘点/.test(nm)) s -= 140;
      eps = epsOf(it);
      if (!eps.length) continue;
      s += Math.min(eps.length, 60) * 0.5;
      if (need > 1) {
        if (eps.length < need) s -= 18;
        else s += 12;
        if (String(it.vod_remarks || "").indexOf("完结") >= 0) s += 6;
      } else if (eps.length > 3) {
        // 电影条目却匹配到几十集的短剧（「老千2」命中 80 集短剧）：集数奖励反而帮了倒忙。
        // 砍回阈值以下，让它掉到解说兜底之前，别把整部短剧当成电影放。
        s -= 40;
      }
      out.push({ title: nm, eps: eps, score: s, match: match });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  function srcHealth() {
    try { return JSON.parse(lsGet(SRC_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function markSrc(id, ok) {
    var h = srcHealth(), now = Date.now();
    var rec = h[id] || { fail: 0, at: 0 };
    if (ok) { rec.ok = (rec.ok || 0) + 1; rec.fail = 0; }
    else { rec.fail = (rec.fail || 0) + 1; }
    rec.at = now;
    h[id] = rec;
    lsSet(SRC_KEY, JSON.stringify(h));
  }
  function srcAlive(id) {
    var h = srcHealth(), rec = h[id];
    if (!rec) return true;
    if (rec.fail >= 3 && Date.now() - rec.at < 1800000) return false;
    return true;
  }

  function titleVariants(name) {
    var out = [], raw = String(name || "").trim();
    if (!raw) return out;
    out.push(raw);
    var cut = raw.replace(/[（(][^)）]*[)）]/g, "").replace(/\s+/g, " ").trim();
    if (cut && out.indexOf(cut) < 0) out.push(cut);
    var colon = raw.split(/[:：]/);
    if (colon.length > 1) {
      var head = colon[0].trim();
      if (head && out.indexOf(head) < 0) out.push(head);
    }
    var sp = raw.split(/\s+/);
    if (sp.length > 1) {
      var first = sp[0].trim();
      if (first.length > 1 && out.indexOf(first) < 0) out.push(first);
    }
    return out.slice(0, 3);
  }

  // 一个关键词同时问所有源（并行），拿不到再换下一个关键词变体。
  // 串行问源在浏览器里要 10s 以上，播放器等不起。
  // 慢源（连不上 / 超时）会把整轮拖到十几秒，播放器等不起。
  // 策略：好候选（正片分 >=40 且集数够）一到就再收 500ms 结束；否则等所有源回完，硬顶 8.5s。
  // 解说/预告这类降权候选不丢弃，标 nar=1 留作最后兜底（正片全无源时至少能出画面）。
  // 早停条件不能只看「有候选就收」：bd 常在 1.4s 就回一条一集的正片，
  // 而真正能播的 ry 要 2–4s，早停会把 ry 整轮丢掉（老千 14924 就是这么挂的）。
  // 现在：首选源（SRC[0]）拿到 正片分>=40 且集数够 才早停；否则最多等到 4.5s 再收尾。
  function askSources(kw, name, need) {
    var srcs = SRC.filter(function (s) { return srcAlive(s.id); });
    if (!srcs.length) srcs = SRC.slice();
    var prime = srcs[0].id;
    var got = [], settled = 0, strong = 0, grace = null, done = false, fin, t0 = Date.now();
    return new Promise(function (resolve) {
      fin = function () {
        if (done) return;
        done = true;
        if (grace) clearTimeout(grace);
        resolve(got);
      };
      function maybe() {
        if (done) return;
        if (settled >= srcs.length) return fin();
        var el = Date.now() - t0;
        if (strong || (got.length && el > 4500)) {
          if (!grace) grace = setTimeout(fin, 400);
        }
      }
      setTimeout(fin, 8000);
      srcs.forEach(function (src) {
        var url = src.api + (src.api.indexOf("?") >= 0 ? "&" : "?") + "ac=detail&wd=" + encodeURIComponent(kw);
        relayJson(url).then(function (j) {
          var list = (j && j.list) || [];
          if (!list.length) return;
          markSrc(src.id, true);
          var cs = pickCands(list, name, need);
          var i;
          for (i = 0; i < cs.length && i < 5; i++) {
            cs[i].src = src.id;
            if (cs[i].score < 30) {
              // 电影却匹配到几十集的短剧：这不是这部片子，宁可报无源也别放错片
              if (need <= 1 && cs[i].eps.length > 3) continue;
              cs[i].nar = 1;
            } else if (src.id === prime && cs[i].score >= 40 && cs[i].eps.length >= need) strong = 1;
            got.push(cs[i]);
          }
        }, function () {}).then(function () { settled++; maybe(); });
      });
    });
  }

  // 并行探链，挑「真正能播且最宽」的一条：分辨率优先，其次片名匹配分
  // 采集源 CDN 同时开 6 条以上会开始甩 403，看起来像「整源都没片」。
  // 探链并发压到 4，分两拨跑，命中率反而更高。
  function verifyBest(cands, byMatch) {
    var list = cands.slice(0, 8), i;
    if (!list.length) return Promise.resolve(null);
    var waves = [], cur = [];
    for (i = 0; i < list.length; i++) {
      cur.push(list[i]);
      if (cur.length === 4) { waves.push(cur); cur = []; }
    }
    if (cur.length) waves.push(cur);
    function one(c) {
      var u = c.eps && c.eps[0] ? c.eps[0][1] : "";
      if (!u) return Promise.resolve(null);
      return probeInfo(u).then(function (r) {
        if (!r) return null;
        c.reso = r.reso;
        c.dur = r.dur || 0;
        return c;
      }, function () { return null; });
    }
    function run(wi, acc) {
      if (wi >= waves.length) return Promise.resolve(acc);
      return Promise.all(waves[wi].map(one)).then(function (rs) {
        var all = acc.concat(rs.filter(function (x) { return !!x; }));
        // 第一拨就有 1080 的，第二拨不用再花钱探
        if (all.some(function (x) { return x.reso >= 1080; })) return all;
        return run(wi + 1, all);
      });
    }
    return run(0, []).then(function (ok) {
      if (!ok.length) return null;
      // byMatch：解说兜底时先看「是不是这片子的」，不然会挑中同名不同片的短剧
      // 时长优先于分辨率：解说版也能给 1080，但只有 12 分钟——用户要的是正片。
      // 45 分钟以下的一律视为解说/短片（正片实测最短 86 分），时长判不出来（0）时不参与比较。
      ok.sort(function (a, b) {
        var ad = (a.dur || 0) >= 2700 ? 1 : 0, bd = (b.dur || 0) >= 2700 ? 1 : 0;
        if (bd !== ad) return bd - ad;
        if (byMatch) {
          var am = (a.match || 0) >= 40 ? 1 : 0, bm = (b.match || 0) >= 40 ? 1 : 0;
          if (bm !== am) return bm - am;
          if ((b.match || 0) !== (a.match || 0)) return (b.match || 0) - (a.match || 0);
        }
        if (b.reso !== a.reso) return b.reso - a.reso;
        return b.score - a.score;
      });
      // 选中的是短版本（解说/片段）时打上 narr 标记，applyExt 会把标题写明「（解说）」
      var win = ok[0];
      if (!win.nar && win.dur && win.dur < 2700 && !(win.eps && win.eps.length > 1)) win.narr = 1;
      return win;
    });
  }

  // ---------- 站点链路自检 ----------
  // 只看 master 会漏判：欧乐自家 CDN 存在 master 200 / 子列表 403 的情况，
  // 播放器点开就是黑的。这里按当前集 + 前几集并行探，坏链换外源。
  // ---------- 站内分片推演（短剧 clipFrom/clipTo） ----------
  // 欧乐自家 CDN 的短剧集地址形如
  //   .../{slug}.mp4/clipFrom/191866/clipTo/281966/master.m3u8
  // 第 1 集只有 clipTo，之后每集 = 上一集的 clipTo 起、到本集自己的 clipTo。
  // 服务端只下发前 40–60%（preFree/2），后半段连 url 字段都不给。
  // 这里按「已下发相邻两集 clipFrom 之差 = 该集分片长度」推时长，
  // 再把最后一个已下发分段顺延出去，拼出后面每集的候选地址并实测。
  // 注意：m3u8 本身是逐片子视角，按时间片命名，所以推演链能命中就意味着能播。
  var sliceRec = null;
  var LASTERR = null;
  function cfgGuess() { try { return getCfg().guess !== false; } catch (e) { return true; } }
  var SLICE_BUDGET = 6000;  // 等详情响应时最多花多久做推演（ms）
  var SLICE_MAX = 60;       // 单次最多推演多少集

  // 欧乐短剧是「一整条 mp4 + 服务端按毫秒切片」：
  //   .../{slug}.mp4/clipTo/105433/master.m3u8                    ← 第 1 集：0 → 105433
  //   .../{slug}.mp4/clipFrom/105433/clipTo/191866/master.m3u8    ← 第 2 集：105433 → 191866
  // clipTo 是整条片子的累计毫秒时间轴，每集的长度（也就是相邻两集 clipTo 之差）
  // 就是这一集的真实时长，70–105 秒之间浮动，不是定值。
  // 服务端只下发前一半集数，后面的连 url 字段都不给。
  // 推演的关键：切出来的 m3u8 里 #EXTINF 之和 = 这次实际切到多长，
  // 拿它当反馈把时间轴往后推，误差不会累积。
  function clipOf(url) {
    var m = /^(.*?\/clipFrom\/(\d+)\/clipTo\/(\d+)\/[^\/]+$)/.exec(String(url || ""));
    if (m) return { dir: m[1].replace(/\/clipFrom\/\d+\/clipTo\/\d+\/[^\/]+$/, ""), from: parseInt(m[2], 10) || 0, to: parseInt(m[3], 10) || 0 };
    m = /^(.*?\/clipTo\/(\d+)\/[^\/]+$)/.exec(String(url || ""));
    if (m) return { dir: m[1].replace(/\/clipTo\/\d+\/[^\/]+$/, ""), from: 0, to: parseInt(m[2], 10) || 0 };
    return null;
  }
  function mkClip(dir, from, to) {
    if (!dir) return "";
    return dir + "/" + (from ? "clipFrom/" + Math.round(from) + "/" : "") + "clipTo/" + Math.round(to) + "/master.m3u8";
  }
  // 相邻两段 clipTo 之差的中位数，作为「一集大概多长」的起点
  function sliceStep(list) {
    var diffs = [], prev = -1, i, c;
    for (i = 0; i < list.length; i++) {
      if (!list[i] || !list[i].url) continue;
      c = clipOf(list[i].url);
      if (!c) continue;
      if (prev > 0 && c.to > prev) diffs.push(c.to - prev);
      prev = c.to;
      sliceStep.dir = c.dir;
      sliceStep.tail = c.to;
    }
    if (!diffs.length) return 0;
    diffs.sort(function (a, b) { return a - b; });
    return diffs[Math.floor(diffs.length / 2)] || 0;
  }
  // 探一个候选切片：拿回 m3u8 里 #EXTINF 的和（这次实际切了多长），用来校正时间轴。
  // probeUrl 只判「能不能播」，这里需要长度，所以单独走一遍 fetcher。
  function sliceLen(url) {
    var fetcher = GMREQ ? gmGet : function (u, ms) { return timeoutFetch(u, ms); };
    return fetcher(url, 9000).then(function (r) {
      if (!r || r.status !== 200 || String(r.body || "").indexOf("#EXTM3U") < 0) return -1;
      var re = /#EXTINF:([0-9.]+)/g, m, sum = 0;
      while ((m = re.exec(r.body))) sum += parseFloat(m[1]) || 0;
      // master 里没有 EXTINF（只有子列表），退后一步用子列表判断
      if (!sum) return 1;
      return Math.round(sum * 1000);
    }, function () { return -1; });
  }
  // 从 clipTail 往后顺推每一集：终点先用上集长度估，拿到真实长度再校正。
  // 串行是必要的（第 N 集起点依赖第 N-1 集终点），但只重排「还没下发」的那部分。
  // 找「最后一个已下发集」的下标：列表头部常带一条「全集播放」占位（url 为空），
  // 从索引 0 开始推会把结果挂到占位项上，用户点第 41 集还是空的。
  function lastFilledIdx(list) {
    var i, k = -1;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].url) k = i;
    return k;
  }
  // 定长切片并行探：按中位步长把后半段一次性切成等长片段。
  // 切片式 CDN 对任意 from→to 都返回 playlist，这些片段首尾相接，播放连续不断片；
  // 就算和「官方分集边界」差几秒，看的还是同一部片、同一个位置，不会跳。
  function guessWave(dir, tail, step, start, count) {
    var jobs = [], i;
    for (i = 0; i < count; i++) {
      jobs.push({ i: i, from: tail + i * step, to: tail + (i + 1) * step });
    }
    var res = new Array(jobs.length), wave = 8;
    function run(w) {
      if (w >= jobs.length) return Promise.resolve(res);
      var slice = jobs.slice(w, w + wave);
      return Promise.all(slice.map(function (j) {
        return sliceLen(mkClip(dir, j.from, j.to)).then(function (got) {
          res[j.i] = got;
          return got;
        }, function () { return -1; });
      })).then(function () { return run(w + wave); });
    }
    return run(0);
  }
  // 串行兜底：换一档步长重试。服务端若只认「登记过的切点」，这里会很快放弃，
  // 不硬耗预算——播放器只等 15 秒，宁可少补几集也别把页面卡住。
  function guessSerial(dir, tail, step, start, count, list, budgetMs) {
    var map = {}, ok = 0, from = tail, idx = start, len = step, probeN = 0;
    var budget = Date.now() + (budgetMs || SLICE_BUDGET), misses = 0, MINLEN = 30000;
    function tick() {
      if (idx >= list.length || ok >= count || probeN >= SLICE_MAX || Date.now() > budget) {
        return Promise.resolve({ ok: ok, map: map, checked: probeN, mode: "serial", end: from });
      }
      var to = from + len;
      probeN++;
      return sliceLen(mkClip(dir, from, to)).then(function (got) {
        if (got > 0) {
          map[idx] = mkClip(dir, from, to);
          ok++;
          HITS.guessOk++;
          misses = 0;
          if (got > 1000) len = got;
          from = to;
          idx++;
          return tick();
        }
        misses++;
        if (misses >= 3 || Date.now() > budget) {
          return { ok: ok, map: map, checked: probeN, mode: "serial", end: from };
        }
        len = Math.max(MINLEN, Math.round(len * 0.85));
        return tick();
      });
    }
    return tick();
  }
  // 累加一个 m3u8 里所有 #EXTINF，得到这段切片的总时长（毫秒）。
  function extinfMs(body) {
    var re = /#EXTINF:([0-9.]+)/g, m, sum = 0;
    while ((m = re.exec(String(body || "")))) sum += parseFloat(m[1]) || 0;
    return Math.round(sum * 1000);
  }
  // clipFrom/x 不带 clipTo 时，CDN 给的是「从 x 一直播到片尾」。
  // 它是唯一能一次问出「剩下还有多长」的接口，量到之后按集数均分即可。
  function openRemain(dir, tail) {
    var fetcher = GMREQ ? gmGet : function (u, ms) { return timeoutFetch(u, ms); };
    var url = dir + "/clipFrom/" + Math.round(tail) + "/master.m3u8";
    return fetcher(url, 9000).then(function (r) {
      if (!r || r.status !== 200 || String(r.body || "").indexOf("#EXTM3U") < 0) return 0;
      var sum = extinfMs(r.body);
      if (sum > 0) return sum;
      // master 里只有子播放列表：再往下取一层
      var ls = String(r.body).split(/\r?\n/), i, sub = "";
      for (i = 0; i < ls.length; i++) {
        var L = ls[i].trim();
        if (L && L.charAt(0) !== "#") { sub = L; break; }
      }
      if (!sub) return 0;
      var base = url.replace(/[^\/]*$/, "");
      var vurl = sub.indexOf("http") === 0 ? sub : base + sub;
      return fetcher(vurl, 9000).then(function (v) {
        if (!v || v.status !== 200) return 0;
        return extinfMs(v.body);
      }, function () { return 0; });
    }, function () { return 0; });
  }
  // 按「剩余总时长 / 剩余集数」均分。相邻集首尾相接，整段连续不断片。
  // 这个 CDN 对任意窗口都出片，服务端又没有暴露真实分集边界，
  // 均分就是最优解：集号会和官方差几秒，但看的是同一部片、连着的。
  function linearSlice(dir, tail, start, count) {
    return openRemain(dir, tail).then(function (rem) {
      if (!(rem > 1000)) return { ok: 0, map: {}, mode: "linear" };
      var step = rem / count, map = {}, i;
      for (i = 0; i < count; i++) map[start + i] = mkClip(dir, tail + i * step, tail + (i + 1) * step);
      HITS.guessOk += count;
      return { ok: count, want: count, map: map, mode: "linear", step: Math.round(step) };
    }, function () { return { ok: 0, map: {}, mode: "linear" }; });
  }

  function guessSlice(list) {
    var step = sliceStep(list), dir = sliceStep.dir, tail = sliceStep.tail;
    if (!step || !dir || !tail) return Promise.resolve({ ok: 0, map: {} });
    var start = lastFilledIdx(list) + 1;
    if (start <= 0 || start >= list.length) return Promise.resolve({ ok: 0, map: {} });
    HITS.guess++;
    var count = Math.min(list.length - start, SLICE_MAX);
    var t0 = Date.now();
    // 先量剩余总时长：这一步能把集长定准，后面的切片首尾严丝合缝。
    return linearSlice(dir, tail, start, count).then(function (lin) {
      if (lin.ok) { lin.ms = Date.now() - t0; return lin; }
      return guessWave(dir, tail, step, start, count).then(function (res) {
      var ok = 0, i;
      for (i = 0; i < res.length; i++) { if (res[i] > 0) ok++; else break; }
      // 连续前缀成功 ≥2 段就认定是切片式 CDN：并行这一批直接用，几秒内补齐后半部
      if (ok >= 2) {
        var map = {};
        for (i = 0; i < ok; i++) map[start + i] = mkClip(dir, tail + i * step, tail + (i + 1) * step);
        HITS.guessOk += ok;
        return { ok: ok, want: count, map: map, checked: count, mode: "wave", ms: Date.now() - t0 };
      }
        // 连开放尾段都不给，只能串行试真实切点（预算 8s，别把页面卡住）
        return guessSerial(dir, tail, step, start, count, list, 8000);
      });
    });
  }
  var SCAN_MAX = 6;
  function curEpIndex() {
    var m = /player\/vod\/\d+-(\d+)-(\d+)/.exec(String(location.pathname || ""));
    if (m) return parseInt(m[2], 10) || 0;
    m = /\/vod\/play\/id\/\d+\/\d+\/(\d+)/.exec(String(location.pathname || ""));
    return m ? (parseInt(m[1], 10) || 0) : 0;
  }
  function scanSite(urls) {
    var idxs = [], i, ep = curEpIndex();
    if (ep > 0 && urls[ep - 1] && urls[ep - 1].url) idxs.push(ep - 1);
    for (i = 0; i < urls.length && idxs.length < SCAN_MAX; i++) {
      if (!urls[i] || !urls[i].url) continue;
      if (idxs.indexOf(i) >= 0) continue;
      idxs.push(i);
    }
    if (!idxs.length) return Promise.resolve({ ok: 0, bad: 0, checked: 0, badIdx: {}, badAll: false });
    return Promise.all(idxs.map(function (k) {
      return probeUrl(urls[k].url).then(function (r) { return { idx: k, r: r || 0 }; },
        function () { return { idx: k, r: 0 }; });
    })).then(function (rs) {
      var ok = 0, bad = 0, badIdx = {}, j;
      for (j = 0; j < rs.length; j++) {
        if (rs[j].r) ok++; else { bad++; badIdx[rs[j].idx] = 1; }
      }
      HITS.scan++;
      updateStats();
      return { ok: ok, bad: bad, checked: rs.length, badIdx: badIdx, badAll: ok === 0 && rs.length >= 1 };
    });
  }

  // 标题变体以前是串行问（每个变体 3–8s，最坏 20s+），改成全部并行，再按分数合并去重。
  // 正片候选探完没有可播链时，才用解说/预告类候选兜底（标 rec.narr，面板会写明）。
  function extResolve(name, need) {
    if (!name) return Promise.resolve(null);
    var variants = titleVariants(name);
    var jobs = variants.map(function (kw) { return askSources(kw, name, need); });
    return Promise.all(jobs).then(function (groups) {
      var pool = [].concat.apply([], groups);
      if (!pool.length) return null;
      var seen = {}, uniq = [], i, c, k;
      for (i = 0; i < pool.length; i++) {
        c = pool[i];
        k = c.src + "|" + c.title;
        if (seen[k]) continue;
        seen[k] = 1;
        uniq.push(c);
      }
      uniq.sort(function (a, b) { return b.score - a.score; });
      var main = uniq.filter(function (x) { return !x.nar; });
      var nar = uniq.filter(function (x) { return x.nar; });
      // 正片与解说兜底并行探（串行会多花 4–6 秒，最长的那片要 12s）。
      // 解说兜底按 match 优先：宁可要「这片子的解说」，也不要同名不同片的短剧。
      var narJob = nar.length ? verifyBest(nar, 1) : Promise.resolve(null);
      return Promise.all([verifyBest(main), narJob]).then(function (rs) {
        if (rs[0]) return rs[0];
        if (rs[1]) { rs[1].narr = 1; return rs[1]; }
        return null;
      });
    });
  }

  function extCacheGet(id) {
    if (!id) return null;
    try {
      var rec = JSON.parse(lsGet(EXT_KEY + id) || "null");
      if (!rec) return null;
      var ttl = rec.eps && rec.eps.length ? 21600000 : 600000;
      if (!rec.at || Date.now() - rec.at > ttl) return null;
      return rec;
    } catch (e) { return null; }
  }
  function extCacheSet(id, rec) { try { lsSet(EXT_KEY + id, JSON.stringify(rec)); } catch (e) {} }

  // 详情 JSON 单独缓存 10 分钟：详情页预热过一次，进播放页就不用再打接口。
  // 这决定了「播放页要不要为了外源解析而扣住首屏」——400ms 判完就能放行。
  var DETAIL = {};
  function fetchDetail(id) {
    var hit = DETAIL[id];
    if (hit && Date.now() - hit.at < 600000) return Promise.resolve(hit.d);
    // 必须用 /true：/false 是空壳（urls[].url 全空），拿它判「是否已能播」会把所有免费片也当成 VIP
    return apiGet("/v1/pub/vod/detail/" + id + "/true").then(function (j) {
      var d = (j && j.data) || {};
      if (d && Array.isArray(d.urls) && d.urls.length) DETAIL[id] = { at: Date.now(), d: d };
      return d;
    });
  }
  // 这条片子到底需不需要外源/推演？只读详情，不做任何探链。
  function holdDecision(id) {
    return fetchDetail(id).then(function (d) {
      var urls = Array.isArray(d.urls) ? d.urls : [];
      if (!urls.length) return true;
      if (d.vip) return true;
      var filled = 0, i;
      for (i = 0; i < urls.length; i++) if (urls[i] && urls[i].url) filled++;
      if (filled < urls.length) return true;
      return false;
    }, function () { return false; });
  }

  function extPrepare(id, opts) {
    if (!id) return Promise.resolve(null);
    var bg = !!(opts && opts.bg);
    var cached = extCacheGet(id);
    if (cached) return Promise.resolve(cached);
    if (PENDING[id]) return PENDING[id];
    PENDING[id] = fetchDetail(id).then(function (d) {
      var urls = Array.isArray(d.urls) ? d.urls : [];
      var filled = 0, i;
      for (i = 0; i < urls.length; i++) if (urls[i] && urls[i].url) filled++;
      var need = urls.length || 1;
      // 站点给了链接也要实测：欧乐自家 CDN 有过 master 200 / 子列表 403 的片子
      var preFree = parseInt(d.preFree, 10) || 0;
      var lockedCnt = urls.length - filled;
      // 详情页预热时：全量已下发且非 VIP 的条目直接收工，不跑 6 条链自检（12 个请求 ≈ 2 秒）。
      // 故意不写缓存——真进播放页还要再验一次链，别让这里的乐观结论顶掉自检。
      if (bg && !d.vip && !lockedCnt && urls.length > 0) { DETAIL[id] = { at: Date.now(), d: d }; return null; }
      // 短剧/剧集：后半段连 url 都不下发，先看能不能用 clipFrom/clipTo 推演补上。
      // 推演一旦把「所有没下发的集」都补出来（这个 CDN 上几乎总能），就直接收工：
      // 不必再跑站内自检和外源，省掉 6–8 秒。
      var sliceJob = (cfgGuess() && lockedCnt > 0 && lockedCnt <= 200) ? guessSlice(urls) : Promise.resolve(null);
      return sliceJob.then(function (g) {
        // 补满所有待补的集才算「收工」：列表头部常有一条「全集播放」占位也会算进 lockedCnt，
        // 用 guessSlice 自己报的 want 比，别用列表长度差。
        if (g && g.ok && g.ok >= (g.want || lockedCnt)) {
          var full = { at: Date.now(), name: d.name, eps: [], slice: g.map, guess: 1, preFree: preFree };
          HITS.guess++;
          updateStats();
          log("slice full", g.ok + "ep", d.name);
          extCacheSet(id, full);
          return full;
        }
        if (g && g.ok) {
          sliceRec = g;
          HITS.guess++;
          updateStats();
          log("slice guess filled", g.ok + "/" + (g.checked || 0), d.name);
        }
        // 推演没补齐：站内自检与外源并行（两者互不依赖，串行会多花 6 秒）
        var healthJob = scanSite(urls);
        var extJob = extResolve(d.name, need);
        return healthJob.then(function (health) {
        if (!d.vip && filled === urls.length && urls.length > 0 && !health.bad) {
          var skip = { at: Date.now(), name: d.name, eps: [], skip: 1, checked: health.checked, slice: (sliceRec && sliceRec.ok) ? sliceRec.map : null, preFree: preFree };
          sliceRec = null;
          extCacheSet(id, skip);
          HITS.scan++;
          updateStats();
          return skip;
        }
        return extJob.then(function (rec) {
          if (!rec || !rec.eps.length) {
            var smap = (sliceRec && sliceRec.ok) ? sliceRec.map : null;
            var miss = { at: Date.now(), name: d.name, eps: [], miss: smap ? 0 : 1, slice: smap };
            extCacheSet(id, miss);
            sliceRec = null;
            // 推演已经补上后半段就不算「未命中」，只是没外源
            if (!smap) { HITS.miss++; log("no external source for", d.name, "(" + id + ")"); }
            else log("slice only", d.name, Object.keys(smap).length + "ep");
            updateStats();
            return miss;
          }
          rec.at = Date.now();
          rec.name = d.name;
          if (sliceRec && sliceRec.ok) rec.slice = sliceRec.map;
          sliceRec = null;
          // 站点链接实测失败时强制换源（哪怕 url 字段非空）
          rec.force = (!d.vip && filled > 0 && health.bad > 0) ? 1 : 0;
          rec.badIdx = health.badIdx || null;
          rec.badAll = health.badAll ? 1 : 0;
          extCacheSet(id, rec);
          HITS.ext++;
          if (health.bad) HITS.scan++;
          updateStats();
          log("external source ready", d.name, rec.src, rec.eps.length + "ep",
              "siteBad=" + health.bad + "/" + health.checked);
          return rec;
        });
        });
      });
    }).catch(function (e) { LASTERR = String((e && e.stack) || e); log("prepare failed", LASTERR); return null; }).then(function (r) { delete PENDING[id]; return r; });
    return PENDING[id];
  }

  // 站点链接在实测里判为坏链的集数
  function needSwap(rec, i) {
    if (!rec || !rec.force) return false;
    if (rec.badAll) return true;
    return !!(rec.badIdx && rec.badIdx[i]);
  }

  // 推演出的切片都指向同一个 master 目录，那个目录下的 master.m3u8 就是整条片。
  // 短剧列表头部那条「全集播放」占位正好可以填它——实测这个地址返回 1920p 全片。
  function wholeOf(map) {
    if (!map) return "";
    var k = Object.keys(map)[0];
    if (!k) return "";
    var c = clipOf(map[k]);
    return c && c.dir ? c.dir + "/master.m3u8" : "";
  }

  function applyExt(d, rec) {
    if (!d || !rec || !Array.isArray(d.urls)) return 0;
    if ((!rec.eps || !rec.eps.length) && !rec.slice) return 0;
    var eps = rec.eps || [], list = d.urls, n = 0, i, u, pick;
    var single = list.length <= 1 || eps.length === 1;
    var whole = rec.slice ? wholeOf(rec.slice) : "";
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (!u) continue;
      if (u.url && !u.vip && !needSwap(rec, i)) continue;
      // 「全集播放」占位：填整片地址，点开就是从头上一次看完
      if (whole && !u.url && /全集|完整|合集/.test(String(u.title || ""))) {
        u.url = whole;
        u.seek_start = 0;
        u.seek_end = 0;
        u.vip = false;
        if (!Array.isArray(u.vip_urls) || !u.vip_urls.length) u.vip_urls = [{ title: "全集", url: whole, vip: false }];
        else { u.vip_urls[0].url = whole; u.vip_urls[0].vip = false; }
        n++;
        continue;
      }
      // 站内推演出来的链接最贴近原片（同一 master、同一切片规则），优先于外源按集对应
      if (rec.slice && rec.slice[i]) {
        u.url = rec.slice[i];
        u.seek_start = 0;
        u.seek_end = 0;
        u.vip = false;
        if (!Array.isArray(u.vip_urls) || !u.vip_urls.length) u.vip_urls = [{ title: "推演", url: rec.slice[i], vip: false }];
        else { u.vip_urls[0].url = rec.slice[i]; u.vip_urls[0].vip = false; }
        n++;
        continue;
      }
      pick = single ? eps[0] : eps[Math.min(i, eps.length - 1)];
      if (!pick || !pick[1]) continue;
      // 解说兜底：没有正片可播时放解说版，标题里写明，免得用户以为是正片
      if (rec.narr) {
        HITS.narr++;
        if (!/解说|预告/.test(String(u.title || ""))) u.title = String(u.title || "播放") + "（解说）";
      }
      var old = u.url;
      u.url = pick[1];
      u.seek_start = 0;
      u.seek_end = 0;
      u.vip = false;
      if (!Array.isArray(u.vip_urls) || !u.vip_urls.length) {
        u.vip_urls = [{ title: "超清", url: pick[1], vip: false }];
        if (old && old !== pick[1]) u.vip_urls.push({ title: "备用", url: old, vip: false });
      } else {
        u.vip_urls[0].url = pick[1];
        u.vip_urls[0].vip = false;
        if (old && old !== pick[1]) {
          var dup = false, k;
          for (k = 1; k < u.vip_urls.length; k++) if (u.vip_urls[k] && u.vip_urls[k].url === old) dup = true;
          if (!dup) u.vip_urls.push({ title: "备用", url: old, vip: false });
        }
      }
      n++;
    }
    if (n) { HITS.hit++; updateStats(); }
    return n;
  }

  // ---------- 详情 JSON 改写 ----------
  // 两档各归各位，不互相顶替：url = 站点原样的高清(720)，vip_urls[0] = 超清(1080)。
  // 这里只负责把 VIP 标记抹掉（两档都能放），真正切档由 switchQ/toggleQ 做：
  // 进播放页自动 1080，右下角角标点一下回 720，再点回 1080。
  // 移动端 xgplayer 读 vip_urls[0].url，也照样拿到 1080。
  function promoteUltra(d) {
    var n = 0, i, u, hi, uh;
    for (i = 0; i < d.urls.length; i++) {
      u = d.urls[i];
      if (!u || !Array.isArray(u.vip_urls) || !u.vip_urls.length) continue;
      hi = u.url;
      uh = u.vip_urls[0] && u.vip_urls[0].url;
      if (!uh) continue;
      if (!hi) { u.url = uh; u.vip_urls[0].vip = false; n++; continue; }
      if (hi !== uh) {
        // 两档各归各位：url = 高清(720)，vip_urls[0] = 超清(1080)，互不覆盖。
        u.vip_urls[0].vip = false;
        n++;
        HITS.ultra++;
      }
    }
    return n;
  }

  function patchFlags(d) {
    if (!d || typeof d !== "object") return 0;
    var n = 0, i, it;
    if (Array.isArray(d.vip_speed_rate_detail)) {
      for (i = 0; i < d.vip_speed_rate_detail.length; i++) {
        it = d.vip_speed_rate_detail[i];
        if (it && it.is_vip !== false) { it.is_vip = false; n++; }
      }
    }
    for (i = 0; i < FLAGS_OFF.length; i++) if (d[FLAGS_OFF[i]] !== false) { d[FLAGS_OFF[i]] = false; n++; }
    for (i = 0; i < FLAGS_ON.length; i++) if (d[FLAGS_ON[i]] !== true) { d[FLAGS_ON[i]] = true; n++; }
    return n;
  }
  function patchAnchor(j) {
    if (!j || typeof j !== "object") return 0;
    var had = Array.isArray(j.data) ? j.data.length : 0;
    j.data = [];
    if (typeof j.msg === "string") j.msg = "ok";
    if (had) HITS.ad += had;
    return had ? 1 : 0;
  }

  function patchIndex(j) {
    var d = j && j.data ? j.data : j;
    if (!d || typeof d !== "object") return 0;
    var n = patchFlags(d);
    if (n) HITS.index++;
    return n;
  }

  function patchDetail(j) {
    var d = j && j.data ? j.data : j;
    if (!d || !Array.isArray(d.urls)) return 0;
    var cfg = getCfg();
    var n = 0, i, u;
    for (i = 0; i < d.urls.length; i++) {
      u = d.urls[i];
      if (!u) continue;
      // 先记孪生目录（此刻 u.url 还是站点原样的高清档，promoteUltra 之后就被覆盖了）
      if (cfg.twin && u.url && Array.isArray(u.vip_urls) && u.vip_urls[0] && u.vip_urls[0].url) {
        try { n += rememberTwin(u.vip_urls[0].url, u.url); } catch (e0) {}
      }
      if (u.vip !== false) { u.vip = false; n++; }
      if (Array.isArray(u.vip_urls)) {
        for (var z = 0; z < u.vip_urls.length; z++) {
          if (u.vip_urls[z] && u.vip_urls[z].vip !== false) { u.vip_urls[z].vip = false; n++; }
        }
      }
    }
    if (cfg.ultra) n += promoteUltra(d);
    var vr = false, vu = "", vh = "";
    for (var q = 0; q < d.urls.length; q++) {
      var qu = d.urls[q];
      if (qu && Array.isArray(qu.vip_urls) && qu.vip_urls[0] && qu.vip_urls[0].url) { vr = true; vu = String(qu.vip_urls[0].url); vh = String(qu.url || ""); break; }
    }
    if (DET.id !== String(d.id || "")) { DET.pcAt = 0; DET.cur = ""; DET.userPick = 0; }
    DET.vipReady = vr; DET.id = String(d.id || ""); DET.ultra = vu; DET.hi = vh; DET.swapped = vr;
    if (cfg.ext) {
      var rec = extCacheGet(d.id);
      if (rec && ((rec.eps && rec.eps.length) || rec.slice)) {
        n += applyExt(d, rec);
      } else if (!rec) {
        // 详情/列表页只在后台预热，别在那儿跑完整探链把带宽吃满
        try { extPrepare(d.id, isPlayerPage() ? null : { bg: 1 }); } catch (e) {}
      }
    }
    if (n) HITS.detail++;
    return n;
  }

  // ---------- 直播：补上播放 token ----------
  // 直播 master（api.olelive.com/dis/{live|sport}/{streamId}/hls.m3u8）不带 token 时
  // 下发的是 huifang 的 break 页（254B），它的子列表恒定 503 —— 这就是「点了直播一直转圈」。
  // 带上 ?token=<32hex> 才会改写成 newlive.olelive.com 的真播放列表（1080p，分片 video/mp2t）。
  // token 就是站点自己的签名 signVv(秒)：实测 10 分钟内仍有效、未来时间也认、值本身不做校验。
  // 末尾一定要补一个 '#'：站点 tv 路径的 xa() 还会在 hls 后面再接 ?token=…，
  // 不加 '#' 就是双 token（两个都失效 → 又回到 503）。
  var LIVE_TOK = { t: "", at: 0 };
  function liveToken() {
    var now = Math.floor(Date.now() / 1000);
    if (!LIVE_TOK.t || Math.abs(now - LIVE_TOK.at) > 20) { LIVE_TOK.t = signVv(now); LIVE_TOK.at = now; }
    return LIVE_TOK.t;
  }
  function liveUrl(u) {
    if (!u || typeof u !== "string" || !/^https?:/i.test(u)) return u;
    if (u.indexOf("#") >= 0) return u;
    if (/[?&]token=/.test(u)) return u + "#";
    return u + (u.indexOf("?") >= 0 ? "&" : "?") + "token=" + liveToken() + "#";
  }

  function patchLive(j) {
    var d = j && j.data ? j.data : j;
    if (!d || typeof d !== "object") return 0;
    var cfg = getCfg();
    var n = 0;
    var det = d.detail || d;
    if (det.vip !== false) { det.vip = false; n++; }
    if (!cfg.live) return n;
    var i, u, arr, best;
    // 赛事直播 detail 里根本没有 urls，只有顶层 hls/flv；而站点非 tv 那条分支
    // （Me.value=[{hls:detail.hls}]）根本不拼 token —— 官方页面点赛事本来就是黑屏。这里补。
    var nh = liveUrl(det.hls); if (nh !== det.hls) { det.hls = nh; n++; }
    var nf = liveUrl(det.flv); if (nf !== det.flv) { det.flv = nf; n++; }
    arr = det.urls;
    if (Array.isArray(arr)) {
      for (i = 0; i < arr.length; i++) {
        u = arr[i];
        if (!u) continue;
        var uh = liveUrl(u.hls); if (uh !== u.hls) { u.hls = uh; n++; }
        var uf = liveUrl(u.flv); if (uf !== u.flv) { u.flv = uf; n++; }
        if (u.vip !== false) { u.vip = false; n++; }
        if (u.type === 2 && u.hls) best = u;
      }
      if (!best) for (i = 0; i < arr.length; i++) if (arr[i] && arr[i].type === 1 && arr[i].hls) { best = arr[i]; break; }
      if (!best) for (i = 0; i < arr.length; i++) if (arr[i] && arr[i].hls) { best = arr[i]; break; }
      // 补一条 type:0：站点只有 list.length>1 时才把「超清」设成当前档，
      // 单独一条 type:2 会被它掉回 0。
      var hasStd = false;
      for (i = 0; i < arr.length; i++) if (arr[i] && arr[i].type === 0) hasStd = true;
      if (best && !hasStd) {
        arr.push({ type: 0, title: "标清", hls: best.hls, flv: best.flv || "", key: best.key || "", decode: best.decode || "", etype: best.etype || "", streamId: best.streamId || "", vip: false });
        n++;
      }
    }
    if (n) HITS.live++;
    return n;
  }

  // ---------- 播放器 UI 辅助 ----------
  // 移动端点 .rate-list2 会 emit xg-resolution-vip → switchURL(vip_urls[0].url)。
  // 没有 vip_urls 的条目点了会切到 undefined 直接黑屏，所以必须记住这次改写里
  // 到底有没有真的塞进 1080 链接（patchDetail 里写 DET.vipReady）。
  var DET = { vipReady: false, id: "", ultra: "", hi: "", cur: "", userPick: 0, pcAt: 0, swapped: false };

  function pickUltra() {
    if (!getCfg().forceUltra) return 0;
    // PC 没有 .resolution-box（站点把清晰度列表直接绑到组件 state），
    // 移动端是 xgplayer 的 .rate-list（点它 emit xg-resolution-vip → switchURL）。
    var items = document.querySelectorAll(".resolution-box .list,.rate-ui .rate-list,[class*='resolution'] .list,.el-dropdown-menu__item");
    if (!items || !items.length) return 0;
    var i, el, hit = null;
    for (i = 0; i < items.length; i++) {
      el = items[i];
      if (String(el.textContent || "").indexOf("超清") >= 0) { hit = el; break; }
    }
    if (!hit) return 0;
    if (String(hit.className || "").indexOf("active") >= 0) return 0;
    // 只在移动端点菜单：PC 的清晰度在组件 state 里（_e(e)），DOM 点它只会白点。
    // 且只在「真的拿到 1080 链」时才点，已经在放 1080 也不再点（避免黑屏重启流）。
    var p = hit.parentNode, inRate = false, k;
    for (k = 0; k < 3 && p; k++) { if (String(p.className || "").indexOf("rate-ui") >= 0) { inRate = true; break; } p = p.parentNode; }
    if (!inRate) return 0;
    if (!DET.vipReady) return 0;
    var vd = document.querySelector("video");
    var cs = vd && (vd.currentSrc || vd.src) ? String(vd.currentSrc || vd.src) : "";
    if (DET.ultra && cs && cs.indexOf(DET.ultra) >= 0) {
      var dt0 = document.querySelector(".definition-text");
      if (dt0 && String(dt0.textContent || "").indexOf("超清") < 0) dt0.textContent = "超清";
      return 0;
    }
    var dt = document.querySelector(".definition-text");
    if (dt && String(dt.textContent || "").indexOf("超清") >= 0) return 0;
    var now = Date.now();
    if (hit.__ovAt && now - hit.__ovAt < 5000) return 0;
    hit.__ovAt = now;
    try { hit.click(); } catch (e) {
      try { hit.dispatchEvent(new MouseEvent("click", { bubbles: true })); } catch (e2) {}
    }
    HITS.force++;
    updateStats();
    return 1;
  }
  // ---- 清晰度切换（PC 站点这套构建里菜单是死代码，只能自己实现）----
  // url 仍是站点原样的高清(720)，vip_urls[0] 是超清(1080)。进播放页自动切 1080，
  // 右下角给一个徽章显示当前档位，点一下在两档之间来回切。
  var HLS_INST = [];
  var HLS_EV = null;
  var QB = null;
  function qInst(vd) {
    var i, h;
    for (i = HLS_INST.length - 1; i >= 0; i--) {
      h = HLS_INST[i];
      try { if (h && !h.__ovDead && h.media === vd) return h; } catch (e) {}
    }
    return null;
  }
  function switchQ(url, kind) {
    if (!url) return 0;
    var vd = document.querySelector("video");
    if (!vd) return 0;
    var inst = qInst(vd);
    if (!inst) return 0;
    if (String(inst.url || "") === String(url)) { DET.cur = kind; qBadge(); return 0; }
    var t = vd.currentTime || 0, was = !vd.paused;
    var ev = HLS_EV && HLS_EV.MANIFEST_PARSED;
    var once = function () {
      try { if (t > 0) vd.currentTime = t; if (was) { var p = vd.play(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
      try { if (ev) inst.off(ev, once); } catch (e2) {}
    };
    try {
      if (ev) inst.on(ev, once);
      inst.loadSource(url);
    } catch (e3) { return 0; }
    DET.cur = kind;
    DET.pcAt = Date.now();
    HITS.force++;
    updateStats();
    qBadge();
    return 1;
  }
  function pcUltra() {
    if (!getCfg().forceUltra || !DET.vipReady || !DET.ultra) return 0;
    if (!/\.olevod\.com/.test(location.hostname)) return 0;
    if (!isPlayerPage()) return 0;
    var vd = document.querySelector("video");
    if (!vd) return 0;
    var inst = qInst(vd);
    if (!inst) return 0;
    // 换集时站点会自己 loadSource 新地址，这个地址既不是 hi 也不是 ultra，
    // 说明是新的集数 —— 手动选择作废，回到「默认超清」（并清掉节流立刻切）。
    var raw = String(inst.url || "");
    if (raw && DET.hi && DET.ultra && raw !== DET.hi && raw !== DET.ultra) {
      DET.userPick = 0; DET.cur = ""; DET.pcAt = 0;
    }
    if (DET.userPick) return 0;
    if (DET.cur === "ultra") { qBadge(); return 0; }
    var now = Date.now();
    if (DET.pcAt && now - DET.pcAt < 2500) return 0;
    DET.pcAt = now;
    if (String(inst.url || "").indexOf(DET.ultra) >= 0) { DET.cur = "ultra"; qBadge(); return 0; }
    return switchQ(DET.ultra, "ultra");
  }
  function toggleQ() {
    DET.userPick = 1;
    if (DET.cur === "ultra") return switchQ(DET.hi, "hi");
    return switchQ(DET.ultra, "ultra");
  }
  function qBadge() {
    try {
      if (!getCfg().forceUltra || !isPlayerPage() || !DET.vipReady) {
        if (QB && QB.parentNode) QB.parentNode.removeChild(QB);
        return 0;
      }
      var host = document.fullscreenElement || document.body;
      if (!host) return 0;
      if (!QB) {
        QB = document.createElement("div");
        QB.id = "ov-quality";
        QB.style.cssText = "position:fixed;right:12px;bottom:58px;z-index:2147483646;font:600 12px/1 -apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif;color:#fff;background:rgba(20,20,30,.8);padding:8px 11px;border-radius:8px;cursor:pointer;user-select:none;box-shadow:0 2px 10px rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.12);";
        QB.title = "点击切换 高清/超清（当前默认超清）";
        QB.onclick = function (ev) { try { ev && ev.stopPropagation(); } catch (e) {} toggleQ(); };
        host.appendChild(QB);
      } else if (QB.parentNode !== host) {
        // 进/退全屏时容器会换，徽章要跟着搬过去，不然全屏里看不见。
        host.appendChild(QB);
      }
      var lab = DET.cur === "ultra" ? "超清 1080" : (DET.cur === "hi" ? "高清 720" : "切换清晰度");
      if (QB.textContent !== lab) { QB.textContent = lab; QB.style.background = DET.cur === "ultra" ? "rgba(34,90,180,.85)" : "rgba(20,20,30,.8)"; }
      return 1;
    } catch (e) { return 0; }
  }

  function enforceSpeed() {
    var v = parseFloat(lsGet(SPEED_KEY) || "0") || 0;
    if (!v) return;
    var list = document.querySelectorAll("video");
    var i, el;
    for (i = 0; i < list.length; i++) {
      el = list[i];
      if (Math.abs((el.playbackRate || 1) - v) > 0.01) { try { el.playbackRate = v; } catch (e) {} }
    }
  }

  // ---------- 旧版站 olehdtv ----------
  function oldHost() { return String(location.hostname || "").indexOf("olehdtv") >= 0; }
  function oldIdOf(url) {
    var m = /([A-Za-z0-9]{8})\/mp4\//.exec(String(url || ""));
    return m ? m[1] : "";
  }
  function getOldMap(id) {
    try { return JSON.parse(lsGet(OLD_KEY + id) || "{}") || {}; } catch (e) { return {}; }
  }
  function setOldMap(id, m) { lsSet(OLD_KEY + id, JSON.stringify(m)); }
  function prefetchOld(id) {
    if (!id) return;
    var m = getOldMap(id);
    if (m && m.__t && m.__v === 2 && Date.now() - m.__t < 600000) return;
    apiGet("/v1/pub/vod/detail/" + id + "/true").then(function (j) {
      var d = j && j.data ? j.data : {};
      var urls = Array.isArray(d.urls) ? d.urls : [];
      var out = { __t: Date.now(), __v: 2 };
      var i, u, vu, hi;
      for (i = 0; i < urls.length; i++) {
        u = urls[i] || {};
        vu = Array.isArray(u.vip_urls) && u.vip_urls.length ? u.vip_urls[0] : null;
        hi = vu && vu.url ? vu.url : "";
        if (!hi) hi = u.url || "";
        if (!hi) continue;
        if (oldIdOf(u.url)) out[oldIdOf(u.url)] = hi;
        if (oldIdOf(hi)) out["v:" + oldIdOf(hi)] = u.url || "";
        if (u.index) out["#" + u.index] = hi;
      }
      setOldMap(id, out);
      HITS.oldsite++;
      updateStats();
    }).catch(function () {});
  }
  function oldAllMaps() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(OLD_KEY) !== 0) continue;
        try { out.push(JSON.parse(lsGet(k) || "{}") || {}); } catch (e) {}
      }
    } catch (e2) {}
    return out;
  }
  function oldFrameSwap() {
    if (String(location.pathname || "").indexOf("plyr3.html") < 0) return 0;
    var w = window;
    var h = w.hls;
    if (!h || typeof h.loadSource !== "function") return 0;
    var cur = String(h.url || "");
    if (!cur) { try { cur = String((w.MacPlayer && w.MacPlayer.PlayUrl) || ""); } catch (e0) { cur = ""; } }
    if (!cur) { try { cur = String((window.parent && window.parent.MacPlayer && window.parent.MacPlayer.PlayUrl) || ""); } catch (e1) { cur = ""; } }
    if (!cur) { try { cur = String((h.levels && h.levels[0] && h.levels[0].url) || ""); } catch (e2) { cur = ""; } }
    var id = oldIdOf(cur);
    if (!id) return 0;
    if (w.__ovOldHi === id) return 0;
    var maps = oldAllMaps();
    var i, hi = "";
    for (i = 0; i < maps.length; i++) if (typeof maps[i][id] === "string") { hi = maps[i][id]; break; }
    if (!hi) return 0;
    w.__ovOldHi = id;
    try { h.loadSource(hi); } catch (e) {
      try {
        if (typeof w.Hls === "function") {
          var h2 = new w.Hls({ maxBufferLength: 30 });
          w.hls = h2;
          h2.loadSource(hi);
          var v = document.querySelector("video");
          if (v) h2.attachMedia(v);
        }
      } catch (e2) { return 0; }
    }
    HITS.oldsite++;
    updateStats();
    return 1;
  }
  function oldBoot() {
    if (!getCfg().oldsite) return;
    try { if (oldFrameSwap()) return; } catch (e) {}
    if (!oldHost()) return;
    var dm = /\/vod\/detail\/id\/(\d+)\.html/.exec(location.pathname);
    if (dm) { prefetchOld(dm[1]); return; }
    var pm = /\/vod\/play\/id\/(\d+)\//.exec(location.pathname);
    if (pm) { prefetchOld(pm[1]); return; }
  }

  //   TS PID 完全对齐，可逐段互换（等价 hls.js ABR 换档）。
  //   预算：主源 3.5s → 同 URL 重试 3.5s → 720 孪生 3.5s → 主源 10.5s（回源慢时给足时间）。
  var TWIN_KEY = "olevod.vip.twin";
  var TTFB_MS = 3500;   // 主源/孪生首字节预算；hls.js 原生 10s 太长，3.5s 足够覆盖回源
  // 首个请求只等 1.2s：它已经把 CDN 的回源拉起来了（服务端请求折叠），
  // 立刻重试同一 URL 会直接接上在途回源（实测第二次 165ms）。1.2s 比 3.5s 少等 2.3s。
  var HEDGE_MS = 1200;
  // （回源慢的对象第二次请求就命中，所以超时后先同 URL 重试，再换孪生）
  var TWIN = null;

  function dirOf(u) {
    var m = /^(https?:\/\/[^\s]+?\/mp4\/[A-Za-z0-9]+\.mp4\/)/.exec(String(u || ""));
    return m ? m[1] : "";
  }
  function twinMap() {
    if (TWIN) return TWIN;
    TWIN = {};
    try {
      var raw = JSON.parse(ssGet(TWIN_KEY) || "{}"), k;
      for (k in raw) if (typeof raw[k] === "string") TWIN[k] = raw[k];
    } catch (e) { TWIN = {}; }
    return TWIN;
  }
  function rememberTwin(hi, lo) {
    var a = dirOf(hi), b = dirOf(lo);
    if (!a || !b || a === b) return 0;
    var t = twinMap();
    if (t[a] === b) return 0;
    t[a] = b;
    try { ssSet(TWIN_KEY, JSON.stringify(t)); } catch (e) {}
    return 1;
  }
  function twinOf(url) {
    var s = String(url || "");
    if (!/\.(ts|m4s)(\?|$)/i.test(s)) return "";
    var t = twinMap(), k = "", i;
    for (i in t) if (t.hasOwnProperty(i) && i.length > k.length && s.indexOf(i) === 0) k = i;
    return k ? t[k] + s.slice(k.length) : "";
  }

  // 同一个 1080 分片首次首字节超时，60 分钟内再要就直接走孪生，
  // 不用每次都先等 3.5s —— 这正是「拖回去又卡在同一个位置」的根因。
  // 探针实测「死片」重试即恢复（CDN 回源），所以这只记「刚才超时过」，主源始终在 plan 尾部兜底。
  var DEAD_KEY = "olevod.vip.dead";
  var DEAD = null, DEAD_TTL = 3600000, DEAD_MAX = 400;
  function deadMap() {
    if (DEAD) return DEAD;
    DEAD = {};
    try {
      var raw = JSON.parse(ssGet(DEAD_KEY) || "{}"), k, now = Date.now();
      for (k in raw) if (raw.hasOwnProperty(k) && typeof raw[k] === "number" && raw[k] > now) DEAD[k] = raw[k];
    } catch (e) { DEAD = {}; }
    return DEAD;
  }
  function deadSave() {
    try {
      var t = deadMap(), now = Date.now(), ks = [], k, i;
      for (k in t) if (t.hasOwnProperty(k)) { if (t[k] <= now) delete t[k]; else ks.push(k); }
      if (ks.length > DEAD_MAX) { ks.sort(function (a, b) { return t[a] - t[b]; }); for (i = 0; i < ks.length - DEAD_MAX; i++) delete t[ks[i]]; }
      ssSet(DEAD_KEY, JSON.stringify(t));
    } catch (e) {}
  }
  function markDead(u) { if (!u) return; var t = deadMap(); t[String(u)] = Date.now() + DEAD_TTL; deadSave(); }
  function isDead(u) { var t = deadMap(); return !!(u && t[String(u)] > Date.now()); }

  // CDN 回源是按对象、瞬时的：探针里 4 个「死段」重试全部 165ms 恢复，
  // 所以不存在「整个目录现在不通」的持续状态。目录健康只做弱信号：
  // 20 秒内连续 3 片首字节超时才短暂跳过主源，任何一次主源成功立刻复位；
  // 每 15 片放一次主源快探，活着就立刻回去。
  var DIR_KEY = "olevod.vip.dirhealth";
  var DIR = null;
  function dirMap() {
    if (DIR) return DIR;
    DIR = {};
    try {
      var raw = JSON.parse(ssGet(DIR_KEY) || "{}"), k;
      for (k in raw) if (raw.hasOwnProperty(k) && raw[k] && typeof raw[k] === "object") DIR[k] = raw[k];
    } catch (e) { DIR = {}; }
    return DIR;
  }
  function dirSave() { try { ssSet(DIR_KEY, JSON.stringify(dirMap())); } catch (e) {} }
  function dirGet(u) {
    var d = dirOf(u);
    if (!d) return null;
    var m = dirMap();
    if (!m[d]) m[d] = { fail: 0, ok: 0, skip: 0, n: 0 };
    return m[d];
  }
  function dirOnFail(u) {
    var s = dirGet(u);
    if (!s) return;
    var now = Date.now();
    // 只统计最近 20 秒内的连续超时：CDN 回源是瞬时的，老账不算
    if (s.ts && now - s.ts > 20000) s.fail = 0;
    s.ts = now;
    s.fail++; s.n++;
    if (s.fail >= 3 && !s.skip) s.skip = 1;
    dirSave();
  }
  function dirOnOk(u) {
    var s = dirGet(u);
    if (!s) return;
    s.ok++; s.fail = 0; s.ts = 0; s.n++;
    if (s.skip) s.skip = 0;
    dirSave();
  }
  // true = 这次应该跳过主源，直接请求孪生
  function dirSkipMain(u) {
    var s = dirGet(u);
    if (!s || !s.skip) return false;
    s.n++;
    if (s.n % 15 === 0) { dirSave(); return false; }   // 每 15 片放一次主源快探
    dirSave();
    return true;
  }

  // hls.js 的 loader 契约：constructor(config) / load(context, config, callbacks) /
  // abort() / destroy() / stats / context。这里包一层，只改「首字节预算」和「换源」。
  function makeTwinLoader(Base) {
    if (typeof Base !== "function") return Base;
    function Twin(cfg) {
      try { Base.call(this, cfg); } catch (e) {}
      this.__ovGen = 0;
      this.__ovCur = null;
      this.stats = (Base.prototype && Base.prototype.stats) || {};
    }
    Twin.prototype = Object.create(Base.prototype || {});
    Twin.prototype.constructor = Twin;

    Twin.prototype.load = function (ctx, cfg, cbs) {
      var self = this;
      var gen = ++self.__ovGen;
      var twin = twinOf(ctx && ctx.url);
      // 死片表命中（这一片刚在 10 分钟内死过）或目录健康判定「这目录现在不通」→ 直接走孪生，
      // 不再拿 3.5s 去撞已知慢对象。两者都只是顺序调整，主源永远仍在 plan 里当兜底。
      var dead = isDead(ctx && ctx.url) || (!!twin && dirSkipMain(ctx && ctx.url));
      // 首字节超时 → 先同 URL 立刻再要一次（CDN 回源中，第二次多半已就绪），
      // 仍不回才换 720 孪生，最后再回主源给足 10.5s。
      var plan = dead ? [twin, ctx.url] : [ctx.url, ctx.url, twin, ctx.url];
      var budget = dead ? [TTFB_MS, TTFB_MS * 3] : [HEDGE_MS, TTFB_MS, TTFB_MS, TTFB_MS * 3];
      var step = 0, tok = null, over = false, timer = null, started = false, lastKind = "timeout", lastArgs = [];
      var url0 = ctx && ctx.url;
      var curUrl = url0;

      self.config = cfg;
      self.context = ctx;
      self.callbacks = cbs;

      // 没有孪生可换（playlist / key / 720 分片 / 未登记的目录）→ 完全放行：
      // 不加任何首字节预算，重试节奏原样交给 hls.js（默认 10s TTFB）。
      // 只有「真的能换源」的请求才用 3.5s 快判，避免把慢但活着的请求提前掐死。
      if (!twin) {
        var only = null;
        try { only = new Base(cfg); } catch (e5) { only = null; }
        if (!only) {
          if (cbs && cbs.onError) { try { cbs.onError({ code: 0, text: "loader" }, ctx, null, {}); } catch (e6) {} }
          return;
        }
        self.__ovCur = only;
        try { self.stats = only.stats; } catch (e7) {}
        // hls.js 的 LoaderCallbacks 里只有 onSuccess/onError 是必填，其余可选；
        // 但底层 loader 可能无脑调 onProgress，统一补齐成空函数。
        var pass = {
          onSuccess: function (r, s, c, n) { if (cbs && cbs.onSuccess) { try { cbs.onSuccess(r, s, c, n); } catch (e) {} } },
          onError: function (e, c, n, s) { if (cbs && cbs.onError) { try { cbs.onError(e, c, n, s); } catch (e2) {} } },
          onProgress: function (s, c, d, n) { if (cbs && cbs.onProgress) { try { cbs.onProgress(s, c, d, n); } catch (e3) {} } },
          onTimeout: function (s, c, l) { if (cbs && cbs.onTimeout) { try { cbs.onTimeout(s, c, l); } catch (e4) {} } },
          onAbort: function (s, c, n) { if (cbs && cbs.onAbort) { try { cbs.onAbort(s, c, n); } catch (e5b) {} } }
        };
        try { only.load(ctx, cfg, pass); } catch (e8) {
          if (cbs && cbs.onError) { try { cbs.onError({ code: 0, text: "load" }, ctx, null, {}); } catch (e9) {} }
        }
        return;
      }

      function kill() { if (timer) { clearTimeout(timer); timer = null; } }
      function end() { over = true; kill(); tok = null; }

      function fail(kind, a, b, c, d) {
        if (over || gen !== self.__ovGen) return;
        kill();
        tok = null;
        lastKind = kind;
        lastArgs = [a, b, c, d];
        try { if (self.__ovCur && self.__ovCur.abort) self.__ovCur.abort(); } catch (e) {}
        // 主源（1080）超时/报错 → 记进死片表，之后同一分片直接走孪生
        if (curUrl !== twin && (kind === "timeout" || kind === "error")) {
          // 只有「主源自己没回来」才记：死片表 + 目录健康各加一笔，孪生失败不记
          markDead(curUrl);
          try { dirOnFail(curUrl); } catch (e0) {}
        }
        step++;
        if (step < plan.length) { next(); return; }
        end();
        HITS.stall++;
        updateStats();
        try {
          if (kind === "error" && cbs.onError) cbs.onError(a, b, c, d);
          else if (kind === "abort" && cbs.onAbort) cbs.onAbort(a, b, c, d);
          else if (cbs.onTimeout) cbs.onTimeout(a, b, c);
        } catch (e2) {}
      }

      function next() {
        if (over || gen !== self.__ovGen) return;
        kill();
        var myTok = tok = {};
        started = false;
        var url = plan[step], cur;
        curUrl = url;
        try { cur = new Base(cfg); } catch (e) { fail("error", { code: 0, text: "loader" }, ctx, null, {}); return; }
        self.__ovCur = cur;
        try { self.stats = cur.stats; } catch (e3) {}
        var c2 = {}, k;
        for (k in ctx) c2[k] = ctx[k];
        c2.url = url;
        timer = setTimeout(function () {
          timer = null;
          if (over || started || myTok !== tok) return;
          fail("timeout", {}, ctx, null);
        }, budget[step] || TTFB_MS);
        try {
          cur.load(c2, cfg, {
            onSuccess: function (r, s, c, n) {
              if (over || myTok !== tok) return;
              // 死片捷径下 step 可能为 0，判「这次是不是从孪生源拿到的」只看 url
              var usedTwin = url === twin;
              end();
              // 主源真的回来了 → 目录健康复位，下一片照旧先试 1080
              if (!usedTwin) { try { dirOnOk(ctx && ctx.url); } catch (e0) {} }
              if (usedTwin) { HITS.twin++; updateStats(); }
              try { cbs.onSuccess(r, s, c, n); } catch (e1) {}
            },
            onProgress: function (s, c, d, n) {
              if (over || myTok !== tok) return;
              if (!started) { started = true; kill(); }
              if (cbs.onProgress) { try { cbs.onProgress(s, c, d, n); } catch (e1) {} }
            },
            onError: function (e, c, n, s) { if (over || myTok !== tok) return; fail("error", e, c, n, s); },
            onTimeout: function (s, c, l) { if (over || myTok !== tok) return; fail("timeout", s, c, l); },
            onAbort: function (s, c, n) { if (over || myTok !== tok) return; fail("abort", s, c, n); }
          });
        } catch (e4) { fail("error", { code: 0, text: "load" }, ctx, null, {}); }
      }
      next();
    };
    Twin.prototype.abort = function () {
      this.__ovGen++;
      try { if (this.__ovCur && this.__ovCur.abort) this.__ovCur.abort(); } catch (e) {}
    };
    Twin.prototype.destroy = function () {
      this.__ovGen++;
      try { if (this.__ovCur && this.__ovCur.destroy) this.__ovCur.destroy(); } catch (e) {}
    };
    return Twin;
  }

  function wrapHls(Real) {
    if (typeof Real !== "function" || Real.__ovWrapped) return Real;
    var W = function (cfg) {
      var c = cfg || {}, k;
      try {
        if (getCfg().twin) {
          var base = c.fLoader || c.loader || (Real.DefaultConfig && Real.DefaultConfig.loader);
          if (typeof base === "function") {
            var c2 = {};
            for (k in c) c2[k] = c[k];
            c2.fLoader = makeTwinLoader(base);
            c = c2;
          }
        }
      } catch (e) {}
      var inst = new Real(c);
      try { var cf = getCfg(); if (cf.twin || cf.down) twinWatch(inst, Real.Events); } catch (e10) {}
      try {
        HLS_EV = Real.Events || HLS_EV;
        HLS_INST.push(inst); if (HLS_INST.length > 6) HLS_INST.shift();
        var d0 = inst.destroy;
        inst.destroy = function () { this.__ovDead = 1; return d0.apply(this, arguments); };
      } catch (e11) {}
      return inst;
    };
    var st = ["isSupported", "Events", "ErrorTypes", "ErrorDetails", "DefaultConfig", "version"], i;
    for (i = 0; i < st.length; i++) { try { W[st[i]] = Real[st[i]]; } catch (e) {} }
    W.prototype = Real.prototype;
    W.__ovWrapped = 1;
    W.__ovReal = Real;
    return W;
  }
  // 卡顿自愈：孪生兜底只解决「分片拿不到」，解决不了「拿得到但缓冲跟不上」。
  // 60 秒内累计 3 次 bufferStalledError（或同时出现 bufferFullError）→ 主动降一档，
  // 让 ABR 从 1080 退到 720 后靠孪生继续跑；降满两次就不再动，交给用户手动选。
  function twinWatch(inst, ev) {
    if (!inst || typeof inst.on !== "function") return;
    if (!ev) ev = (typeof window !== "undefined" && window.Hls && window.Hls.Events) || null;
    if (!ev || !ev.ERROR) return;
    var stalled = 0, first = 0, demoted = 0, timer = null;
    function down(reason) {
      if (demoted >= 2 || !getCfg().down) return;
      var lv = inst.currentLevel;
      if (typeof lv !== "number" || lv < 0) lv = inst.autoLevelEnabled ? 1 : 0;
      if (lv <= 0) return;
      demoted++;
      HITS.down++;
      try { inst.currentLevel = lv - 1; } catch (e) {}
      try { log("卡顿降档", reason, "→", lv - 1); } catch (e) {}
      updateStats();
    }
    try {
      inst.on(ev.ERROR, function (_e, d) {
        if (!d) return;
        if (d.details === "bufferStalledError") {
          var now = Date.now();
          if (!first || now - first > 60000) { first = now; stalled = 0; }
          stalled++;
          if (stalled >= 3) { stalled = 0; first = 0; down("stalled"); }
        } else if (d.details === "bufferFullError") {
          if (timer) return;
          timer = setTimeout(function () { timer = null; down("full"); }, 2000);
        }
      });
    } catch (e) {}
  }

  // 站点是 UMD：(globalThis).Hls=i()，所以在 document-start 用 setter 拦住这次赋值
  function hookHls() {
    try {
      var d = Object.getOwnPropertyDescriptor(window, "Hls");
      if (d && d.get && d.get.__ovHook) return 0;
      var state = { real: (d && typeof d.value !== "undefined") ? d.value : null };
      var cache = null;
      var getter = function () {
        if (!state.real) return state.real;
        if (!cache || cache.__ovReal !== state.real) { try { cache = wrapHls(state.real); } catch (e) { cache = state.real; } }
        return cache;
      };
      getter.__ovHook = 1;
      Object.defineProperty(window, "Hls", {
        configurable: true,
        enumerable: true,
        get: getter,
        set: function (v) { state.real = v; cache = null; }
      });
      HITS.hook++;
      return 1;
    } catch (e) { return 0; }
  }

  // ---------- 站点状态（pinia）修补 ----------
  function getPinia() {
    // PC 挂在 #app，移动端 `app.mount("#root",!1)` —— 只认 #app 会让手机版永远拿不到 store
    var sel = ["#app", "#root", "#__nuxt", "body > div"], i, el, vm, gp;
    for (i = 0; i < sel.length; i++) {
      el = document.querySelector(sel[i]);
      if (!el) continue;
      vm = el.__vue_app__;
      gp = vm && vm.config && vm.config.globalProperties;
      if (gp && gp.$pinia) return gp.$pinia;
    }
    return null;
  }
  function patchStore(p) {
    var pinia = p || getPinia();
    var st = pinia && pinia._s ? pinia._s.get("user") : null;
    if (!st) return 0;
    if (!st.__ovLogout && typeof st.LoginOut === "function") {
      st.__ovLogout = st.LoginOut;
      st.LoginOut = function () { return false; };
    }
    if (!st.__ovDlg) {
      st.__ovDlg = 1;
      var dk = ["setUserDlg", "setVipDlg"], di;
      for (di = 0; di < dk.length; di++) {
        if (typeof st[dk[di]] === "function") st[dk[di]] = function () { quietLogin(); return false; };
      }
    }
    var n = patchFlags(st.indexData);
    if (!st.userInfo || !st.userInfo.userId) {
      st.userInfo = { userId: 1, userName: "vip", userNickName: "vip", groupId: 3, userPortrait: "" };
      n++;
    }
    try { if (st.isVip !== true) st.isVip = true; } catch (e) {}
    return n;
  }

  // ---------- 网络钩子 ----------
  function rewrite(text, url) {
    if (!isTarget(url)) return text;
    if (String(url || "").indexOf("__ovraw=1") >= 0) return text;
    var j = null;
    try { j = JSON.parse(text); } catch (e) { return text; }
    if (!j || typeof j !== "object") return text;
    if (typeof j.code === "number" && (j.code === 13 || j.code === 14 || j.code === 16)) {
      j.code = 0;
      j.msg = "ok";
      HITS.noauth = (HITS.noauth || 0) + 1;
      try { return JSON.stringify(j); } catch (e) { return text; }
    }
    var n = 0;
    if (isAnchor(url)) n += patchAnchor(j);
    if (isVodDetail(url)) n += patchDetail(j);
    if (isIndex(url)) n += patchIndex(j);
    if (isLiveInfo(url)) n += patchLive(j);
    if (!n) return text;
    HITS.hook++;
    updateStats();
    try { return JSON.stringify(j); } catch (e) { return text; }
  }
  function rewriteAsync(text, url) {
    if (!isVodDetail(url) || !getCfg().ext) return Promise.resolve(rewrite(text, url));
    if (String(url || "").indexOf("__ovraw=1") >= 0) return Promise.resolve(text);
    var id = detailId(url);
    if (!id || extCacheGet(id)) return Promise.resolve(rewrite(text, url));
    // 非播放页（详情/列表/搜索）：后台预热，响应立刻放行，绝不扣住页面
    if (!isPlayerPage()) {
      try { extPrepare(id, { bg: 1 }); } catch (e0) {}
      return Promise.resolve(rewrite(text, url));
    }
    return extPrepare(id).then(function () { return rewrite(text, url); }, function () { return rewrite(text, url); });
  }

  function hookFetch() {
    if (HOOKED.fetch || typeof fetch !== "function") return;
    var of = window.fetch;
    var f = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var pr = of.apply(this, arguments);
      return pr.then(function (res) {
        if (!isTarget(url)) return res;
        var clone = res.clone();
        return clone.text().then(function (text) {
          return rewriteAsync(text, url).then(function (out) {
            if (out === text) return res;
            return new Response(out, { status: res.status, statusText: res.statusText, headers: res.headers });
          });
        });
      });
    };
    window.fetch = f;
    HOOKED.fetch = true;
  }

  function hookXHR() {
    if (HOOKED.xhr || !window.XMLHttpRequest) return;
    var proto = window.XMLHttpRequest.prototype;
    var oOpen = proto.open;
    var oSend = proto.send;
    var dText = null, dResp = null;
    try { dText = Object.getOwnPropertyDescriptor(proto, "responseText"); } catch (e) { dText = null; }
    try { dResp = Object.getOwnPropertyDescriptor(proto, "response"); } catch (e) { dResp = null; }
    var readText = dText && dText.get ? dText.get : function () { return ""; };
    var readResp = dResp && dResp.get ? dResp.get : function () { return null; };

    function shield(xhr) {
      if (xhr.__ovShield) return;
      xhr.__ovShield = true;
      var cached = null, done = false;
      function compute() {
        if (done) return cached;
        if (xhr.readyState !== 4) return null;
        done = true;
        var out = null, raw = null;
        try { raw = readText.call(xhr); } catch (e) { raw = null; }
        if (typeof raw !== "string" || !raw.length) {
          try {
            var rv = readResp.call(xhr);
            if (typeof rv === "string") raw = rv;
            else if (rv && typeof rv === "object") raw = JSON.stringify(rv);
          } catch (e2) { raw = null; }
        }
        try {
          if (typeof raw === "string" && raw.length) {
            out = rewrite(raw, xhr.__ovUrl);
            if (out === raw) out = null;
          }
        } catch (e3) { out = null; }
        cached = out;
        return out;
      }
      try {
        Object.defineProperty(xhr, "responseText", {
          configurable: true,
          get: function () { var out = compute(); return out === null ? readText.call(xhr) : out; }
        });
      } catch (e) {}
      try {
        Object.defineProperty(xhr, "response", {
          configurable: true,
          get: function () {
            var out = compute();
            if (out === null) return readResp.call(xhr);
            var rt = "";
            try { rt = String(xhr.responseType || ""); } catch (e) { rt = ""; }
            if (rt === "json" || rt === "object") { try { return JSON.parse(out); } catch (e) { return readResp.call(xhr); } }
            return out;
          }
        });
      } catch (e) {}
    }

    // VIP 详情：先解析外部片源，再放行真正的请求，保证播放器一次就拿到位
    function holdDetail(xhr, args) {
      var id = detailId(xhr.__ovUrl);
      if (!id) return false;
      if (extCacheGet(id)) return false;
      var released = false;
      function release() {
        if (released) return;
        released = true;
        try { oSend.apply(xhr, args); } catch (e) {}
      }
      setTimeout(release, 15000);
      // 先花 ~400ms 判「这片子需不需要外源」。免费片/全量已下发就地放行，
      // 不再陪跑 12 个 m3u8 探链——这是首屏黑屏 2.6s 的主因。
      // 判定本身也要有上限：接口卡住时别把首屏扣满 15 秒，1.2 秒判不出来就先放行。
      var decided = false;
      function decide(need) {
        if (decided) return;
        decided = true;
        if (!need) { release(); return; }
        extPrepare(id).then(release, release);
      }
      setTimeout(function () { decide(false); }, 1200);
      try {
        holdDecision(id).then(decide, function () { decide(false); });
      } catch (e) { decide(false); }
      return true;
    }

    proto.open = function (m, u) {
      this.__ovUrl = String(u || "");
      return oOpen.apply(this, arguments);
    };
    proto.send = function () {
      var self = this;
      if (isTarget(self.__ovUrl)) shield(self);
      if (isVodDetail(self.__ovUrl) && getCfg().ext && self.__ovUrl.indexOf("__ovraw=1") < 0 && !self.__ovHeld) {
        self.__ovHeld = true;
        if (isPlayerPage()) {
          if (holdDetail(self, arguments)) return;
        } else {
          // 详情页只预热不拦截：详情页黑屏的根因就是这里以前无条件 holdDetail
          try { extPrepare(detailId(self.__ovUrl), { bg: 1 }); } catch (e0) {}
        }
      }
      return oSend.apply(this, arguments);
    };
    HOOKED.xhr = true;
  }

  function hookSpeedClick() {
    if (window.__ovSpeedHooked) return;
    window.__ovSpeedHooked = true;
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      var s = t && t.textContent ? String(t.textContent).trim() : "";
      if (!/^(0\.75|1\.0|1.25|1.5|2.0|3.0)x$/.test(s)) return;
      var v = parseFloat(s);
      lsSet(SPEED_KEY, String(v));
      setTimeout(enforceSpeed, 0);
      setTimeout(enforceSpeed, 300);
      setTimeout(enforceSpeed, 1200);
    }, true);
  }

  // ---------- 去水印 / 免登录打扰 ----------
  var QUIET = { until: 0, login: 0, msg: 0, wm: 0, pauseSkip: 0 };
  var LOGIN_TXT = /立即登录|请先登录|请登录|密码登录|验证码登录|注册账号/;

  function quietLogin() { QUIET.until = Date.now() + 2000; QUIET.login++; }
  function stillQuiet() { return Date.now() < QUIET.until; }

  // 站点在点清晰度/弹幕时先 setUserDlg(true) 再 pause()，把这两步都按住，画面就不会被弹窗打断
  function hookPauseOnce() {
    if (QUIET.pauseHooked) return;
    QUIET.pauseHooked = 1;
    try {
      var proto = window.HTMLMediaElement && window.HTMLMediaElement.prototype;
      var op = proto && proto.pause;
      if (!op) return;
      proto.pause = function () {
        if (stillQuiet()) { QUIET.pauseSkip++; return; }
        return op.apply(this, arguments);
      };
    } catch (e) {}
  }

  // 直播用 jessibuca-pro 的 canvas 水印，VOD 用 plyr + 原生 video，水印只可能来自这两条路
  function jessNoop() {
    var names = ["Jessibuca", "JbPro", "JessibucaPro"], i, C;
    for (i = 0; i < names.length; i++) {
      C = window[names[i]];
      if (!C || !C.prototype) continue;
      if (typeof C.prototype.updateWatermark === "function" && !C.prototype.__ovWm) {
        C.prototype.__ovWm = 1;
        C.prototype.updateWatermark = function () {};
      }
      if (typeof C.prototype.removeWatermark === "function") C.prototype.removeWatermark = function () {};
    }
  }

  function ensureWmCss(on) {
    var tag = document.getElementById("ov-wm-css");
    if (!on) { if (tag && tag.parentNode) tag.parentNode.removeChild(tag); return; }
    if (tag || !document.head) return;
    var st = document.createElement("style");
    st.id = "ov-wm-css";
    st.textContent = ".van-watermark,[id^='JbPro_'],.pc-mask.vip-mask,.pc-mask.ads-mask,#vodTitle,.plyr__livename,"
      + "#loading-box,#adtime,#adsnum,#adsMaskBox,.ads-mask-box,.app-vod-box-ads,#appVodBoxAds,.app-vod-box-vip,"
      + ".ima-ad-container,.videoAdUi,#ad-container,.plyr__ads,.plyr__ad-container,.vjs-ad-container{display:none!important}";
    document.head.appendChild(st);
  }

  function applyCrop(on) {
    var tag = document.getElementById("ov-crop-css");
    if (!on) { if (tag && tag.parentNode) tag.parentNode.removeChild(tag); return; }
    if (tag || !document.head) return;
    var st = document.createElement("style");
    st.id = "ov-crop-css";
    st.textContent = ".pc-player-container .container{overflow:hidden!important}.pc-player-container video#player{transform:scale(1.09);transform-origin:50% 50%}";
    document.head.appendChild(st);
  }

  function sweepWatermark() {
    var arr = document.querySelectorAll("[id^='JbPro_'],[class*='watermark'],[class*='Watermark'],.van-watermark,.pc-mask.vip-mask,.pc-mask.ads-mask");
    var i, el;
    for (i = 0; i < arr.length; i++) {
      el = arr[i];
      if (el && el.style && el.style.display !== "none") { el.style.display = "none"; QUIET.wm++; }
    }
    try { jessNoop(); } catch (e) {}
  }

  function sweepLogin() {
    var arr = document.querySelectorAll(".el-message"), i, el, txt;
    for (i = 0; i < arr.length; i++) {
      el = arr[i];
      txt = el.textContent || "";
      if (LOGIN_TXT.test(txt) || /开通\s*VIP/.test(txt)) {
        QUIET.msg++;
        quietLogin();
        try { if (el.parentNode) el.parentNode.removeChild(el); } catch (e) {}
      }
    }
    arr = document.querySelectorAll(".el-overlay,.dialog-container,.van-popup,.el-dialog");
    for (i = 0; i < arr.length; i++) {
      el = arr[i];
      if (el.__ovMuted || el.style.display === "none") continue;
      txt = el.textContent || "";
      if (LOGIN_TXT.test(txt)) { el.__ovMuted = 1; try { el.style.display = "none"; } catch (e) {} quietLogin(); }
    }
  }

  // ---------- 去广告 ----------
  // PC 的广告位全部来自 /v1/pub/index/anchor/check/pc/e 与 /pc/d：
  //   E21 播放暂停 → ladyoffices.com/tag23（被整块 appendChild 进 .plyr__video-wrapper）
  //   D1 详情页_B1L(ladyoffices) / D2 详情页_B1R(m8hy.com)
  //   E2 t.me/s7yl、E3 153.43.208.186:65034、E4 trackercompass.com
  // 移动端的广告是移动 HTML 内联的 #loading-box + initAds()（static.olelive.com/daa…js），
  // 5 秒倒计时贴图；免广告条件本来就是 groupId==3，直接按住 initAds 即可。
  var AD_HOST = /ladyoffices\.com|m8hy\.com|trackercompass\.com|aniview\.com|googlesyndication|doubleclick\.net|imasdk|\/tag23\/|\/s7yl|153\.43\.208\.186/i;

  // 广告脚本自己会在 window.onload 里调 initAds()。用 defineProperty 挡不住
  // 「函数声明覆盖可配置属性」这条规则，所以每秒重新压一次：谁把它写回来就再盖掉。
  function adSeal() {
    var ks = ["initAds", "onAdsHide"], i, fn;
    for (i = 0; i < ks.length; i++) {
      try {
        fn = window[ks[i]];
        if (typeof fn === "function" && !fn.__ovNoop) {
          var nop = function () {};
          nop.__ovNoop = 1;
          window[ks[i]] = nop;
        }
      } catch (e) {}
    }
  }

  function adHide(el) {
    var p = el, i, tag, id, cn;
    for (i = 0; i < 5 && p; i++) {
      tag = String(p.tagName || "");
      id = String(p.id || "");
      cn = String((p.className && p.className.baseVal !== undefined) ? p.className.baseVal : (p.className || ""));
      if (/adsMaskBox|ads-mask|appVodBoxAds|app-vod-box-ads|loading-box|ad-container|videoAdUi|ima-ad/i.test(id + " " + cn) || tag === "A") {
        try { if (p.style.display !== "none") { p.style.display = "none"; HITS.ad++; } } catch (e) {}
        return;
      }
      p = p.parentNode;
    }
    try { if (el.style.display !== "none") { el.style.display = "none"; HITS.ad++; } } catch (e) {}
  }

  function sweepAds() {
    adSeal();
    var arr, i, el, v;
    try { arr = document.querySelectorAll("a[href],img[src],iframe[src]"); } catch (e) { arr = []; }
    for (i = 0; i < arr.length; i++) {
      el = arr[i];
      v = el.getAttribute("href") || el.getAttribute("src") || "";
      if (!v || !AD_HOST.test(v)) continue;
      adHide(el);
    }
    var ids = ["adsMaskBox", "loading-box", "appVodBoxAds", "adtime"], j;
    for (j = 0; j < ids.length; j++) {
      el = document.getElementById(ids[j]);
      if (el && el.style.display !== "none") { try { el.style.display = "none"; HITS.ad++; } catch (e) {} }
    }
  }

  function quietBoot() {
    var cfg = getCfg();
    try { ensureWmCss(!!cfg.nowm); } catch (e) {}
    try { applyCrop(!!cfg.crop); } catch (e) {}
    if (cfg.nowm) { try { sweepWatermark(); } catch (e) {} }
    if (cfg.nologin) { try { sweepLogin(); } catch (e) {} }
    if (cfg.noad) { try { sweepAds(); } catch (e) {} }
  }

  // ---------- 面板 ----------
  function statsText() {
    return "拦截 " + HITS.hook + " · 外源 " + HITS.ext + " · 补址 " + HITS.hit + " · 超清 " + HITS.ultra + " · 自检 " + HITS.scan + " · 直播 " + HITS.live + (QUIET.wm ? " · 去水印 " + QUIET.wm : "") + (QUIET.login ? " · 免登录 " + QUIET.login : "") + (HITS.ad ? " · 去广告 " + HITS.ad : "") + (HITS.twin ? " · 孪生 " + HITS.twin : "") + (HITS.down ? " · 自动降档 " + HITS.down : "") + (HITS.stall ? " · 断片 " + HITS.stall : "") + (HITS.narr ? " · 解说兜底 " + HITS.narr : "") + (HITS.guessOk ? " · 推演补链 " + HITS.guessOk : "") + (HITS.miss ? " · 未命中 " + HITS.miss : "") + (HITS.force ? " · 切超清 " + HITS.force : "") + (HITS.oldsite ? " · 旧站 " + HITS.oldsite : "") + (HITS.noauth ? " · 免授权 " + HITS.noauth : "");
  }
  function updateStats() {
    try {
      var st = document.getElementById("ov-stats");
      if (st) st.textContent = statsText();
    } catch (e) {}
  }

  var PANEL = null;
  function buildPanel() {
    if (PANEL) return PANEL;
    var box = document.createElement("div");
    box.id = "ov-panel";
    box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;font:12px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Microsoft YaHei,sans-serif;color:#fff;";
    var pill = document.createElement("div");
    pill.id = "ov-pill";
    pill.textContent = "OV";
    pill.title = "欧乐增强 v" + VERSION;
    pill.style.cssText = "width:36px;height:36px;border-radius:50%;background:rgba(20,20,30,.78);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;letter-spacing:.5px;cursor:pointer;user-select:none;box-shadow:0 2px 10px rgba(0,0,0,.35);";
    box.appendChild(pill);
    var card = document.createElement("div");
    card.id = "ov-card";
    card.style.cssText = "display:none;position:absolute;right:0;bottom:44px;width:240px;padding:10px 12px;border-radius:10px;background:rgba(20,20,30,.92);box-shadow:0 6px 24px rgba(0,0,0,.4);";
    box.appendChild(card);
    var title = document.createElement("div");
    title.textContent = "欧乐增强 v" + VERSION;
    title.style.cssText = "font-size:12px;font-weight:600;margin-bottom:6px;opacity:.9;";
    card.appendChild(title);
    var stats = document.createElement("div");
    stats.id = "ov-stats";
    stats.style.cssText = "font-size:11px;opacity:.6;margin-bottom:6px;word-break:break-all;";
    card.appendChild(stats);

    function addLine(label, key) {
      var wrap = document.createElement("div");
      wrap.style.cssText = "display:flex;align-items:center;gap:8px;margin:5px 0;cursor:pointer;user-select:none;";
      // 站点 CSS 会把原生 input 隐藏或重置样式，勾选框根本显示不出来（用户截图里全是光秃秃的文字行）。
      // 改用纯 span 自绘开关：不依赖任何表单控件，站点样式碰不到它。
      var tg = document.createElement("span");
      var knob = document.createElement("span");
      function paint() {
        var on = !!getCfg()[key];
        tg.style.cssText = "flex:0 0 auto;width:26px;height:14px;border-radius:7px;position:relative;display:inline-block;background:" + (on ? "#4ade80" : "#666") + ";transition:background .15s;";
        knob.style.cssText = "position:absolute;top:2px;left:" + (on ? "14px" : "2px") + ";width:10px;height:10px;border-radius:50%;background:#fff;";
      }
      paint();
      tg.appendChild(knob);
      wrap.appendChild(tg);
      var lb = document.createElement("span");
      lb.textContent = label;
      lb.style.cssText = "font-size:12px;opacity:.85;";
      wrap.appendChild(lb);
      wrap.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setCfg(key, !getCfg()[key]);
        paint();
      });
      card.appendChild(wrap);
    }

    addLine("外部源解锁 VIP", "ext");
    addLine("超清优先", "ultra");
    addLine("进页默认超清 + 右下角切换", "forceUltra");
    addLine("卡住自动换720源", "twin");
    addLine("卡顿自动降档", "down");
    addLine("直播解锁", "live");
    addLine("倍速解锁", "speed");
    addLine("旧版站换源", "oldsite");
    addLine("去水印/遮罩", "nowm");
    addLine("不弹登录窗", "nologin");
    addLine("裁边去角标", "crop");
    addLine("去掉播放器广告", "noad");
    addLine("短剧推演补链", "guess");

    var act = document.createElement("div");
    act.textContent = "重新解析本片";
    act.style.cssText = "font-size:11px;opacity:.8;margin-top:6px;cursor:pointer;text-decoration:underline;";
    act.addEventListener("click", function () {
      var pm = /(?:player\/vod\/\d+-)(\d+)/.exec(location.pathname) || /\/details-\d+-(\d+)\.html/.exec(location.pathname);
      if (pm) { try { localStorage.removeItem(EXT_KEY + pm[1]); } catch (e) {} }
      try { location.reload(); } catch (e) {}
    });
    card.appendChild(act);

    var close = document.createElement("div");
    close.textContent = "收起";
    close.style.cssText = "font-size:11px;opacity:.6;text-align:right;margin-top:4px;cursor:pointer;";
    close.addEventListener("click", function () { card.style.display = "none"; });
    card.appendChild(close);
    pill.addEventListener("click", function (ev) { ev.stopPropagation(); card.style.display = card.style.display === "none" ? "block" : "none"; });
    return box;
  }
  function panel() {
    if (!getCfg().panel) {
      if (PANEL && PANEL.parentNode) PANEL.parentNode.removeChild(PANEL);
      return;
    }
    if (!document.body) return;
    if (!PANEL) PANEL = buildPanel();
    if (!PANEL.parentNode) document.body.appendChild(PANEL);
    updateStats();
  }

  function warm() {
    var path = String(location.pathname || "");
    var pm = /player\/vod\/\d+-(\d+)-/.exec(path) || /\/details-\d+-(\d+)\.html/.exec(path) || /vod\/detail\/(\d+)/.exec(path) || /player\/vod\/(\d+)/.exec(path);
    if (!pm || !getCfg().ext) return;
    // 详情页只预热（不阻塞、不全量自检），播放页才走完整解析
    try { extPrepare(pm[1], isPlayerPage() ? null : { bg: 1 }); } catch (e) {}
  }

  function boot() {
    try { hookFetch(); hookXHR(); } catch (e) {}
    try { hookHls(); } catch (e) {}
    try { hookSpeedClick(); } catch (e) {}
    try { patchStore(); } catch (e) {}
    try { hookPauseOnce(); } catch (e) {}
    try { quietBoot(); } catch (e) {}
    try { enforceSpeed(); } catch (e) {}
    try { pickUltra(); } catch (e) {}
    try { pcUltra(); } catch (e) {}
    try { qBadge(); } catch (e) {}
    try { oldBoot(); } catch (e) {}
    try { panel(); } catch (e) {}
    if (!boot.__warm) { boot.__warm = 1; try { warm(); } catch (e) {} }
  }

  try { seedLogin(); } catch (e) {}
  try { hookHls(); } catch (e) {}
  window.__ovVersion = VERSION;
  window.__ovHits = HITS;
  window.__ovSign = signVv;
  window.__ovMd5 = md5;
  window.__ovDbg = { resolve: extResolve, prepare: extPrepare, apply: applyExt, cache: extCacheGet, patch: patchDetail, rewrite: rewrite, scan: scanSite, probe: probeUrl, ask: askSources, pick: pickCands, quiet: QUIET, sweep: quietBoot, guess: guessSlice, clip: clipOf, ultra: pickUltra, pcUltra: pcUltra, toggleQ: toggleQ, qBadge: qBadge, hlsInst: HLS_INST, det: DET, twin: twinOf, twmap: twinMap, dead: deadMap, isDead: isDead, ttfb: TTFB_MS, mkLoader: makeTwinLoader, wrap: wrapHls, hookHls: hookHls, err: function () { return LASTERR; } };
  boot();
  setInterval(boot, 400);
  setInterval(function () { try { enforceSpeed(); } catch (e) {} }, 500);
  setInterval(function () { try { patchStore(); } catch (e) {} }, 1500);
  setInterval(function () { try { panel(); } catch (e) {} }, 2000);
  setInterval(function () { try { quietBoot(); } catch (e) {} }, 1000);
})();
