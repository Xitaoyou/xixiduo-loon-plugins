// ==UserScript==
// @name         欧乐影院 · 会员功能增强
// @namespace    olevod-vip
// @version      1.2.0
// @description  倍速 / 超清 / VIP 剧集解锁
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
  var VERSION = "1.2.0";
  var TAG = "[olevod]";
  var CFG_KEY = "olevod.vip.cfg";
  var SPEED_KEY = "olevod.vip.speed";
  var DEFAULTS = { speed: true, ultra: true, episode: true, page: true };
  var HITS = { detail: 0, index: 0, ultra: 0, locked: 0, rebuilt: 0 };

  function log() { try { console.info.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {} }
  function getCfg() {
    var c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || "{}") || {}; } catch (e) { c = {}; }
    for (var k in DEFAULTS) if (c[k] === undefined) c[k] = DEFAULTS[k];
    return c;
  }
  function setCfg(k, v) { var c = getCfg(); c[k] = !!v; localStorage.setItem(CFG_KEY, JSON.stringify(c)); }
  function getPinia() {
    var app = document.querySelector("#app");
    var va = app && app.__vue_app__;
    var gp = va && va.config && va.config.globalProperties;
    return gp ? gp.$pinia : null;
  }
  function patchStore(p) {
    var st = p && p._s ? p._s.get("user") : null;
    var od = st && st.indexData;
    if (!od) return 0;
    var n = 0;
    if (Array.isArray(od.vip_speed_rate_detail)) {
      for (var i = 0; i < od.vip_speed_rate_detail.length; i++) {
        var it = od.vip_speed_rate_detail[i];
        if (it && it.is_vip !== false) { it.is_vip = false; n++; }
      }
    }
    if (od.vip_seek !== true) { od.vip_seek = true; n++; }
    if (od.auth_vod !== false) { od.auth_vod = false; n++; }
    return n;
  }
  function enforceSpeed() {
    var v = parseFloat(localStorage.getItem(SPEED_KEY) || "0") || 0;
    if (!v) return;
    var list = document.querySelectorAll("video");
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (Math.abs((el.playbackRate || 1) - v) > 0.01) { try { el.playbackRate = v; } catch (e) {} }
    }
  }
  function isVodDetail(url) { return /\/v1\/pub\/vod\/detail\//.test(String(url || "")); }
  function isIndex(url) { return /\/v1\/pub\/index\/data/.test(String(url || "")); }
  function clipParts(url) {
    var s = String(url || "");
    var base = s.replace(/\/clipFrom\/\d+/, "").replace(/\/clipTo\/\d+/, "");
    var m1 = /\/clipFrom\/(\d+)/.exec(s);
    var m2 = /\/clipTo\/(\d+)/.exec(s);
    var mi = base.indexOf("/master.m3u8");
    return { base: base, root: mi >= 0 ? base.slice(0, mi) : base, master: mi >= 0 ? base.slice(mi) : "", start: m1 ? parseInt(m1[1], 10) : 0, end: m2 ? parseInt(m2[1], 10) : 0 };
  }
  function patchIndex(j) {
    var d = j && j.data ? j.data : j;
    if (!d || typeof d !== "object") return 0;
    var n = 0;
    if (Array.isArray(d.vip_speed_rate_detail)) {
      for (var i = 0; i < d.vip_speed_rate_detail.length; i++) {
        var it = d.vip_speed_rate_detail[i];
        if (it && it.is_vip !== false) { it.is_vip = false; n++; }
      }
    }
    if (d.vip_seek !== true) { d.vip_seek = true; n++; }
    if (d.auth_vod !== false) { d.auth_vod = false; n++; }
    if (n) HITS.index++;
    return n;
  }
  function patchDetail(j) {
    var d = j && j.data ? j.data : j;
    if (!d || !Array.isArray(d.urls)) return 0;
    var cfg = getCfg();
    var n = 0;
    var list = d.urls;
    var bases = {};
    var i, u;
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (u && u.url) { var b = clipParts(u.url).base; if (b) bases[b] = (bases[b] || 0) + 1; }
    }
    var base = "", cnt = 0, kinds = 0;
    for (var k in bases) { kinds++; if (bases[k] > cnt) { cnt = bases[k]; base = k; } }
    var bp = clipParts(base);
    var root = bp.root, master = bp.master || "/master.m3u8";
    HITS.detail++;
    var lens = [], lastEnd = 0, locked = [];
    for (i = 0; i < list.length; i++) {
      u = list[i];
      if (!u) continue;
      if (cfg.ultra && Array.isArray(u.vip_urls) && u.vip_urls.length && u.vip_urls[0] && u.vip_urls[0].url) {
        var hi = u.vip_urls[0].url;
        if (hi !== u.url) { u.vip_urls[0].url = u.url || ""; u.url = hi; n++; HITS.ultra++; }
      }
      if (Array.isArray(u.vip_urls)) {
        for (var q = 0; q < u.vip_urls.length; q++) {
          if (u.vip_urls[q] && u.vip_urls[q].vip !== false) { u.vip_urls[q].vip = false; n++; }
        }
      }
      if (!u.url) { locked.push(u); continue; }
      if (u.vip !== false) { u.vip = false; n++; }
      var cp = clipParts(u.url);
      if (cp.base === base && cp.end > cp.start) { lens.push(cp.end - cp.start); if (cp.end > lastEnd) lastEnd = cp.end; }
    }
    HITS.locked += locked.length;
    if (cfg.episode && locked.length && base && kinds === 1 && lens.length) {
      var avg = 0;
      for (i = 0; i < lens.length; i++) avg += lens[i];
      avg = avg / lens.length;
      var idx = 0;
      for (i = 0; i < locked.length; i++) {
        u = locked[i];
        if (/全集|全部/.test(String(u.title || ""))) {
          u.url = root + master;
        } else {
          idx++;
          var s = lastEnd + (idx - 1) * avg;
          u.url = root + "/clipFrom/" + Math.round(s) + "/clipTo/" + Math.round(s + avg) + master;
        }
        u.vip = false;
        u.vip_urls = [];
        u.seek_start = 0;
        u.seek_end = 0;
        n++;
        HITS.rebuilt++;
      }
    }
    return n;
  }
  function rewrite(text, url) {
    if (!text || typeof text !== "string" || text.length < 20) return text;
    if (!isVodDetail(url) && !isIndex(url)) return text;
    try {
      var j = JSON.parse(text);
      if (!j || typeof j !== "object") return text;
      var n = isVodDetail(url) ? patchDetail(j) : patchIndex(j);
      return n ? JSON.stringify(j) : text;
    } catch (e) { return text; }
  }
  var RAW = { open: XMLHttpRequest.prototype.open, send: XMLHttpRequest.prototype.send };
  var HOOKED = { xhr: false, fetch: false };
  function hookFetch() {
    if (HOOKED.fetch || typeof fetch !== "function") return;
    HOOKED.fetch = true;
    var f = window.fetch;
    window.fetch = function (input, init) {
      var p = f.call(this, input, init);
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (!isVodDetail(url) && !isIndex(url)) return p;
      return p.then(function (res) {
        if (!res.ok) return res;
        return res.clone().text().then(function (text) {
          var out = rewrite(text, url);
          if (out === text) return res;
          return new Response(out, { status: res.status, statusText: res.statusText, headers: res.headers });
        });
      });
    };
  }
  function hookXHR() {
    if (HOOKED.xhr) return;
    HOOKED.xhr = true;
    var proto = XMLHttpRequest.prototype;
    proto.open = function (method, url) {
      this.__ov_url = String(url || "");
      return RAW.open.apply(this, arguments);
    };
    proto.send = function () {
      var xhr = this;
      var url = xhr.__ov_url;
      if (!isVodDetail(url) && !isIndex(url)) return RAW.send.apply(this, arguments);
      var qt = Object.getOwnPropertyDescriptor(proto, "responseText");
      var qr = Object.getOwnPropertyDescriptor(proto, "response");
      xhr.addEventListener("load", function () {
        try {
          var text = xhr.responseType === "" || xhr.responseType === "text" ? xhr.responseText : String(xhr.response || "");
          var out = rewrite(text, url);
          if (out !== text) {
            xhr.__ov_text = out;
            if (qt) Object.defineProperty(xhr, "responseText", { configurable: true, enumerable: qt.enumerable, get: function () { return out; } });
            if (qr) Object.defineProperty(xhr, "response", { configurable: true, enumerable: qr.enumerable, get: function () { return out; } });
          }
        } catch (e) {}
      });
      return RAW.send.apply(this, arguments);
    };
  }
  function hookSpeedClick() {
    document.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== document) {
        var txt = (t.textContent || "").trim();
        if (/^(0\.75|1\.0|1\.25|1\.5|2\.0|3\.0)x$/i.test(txt)) {
          var v = parseFloat(txt);
          localStorage.setItem(SPEED_KEY, String(v));
          enforceSpeed();
          setTimeout(enforceSpeed, 300);
          setTimeout(enforceSpeed, 1200);
          return;
        }
        t = t.parentNode;
      }
    }, true);
  }
  function panel() {
    var id = "ov-vip-panel";
    if (document.getElementById(id)) return;
    var box = document.createElement("div");
    box.id = id;
    box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483646;font:12px/1.5 sans-serif;color:#fff;background:rgba(20,20,30,.88);border-radius:8px;padding:6px 8px;max-width:260px";
    var html = '<div style="font-weight:bold">欧乐增强 v' + VERSION + ' <span id="ov-stat" style="font-weight:normal;opacity:.8"></span></div>';
    html += '<div style="margin-top:4px"><label><input type="checkbox" id="ov-ultra" ' + (getCfg().ultra ? "checked" : "") + '> 默认超清</label></div>';
    html += '<div><label><input type="checkbox" id="ov-episode" ' + (getCfg().episode ? "checked" : "") + '> 重建 VIP 剧集</label></div>';
    html += '<div><label><input type="checkbox" id="ov-speed" ' + (getCfg().speed ? "checked" : "") + '> 倍速增强</label></div>';
    html += '<button id="ov-close" style="margin-top:4px;background:#3b82f6;color:#fff;border:0;border-radius:4px;padding:2px 8px;cursor:pointer">收起</button>';
    box.innerHTML = html;
    document.body.appendChild(box);
    var st = document.getElementById("ov-stat");
    st.textContent = "详情 " + HITS.detail + " · 超清 " + HITS.ultra + " · 重建 " + HITS.rebuilt + (HITS.locked ? " · 空地址 " + HITS.locked : "");
    var cb = document.getElementById("ov-ultra");
    cb.onchange = function () { setCfg("ultra", cb.checked); location.reload(); };
    var ce = document.getElementById("ov-episode");
    ce.onchange = function () { setCfg("episode", ce.checked); location.reload(); };
    var cs = document.getElementById("ov-speed");
    cs.onchange = function () { setCfg("speed", cs.checked); };
  }
  function boot() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      hookFetch();
      hookXHR();
      var p = getPinia();
      if (p) {
        patchStore(p);
        panel();
      }
    }, 400);
    setInterval(enforceSpeed, 500);
    setInterval(function () { var p = getPinia(); if (p) patchStore(p); }, 1500);
    setInterval(panel, 2000);
  }
  hookSpeedClick();
  boot();
})();
