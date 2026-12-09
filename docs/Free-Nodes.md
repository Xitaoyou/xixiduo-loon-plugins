# 免费节点：大陆版与海外版

作者：西西多。独立节点订阅，不会替换你现有的配置、机场订阅或去广告插件。

导入页分成「免费节点大陆版」和「免费节点海外版」，两边都提供 Loon、Clash / Mihomo、Shadowrocket 三种格式。海外版的节点带 `海外测｜` 前缀，大陆版不带；海外版原有地址继续有效。

## 一句话选哪个

| | 大陆版 | 海外版 |
| --- | --- | --- |
| 谁在用 | 国内线路优先 | 通用 |
| 多久测一次 | 广州机器每天北京时间 10:00 | 云端每小时看上游、每 6 小时完整复测 |
| 门槛 | 真的能代理 HTTPS，延迟不超过 1500ms | 延迟不超过 1000ms、下载中位数不低于 10Mbps、AI 至少两项通过 |
| 数量 | 最多 30 个不同出口 | 每国最多 4 个，总共最多 30 个 |

## 大陆版怎么筛

每天北京时间 10:00 由广州的 Windows 机器检测一次，也可以手动触发。**只有完整检测成功才更新订阅**，失败就留着上一版。

来源是公开的 `pixelor/ecfg` 和 [Pawdroid/Free-servers](https://github.com/Pawdroid/Free-servers)，按固定提交和文件摘要校验，按连接参数去重。优先测小来源；扩展来源每天轮换最多 128 个，总检测上限 256 个。上一版已经发布过的配置优先复测，上游删了也不会直接丢。

**普通节点只要求两件事：真的能代理 HTTPS，延迟不超过 1500ms。** 不要求过 AI、不要求下载速度、不看 IP 质量。国家不限数量，总共最多 30 个不同出口。美国、日本、新加坡、香港、台湾、英国、德国、意大利先各保一个合格出口；这个国家连 1500ms 内都没有，才放宽到 2500ms 补一个；还是没有就空着，不虚构。

7 天内同一配置同一出口每天只计一次入选，累计 5 个入选日最多能拿 25% 的排名加成，近期失败会扣掉加成并加重惩罚。**实际延迟仍然必须达标**，不用加权数字去伪造节点名里的实测值。

能出的推荐项：

- `GPT 解锁|xxx` —— 只从 ChatGPT 检测通过的节点里挑；
- `Gemini解锁|xxx` —— 只从 Gemini 检测通过的节点里挑；
- 流媒体推荐 —— 四项流媒体检测全过才有；
- 下载推荐 —— 只比完整下载测速成功的节点；
- 日常推荐 —— 入选节点里延迟最低的那个。

有节点同时过了 GPT 和 Gemini，就出 `AI解锁丨xxx` 加一个不同出口的备选，不再重复列单项。没有合格项就省略，不凑数。订阅第一项是「西西多大陆用免费节点：原检测时间」，用的就是本轮第一个合格节点。

检测前后会做一次阿里云、华为云的直连小流量基准。下载单连接串行，三次 4MiB 取中位数。每轮接收上限 2GiB、发送 128MiB、90 分钟，每月发送预算 5GiB，异常就不发布。国内基准异常时仍然可以发布连得通的结果，但会清掉本轮未验证的速度、暂停下载推荐。

**云测速度不等于你手机上的速度。**

## 海外版怎么筛

云端每小时看一次上游提交，变了就完整检测，没变每 6 小时复测。入选要求：

- 基本 HTTPS 延迟不超过 1000ms
- 当轮下载中位数不低于 10Mbps
- ChatGPT / Claude / Gemini 至少两项通过
- 没有已知 IP 风险（质量未知可以留）

每国最多 4 个、总共最多 30 个不同出口 IP，美国、日本、新加坡、德国各留一个名额。推荐只从这 30 个里挑，不会额外增加连接。

稳定性只参与排名，不是硬门槛——新节点、观察不足 12 小时、成功率不到 95% 的，只要当轮达标都能入选，只是排名靠后。

节点名长这样：`🇯🇵 日本 01｜120ms · 20.00Mbps`。`ms` 是三个独立提供方里至少两个的中位数，`Mbps` 是当轮预热后三次 8MiB 完整下载的吞吐中位数，**不是峰值带宽**。

## 推荐项怎么选

| 推荐 | 条件 |
| --- | --- |
| AI 推荐 / 备选 AI | 至少两项 AI 通过，主备要不同出口 IP，三项通过优先于两项 |
| 纯净 IP 推荐 | 四个风险字段全部明确为 false 且风险分为 0，再要过两项 AI 和下载测速。没有就整行省略 |
| 流媒体推荐 | Netflix、Disney+、YouTube Premium、Prime Video 四项全过 |
| 下载推荐 | 只比本轮完整下载测速成功的节点 |

**这些检测只做端点和地区判断，不证明账号能登录、能聊天、能播放。** IP 查询也只有一个来源，不能证明绝对纯净。

推荐项和刷新时间是真实节点别名，不是占位符。同一条连接可能同时出现在推荐和普通列表里；状态文件里的 `nodes` 是独立节点数，`published_rows` 是含别名的行数。

当前推荐被挑战者替换，需要连续两轮综合得分高出 20% 以上；失效、退出精选或不再合格时立即替换。

## 怎么添加

**Loon**（在 iPhone 上点）：

[一键添加免费节点](https://www.nsloon.com/openloon/import?nodelist=https%3A%2F%2Fraw.githubusercontent.com%2FXitaoyou%2Fxixiduo-loon-plugins%2Fmain%2Fsubscriptions%2F%E5%85%8D%E8%B4%B9%E8%8A%82%E7%82%B9&name=%E5%85%8D%E8%B4%B9%E8%8A%82%E7%82%B9)

手动添加：Loon → 订阅节点 → 新建「免费节点」，粘贴：

```text
https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/subscriptions/%E5%85%8D%E8%B4%B9%E8%8A%82%E7%82%B9
```

这已经是 Loon 标准格式，不需要额外解析器。导入链接带了 `name` 参数，但 Loon 官方没承诺支持，没预填就手写一次「免费节点」。旧地址 `free-nodes.txt` 继续更新。

**Clash / Mihomo**：[配置订阅](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/subscriptions/free-nodes-clash.yaml)，适用于 FlClash、Clash Verge Rev 等支持 Hysteria2 的客户端，不适用于原版旧 Clash。默认 DIRECT，要代理时在「免费节点」组里选。

**Shadowrocket**：[通用订阅](https://raw.githubusercontent.com/Xitaoyou/xixiduo-loon-plugins/main/subscriptions/free-nodes-shadowrocket.txt)，Base64 编码的协议列表，添加后沿用你原来的路由配置。

两种格式都从同一份检测结果导出，每轮同步生成。客户端那边还要自己开订阅自动更新，手机端建议每天一次。

也可以去 Actions → Update free nodes → Run workflow 手动触发。GitHub 的定时任务可能延迟，公共仓库长期没活动还可能被停用。

## 检测判据的细节

- **Netflix**：需要两个非自制剧片目页返回正常的影视结构信息，fast.com 通了或登录页可打开都不算解锁。
- **Disney+**：走公开的设备 / 令牌 / 会话流程看支持地区，不登录用户账号。
- **YouTube Premium**：看页面内容和地区限制提示。
- **Prime Video**：看页面地区信息和受限提示。
- **ChatGPT**：iOS 端点的预期提示 + 合规的 JSON 返回。
- **Claude**：官方 trace 里的地区。
- **Gemini**：网页上的地区标记。

**这些都是端点和地区推断，不证明账户能登录、能真实聊天、所有模型可用。**

## 可靠性与失败处理

三个独立提供方各探三次、至少两个健康且各成功两次，才产生有效延迟；探测站自己挂了不计节点失败。详细测速集中到同一台云端机器；机器基线低于 30Mbps、前后基线差超过四倍、检测核心报错、缺片或大面积失败，都保留上一份完整版本。

同一出口、同一测速版本、同一区域的数据才累计性能历史。完整失败的节点立即退出并隔离，30 分钟、两小时各复查一次，三轮都失败才冷却七天。连续两轮延迟超过 1000ms 的改成每天低频复测。

三端文件和公开池状态用同一轮次原子发布，失败不改订阅刷新时间。没有合格节点时允许发布空列表，不用不合格结果补位。生成状态看 [free-nodes.json](../subscriptions/free-nodes.json)，运行记录看 [Actions](https://github.com/Xitaoyou/xixiduo-loon-plugins/actions/workflows/free-nodes.yml)。

## 边界

- 只生成公开节点，不接入任何人的个人机场，不接收上游的规则、脚本或 DNS。
- 代理请求禁止回退直连，核心固定版本并核验官方摘要。
- 无法在国内代替真机验证所有 Loon / Shadowrocket 版本。
- 平时只去广告就保持规则模式、各策略组 DIRECT；需要代理再选节点。全部检测在云端完成，手机不用后台跑脚本。

## 来源与许可

公开来源 [pixelor/ecfg](https://github.com/pixelor/ecfg)，读同一提交下的六个 `ecfg6*` 文件，备用是 APK 里的公开 CDN。不访问会员接口，不用内嵌令牌，不混个人机场信息。

转换器和测试在 [scripts/free-nodes](../scripts/free-nodes)。原创部分 MIT；服务判据改编自 [FlClash](https://github.com/chen08209/FlClash/blob/main/core/service_rules.go)，相关模块按 [GPL-3.0-or-later](../scripts/service-check/COPYING) 使用。**代码许可不代表你拥有上游节点或获得其使用授权。**

参考：[Loon 订阅文档](https://nsloon.app/docs/Node/subscription/)、[IPQuery API](https://ipquery.io/developers/api)。

候选池和淘汰规则见 [候选池与精选池](Node-Pools.md)。
