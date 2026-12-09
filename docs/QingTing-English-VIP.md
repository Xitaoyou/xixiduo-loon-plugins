# 轻听英语 VIP · 权益解锁

装上之后：在线收听不限、下载额度拉满、词根和柯林斯词典能点开、购买页显示已买。

> **适用版本：1.9.1、2.0.6。** 1.9.1 走明文接口；2.0.6 的启动响应是加密的，需要开着「V3 加密响应降级」。界面报错或会员态不刷新，就把这一项关掉，只留明文接口。Loon 需 3.5.1 (998) 或更高。

插件：`plugins/QingTing_English_VIP.plugin` · 脚本：`scripts/qingting/vip.js`、`scripts/qingting/probe.js`

## 安装

[点此一键导入 Loon](https://www.nsloon.com/openloon/import?plugin=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fplugins%2FQingTing_English_VIP.plugin)

或复制地址到 Loon → 配置 → 插件 → 右上角 ➕ → 从 URL 添加：

```text
https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/plugins/QingTing_English_VIP.plugin
```

装完必须做的事：

1. 确认 MitM 已开启、证书已信任（插件会自动把 `api.beingfine.cn`、`sapi.beingfine.cn`、`learnywhere.cn` 加进 hostname）；
2. 把轻听英语从后台划掉再打开，让它重新拉一次启动接口。

## 开关

| 开关 | 默认 | 打开后会怎样 |
| --- | --- | --- |
| 权益字段改写 | 开 | 启动接口里的收听、下载、词根、柯林斯、用户类型全部拉满 |
| V3 加密响应降级 | 开 | 2.0.6 的加密响应改成明文形态再注入权益。新版客户端只认密文时，关掉这一项 |
| 购买页会员态 | 开 | 购买页显示已开通，到期时间写远 |
| 促销权益位 | 开 | 促销弹窗里的权益项全部置为已拥有 |
| 下载额度 | 999 | 只往上抬，不会往下压 |
| 到期时间戳 | 2099 年 | 毫秒值，只往上抬 |
| 接口探测 | 关 | 排障用：只记接口形态不改响应 |
| 排障日志 | 关 | 排障用：每次改写弹通知说明改了哪个接口、多少处 |

## 装完怎么验

1. 开「接口探测」，重开 App，通知里能看到 `path=`、`enc=`、`bodyType=` 这些信息，确认打到了预期的接口；
2. 关掉探测，开「排障日志」，重开 App，应看到「启动响应权益改写 N 处」；
3. 检查三处：下载中心额度是不是变成 999、柯林斯和词根入口能不能点、下载按钮还提不提示会员。

Loon 日志里搜「轻听英语 VIP」能看到每次改写的记录。

## 边界

- **服务端仍然是真实账号。** 插件只改手机读到的数据。凡是服务端在发音频、发密文时还要校验一次权益的路径（加密资源、付费课程音频地址），改字段解不开。
- **加密响应不能伪造。** 密钥的派生逻辑在 App 里，脚本层拿不到；降级只在客户端愿意接受明文时有效。
- **不要给商品列表造假条目。** 购买走的系统内购，假商品点了会失败，还可能触发风控。
- 和「轻听英语 2.0.6 只读诊断」插件互斥：两个都开时，诊断插件看到的是已经改过的响应，读数失真。排障时先关主插件。

## App 改版了怎么办

1. 开「接口探测」，重开 App，通知里看新路径和新字段名；
2. 把新字段名加进 `scripts/qingting/vip.js` 的字段词表，新域名加进插件的 `[Script]` 和 `[MitM]`；
3. 跑 `node tests/qingting/plugin.js` 和 `node tests/qingting/run.js`，再补一条测试样本。
