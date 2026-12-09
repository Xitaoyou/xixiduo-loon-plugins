# Siri AI 定向代理 · 手动节点版

只做一件事：把 6 个 Apple Intelligence / Siri 相关域名，指到你手动选定的一个固定海外节点；其它流量走你原来的规则。

> **适用版本：Loon 3.5.x。** 插件里只有 6 条域名规则，没有脚本、没有 MitM、没有定时任务、没有测速。

## 安装

[点此一键导入 Loon](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FSiriAI-Split-Proxy.plugin)

或复制地址到 Loon → 配置 → 插件 → ➕ → 从 URL 添加：

```text
https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/plugins/SiriAI-Split-Proxy.plugin
```

## 装完必须手动做的三件事

1. **给插件指定节点。** 进入插件配置，把这个插件的 PROXY 策略指向一个已有、能用的固定海外节点。不指定的话，Loon 可能退回用全局第一个节点，效果不可控。想换节点只改这一处。
2. **Loon 保持开启，运行模式选「自动分流（Filter）」，不是全局直连。** 如果你希望其它流量默认直连，去主配置把 FINAL 设为 DIRECT，并确认没有别的规则会先把普通流量推去代理。
3. **测试时看连接记录。** 在 Loon 的连接/请求记录里找下面那些域名，确认出口是你要的那个节点。

**不要配 url-test / fallback / load-balance 这类自动策略组。** 插件既不要求也不创建策略组，直接指定固定节点就行。

## 走代理的 6 个域名

| 域名 | 用途 |
| --- | --- |
| `guzzoni.apple.com` | Siri 与听写 |
| `*.smoot.apple.com` | Siri 搜索，以及 Spotlight、Safari、新闻、信息、音乐等 Apple 搜索 |
| `apple-relay.cloudflare.com` | 私有云计算（PCC） |
| `apple-relay.fastly-edge.com` | 私有云计算（PCC） |
| `cp4.cloudflare.com` | 私有云计算（PCC） |
| `apple-relay.apple.com` | Apple Intelligence 扩展 |

域名依据 [Apple 官方企业网络端点列表](https://support.apple.com/en-us/101555)。注意 `smoot.apple.com` 是共用搜索域名，相关 Apple 搜索请求也会一起被代理——靠域名规则没法只精确框住 Siri 进程。

## 为什么省电

- 不含脚本、MitM、Rewrite、定时任务、节点测速、故障切换；
- 只有 `[Rule]` 里的 6 条域名规则，闲置时不会主动发起任何请求；
- 匹配的域名有请求时才用那个固定节点。Loon 本身的 TUN 仍然开着，所以耗电不会比关掉 Loon 低；
- 不改你的 DNS、去广告插件、节点订阅和主配置。原来要 MitM 的去广告插件照旧工作。

## 出问题怎么查

| 现象 | 原因与处理 |
| --- | --- |
| 域名还是走直连 | 确认 Loon 是自动分流模式；检查主配置里有没有 `DOMAIN-SUFFIX,apple.com,DIRECT` 这类更靠前的规则盖掉插件 |
| 走的不是选的节点 | 回插件页重新指定 PROXY 对应的固定节点；没指定时可能退回全局首个节点 |
| Siri AI 还是不能用 | 先看节点通不通、请求记录对不对，再考虑 Apple ID 和设备地区。网络分流绕不过国行机型本身的功能限制 |
| 插件本身出问题 | 直接停用，立即回滚，不用动原有配置 |

## 格式依据

[Loon 插件规则与 PROXY 策略说明](https://nsloon.app/docs/Plugin/) · [Loon URL Scheme 导入说明](https://nsloon.app/docs/Scheme/) · [Apple 官方网络端点](https://support.apple.com/en-us/101555)
