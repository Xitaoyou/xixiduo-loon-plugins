// ==UserScript==
// @name         欧乐影院 · 会员功能增强
// @namespace    olevod-vip
// @version      1.5.0
// @description  倍速 / 超清 / VIP 剧集 / 直播 解锁（本地改写响应，不改服务器数据）
// @match        https://www.olevod.com/*
// @match        https://olevod.com/*
// @match        https://*.olevod.com/*
// @grant        none
// @run-at       document-start
// @downloadURL  https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// @updateURL    https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js
// @license      MIT
// @noframes
// ==/UserScript==

(function () {
  "use strict";
  var VERSION = "1.5.0";
  var TAG = "[olevod]";
  var CFG_KEY = "olevod.vip.cfg";
  var SPEED_KEY = "olevod.vip.speed";
  var DEFAULTS = { speed: true, ultra: true, episode: true, live: true, panel: true };
  var HITS = { detail: 0, index: 0, ultra: 0, locked: 0, rebuilt: 0, live: 0, hook: 0 };
  var HOOKED = { xhr: false, fetch: false };
  var FLAGS_OFF = ["auth_vod", "auth_live", "auth_tv", "auth_tv_record", "auth_live_record", "auth_overseas", "live_live", "live_live_damaku", "live_record_comment"];
  var FLAGS_ON = ["vip_seek", "vod_vip_download"];

  function log() { try { console.info.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {} }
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
  function isTarget(url) { return isVodDetail(url) || isIndex(url) || isLiveInfo(url); }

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
      st.userInfo = { userId: 1, userName: "vip", groupId: 3, userPortrait: "" };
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
      } else if (!u.url) {
        HITS.locked++;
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

  function rewrite(text, url) {
    if (!isTarget(url)) return text;
    var j = null;
    try { j = JSON.parse(text); } catch (e) { return text; }
    if (!j || typeof j !== "object") return text;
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
    return "拦截 " + HITS.hook + " · 超清 " + HITS.ultra + " · 重建 " + HITS.rebuilt + " · 直播 " + HITS.live;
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
    pill.style.cssText = "width:36px;height:36px;border-radius:50%;background:rgba(20,20,30,.78);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;letter-spacing:.5px;cursor:pointer;user-select:none;box-shadow:0 2px 10px rgba(0,0,0,.35);";
    box.appendChild(pill);
    var card = document.createElement("div");
    card.id = "ov-card";
    card.style.cssText = "display:none;position:absolute;right:0;bottom:44px;width:228px;padding:10px 12px;border-radius:10px;background:rgba(20,20,30,.92);backdrop-filter:blur(8px);box-shadow:0 6px 24px rgba(0,0,0,.4);";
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
    addLine("直播解锁", "live");
    addLine("倍速解锁", "speed");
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
    try { panel(); } catch (e) {}
  }
  boot();
  setInterval(boot, 400);
  setInterval(function () { try { enforceSpeed(); } catch (e) {} }, 500);
  setInterval(function () { try { patchStore(); } catch (e) {} }, 1500);
  setInterval(function () { try { panel(); } catch (e) {} }, 2000);
})();

