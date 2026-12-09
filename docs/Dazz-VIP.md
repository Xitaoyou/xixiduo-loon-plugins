# Dazz Pro · 会员解锁（越狱侧，不是 Loon 插件）

> **结论先说**：Dazz 相机没有任何自己的会员接口，会员判定 100% 在手机本地完成。**Loon / Surge / Quantumult X 这类响应改写插件在 Dazz 上结构上就无效**，抓包一片空白不是配置错了。能用的是越狱侧运行时插件：[dazzpro](../dazzpro)。

## 为什么 Loon 插件做不到

对 2.18 版主程序逐项查过（Mach-O，26.6 MB，未加密）：

| 查什么 | 结果 |
| --- | --- |
| 自己的会员接口域名 | **没有**。全部域名只有 Firebase、AdMob / Google 归因、Apple（iTunes、证书校验）、CloudFront 素材、Instagram / TikTok 分享 |
| RevenueCat / Adapty / Qonversion | 符号数 0 |
| SwiftyStoreKit / RMStore / TPInAppReceipt | 0（2.6.2 时代还在，2.18 已经移除） |
| 服务端校验收据 | 没有。唯一命中是 Firebase 埋点里一个叫 `verifyReceipt:` 的参数名 |
| 会员判在哪 | 本地：遍历 StoreKit 2 的当前权益 + 校验签名 + 自己那份本地 JSON |
| 本地缓存 | 键 `DazzStoreKitTransactionsKey`，在串行队列里读写 |
| 商品 ID 从哪来 | Firebase 远程配置的 `dazz_products_pro`、`dazz_products_onetime`，不是写死的 |

App 自己的诊断文案也印证是纯本地判断，比如「StoreKit has purchase history but no current Pro entitlement」「current entitlement failed StoreKit verification」。**权益根本不经过 HTTP，响应改写没有可改的东西。**

## 仓库里那两个 Dazz Loon 插件为什么也别用

`plugins/Dazz_VIP.plugin` 和 `Dazz_VIP_CDN.plugin` 是按早期推断写的，假设存在服务端校验、订阅管理平台、自有接口。实测三处**全都不存在**：`dazz.cam`、`dazzapp.com` 都是域名停放页，主程序里没有 RevenueCat 域名，收据只在本地校验。

所以这两个插件留在仓库只为历史对照，**不提供会员功能**。

## 真正的解法

见 [`dazzpro/`](../dazzpro)：一个 Theos 插件，在 Dazz 进程里把本地的会员判定固定成会员态。越狱装 deb，不越狱用 TrollStore 注入 dylib，都行。

| 层 | 做什么 |
| --- | --- |
| L1 | 在 Dazz 自己的类里，把「无参数、返回布尔、名字命中会员词」的判定改成返回真；试用 / 欠费类词改成返回假 |
| L2 | 把篡改检测那一步置空，避免注入后被判成越狱环境而触发降级 |
| L3 | 只打印候选不改东西的观察模式，用于跟版 |

安装与编译细节见 [dazzpro/README.md](../dazzpro/README.md) 和 [不越狱方案](../dazzpro/docs/NoJailbreak.md)。

## 能力边界

- 只改本机运行时判定。服务端若做二次校验（当前实测没有）仍会拦。
- ObjC 暴露的门控能直接换实现；Swift 原生直调、不进 ObjC 方法列表的改不到，需要按符号偏移做 inline hook，得先用观察模式拿实机日志确认门控点。
- 不动支付、不改价、不伪造商品。
- 不要和其它 StoreKit hook 类插件（StoreKitHelper、IAPFree 这类）同时装，会互相覆盖。

## 跟版流程

1. 打开观察模式，重启 App，翻一遍会员页，看日志里哪些判定被反复求值；
2. 把真正起门控作用的选择子加进词表，或把类名加进购买相关类名单；
3. 如果候选里根本没有门控点，说明走的是 Swift 原生直调，下一步是符号级 hook；
4. 跟完版关掉观察模式。
