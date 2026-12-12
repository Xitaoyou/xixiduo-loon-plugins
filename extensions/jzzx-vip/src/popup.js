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

const LABELS = {
  unlock: ["解锁 1080P", "抹掉分辨率接口的登录门禁"],
  fakeLogin: ["伪造登录态", "播放器不再弹登录框"],
  killPauseAd: ["暂停广告", "暂停时插入的广告层与贴片"],
  killHomeAds: ["首页轮转广告", "hero 轮转里的纯推广位"],
  killAds: ["第三方广告", "外链广告与统计脚本"],
  blockNet: ["广告域名拦截", "declarativeNetRequest 总闸"],
  hideVip: ["会员购买弹层", "充值 / 开通 VIP 浮层"],
  hideSports: ["隐藏体育直播区", "首页整块体育赛程"]
};

const rows = document.getElementById("rows");
const toast = document.getElementById("toast");
let cfg = Object.assign({}, DEFAULT_CFG);

function say(text) {
  toast.textContent = text;
  setTimeout(function () {
    toast.textContent = "";
  }, 1200);
}

function render() {
  rows.textContent = "";
  Object.keys(LABELS).forEach(function (key) {
    const row = document.createElement("div");
    row.className = "row";

    const left = document.createElement("span");
    left.textContent = LABELS[key][0];
    const small = document.createElement("small");
    small.textContent = LABELS[key][1];
    left.appendChild(small);

    const sw = document.createElement("label");
    sw.className = "sw";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = !!cfg[key];
    input.addEventListener("change", function () {
      cfg[key] = input.checked;
      chrome.storage.local.set({ cfg: cfg });
      say(input.checked ? "已开启" : "已关闭");
    });
    const track = document.createElement("i");
    sw.appendChild(input);
    sw.appendChild(track);

    row.appendChild(left);
    row.appendChild(sw);
    rows.appendChild(row);
  });
}

function load() {
  chrome.storage.local.get("cfg", function (res) {
    if (res && res.cfg) {
      Object.keys(DEFAULT_CFG).forEach(function (k) {
        if (typeof res.cfg[k] === "boolean") cfg[k] = res.cfg[k];
      });
    } else {
      chrome.storage.local.set({ cfg: cfg });
    }
    render();
  });
}

document.getElementById("reset").addEventListener("click", function () {
  cfg = Object.assign({}, DEFAULT_CFG);
  chrome.storage.local.set({ cfg: cfg }, function () {
    render();
    say("已恢复默认");
  });
});

document.getElementById("open").addEventListener("click", function () {
  chrome.tabs.create({ url: "https://www.jzzxtz.com/" });
});

load();