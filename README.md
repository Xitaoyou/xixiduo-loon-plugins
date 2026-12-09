<div align="center">

# 西西多 · Loon 插件库

iOS 去广告、会员权益、代理分流，一个仓库装完。点一下导入，不用写规则。

[![Stars](https://img.shields.io/github/stars/Xitaoyou/xixiduo-loon-plugins?style=flat-square&color=1f6feb)](https://github.com/Xitaoyou/xixiduo-loon-plugins/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/Xitaoyou/xixiduo-loon-plugins?style=flat-square&color=2ea043)](https://github.com/Xitaoyou/xixiduo-loon-plugins/commits/main)
![Plugins](https://img.shields.io/badge/%E6%8F%92%E4%BB%B6-19-8957e5?style=flat-square)
[![License](https://img.shields.io/github/license/Xitaoyou/xixiduo-loon-plugins?style=flat-square)](LICENSE)

**[去广告与精简](#去广告与精简) · [会员解锁](#会员解锁) · [网络与代理](#网络与代理) · [SideStore](#sidestore) · [浏览器脚本](#浏览器脚本) · [节点订阅](#节点订阅)**

</div>

---

## 三步装好

1. **装 Loon** — App Store 搜索 Loon（付费应用）。
2. **开 MitM** — Loon → 设置 → MitM，生成并安装证书，再到「设置 → 通用 → 关于本机 → 证书信任设置」里信任。
3. **点导入** — 在下面找到要的插件点「导入」，回到 Loon 启用，然后把对应 App 完全退出再打开。

<details>
<summary><b>装完没效果？先看这里</b></summary>

- **去广告类**几乎都要 MitM + 信任证书，缺一样就不生效。
- 改完插件或 App 更新后，要**完全退出 App**（上滑杀掉）再打开，缓存才会刷新。
- 同类插件**不要重复启用**（例如原版 B 站插件与本库版本同时开，会互相改写）。
- 导入提示下载失败，多半是 `raw.githubusercontent.com` 连不上，看 [镜像说明](docs/Mirror.md)。

</details>

---

## 去广告与精简

| 插件 | 作用 | 安装 |
| --- | --- | --- |
| **哔哩哔哩** · 去广告 | 清开屏、首页信息流、视频下方广告；修复 AI 字幕；自动跳过恰饭片段；首页 / 搜索页可精简 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FBilibili-AI-Enhanced.plugin) |
| **京东** · 精简 | 清开屏、悬浮挂件、活动弹窗、促销楼层，5 个开关 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FJD-Clean-Enhanced.lpx) · [说明](docs/JD-Clean-Enhanced.md) |
| **芒果 TV** · 去广告 | 清开屏、摇一摇、页面推广 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FMangoTV-Enhanced.plugin) |
| **携程** · 去广告 | 拦截指定广告域名与接口 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FCtrip-Adblock.lpx) |
| **菜鸟** · 去广告 | 清开屏与页面广告，需配合下面两个拦截器 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FCainiao-Adblock-Full.plugin) |
| **123 云盘** · 完整版 | 清应用内广告并拦广告域名，可独立使用 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2F123Pan-Splash-Full.plugin) |
| **123 云盘** · 精简版 | 只清广告开关，需配合拦截器 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2F123Pan-Splash-Enhanced.plugin) |
| **广告平台补充拦截** | 补拦广告平台域名，不需要 MitM；菜鸟 / 123 云盘精简版依赖它 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FAdPlatform-Supplement.plugin) |

## 会员解锁

| 插件 | 作用 | 安装 |
| --- | --- | --- |
| **夸克网盘** · 增强 | 清晰度择优、直链抓取、会员态字段、广告位清空，一次遍历全做 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FQuarkEnhance.plugin) · [说明](docs/QuarkEnhance.md) |
| **Wink** · 会员解锁 | 会员态置真、AI 次数配额抬升、排队文案抹平 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FWink_VIP.plugin) · [说明](docs/Wink-VIP.md) |
| **轻听英语** · 会员解锁 | 无限在线收听与下载、词根 / 柯林斯词典权益 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FQingTing_English_VIP.plugin) · [说明](docs/QingTing-English-VIP.md) |
| **一木记账** · 永久会员 | 会员类型改为永久，到期时间推到 2099 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FYimu_Bookkeeping_Loon_2.6.0.plugin) |

> 这类插件只改 App 本机读到的响应。服务端二次校验的能力（付费内容字节、算力队列、限速）改不动，能不能用取决于 App 的实现，说明文档里写清了边界。

## 网络与代理

| 插件 | 作用 | 安装 |
| --- | --- | --- |
| **Siri AI 定向代理** | 只让 6 个 Apple Intelligence / Siri 域名走你手动指定的固定节点，无测速无脚本 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSiriAI-Split-Proxy.plugin) · [说明](docs/SiriAI-Split-Proxy.md) |
| **常用服务检测** 测试版 | 图文展示各服务连通与地区状态，手动运行 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FService-Check.plugin) · [说明](docs/Service-Check.md) |

## SideStore

| 插件 | 作用 | 安装 |
| --- | --- | --- |
| **刷新助手** | 常驻回环与 IP Rewrite，新版 SideStore 刷新必需 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-Refresh.lpx) |
| **IPv6 按需开关** | 刷新前开、刷新后关；开启期间关闭 Loon TUN 的 IPv6 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-IPv6-OnDemand.lpx) |
| **官方参数对照测试** | 独立诊断版，用来隔离回环问题 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-Official-Loopback-Test.lpx) |

<details>
<summary><b>SideStore 0.7+ 为什么要两个插件</b></summary>

新版 `minimuxer` 只接受有 IPv4、没有 IPv6 的本地 `utun`，而 Loon 的 `utun4` 默认带链路本地 IPv6，于是被排除、报 `DeviceEndpointNotInitialized`。

所以拆成两件：常驻开「刷新助手」，刷新前手动开「IPv6 按需开关」，刷完关掉。Loon 没有公开的刷新事件钩子，只能手动切。切换后断开重连一次 Loon VPN 让接口重建。

</details>

## 浏览器脚本

电脑浏览器装 Tampermonkey 或 Violentmonkey，点链接即可安装。

| 脚本 | 作用 | 安装 |
| --- | --- | --- |
| **Kubb TV** · 播放页增强 | 会员态、广告清理、点假档位自动搜同名高清、进播放页静默预搜、1080P 直连 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/kubb-vip.user.js) |
| **欧乐影院** · 会员解锁 | 假装 VIP 解锁全部权益、空壳条目补真链、短剧推演补集、按片长认正片、1080P 优先、去水印与广告位 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js) · [说明](docs/Olevod-VIP.md) |

## 节点订阅

免费节点，每 6 小时自动检测轮换。云端测速不等于手机实际速度。

| 版本 | 说明 | 使用 |
| --- | --- | --- |
| 海外版 | GitHub 海外云测，每国最多 4 个、总计最多 30 个 | [导入页面](https://xitaoyou.github.io/xixiduo-loon-plugins/#overseas) |
| 大陆版 | 广州每日检测，连通且延迟 < 1200ms | [导入页面](https://xitaoyou.github.io/xixiduo-loon-plugins/#mainland) |

规则细节见 [候选池与精选池](docs/Node-Pools.md) · [免费节点说明](docs/Free-Nodes.md)。

---

## 已知边界

- 会员类插件只改 App 本机读到的数据，服务端二次校验的能力改不动。
- 部分广告有缓存，可能要完全退出 App 才更新。
- App 大版本更新后接口可能变，用不了先停用对应插件排查。

插件内保留原作者与引用信息，第三方内容权利归其来源。本仓库使用 [MIT 许可证](LICENSE)。
