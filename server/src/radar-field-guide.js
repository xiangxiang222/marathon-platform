const editions = require("../../shared/radar-field-guide.json");
const byId = new Map(editions.map(e => [e.id, e]));
const seconds = clock => clock.split(":").map(Number).reduce((n, part) => n * 60 + part, 0);

function comparable(group, other) {
  return other.distance === group.distance && other.scope === group.scope && other.timing === group.timing && other.depth === group.depth && other.ageMethod === group.ageMethod;
}

function referenceFor(edition, group, gender) {
  const historical = group.finish ? edition : byId.get(edition.previous);
  if (!historical || historical.series !== edition.series) return null;
  const row = historical.groups.find(other => comparable(group, other));
  const mark = row?.finish?.results[gender];
  return mark ? { ...mark, year: historical.year, source: row.finish.source, ruleSource: historical.source } : null;
}

function fieldGuide({ gender = "男", distance = "full", target = "", category = "all", age = "" }, today) {
  if (!["男", "女"].includes(gender) || !["full", "half"].includes(distance)) throw Error("请选择男子组或女子组、全马或半马。");
  if (typeof target !== "string" || (target && (!/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(target) || seconds(target) <= 0 || seconds(target) > 43200))) throw Error("目标成绩请填写为 时:分:秒，例如 2:15:00，最长 12 小时。");
  if (!["all","age","local","open","china","amateur"].includes(category)) throw Error("请选择有效奖项。");
  if (age !== "" && (!/^\d{1,3}$/.test(age) || Number(age)<1 || Number(age)>120)) throw Error("请填写 1 至 120 岁的整数年龄。");
  function matches(group) {
    if (group.distance !== distance) return false;
    if (category === "age") return Boolean(group.ageRange || group.scope === "大众年龄组")
      && (!group.ageRange || !age || (Number(age) >= group.ageRange[0] && Number(age) <= group.ageRange[1]));
    if (category === "all") return true;
    return group.scope === { open:"公开组",china:"中国籍",local:"深圳选手",amateur:"大众选手" }[category];
  }
  const list = editions.map(edition => {
    const groups = edition.groups.filter(matches).map(group => {
      const { finish, ...fields } = group;
      const prizeLabel = group.currency === "trophy" ? "纪念奖杯" : group.lastPrize.toLocaleString("en-US") + (group.currency === "USD" ? " 美元" : " 元");
      const reference = referenceFor(edition, group, gender);
      const gapSeconds = reference && target ? seconds(reference.clock) - seconds(target) : null;
      const delta = Math.abs(gapSeconds || 0);
      const gapLabel = gapSeconds == null ? "" : gapSeconds === 0 ? "目标与当届末位相同" : "目标比当届末位" + (gapSeconds > 0 ? "快 " : "慢 ") + (delta >= 60 ? Math.floor(delta / 60) + " 分 " : "") + (delta % 60 || delta < 60 ? delta % 60 + " 秒" : "");
      return { ...fields, gender, prizeLabel, reference, gapSeconds, gapLabel };
    });
    const { previous, ...fields } = edition;
    return { ...fields, groups, period: edition.date < today ? "历届" : "待开跑" };
  }).filter(e => e.groups.length).sort((a,b) => {
    if (a.period !== b.period) return a.period === "待开跑" ? -1 : 1;
    return a.period === "待开跑" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  });
  return { editions:list, gender, distance, target, asOf:today };
}

module.exports = { fieldGuide };
