# 五个跑者入口的设计与验收

2026 年 12 月 2 日。网页与微信小程序共用赛事、人物、跑团和个人记录。跑团采用暖橙色弯道，人物采用赛事杂志的人像与名单排版，赛事快讯按比赛日和编发日组织，拿奖雷达以铜色计时器为封面，个人页使用墨绿跑道手记。

[五个入口的小程序实屏并排看](five-mini.png)

| 我现在要做什么 | 正常入口与实测动作 | 交付 |
| --- | --- | --- |
| 先看跑团是否适合，再申请参加团练 | 跑团 → 城市/名称搜索 → 公开介绍 → 申请；审核后报名、取消团练，标记晋江马拉松并选择同步的跑团，加入/退出同行 | [研究与验收](clubs/README.md) · [小程序](clubs/mini-club-overview.png) · [桌面](clubs/web-discover-1440.png) |
| 认识国内选手，或找适合自己配速的官兔 | 跑圈资讯 → 运动员 → 按性别看全马 PB 与逐人文章。官兔收录北马、广马 162 份当届任务档，选择赛事和目标后可查计时方式，北马另有集结分区 | [逐人核验、采编方法与竞品](../../../docs/editorial/runner-workflows-people/README.md) · [运动员小程序](people/athletes-mini.png) · [广马 3:00 组](people/guangzhou-pacers-mini.png) |
| 看这届比赛究竟改了什么 | 跑圈资讯 → 赛事 → 查阅报道 → 打开相关比赛。列表与正文分列编发日期、赛事日期；编审清单保留逐场资料底稿 | [全量盘点与逐届稿件](../../../shared/race-news-edition-desk.json) · [微信小程序](news/mini-detail.png) · [桌面](news/web-1440-list.png) |
| 看自己所在组别的奖项 | 拿奖雷达 → 奖励类别、性别、项目 → 对照自己的目标与有明确口径的奖励末位。可选择本地籍、年龄组以及大众名次奖 | [研究、规程及验算](personal/README.md) · [分龄对照](personal/radar-age-390.png) · [原生首屏](personal/radar-mini.png) |
| 找下一件要办的事 | 我的 → 跑者日程 → 已标赛事详情；也可直接去赛历、团目录或打开记录跑步表单 | [手机](personal/mine-390.png) · [桌面](personal/mine-1440.png) · [小程序](personal/mine-mini.png) |

## 已发布的赛事资讯

截至 2026 年 12 月 2 日，线上赛历有 451 条，逐条筛出 22 条测试或体验记录。429 条真实记录之中，332 条有本轮新稿，8 条沿用已有稿，1 条别名与同届报道共读，其余 88 条保留待采状态。线上共有 340 篇独立稿件。另有 7 篇已编审历史稿，对应届次仅在本地赛历或项目档案中存在。编辑台保留各届适用日期及资料，公开文章展示面向跑者重写的标题和正文。

[线上赛事快讯](https://togetherbetter.cn/marathon/news?tab=race) · [采编与发布报告](news/README.md) · [逐赛覆盖及缺口表](news/coverage.csv) · [逐篇公开回读记录](news/publication.json)

## 测试

从仓库根目录运行 `npm run test:runner-workflows`，会先执行跑团、人物、资讯和个人日程/奖励规则测试，再构建网页，并在隔离数据库里用 Chromium 走三种网页宽度的查询和跳转。Chrome 可通过 `CHROME_PATH` 指定。全量服务端回归用 `npm test`。微信编译用 `npm run test:mini`，包体检查用 `npm run test:mini-package`。真实页面截图取自 Chromium 和微信开发者工具模拟器；测通动作及环境记录在各模块的验收文件中。
