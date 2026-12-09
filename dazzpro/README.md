# DazzPro —— Dazz 相机的 Pro 权益本地解锁

Theos 插件，**越狱和不越狱都能装**（不依赖 MobileSubstrate，注入 dylib 就行）。**它不是 Loon 插件**，原因见下。

## 为什么 Loon 做不到

对 Dazz 相机 2.18 的主程序查过一遍：

| 查什么 | 结果 |
| --- | --- |
| 自己的会员接口域名 | 没有。全部域名只有 Firebase、AdMob / Google 归因、Apple、CloudFront 素材、Instagram / TikTok 分享 |
| RevenueCat / Adapty / Qonversion | 0 处符号 |
| 服务端校验收据 | 没有，只有 Firebase 埋点里一个叫 `verifyReceipt:` 的参数名 |
| 会员判在哪 | 本地：遍历当前权益 + 校验签名 + 自己那份本地 JSON |
| 商品 ID 从哪来 | Firebase 远程配置的 `dazz_products_pro`、`dazz_products_onetime` |

权益完全不经过 HTTP，所以响应改写插件没有可改的东西——**抓包一片空白正是这个原因**，不是配置错。

## 插件做什么

在 App 运行时把本地的会员判定固定成会员态，三层：

| 层 | 动作 | 说明 |
| --- | --- | --- |
| L1 | 无参数、返回布尔的门控方法 | 命中会员类词（Pro / Vip / Premium / Subscribed / Purchased / Unlocked / Entitled / Lifetime / Forever / Membership）改成返回真；试用、欠费类词返回假 |
| L2 | 篡改检测那一步 | 置空，避免注入后被判成越狱环境触发降级 |
| L3 | 观察模式 | 只打印候选（类名 + 选择子 + 返回类型），不改任何东西，用来跟版 |

安全护栏：只处理主程序里的类，跳过 Firebase / Google / SDWebImage 这类静态链入的第三方；`RAW`、`ProRes`、`Progress`、`Property`、`Protect`、`Process`、`Proxy` 这些片段一律不碰，并显式排除 `isAppleProRAW*`、`isProgressive`、`isProxy` 等。

## 能力边界（照实说）

- ObjC 暴露出来的那层门控能直接换实现；Swift 原生直调、不进 ObjC 方法列表的改不到。
- Dazz 的会员界面和持久化类是 ObjC 可见的 Swift 类，但真正的门控入口是不是 ObjC 方法，要在真机上用观察模式打日志确认。
- 如果观察模式打出来的候选里没有门控点，下一步是按符号偏移做 inline hook，需要更细的实机日志。

## 构建

### GitHub Actions（仓库内已配，但需自己启用）

在 `ubuntu-latest` 上交叉编译，手动触发或改 `dazzpro/**` 时触发，产出三样：

| 产物 | 用途 |
| --- | --- |
| `dazzpro-rootful.deb` | 有根越狱（unc0ver / checkra1n / Taurine / palera1n 有根） |
| `dazzpro-rootless.deb` | 无根越狱（Dopamine / palera1n rootless） |
| `DazzPro.dylib` | TrollStore 或自签注入用 |

### 本地 Theos

```bash
export THEOS=~/theos
cd dazzpro
make package FINALPACKAGE=1        # 出 deb
make ARCHS=arm64                   # 出 .theos/obj/arm64/DazzPro.dylib
```

## 安装

**越狱（推荐）**：装对应架构的 deb，用 Filza / Sileo 装，或 `dpkg -i dazzpro-*.deb`；装完重启 App。

**TrollStore + TrollFools（iOS 14–17，不用砸壳）**：TrollFools 里选 Dazz → 注入 → 选 `DazzPro.dylib`。TrollFools 的官方限制列表明确支持「加密的 App Store 应用 + 裸 dylib」，本插件正是 thin arm64 裸 dylib。

**Sideloadly / zsign 自签（任意系统，需先砸壳）**：

```bash
python tools/inject_dylib.py --ipa Dazz_decrypted.ipa --dylib DazzPro.dylib -o DazzPro.ipa
```

打出注入好的 IPA 后再签名。脚本会拦 FairPlay 加密、头部空间不足、重复注入三种情况，报错时不改文件。

装完完全退出 Dazz 再打开。日志：

```bash
log stream --predicate 'subsystem == "com.xitaoyou.dazzpro"'
```

各路线的前置条件、踩坑对照、不越狱时的跟版办法见 [docs/NoJailbreak.md](docs/NoJailbreak.md)。

## 跟版 / 排障

1. 打开观察模式（`defaults write com.dazz.camera.vintagecamera DazzProDump -bool YES`），重启 App，看候选列表；
2. 点开会员页时反复求值的那些就是真正的门控；
3. 把选择子加进强词表，或把类名加进购买相关名单；Swift 原生方法改走 inline hook；
4. 跟完版 `defaults delete com.dazz.camera.vintagecamera DazzProDump` 关掉。

## 边界

- 只改本机运行时判定，服务端若做二次校验（当前实测没有）仍会拦；
- 不动支付流程、不改商品价格、不伪造商品；
- 不要和其它 StoreKit hook 类插件（StoreKitHelper、IAPFree 这类）同时装，会互相覆盖；
- 越狱环境本身有风险，把篡改检测置空只是让 App 不当成篡改，不代表设备变安全。
