��节流立刻切）。
    var raw = String(inst.url || "");
    if (raw && DET.hi && DET.ultra && raw !== DET.hi && raw !== DET.ultra) {
      DET.userPick = 0; DET.cur = ""; DET.pcAt = 0;
    }
    if (DET.userPick) return 0;
    if (DET.cur === "ultra") return 0;
    var now = Date.now();
    if (DET.pcAt && now - DET.pcAt < 2500) return 0;
    DET.pcAt = now;
    if (String(inst.url || "").indexOf(DET.ultra) >= 0) { DET.cur = "ultra"; return 0; }
    return switchQ(DET.ultra, "ultra");
  }
  // 右下角清晰度徽章（#ov-quality）和它的点选回切已整体移除。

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
    addLine("进页默认超清", "forceUltra");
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
  window.__ovDbg = { resolve: extResolve, prepare: extPrepare, apply: applyExt, cache: extCacheGet, patch: patchDetail, rewrite: rewrite, scan: scanSite, probe: probeUrl, ask: askSources, pick: pickCands, quiet: QUIET, sweep: quietBoot, guess: guessSlice, clip: clipOf, ultra: pickUltra, pcUltra: pcUltra, hlsInst: HLS_INST, det: DET, twin: twinOf, twmap: twinMap, dead: deadMap, isDead: isDead, ttfb: TTFB_MS, mkLoader: makeTwinLoader, wrap: wrapHls, hookHls: hookHls, err: function () { return LASTERR; } };
  boot();
  setInterval(boot, 400);
  setInterval(function () { try { enforceSpeed(); } catch (e) {} }, 500);
  setInterval(function () { try { patchStore(); } catch (e) {} }, 1500);
  setInterval(function () { try { panel(); } catch (e) {} }, 2000);
  setInterval(function () { try { quietBoot(); } catch (e) {} }, 1000);
})();
