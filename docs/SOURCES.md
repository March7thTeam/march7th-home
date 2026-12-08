# 目录来源与授权清单

核对日期：2026-12-08。目录里的 23 个入口都在这里登记了来源。新增入口时，先在这里登记来源，再改 `src/data.mjs`。

核对方法：
- 查 Vercel 项目关联的 Git 仓库和域名，找出每个子域名对应的代码。
- 查 GitHub 的 fork 关系，并比较上游和 fork 的提交（`compare 上游...fork`）。
- 看线上页面的署名和 `/api/meta`。
- 看自研仓库的贡献者。

结论：8 个原创，15 个托管。托管的 15 个里，14 个是社区作者的开源玩家工具或日常工具，1 个是 Misskey 实例。托管项上我们只加过 SEO 元数据（站点标题、canonical、robots、sitemap），功能没有改动。

## 原创（8）

| 入口 | 仓库 | 依据 |
| --- | --- | --- |
| AI API 换乘枢纽 | March7thTeam/march7th-api（MIT） | Python 自研，提交者为 luomo66ccff、Amahane-Hikari |
| March7th Paste | March7thTeam/CloudPaste 下的 `march7th-paste/` | 独立的 Next.js + PostgreSQL 应用（4.0.0），和 CloudPaste（Vue + Workers）技术栈不同。它只是放在 CloudPaste 的 fork 仓库里，没有用到 CloudPaste 的代码 |
| EarthOL 玩家档案 | Yang-qwq/earthol-player-profile | 页面署名是成员阳（Yang-qwq）。仓库没有公开（链接 404），没法从代码核实 |
| 雾港档案 | March7thTeam/fog-harbor-archive | luomo66ccff 提交 22 次 |
| Design Atlas | March7thTeam/design-atlas | luomo66ccff 提交 17 次 |
| mc-bot | March7thTeam/mc-bot（MIT） | 用 Mineflayer 库自己写的。借鉴了哪些、代码归属，见仓库里的 UPSTREAM_REFERENCES.md 和 THIRD_PARTY_NOTICES.md |
| Boardroom | March7thTeam/boardroom（MIT） | 成员 Yang-qwq、HarukiTakehata 提交 |
| 白名单下载代理 | March7thTeam/file-download-proxy（MIT） | luomo66ccff 提交 5 次 |

## 托管（15）

「我们的改动」一列：数字是我们比上游多出的提交数，全部只涉及 SEO 元数据；「落后」是我们比上游少的提交数。

| 入口 | 我们的部署 | 上游（原作者） | 上游许可 | 我们的改动 |
| --- | --- | --- | --- | --- |
| 三月第七站 | 自建 Misskey 实例 | misskey-dev/misskey 2026.10.0 | AGPL-3.0 | 我们运营社区；`/api/meta` 的源码地址指向官方仓库，没发现改过软件 |
| 跃迁模拟器 | luomo66ccff/HSR-Warp-Simulator（fork） | Mantan21/HSR-Warp-Simulator | MIT | 1 |
| 流光忆庭 | luomo66ccff/sr-light-cone（fork） | blacktunes/sr-light-cone | **未声明** | 1 |
| 星穹短信 | luomo66ccff/sr-message-maker（fork） | blacktunes/sr-message-maker | **未声明** | 2；落后 15 |
| 罗浮杂俎 | luomo66ccff/sr-ghostly-grove（fork） | blacktunes/sr-ghostly-grove | **未声明** | 1 |
| 祈愿模拟器 | luomo66ccff/1Genshin-Impact-Wish-Simulator（fork） | Mantan21/Genshin-Impact-Wish-Simulator | MIT | 2 |
| 伤害计算与可视化 | luomo66ccff/GenshinImpactDMGvisualizer_WEB（fork） | never1andwxy/GenshinImpactDMGvisualizer_WEB | **未声明** | 1 |
| 琴谱练习与录制 | luomo66ccff/genshin-music（fork） | Specy/genshin-music | AGPL-3.0 | 1；落后 546 |
| 原神钢琴 | luomo66ccff/Genshin-piano（fork） | Ran-ying/Genshin-piano | MIT | 1 |
| 随机组队 | luomo66ccff/genshin-impact-team-randomizer（fork） | Pustur/genshin-impact-team-randomizer | MIT | 1；落后 120 |
| 原神，启动！ | luomo66ccff/genshin-start-web（导入，不是 fork） | righit（首个提交的作者；原仓库已经不公开） | **未知** | 1 |
| 绳网 | luomo66ccff/interknot（fork） | blacktunes/interknot | **未声明** | 1 |
| IT Tools | luomo66ccff/it-tools（fork） | CorentinTh/it-tools | GPL-3.0 | 1；落后 4 |
| 今日热榜 | luomo66ccff/dailyhot（导入的构建产物） | imsyy/DailyHot（页面标题与上游 index.html 一致） | MIT | 1，另有 1 个触发部署的空提交 |
| 临时邮箱 | luomo66ccff/vmail2（一次性导入） | oiov/vmail | GPL-3.0 | 无 |

下面三个子域名不在目录里，这次没有核对：
- pompom.march7th.cn ← LinkTheCoder/pom-pom
- tiktok.march7th.cn ← zyronon/douyin
- 100bcards.march7th.cn
