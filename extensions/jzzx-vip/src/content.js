/*! 金牌影院 去广告 — content script（ISOLATED world）
 *  职责: 暂停/贴片广告压制 · 首页轮转推广位剔除 · 体育区推广卡剔除 · 第三方广告与会员浮层
 *  机制: 命中元素打 jzx-killed + jzx-kill-{pause|ad|home|vip}，
 *        由 ads.css 依据 <html> 上的 jzx-pause / jzx-ads / jzx-home / jzx-hidevip / jzx-nosports 分组隐藏
 *  配置: chrome.storage.local.cfg，镜像到 localStorage["jzx:cfg"] 供 MAIN world 读
 */
(function () {
  "use strict";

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
  var cfg = Object.assign({}, DEFAULT_CFG);

  /* 站点自己在 mini 模式下藏的正是这套：暂停广告 + 片头片尾提示 */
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

  var HOME_SELECTORS = [
    "[class*='couplet-ad']",
    "[class*='advert-banner-swiper']",
    "[class*='GBookBox']",
    "[class*='sports-ad']"
  ];

  var VIP_SELECTORS = [
    "[class*='vip-banner']",
    "[class*='member-banner']",
    "[class*='openVip']",
    "a[href*='/vip']"
  ];

  var AD_HOST_RE = /(dyobgaafo|mk88\.me|wxojcopfw|sjzmaofang|leyuan22|bndfhfgjhg|doubleclick|googlesyndication)/i;
  var VIP_TEXT_RE = /(开通会员|升级会员|开通VIP|充值|试看结束|开通权益|购买会员|会员专享)/;
  /* 推广图统一落在这几个桶；正片海报走 /upload/movie/、/upload/vod/、/upload/banner/ */
  var AD_IMG_RE = /\/upload\/(ad|couplet|gg)\//i;
  var AD_TEXT_RE = /(斗球直播|立即下注|注册送|首存|彩金|真人视讯|棋牌|电子游艺|体育投注)/;

  function loadCfg(cb) {
    try {
      if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return cb(cfg);
      chrome.storage.local.get("cfg", function (res) {
        var v = res && res.cfg;
        if (v) for (var k in DEFAULT_CFG) if (typeof v[k] === "boolean") cfg[k] = v[k];
        cb(cfg);
      });
    } catch (e) {
      cb(cfg);
    }
  }

  function mirror() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    } catch (e) {}
  }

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
    el.classList.add("jzx-killed");
    el.classList.add(cls);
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
    if (!cfg.killPauseAd) return 0;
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
    if (!cfg.killHomeAds) return 0;
    return hideAll(HOME_SELECTORS, "home") + killBannerSlides() + killLivePanelAds();
  }

  /* hero 轮转：真片 slide 一定带 /vod/ 链接且图在 /upload/banner/；纯推广 slide 两者皆无。
     不直接删节点 —— Swiper 的 loop 模式会复制 slide，删掉原节点会留下复制的广告副本并且打断轮播。
     做法是「换图换链」：把推广 slide 的图换成真片那套，并把它的链接摘掉，
     这样帧数不变、轮播不断，看到的内容全是正片。没有可借用真片图时才退回删节点。 */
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
        var dsrc = srcOfImg(dimg);
        if (/\/vod\//.test(dh) && /\/upload\/banner\//.test(dsrc)) {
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
        if (/\/vod\//.test(href)) continue;                       /* 正片，留 */
        var src = srcOfImg(s.querySelector("img"));
        var isExternal = /^https?:\/\//i.test(href) && !/jzzxtz\.com/i.test(href);
        if (!(AD_IMG_RE.test(src) || isExternal || !href)) continue;

        if (donor && donor !== s.querySelector("img")) {
          /* 借用第一张真片的海报，抹掉推广链接 */
          var imgs = s.querySelectorAll("img");
          for (var k = 0; k < imgs.length; k++) {
            if (imgs[k] === donor) continue;
            var dsrc2 = srcOfImg(donor);
            try {
              imgs[k].removeAttribute("srcset");
              imgs[k].removeAttribute("srcSet");
              imgs[k].setAttribute("src", dsrc2);
              imgs[k].setAttribute("alt", "");
            } catch (e) {}
          }
          var bg = s.querySelector("[style*='background-image']");
          if (bg) {
            try {
              bg.style.backgroundImage = "url('" + srcOfImg(donor) + "')";
            } catch (e2) {}
          }
          var anchors = s.querySelectorAll("a[href]");
          for (var a = 0; a < anchors.length; a++) {
            try {
              anchors[a].removeAttribute("href");
              anchors[a].setAttribute("tabindex", "-1");
            } catch (e3) {}
          }
          if (s.classList) {
            s.classList.add("jzx-neutered");
            s.classList.remove("jzx-killed");
          }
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

  /* 摘掉 slide 后告诉 Swiper 重排，否则会停在已删除的索引上 */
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

  /* 体育区：留真实赛程卡，剔夹在中间的推广卡（图来自 /upload/ad/ 或文案是博彩导流） */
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
    if (!cfg.killAds) return 0;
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
    if (!cfg.hideVip) return 0;
    var n = 0;
    var cands = document.querySelectorAll("[class*='modal'],[class*='dialog'],[class*='popup'],[class*='pay'],[class*='vip']");
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (!el) continue;
      if (el.querySelector("video, .xgplayer")) continue;
      var style;
      try {
        style = getComputedStyle(el);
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
    requestAnimationFrame(function () {
      rafPending = false;
      try {
        sweepPause();
        sweepHome();
        sweepThirdParty();
        sweepVipPrompt();
        if (cfg.hideVip) hideAll(VIP_SELECTORS, "vip");
      } catch (e) {}
    });
  }

  function applyClasses() {
    var root = document.documentElement;
    if (!root) return;
    root.classList.toggle("jzx-pause", !!cfg.killPauseAd);
    root.classList.toggle("jzx-ads", !!cfg.killAds);
    root.classList.toggle("jzx-home", !!cfg.killHomeAds);
    root.classList.toggle("jzx-hidevip", !!cfg.hideVip);
    root.classList.toggle("jzx-nosports", !!cfg.hideSports);
  }

  function start() {
    applyClasses();
    mirror();

    /* 暂停瞬间补刀：站点是在 pause 事件里才把广告层插进来的 */
    document.addEventListener(
      "pause",
      function () {
        if (!cfg.killPauseAd) return;
        sweepPause();
        setTimeout(sweepPause, 60);
        setTimeout(sweepPause, 300);
        setTimeout(sweepPause, 900);
        setTimeout(sweep, 1500);
      },
      true
    );
    document.addEventListener("play", function () { setTimeout(sweep, 200); }, true);
    document.addEventListener("error", function () { setTimeout(sweep, 300); }, true);

    var mo = new MutationObserver(function () { sweep(); });
    try {
      mo.observe(document.documentElement || document, { childList: true, subtree: true });
    } catch (e) {}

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

  loadCfg(function () {
    if (document.documentElement) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });

    try {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== "local" || !changes.cfg) return;
        var v = changes.cfg.newValue || {};
        for (var k in DEFAULT_CFG) if (typeof v[k] === "boolean") cfg[k] = v[k];
        applyClasses();
        mirror();
        sweep();
      });
    } catch (e) {}
  });
})();