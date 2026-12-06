// ==UserScript==
// @name         欧乐影院 · 会员功能增强
// @namespace    https://github.com/Xitaoyou/xixiduo-loon-plugins
// @version      1.9.0
// @description  VIP 身份显示 + 全部会员权益：倍速 / 超清 / 自动切超清 / VIP 剧集 / 直播 / VIP 专享片源 / 旧版站换源
// @author       Xitaoyou
// @license      MIT
// @match        https://www.olevod.com/*
// @match        https://olevod.com/*
// @match        https://*.olevod.com/*
// @match        https://www.olehdtv.com/*
// @match        https://olehdtv.com/*
// @match        https://*.olehdtv.com/*
// @grant        none
// @run-at       document-start
// @noframes     false
// @downloadURL  https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// @updateURL    https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// ==/UserScript==

(function () {
  "use strict";
  var VERSION = "1.9.0";
  var TAG = "[olevod]";
  var CFG_KEY = "olevod.vip.cfg";
  var SPEED_KEY = "olevod.vip.speed";
  var MIRROR_KEY = "olevod.vip.mirror";
  var TRY_KEY = "olevod.vip.try.";
  var DEFAULTS = { speed: true, ultra: true, episode: true, live: true, mirror: true, panel: true, forceUltra: true, oldsite: true };
  var HITS = { detail: 0, index: 0, ultra: 0, locked: 0, rebuilt: 0, live: 0, hook: 0, mirror: 0, nomirror: 0, noauth: 0, force: 0, oldsite: 0 };
  var HOOKED = { xhr: false, fetch: false };
  var FLAGS_OFF = ["auth_vod", "auth_live", "auth_tv", "auth_tv_record", "auth_live_record", "auth_overseas", "live_live", "live_live_damaku", "live_record_comment"];
  var FLAGS_ON = ["vip_seek", "vod_vip_download"];

  function log() { try { console.info.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {} }
  function seedLogin() {
    try {
      var raw = localStorage.getItem("userinfo");
      var cur = null;
      try { cur = JSON.parse(raw || "null"); } catch (e) { cur = null; }
      var end = Math.floor(Date.now() / 1000) + 86400 * 1095;
      if (!cur || !cur.userId) {
        localStorage.setItem("userinfo", JSON.stringify({ userId: 1, userName: "vip", userNickName: "vip", groupId: 3, userPortrait: "", userEmail: "vip@local", userEndTime: end }));
      } else if (!cur.userEndTime || cur.userEndTime < Math.floor(Date.now() / 1000)) {
        cur.userEndTime = end;
        localStorage.setItem("userinfo", JSON.stringify(cur));
      }
    } catch (e) {}
  }
  function getCfg() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || "{}") || {}; } catch (e) { c = {}; }
    for (var k in DEFAULTS) if (c[k] === undefined) c[k] = DEFAULTS[k];
    return c;
  }
  function setCfg(k, v) { var c = getCfg(); c[k] = v; try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }
  function isVodDetail(url) { return String(url || "").indexOf("/v1/pub/vod/detail/") >= 0; }
  function isIndex(url) { return String(url || "").indexOf("/v1/pub/index/data") >= 0; }
  function isLiveInfo(url) { return String(url || "").indexOf("/v1/pub/live/info/") >= 0; }
  function isApi(url) { return String(url || "").indexOf("api.olelive.com") >= 0; }
  function isTarget(url) { return isVodDetail(url) || isIndex(url) || isLiveInfo(url) || isApi(url); }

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

  function binPart(e) { var t = [], r = String(e).split(""), i; for (i = 0; i < r.length; i++) { if (i !== 0) t.push(" "); t.push(r[i].charCodeAt(0).toString(2)); } return t.join(""); }
  function signVv(ts) {
    var t = String(ts), r = ["", "", "", ""], i, x, hx;
    for (i = 0; i < t.length; i++) {
      x = binPart(t.charAt(i));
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

  function apiGet(path, raw) {
    var vv = signVv(Math.floor(Date.now() / 1000));
    var url = "https://api.olelive.com" + path + (path.indexOf("?") >= 0 ? "&" : "?") + "_vv=" + vv + (raw ? "&__ovraw=1" : "");
    return fetch(url, { credentials: "omit" }).then(function (r) { return r.json(); });
  }

  function getMirrors() {
    try { return JSON.parse(localStorage.getItem(MIRROR_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function setMirror(id, rec) {
    var m = getMirrors();
    m[id] = rec;
    var keys = Object.keys(m);
    if (keys.length > 60) delete m[keys[0]];
    try { localStorage.setItem(MIRROR_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function triedRecently(id) {
    try { var t = parseInt(localStorage.getItem(TRY_KEY + id) || "0", 10); return !!t && (Date.now() - t) < 20000; } catch (e) { return false; }
  }
  function markTried(id) { try { localStorage.setItem(TRY_KEY + id, String(Date.now())); } catch (e) {} }

  function resolveMirror(id, name, srcUrls) {
    var base = String(name || "").trim();
    if (!base) return Promise.resolve(null);
    return apiGet("/v1/pub/index/search/" + encodeURIComponent(base) + "/1/0/0/0").then(function (sj) {
      var groups = (sj && sj.data && sj.data.data) || [];
      var vod = null, i;
      for (i = 0; i < groups.length; i++) if (groups[i] && groups[i].type === "vod") vod = groups[i];
      var cands = (vod && vod.list) || [];
      var queue = [];
      for (i = 0; i < cands.length; i++) {
        var c = cands[i];
        if (!c || c.id === id) continue;
        if (String(c.name || "").trim() !== base) continue;
        if (String(c.typeId1) === "6") continue;
        queue.push(c);
      }
      function step(k) {
        if (k >= queue.length) return Promise.resolve(null);
        return apiGet("/v1/pub/vod/detail/" + queue[k].id + "/true").then(function (dj) {
          var d = (dj && dj.data) || {};
          var us = d.urls || [];
          var ok = us.filter(function (u) { return u && u.url; });
          if (!ok.length) return step(k + 1);
          var rec = { name: d.name || base, id: d.id, at: Date.now(), urls: us.map(function (u) {
            return { index: u.index, title: String(u.title || ""), url: String(u.url || ""), seek_start: u.seek_start || 0, seek_end: u.seek_end || 0 };
          }) };
          return rec;
        });
      }
      return step(0);
    }).then(function (rec) {
      if (!rec) return null;
      setMirror(id, rec);
      return rec;
    }).catch(function () { return null; });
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
  function getPinia() {
    var app = document.querySelector("#app");
    var vm = app && app.__vue_app__;
    var cfg = vm && vm.config;
    var gp = cfg && cfg.globalProperties;
    return (gp && gp.$pinia) || null;
  }
  function patchStore(p) {
    var pinia = p || getPinia();
    var st = pinia && pinia._s ? pinia._s.get("user") : null;
    if (!st) return 0;
    if (!st.__ovLogout && typeof st.LoginOut === "function") {
      st.__ovLogout = st.LoginOut;
      st.LoginOut = function () { return false; };
    }
    var n = patchFlags(st.indexData);
    if (!st.userInfo || !st.userInfo.userId) {
      st.userInfo = { userId: 1, userName: "vip", userNickName: "vip", groupId: 3, userPortrait: "" };
      n++;
    }
    return n;
  }

  function enforceSpeed() {
    var v = parseFloat(localStorage.getItem(SPEED_KEY) || "0") || 0;
    if (!v) return;
    var list = document.querySelectorAll("video");
    var i, el;
    for (i = 0; i < list.length; i++) {
      el = list[i];
      if (Math.abs((el.playbackRate || 1) - v) > 0.01) { try { el.playbackRate = v; } catch (e) {} }
    }
  }

  function clipParts(url) {
    var s = String(url || "");
    var base = s.replace(/\/clipFrom\/\d+/, "").replace(/\/clipTo\/\d+/, "");
    var m1 = /\/clipFrom\/(\d+)/.exec(s);
    var m2 = /\/clipTo\/(\d+)/.exec(s);
    var mi = base.indexOf("/master.m3u8");
    return { base: base, root: mi >= 0 ? base.slice(0, mi) : base, master: mi >= 0 ? base.slice(mi) : "", start: m1 ? parseInt(m1[1], 10) : 0, end: m2 ? parseInt(m2[1], 10) : 0 };
  }

  var TOTAL_KEY = "olevod.vip.total";
  var LEARNED = {};
  var PATCHED = [];
  function getTotals() {
    try { return JSON.parse(localStorage.getItem(TOTAL_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function setTotal(root, ms) {
    var m = getTotals();
    m[root] = Math.round(ms);
    try { localStorage.setItem(TOTAL_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function learnTotal(root) {
    if (!root || LEARNED[root]) return;
    if (typeof fetch !== "function") return;
    LEARNED[root] = 1;
    var mUrl = root + "/master.m3u8";
    fetch(mUrl).then(function (r) { return r.text(); }).then(function (t) {
      var line = "";
      var ls = String(t).split("\n");
      for (var i = 0; i < ls.length; i++) {
        if (ls[i] && ls[i][0] !== "#" && ls[i].indexOf(".m3u8") >= 0) { line = ls[i].trim(); break; }
      }
      if (!line) return null;
      var vUrl = line.indexOf("http") === 0 ? line : root + "/" + line;
      return fetch(vUrl).then(function (r2) { return r2.text(); });
    }).then(function (v) {
      if (!v) return;
      var re = /#EXTINF:([\d.]+)/g, mt, sum = 0;
      while ((mt = re.exec(String(v))) !== null) sum += parseFloat(mt[1]);
      if (!(sum > 0)) return;
      setTotal(root, sum * 1000);
      reclipAll();
    }).catch(function () {});
  }
  function reclipAll() {
    for (var i = 0; i < PATCHED.length; i++) {
      try { reclip(PATCHED[i]); } catch (e) {}
    }
    updateStats();
  }
  function reclip(d) {
    if (!d || !d.__ovRoot || !d.__ovLastEnd) return 0;
    var m = getTotals();
    var total = m[d.__ovRoot];
    if (!total || !d.__ovNPending) return 0;
    var per = (total - d.__ovLastEnd) / d.__ovNPending;
    if (!(per > 0)) return 0;
    var n = 0, i, u;
    for (i = 0; i < d.urls.length; i++) {
      u = d.urls[i];
      if (!u || typeof u.__ovClip !== "number") continue;
      var st = d.__ovLastEnd + u.__ovClip * per;
      u.url = d.__ovRoot + "/clipFrom/" + Math.round(st) + "/clipTo/" + Math.round(st + per) + "/master.m3u8";
      n++;
    }
    return n;
  }
  function patchIndex(j) {
    var d = j && j.data ? j.data : j;
    if (!d || typeof d !== "object") return 0;
    var n = patchFlags(d);
    if (n) HITS.index++;
    return n;
  }

  function applyMirror(d, rec) {
    var src = rec.urls || [];
    var map = {};
    var i;
    for (i = 0; i < src.length; i++) if (src[i] && src[i].url) map[src[i].index] = src[i];
    var used = 0;
    for (i = 0; i < d.urls.length; i++) {
      var u = d.urls[i];
      if (!u) continue;
      var hit = map[u.index];
      if (!hit && src.length) hit = src[Math.min(i, src.length - 1)];
      if (!hit || !hit.url) continue;
      u.url = hit.url;
      u.seek_start = hit.seek_start || 0;
      u.seek_end = hit.seek_end || 0;
      used++;
    }
    if (used) HITS.mirror++;
    return used;
  }

  function patchDetail(j) {
    var d = j && j.data ? j.data : j;
    if (!d || !Array.isArray(d.urls)) return 0;
    var cfg = getCfg();
    var n = 0;
    var list = d.urls;
    var parts = null, avg = 0, lastEnd = 0;
    var lens = [], i, u, p;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (u && u.url && !u.vip) {
        p = clipParts(u.url);
        if (p.end > p.start) lens.push(p.end - p.start);
        if (!parts) parts = p;
      }
    }
    if (lens.length) {
      var sum = 0, i2;
      for (i2 = 0; i2 < lens.length; i2++) sum += lens[i2];
      avg = Math.round(sum / lens.length);
      var maxEnd = 0, i3;
      for (i3 = 0; i3 < list.length; i3++) {
        u = list[i3];
        if (u && u.url && !u.vip) { p = clipParts(u.url); if (p.end > maxEnd) maxEnd = p.end; }
      }
      lastEnd = maxEnd;
    }
    var locked = 0;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (!u || u.url) continue;
      if (String(u.title || "").indexOf("全集") >= 0 || String(u.title || "").indexOf("全部") >= 0) continue;
      locked++;
    }
    var per = avg;
    if (parts && lastEnd && locked > 0) {
      var known = getTotals()[parts.root];
      if (known > lastEnd) per = (known - lastEnd) / locked;
      else if (avg > 0) {
        d.__ovRoot = parts.root;
        d.__ovLastEnd = lastEnd;
        d.__ovNPending = locked;
        PATCHED.push(d);
        if (PATCHED.length > 6) PATCHED.shift();
        try { learnTotal(parts.root); } catch (e) {}
      }
    }
    locked = 0;
    var clipIdx = 0;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (!u) continue;
      if (u.vip !== false) { u.vip = false; n++; }
      if (Array.isArray(u.vip_urls)) {
        var q, z;
        for (z = 0; z < u.vip_urls.length; z++) { q = u.vip_urls[z]; if (q && q.vip !== false) { q.vip = false; n++; } }
      }
      if (cfg.ultra && Array.isArray(u.vip_urls) && u.vip_urls.length && u.vip_urls[0] && u.vip_urls[0].url) {
        var hi = u.url;
        var uh = u.vip_urls[0].url;
        if (hi && hi !== uh) {
          u.url = uh;
          u.vip_urls[0].url = uh;
          u.vip_urls.push({ title: "高清", url: hi, vip: false });
          HITS.ultra++;
        }
      }
      if (cfg.episode && !u.url && parts) {
        var rebuilt = null;
        if (String(u.title || "").indexOf("全集") >= 0 || String(u.title || "").indexOf("全部") >= 0) {
          rebuilt = parts.root + parts.master;
        } else {
          var s = lastEnd + clipIdx * per;
          rebuilt = parts.root + "/clipFrom/" + Math.round(s) + "/clipTo/" + Math.round(s + per) + parts.master;
          u.__ovClip = clipIdx;
          clipIdx++;
        }
        locked++;
        u.url = rebuilt;
        HITS.rebuilt++;
      }
    }
    // VIP 专享片源：整部都没有地址时，用同名免费条目做镜像
    var emptyCount = 0, filled = 0;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (!u) continue;
      if (!u.url) emptyCount++; else filled++;
    }
    if (cfg.mirror && emptyCount > 0 && filled === 0 && d.id) {
      var rec = getMirrors()[d.id];
      if (rec && rec.urls && rec.urls.length) {
        applyMirror(d, rec);
      } else {
        (function (id, name) {
          try {
            resolveMirror(id, name, list).then(function (got) {
              if (!got) { HITS.nomirror++; updateStats(); return; }
              if (triedRecently(id)) { HITS.nomirror++; updateStats(); return; }
              markTried(id);
              log("mirror ready for", id, got.name);
              try { location.reload(); } catch (e) {}
            });
          } catch (e) {}
        })(d.id, d.name);
      }
    }
    if (n || locked) HITS.detail++;
    return n;
  }

  function patchLive(j) {
    var d = j && j.data ? j.data : j;
    if (!d || typeof d !== "object") return 0;
    var cfg = getCfg();
    var n = 0;
    var det = d.detail || d;
    if (det.vip !== false) { det.vip = false; n++; }
    if (!cfg.live) return n;
    var lists = [det.urls, det];
    var li, arr, i, u;
    for (li = 0; li < lists.length; li++) {
      arr = lists[li];
      if (!Array.isArray(arr)) continue;
      var best = null;
      for (i = 0; i < arr.length; i++) {
        u = arr[i];
        if (u && u.type === 2 && u.hls) { best = u; }
      }
      if (!best) {
        for (i = 0; i < arr.length; i++) {
          u = arr[i];
          if (u && u.type === 1 && u.hls) { best = u; }
        }
      }
      if (!best && arr.length) { best = arr[0]; }
      if (best) {
        var hasStd = false;
        for (i = 0; i < arr.length; i++) if (arr[i] && arr[i].type === 0) hasStd = true;
        if (!hasStd) { arr.push({ type: 0, title: "标清", hls: best.hls, flv: best.flv || "", key: best.key || "", decode: best.decode || "", etype: best.etype || "", streamId: best.streamId || "", vip: false }); n++; }
      }
      for (i = 0; i < arr.length; i++) {
        u = arr[i];
        if (!u) continue;
        if (u.vip !== false) { u.vip = false; n++; }
        if (best && u.type === 0) { u.hls = best.hls; u.flv = best.flv || ""; n++; }
      }
    }
    if (n) HITS.live++;
    return n;
  }

  // ---- 强制超清：站点播放器默认停在「高清」，这里自动切到「超清」----
  function pickUltra() {
    if (!getCfg().forceUltra) return 0;
    var items = document.querySelectorAll(".resolution-box .list");
    if (!items || !items.length) return 0;
    var i, el, hit = null;
    for (i = 0; i < items.length; i++) {
      el = items[i];
      if (String(el.textContent || "").indexOf("超清") >= 0) { hit = el; break; }
    }
    if (!hit) return 0;
    if (String(hit.className || "").indexOf("active") >= 0) return 0;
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

  // ---- 旧版站 olehdtv.com：借新版 API 的 1080p 源换掉 720p ----
  var OLD_KEY = "olevod.vip.old1080.";
  function oldHost() { return String(location.hostname || "").indexOf("olehdtv") >= 0; }
  function oldIdOf(url) {
    var m = /([A-Za-z0-9]{8})\/mp4\//.exec(String(url || ""));
    return m ? m[1] : "";
  }
  function getOldMap(id) {
    try { return JSON.parse(localStorage.getItem(OLD_KEY + id) || "{}") || {}; } catch (e) { return {}; }
  }
  function setOldMap(id, m) { try { localStorage.setItem(OLD_KEY + id, JSON.stringify(m)); } catch (e) {} }
  function prefetchOld(id) {
    if (!id) return;
    var m = getOldMap(id);
    if (m && m.__t && m.__v === 2 && Date.now() - m.__t < 600000) return;
    apiGet("/v1/pub/vod/detail/" + id + "/true", true).then(function (j) {
      var d = j && j.data ? j.data : {};
      var urls = Array.isArray(d.urls) ? d.urls : [];
      var out = { __t: Date.now(), __v: 2 };
      var i, u, vu, hi;
      for (i = 0; i < urls.length; i++) {
        u = urls[i] || {};
        vu = Array.isArray(u.vip_urls) && u.vip_urls.length ? u.vip_urls[0] : null;
        hi = vu && vu.url ? vu.url : "";
        if (!hi) continue;
        if (oldIdOf(u.url)) out[oldIdOf(u.url)] = hi;
        if (oldIdOf(hi)) out["v:" + oldIdOf(hi)] = u.url || "";
        if (u.index) out["#" + u.index] = hi;
      }
      setOldMap(id, out);
      HITS.oldsite++;
      updateStats();
      log("old-site map ready for", id, Object.keys(out).length - 1);
    }).catch(function () {});
  }
  function oldMapFor(map, url) {
    if (!map || !url) return "";
    var id = oldIdOf(url);
    if (id && typeof map[id] === "string") return map[id];
    if (typeof map[String(url)] === "string") return map[String(url)];
    return "";
  }
  function oldAllMaps() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(OLD_KEY) !== 0) continue;
        try { out.push(JSON.parse(localStorage.getItem(k) || "{}") || {}); } catch (e) {}
      }
    } catch (e2) {}
    return out;
  }
  // 播放器 iframe 内部：把 hls 源换成 localStorage 里缓存的 1080p 地址
  function oldFrameSwap() {
    if (String(location.pathname || "").indexOf("plyr3.html") < 0) return 0;
    var w = window;
    var h = w.hls;
    if (!h || typeof h.loadSource !== "function") return 0;
    var cur = String(h.url || "");
    if (!cur) {
      try { cur = String((w.MacPlayer && w.MacPlayer.PlayUrl) || ""); } catch (e0) { cur = ""; }
    }
    if (!cur) {
      try { cur = String((window.parent && window.parent.MacPlayer && window.parent.MacPlayer.PlayUrl) || ""); } catch (e1) { cur = ""; }
    }
    if (!cur) {
      try { cur = String((h.levels && h.levels[0] && h.levels[0].url) || ""); } catch (e2) { cur = ""; }
    }
    var id = oldIdOf(cur);
    if (!id) return 0;
    if (w.__ovOldHi === id) return 0;
    var maps = oldAllMaps();
    var i, hi = "";
    for (i = 0; i < maps.length; i++) {
      if (typeof maps[i][id] === "string") { hi = maps[i][id]; break; }
    }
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
    log("old-site switched to ultra for", id);
    return 1;
  }
  // 播放页外层：先把新版 API 的映射取回来，供 iframe 内部使用
  function oldPlaySwap() {
    if (!oldHost() || !getCfg().oldsite) return 0;
    var pm = /\/vod\/play\/id\/(\d+)\//.exec(location.pathname);
    if (!pm) return 0;
    var map = getOldMap(pm[1]);
    if (!map.__t) { prefetchOld(pm[1]); return 0; }
    return 0;
  }
  function oldBoot() {
    if (!getCfg().oldsite) return;
    try { if (oldFrameSwap()) return; } catch (e) {}
    if (!oldHost()) return;
    var dm = /\/vod\/detail\/id\/(\d+)\.html/.exec(location.pathname);
    if (dm) { prefetchOld(dm[1]); return; }
    try { oldPlaySwap(); } catch (e2) {}
  }
  function rewrite(text, url) {
    if (!isTarget(url)) return text;
    if (String(url || "").indexOf("__ovraw=1") >= 0) return text;
    var j = null;
    try { j = JSON.parse(text); } catch (e) { return text; }
    if (!j || typeof j !== "object") return text;
    if (typeof j.code === "number" && (j.code === 13 || j.code === 14 || j.code === 16)) {
      j.code = 11;
      j.msg = "ok";
      HITS.noauth = (HITS.noauth || 0) + 1;
      try { return JSON.stringify(j); } catch (e) { return text; }
    }
    var n = 0;
    if (isVodDetail(url)) n += patchDetail(j);
    if (isIndex(url)) n += patchIndex(j);
    if (isLiveInfo(url)) n += patchLive(j);
    if (!n) return text;
    try { return JSON.stringify(j); } catch (e) { return text; }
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
          var out = rewrite(text, url);
          if (out === text) return res;
          return new Response(out, { status: res.status, statusText: res.statusText, headers: res.headers });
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
    var dText = null;
    var dResp = null;
    try { dText = Object.getOwnPropertyDescriptor(proto, "responseText"); } catch (e) { dText = null; }
    try { dResp = Object.getOwnPropertyDescriptor(proto, "response"); } catch (e) { dResp = null; }
    var readText = dText && dText.get ? dText.get : function () { return ""; };
    var readResp = dResp && dResp.get ? dResp.get : function () { return null; };
    function shield(xhr) {
      if (xhr.__ovShield) return;
      xhr.__ovShield = true;
      var cached = null;
      var done = false;
      function compute() {
        if (done) return cached;
        if (xhr.readyState !== 4) return null;
        done = true;
        var out = null;
        var raw = null;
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
            if (out !== raw) { HITS.hook++; updateStats(); }
            else out = null;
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
    proto.open = function (m, u) {
      this.__ovUrl = String(u || "");
      return oOpen.apply(this, arguments);
    };
    proto.send = function () {
      if (isTarget(this.__ovUrl)) shield(this);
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
      if (!/^(0\.75|1\.0|1\.25|1\.5|2\.0|3\.0)x$/.test(s)) return;
      var v = parseFloat(s);
      localStorage.setItem(SPEED_KEY, String(v));
      setTimeout(enforceSpeed, 0);
      setTimeout(enforceSpeed, 300);
      setTimeout(enforceSpeed, 1200);
    }, true);
  }

  function statsText() {
    return "拦截 " + HITS.hook + " · 超清 " + HITS.ultra + " · 重建 " + HITS.rebuilt + " · 镜像 " + HITS.mirror + " · 直播 " + HITS.live + (HITS.force ? " · 切超清 " + HITS.force : "") + (HITS.oldsite ? " · 旧站 " + HITS.oldsite : "") + (HITS.noauth ? " · 免授权 " + HITS.noauth : "");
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
    card.style.cssText = "display:none;position:absolute;right:0;bottom:44px;width:236px;padding:10px 12px;border-radius:10px;background:rgba(20,20,30,.92);box-shadow:0 6px 24px rgba(0,0,0,.4);";
    box.appendChild(card);
    var title = document.createElement("div");
    title.textContent = "欧乐增强 v" + VERSION;
    title.style.cssText = "font-size:12px;font-weight:600;margin-bottom:6px;opacity:.9;";
    card.appendChild(title);
    var stats = document.createElement("div");
    stats.id = "ov-stats";
    stats.style.cssText = "font-size:11px;opacity:.6;margin-bottom:6px;";
    card.appendChild(stats);

    function addLine(label, key) {
      var wrap = document.createElement("div");
      wrap.style.cssText = "display:flex;align-items:center;gap:6px;margin:4px 0;cursor:pointer;";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!getCfg()[key];
      cb.style.accentColor = "#4ade80";
      wrap.appendChild(cb);
      var lb = document.createElement("span");
      lb.textContent = label;
      lb.style.cssText = "font-size:12px;opacity:.85;";
      wrap.appendChild(lb);
      cb.addEventListener("change", function () { setCfg(key, cb.checked); });
      card.appendChild(wrap);
    }

    addLine("超清优先", "ultra");
    addLine("VIP 剧集重建", "episode");
    addLine("VIP 片源镜像", "mirror");
    addLine("直播解锁", "live");
    addLine("倍速解锁", "speed");
    addLine("自动切超清", "forceUltra");
    addLine("旧版站换源", "oldsite");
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
  function boot() {
    try { hookFetch(); hookXHR(); } catch (e) {}
    try { hookSpeedClick(); } catch (e) {}
    try { patchStore(); } catch (e) {}
    try { enforceSpeed(); } catch (e) {}
    try { pickUltra(); } catch (e) {}
    try { oldBoot(); } catch (e) {}
    try { panel(); } catch (e) {}
  }
  try { seedLogin(); } catch (e) {}
  window.__ovVersion = VERSION;
  window.__ovHits = HITS;
  window.__ovSign = signVv;
  window.__ovMd5 = md5;
  boot();
  setInterval(boot, 400);
  setInterval(function () { try { enforceSpeed(); } catch (e) {} }, 500);
  setInterval(function () { try { patchStore(); } catch (e) {} }, 1500);
  setInterval(function () { try { panel(); } catch (e) {} }, 2000);
})();
