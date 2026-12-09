# 镜像与下载失败

插件、脚本都放在 GitHub。国内网络经常连不上 `raw.githubusercontent.com`，表现是「导入失败」「下载失败」「插件装上了但脚本 404」。

## 一句话办法

把地址里的

```
https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/
```

换成

```
https://cdn.jsdelivr.net/gh/Xitaoyou/xixiduo-loon-plugins@main/
```

后面路径原样保留。例如：

| 原地址 | 镜像地址 |
| --- | --- |
| `.../main/plugins/Wink_VIP.plugin` | `...@main/plugins/Wink_VIP.plugin` |
| `.../main/userscripts/kubb-vip.user.js` | `...@main/userscripts/kubb-vip.user.js` |

## 注意

- jsDelivr 对分支地址（`@main`）有缓存，一般 12 小时。刚更新完还看不到新版，是缓存没到期，不是没推上去。
- 日常用 `@main`；想稳，打 tag 后用 `@版本号`，tag 地址的缓存行为更可预期。
- 想立刻刷新，打开 `https://purge.jsdelivr.net/gh/Xitaoyou/xixiduo-loon-plugins@main/<路径>`。
- 分支地址随时会变，追求稳定可以等打 tag 后用 `@<tag>`。

## 导入方式

- **loon://import?plugin=...** — Safari 里点一下直达 Loon，少了 nsloon 中转。
- **nsloon 中转页** — 浏览器里打开后点按钮，本质一样。

两种只要有一个能用就行，连不上就换镜像。
