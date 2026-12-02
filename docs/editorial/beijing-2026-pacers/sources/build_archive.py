"""Build Markdown research cards from the transcribed, versioned roster.
No online publishing. Unknown values remain explicit nulls, never inferred.
"""
import json, pathlib, sys
BASE=pathlib.Path(__file__).resolve().parent.parent
DATE='2026-11-17'
if (BASE/'people.json').exists() and '--overwrite-basic-cards' not in sys.argv:
    raise SystemExit('Refusing to overwrite enriched cards. This is the initial basic-card builder; use --overwrite-basic-cards only when intentionally rebuilding a separate reviewed copy.')
roster=json.loads((BASE/'roster.json').read_text())
URL1='https://user-gw.mararun.com/v2/cms/detailArticle?articleID=9062861678814631'
URL5='https://m.163.com/dy/article/L9APVIJL0513EF9U.html'
UNK='暂无可靠公开资料'
(BASE/'profiles').mkdir(exist_ok=True)
source_notes = ''
if (BASE/'01-roster-verification.md').is_file() and (BASE/'06-image-inventory.md').is_file():
    source_notes = ' 共用赛事、公告与图片来源详见[名单核验](../01-roster-verification.md)、[图片清单](../06-image-inventory.md)。'
profiles=[]
for p in roster['people']:
    code=p['id']; name=p['name']; target=p['targetTime']; short=target[:-3]; zone=p['departureZone']
    changed=target!=p['publicNoticeTargetTime']
    note=f"公示任务为{p['publicNoticeTargetTime'][:-3]}，集结高清转载图改为{short}；调整原因及实际执行待核。" if changed else '公示与集结高清转载图中目标组别相同；实际执行仍待核。'
    duplicate='4:15组男性王楠与4:45组女性王楠分别建档；本档为'+short+'组'+p['gender']+'性。' if name=='王楠' else '姓名与本届官方公示逐字对应；往届同名资料须另做身份关联。'
    intro=f"{name}列入2026北马官方配速员公示，集结高清转载名单对应{short}组、{zone}区，目标按{p['timingBasis']}记录。[{code}-S01][{code}-S02] {note} 官方公示还列有{p['officialListedPB']}这一PB字段，但未给出对应赛事、日期和成绩类型。现有材料不足以确认其实际出赛、完赛或带队表现。"
    obj={**p,'updatedAt':DATE,'publicNickname':None,'city':None,'club':None,'runningStartedAt':None,'runningMotivation':None,'fullMarathonPB':None,'halfMarathonPB':None,'representativeResults':[], 'officialListedPBRecord':{'value':p['officialListedPB'],'source':'BJ26-S001','status':'官方列示；成绩赛事日期与类型未补齐'},'verifiedPastPacingAssignments':[], 'pacingServiceCount':None,'training':None,'story':None,'pacingStyle':None,'editionPlan':None,'actualEditionResult':None,'runnerFeedback':[], 'portrait':None,'historicalIdentityLink':'未确认','completeness':'基础任务档；履历、故事、照片及赛后证据待补','summary':intro,'sourceRefs':[{'id':code+'-S01','globalId':'BJ26-S001'},{'id':code+'-S02','globalId':'BJ26-S005'}]}
    profiles.append(obj)
    md=f'''# {name}｜2026北马{short}组基础档案

更新时间：{DATE}（北京时间）
档案编号：{code}
编辑状态：基础任务档；不计作已完成人物特稿。最终任务采用集结高清转载图版，官方微信原图待直接复核。

标题备选：

1. {name}：2026北马{short}组任务档案
2. 在{zone}区寻找{short}组：认识名单中的{name}
3. {name}的北马官兔资料卡：已知任务与待补履历

内容标签：官兔档案、2026北京马拉松、{short}组、{zone}区、资料待补

## 人物简介

{intro}

## 身份与本届任务

| 字段 | 当前可确认内容 |
| --- | --- |
| 姓名 / 公示性别 | {name} / {p['gender']} [{code}-S01] |
| 公开昵称、城市、跑团或俱乐部 | {UNK} |
| 赛事 / 日期 | 2026中国银行北京马拉松暨全国马拉松锦标赛 / 2026-10-18；全局来源BJ26-S003 |
| 集结图任务 | {target} / {p['timingBasis']} / {zone}区 [{code}-S02] |
| 公示任务 | {p['publicNoticeTargetTime']} [{code}-S01] |
| 个人任务说明或分段计划 | {UNK} |
| 本人身份关联 | {duplicate} |

## 跑步履历与成绩台账

| 记录 | 赛事 | 日期 | 项目 | 数值 | 成绩类型 | 核实状态与来源 |
| --- | --- | --- | --- | --- | --- | --- |
| 官方公示PB字段 | 未列 | 未列 | 公示未明确标注该成绩所对应项目 | {p['officialListedPB']} | 枪时/净时未列 | 官方列示，不视作已独立核验的全马PB；[{code}-S01] |
| 已独立核验全马PB | — | — | 全马 | — | — | {UNK} |
| 已独立核验半马PB | — | — | 半马 | — | — | {UNK} |
| 本届配速目标 | 2026北马 | 2026-10-18 | 全马42.195公里 | {target} | {p['timingBasis']} | 任务，非比赛成绩；[{code}-S02] |
| 本届实际成绩 | 2026北马 | 2026-10-18 | 全马 | — | — | {UNK} |

开始跑步时间、契机、代表性参赛经历、训练方法及变化：{UNK}。

## 官兔履历、故事与带队特点

本届记录只支持“列入公示与集结名单”。首次担任官兔的年份、已实际服务场次、既往组别、首次带队经历、工作与训练的协调、转折及失误复盘：{UNK}。不能把一次列名计入已核实实际服务次数。

配速习惯、补给执行、赛中沟通、掉队或天气应对的个人经历：{UNK}。未依据PB评价其稳定性，也未将其他年份同名跑者的带队计划用于本届。

## 本届表现：四个证据层次

| 层次 | 状态 | 依据 / 缺口 |
| --- | --- | --- |
| 入选 | 公示列名，且见集结高清转载图 | [{code}-S01][{code}-S02]；两层来源性质不同 |
| 实际出赛 | 待核 | 缺可关联本人且注明本届的起跑、官方分段或完整赛后记录 |
| 完赛 | 待核 | 缺官方成绩及同一人身份关联；不把入选或赛事已结束推为完赛 |
| 带队表现 | 待核 | 缺分段、任务执行复盘与可追溯跑者反馈 |

## 待补资料与下一步核查

1. 先补可公开使用的本届个人照片、公开账号或跑团正式介绍，确认身份关联；不索取证件号码。
2. 请本人或赛事公开资料指出{p['officialListedPB']}对应的赛事、日期、项目、枪时/净时；另核半马PB。
3. 逐场补齐以往官方配速员名单及实际服务证据；不先填写“多次”或总次数。
4. 针对{short}组、{zone}区，核对本届个人计划、过线延迟、补给与分工；如有调组，补调整依据。
5. 查询本届公开官方结果，并以公开身份资料关联；获取本人复盘及能定位来源的跑者反馈。

图片：**[待补本人肖像：需本届身份确认依据、摄影署名、原页及原图链接、使用授权；不可用集体照裁切猜认。]**

## 来源表

| 本人来源编号 | 全局编号 | 标题 / 发布主体 | 日期 | 链接 | 访问日 | 支持事实 / 限制 |
| --- | --- | --- | --- | --- | --- | --- |
| {code}-S01 | BJ26-S001 | 2026中国银行北京马拉松暨全国马拉松锦标赛配速员名单公示 / 北京马拉松官网 | CMS创建2026-10-10；非微信发布时间 | [官方公示数据]({URL1}) | {DATE} | 姓名、性别、公示任务及列示PB；未列PB赛事日期 |
| {code}-S02 | BJ26-S005 | 2026北京马拉松官方配速员全员集结完毕 / 网易号“马拉松跑步健身”转载 | 2026-10-16 | [转载与高清名单]({URL5}) | {DATE} | 集结图目标、分区与姓名；第三方转载，官方原图待直接复核 |

版本说明：{note}{source_notes}
'''
    (BASE/'profiles'/f'{code}.md').write_text(md)
(BASE/'people.json').write_text(json.dumps({'event':roster['event'],'updatedAt':DATE,'count':len(profiles),'profiles':profiles},ensure_ascii=False,indent=2))
head='''# 全员人物资料总表

更新时间：2026-11-17（北京时间）。覆盖80个本届名单位置，对应79种姓名；两位王楠按组别和公示性别独立建档。

下表完整程度均为“基础任务档”，只统计有事实支撑的字段，不把模板长度或未知字段算作内容完整。公示PB只是官方列示值，80条均未补齐对应赛事、日期及枪净类型。80人的出赛、完赛、带队表现分别待核。历史同名线索不纳入本表履历；研究稿另列。

来源：S001=官方公示；S005=集结高清转载图。原始链接、日期与证据性质见[名单核验来源表](01-roster-verification.md)。每份档案有单独来源编号。

| 编号 / 档案 | 姓名 | 性别 | 集结任务 | 分区 | 官方列示PB（未独立核验） | 身份与任务核实 | 履历 / 故事 / 本人照片 / 出赛 / 完赛 / 带队 | 来源 | 完整度 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
'''
if not (BASE/'01-roster-verification.md').is_file():
    head = head.replace('原始链接、日期与证据性质见[名单核验来源表](01-roster-verification.md)。', '来源链接、日期与证据性质见各人物档案的来源表。')
for p in profiles:
    t=p['targetTime'][:-3]; change='；与公示调组' if p['targetTime']!=p['publicNoticeTargetTime'] else ''
    head+=f"| [{p['id']}](profiles/{p['id']}.md) | {p['name']} | {p['gender']} | {t}（{p['timingBasis']}） | {p['departureZone']} | {p['officialListedPB']} | 公示列名＋集结图对应{change} | 均待核 | S001/S005 | 基础任务档 |\n"
head+='''
“待核”表示本次尚无可以可靠关联到本届该人的公开证据，不等于当事人没有这些经历。检索返回空结果或验证码也不证明资料不存在。来源归档已对无关证件字段做删除处理；栏目不收集私联、家庭住址或证件信息。
'''
(BASE/'02-people-master.md').write_text(head)
index='# 全员档案目录\n\n更新时间：2026-11-17。按集结任务导航；更完整的字段缺口、四层赛后状态和本人来源编号在各档案中。\n\n'
for target in dict.fromkeys(p['targetTime'] for p in profiles):
    index+=f"## {target[:-3]}组\n\n"
    for p in profiles:
        if p['targetTime']==target:index+=f"- [{p['name']} · {p['gender']} · {p['departureZone']}区](profiles/{p['id']}.md)\n"
    index+='\n'
(BASE/'03-profiles-index.md').write_text(index)
print('Built',len(profiles),'basic research cards; full profiles and actual race performance remain unverified.')
