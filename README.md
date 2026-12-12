<div align="center">

# 西西多 · Loon 插件库

iOS 上的去广告、会员权益和代理分流，一个 Loon 全搞定。每个插件点一下导入，不用手写规则。

[![Stars](https://img.shields.io/github/stars/Xitaoyou/xixiduo-loon-plugins?style=flat-square&color=1f6feb)](https://github.com/Xitaoyou/xixiduo-loon-plugins/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/Xitaoyou/xixiduo-loon-plugins?style=flat-square&color=2ea043)](https://github.com/Xitaoyou/xixiduo-loon-plugins/commits/main)
[![Loon](https://img.shields.io/badge/Loon-3.5.1%2B-8957e5?style=flat-square)](https://nsloon.app)
[![License](https://img.shields.io/github/license/Xitaoyou/xixiduo-loon-plugins?style=flat-square)](LICENSE)

**[去广告](#去广告与精简) · [会员解锁](#会员解锁) · [网络与代理](#网络与代理) · [SideStore](#sidestore) · [浏览器脚本](#浏览器脚本) · [节点订阅](#节点订阅)**

</div>

---

## 三步装好

1. **装 Loon** —— App Store 搜 Loon，付费应用。
2. **开 MitM** —— Loon → 设置 → MitM，生成并安装证书；装完去系统「设置 → 通用 → 关于本机 → 证书信任设置」把证书开关打开。这一步漏掉，所有去广告和会员类插件都不生效。
3. **导入并用起来** —— 在下面的表格里点「导入」，回到 Loon 确认插件已启用，然后把这个 App 从后台彻底划掉重新打开。

<details>
<summary><b>装了没反应？先看这四条</b></summary>

| 现象 | 原因 | 怎么办 |
| --- | --- | --- |
| 插件显示已启用，但广告还在 | MitM 没开，或证书没在系统里信任 | 回到第 2 步逐项确认 |
| 刚改成新设置，界面没变化 | App 里有旧响应的缓存 | 上滑杀掉 App 再打开，必要时重启一次 Loon |
| 两个同类插件同时开，效果反而变差 | 同一份响应被两个脚本先后改写 | 同类插件只留一个 |
| 导入时提示下载失败 | 国内连不上 `raw.githubusercontent.com` | 换 [镜像地址](docs/Mirror.md) |

</details>

---

## 去广告与精简

| 插件 | 装完什么效果 | 导入 |
| --- | --- | --- |
| **哔哩哔哩** | 清掉开屏、首页信息流、视频下方的广告；修复 AI 字幕；自动跳过恰饭片段；首页和搜索页可以只留想要的部分 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FBilibili-AI-Enhanced.plugin) |
| **京东** | 清开屏、首页悬浮挂件、活动弹窗和促销楼层，五个开关自己调 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FJD-Clean-Enhanced.lpx) · [说明](docs/JD-Clean-Enhanced.md) |
| **淘宝**（实验） | 清开屏、首页和「我的淘宝」的营销弹层与悬浮卡、大促惊喜券页面、飞猪旅行节卡片；推荐流里的广告按标记过滤，普通商品不动。四个开关自己调 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FTaobao_Clean_Enhanced_2026.lpx) |
| **芒果 TV** | 清开屏、摇一摇跳转和页面推广 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FMangoTV-Enhanced.plugin) |
| **携程** | 拦掉指定的广告域名和接口 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FCtrip-Adblock.lpx) |
| **菜鸟** | 清开屏和页面广告，需要配合下面两个拦截器一起装 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FCainiao-Adblock-Full.plugin) |
| **123 云盘** · 完整版 | 清应用内广告并拦广告域名，单独装就能用 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2F123Pan-Splash-Full.plugin) |
| **123 云盘** · 精简版 | 只清广告开关，要配拦截器 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2F123Pan-Splash-Enhanced.plugin) |
| **广告平台补充拦截** | 补拦一批广告平台域名，不需要 MitM；菜鸟和 123 云盘精简版靠它补齐 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FAdPlatform-Supplement.plugin) |

## 会员解锁

装上之后，App 里的会员图标会亮、会员功能能点开。**只有本机能看到的才改得动**——需要服务器点头的部分（付费音频的字节、云端模板、AI 算力排队、CDN 限速）改不动，那部分照旧按你真实账号走。

| 应用 | 装完什么效果 | 支持版本 | 导入 |
| --- | --- | --- | --- |
| **夸克网盘** | 会员入口和倍速菜单出现，视频默认最高清晰度，广告位清空，能一键抓下载直链；下载并发可以往上抬（默认 32，超过 64 反而掉速） | 不限版本，按响应内容识别，夸克改名换路径也不容易失效 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FQuarkEnhance.plugin) · [说明](docs/QuarkEnhance.md) |
| **Wink** | 会员图标亮起，购买页显示已购，AI 修复的次数不再显示为 0，排队提示可以不弹 | 不限版本，改版后按响应内容兜底，认不出就原样放行 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FWink_VIP.plugin) · [说明](docs/Wink-VIP.md) |
| **轻听英语** | 无限在线收听、下载额度拉满、词根和柯林斯词典解锁、购买页显示已买 | **1.9.1、2.0.6**。2.0.6 要开着「V3 加密响应降级」；界面报错就关掉它，只留明文接口 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FQingTing_English_VIP.plugin) · [说明](docs/QingTing-English-VIP.md) |
| **一木记账** | 会员类型显示永久会员，到期时间 2099 年 | 2.6.2 有人实测可用；其他版本自行测试，App 改版后可能失效 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FYimu_Bookkeeping_Loon_2.6.0.plugin) |

<details>
<summary><b>哪些真能用，哪些只是看着变了</b></summary>

| 能用的 | 只是看着变了 |
| --- | --- |
| 界面上的会员标识、门槛按钮、菜单项 | 需要服务器下发内容的（付费课程音频、云端模板、AI 出图） |
| 客户端自己算的配额、次数、清晰度排序 | 服务器按真实账号算的配额、排队、CDN 限速 |
| 已经发到你手机的数据里的排序和过滤 | 服务器根本没发给你的流和文件 |

一句话：**改的是 App 在本机读到的那份数据，不是服务器对你的认定。** 装完没效果，多半是判定发生在服务器，各自说明里写了边界在哪。

</details>

## 网络与代理

| 插件 | 装完什么效果 | 导入 |
| --- | --- | --- |
| **Siri AI 定向代理** | 只把 6 个 Apple Intelligence / Siri 域名指到你手动选的固定节点，其余流量照旧。不带测速、不带脚本、不额外耗电 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSiriAI-Split-Proxy.plugin) · [说明](docs/SiriAI-Split-Proxy.md) |
| **常用服务检测**（测试版） | 长按节点就能测一遍常用服务能不能通、走的是哪个地区，结果以卡片形式弹出 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FService-Check.plugin) · [说明](docs/Service-Check.md) |

## SideStore

| 插件 | 装完什么效果 | 导入 |
| --- | --- | --- |
| **刷新助手** | 常驻回环和 IP 改写，新版 SideStore 刷新必需 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-Refresh.lpx) |
| **IPv6 按需开关** | 刷新前打开、刷完关掉；开启期间关闭 Loon TUN 的 IPv6 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-IPv6-OnDemand.lpx) |
| **官方参数对照测试** | 独立诊断版，用来判断问题出在回环还是别处 | [导入](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSideStore-Official-Loopback-Test.lpx) |

<details>
<summary><b>SideStore 0.7 以后为什么要开两个插件</b></summary>

新版 `minimuxer` 只认「有 IPv4、没有 IPv6」的本地 `utun`，而 Loon 的 `utun4` 天生带链路本地 IPv6，于是被它排除掉，报 `DeviceEndpointNotInitialized`。

所以拆成两件事：刷新助手常驻；IPv6 按需开关在刷新前手动打开、刷完关掉。Loon 没有公开的刷新事件钩子，这一步只能手动。切换之后断开重连一次 Loon VPN，让接口重建。

</details>

## 浏览器脚本

电脑浏览器先装 Tampermonkey 或 Violentmonkey，再点下面的链接安装。

| 脚本 | 装完什么效果 | 安装 |
| --- | --- | --- |
| **Kubb TV** | 播放页会员态、广告清理；碰到假档位自动搜同名高清，进播放页静默预搜，1080P 直连 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/kubb-vip.user.js) |
| **金牌影院** | 免登录直取最高画质（1080P/蓝光）；清首页轮转里的体育推广位（换图不删帧，轮播不断）、暂停广告、贴片广告、博彩外链与站长统计；右下角齿轮可逐项开关。想用扩展版（多一层网络拦截）见下方说明 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/jzzx-vip.user.js) |
| **欧乐影院** | 解锁全部会员权益、给空壳条目补真链、按片长认出正片、高清/超清双档真实可切（`url` 高清 720、`vip_urls[0]` 超清 1080，互不顶替）、进播放页默认自动超清、拖进度条不再卡（首字节超时先同 URL 重试再换 720 同索引孪生）、去水印和广告位 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js) · [说明](docs/Olevod-VIP.md) |
| **欧乐影院** · 稳定版 2.8.5 | 2.8.0 那套老链路，只修右下角面板：原生勾选框换成自绘滑块、整行都能点、状态实时同步、关掉面板后还能点回来。清晰度与取流逻辑和 2.8.0 一模一样——没有 2.10 的双档切换，也没有拖进度条重试 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/stable/olevod-vip-2.8.5.user.js) |
| **欧乐影院** · 原版 2.8.0 | 2026-12-07 的最后一版单文件老逻辑，面板是坏的（勾选框被站点样式吃掉）。只作回退对照 | [安装](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/stable/olevod-vip-2.8.0.user.js) |


<details>
<summary><b>金牌影院 · 扩展版（可选的加强形态）</b></summary>

油猴版能用就够。想要多一层「请求根本不发出去」的拦截（广告素材、统计上报在浏览器层直接断掉），
用仓库里的 Chrome MV3 扩展版：[extensions/jzzx-vip](https://github.com/Xitaoyou/xixiduo-loon-plugins/tree/main/extensions/jzzx-vip)

```
git clone --depth 1 https://github.com/Xitaoyou/xixiduo-loon-plugins.git
```

然后 `chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 → 选 `extensions/jzzx-vip`。
两个都装会重复清理，装一个就行。

</details>

## 节点订阅

免费节点，云端每 6 小时检测轮换一次。**云测速度不等于手机实际速度**，只用它判断能不能连通。

| 版本 | 怎么筛的 | 使用 |
| --- | --- | --- |
| 海外版 | GitHub 海外云测；每国最多 4 个，总共最多 30 个不同出口；延迟不超过 1000ms | [导入页面](https://xitaoyou.github.io/xixiduo-loon-plugins/#overseas) |
| 大陆版 | 广州机器每天北京时间 10:00 检测；只要求真的能代理 HTTPS、延迟不超过 1500ms | [导入页面](https://xitaoyou.github.io/xixiduo-loon-plugins/#mainland) |

筛选规则和候选池策略见 [候选池与精选池](docs/Node-Pools.md)，完整说明见 [免费节点说明](docs/Free-Nodes.md)。

---

## 已知边界

- 会员类插件只改 App 在本机读到的数据；服务端二次校验的能力改不动。
- 淘宝的信息流广告过滤是按响应里的广告标记做保守移除的，能清掉带标记的那些，没标记的搜不到。
- 广告有缓存，改完设置可能要完全退出 App 才见效。
- App 大版本更新后接口可能变，先停用对应插件排查，确认是插件的问题再等更新。

插件内保留原作者与引用信息，第三方内容权利归各自来源。本仓库使用 [MIT 许可证](LICENSE)。
