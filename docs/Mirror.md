# 镜像与下载失败

插件和脚本都放在 GitHub。国内直连 `raw.githubusercontent.com` 经常不通，表现是导入失败、下载失败，或者插件装上了但脚本 404。

## 一句话办法

把地址里的

```text
https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/
```

换成

```text
https://cdn.jsdelivr.net/gh/Xitaoyou/xixiduo-loon-plugins@main/
```

后面的路径原样保留。例如：

| 原地址 | 镜像地址 |
| --- | --- |
| `.../main/plugins/Wink_VIP.plugin` | `...@main/plugins/Wink_VIP.plugin` |
| `.../main/userscripts/kubb-vip.user.js` | `...@main/userscripts/kubb-vip.user.js` |

## 关于缓存

jsDelivr 对 `@main` 这类分支地址有缓存，一般 12 小时。刚更新完看不到新版是缓存没到期，不是没推上去。

想立刻刷新，打开：

```text
https://purge.jsdelivr.net/gh/Xitaoyou/xixiduo-loon-plugins@main/<路径>
```

追求稳定可以等打了 tag 之后用 `@<tag>` 代替 `@main`。

## 两种导入方式

- **`loon://import?plugin=...`** —— Safari 里点一下直达 Loon，少一次跳转；
- **nsloon 中转页** —— 浏览器里打开后点按钮，本质一样。

能用哪个用哪个，连不上就换镜像。
