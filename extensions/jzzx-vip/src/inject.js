/*! 金牌影院 1080P 解锁 + 去广告 — MAIN world 注入脚本
 *  时机: document_start（必须早于站点 axios 实例创建，才能改写实例级 getter）
 *  作用:
 *    1. 抹掉分辨率接口里的 needLogin / isTrial 等门禁字段，并把最高画质标 flag
 *    2. 清空暂停广告 / 贴片广告素材接口的返回
 *    3. 可选伪造登录态（zustand userStore.isLogin），播放器不再弹登录框
 */
(function () {
  "use strict";
  if (window.__JZX_VIP_INSTALLED__) return;
  window.__JZX_VIP_INSTALLED__ = true;

  var CFG_KEY = "jzx:cfg";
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

  var CFG = (function () {
    var out = {};
    for (var k in DEFAULT_CFG) out[k] = DEFAULT_CFG[k];
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var j = JSON.parse(raw);
        for (var k2 in DEFAULT_CFG) if (typeof j[k2] === "boolean") out[k2] = j[k2];
      }
    } catch (e) {}
    return out;
  })();

  /* 站点在切页时会重读 localStorage，配置以存储为准 */
  function cfg() {
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var j = JSON.parse(raw);
        for (var k in DEFAULT_CFG) if (typeof j[k] === "boolean") CFG[k] = j[k];
      }
    } catch (e) {}
    return CFG;
  }

  /* ---------------- 接口指纹 ---------------- */
  var RE_EPISODE = /\/v2\/video\/episode\/url/i;
  var RE_CC = /\/cc\/(getPauseCc|getVideoCc|getVideoCc\/switch|getCcByClientTypeAndGroupCode|information)/i;
  var RE_USERINFO = /\/user\/info/i;

  /* ---------------- 字段清洗 ---------------- */
  var KEY_TRUE = { isvip: 1, vipflag: 1, canplay: 1, isfree: 1, islogin: 1, isunlock: 1, hasauth: 1, allowplay: 1 };
  var KEY_FALSE = {
    needlogin: 1, needvip: 1, needpay: 1, needbuy: 1, needauth: 1, needmember: 1,
    needrecharge: 1, islock: 1, locked: 1, istrial: 1, trial: 1, needverify: 1,
    isviponly: 1, viponly: 1, needpurchase: 1
  };
  var KEY_ZERO = {
    trialtime: 1, trialduration: 1, trytime: 1, freetime: 1, limittime: 1,
    previewtime: 1, trialend: 1, trialstart: 1, freeseconds: 1, tryseconds: 1,
    playlimits: 1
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

  /* 站点的选档逻辑是 list.find(flag) → 登录取 list[0]、未登录取 list[末尾]，
     所以把最好的一档打上 flag 即可绕开「未登录只给最低画质」。 */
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
        localStorage.setItem("userResolution", val);
        /* 播放器里 ahooks useLocalStorage 已把旧档位读进内存，补一个 storage 事件把它顶掉 */
        try {
          window.dispatchEvent(new StorageEvent("storage", { key: "userResolution", newValue: val, storageArea: localStorage }));
        } catch (e2) {
          window.dispatchEvent(new Event("storage"));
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

  /* 广告接口的返回结构各版本不一样，这里用「按键名递归清空」兜住全部形态 */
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
    else if (d && typeof d === "object") blankAds(d, 0);
    if (Array.isArray(obj.list)) obj.list = [];
    if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
      if ("switch" in obj.data) obj.data.switch = false;
      if ("open" in obj.data) obj.data.open = false;
      if ("enable" in obj.data) obj.data.enable = false;
    }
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
    var c = cfg();
    if (c.unlock && RE_EPISODE.test(url)) return cleanEpisodeObject;
    if (c.killPauseAd && RE_CC.test(url)) return cleanCcObject;
    if (c.unlock && RE_USERINFO.test(url)) return cleanUserObject;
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
    } catch (e) {
      return text;
    }
  }

  /* ---------------- fetch ---------------- */
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var clean = url ? cleanerFor(url) : null;
      var p = nativeFetch.apply(this, arguments);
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
  var XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    var origOpen = XHR.prototype.open;
    var origSend = XHR.prototype.send;
    var protoRT = Object.getOwnPropertyDescriptor(XHR.prototype, "responseText");
    var protoR = Object.getOwnPropertyDescriptor(XHR.prototype, "response");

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
      } catch (e) {}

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
                } catch (e) {}
              }
              return v;
            }
          });
        } catch (e) {}
      }

      return origSend.apply(this, arguments);
    };
  }

  /* ---------------- 伪造登录态 ---------------- */
  function fakeLogin() {
    if (!cfg().fakeLogin) return;
    try {
      var raw = localStorage.getItem("userStore");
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
      var token = localStorage.getItem("token") || ui.token || "";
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
      if (raw !== serialized) localStorage.setItem("userStore", serialized);
    } catch (e) {}
  }

  try {
    fakeLogin();
  } catch (e) {}

  /* 站点在未登录态下会把 isLogin 改回 false；前 60 秒守住 */
  var guard = 0;
  var timer = setInterval(function () {
    if (++guard > 120) {
      clearInterval(timer);
      return;
    }
    try {
      if (cfg().fakeLogin) fakeLogin();
    } catch (e) {}
  }, 500);

  window.__JZX_VIP__ = { version: "1.2.0", cfg: cfg, flagBest: flagBest, sanitize: sanitize };
})();