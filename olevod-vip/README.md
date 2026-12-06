# 欧乐影院 · 会员功能增强（Tampermonkey 用户脚本）

> 站点：https://www.olevod.com/ （Vue3 + Pinia + plyr，接口域 api.olelive.com）  
> 版本：1.4.0

## 一键安装

https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/userscripts/olevod-vip.user.js

Chrome/Edge 138+ 需在扩展详情里打开「允许用户脚本」。

## 使用

右下角只有 36px 的「OV」圆点，点击展开开关卡片，再点一次或点「收起」关闭。卡片底部显示实时统计（超清 / 重建 / 直播 命中次数）。

| 开关 | 默认 | 实际作用 |
|---|---|---|
| 超清优先 | 开 | 详情响应里 `vip_urls[0].url`（1080p）同时写入「高清」和「超清」两个档位，另保留原 720p 作为第三档 |
| VIP 剧集重建 | 开 | 单文件剪辑型短剧的 VIP 集，按免费集区间推算 `clipFrom/clipTo` |
| 直播解锁 | 开 | 直播详情 `vip=false`，并补一个 type-0（标清）档位指向同一超清地址 |
| 倍速解锁 | 开 | 1.5x / 2.0x / 3.0x 不再要求会员 |
| 面板显示 | 开 | 关掉后圆点和卡片都隐藏 |

## 实测（2026-12-06，真实接口 + CloudFront 直连）

### 已验证有效

| 项目 | 数据 |
|---|---|
| 索引改写 | `auth_vod/auth_tv/auth_live/live_live` true→false，`vip_seek` false→true，6 档倍速 `is_vip` 全 false |
| 超清直链 | 87356 第 1 集：普通 `1280x640` → 超清 `1920x960`；88249：普通 `1280x720` → 超清 `1920x1080` |
| 超清覆盖 | 抽样 20 部，5 部（25%）服务端下发 `vip_urls`；其余只有单档，脚本无从提升 |
| VIP 集重建 | 88245（117 集，单文件 `9fANBGqk.mp4`）第 60/88/116 集重建后 master 返回 200，`1920x1080`，内层 7 段 `EXTINF:10.000`，首个 `.ts` 4,048,660 字节可下载 |
| 重建精度 | 免费 59 集平均 68,762 ms；整片实测 8,028 s ÷ 117 = 68,618 ms，误差 0.2% |
| XHR 拦截 | jsdom + 真实网络：`responseText` 读到的是改写后的 JSON（`auth_vod:false`、`ep1` 已是超清 ID） |

### 做不到的

| 项目 | 原因 |
|---|---|
| 服务端不下发地址的 VIP 影片 | 详情响应里 `url` 为空串，客户端没有任何可拼的源 |
| 只有单档片源的片子 | 抽样 75% 的片子服务端只给一档（多数本身是 1080p，部分是 720p），没有更高档可切 |
| 直播清晰度 | `_360` 与超清两个 master 内容完全相同（同 BANDWIDTH、同内层 opaque 路径），标清/超清只是档位名不同 |
| 直播内层播放列表 | `huifang.olelive.com` 返回 503（非浏览器环境），未验证真实播放 |

## 原理

- 会员判定：Pinia `user` store 的 `isVip` 即 `groupId === 3`，`isUser` 即 `userId != null`。脚本补一个本地 `userInfo{userId:1,groupId:3}` 让「超清」点击和直播默认档不再弹登录/开会员框，同时把 `LoginOut` 改成空函数，避免 13/14 响应码触发刷新循环。
- 倍速：`/v1/pub/index/data` 的 `vip_speed_rate_detail[].is_vip` 与 store 里的同名字段一起置 false。
- 播放器档位映射：`高清` → `urls[].url`，`超清` → `urls[].vip_urls[0].url`，默认档位是超清（`q==2`）。所以只把两个字段互换是错的（会让默认档拿到 720p），本版把两处都指向超清地址，另加一条 `高清` 兜底。
- 直播：`/v1/pub/live/info` 的 `detail.vip` 置 false；前端默认档由 `(e.length>1 && !auth_tv) || isVip` 决定，索引改写已让 `auth_tv=false`，因此默认直接落在超清档。

## 已知限制

- 直播地址依赖站点自身的 `dis/live` 转发，脚本不参与；内层 503 属服务端/网络环境问题。
- VIP 集重建是按平均时长线性外推，片头片尾长度不一致的剧集会漂移（88245 实测误差 0.2%，其它剧集未逐一验证）。
- 脚本不修改任何服务器数据，全部改写只发生在浏览器本地。
