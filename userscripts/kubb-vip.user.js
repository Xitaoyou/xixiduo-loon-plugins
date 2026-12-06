// ==UserScript==
// @name         kubb.tv 会员解锁（酷播）
// @namespace    https://www.kubb.tv/
// @version      2.4.3
// @description  kubb.tv 会员态 / 广告清理 / 按季数展开三写法搜同名高清（>576P 才跳）/ 进页静默预搜并底部提示 / 直链播放
// @author       Little Code Sauce
// @match        https://www.kubb.tv/*
// @match        https://m.kubb.tv/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      api.apibdzy.com
// @connect      cj.rycjapi.com
// @connect      cj.lziapi.com
// @connect      cj.ffzyapi.com
// @connect      bfzyapi.com
// @connect      jszyapi.com
// @connect      www.mdzyapi.com
// @connect      play.modujx17.com
// @connect      *.modujx17.com
// @connect      b3.bdzybf22.com
// @connect      svip.ryiplay18.com
// @connect      *
// @downloadURL  https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/kubb-vip.user.js
// @updateURL    https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/kubb-vip.user.js
// @license      MIT
// @noframes
// ==/UserScript==

(function () {
  "use strict";

  var VERSION = "2.4.3";
  var API_RE = /^https?:\/\/(m10\.kubb\.tv|api\.miolive\.tv|rankv21\.kubb\.tv|w\.anybound\.vip|upload\.kubb\.tv|m\.kubb\.tv|www\.kubb\.tv)\//i;
  var PLAY_RE = /\/video\/(play|getlastview)/i;
  var CFG_KEY = "kubb.vip.cfg";

  /* sysName 字符串权限（user/getuserext 下发的实际取值） */
  var PERM_NAME = [
    "autoplay-next-episode", "create-poll", "define-danmu-color", "download-video", "favorite",
    "filter-button", "filter-type", "publish-comment", "publish-date", "publish-time",
    "record-last-position", "speed", "upload-video", "view-adult-video", "view-count",
    "view-hd-video", "view-std-video", "vip-emotions"
  ];

  /* ★ 播放器内部真正查的是数字枚举：isValid(O.b.FilterFrontAds) 传进来的是 17 而不是字符串。
     permissionList.findIndex(t => t.sysName == e) 用宽松比较，所以塞数字 sysName 才会命中。 */
  var PERM_NUM = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

  var CFG = load();

  function load() {
    /* fake 默认关闭：伪造登录态会让站点以为有会话，评论/收藏接口可能报错。
       2x 倍速只需要 roleId>0，登录用户改个 gid 就够，不必造用户。 */
    /* fake 必须开：2.js checkIfNeedToggle 的 2.0 档要求 user.id 真值且 roleId!==0，
       未登录时 getuserinfo 返回空数组，前端 user 永远是 {level:0,group:-1} → 一定弹充值框。
       注入的用户 token.uid=0，appendUserInfo 不会把 uid 拼进签名 query，不影响服务端请求。 */
    var d = { member: true, fake: true, quality: false, episode: true, ads: true, pageAds: true, speed: true, hd: true };
    try {
      var s = localStorage.getItem(CFG_KEY);
      if (s) {
        var j = JSON.parse(s);
        Object.keys(d).forEach(function (k) { if (typeof j[k] === "boolean") d[k] = j[k]; });
      }
    } catch (e) {}
    d.quality = false; /* 服务端不下发高画质地址，强开只会卡在「正在切换清晰度」 */
    return d;
  }

  function save() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) {}
  }

  var STATE = {
    clarity: [], tiers: [], stream: "", mediaKey: "", title: "", captured: false,
    dashUrl: "", dashReps: [], dashBest: null, dashStatus: "idle",
    hd: { status: "idle", name: "", names: [], list: [], best: null, diag: [] }
  };
  var HITS = {
    seen: 0, changed: 0, last: "", hosts: [], qualitySkipped: 0, fallbackIgnored: 0,
    permsFilled: 0, adStripped: 0
  };

  /* ---------------- 换片代数 ----------------
     后台搜索是异步的：用户换到下一部片时，上一部的搜索还在飞，回来就会把浮层盖到新片上。
     每次换片给 GEN 加一，所有异步回调都带着自己那一代的号回来，号不对就直接丢弃。 */
  var GEN = 0;

  function bumpGen(why) {
    GEN++;
    try { hideBar(); } catch (e) {}
    try { clearTimeout(autoScanTimer); } catch (e) {}
    autoScanTimer = 0;
    autoScanKey = "";
    switchStuckSince = 0;
    if (QUAL) { QUAL.last = 0; QUAL.busy = false; QUAL.noBetterKey = ""; }
    if (STATE.hd) { STATE.hd.auto = 0; STATE.hd.ask = 0; STATE.hd.silent = 0; STATE.hd.gen = GEN; }
    /* 换集后旧的浮层已经是上一集的内容，留着只会两路声音打架 */
    try { if (overlayOpen()) closePlayer(); } catch (e) {}
    try { LAST_SRC = ""; } catch (e) {}
    try { jumpSeq++; } catch (e) {}
    console.log("[kubb] " + why + "，重置后台搜索 (gen " + GEN + ")");
  }

  function isClientTier(t) {
    /* 「4K (客户端)」这一档服务端只给客户端 App，网页点了只会弹「请用客户端」，
       外部同名源也救不了它，所以整条链路都不该被它触发。 */
    return /4K|客户端|client/i.test(String(t || ""));
  }

  function isObj(v) { return v && typeof v === "object"; }

  function noteHost(url) {
    try {
      var h = String(url).split("/")[2] || "";
      if (!h || HITS.hosts.indexOf(h) >= 0) return;
      if (HITS.hosts.length < 24) HITS.hosts.push(h);
    } catch (e) {}
  }

  function usablePath(item) {
    var p = item && item.path;
    if (!p) return "";
    var r = p.result;
    return typeof r === "string" && r.length > 8 ? r : "";
  }

  /* 站点公共兜底流：MasterPlayList 完全忽略 id，永远回一份 1024x576 的公共片 */
  function isFallbackStream(url) {
    return /\/MasterPlayList/i.test(String(url));
  }

  /* ---------------- 会员态 ---------------- */

  function fakeUser() {
    return {
      uid: 1, id: 1, gid: 1, roleId: 1,
      userName: "kubb", userNameRaw: "kubb", nickName: "kubb", headImage: "",
      endDays: 3650, endDate: "2099-12-31 23:59:59", daysOfMembership: 3650,
      membershipExpiryDate: "2099-12-31", vipImage: "normal-vip.png", dnCoins: 999999,
      token: { uid: 0, gid: 1 }
    };
  }

  /* 只认「账号对象」：uid 必须是数字，且带有 token / vipImage / endDays / daysOfMembership
     里的任一项。评论对象也有 uid，但不带这些东西，不能当成账号去改。 */
  function looksLikeUser(o) {
    if (!isObj(o) || Array.isArray(o)) return false;
    if (typeof o.uid !== "number") return false;
    return isObj(o.token) || typeof o.vipImage === "string" ||
      typeof o.endDays === "number" || typeof o.daysOfMembership === "number";
  }

  /* ★ 关键：gid 决定两件事
     1) 4.js get getGID() → ("shouldSkipAds", getGID>0 || hasBought)：>0 直接跳过贴片
     2) 2.js checkIfNeedToggle(t)：t=5 是 2.0 倍速档，已登录但 roleId===0 会退出全屏并弹充值框；
        roleId 来自 fromGetAuthorizedUserInfo 的 roleId: t.gid，所以 gid>0 → roleId>0 → 放行 */
  function patchUser(o) {
    if (!looksLikeUser(o)) return false;
    var c = false;

    if (CFG.fake) {
      if (typeof o.uid !== "number" || o.uid <= 0) { o.uid = 1; c = true; }
      if (typeof o.id !== "number" || o.id <= 0) { o.id = 1; c = true; }
    }
    /* gid>0 → fromGetAuthorizedUserInfo 里 roleId=gid>0 → 2.js checkIfNeedToggle 放行 2.0 档 */
    if (o.gid !== 1) { o.gid = 1; c = true; }
    if (o.roleId !== 1) { o.roleId = 1; c = true; }
    if (o.endDays !== 3650) { o.endDays = 3650; c = true; }
    if (o.daysOfMembership !== 3650) { o.daysOfMembership = 3650; c = true; }
    if (o.endDate !== "2099-12-31 23:59:59") { o.endDate = "2099-12-31 23:59:59"; c = true; }
    if (o.membershipExpiryDate !== "2099-12-31") { o.membershipExpiryDate = "2099-12-31"; c = true; }
    if (o.vipImage !== "normal-vip.png") { o.vipImage = "normal-vip.png"; c = true; }
    if (typeof o.dnCoins !== "number" || o.dnCoins < 999999) { o.dnCoins = 999999; c = true; }

    if (isObj(o.token)) {
      /* 只补 gid（getGID>0 → shouldSkipAds），uid 保持服务端原值：
         appendUserInfo 只在 token.uid>0 时把 token 拼进签名 query，改成 1 会污染请求。 */
      if (typeof o.token.gid !== "number" || o.token.gid <= 0) { o.token.gid = 1; c = true; }
    } else if (CFG.fake) {
      o.token = { uid: 0, gid: 1 }; c = true;
    }
    return c;
  }

  /* ---------------- 权限 ---------------- */

  function permBundle() {
    var out = [];
    PERM_NAME.forEach(function (p) { out.push({ sysName: p, isValid: 1 }); });
    PERM_NUM.forEach(function (n) { out.push({ sysName: n, isValid: 1 }); });
    return out;
  }

  function isPermArray(a) {
    if (!Array.isArray(a) || !a.length) return false;
    return a.every(function (x) {
      return isObj(x) && (typeof x.sysName === "string" || typeof x.sysName === "number");
    });
  }

  function fillPerms(list) {
    var c = false;
    var have = {};
    list.forEach(function (x) { have[String(x.sysName)] = 1; });
    PERM_NAME.forEach(function (p) {
      if (!have[p]) { list.push({ sysName: p, isValid: 1 }); c = true; HITS.permsFilled++; }
    });
    PERM_NUM.forEach(function (n) {
      if (!have[String(n)]) { list.push({ sysName: n, isValid: 1 }); c = true; HITS.permsFilled++; }
    });
    list.forEach(function (x) { if (x.isValid !== 1) { x.isValid = 1; c = true; } });
    return c;
  }

  /* ---------------- 广告 ---------------- */

  function stripAds(node) {
    var c = false;
    if (typeof node.maxFrontAds === "number" && node.maxFrontAds !== 0) { node.maxFrontAds = 0; c = true; HITS.adStripped++; }
    if (Array.isArray(node.startData) && node.startData.length) { node.startData = []; c = true; HITS.adStripped++; }
    if (Array.isArray(node.pauseData) && node.pauseData.length) { node.pauseData = []; c = true; HITS.adStripped++; }
    if (Array.isArray(node.barrageData) && node.barrageData.length) { node.barrageData = []; c = true; HITS.adStripped++; }
    if (Array.isArray(node.adsList) && node.adsList.length) { node.adsList = []; c = true; HITS.adStripped++; }
    if (Array.isArray(node.flvPathList)) {
      var keep = node.flvPathList.filter(function (x) { return !(x && (x.link || x.isAd === true)); });
      if (keep.length !== node.flvPathList.length) {
        HITS.adStripped += node.flvPathList.length - keep.length;
        node.flvPathList = keep; c = true;
      }
    }
    return c;
  }

  /* ---------------- 遍历改写 ---------------- */

  function walk(node, seen) {
    if (!isObj(node) || seen.has(node)) return false;
    seen.add(node);
    var changed = false;

    if (Array.isArray(node)) {
      if (isPermArray(node) && (CFG.member || CFG.ads)) {
        if (fillPerms(node)) changed = true;
      }
    } else {
      if ((CFG.member || CFG.ads) && looksLikeUser(node) && patchUser(node)) changed = true;

      var isQuality = !!(node.path !== undefined || node.memo !== undefined) && node.bitrate !== undefined;
      if (isQuality) {
        /* 只处理服务端真的下发了地址的档位；没有地址的强行解锁会让播放器切到空档位后永久转圈 */
        if (usablePath(node)) {
          if (node.isVIP === true) { node.isVIP = false; changed = true; }
          if (node.isVip === true) { node.isVip = false; changed = true; }
          if (node.isBought === false) { node.isBought = true; changed = true; }
          if (node.isEnabled === false) { node.isEnabled = true; changed = true; }
        } else {
          HITS.qualitySkipped++;
        }
      } else {
        if (CFG.episode) {
          if (node.isVIP === true) { node.isVIP = false; changed = true; }
          if (node.isVip === true) { node.isVip = false; changed = true; }
          if (node.vipOnly === true) { node.vipOnly = false; changed = true; }
          if (node.isFree === false) { node.isFree = true; changed = true; }
          if (typeof node.unlockGold === "number" && node.unlockGold !== 0) { node.unlockGold = 0; changed = true; }
          if (typeof node.filterGold === "number" && node.filterGold !== 0) { node.filterGold = 0; changed = true; }
          if (typeof node.charge === "number" && node.charge !== 0) { node.charge = 0; changed = true; }
          if (typeof node.vipResource === "string" && node.vipResource !== "") { node.vipResource = ""; changed = true; }
        }
        if (CFG.ads && stripAds(node)) changed = true;
        if (typeof node.isLimitedStream === "boolean" && node.isLimitedStream) { node.isLimitedStream = false; changed = true; }
        if (typeof node.needLogin === "number" && node.needLogin !== 0) { node.needLogin = 0; changed = true; }
      }
    }

    var keys = Object.keys(node);
    for (var i = 0; i < keys.length; i++) {
      var v = node[keys[i]];
      if (isObj(v) && walk(v, seen)) changed = true;
    }
    return changed;
  }

  /* ---------------- DASH 高清探测 ---------------- */

  var dashTried = {};

  function hlsH() {
    var t = STATE.tiers[0];
    if (!t) return 0;
    var m = /(^|[^0-9])(2160|1440|1080|720|576|480|360|240)p?/i.exec(String(t.label || ""));
    return m ? parseInt(m[2], 11) : 0;
  }

  function probeDash(url) {
    if (!url || dashTried[url]) return;
    dashTried[url] = 1;
    STATE.dashUrl = url;
    STATE.dashStatus = "loading";
    try {
      fetch(url, { credentials: "omit" }).then(function (r) { return r.text(); }).then(function (xml) {
        var list = [], re = /<Representation\b([^>]*)>/g, m;
        while ((m = re.exec(xml))) {
          var a = " " + m[1];
          /* 关键：bandwidth="…" 里也含子串 width="…"，必须加边界，否则 w 被解析成 361000 */
          var bw = parseInt((a.match(/[\s"]bandwidth="(\d+)"/i) || [])[1], 10) || 0;
          var w = parseInt((a.match(/[\s"]width="(\d+)"/i) || [])[1], 10) || 0;
          var h = parseInt((a.match(/[\s"]height="(\d+)"/i) || [])[1], 10) || 0;
          if (w || h) list.push({ bw: bw, w: w, h: h });
        }
        /* 有的 manifest 只写 bandwidth 不写 width/height（音频轨或懒写），
           这时不能把整个 manifest 判成"没用"——只要拿到了就允许试播，
           标签退化成码率显示。 */
        var video = list.filter(function (x) { return x.h > 0 || x.w > 0; });
        if (!video.length) video = list.slice();
        STATE.dashReps = list;
        STATE.dashBest = video[0] || null;
        STATE.dashTop = video[0] || null;
        STATE.dashStatus = list.length ? "ok" : "empty";
        if (window.__kubbVipRender) window.__kubbVipRender();
        if (STATE.dashBest) toast("发现 " + STATE.dashBest.w + "x" + STATE.dashBest.h + " 码流，点「DASH 高清」播放");
      }).catch(function () {
        STATE.dashStatus = "cors";
        if (window.__kubbVipRender) window.__kubbVipRender();
      });
    } catch (e) { STATE.dashStatus = "fail"; }
  }

  /* ---------------- 抓流 ---------------- */

  function harvest(j) {
    try {
      var node = j && j.data ? (Array.isArray(j.data.info) ? j.data.info[0] : j.data.info) : null;
      if (!node || !Array.isArray(node.clarity)) return;

      var all = [], real = [], mpd = "";
      node.clarity.forEach(function (c) {
        var url = usablePath(c);
        var row = {
          label: c.memo || c.title || c.description || "",
          bitrate: c.bitrate || 0,
          vip: !!c.isVIP,
          hasPath: !!url,
          src: url
        };
        all.push(row);
        if (url && !isFallbackStream(url)) real.push(row);
        if (c.path && typeof c.path.dashResult === "string" && c.path.dashResult.length > 12) {
          if (!mpd) mpd = c.path.dashResult;
        }
      });
      real.sort(function (a, b) { return b.bitrate - a.bitrate; });

      STATE.clarity = all;
      STATE.tiers = real;
      /* 换集/换片时必须复位：否则上一部片的后台搜索回来还会把浮层盖到新片上。
         同一部剧换集时 mediaKey 可能不变，所以 key 里还要带上集名（mediaTitle/playlist 选中项）。 */
      var newKey = node.mediaKey || node.videoKey || node.key || "";
      var prevKey = STATE.mediaKey;
      var prevEp = STATE.ep;
      var newEp = "";
      if (node.mediaTitle && /\d{6,}/.test(String(node.mediaTitle))) newEp = String(node.mediaTitle);
      if (Array.isArray(node.playlist) && node.playlist.length) {
        var cur = null;
        node.playlist.forEach(function (p) { if (p && (p.selected || p.isPlaying || p.current)) cur = p; });
        if (cur) newEp = String(cur.title || cur.key || "");
      }
      if ((newKey && prevKey && newKey !== prevKey) || (newEp && prevEp && newEp !== prevEp)) bumpGen("换集或换片");
      if (newKey) STATE.mediaKey = newKey;
      /* mediaTitle 在播放页常常是清晰度标签（"576"）而不是片名，这种值不能当片名用 */
      if (node.mediaTitle) {
        var mt = String(node.mediaTitle);
        if (!/^\d{2,4}[pPiI]?$/.test(mt) && mt.length > 1) STATE.title = mt;
      }
      /* 当前集：酷播把集名放在 mediaTitle（如 "20261204(抢鲜版)"）或 playlist 选中项里 */
      try {
        if (node.mediaTitle && /\d{6,}/.test(String(node.mediaTitle))) STATE.ep = String(node.mediaTitle);
        if (Array.isArray(node.playlist) && node.playlist.length) {
          var sel = null;
          node.playlist.forEach(function (p) { if (p && (p.selected || p.isPlaying || p.current)) sel = p; });
          if (!sel && node.playlist.length === 1) sel = node.playlist[0];
          if (sel) STATE.ep = String(sel.title || sel.key || "");
        }
      } catch (err) {}
      STATE.captured = real.length > 0;
      if (real.length) STATE.stream = real[0].src;
      if (node.dashResult && typeof node.dashResult === "string") mpd = node.dashResult;

      if (Array.isArray(node.flvPathList)) {
        node.flvPathList.forEach(function (x) {
          if (x && x.result && !isFallbackStream(x.result)) noteHost(x.result);
        });
      }
      if (mpd) probeDash(mpd);
      if (window.__kubbVipRender) window.__kubbVipRender();
      /* 档位已抓到 = 视频真的在播了，这时才去后台搜同名源（片名也才拿得到） */
      try { scheduleAutoscan(); } catch (e) {}
    } catch (e) {}
  }

  /* ---------------- 响应改写 ---------------- */

  function roots(j) {
    var r = [j];
    if (isObj(j) && isObj(j.data)) r.push(j.data);
    return r;
  }

  function handleUserInfo(j, changedRef) {
    var c = false;
    roots(j).forEach(function (r) {
      if (!isObj(r) || !Array.isArray(r.info)) return;
      if (!r.info.length) {
        if (CFG.fake) { r.info = [fakeUser()]; c = true; }
      } else {
        r.info.forEach(function (u) { if (patchUser(u)) c = true; });
      }
      if (CFG.member) {
        if (typeof r.endDays === "number" && r.endDays !== 3650) { r.endDays = 3650; c = true; }
      }
    });
    if (c) changedRef.v = true;
  }

  function handleUserExt(j, changedRef) {
    var c = false;
    roots(j).forEach(function (r) {
      if (!isObj(r) || !Array.isArray(r.info)) return;
      if (!r.info.length) { r.info = permBundle(); c = true; }
      else if (fillPerms(r.info)) c = true;
    });
    if (c) changedRef.v = true;
  }

  function transformText(text, url) {
    if (typeof text !== "string" || !text) return text;
    var s = text.replace(/^\s+/, "");
    if (s.charAt(0) !== "{" && s.charAt(0) !== "[") return text;
    var j;
    try { j = JSON.parse(text); } catch (e) { return text; }

    HITS.seen++;
    HITS.last = String(url).replace(/^https?:\/\/[^/]+/, "").split("?")[0];

    if (PLAY_RE.test(url)) harvest(j);

    var changed = walk(j, new WeakSet());
    var ref = { v: false };

    if (/getuserinfo/i.test(url)) handleUserInfo(j, ref);
    if (/getuserext/i.test(url)) handleUserExt(j, ref);
    if (ref.v) changed = true;

    if (changed) HITS.changed++;
    return changed ? JSON.stringify(j) : text;
  }

  /* ---------------- 拦截 ---------------- */

  var INTERCEPT = { fetch: false, xhr: false };
  var rawFetch = window.fetch;

  if (rawFetch) {
    INTERCEPT.fetch = true;
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      noteHost(url);
      var p = rawFetch.apply(this, arguments);
      if (!API_RE.test(url)) return p;
      return p.then(function (res) {
        return res.clone().text().then(function (t) {
          var out = transformText(t, url);
          if (out === t) return res;
          return new Response(out, { status: res.status, statusText: res.statusText, headers: res.headers });
        }).catch(function () { return res; });
      });
    };
  }

  var rawOpen = XMLHttpRequest.prototype.open;
  var rawSend = XMLHttpRequest.prototype.send;
  var textDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "responseText");
  var respDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "response");
  var rawTextGetter = textDesc && textDesc.get;
  var rawRespGetter = respDesc && respDesc.get;
  INTERCEPT.xhr = true;

  function hijack(xhr, url) {
    if (!rawTextGetter || !rawRespGetter) return;
    Object.defineProperty(xhr, "responseText", {
      configurable: true,
      get: function () {
        try {
          var src = rawTextGetter.call(this);
          var out = transformText(src, url);
          return typeof out === "string" ? out : src;
        } catch (e) { return ""; }
      }
    });
    Object.defineProperty(xhr, "response", {
      configurable: true,
      get: function () {
        var raw;
        try { raw = rawRespGetter.call(this); } catch (e) { return null; }
        try {
          if (raw == null) return raw;
          if (xhr.responseType === "json") {
            var srcJson = JSON.stringify(raw);
            var outJson = transformText(srcJson, url);
            return outJson === srcJson ? raw : JSON.parse(outJson);
          }
          var out = transformText(typeof raw === "string" ? raw : "", url);
          return typeof out === "string" ? out : raw;
        } catch (e) { return raw; }
      }
    });
  }

  XMLHttpRequest.prototype.open = function (m, u) {
    this.__kubbUrl = u;
    noteHost(u);
    var ret = rawOpen.apply(this, arguments);
    if (API_RE.test(String(u))) { try { hijack(this, String(u)); } catch (e) {} }
    return ret;
  };

  XMLHttpRequest.prototype.send = function () {
    return rawSend.apply(this, arguments);
  };

  /* ---------------- 页面广告 ---------------- */

  var AD_CSS = [
    "ins.adsbygoogle", ".adsbygoogle", "[id^=\"google_ads_iframe\"]", "[id^=\"div-gpt-ad\"]",
    "iframe[src*=\"doubleclick.net\"]", "iframe[src*=\"googlesyndication.com\"]",
    "iframe[src*=\"amazon-adsystem\"]", "iframe[src*=\"criteo\"]", "iframe[src*=\"taboola\"]",
    "iframe[src*=\"outbrain\"]", "iframe[src*=\"adnxs.com\"]", "iframe[src*=\"prebid\"]",
    "a[href*=\"doubleclick.net\"]", "div[id*=\"ad-slot\"]", "div[class*=\"ad-slot\"]",
    "div[class*=\"advert\"]", "div[id*=\"advert\"]", ".popup-ad", "#popup-ad"
  ].join(",");

  function hidePageAds() {
    if (!CFG.pageAds || !document.head) return;
    if (document.getElementById("kubb-vip-adcss")) return;
    var st = document.createElement("style");
    st.id = "kubb-vip-adcss";
    st.textContent = AD_CSS + "{display:none!important;visibility:hidden!important;height:0!important}";
    document.head.appendChild(st);
  }

  function sweepAds() {
    if (!CFG.pageAds || !document.body) return;
    try {
      var list = document.querySelectorAll("iframe[src]");
      for (var i = 0; i < list.length; i++) {
        var f = list[i], s = f.getAttribute("src") || "";
        if (/doubleclick|googlesyndication|amazon-adsystem|criteo|taboola|outbrain|adnxs|prebid|adsystem/i.test(s)) {
          f.style.display = "none";
          HITS.adStripped++;
        }
      }
    } catch (e) {}
  }

  /* 倍速那套（本地强制 playbackRate + ratechange 回压 + 面板开关）已按需求移除：
     站点自己的倍速菜单在会员态伪造之后本来就能用。 */

  /* ---------------- UI ---------------- */

  var lastToastMsg = "", lastToastAt = 0;

  function toast(msg) {
    /* 同一条提示 4 秒内只出现一次：自愈巡检每秒都在喊同一句时不再刷屏 */
    var now = Date.now();
    if (msg === lastToastMsg && now - lastToastAt < 4000) return;
    lastToastMsg = msg;
    lastToastAt = now;
    var d = document.createElement("div");
    d.textContent = msg;
    d.style.cssText = "position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:2147483647;" +
      "background:rgba(17,17,17,.94);color:#fff;padding:10px 16px;border-radius:8px;" +
      "font:14px/1.5 system-ui;box-shadow:0 6px 24px rgba(0,0,0,.45);max-width:72vw;word-break:break-all";
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.remove(); }, 3200);
  }

  function copy(text) {
    if (!text) { toast("还没抓到地址，先让视频播起来"); return; }
    var done = function () { toast("已复制直链：" + text.slice(0, 52) + "…"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else fallback(text, done);
  }

  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { prompt("手动复制", text); }
    ta.remove();
  }

  /* 跳到外部源之后，站内播放器还在后面继续播（声音照放），这里统一按停；
     关掉浮层时再恢复，避免「跳到高清源、原片还在响」。 */
  var SITE_PAUSED = [];

  /* 站点播放器可能被自己的定时器重新拉起，浮层开着时持续按停 */
  var pauseWatch = 0;

  function startPauseWatch() {
    if (pauseWatch) return;
    pauseWatch = setInterval(function () {
      if (!overlayOpen()) { clearInterval(pauseWatch); pauseWatch = 0; return; }
      var list = siteVideos();
      for (var i = 0; i < list.length; i++) {
        try { if (!list[i].paused) list[i].pause(); } catch (e) {}
      }
    }, 1200);
  }

  function siteVideos() {
    var out = [];
    var all = document.querySelectorAll("video");
    for (var i = 0; i < all.length; i++) {
      var v = all[i];
      if (v.closest && v.closest("#kubb-vip-player")) continue;
      out.push(v);
    }
    return out;
  }

  function pauseSite() {
    SITE_PAUSED = [];
    var list = siteVideos();
    for (var i = 0; i < list.length; i++) {
      try {
        if (!list[i].paused) { SITE_PAUSED.push(list[i]); list[i].pause(); }
      } catch (e) {}
    }
  }

  function resumeSite() {
    for (var i = 0; i < SITE_PAUSED.length; i++) {
      try {
        var pr = SITE_PAUSED[i].play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
    SITE_PAUSED = [];
  }

  function overlayOpen() {
    return !!document.getElementById("kubb-vip-player");
  }

  function closePlayer() {
    var w = document.getElementById("kubb-vip-player");
    if (w) w.remove();
    if (pauseWatch) { clearInterval(pauseWatch); pauseWatch = 0; }
    resumeSite();
    /* 关掉后允许再开同一条地址；不重置会出现「点播放没反应」 */
    LAST_SRC = "";
  }

  var LAST_SRC = "";

  function openPlayer(src, kind) {
    if (!src) { toast("还没抓到地址"); return; }
    /* 同一条地址已经在放就别重建 DOM——重建会从头开始，看着像「一直在跳」 */
    if (src === LAST_SRC && overlayOpen()) return;
    LAST_SRC = src;
    var old = document.getElementById("kubb-vip-player");
    if (old) old.remove();
    try { pauseSite(); startPauseWatch(); } catch (e) {}

    var wrap = document.createElement("div");
    wrap.id = "kubb-vip-player";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483646;background:#000;display:flex;" +
      "flex-direction:column;align-items:center;justify-content:center";

    var bar = document.createElement("div");
    bar.style.cssText = "position:absolute;top:0;left:0;right:0;height:44px;display:flex;gap:8px;" +
      "align-items:center;padding:0 12px;background:rgba(18,18,18,.92);color:#ddd;font:13px system-ui";
    var label = document.createElement("span");
    label.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    label.textContent = (STATE.title || STATE.mediaKey || "直链") + " · " + src.slice(0, 60);
    bar.appendChild(label);

    function mkBtn(text, bg, fn) {
      var b = document.createElement("button");
      b.textContent = text;
      b.style.cssText = "background:" + bg + ";color:#fff;border:0;border-radius:6px;" +
        "padding:6px 12px;cursor:pointer;font:13px system-ui";
      b.onclick = fn;
      bar.appendChild(b);
    }
    mkBtn("复制地址", "#2b6cff", function () { copy(src); });
    mkBtn("外部打开", "#475569", function () { window.open(src, "_blank"); });
    mkBtn("关闭", "#c0392b", function () { closePlayer(); });

    var video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.style.cssText = "max-width:100%;max-height:calc(100% - 44px);background:#000";
    wrap.append(bar, video);
    document.body.appendChild(wrap);

    if (kind === "dash") {
      var d = document.createElement("script");
      d.src = "https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js";
      d.onload = function () {
        try {
          window.dashjs.MediaPlayer().create().initialize(video, src, true);
        } catch (e) { toast("dash.js 初始化失败，可用外部播放器打开该地址"); }
      };
      d.onerror = function () { toast("dash.js 加载失败，用 VLC / PotPlayer 打开该地址"); };
      document.head.appendChild(d);
      return;
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else {
      var s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js";
      s.onload = function () {
        try {
          var h = new window.Hls({ lowLatencyMode: false });
          h.loadSource(src);
          h.attachMedia(video);
        } catch (e) { toast("hls.js 初始化失败，复制直链用外部播放器"); }
      };
      s.onerror = function () { toast("hls.js 加载失败，复制直链用外部播放器"); };
      document.head.appendChild(s);
    }
  }

  /* ---------------- 多源高清：按片名去公开采集接口找 1080p 源 ----------------
     酷播的 1080P/4K 档地址由服务端签发，未登录只给 576P，前端补不出来。
     这里改用「片名」去公开 CMS 采集接口（macCMS 标准 /api.php/provide/vod/）搜同名片，
     这些源普遍是 1920x800 / 1920x1080 的 HLS 且 CDN 不鉴权、ACAO:*。

     为什么不用 fetch 直连：那三个接口不发 Access-Control-Allow-Origin，
     页面里 fetch 会被同源策略挡死；GM_xmlhttpRequest 不走 CORS。 */

  var HD_SOURCES = [
    { id: "md", name: "魔都", api: "https://www.mdzyapi.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "bdzy", name: "暴风", api: "https://api.apibdzy.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "rycj", name: "如意", api: "https://cj.rycjapi.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "hny", name: "红牛", api: "https://www.hongniuzy2.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "lz", name: "量子", api: "https://cj.lziapi.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "ffzy", name: "非凡", api: "https://cj.ffzyapi.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "bfzy", name: "百度", api: "https://bfzyapi.com/api.php/provide/vod/?ac=detail&wd=" },
    { id: "jszy", name: "极速", api: "https://jszyapi.com/api.php/provide/vod/?ac=detail&wd=" }
  ];

  function hdGet(url, binary) {
    return new Promise(function (resolve) {
      var done = false;
      var fin = function (v) { if (!done) { done = true; resolve(v); } };
      var to = setTimeout(function () { fin({ ok: false, err: "timeout" }); }, 15000);
      try {
        if (typeof GM_xmlhttpRequest === "function") {
          GM_xmlhttpRequest({
            method: "GET", url: url, timeout: 14000,
            responseType: binary ? "arraybuffer" : "text",
            onload: function (r) {
              clearTimeout(to);
              var ok = r.status >= 200 && r.status < 300;
              fin({ ok: ok, status: r.status, err: ok ? "" : ("http" + r.status), text: binary ? "" : String(r.responseText || ""), buf: binary ? r.response : null });
            },
            onerror: function (e) { clearTimeout(to); fin({ ok: false, err: "net" + ((e && e.status) || "") }); },
            ontimeout: function () { clearTimeout(to); fin({ ok: false, err: "timeout" }); }
          });
        } else {
          fetch(url, { credentials: "omit" }).then(function (r) {
            clearTimeout(to);
            return (binary ? r.arrayBuffer() : r.text()).then(function (v) {
              fin({ ok: r.ok, status: r.status, text: binary ? "" : String(v), buf: binary ? v : null });
            });
          }).catch(function () { clearTimeout(to); fin({ ok: false, err: "cors" }); });
        }
      } catch (e) { clearTimeout(to); fin({ ok: false, err: "throw" }); }
    });
  }

  /* m3u8 → 第一条可拉的分片地址；master 则取 RESOLUTION 最高的变体 */
  function hdPickVariant(text, base) {
    /* 绝对化必须区分「站内绝对路径 /xxx」和「同目录相对路径 xxx」：
       魔都的 master 写的是 /20261206/<id>/1788kb/hls/index.m3u8（以 / 开头），
       旧实现把它当相对路径拼到 base 目录后面 → 变成 /20261206/<id>/20261206/<id>/... → 404，
       于是「明明有 1920x1080 的源却探测失败」。 */
    var abs = function (u) {
      u = String(u || "").trim();
      if (/^https?:/i.test(u)) return u;
      if (/^\/\//.test(u)) return "https:" + u;
      try { return new URL(u, base).toString(); } catch (e) {}
      if (u.charAt(0) === "/") return base.replace(/^(https?:\/\/[^/]+).*$/i, "$1") + u;
      return base.replace(/[^/]*$/, "") + u.replace(/^\.\//, "");
    };
    if (/#EXT-X-STREAM-INF/i.test(text)) {
      var ls = String(text).split(/\r?\n/), best = null, bestPx = -1;
      for (var i = 0; i < ls.length; i++) {
        if (!/^#EXT-X-STREAM-INF/i.test(ls[i])) continue;
        var m = /RESOLUTION=(\d+)x(\d+)/i.exec(ls[i]);
        var px = m ? parseInt(m[1], 10) * parseInt(m[2], 10) : 0;
        var uri = (ls[i + 1] || "").trim();
        if (uri && px > bestPx) { bestPx = px; best = abs(uri); }
      }
      return { kind: "master", next: best, res: bestPx > 0 ? Math.round(Math.sqrt(bestPx * 1.0)) : 0 };
    }
    var lines = String(text).split(/\r?\n/).filter(function (l) { return l && l.charAt(0) !== "#"; });
    return { kind: "media", next: lines.length ? abs(lines[0]) : "", res: 0, segs: (String(text).match(/#EXTINF/g) || []).length };
  }

  /* 从 TS 分片里读 H.264 SPS，拿到真实分辨率（和站内 576P 对比才有意义） */
  function hdSps(buf, DataViewCtor) {
    try {
      var u8 = new Uint8Array(buf);
      var i, start = -1;
      for (i = 0; i + 4 < u8.length; i++) {
        if (u8[i] === 0 && u8[i + 1] === 0 && (u8[i + 2] === 1 || (u8[i + 2] === 0 && u8[i + 3] === 1))) {
          var s = u8[i + 2] === 1 ? i + 3 : i + 4;
          if ((u8[s] & 0x1f) === 7) { start = s; break; }
        }
      }
      if (start < 0) return null;
      var raw = [], j;
      for (j = start + 1; j < Math.min(u8.length, start + 400); j++) raw.push(u8[j]);
      var rbsp = [];
      for (j = 0; j < raw.length; j++) {
        if (j >= 2 && raw[j] === 3 && raw[j - 1] === 0 && raw[j - 2] === 0) continue;
        rbsp.push(raw[j]);
      }
      var bit = 0;
      var rb = function () { var b = (rbsp[bit >> 3] >> (7 - (bit & 7))) & 1; bit++; return b; };
      var rbs = function (n) { var v = 0; for (var k = 0; k < n; k++) v = (v << 1) | rb(); return v; };
      var ue = function () { var z = 0; while (rb() === 0 && z < 32) z++; return z === 0 ? 0 : Math.pow(2, z) - 1 + rbs(z); };
      var profile = rbs(8); rbs(8); rbs(8); ue();
      var chroma = 1;
      if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].indexOf(profile) >= 0) {
        chroma = ue(); if (chroma === 3) rb(); ue(); ue(); rb();
        if (rb()) for (var k2 = 0; k2 < (chroma !== 3 ? 8 : 12); k2++) if (rb()) for (var j2 = 0; j2 < (chroma !== 3 ? 6 : 8); j2++) ue();
      }
      ue();
      var poc = ue();
      if (poc === 0) ue();
      else if (poc === 1) { rb(); ue(); ue(); for (var k3 = 0; k3 < 2; k3++) ue(); }
      ue(); rb();
      var wMbs = ue() + 1, hUnits = ue() + 1, frame = rb(); if (!frame) rb(); rb();
      var cl = 0, cr = 0, ct = 0, cb = 0;
      if (rb()) { cl = ue(); cr = ue(); ct = ue(); cb = ue(); }
      var subW = (chroma === 1 || chroma === 2) ? 2 : 1;
      var subH = chroma === 1 ? 2 : 1;
      return {
        w: wMbs * 16 - (cl + cr) * subW,
        h: hUnits * 16 * (2 - frame) - (ct + cb) * subH * (2 - frame)
      };
    } catch (e) { return null; }
  }

  /* 快速探测：只验证 m3u8 可达（最多下钻 1 层），不拉分片解 SPS —— 这是之前「很慢」的根源。
     真实分辨率只在用户点「播放」时按需解一次（见 hdSpsOnDemand）。 */
  function hdProbe(url) {
    return hdGet(url, false).then(function (r) {
      if (!r.ok || !r.text) return { url: url, err: r.err || ("http" + r.status) };
      if (r.text.charAt(0) !== "#") return { url: url, err: "notm3u8" };
      var v = hdPickVariant(r.text, url);
      var mres = /RESOLUTION=(\d+)x(\d+)/i.exec(r.text);
      var got = mres ? { w: parseInt(mres[1], 10), h: parseInt(mres[2], 10) } : null;
      if (v.kind === "master" && v.next) {
        return hdGet(v.next, false).then(function (rr) {
          if (!rr.ok || !rr.text) return { url: url, err: rr.err || ("http" + rr.status) };
          /* 有些站点只在变体里写 RESOLUTION（master 里是 NAME="TC"），两层都要看 */
          if (!got) {
            var m2 = /RESOLUTION=(\d+)x(\d+)/i.exec(rr.text);
            if (m2) got = { w: parseInt(m2[1], 10), h: parseInt(m2[2], 10) };
          }
          return { url: url, ok: true, res: got, chain: [url, v.next] };
        });
      }
      return { url: url, ok: true, res: got, chain: [url] };
    });
  }

  /* 按需解析 SPS：播放前对首选源做一次，拿到真实宽高 */
  function hdSpsOnDemand(url) {
    return hdGet(url, false).then(function (r) {
      if (!r.ok || !r.text) return null;
      var step = function (cur, depth) {
        if (!cur || depth > 2) return Promise.resolve(null);
        return hdGet(cur, false).then(function (rr) {
          if (!rr.ok || !rr.text || rr.text.charAt(0) !== "#") return null;
          var vv = hdPickVariant(rr.text, cur);
          if (vv.kind === "master" && vv.next) return step(vv.next, depth + 1);
          if (!vv.next) return null;
          return hdGet(vv.next, true).then(function (sg) {
            if (sg.ok && sg.buf) return hdSps(sg.buf, null);
            return null;
          });
        });
      };
      return step(url, 0);
    });
  }

  /* 片名清洗：酷播标题常带「（粤语）」「[电影解说]」这类后缀 */
  function hdCleanTitle(t) {
    return String(t || "")
      .replace(/[（(][^)）]*[)）]/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .replace(/[\s\u3000]+/g, "")
      .trim();
  }

  /* 站点标题里混着三样东西：真片名 + 集数（20261204/第12期）+ 站点话术（免费在线观看-酷播）。
     采集站只认干净片名，所以先把集数/话术整段切掉，再按季数展开成 3 种写法。 */
  var HD_CUT = /(20\d{6}|\d{8}|第\s*\d+\s*[期集话]|先导片?|花絮[^\s-]*|预告片?|回顾特辑|回顾|纯享|抢先版?|加更版?|沉浸版?|彩蛋|特辑|直播回放|免费在线观看|在线观看|在线播放|酷播|高清完整版|完整版|未删减|HD中字|蓝光)/;
  var HD_CN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

  function hdCandidates() {
    var raw = [];
    function push(x) { x = String(x || ""); if (x && raw.indexOf(x) < 0) raw.push(x); }
    push(STATE.title);
    try { push(document.title); } catch (e) {}
    try {
      var h = document.querySelector("h1, .player-title");
      if (h) push(h.textContent);
    } catch (e) {}
    try {
      var m = document.querySelector(".media-title, .video-title, .detail-title");
      if (m) push(m.textContent);
    } catch (e) {}

    var out = [];
    function add(n) {
      n = hdCleanTitle(n).replace(/^[-–—|｜·:：\s]+|[-–—|｜·:：\s]+$/g, "");
      if (!n || n.length < 2) return;
      if (/^\d+$/.test(n)) return;
      if (/^(酷播|高清|超清|蓝光|免费|在线观看)$/.test(n)) return;
      if (out.indexOf(n) < 0) out.push(n);
    }
    /* 同一个片名按季数展开成采集站可能用的三种写法：
       喜人奇妙夜第3季 / 喜人奇妙夜3 / 喜人奇妙夜第三季 —— 实测这三家分别认不同的写法
       （魔都·百度只认「喜人奇妙夜3」，红牛·极速只认「喜人奇妙夜第三季」），
       少问一个就漏一家源。 */
    function addSeasons(n) {
      add(n);
      var sp = hdSplitSeason(n);
      if (!sp.season || !sp.base || sp.season > 10) return;
      add(sp.base + sp.season);
      add(sp.base + "第" + sp.season + "季");
      if (HD_CN[sp.season]) add(sp.base + "第" + HD_CN[sp.season] + "季");
    }
    raw.forEach(function (x) {
      var s = String(x);
      /* 从第一个「集数 / 站点话术」标记处截断，留下前面的片名 */
      var cut = s.search(HD_CUT);
      if (cut > 0) addSeasons(s.slice(0, cut));
      /* 破折号分段里的每一段也都试一次（"空枪-免费在线观看-酷播" 这类） */
      s.split(/[-–—|｜/\\·,，:：]+/).forEach(function (seg) {
        var c2 = seg.search(HD_CUT);
        if (c2 > 0) addSeasons(String(seg).slice(0, c2));
        else if (c2 < 0) addSeasons(seg);
      });
      var cut2 = s.search(HD_CUT);
      addSeasons(cut2 > 0 ? s.slice(0, cut2) : s);
    });
    /* 干净的片名排前面：带中文、长度适中、不带集数日期、不带站点话术。
       短名（「空枪」）加权，别让长标题把它挤下去。 */
    var score = function (n) {
      var s = 0;
      if (/[\u4e00-\u9fa5]/.test(n)) s += 4;
      if (n.length >= 3) s += 2;
      if (/\d{6,}/.test(n)) s -= 6;
      if (/酷播|在线观看|免费/.test(n)) s -= 5;
      if (/^[\u4e00-\u9fa5]{2,4}$/.test(n)) s += 3;
      return s;
    };
    out.sort(function (a, b) {
      var sa = score(a), sb = score(b);
      if (sa !== sb) return sb - sa;
      return a.length - b.length;
    });
    return out.slice(0, 4);
  }

  /* ---------------- 季数归一 ----------------
     「喜人奇妙夜第3季」在采集站里有三种写法：喜人奇妙夜3 / 喜人奇妙夜第三季 / 喜人奇妙夜第3季。
     更要紧的是反向坑：只看「前缀包含」会把「喜人奇妙夜」（第 1 季，2024 年那档）
     和「喜人奇妙夜2」也算命中，于是第 3 季的页面搜出 2024 年的旧集，看着完全不相干。
     所以先把名字拆成「片名 + 季数」再比。 */
  var HD_CN_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

  function hdSplitSeason(name) {
    var s = hdCleanTitle(name).replace(/[\s\u3000]+/g, "");
    var season = 0;
    var base = s;
    var m = /第\s*([0-9]{1,2}|[一二三四五六七八九十]{1,2})\s*[季部]/.exec(s);
    if (!m) m = /(?:^|[^0-9])([0-9]{1,2})\s*[季部]/.exec(s);
    if (!m) m = /season\s*([0-9]{1,2})/i.exec(s);
    if (m) {
      var raw = m[1];
      season = /^[0-9]+$/.test(raw) ? Number(raw) : (HD_CN_NUM[raw] || 0);
      base = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).replace(/^[-–—|｜·:：]+|[-–—|｜·:：]+$/g, "");
    }
    /* 「喜人奇妙夜3」这种把季数直接缀在片名后的写法（只认 2-9 的单数字，
       避免把「流浪地球2023」的年份切成季数） */
    if (!season) {
      var m2 = /^(.*[\u4e00-\u9fa5])([2-9])$/.exec(s);
      /* 「歌手2024」这类以年份结尾的名字不能按季数切（会切出 base=歌手20、season=4），
         所以要求尾数字前面不是数字，且剥掉后不是以数字收尾。 */
      if (m2 && !/\d$/.test(m2[1])) { season = Number(m2[2]); base = m2[1]; }
    }
    /* 名字里混进来的日期/期数在比片名时没有意义 */
    base = base.replace(/20\d{2}[-/.]?\d{1,2}[-/.]?\d{1,2}.*$/, "").replace(/第?\d{6,}期?.*$/, "");
    return { base: base, season: season, raw: s };
  }

  /* 采集站的 vod_name 往往带「沉浸版」「加更版」这类尾巴（hdCleanTitle 已剥括号），
     剩下的靠片名双向包含，但季数必须对得上。 */
  function hdMatch(vn, names) {
    if (!vn) return "";
    var cand = hdSplitSeason(vn);
    if (!cand.base) return "";
    for (var i = 0; i < names.length; i++) {
      var q = hdSplitSeason(names[i]);
      if (!q.base) continue;
      if (q.season !== cand.season) {
        /* 只放行一种：问「第1季」时，采集站常把它写成不带季数的原名 */
        if (!(q.season === 1 && cand.season === 0)) continue;
      }
      if (cand.base === q.base) return names[i];
      if (q.base.length >= 3 && cand.base.indexOf(q.base) === 0) return names[i];
      if (cand.base.length >= 3 && q.base.indexOf(cand.base) === 0) return names[i];
    }
    return "";
  }

  /* 从「20261204(抢鲜版)」里抠出日期 key 和版本词（抢鲜/加更/沉浸/上/下） */
  /* 「第20261204期」里的日期已经用 date 比过了，再从里面抠「期」当 tag 只会让同一天的
     两集互不相等（先导片 vs 花絮特辑），所以 tag 只留真正的版本词。 */
  var HD_EP_TAG = /先导|抢鲜|提前看|加更|沉浸|普通|正片|纯享|花絮|特辑|预告|彩蛋/g;
  function hdEpTag(s) {
    var t = (String(s || "").match(HD_EP_TAG) || []).join("");
    if (/上$/.test(String(s || "")) || /[（(]上[）)]/.test(String(s || ""))) t += "上";
    if (/下$/.test(String(s || "")) || /[（(]下[）)]/.test(String(s || ""))) t += "下";
    return t;
  }

  function hdEpisodeKey(t) {
    var s = String(t || "");
    var m = /(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})/.exec(s) || /((?:19|20)\d{2})(\d{2})(\d{2})/.exec(s);
    var date = m ? (m[1] + m[2] + m[3]) : "";
    return { date: date, tag: hdEpTag(s) };

  }

  /* 集匹配分：日期命中 +3，版本词命中 +2，同一天但是另一种内容（先导片 vs 花絮特辑）倒扣 2。
     这是用户报「搜到的视频完全不相干」的第二层原因——同日期的高分辨率花絮会把正片挤掉。 */
  function hdEpScore(label, ep) {
    if (!ep || !ep.date) return 0;
    var s = String(label || "");
    var d = /(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})/.exec(s) || /((?:19|20)\d{2})(\d{2})(\d{2})/.exec(s);
    var ld = d ? (d[1] + d[2] + d[3]) : "";
    var sc = 0;
    if (ld && ld === ep.date) sc += 3;
    var lt = hdEpTag(s);
    if (lt && lt === ep.tag) sc += 2;
    else if (ld && ld === ep.date && lt && ep.tag && lt.indexOf(ep.tag) < 0 && ep.tag.indexOf(lt) < 0) sc -= 2;
    return sc;
  }

  /* 后台静默扫描时不能弹一堆 toast（用户正在看片），所有进度提示走这里 */
  function say(msg) {
    if (STATE.hd && STATE.hd.silent) return;
    toast(msg);
  }

  /* 探测是逐条返回的：面板和浮层都要跟着刷新，否则用户看到的永远是第一秒的快照 */
  function hdRefresh() {
    render();
    try { if (typeof window.__kubbVipHdPaint === "function") window.__kubbVipHdPaint(); } catch (e) {}
  }

  /* ---------------- 底部提示条：问要不要跳到同名高清源 ----------------
     半透明贴底，5 秒不动自动消失；点「立即跳转」才换源，不点就继续留在站内档位。 */
  var askBar = null, askTimer = 0;

  function promptBar(text, btnText, onGo) {
    try {
      if (askBar && askBar.parentNode) askBar.remove();
      if (askTimer) clearTimeout(askTimer);
      var bar = document.createElement("div");
      bar.id = "kubb-vip-ask";
      bar.style.cssText = "position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483644;" +
        "display:flex;align-items:center;gap:10px;max-width:min(92vw,560px);" +
        "background:rgba(15,23,42,.78);color:#e5e7eb;border:1px solid rgba(148,163,184,.35);" +
        "border-radius:10px;padding:9px 12px;font:13px/1.4 system-ui;" +
        "box-shadow:0 8px 26px rgba(0,0,0,.45);backdrop-filter:blur(6px)";
      var span = document.createElement("span");
      span.textContent = text;
      span.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis";
      var go = document.createElement("button");
      go.textContent = btnText;
      go.style.cssText = "background:#0f766e;color:#fff;border:0;border-radius:7px;padding:5px 11px;" +
        "cursor:pointer;font:12px/1.3 system-ui;white-space:nowrap";
      go.onclick = function () { hideBar(); try { onGo(); } catch (e) {} };
      var no = document.createElement("button");
      no.textContent = "\u00d7";
      no.style.cssText = "background:transparent;color:#94a3b8;border:0;cursor:pointer;font:14px/1 system-ui;padding:0 2px";
      no.onclick = hideBar;
      bar.append(span, go, no);
      document.body.appendChild(bar);
      askBar = bar;
      askTimer = setTimeout(hideBar, 5000);
    } catch (e) {}
  }

  function hideBar() {
    if (askTimer) { clearTimeout(askTimer); askTimer = 0; }
    if (askBar && askBar.parentNode) askBar.remove();
    askBar = null;
  }

  /* 只在高于 576P 时动作：站内最高就是 576P，等于它没有意义 */
  function pickAbove576(list, jump, gen) {
    var okList = (list || []).filter(function (x) { return x.ok; });
    var area = function (x) { return x.res ? x.res.w * x.res.h : 0; };
    var need = okList.filter(function (x) { return !x.res; }).slice(0, 3);
    Promise.all(need.map(function (x) {
      return hdSpsOnDemand(x.url).then(function (sp) {
        if (sp && sp.w > 0) x.res = sp;
      }).catch(function () {});
    })).then(function () {
      /* 换片了就别再拿上一部片的候选去盖新片 */
      if (gen !== undefined && gen !== GEN) return;
      var better = okList.filter(function (x) { return area(x) > 1024 * 576; });
      /* 同一天的另一条内容（先导片 vs 花絮特辑 vs 正片）即使 1080P 也不是用户要看的这一集。
         有「这一段日期+版本词都对得上」的源时，只在这些里面挑。 */
      var onEpisode = better.filter(function (x) {
        return hdEpScore(x.label || "", hdEpisodeKey(STATE.ep || STATE.title || "")) >= 3;
      });
      if (onEpisode.length) better = onEpisode;
      /* 预告/花絮/解说即使 1920x1080 也不是正片，有正片就绝不推它们 */
      var isTrailer = function (x) {
        return /预告|片花|花絮|解说|TC|TS|抢先/i.test(String(x.label) + " " + String(x.remark));
      };
      var mainOnly = better.filter(function (x) { return !isTrailer(x); });
      if (mainOnly.length) better = mainOnly;
      better.sort(function (x, y) { return area(y) - area(x); });
      hdRefresh();
      if (!better.length) {
        /* 这一集确实没有更高的源：记下来，之后点档位不再重跑搜索（用户抱怨的「一直跳」） */
        QUAL.noBetterKey = STATE.mediaKey || "";
        say("同名源里没有高于 576P 的，已留在站内档位");
        return;
      }
      var t = better[0];
      var res = t.res ? (t.res.w + "x" + t.res.h) : "高清";
      if (jump) {
        say("跳到 " + t.site + " " + res);
        setTimeout(function () { jumpTo(better, 0, gen); }, 120);
        return;
      }
      promptBar("找到 " + t.site + " " + res + " 同名源", "立即跳转", function () {
        if (gen !== undefined && gen !== GEN) return;
        jumpTo(better, 0, gen);
      });
    });
  }

  /* 换源后若解码失败（H.265 / 坏分片）自动试下一个，直到放得出来为止 */
  var jumpSeq = 0;

  function jumpTo(list, i, gen) {
    if (gen !== undefined && gen !== GEN) return;
    var seq = ++jumpSeq;
    if (!list || i >= list.length) {
      if (i > 0) toast("这些同名源都放不出来，已全部试过");
      return;
    }
    var t = list[i];
    var res = t.res ? (t.res.w + "x" + t.res.h) : "高清";
    toast("试 " + t.site + " " + res + (i ? "（第 " + (i + 1) + " 个）" : ""));
    openPlayer(t.url, "hls");
    var tries = 0;
    var timer = setInterval(function () {
      if (seq !== jumpSeq) { clearInterval(timer); return; }
      if (gen !== undefined && gen !== GEN) { clearInterval(timer); return; }
      tries++;
      var w = document.getElementById("kubb-vip-player");
      var vd = w && w.querySelector("video");
      if (!w || !vd) { if (tries > 8) clearInterval(timer); return; }
      if (vd.videoWidth > 0 && !vd.error) { clearInterval(timer); return; }
      if (vd.error || tries > 10) {
        clearInterval(timer);
        /* 续试下一条也要带上这一代，否则换片后这条重试会把浮层盖到新片上 */
        jumpTo(list, i + 1, gen);
      }
    }, 900);
  }

  /* ---------------- 进播放页后台静默搜一遍 ----------------
     抓到真实档位（说明视频已经在播）后自动跑一次 hdSearch：不弹 toast、不弹浮层，
     只在搜到 >576P 时用底部提示条问一句。同一个 mediaKey 只搜一次。 */
  var autoScanKey = "", autoScanTimer = 0;

  function scheduleAutoscan() {
    if (!CFG.hd || !STATE.captured || !STATE.mediaKey) return;
    if (autoScanKey === STATE.mediaKey) return;
    if (STATE.hd && STATE.hd.status === "loading") return;
    if (autoScanTimer) return;
    var gen = GEN, key = STATE.mediaKey;
    autoScanTimer = setTimeout(function () {
      autoScanTimer = 0;
      if (gen !== GEN) return; /* 这 2.5 秒里已经换片了 */
      if (!CFG.hd || !STATE.captured) return;
      if (key !== STATE.mediaKey) return;
      var names = hdCandidates();
      if (!names.length) return;
      if (autoScanKey === STATE.mediaKey) return;
      autoScanKey = STATE.mediaKey;
      STATE.hd = STATE.hd || {};
      STATE.hd.silent = 1;
      STATE.hd.ask = 1;
      STATE.hd.gen = GEN;
      hdSearch();
    }, 2500);
  }

  function hdSearch() {
    var names = hdCandidates();
    var name = names[0] || "";
    if (!name) { toast("还没拿到片名，先让页面播一下"); return; }
    var epKey = hdEpisodeKey(STATE.ep || (/(\d{8})/.test(String(STATE.title || "")) ? STATE.title : ""));
    /* auto（一键直连）必须跨过这次重置，否则按钮设完标志立刻被自身清掉 */
    var autoKeep = (STATE.hd && STATE.hd.auto) || 0;
    var silentKeep = (STATE.hd && STATE.hd.silent) || 0;
    var askKeep = (STATE.hd && STATE.hd.ask) || 0;
    /* 这一次搜索属于哪一代：回调回来时若用户已经换片，整批结果直接丢弃 */
    var gen = GEN;
    var myKey = STATE.mediaKey;
    STATE.hd = { status: "loading", name: name, names: names, ep: epKey, list: [], best: null, diag: [], auto: autoKeep, silent: silentKeep, ask: askKeep, gen: gen };
    hdRefresh();

    var jobs = [];
    HD_SOURCES.forEach(function (src) {
      src.found = [];
      src.note = "";
      src.hits = 0;
      names.slice(0, 3).forEach(function (nm) {
        jobs.push(hdGet(src.api + encodeURIComponent(nm), false).then(function (r) {
          if (!r.ok) { if (!src.note) src.note = "http" + (r.status || r.err || ""); return; }
          var j = null;
          try { j = JSON.parse(r.text); } catch (e) { if (!src.note) src.note = "badjson"; return; }
          var list = Array.isArray(j.list) ? j.list : [];
          list.forEach(function (v) { src.found.push(v); });
        }).catch(function () { if (!src.note) src.note = "err"; }));
      });
    });

    Promise.all(jobs).then(function () {
      if (gen !== GEN) {
        console.log("[kubb] 已换片，丢弃上一轮的搜索结果");
        /* 别让面板永远停在「搜索中…」 */
        if (STATE.hd && STATE.hd.gen === gen) STATE.hd.status = "idle";
        try { hdRefresh(); } catch (e) {}
        return;
      }
      if (myKey && STATE.mediaKey && myKey !== STATE.mediaKey) return;
      var all = [];
      HD_SOURCES.forEach(function (src) {
        var matched = 0;
        (src.found || []).forEach(function (v) {
          var vn = hdCleanTitle(v.vod_name || "");
          var hit = hdMatch(vn, names);
          if (!hit) return;
          matched++;
          var labs = String(v.vod_play_from || "").split("$$$");
          String(v.vod_play_url || "").split("$$$").forEach(function (grp, gi) {
            String(grp).split("#").forEach(function (seg) {
              var p = seg.split("$");
              if (p.length < 2 || !/^https?:/.test(p[1])) return;
              if (!/\.m3u8/i.test(p[1])) return;
              all.push({
                site: src.name, from: labs[gi] || "", label: p[0] || "", url: p[1],
                remark: String(v.vod_remarks || ""), match: hit, res: null, err: "", epScore: hdEpScore(p[0] || "", epKey)
              });
            });
          });
        });
        STATE.hd.diag.push({ site: src.name, hits: matched, note: src.note || "" });
        src.found = null;
      });

      var seen = {}, uniq = [];
      all.forEach(function (x) { if (!seen[x.url]) { seen[x.url] = 1; uniq.push(x); } });
      STATE.hd.list = uniq;
      STATE.hd.status = uniq.length ? "ok" : "empty";
      hdRefresh();
      if (!uniq.length) { say("公开源里没搜到「" + names.slice(0, 2).join(" / ") + "」"); return; }

      /* 探测真实分辨率：并发 3 条，边探边刷新浮层（全串行 13 条要 50 秒以上） */
      var idx = 0;
      var inflight = 0;
      var finished = 0;
      var pump = function () {
        if (gen !== GEN) return;
        /* 只探前 12 条时 finished 永远追不上 uniq.length（15 条就会卡在 ok 状态不出结果），
           真正的完成条件是「没有在飞 + 已无待探」，两个都要判。 */
        if (inflight === 0 && (finished >= uniq.length || idx >= uniq.length || idx > 12)) {
          /* 预告/花絮/解说这类短流即使分辨率高也压到最后，
             否则「暴风 TC 1920x1080」会排在正片 HD 1920x800 前面。 */
          var penalty = function (x) {
            return /预告|片花|花絮|解说|TC|TS|抢先/i.test(String(x.label) + " " + String(x.remark)) ? 1 : 0;
          };
          uniq.sort(function (a, b) {
            var sa = (a.epScore || 0) - (b.epScore || 0);
            if (sa !== 0) return -sa;
            var oa = a.ok ? 1 : 0, ob = b.ok ? 1 : 0;
            if (oa !== ob) return ob - oa;
            var pa = penalty(a), pb = penalty(b);
            if (pa !== pb) return pa - pb;
            var ra = a.res ? a.res.w * a.res.h : 0, rbb = b.res ? b.res.w * b.res.h : 0;
            return rbb - ra;
          });
          STATE.hd.best = uniq[0] || null;
          for (var bi = 0; bi < uniq.length; bi++) { if (uniq[bi].ok) { STATE.hd.best = uniq[bi]; break; } }
          STATE.hd.status = "done";
          hdRefresh();
          if (STATE.hd.best) say("找到 " + uniq.length + " 条源" + (STATE.hd.best.res ? "，最高 " + STATE.hd.best.res.w + "x" + STATE.hd.best.res.h : ""));
          /* 只认高于 576P 的源（站内最高就是 576P，等于或更低没意义）。
             很多源 master 只写 NAME="HD" 没有 RESOLUTION，先解一次 SPS 拿真实宽高。
             模式二选一：auto=1 直接跳；否则弹底部提示条问用户。 */
          if (gen !== GEN) return;
          if (STATE.hd.auto || STATE.hd.ask) {
            var wasAuto = !!STATE.hd.auto;
            STATE.hd.auto = 0;
            STATE.hd.ask = 0;
            pickAbove576(uniq, wasAuto, gen);
          }
          return;
        }
        /* 命中多的时候一条一条探会拖到几分钟：先按集匹配分排，只探前 12 条、并发 5，
           探测只验 m3u8 可达（不拉分片），剩下的直接按站点顺序排在后面（用户仍可点播放）。 */
        uniq.sort(function (a, b) { return (b.epScore || 0) - (a.epScore || 0); });
        while (inflight < 5 && idx < uniq.length && idx <= 12) {
          (function (it) {
            inflight++;
            hdProbe(it.url).then(function (p) {
              it.res = p.res || null;
              it.ok = !!p.ok;
              it.err = p.err || (p.ok ? "" : "fail");
            }).catch(function () { it.err = "fail"; }).then(function () {
              inflight--;
              finished++;
              hdRefresh();
              pump();
            });
          })(uniq[idx++]);
        }
      };
      pump();
    });
  }

  /* 浮层只建一次，之后由 paint() 就地刷新 —— 探测是逐条完成的，
     每次整块重建会让用户正在点的「播放」按钮跳走。 */
  function openHD() {
    var old = document.getElementById("kubb-vip-hd");
    if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.id = "kubb-vip-hd";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483646;background:rgba(10,10,12,.96);" +
      "display:flex;flex-direction:column;padding:16px;color:#e5e7eb;font:13px system-ui;overflow:auto";
    var title = document.createElement("div");
    title.style.cssText = "font:16px system-ui;margin-bottom:10px;color:#fff";
    wrap.appendChild(title);

    var list = document.createElement("div");
    list.style.cssText = "display:flex;flex-direction:column;gap:8px";
    var foot = document.createElement("div");
    foot.style.cssText = "color:#6b7280;font:12px system-ui;margin-top:8px";

    function paint() {
      var hd = STATE.hd || { list: [] };
      var nm = (hd.names && hd.names.length) ? hd.names.slice(0, 2).join(" / ") : (hd.name || "");
      title.textContent = "多源高清 · " + (nm || "（先播一下拿到片名）");
      while (list.firstChild) list.removeChild(list.firstChild);
      var probeLeft = 0;
      if (!hd.list || !hd.list.length) {
        var empty = document.createElement("div");
        empty.textContent = hd.status === "loading" ? "搜索中…" : "没有结果，点下面按钮重搜";
        empty.style.cssText = "color:#9ca3af";
        list.appendChild(empty);
        if (hd.diag && hd.diag.length) {
          var dg = document.createElement("div");
          dg.style.cssText = "color:#64748b;font:11px/1.6 system-ui;margin-top:6px";
          dg.textContent = "试过：" + ((hd.names || []).slice(0, 3).join(" / ") || "-") + " ｜ " +
            hd.diag.map(function (x) { return x.site + " " + x.hits + (x.note ? "(" + x.note + ")" : ""); }).join(" \u00b7 ");
          list.appendChild(dg);
        }
      } else {
        hd.list.forEach(function (it) {
          if (!it.res && !it.ok && !it.err) probeLeft++;
          var row = document.createElement("div");
          row.style.cssText = "display:flex;gap:10px;align-items:center;background:#1f2937;border-radius:8px;padding:8px 10px";
          var tag = document.createElement("b");
          var resTxt = it.res ? (it.res.w + "x" + it.res.h) : (it.ok ? "可播" : (it.err ? "\u2717" : "\u2026"));
          tag.textContent = resTxt;
          tag.style.cssText = "color:" + ((it.res && it.res.h >= 720) || it.ok ? "#34d399" : "#9ca3af") + ";min-width:82px";
          var meta = document.createElement("span");
          meta.textContent = (it.epScore > 0 ? "\u2605 " : "") + it.site + " \u00b7 " + it.label + (it.remark ? " \u00b7 " + it.remark : "");
          meta.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cbd5e1";
          var play = document.createElement("button");
          play.textContent = "播放";
          play.style.cssText = "background:#7c3aed;color:#fff;border:0;border-radius:6px;padding:5px 12px;cursor:pointer";
          play.onclick = function () {
            wrap.remove();
            openPlayer(it.url, "hls");
            if (!it.res) hdSpsOnDemand(it.url).then(function (sp) { if (sp) { it.res = sp; try { if (typeof window.__kubbVipHdPaint === "function") window.__kubbVipHdPaint(); } catch (e) {} } });
          };
          var copyBtn = document.createElement("button");
          copyBtn.textContent = "复制";
          copyBtn.style.cssText = "background:#374151;color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer";
          copyBtn.onclick = function () { copy(it.url); };
          row.append(tag, meta, play, copyBtn);
          list.appendChild(row);
        });
      }
      foot.textContent = hd.status === "done"
        ? "共 " + hd.list.length + " 条，\u2605 = 当前集，按集匹配优先，可播的排前面"
        : (probeLeft ? "探测中，还剩 " + probeLeft + " 条\u2026" : "");
    }
    paint();
    window.__kubbVipHdPaint = paint;
    wrap.appendChild(list);
    wrap.appendChild(foot);

    var bar = document.createElement("div");
    bar.style.cssText = "display:flex;gap:8px;margin-top:14px";
    var again = document.createElement("button");
    again.textContent = "重新搜索";
    again.style.cssText = "background:#0f766e;color:#fff;border:0;border-radius:6px;padding:8px 14px;cursor:pointer";
    again.onclick = function () { wrap.remove(); hdSearch(); setTimeout(openHD, 300); };
    var close = document.createElement("button");
    close.textContent = "关闭";
    close.style.cssText = "background:#c0392b;color:#fff;border:0;border-radius:6px;padding:8px 14px;cursor:pointer";
    close.onclick = function () { wrap.remove(); };
    bar.append(again, close);
    wrap.appendChild(bar);
    document.body.appendChild(wrap);
  }

  /* ---------------- 备用解析线路 ----------------
     站点自己的高清档服务端根本不下发地址，这时把当前播放页丢给第三方解析站，
     让它在 iframe 里自己解。线路表照用户给的解析脚本形态：
       点击 = 把「线路前缀 + 当前页地址」塞进 iframe。
     kubb.tv 不在这些站的 hosts 白名单里，能不能解出来取决于对方，属于兜底手段。 */
  var PARSE_LINES = [
    { name: "线路一 nnxv", url: "https://jx.nnxv.cn/tv.php?url=" },
    { name: "线路二 maqq", url: "https://player.maqq.cn/?url=" },
    { name: "线路三 qianqi", url: "https://api.qianqi.net/vip/?url=" },
    { name: "线路四 yemu", url: "https://www.yemu.xyz/?url=" },
    { name: "线路五 8090g", url: "https://www.8090g.cn/?url=" },
    { name: "线路六 pouyun", url: "https://www.pouyun.com/?url=" },
    { name: "线路七 jbsou", url: "https://vip.jbsou.cn/?url=" }
  ];

  function openParse(idx) {
    var line = PARSE_LINES[idx];
    if (!line) return;
    var old = document.getElementById("kubb-vip-parse");
    if (old) old.remove();

    var wrap = document.createElement("div");
    wrap.id = "kubb-vip-parse";
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483646;background:#000;display:flex;flex-direction:column";

    var bar = document.createElement("div");
    bar.style.cssText = "height:44px;flex:0 0 44px;display:flex;gap:6px;align-items:center;padding:0 10px;" +
      "background:rgba(18,18,18,.94);color:#ddd;font:13px system-ui;overflow-x:auto;white-space:nowrap";

    var tip = document.createElement("span");
    tip.textContent = line.name;
    tip.style.cssText = "color:#9ca3af;margin-right:4px";
    bar.appendChild(tip);

    PARSE_LINES.forEach(function (l, i) {
      var b = document.createElement("button");
      b.textContent = l.name.replace(/·.*/, "");
      b.style.cssText = "background:" + (i === idx ? "#16a34a" : "#374151") +
        ";color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer;font:12px system-ui;flex:0 0 auto";
      b.onclick = function () { openParse(i); };
      bar.appendChild(b);
    });

    var cl = document.createElement("button");
    cl.textContent = "关闭";
    cl.style.cssText = "background:#c0392b;color:#fff;border:0;border-radius:6px;padding:5px 10px;" +
      "cursor:pointer;font:12px system-ui;flex:0 0 auto;margin-left:auto";
    cl.onclick = function () { wrap.remove(); };
    bar.appendChild(cl);

    var f = document.createElement("iframe");
    f.src = line.url + encodeURIComponent(location.href);
    f.setAttribute("allowfullscreen", "true");
    f.setAttribute("referrerpolicy", "no-referrer");
    f.style.cssText = "flex:1;width:100%;border:0;background:#000";

    wrap.append(bar, f);
    document.body.appendChild(wrap);
  }

  var box = null;
  var expanded = false;
  try { expanded = localStorage.getItem("kubb.vip.panel") === "1"; } catch (e) {}

  function setExpanded(v) {
    expanded = !!v;
    try { localStorage.setItem("kubb.vip.panel", expanded ? "1" : "0"); } catch (e) {}
    render();
  }

  function render() {
    if (!document.body) return;
    if (!box) {
      box = document.createElement("div");
      box.id = "kubb-vip-fab";
      box.style.cssText = "position:fixed;right:12px;bottom:86px;z-index:2147483645;display:flex;" +
        "flex-direction:column;align-items:flex-end;gap:6px;font:12px/1.4 system-ui";
      document.body.appendChild(box);
    }
    box.textContent = "";

    var busy = !!(STATE.hd && STATE.hd.status === "loading");
    var got = STATE.hd && STATE.hd.best;

    if (expanded) {
      var card = document.createElement("div");
      card.style.cssText = "display:flex;flex-direction:column;gap:6px;width:184px;" +
        "background:rgba(17,24,39,.95);border:1px solid rgba(148,163,184,.3);border-radius:10px;" +
        "padding:8px;box-shadow:0 6px 20px rgba(0,0,0,.45)";
      box.appendChild(card);

      var row = function (text, bg, fn, tip) {
        var b = document.createElement("button");
        b.textContent = text;
        if (tip) b.title = tip;
        b.style.cssText = "background:" + bg + ";color:#fff;border:0;border-radius:7px;padding:6px 9px;" +
          "cursor:pointer;text-align:left;font:12px/1.35 system-ui;overflow:hidden;" +
          "text-overflow:ellipsis;white-space:nowrap";
        b.onclick = fn;
        card.appendChild(b);
        return b;
      };

      if (STATE.captured) {
        var top = STATE.tiers[0];
        row("\u25b6 " + top.label + (top.bitrate ? " \u00b7 " + Math.round(top.bitrate) + "k" : ""), "#6d28d9",
          function () { openPlayer(STATE.stream, "hls"); },
          "服务端真实下发的那一路 HLS；播放浮层里有「复制地址」");
      }

      if (CFG.hd) {
        /* 官方站内最高只到 576P（720 档同一条流，实际 864x362），1080P 只能走外部同名源。
           这个按钮是「一次点击直接出画」：搜完自动挑最高分可播源起播。 */
        row("\u26a1 1080P 直连", "#0f766e", function () {
          STATE.hd = STATE.hd || {};
          STATE.hd.auto = 1;
          STATE.hd.silent = 0;
          hdSearch();
          toast("正在搜同名 1080P 源，找到就自动起播");
        }, "按片名搜公开采集源，自动挑高于 576P 的源直接播放（魔都 1920x800 实测可播）");

        var hdLabel = "\uD83D\uDD0E 其他来源";
        if (busy) hdLabel = "\uD83D\uDD0E 搜索中\u2026";
        else if (got) hdLabel = "\uD83D\uDD0E 其他来源 " + (got.res ? got.res.w + "x" + got.res.h : "");
        else if (STATE.hd && STATE.hd.status === "done") hdLabel = "\uD83D\uDD0E 无可用源";
        row(hdLabel, "#0891b2", function () {
          var cur = STATE.hd || {};
          STATE.hd = cur;
          cur.silent = 0;
          if (!cur.list || !cur.list.length) { hdSearch(); setTimeout(openHD, 200); }
          else { openHD(); }
        }, "把搜到的同名源全列出来自己挑（8 家采集站，按集匹配排序）");
      }

      var sum = "v" + VERSION;
      if (STATE.clarity.length) {
        sum += " \u00b7 " + STATE.clarity.map(function (c) { return c.label + (c.hasPath ? "\u2713" : "\u2717"); }).join(" ");
      }
      var foot = document.createElement("div");
      foot.textContent = sum;
      foot.style.cssText = "color:#64748b;font:11px/1.3 system-ui;padding:1px 3px 0;cursor:pointer;" +
        "overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      foot.onclick = function () {
        toast("接口 " + HITS.seen + " · 改写 " + HITS.changed + " · 权限 " + HITS.permsFilled + " · 广告 " + HITS.adStripped);
      };
      card.appendChild(foot);
    }

    var knob = document.createElement("div");
    var badge = busy ? "#f59e0b" : (got ? "#0891b2" : "#475569");
    knob.style.cssText = "width:36px;height:36px;border-radius:50%;cursor:pointer;user-select:none;" +
      "display:flex;align-items:center;justify-content:center;font:14px/1 system-ui;color:#fff;" +
      "box-shadow:0 3px 12px rgba(0,0,0,.45);border:2px solid " + badge + ";" +
      "background:" + (expanded ? "rgba(51,65,85,.95)" : "rgba(15,23,42,.72)");
    knob.textContent = expanded ? "\u00d7" : "K";
    knob.title = "kubb 助手 v" + VERSION + (expanded ? "（点一下收起）" : "（点一下展开）");
    knob.onclick = function () { setExpanded(!expanded); };
    box.appendChild(knob);
  }

  /* ---------------- 选到没有地址的清晰度 → 自动跑「1080P 直连」 ----------------
     站内 2160 / 1080 档的 clarity[].path 恒为 null，用户一点就卡在「正在切换清晰度」。
     以前是被动切回 576P（等于白点），现在直接把外部同名源搜起来，谁高于 576P 就起播谁。 */
  var QUAL = { last: 0, busy: false, noBetterKey: "", lastHeal: 0 };

  /* 档位标签（"超清"/"蓝光1080P"/"720P"）→ 这个档有没有真实地址 */
  function tierHasPath(label) {
    var s = String(label || "");
    /* 「4K (客户端)」只有 1 位数字，服务端不下发地址，点了只会弹客户端提示 */
    if (/4K|客户端/i.test(s)) return false;
    var d = (s.match(/\d{3,4}/) || [])[0] || "";
    if (!d) return true;
    for (var i = 0; i < STATE.clarity.length; i++) {
      var c = STATE.clarity[i];
      if (String(c.label).indexOf(d) >= 0) return !!c.hasPath;
    }
    return true;
  }

  function auto1080(why) {
    var now = Date.now();
    /* 浮层已经开着 = 已经跳到外部源了，这时候再点站内档位不该再触发一轮搜索 */
    if (overlayOpen()) return true;
    /* 这一集已经搜过、而且确实没有更高的源：再点档位只做站内回退，不再起搜索，
       否则每点一次都重跑一遍并再喊一次「该档位没有地址」*/
    if (QUAL.noBetterKey && QUAL.noBetterKey === STATE.mediaKey) return false;
    if (QUAL.busy || now - QUAL.last < 15000) return false;
    if (STATE.hd && STATE.hd.status === "loading") return false;
    QUAL.busy = true;
    QUAL.last = now;
    STATE.hd = STATE.hd || {};
    STATE.hd.auto = 1;
    STATE.hd.silent = 0;
    STATE.hd.gen = GEN;
    toast(why + " → 自动搜同名高清源…");
    hdSearch();
    setTimeout(function () { QUAL.busy = false; }, 3000);
    return true;
  }

  /* 站点的档位菜单是 Angular 自绘节点（.bitrates-available > .item），
     层级/类名会变，所以两条腿走路：①直接给已知选择器命中到的档位节点挂 click；
     ②再兜一层捕获阶段监听，防止换皮后选择器失效。 */
  var TIER_SEL = ".bitrates-available .item,.bitrates-available>div,.resolution-box .list," +
    ".quality-list li,.bitrates li,[class*=bitrate] li,[class*=resolution] .list";

  function bindTierNodes() {
    var nodes;
    try { nodes = document.querySelectorAll(TIER_SEL); } catch (e) { return; }
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.__kvTier) continue;
      n.__kvTier = 1;
      (function (node) {
        node.addEventListener("click", function (ev) {
          if (overlayOpen()) return;
          /* 4K 在 document 捕获阶段已经处理过，这里只兜底（事件被吃掉时不会走到） */
          if (ev && ev.__kvHandled) return;
          var t = String(node.textContent || "").replace(/\s+/g, " ").trim();
          if (!t || t.length > 16) return;
          if (isClientTier(t)) return; /* 「4K (客户端)」只弹客户端提示，不搜外部源 */
          if (!/(\d{3,4}\s*P|4K|超清|蓝光|标清|高清)/i.test(t)) return;
          if (tierHasPath(t)) return;
          auto1080("「" + t.slice(0, 12) + "」这一档没有地址");
        }, true);
      })(n);
    }
  }

  function watchQuality() {
    try { bindTierNodes(); } catch (e) {}
    try {
      document.addEventListener("click", function (ev) {
        var el = ev.target;
        var hop = 0;
        while (el && el !== document.body && hop++ < 6) {
          var rawCls = (el.className && el.className.baseVal !== undefined) ? el.className.baseVal : (el.className || "");
          var cls = String(rawCls || "");
          var pcls = String((el.parentNode && el.parentNode.className) || "");
          var kids = el.children ? el.children.length : 0;
          var inMenu = /resolution|bitrate|quality|clarity|switch|qly|sharp|item/i.test(cls + " " + pcls);
          var t = String(el.textContent || "").replace(/\s+/g, " ").trim();
          /* 站点菜单项形如「蓝光1080P」「高清720P」「4K (客户端)」，只认短文本 + 落在档位容器里的节点 */
          var looksTier = t.length <= 16 && /(\d{3,4}\s*P|4K|超清|蓝光|标清|高清)/i.test(t);
          /* 「4K (客户端)」：站点一点就弹「4K清晰度需要下载客户端播放」。
             document 捕获阶段比 Angular 挂在该节点上的监听更早，先在这里掐掉事件，
             站点那句提示就永远不会出现，改成我们自己的「找同名高清源」。 */
          if (kids <= 3 && looksTier && inMenu && isClientTier(t)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
            /* 站点偶尔还是会用自己的动画层弹提示，这里顺手把那一层收掉 */
            setTimeout(function () {
              try {
                var all = document.querySelectorAll("div");
                for (var k = 0; k < all.length; k++) {
                  var e2 = all[k];
                  if (e2.children.length > 3) continue;
                  if (!/需要下载客户端|请使用客户端|客户端播放/.test(e2.textContent || "")) continue;
                  e2.style.display = "none";
                }
              } catch (e) {}
            }, 60);
            if (overlayOpen()) return;
            if (QUAL.noBetterKey && QUAL.noBetterKey === STATE.mediaKey) { toast("4K 是客户端专供，站内最高只有 576P"); return; }
            if (!auto1080("4K 只有客户端有")) toast("4K 是客户端专供，站内最高只有 576P");
            else toast("4K 是客户端专供，已改为找同名高清源");
            return;
          }
          /* 没有地址的档位（1080P/4K 之类）：站点自己的处理会弹「该档位没有地址，已切回 xxx」，
             还会把当前集倒回去，点几次就反复跳几次。在捕获阶段先吃掉这次点击，
             由我们自己去搜同名高清源，站点的提示与回退都不会再出现。 */
          if (kids <= 3 && looksTier && inMenu && !tierHasPath(t)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
            setTimeout(function () {
              try {
                var all = document.querySelectorAll("div,span");
                for (var k = 0; k < all.length; k++) {
                  var e3 = all[k];
                  if (e3.children.length > 3) continue;
                  if (!/该档位没有地址|没有播[放]?地址|已切回/.test(e3.textContent || "")) continue;
                  e3.style.display = "none";
                }
              } catch (e) {}
            }, 60);
            if (overlayOpen()) return;
            /* 这一集已经确认搜过、没有更高的源：别再重跑搜索，但也不能让按钮像死了一样，
               给一句安静的回执（toast 有 4 秒去重，连点不会刷屏）。 */
            if (QUAL.noBetterKey && QUAL.noBetterKey === STATE.mediaKey) {
              toast("这一档没有地址，同名源里也没有更高的，留在 " + ((STATE.tiers[0] && STATE.tiers[0].label) || "可播档"));
              return;
            }
            auto1080("「" + t.slice(0, 12) + "」这一档没有地址");
            return;
          }
          el = el.parentNode;
        }
      }, true);
    } catch (e) {}
  }

  /* ---------------- 卡死的「正在切换清晰度」自愈 ----------------
     点了没有地址的高清档，播放器会停在 isSwitching=true 且没有复位路径。
     这里每 2 秒巡检一次：发现该提示持续超过 1.5 秒，就去搜同名高清源
     （搜不到才退回服务端真实下发的那一路），避免用户盯着一个转圈。 */
  var switchStuckSince = 0;

  /* 卡在空档位时，优先把播放器点回「有地址」的那一档，而不是直接盖一层浮层 */
  function resetTier() {
    var nodes;
    try { nodes = document.querySelectorAll(TIER_SEL); } catch (e) { return false; }
    /* 优先点回服务端真实下发的那一档（STATE.tiers[0] 就是最高可播档），
       菜单顺序里第一个 4K 是客户端专供，按顺序点会弹「请用客户端」。 */
    var want = String((STATE.tiers[0] && STATE.tiers[0].label) || "");
    var wantNum = (want.match(/\d{3,4}/) || [])[0] || "";
    var pick = null;
    for (var i = 0; i < nodes.length; i++) {
      var t = String(nodes[i].textContent || "").replace(/\s+/g, " ").trim();
      if (!t || t.length > 16) continue;
      if (isClientTier(t)) continue;
      if (!/(\d{3,4}\s*P|超清|蓝光|标清|高清)/i.test(t)) continue;
      if (!tierHasPath(t)) continue;
      if (wantNum && t.indexOf(wantNum) >= 0) { pick = nodes[i]; break; }
      if (!pick) pick = nodes[i];
    }
    if (!pick) return false;
    try { pick.click(); return true; } catch (e) { return false; }
  }

  function selfHealSwitch() {
    if (!document.body) return;
    /* 外部源浮层开着的时候不要去动站内播放器，否则会和「正在切换」互相触发 */
    if (overlayOpen()) { switchStuckSince = 0; return; }
    var txt = "";
    try {
      var el = document.querySelector(".switching-prompt");
      txt = el ? (el.textContent || "") : "";
    } catch (e) {}
    if (/正在切换/.test(txt)) {
      var now = Date.now();
      if (!switchStuckSince) switchStuckSince = now;
      if (now - switchStuckSince > 1500) {
        switchStuckSince = 0;
        /* 每次卡档只处理一次：先问外部源，问不到就回站内可播档。
           两条路都有 15 秒节流，避免「点一下档位 → 每隔两秒又跳一遍」。 */
        if (auto1080("该档位没有地址")) return;
        if (now - QUAL.lastHeal < 6000) return;
        QUAL.lastHeal = now;
        var back = STATE.tiers[0] ? STATE.tiers[0].label : "可用档";
        /* 这一集已经确认没有更高的源：只安静地退回可播档，不再每点一次喊一遍 */
        var quiet = QUAL.noBetterKey && QUAL.noBetterKey === STATE.mediaKey;
        if (resetTier()) { if (!quiet) toast("「该档位没有地址」已切回 " + back); }
        else if (STATE.stream) { if (!quiet) toast("「该档位没有地址」已切回 " + back); openPlayer(STATE.stream, "hls"); }
      }
    } else {
      switchStuckSince = 0;
    }
  }
  setInterval(selfHealSwitch, 2000);

  window.__kubbVipRender = render;
  window.__kubbVip = {
    version: VERSION,
    cfg: CFG,
    hits: HITS,
    state: STATE,
    intercept: INTERCEPT,
    debug: function () {
      console.log("[kubb] version", VERSION, "cfg", JSON.stringify(CFG));
      console.log("[kubb] seen", HITS.seen, "changed", HITS.changed, "last", HITS.last);
      console.log("[kubb] 权限补齐", HITS.permsFilled, "广告项剥离", HITS.adStripped);
      console.log("[kubb] 档位", STATE.clarity.map(function (c) { return c.label + (c.hasPath ? " 有地址" : " 无地址"); }).join(" | "));
      console.log("[kubb] DASH", STATE.dashStatus, JSON.stringify(STATE.dashReps.slice(0, 8)));
      return { hits: HITS, state: STATE };
    },
    /* 调试用：把一段接口文本喂给改写管线，等价于浏览器真的收到该响应 */
    feed: function (text, url) {
      var out = transformText(typeof text === "string" ? text : JSON.stringify(text), url || "https://m10.kubb.tv/v3/video/play?id=x&usersign=1");
      render();
      return out;
    },
    /* 多源高清调试口 */
    hd: function () { return STATE.hd; },
    hdAuto: function () { STATE.hd = STATE.hd || {}; STATE.hd.auto = 1; STATE.hd.list = []; hdSearch(); },
    hdSearch: hdSearch,
    openHD: openHD,
    gen: function () { return GEN; },
    bumpGen: bumpGen,
    hdProbe: hdProbe,
    hdCleanTitle: hdCleanTitle,
    reset: function () {
      try { localStorage.removeItem(CFG_KEY); } catch (e) {}
      location.reload();
    }
  };

  console.info("[kubb] userscript v" + VERSION + " 已注入 " + location.host);

  watchQuality();
  hidePageAds();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { hidePageAds(); render(); });
  } else {
    render();
  }
  /* ---------------- SPA 路由/换集看守 ----------------
     酷播是单页应用：点下一集时 URL 和片源都会变，但脚本不会重新注入。
     不在这里复位的话，上一部的后台搜索回来会把浮层盖到新片上。 */
  var lastHref = location.href;

  function watchRoute() {
    setInterval(function () {
      if (location.href === lastHref) return;
      lastHref = location.href;
      STATE.clarity = [];
      STATE.tiers = [];
      STATE.stream = "";
      STATE.mediaKey = "";
      STATE.captured = false;
      STATE.ep = "";
      STATE.title = "";
      STATE.hd = { status: "idle", name: "", names: [], list: [], best: null, diag: [] };
      bumpGen("路由变化");
      try { hideBar(); } catch (e) {}
      try { if (askTimer) { clearTimeout(askTimer); askTimer = 0; } } catch (e) {}
    }, 800);
  }
  watchRoute();

  setInterval(function () {
    if (!box || !box.isConnected) render();
    sweepAds();
    try { scheduleAutoscan(); } catch (e) {}
    try { bindTierNodes(); } catch (e) {}
  }, 4000);
  document.addEventListener("click", function () { setTimeout(render, 1200); }, true);
})();
