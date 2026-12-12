// ==UserScript==
// @name         金牌影院 1080P 解锁 + 全站去广告
// @namespace    https://www.jzzxtz.com/
// @version      1.2.0
// @description  免登录直取最高画质（1080P/蓝光）；清掉首页轮转体育推广位、暂停广告、贴片广告、第三方统计与会员弹层
// @author       Little Code Sauce
// @match        *://*.jzzxtz.com/*
// @icon         https://www.jzzxtz.com/favicon.ico
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @downloadURL  https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/jzzx-vip.user.js
// @updateURL    https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/jzzx-vip.user.js
// ==/UserScript==

(function () {
  "use strict";

  var VERSION = "1.2.0";
  var W = typeof unsafeWindow !== "undefined" && unsafeWindow ? unsafeWindow : window;
  if (W.__JZX_VIP__ && W.__JZX_VIP__.version === VERSION) return;

  /* ==================================================================
   *  一、配置
   * ================================================================== */
  var CFG_KEY = "jzx:cfg2";
  var DEFAULT_CFG = {
    unlock: true,
    fakeLogin: true,
    killAds: true,
    killHomeAds: true,
    killPauseAd: true,
    blockNet: true,
    hideVip: true,
    hideSports: false
  };

  /* [键, 标题, 说明] —— 顺序即面板顺序 */
  var LABELS = [
    ["unlock", "解锁最高画质", "抹掉 needLogin，把最高档标成默认"],
    ["fakeLogin", "伪造登录态", "播放器不再弹登录框"],
    ["killPauseAd", "清暂停广告", "暂停时插入的广告层与贴片"],
    ["killHomeAds", "清首页推广", "轮转里的体育位、体育条推广卡"],
    ["killAds", "清第三方广告", "外站 iframe、博彩外链、站长统计"],
    ["blockNet", "丢弃广告请求", "广告素材与上报接口不发出"],
    ["hideVip", "隐藏会员入口", "开通会员横幅与付费弹层"],
    ["hideSports", "隐藏整个体育区", "连真实赛程一起收掉"]
  ];

  var CFG = {};
  (function () {
    var raw = null;
    try {
      if (typeof GM_getValue === "function") raw = GM_getValue(CFG_KEY, null);
    } catch (e) {}
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch (e2) {
        raw = null;
      }
    }
    if (!raw || typeof raw !== "object") {
      try {
        var ls = localStorage.getItem(CFG_KEY);
        if (ls) raw = JSON.parse(ls);
      } catch (e3) {}
    }
    for (var k in DEFAULT_CFG) {
      CFG[k] = raw && typeof raw[k] === "boolean" ? raw[k] : DEFAULT_CFG[k];
    }
  })();

  function saveCfg() {
    var s = JSON.stringify(CFG);
    try {
      if (typeof GM_setValue === "function") GM_setValue(CFG_KEY, s);
    } catch (e) {}
    try {
      localStorage.setItem(CFG_KEY, s);
    } catch (e2) {}
    applyClasses();
    sweep();
  }

  /* ==================================================================
   *  二、样式（原插件 ads.css 的等价物）
   * ================================================================== */
  var CSS = [
    /* 1. 播放器暂停广告 / 贴片广告 / 片头片尾提示（站点 mini 模式自己用的就是这套） */
    "html.jzx-pause #dplayertips,html.jzx-pause .ad-video-box,html.jzx-pause .ad_down,",
    "html.jzx-pause #videoPlayOpeningAndEnding,html.jzx-pause .layertips,",
    "html.jzx-pause [class*='insert-iframe-tip'],html.jzx-pause [class*='pause-ad'],",
    "html.jzx-pause [class*='pauseAd'],html.jzx-pause [class*='pause_'],",
    "html.jzx-pause .xgplayer-pause-ad,html.jzx-pause .xgplayer-ads,html.jzx-pause .xg-ad,",
    "html.jzx-pause .xgplayer-adv,html.jzx-pause video[poster*='/upload/ad/']",
    "{display:none!important;visibility:hidden!important;pointer-events:none!important}",

    /* 2. JS 命中后的统一隐藏，按分组归各自开关管 */
    "html.jzx-pause .jzx-kill-pause,html.jzx-ads .jzx-kill-ad,",
    "html.jzx-home .jzx-kill-home,html.jzx-hidevip .jzx-kill-vip",
    "{display:none!important;visibility:hidden!important;pointer-events:none!important}",

    /* 3. hero 轮转里的纯推广帧：图来自 /upload/ad/。
       只能按「图」判，不能按「有没有链接」判 —— 广告帧会被换成正片海报并摘掉链接，
       那一帧是要显示出来的，靠 :not(:has(a[href])) 会把换好的帧一起藏掉。 */
    "html.jzx-home .hero-swiper .swiper-slide:has(img[src*='/upload/ad/']) img,",
    "html.jzx-home [class*='advert-banner-swiper'] .swiper-slide:has(img[src*='/upload/ad/']) img",
    "{visibility:hidden!important}",

    /* 4. 广告位容器（对联 / 通栏 / 体育推广位） */
    "html.jzx-home [class*='couplet-ad'],html.jzx-home [class*='advert-banner'],",
    "html.jzx-home [class*='GBookBox'],html.jzx-home [class*='sports-ad'],",
    "html.jzx-home [class*='sportsAd'],html.jzx-home [class*='live-panel__Ad'][class*='Wrapper']",
    "{display:none!important}",

    /* 5. 体育条里的推广卡：混在赛程卡之间 */
    "html.jzx-home [class*='live-panel'] [class*='LiveItemWrapper']:has(img[src*='/upload/ad/']),",
    "html.jzx-home [class*='live-panel'] [class*='LiveItemWrapper']:has(img[src*='/upload/gg/']),",
    "html.jzx-home [class*='live-panel'] [class*='LiveItemWrapper']:has(img[alt*='斗球']),",
    "html.jzx-home .live-panel-box .swiper-slide:has(img[src*='/upload/ad/'])",
    "{display:none!important}",

    /* 6. 体育直播区整块（默认不启用） */
    "html.jzx-nosports #live-panel,html.jzx-nosports [class*='live-panel__Container'],",
    "html.jzx-nosports .live-panel-wrapper,html.jzx-nosports .live-panel-box{display:none!important}",

    /* 7. 会员购买入口 */
    "html.jzx-hidevip [class*='vip-banner'],html.jzx-hidevip [class*='member-banner'],",
    "html.jzx-hidevip [class*='openVip'],html.jzx-hidevip [class*='open-vip'],",
    "html.jzx-hidevip a[href*='/vip']{display:none!important}",

    /* 8. 设置面板 */
    "#jzx-gear{position:fixed;right:14px;bottom:14px;z-index:2147483000;width:38px;height:38px;",
    "border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(20,22,26,.86);",
    "color:#d4a017;font:16px/36px system-ui;text-align:center;cursor:pointer;",
    "box-shadow:0 4px 16px rgba(0,0,0,.45);transition:transform .18s;backdrop-filter:blur(6px)}",
    "#jzx-gear:hover{transform:rotate(45deg);border-color:#d4a017}",
    "#jzx-panel{position:fixed;right:14px;bottom:60px;z-index:2147483001;width:268px;",
    "background:#14161a;border:1px solid #2a2e36;border-radius:12px;padding:12px 13px 8px;",
    "box-shadow:0 12px 40px rgba(0,0,0,.6);font:13px/1.5 'PingFang SC','Microsoft YaHei',system-ui,sans-serif;",
    "color:#e8eaed;display:none}",
    "#jzx-panel.on{display:block}",
    "#jzx-panel h3{font-size:13.5px;margin:0 0 2px;font-weight:600;letter-spacing:.4px}",
    "#jzx-panel .sub{color:#7c828d;font-size:10.5px;margin-bottom:9px}",
    "#jzx-panel .row{display:flex;align-items:center;justify-content:space-between;gap:10px;",
    "padding:6px 0;border-bottom:1px solid #22252b}",
    "#jzx-panel .row:last-of-type{border-bottom:0}",
    "#jzx-panel .row .t{font-size:12.5px}#jzx-panel .row .d{display:block;color:#767c87;font-size:10px;margin-top:1px}",
    "#jzx-panel .sw{position:relative;flex:0 0 auto;width:36px;height:20px}",
    "#jzx-panel .sw input{opacity:0;width:0;height:0;position:absolute}",
    "#jzx-panel .sw i{position:absolute;inset:0;background:#31353d;border-radius:999px;transition:.18s;cursor:pointer}",
    "#jzx-panel .sw i::after{content:'';position:absolute;width:14px;height:14px;left:3px;top:3px;",
    "background:#fff;border-radius:50%;transition:.18s}",
    "#jzx-panel .sw input:checked+i{background:#d4a017}",
    "#jzx-panel .sw input:checked+i::after{transform:translateX(16px)}",
    "#jzx-panel .foot{display:flex;gap:7px;margin-top:9px}",
    "#jzx-panel .foot button{flex:1;border:1px solid #31353d;background:#1c1f26;color:#e8eaed;",
    "border-radius:7px;padding:5px 0;font-size:11.5px;cursor:pointer}",
    "#jzx-panel .foot button:hover{border-color:#d4a017;color:#f0c451}",
    "#jzx-panel .toast{height:14px;text-align:center;color:#63c07a;font-size:10.5px;margin-top:5px}"
  ].join("");

  function addStyle(css) {
    try {
      if (typeof GM_addStyle === "function") {
        GM_addStyle(css);
        return;
      }
    } catch (e) {}
    var s = document.createElement("style");
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }
  addStyle(CSS);

  /* ==================================================================
   *  三、接口改写（必须在站点 axios 实例创建之前完成）
   * ================================================================== */
  var RE_EPISODE = /\/v2\/video\/episode\/url/i;
  var RE_CC = /\/cc\/(getPauseCc|getVideoCc|getVideoCc\/switch|getCcByClientTypeAndGroupCode|information)/i;
  var RE_USERINFO = /\/user\/info/i;
  /* 广告素材桶与外站推广域名 */
  var AD_HOST_RE = /(dyobgaafo|mk88\.me|wxojcopfw|sjzmaofang|leyuan22|bndfhfgjhg|googlesyndication|doubleclick|cnzz\.com)/i;
  var BEACON_RE = /(\/anonymous\/request\/report|\/statistics\/report\/submit)/i;

  var KEY_TRUE = { isvip: 1, vipflag: 1, canplay: 1, isfree: 1, islogin: 1, isunlock: 1, hasauth: 1, allowplay: 1 };
  var KEY_FALSE = {
    needlogin: 1, needvip: 1, needpay: 1, needbuy: 1, needauth: 1, needmember: 1,
    needrecharge: 1, islock: 1, locked: 1, istrial: 1, trial: 1, needverify: 1,
    isviponly: 1, viponly: 1, needpurchase: 1
  };
  var KEY_ZERO = {
    trialtime: 1, trialduration: 1, trytime: 1, freetime: 1, limittime: 1,
    previewtime: 1, trialend: 1, trialstart: 1, freeseconds: 1, tryseconds: 1, playlimits: 1
  };

  function norm(k) {
    return String(k).toLowerCase().replace(/[_\-]/g, "");
  }

  function sanitize(node, depth) {
    if (!node || typeof node !== "object" || depth > 9) return node;
    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) sanitize(node[i], depth + 1);
      return node;
    }
    var keys = Object.keys(node);
    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      var v = node[k];
      if (v && typeof v === "object") {
        sanitize(v, depth + 1);
        continue;
      }
      var nk = norm(k);
      if (KEY_TRUE[nk]) node[k] = true;
      else if (KEY_FALSE[nk]) node[k] = false;
      else if (KEY_ZERO[nk] && typeof v === "number") node[k] = 0;
    }
    return node;
  }

  /* 画质打分：数字优先，中文标签兜底 */
  function scoreOf(item) {
    if (!item || typeof item !== "object") return 0;
    var raw = [item.resolution, item.name, item.title, item.label, item.definition, item.quality, item.remark]
      .filter(Boolean)
      .join(" ");
    var m = String(raw).match(/(\d{3,4})\s*[pPiI]?/);
    var s = m ? Number(m[1]) : 0;
    if (/蓝光|原画|4K/i.test(raw)) s = Math.max(s, 2160);
    else if (/超清|高清/.test(raw)) s = Math.max(s, 720);
    else if (/标清|流畅/.test(raw)) s = Math.max(s, 360);
    return s;
  }

  function findList(obj) {
    if (!obj || typeof obj !== "object") return null;
    if (Array.isArray(obj.list)) return obj.list;
    if (obj.data && Array.isArray(obj.data.list)) return obj.data.list;
    return null;
  }

  /* 站点选档：list.find(flag) → 已登录取 list[0]、未登录取 list[末尾]，末尾没 needLogin 就回落到 flag 那档。
     把最好的一档打上 flag，① 就命中，②③ 走不到。 */
  function flagBest(list) {
    if (!Array.isArray(list) || !list.length) return -1;
    var best = -1;
    var bestIdx = -1;
    for (var i = 0; i < list.length; i++) {
      var s = scoreOf(list[i]);
      if (s > best) {
        best = s;
        bestIdx = i;
      }
    }
    for (var j = 0; j < list.length; j++) {
      var it = list[j];
      if (it && typeof it === "object" && "flag" in it) it.flag = j === bestIdx;
    }
    try {
      var top = list[bestIdx];
      if (top && top.resolution) {
        var val = JSON.stringify(top.resolution);
        W.localStorage.setItem("userResolution", val);
        /* 播放器用 ahooks useLocalStorage，旧档位已在内存里，补一个 storage 事件顶掉 */
        try {
          W.dispatchEvent(new StorageEvent("storage", { key: "userResolution", newValue: val, storageArea: W.localStorage }));
        } catch (e2) {
          W.dispatchEvent(new Event("storage"));
        }
      }
    } catch (e) {}
    return bestIdx;
  }

  function cleanEpisodeObject(obj) {
    if (!obj || typeof obj !== "object") return obj;
    sanitize(obj, 0);
    var list = findList(obj) || [];
    if (list.length) flagBest(list);
    return obj;
  }

  /* 广告接口结构各版本不同，用「按键名递归清空」兜住全部形态 */
  var AD_KEY_RE = /(url|src|img|pic|image|cover|content|video|link|jump|ad|cc|banner|poster|material|path)/i;
  var AD_KEEP = /(width|height|size|time|duration|type|code|id|switch|flag|status|enable)/i;

  function blankAds(node, depth) {
    if (!node || typeof node !== "object" || depth > 8) return node;
    if (Array.isArray(node)) {
      node.length = 0;
      return node;
    }
    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = node[k];
      if (v && typeof v === "object") {
        blankAds(v, depth + 1);
        continue;
      }
      if (typeof v !== "string" || !v) continue;
      if (AD_KEY_RE.test(k) && !AD_KEEP.test(k)) node[k] = "";
    }
    return node;
  }

  function cleanCcObject(obj) {
    if (!obj || typeof obj !== "object") return obj;
    var d = obj.data;
    if (Array.isArray(d)) obj.data = [];
    else if (typeof d === "string") obj.data = "";
    else if (d && typeof d === "object") {
      blankAds(d, 0);
      if ("switch" in d) d.switch = false;
      if ("open" in d) d.open = false;
      if ("enable" in d) d.enable = false;
    }
    if (Array.isArray(obj.list)) obj.list = [];
    return obj;
  }

  function cleanUserObject(obj) {
    if (!obj || typeof obj !== "object") return obj;
    sanitize(obj, 0);
    var u = obj.data && typeof obj.data === "object" ? obj.data : obj;
    var bump = ["vipLevel", "memberLevel", "roleId", "level", "groupId"];
    for (var i = 0; i < bump.length; i++) {
      var k = bump[i];
      if (k in u && (u[k] === 0 || u[k] === null || u[k] === "")) u[k] = 1;
    }
    if ("vipExpire" in u) u.vipExpire = "2099-12-31 23:59:59";
    if ("isVip" in u) u.isVip = true;
    return obj;
  }

  function cleanerFor(url) {
    if (CFG.unlock && RE_EPISODE.test(url)) return cleanEpisodeObject;
    if (CFG.killPauseAd && RE_CC.test(url)) return cleanCcObject;
    if (CFG.unlock && RE_USERINFO.test(url)) return cleanUserObject;
    return null;
  }

  function patchText(clean, text) {
    var obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return text;
    }
    try {
      return JSON.stringify(clean(obj));
    } catch (e2) {
      return text;
    }
  }

  function shouldDrop(url) {
    if (!CFG.blockNet) return false;
    return AD_HOST_RE.test(url) || BEACON_RE.test(url);
  }

  /* ---------------- fetch ---------------- */
  var nativeFetch = W.fetch;
  if (typeof nativeFetch === "function") {
    W.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (url && shouldDrop(url)) {
        try {
          return Promise.resolve(new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }));
        } catch (e0) {}
      }
      var p = nativeFetch.apply(this, arguments);
      var clean = url ? cleanerFor(url) : null;
      if (!clean) return p;
      return p.then(function (res) {
        return res
          .clone()
          .text()
          .then(function (text) {
            var out = patchText(clean, text);
            if (out === text) return res;
            return new Response(out, { status: res.status, statusText: res.statusText, headers: res.headers });
          })
          .catch(function () {
            return res;
          });
      });
    };
  }

  /* ---------------- XHR（axios 默认走这条） ---------------- */
  var XHR = W.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    var origOpen = XHR.prototype.open;
    var origSend = XHR.prototype.send;
    var protoRT = Object.getOwnPropertyDescriptor(XHR.prototype, "responseText");
    var protoR = Object.getOwnPropertyDescriptor(XHR.prototype, "response");

    /* 被丢弃的请求：不发出去，但把状态摆成 200 空体，避免 axios 的 promise 永远挂着 */
    function fakeComplete(xhr, text) {
      try {
        Object.defineProperty(xhr, "readyState", { configurable: true, get: function () { return 4; } });
        Object.defineProperty(xhr, "status", { configurable: true, get: function () { return 200; } });
        Object.defineProperty(xhr, "statusText", { configurable: true, get: function () { return "OK"; } });
        Object.defineProperty(xhr, "responseText", { configurable: true, get: function () { return text; } });
        Object.defineProperty(xhr, "response", {
          configurable: true,
          get: function () { return xhr.responseType === "json" ? {} : text; }
        });
        Object.defineProperty(xhr, "responseURL", { configurable: true, get: function () { return ""; } });
      } catch (e) {}
      setTimeout(function () {
        try {
          xhr.dispatchEvent(new Event("readystatechange"));
          xhr.dispatchEvent(new ProgressEvent("load"));
          xhr.dispatchEvent(new ProgressEvent("loadend"));
        } catch (e2) {}
      }, 0);
    }

    XHR.prototype.open = function (method, url) {
      try {
        this.__jzxUrl = String(url);
      } catch (e) {}
      return origOpen.apply(this, arguments);
    };

    XHR.prototype.send = function () {
      var url = "";
      try {
        url = this.__jzxUrl || "";
      } catch (e) {}

      if (url && shouldDrop(url)) {
        fakeComplete(this, "{}");
        return;
      }

      var clean = url ? cleanerFor(url) : null;
      if (!clean) return origSend.apply(this, arguments);

      var self = this;
      var memoRaw = null;
      var memoOut = null;

      function text() {
        try {
          if (self.responseType && self.responseType !== "text") return null;
          return protoRT && protoRT.get ? protoRT.get.call(self) : null;
        } catch (e) {
          return null;
        }
      }

      function compute() {
        var raw = text();
        if (typeof raw !== "string" || !raw) return raw;
        if (memoRaw === raw) return memoOut;
        memoOut = patchText(clean, raw);
        memoRaw = raw;
        return memoOut;
      }

      try {
        Object.defineProperty(this, "responseText", {
          configurable: true,
          get: function () {
            if (self.readyState !== 4) return protoRT && protoRT.get ? protoRT.get.call(self) : "";
            var v = compute();
            return typeof v === "string" ? v : "";
          }
        });
      } catch (e2) {}

      if (protoR && protoR.get) {
        try {
          Object.defineProperty(this, "response", {
            configurable: true,
            get: function () {
              var v = protoR.get.call(self);
              if (self.readyState !== 4) return v;
              if (typeof v === "string") return compute();
              if (v && typeof v === "object") {
                try {
                  clean(v);
                } catch (e3) {}
              }
              return v;
            }
          });
        } catch (e4) {}
      }

      return origSend.apply(this, arguments);
    };
  }

  /* ---------------- 伪造登录态 ---------------- */
  function fakeLogin() {
    if (!CFG.fakeLogin) return;
    try {
      var raw = W.localStorage.getItem("userStore");
      var store = null;
      if (raw) {
        try {
          store = JSON.parse(raw);
        } catch (e) {
          store = null;
        }
      }
      if (!store || typeof store !== "object") store = { state: {}, version: 0 };
      if (!store.state || typeof store.state !== "object") store.state = {};
      var ui = store.state.userInfo && typeof store.state.userInfo === "object" ? store.state.userInfo : {};
      var token = W.localStorage.getItem("token") || ui.token || "";
      store.state.userInfo = {
        groupId: ui.groupId,
        token: token,
        userId: ui.userId || "",
        userName: ui.userName || "",
        userNickName: ui.userNickName || "访客",
        userPortrait: ui.userPortrait || "",
        userPhone: ui.userPhone || ""
      };
      store.state.isLogin = true;
      var serialized = JSON.stringify(store);
      if (raw !== serialized) W.localStorage.setItem("userStore", serialized);
    } catch (e5) {}
  }

  /* ==================================================================
   *  四、DOM 清理
   * ================================================================== */
  var PAUSE_SELECTORS = [
    "#dplayertips",
    ".ad-video-box",
    ".ad_down",
    "#videoPlayOpeningAndEnding",
    ".layertips",
    "[class*='insert-iframe-tip']",
    ".xgplayer-pause-ad",
    ".xgplayer-ads",
    ".xg-ad",
    "[class*='pause-ad']",
    "[class*='pauseAd']"
  ];

  var HOME_SELECTORS = ["[class*='couplet-ad']", "[class*='advert-banner-swiper']", "[class*='GBookBox']", "[class*='sports-ad']"];
  var VIP_SELECTORS = ["[class*='vip-banner']", "[class*='member-banner']", "[class*='openVip']", "a[href*='/vip']"];

  var VIP_TEXT_RE = /(开通会员|升级会员|开通VIP|充值|试看结束|开通权益|购买会员|会员专享)/;
  /* 推广图统一落在这几个桶；正片海报走 /upload/movie/、/upload/vod/、/upload/banner/ */
  var AD_IMG_RE = /\/upload\/(ad|couplet|gg)\//i;
  var AD_TEXT_RE = /(斗球直播|立即下注|注册送|首存|彩金|真人视讯|棋牌|电子游艺|体育投注)/;

  function queryAll(sel) {
    var out = [];
    for (var i = 0; i < sel.length; i++) {
      var found = document.querySelectorAll(sel[i]);
      for (var j = 0; j < found.length; j++) out.push(found[j]);
    }
    return out;
  }

  function hide(el, kind) {
    if (!el || !el.classList) return 0;
    var cls = "jzx-kill-" + kind;
    if (el.classList.contains(cls)) return 0;
    el.classList.add("jzx-killed", cls);
    return 1;
  }

  function hideAll(sel, kind) {
    var n = 0;
    var nodes = queryAll(sel);
    for (var i = 0; i < nodes.length; i++) n += hide(nodes[i], kind);
    return n;
  }

  function srcOfImg(img) {
    if (!img) return "";
    return String(img.currentSrc || img.getAttribute("src") || img.getAttribute("data-src") || "");
  }

  /* ---------- 暂停 / 贴片广告 ---------- */
  function sweepPause() {
    if (!CFG.killPauseAd) return 0;
    var n = hideAll(PAUSE_SELECTORS, "pause");
    var imgs = document.querySelectorAll("img[src*='/upload/ad/'], img[src*='/upload/gg/'], video[poster*='/upload/ad/']");
    for (var i = 0; i < imgs.length; i++) {
      var box = imgs[i].closest("div[class*='ad'],div[class*='Ad'],div[class*='pause'],div[class*='Pause'],div[class*='tips']");
      if (box) n += hide(box, "pause");
    }
    return n;
  }

  /* ---------- 首页 ---------- */
  function sweepHome() {
    if (!CFG.killHomeAds) return 0;
    return hideAll(HOME_SELECTORS, "home") + killBannerSlides() + killLivePanelAds();
  }

  /* hero 轮转：真片帧带 /vod/ 链接且图在 /upload/banner/，纯推广帧两样都没有。
     不能直接删节点 —— Swiper 的 loop 模式会复制 slide，删原节点会留下复制的广告副本并打断轮播。
     做法是「换图换链」：把推广帧的海报换成真片那张、摘掉链接，帧数不变、轮播不断。 */
  function killBannerSlides() {
    var hosts = document.querySelectorAll(".hero-swiper, [class*='advert-banner-swiper']");
    var killed = 0;
    var removed = 0;
    for (var h = 0; h < hosts.length; h++) {
      var slides = hosts[h].querySelectorAll(".swiper-slide");
      var donor = null;
      for (var d = 0; d < slides.length; d++) {
        var dl = slides[d].querySelector("a[href]");
        var dh = dl ? String(dl.getAttribute("href") || "") : "";
        var dimg = slides[d].querySelector("img");
        if (/\/vod\//.test(dh) && /\/upload\/banner\//.test(srcOfImg(dimg))) {
          donor = dimg;
          break;
        }
      }
      for (var i = 0; i < slides.length; i++) {
        var s = slides[i];
        if (!s) continue;
        if (s.classList && s.classList.contains("jzx-neutered")) continue;
        var link = s.querySelector("a[href]");
        var href = link ? String(link.getAttribute("href") || "") : "";
        if (/\/vod\//.test(href)) continue; /* 正片，留 */
        var src = srcOfImg(s.querySelector("img"));
        var isExternal = /^https?:\/\//i.test(href) && !/jzzxtz\.com/i.test(href);
        if (!(AD_IMG_RE.test(src) || isExternal || !href)) continue;

        if (donor && donor !== s.querySelector("img")) {
          var dsrc = srcOfImg(donor);
          var imgs = s.querySelectorAll("img");
          for (var k = 0; k < imgs.length; k++) {
            if (imgs[k] === donor) continue;
            try {
              imgs[k].removeAttribute("srcset");
              imgs[k].removeAttribute("srcSet");
              imgs[k].setAttribute("src", dsrc);
              imgs[k].setAttribute("alt", "");
            } catch (e) {}
          }
          var bg = s.querySelector("[style*='background-image']");
          if (bg) {
            try {
              bg.style.backgroundImage = "url('" + dsrc + "')";
            } catch (e2) {}
          }
          var anchors = s.querySelectorAll("a[href]");
          for (var a = 0; a < anchors.length; a++) {
            try {
              anchors[a].removeAttribute("href");
              anchors[a].setAttribute("tabindex", "-1");
            } catch (e3) {}
          }
          if (s.classList) s.classList.add("jzx-neutered");
        } else if (s.parentNode) {
          if (s.classList) s.classList.add("jzx-killed");
          s.parentNode.removeChild(s);
          removed++;
        }
        killed++;
      }
    }
    /* 只有真的删了节点才需要让 Swiper 重排；loop 模式下反复 update() 会不停重做副本 */
    if (removed) refreshSwiper();
    return killed;
  }

  function refreshSwiper() {
    var hosts = document.querySelectorAll(".hero-swiper, [class*='advert-banner-swiper']");
    for (var i = 0; i < hosts.length; i++) {
      var sw = hosts[i].swiper;
      if (!sw) continue;
      try {
        sw.update();
        if (sw.slideTo && sw.activeIndex >= sw.slides.length) sw.slideTo(0, 0);
      } catch (e) {}
    }
  }

  /* 体育区：留真实赛程卡，剔夹在中间的推广卡 */
  function killLivePanelAds() {
    var panel = document.querySelector("#live-panel, [class*='live-panel__Container']");
    if (!panel) return 0;
    var n = 0;
    var cards = panel.querySelectorAll("[class*='LiveItemWrapper'], [class*='swiper-slide'], [class*='slide-content'], li");
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c) continue;
      var img = c.querySelector("img");
      var src = srcOfImg(img);
      var alt = img ? String(img.getAttribute("alt") || "") : "";
      var text = String(c.innerText || "").slice(0, 120);
      if (AD_IMG_RE.test(src) || AD_TEXT_RE.test(text) || AD_TEXT_RE.test(alt)) n += hide(c, "home");
    }
    return n;
  }

  /* ---------- 第三方广告 ---------- */
  function sweepThirdParty() {
    if (!CFG.killAds) return 0;
    var n = 0;
    var nodes = document.querySelectorAll("iframe[src], a[href]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var url = el.tagName === "IFRAME" ? el.getAttribute("src") : el.getAttribute("href");
      if (url && AD_HOST_RE.test(String(url))) n += hide(el, "ad");
    }
    return n;
  }

  /* ---------- 会员浮层 ---------- */
  function sweepVipPrompt() {
    if (!CFG.hideVip) return 0;
    var n = 0;
    var cands = document.querySelectorAll("[class*='modal'],[class*='dialog'],[class*='popup'],[class*='pay'],[class*='vip']");
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (!el) continue;
      if (el.querySelector("video, .xgplayer")) continue;
      var style;
      try {
        style = W.getComputedStyle(el);
      } catch (e) {
        continue;
      }
      if (style.position !== "fixed" && style.position !== "absolute") continue;
      if ((parseInt(style.zIndex, 10) || 0) < 20) continue;
      var text = String(el.innerText || "").slice(0, 300);
      if (!text) continue;
      if (VIP_TEXT_RE.test(text) && text.length < 140) n += hide(el, "vip");
    }
    return n;
  }

  var rafPending = false;

  function sweep() {
    if (rafPending) return;
    rafPending = true;
    var run = function () {
      rafPending = false;
      try {
        sweepPause();
        sweepHome();
        sweepThirdParty();
        sweepVipPrompt();
        if (CFG.hideVip) hideAll(VIP_SELECTORS, "vip");
      } catch (e) {}
    };
    try {
      W.requestAnimationFrame(run);
    } catch (e) {
      setTimeout(run, 16);
    }
  }

  function applyClasses() {
    var root = document.documentElement;
    if (!root) return;
    root.classList.toggle("jzx-pause", !!CFG.killPauseAd);
    root.classList.toggle("jzx-ads", !!CFG.killAds);
    root.classList.toggle("jzx-home", !!CFG.killHomeAds);
    root.classList.toggle("jzx-hidevip", !!CFG.hideVip);
    root.classList.toggle("jzx-nosports", !!CFG.hideSports);
  }

  /* ==================================================================
   *  五、设置面板（右下角齿轮）
   * ================================================================== */
  var gearEl = null;
  var panelEl = null;

  function buildPanel() {
    if (panelEl) return;
    var isTop = true;
    try {
      isTop = W.top === W.self;
    } catch (e) {}
    if (!isTop || !document.body) return;

    gearEl = document.createElement("div");
    gearEl.id = "jzx-gear";
    gearEl.title = "金牌影院 解锁 + 净化 v" + VERSION;
    gearEl.textContent = "\u2699";

    panelEl = document.createElement("div");
    panelEl.id = "jzx-panel";

    var html = '<h3>金牌影院 · 解锁 + 净化</h3><div class="sub">v' + VERSION + ' · 1080P 免登录 / 全站去广告</div>';

    for (var i = 0; i < LABELS.length; i++) {
      var key = LABELS[i][0];
      var on = CFG[key] ? " checked" : "";
      html +=
        '<div class="row"><div class="t">' +
        LABELS[i][1] +
        '<small class="d">' +
        LABELS[i][2] +
        "</small></div>" +
        '<label class="sw"><input type="checkbox" data-k="' +
        key +
        '"' +
        on +
        "><i></i></label></div>";
    }
    html += '<div class="foot"><button id="jzx-reset">恢复默认</button><button id="jzx-close">收起</button></div><div class="toast"></div>';
    panelEl.innerHTML = html;

    document.body.appendChild(gearEl);
    document.body.appendChild(panelEl);

    panelEl.addEventListener("change", function (ev) {
      var t = ev.target;
      if (!t || t.tagName !== "INPUT" || !t.getAttribute("data-k")) return;
      CFG[t.getAttribute("data-k")] = !!t.checked;
      saveCfg();
      var toast = panelEl.querySelector(".toast");
      if (toast) {
        toast.textContent = "已" + (t.checked ? "开启" : "关闭") + " · 立即生效";
        setTimeout(function () {
          toast.textContent = "";
        }, 1400);
      }
    });

    var btnReset = panelEl.querySelector("#jzx-reset");
    if (btnReset) {
      btnReset.addEventListener("click", function () {
        for (var k in DEFAULT_CFG) CFG[k] = DEFAULT_CFG[k];
        var boxes = panelEl.querySelectorAll("input[data-k]");
        for (var j = 0; j < boxes.length; j++) boxes[j].checked = !!CFG[boxes[j].getAttribute("data-k")];
        saveCfg();
      });
    }

    var btnClose = panelEl.querySelector("#jzx-close");
    if (btnClose) {
      btnClose.addEventListener("click", function () {
        panelEl.classList.remove("on");
      });
    }

    gearEl.addEventListener("click", function () {
      panelEl.classList.toggle("on");
    });
  }

  /* ==================================================================
   *  六、启动
   * ================================================================== */
  try {
    fakeLogin();
  } catch (e) {}

  /* 站点在未登录态会把 isLogin 改回 false；前 60 秒守住 */
  var guard = 0;
  var loginTimer = setInterval(function () {
    if (++guard > 120) {
      clearInterval(loginTimer);
      return;
    }
    try {
      fakeLogin();
    } catch (e) {}
  }, 500);

  function start() {
    applyClasses();
    buildPanel();

    /* 暂停瞬间补刀：站点是在 pause 事件里才把广告层插进来的 */
    document.addEventListener(
      "pause",
      function () {
        if (!CFG.killPauseAd) return;
        sweepPause();
        setTimeout(sweepPause, 60);
        setTimeout(sweepPause, 300);
        setTimeout(sweepPause, 900);
        setTimeout(sweep, 1500);
      },
      true
    );
    document.addEventListener("play", function () {
      setTimeout(sweep, 200);
    }, true);
    document.addEventListener("error", function () {
      setTimeout(sweep, 300);
    }, true);

    try {
      new MutationObserver(function () {
        sweep();
      }).observe(document.documentElement || document, { childList: true, subtree: true });
    } catch (e2) {}

    /* SPA 切路由后重扫 */
    var lastHref = location.href;
    setInterval(function () {
      if (location.href !== lastHref) {
        lastHref = location.href;
        applyClasses();
        setTimeout(sweep, 80);
        setTimeout(sweep, 700);
      }
    }, 700);

    /* 首屏猛扫 20 秒，之后交给 MutationObserver */
    var burst = 0;
    var t = setInterval(function () {
      sweep();
      if (++burst > 20) clearInterval(t);
    }, 1000);

    sweep();
  }

  if (document.body || document.documentElement) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
  document.addEventListener("DOMContentLoaded", buildPanel, { once: true });

  try {
    if (typeof GM_registerMenuCommand === "function") {
      GM_registerMenuCommand("打开设置面板", function () {
        buildPanel();
        if (panelEl) panelEl.classList.toggle("on");
      });
    }
  } catch (e3) {}

  W.__JZX_VIP__ = {
    version: VERSION,
    cfg: CFG,
    save: saveCfg,
    flagBest: flagBest,
    sanitize: sanitize,
    sweep: sweep
  };
})();
