/* 金牌影院 插件后台 — 首次安装默认配置 + DNR 总闸 */
const DEFAULT_CFG = {
  unlock: true,
  fakeLogin: true,
  killAds: true,
  killHomeAds: true,
  killPauseAd: true,
  blockNet: true,
  hideVip: true,
  hideSports: false
};

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get("cfg", function (res) {
    const cfg = Object.assign({}, DEFAULT_CFG, res && res.cfg ? res.cfg : {});
    chrome.storage.local.set({ cfg: cfg }, function () {
      applyRules(cfg.blockNet);
    });
  });
});

chrome.runtime.onStartup.addListener(function () {
  chrome.storage.local.get("cfg", function (res) {
    const cfg = Object.assign({}, DEFAULT_CFG, res && res.cfg ? res.cfg : {});
    applyRules(cfg.blockNet);
  });
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== "local" || !changes.cfg) return;
  const cfg = Object.assign({}, DEFAULT_CFG, changes.cfg.newValue || {});
  applyRules(cfg.blockNet);
});

/* 关掉总闸时整套 DNR 规则禁用，避免误伤站点自己的接口 */
function applyRules(enabled) {
  try {
    chrome.declarativeNetRequest.updateEnabledRulesets(
      enabled ? { enableRulesetIds: ["ads"] } : { disableRulesetIds: ["ads"] },
      function () {
        void chrome.runtime.lastError;
      }
    );
  } catch (e) {}
}