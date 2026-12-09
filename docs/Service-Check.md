# 常用服务检测

长按 Loon 节点列表里的某个节点 → 工具菜单 → 「检测常用服务」，会弹一张卡片告诉你这台机器能连上哪些服务、走的是哪个地区。

> **适用版本：Loon 3.5.x。** 这是手动触发的诊断工具，不常驻、不后台轮询、不改你的节点和分流。

## 安装

[点此一键导入 Loon](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FService-Check.plugin)

装完在 Loon 首页 → 脚本里能看到它；更新插件后同样从上面的长按入口运行。

## 设置

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| 检测范围 | core | core 测 GitHub、ChatGPT、Claude、Gemini 四项；all 测全部 13 项 |
| 检测路径 | current | current 按当前分流规则走；DIRECT 强制直连；也可以填某个节点或策略组的准确名称 |
| 查询 IP 类型与质量 | 开 | 关闭后只测服务，不请求 IP 数据源 |
| 单次超时 | 10 秒 | 每个请求 10 秒，整轮预算 100 秒，最多 4 项并行 |

**注意**：从长按菜单启动**不会**自动使用你长按的那个节点。要测指定节点，得在「检测路径」里把它的准确名称填进去。

## 卡片上有什么

IP、网络类型、质量参考，以及每项服务的图标、名称、状态、已知地区和耗时。地区未知时直接省略。

IP 质量分四档显示：绿色「优」、黄色「一般」、红色「风险」、灰色「未知」。这是 FlClash 的判定规则——Tor 或滥用标记算风险，机房算一般，住宅 / 移动 / 企业算优。**它不是风险评分，也不保证能解锁 AI、IP 没被人滥用、账号安全。** VPN / 代理标记单独显示，不参与打分。

没拿到数据时显示「未知」，**不会把缺失的风险字段当成没风险**。

## 检测的 13 项服务

Google、GitHub、YouTube Premium、ChatGPT、Claude、Gemini、Netflix、Disney+、Prime Video、Spotify、TikTok、Discord、哔哩哔哩番剧。

判断依据是页面标记和接口返回的地区信息，FlClash 的规则改写而来。**能连通 ≠ 能登录、能聊天、能播放。**

## 几个必须知道的边界

- **current 模式下不同探测域名可能走了不同出口。** 卡片上显示的 IP 是「IP 查询那一次请求」看到的地址，不代表所有 AI 和流媒体出口。要测同一个节点，就把检测路径写成它的准确名称。
- IP 查询会把你当前的公网 IP 发给第三方查询服务（ident.me、ipquery.io、ipapi.is、ipify.org），全部走 HTTPS，不需要账号或 API Key。
- Loon 不像 Go 内核那样能流式截断响应，Gemini 这类页面可能比较大，所以默认只测 core 四项。
- 数据源限流、超时或字段缺失时显示未知，不做后台更新、不自动重试。

## IP 质量的判定细节

先用 ident.me 确定本次出口 IP，失败依次换 ipquery.io、ipify.org。再用 ipquery.io 或 ipapi.is 查这个地址的类型和风险字段。最多三个来源、串行失败回退。

四档对应关系：

| 显示 | 判定 |
| --- | --- |
| 优（绿） | 住宅、移动、企业 |
| 一般（黄） | 机房 / 数据中心 |
| 风险（红） | 被标记 Tor 或滥用 |
| 未知（灰） | 查询失败或字段缺失 |

## 入口的限制

Loon 目前没有向原生主页添加卡片的公开接口，所以本插件只能通过节点的长按菜单出报告。

## 来源与验证

检测逻辑参考 FlClash 的 `core/service_check.go` 与 `core/service_rules.go`，IP 质量部分参考 `lib/common/ip_quality.dart`、`lib/models/ip_quality.dart`，按 GPL-3.0-only 使用，许可原文见 `scripts/service-check/COPYING`。应用图标来自 [luestr/IconResource](https://github.com/luestr/IconResource)，商标归对应权利人。

脚本已通过语法检查和 15 组模拟场景（服务状态、IP 类型与风险、缺失字段、IP 不匹配、HTML 转义、国旗图标、关闭 IP 查询）。真正在 Loon 里的图文效果以实机为准。出问题停用插件即可，不影响原有分流。
