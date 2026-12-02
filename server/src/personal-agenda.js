const confirmed = new Set(["中签", "确认参赛", "已缴费", "已领物"]);
const closed = new Set(["未中签", "弃赛", "完赛", "未完赛"]);
const applied = new Set(["已报名", "待抽签", ...confirmed]);

function countdown(days) {
  if (days === 0) return "今天";
  if (days === 1) return "明天";
  return days + " 天后";
}

function personalAgenda(plans, reminders, today) {
  const statuses = new Map(plans.map(({race, status}) => [race.id, status]));
  const items = [];
  for (const { race, hit } of reminders) {
    const status = statuses.get(race.id);
    if (!hit?.reason || closed.has(status) || (race.raceDate && race.raceDate < today)) continue;
    if (hit.key === "race" && !confirmed.has(status)) continue;
    if (["regStart", "deadline"].includes(hit.key) && applied.has(status)) continue;
    if (hit.key === "pay" && status !== "中签") continue;
    if (hit.key === "draw" && !["已报名", "待抽签"].includes(status)) continue;
    items.push({ raceId: race.id, name: race.name, action: hit.reason, when: Number.isInteger(hit.daysLeft) ? countdown(hit.daysLeft) : "近期", order: hit.daysLeft ?? 1 });
  }
  for (const {race, status} of plans) {
    if (!confirmed.has(status) || !race.raceDate || race.raceDate < today) continue;
    const days = (Date.parse(race.raceDate) - Date.parse(today)) / 86400000;
    if (!Number.isFinite(days) || items.some(i => i.raceId === race.id)) continue;
    const action = status === "中签" ? "核对缴费与参赛手续" : status === "已领物" ? "查看起跑安排" : "查看领物与起跑安排";
    items.push({ raceId: race.id, name: race.name, action, when: countdown(days), order: days });
  }
  return items.sort((a,b) => a.order-b.order).slice(0,3).map(({order,...item}) => item);
}

module.exports = { personalAgenda };
