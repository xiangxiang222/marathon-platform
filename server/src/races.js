const { signupTarget } = require("./signup-channel");
const { readDetails, registrationOf, publicDetails, publicGuideText } = require("./race-details");

const RACES = [
  {
    id: "caa-10k",
    name: "2026中国田径协会10公里精英赛",
    city: "无锡",
    province: "江苏",
    distances: "10k",
    raceDate: "2026-10-31",
    deadline: "2026-10-10T18:00:00+08:00",
    place: "无锡"
  },
  {
    id: "chaoyang",
    name: "2026朝阳区滨河半程马拉松",
    city: "北京",
    province: "北京",
    distances: "half",
    raceDate: "2026-11-01",
    deadline: "2026-10-08T18:00:00+08:00",
    place: "朝阳滨河"
  },
  {
    id: "tmsk",
    name: "2026图木舒克马拉松",
    city: "图木舒克",
    province: "新疆",
    distances: "full",
    raceDate: "2026-11-01",
    deadline: "2026-10-20T18:00:00+08:00",
    place: "图木舒克"
  },
  {
    id: "bishan",
    name: "2026重庆璧山马拉松",
    city: "重庆",
    province: "重庆",
    distances: "full,half",
    raceDate: "2026-11-15",
    deadline: "2026-10-28T18:00:00+08:00",
    place: "璧山"
  },
  {
    id: "songshanhu",
    name: "2026东阳光药·东莞（松山湖）马拉松",
    city: "东莞",
    province: "广东",
    distances: "full,half",
    raceDate: "2026-11-22",
    deadline: "2026-10-28T18:00:00+08:00",
    place: "松山湖"
  },
  {
    id: "yuxi",
    name: "2026玉溪抚仙湖半程马拉松",
    city: "玉溪",
    province: "云南",
    distances: "half",
    raceDate: "2026-11-22",
    deadline: "2026-10-28T18:00:00+08:00",
    place: "抚仙湖"
  },
  {
    id: "jinjiang",
    name: "2026泉州晋江马拉松",
    city: "泉州",
    province: "福建",
    distances: "full,half",
    raceDate: "2026-12-06",
    deadline: "2026-11-03T18:00:00+08:00",
    place: "晋江"
  },
  {
    id: "hailing",
    name: "2026阳江海陵岛马拉松",
    city: "阳江",
    province: "广东",
    distances: "full,half",
    raceDate: "2026-12-20",
    deadline: "2026-11-20T18:00:00+08:00",
    place: "海陵岛"
  },
  {
    id: "huangyaguan",
    name: "2027天津黄崖关长城马拉松",
    city: "天津",
    province: "天津",
    distances: "full,half",
    raceDate: "2027-05-15",
    deadline: "2026-12-01T23:59:00+08:00",
    deadlineName: "早鸟截止",
    regStart: "2026-09-07",
    place: "黄崖关",
    source: "最酷，2026-09-07",
    updatedAt: "2026-10-08"
  },
  {
    id: "closed-sample",
    name: "2025收官马拉松",
    city: "杭州",
    province: "浙江",
    distances: "full",
    raceDate: "2025-11-02",
    deadline: "2025-10-01T18:00:00+08:00",
    place: "杭州"
  }
];

const DISTANCE_LABEL = { full: "马拉松", half: "半程马拉松", "10k": "10公里", "5k": "5公里" };
const KIND_LABEL = { trail: "越野", ultra: "超马", family: "亲子跑", fun: "欢乐跑" };
const TZ = 8 * 3600 * 1000;

function dayIndex(ms) {
  return Math.floor((ms + TZ) / 86400000);
}

function instant(value) {
  if (!value) return NaN;
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return new Date(text + "T23:59:59+08:00").getTime();
  return new Date(text).getTime();
}

function formatWhen(value) {
  const ms = instant(value);
  if (Number.isNaN(ms)) return "";
  const shifted = new Date(ms + TZ);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  if (String(value).includes("T")) {
    const hh = String(shifted.getUTCHours()).padStart(2, "0");
    const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
    return `${y}-${m}-${day} ${hh}:${mm}`;
  }
  return `${y}-${m}-${day}`;
}

function deadlineMeta(deadline, now = new Date()) {
  if (!deadline) return { open: false, known: false, daysLeft: 0, deadlineLabel: "报名时间未录入" };
  const end = instant(deadline);
  const open = end > now.getTime();
  const days = dayIndex(end) - dayIndex(now.getTime());
  let deadlineLabel = "已截止";
  if (open && days <= 0) deadlineLabel = "今日截止";
  else if (open && days === 1) deadlineLabel = "明天截止";
  else if (open) deadlineLabel = `${days}天后截止`;
  return { open, known: true, daysLeft: open ? Math.max(days, 0) : 0, deadlineLabel };
}

function reminderText(name, at, now) {
  const meta = deadlineMeta(at, now);
  if (!meta.open) return name + "已过";
  if (name === "报名截止" || name === "早鸟截止") return meta.deadlineLabel;
  if (meta.daysLeft <= 0) return "今日" + name;
  if (meta.daysLeft === 1) {
    if (name === "出签") return "明天出签";
    if (name === "缴费截止") return "缴费明天截止";
    return "明天" + name;
  }
  if (name === "出签") return `${meta.daysLeft}天后出签`;
  if (name === "缴费截止") return `缴费${meta.daysLeft}天后截止`;
  return `${meta.daysLeft}天后${name}`;
}

function field(row, camel, snake) {
  const value = row[snake] != null && row[snake] !== "" ? row[snake] : row[camel];
  return value || "";
}

function buildNodes(row, now) {
  const specs = [
    ["regStart", "报名开始", field(row, "regStart", "reg_start")],
    ["deadline", field(row, "deadlineName", "deadline_name") || "报名截止", row.deadline],
    ["draw", "出签", field(row, "drawAt", "draw_at")],
    ["pay", "缴费截止", field(row, "payDeadline", "pay_deadline")],
    ["bib", "号码公布", field(row, "bibAt", "bib_at")],
    ["race", "比赛日", row.race_date || row.raceDate]
  ];
  return specs
    .filter((item) => item[2])
    .map(([key, label, at]) => {
      const meta = deadlineMeta(at, now);
      return {
        key,
        label,
        at: formatWhen(at),
        past: !meta.open,
        today: dayIndex(instant(at)) === dayIndex(now.getTime()),
        daysLeft: meta.daysLeft,
        soon: meta.open && meta.daysLeft <= 3 && key !== "race",
        text: key === "race" ? "" : reminderText(label, at, now)
      };
    });
}

const ENTERED = ["已报名", "待抽签", "中签", "未中签", "确认参赛", "已缴费", "已领物", "完赛", "未完赛", "弃赛"];
const GOING = ["确认参赛", "已缴费", "已领物"];
const PENDING = ["已报名", "待抽签", "中签"];
const DRAWN = ["中签", "已缴费", "已领物"];

function drawnNames(marks) {
  return (marks || []).filter((mark) => DRAWN.includes(mark.status)).map((mark) => mark.nickname).filter(Boolean);
}

function drawPoster(nickname, race) {
  const name = String(nickname || "").trim();
  if (!name || !race || !race.name) return "";
  const place = race.province && race.province !== race.city ? race.province + " " + race.city : race.city;
  return [name + "中签了", race.name, race.raceDate + " · " + place, "打开赛历，看这场谁一起去。"].join("\n");
}

function squadOf(marks) {
  const list = marks || [];
  const going = list.filter((mark) => GOING.includes(mark.status));
  const pending = list.filter((mark) => PENDING.includes(mark.status));
  const interested = list.filter((mark) => mark.status === "想跑");
  const parts = [];
  if (going.length) parts.push(going.length + " 人已确认参赛");
  if (pending.length) parts.push(pending.length + " 人报名或中签待确认");
  if (interested.length) parts.push(interested.length + " 人想跑");
  return { going, pending, interested, size: going.length, pendingSize: pending.length, ready: going.length >= 2, text: parts.join("，") };
}

function nearbyOpen(race, races, limit = 3) {
  const origin = raceDay(race);
  const wanted = new Set(race.distances || []);
  return (races || [])
    .filter((item) => {
      if (!item || item.id === race.id || !item.open) return false;
      const days = Math.round(Math.abs(raceDay(item) - origin) / 86400000);
      if (days > 45) return false;
      return (item.distances || []).some((distance) => wanted.has(distance));
    })
    .sort((a, b) => {
      const gap = Math.abs(raceDay(a) - origin) - Math.abs(raceDay(b) - origin);
      if (gap) return gap;
      return String(a.raceDate).localeCompare(String(b.raceDate)) || String(a.id).localeCompare(String(b.id));
    })
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      name: item.name,
      raceDate: item.raceDate,
      city: item.city,
      deadlineLabel: item.deadlineLabel
    }));
}

function alternativeNote(myStatus, missed, alternatives) {
  if (!alternatives || !alternatives.length) return "";
  const others = missed || [];
  if (myStatus === "未中签" && others.length) return "你和" + others.join("、") + "没中。下面这些日期相近，报名还开着。";
  if (myStatus === "未中签") return "这场没中。下面这些日期相近，报名还开着。";
  if (others.length) return others.join("、") + "没中。下面这些日期相近，报名还开着。";
  return "";
}

function summarizeMarks(counts) {
  const outcomes = ["完赛", "未完赛", "弃赛"];
  const entered = ENTERED.filter((key) => !outcomes.includes(key)).reduce((sum, key) => sum + (counts[key] || 0), 0);
  const unpaid = counts["中签"] || 0;
  const want = counts["想跑"] || 0;
  const parts = [];
  if (entered) parts.push(`${entered} 人已报名`);
  if (unpaid) parts.push(`${unpaid} 人还没缴`);
  for (const status of outcomes) if (counts[status]) parts.push(`${counts[status]} 人${status}`);
  if (!parts.length && want) parts.push(`${want} 人想跑`);
  if (!parts.length) return "还没有人标这场";
  return parts.join("，");
}

function cardTitle(race) {
  const head = race.nextNode && race.nextNode.text ? race.nextNode.text : race.deadlineLabel;
  return `${head} · ${race.name}`;
}

function reminderHits(race) {
  const hits = [];
  for (const node of race.nodes || []) {
    // Opening is still useful news after its exact start time, for the rest
    // of that Beijing calendar day. Expired openings never roll into tomorrow.
    const openingToday = node.key === "regStart" && node.today;
    if (node.past && !openingToday) continue;
    let reason = "";
    if (openingToday) reason = "今天开始报名";
    else if (["draw", "deadline", "pay"].includes(node.key) && node.daysLeft === 0) reason = node.text || "今天" + node.label;
    else if (node.key === "race" && node.daysLeft === 1) reason = "明天比赛";
    else if (node.key !== "race" && node.daysLeft === 1) reason = node.text || "明天" + node.label;
    if (!reason) continue;
    hits.push({ key: node.key, label: node.label, text: openingToday ? reason : node.text, reason, daysLeft: node.daysLeft });
  }
  return hits;
}

function raceDay(race) {
  return Date.parse(String(race.raceDate) + "T12:00:00+08:00");
}

function isFullMarathonPlan({ race, project, projectDistanceKm }) {
  if (!project) return (race.distances || []).includes("full");
  if (/接力|relay/i.test(project)) return false;
  if (Number(projectDistanceKm) > 0) return Number(projectDistanceKm) === 42.195;
  return /^(?:(?:全程)?马拉松|全马|全程|full|42\.195(?:km|公里)?)(?:男子组|女子组|组)?$/i.test(project.trim());
}

function fullConflicts(plans, gapDays) {
  const skip = new Set(["未中签", "未完赛", "弃赛"]);
  const fulls = (plans || []).filter((plan) => !skip.has(plan.status) && isFullMarathonPlan(plan));
  const found = [];
  for (let i = 0; i < fulls.length; i++) {
    for (let j = i + 1; j < fulls.length; j++) {
      const pair = [fulls[i], fulls[j]].sort((a, b) => String(a.race.raceDate).localeCompare(String(b.race.raceDate)));
      const days = Math.round(Math.abs(raceDay(pair[1].race) - raceDay(pair[0].race)) / 86400000);
      if (days >= gapDays) continue;
      const races = pair.map((plan) => ({ id: plan.race.id, name: plan.race.name, raceDate: plan.race.raceDate }));
      found.push({
        days,
        gapDays,
        races,
        text: `${races[0].name} 和 ${races[1].name} 隔了 ${days} 天，全马间隔少于 ${gapDays} 天`
      });
    }
  }
  return found;
}

function shareText(card) {
  const names = (card.unpaid || [])
    .map((item) => (typeof item === "string" ? item : item.nickname))
    .filter(Boolean);
  const lines = [card.title, card.summary];
  const drawn = drawnNames(card.marks);
  if (drawn.length) lines.push("中了：" + drawn.join("、"));
  if (names.length) lines.push("还没缴：" + names.join("、"));
  if (card.squad && card.squad.ready) {
    const who = card.squad.going.map((mark) => mark.nickname).filter(Boolean);
    if (who.length) lines.push("可以一起去：" + who.join("、"));
  }
  if (card.club && card.club.code) lines.push("跑团口令 " + card.club.code);
  lines.push("打开赛历小程序，标一下你这场的状态。");
  return lines.join("\n");
}

function listed(value, labels) {
  return String(value || "")
    .split(/[,，、]/)
    .map((item) => item.trim())
    .filter((item) => (labels ? labels[item] : item));
}

function linksOf(row) {
  return [
    ["signup", "去报名", "signupUrl", "signup_url", true],
    ["draw", "查中签", "drawUrl", "draw_url", false],
    ["bib", "查号码", "bibUrl", "bib_url", false],
    ["result", "查成绩", "resultUrl", "result_url", false],
    ["live", "看直播", "liveUrl", "live_url", false]
  ]
    .map(([key, label, camel, snake, primary]) => ({ key, label, url: field(row, camel, snake), primary }))
    .filter((item) => item.url);
}

function presentRace(row, now) {
  now = now || new Date();
  const guide = readDetails(field(row, "guideText", "guide_text"));
  // Use the same de-duplicated rich data for the compact project labels and
  // the full detail response. The stored trailer remains available to admins.
  const visibleDetails = publicDetails(guide.details);
  const baseDate = row.race_date || row.raceDate;
  const schedule = guide.details?.schedule || {};
  const validDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const scheduleStart = validDay(schedule.startDate) ? schedule.startDate : baseDate;
  const multipleDays = validDay(schedule.endDate) && schedule.endDate > scheduleStart;
  const raceDate = multipleDays ? scheduleStart : baseDate;
  const raceEndDate = multipleDays ? schedule.endDate : raceDate;
  const registration = registrationOf(row, guide.details, now);
  const generalDeadline = !/早鸟|精英|优惠/.test(field(row, 'deadlineName', 'deadline_name')) ? row.deadline : '';
  const meta = deadlineMeta(guide.details?.registration?.verified && guide.details.registration.closesAt || generalDeadline, now);
  const regStart = field(row, "regStart", "reg_start");
  const startInstant = /^\d{4}-\d{2}-\d{2}$/.test(regStart) ? Date.parse(regStart + "T00:00:00+08:00") : instant(regStart);
  const registrationScheduled = !!regStart && startInstant > now.getTime();
  if (registrationScheduled) meta.open = false;
  if (registration.label) {
    meta.open = registration.status === 'open';
    if (!meta.known || ['closed', 'sold_out', 'cancelled', 'invalid'].includes(registration.status)) meta.deadlineLabel = registration.label;
  }
  const distances = String(row.distances).split(",").filter(Boolean);
  const kinds = listed(field(row, "kinds", "kinds"), KIND_LABEL);
  const nodes = buildNodes(row, now);
  const nextNode = nodes.find((node) => node.key !== "race" && !node.past) || null;
  const blocked = ['cancelled', 'invalid'].includes(registration.status);
  const links = linksOf(row).filter(item => !blocked || item.key !== 'signup');
  const signup = guide.details?.registration?.entranceVerified === false ? null : signupTarget((links.find((item) => item.key === "signup") || {}).url);
  const today = new Date(now.getTime() + TZ).toISOString().slice(0, 10);
  const future = raceDate > today;
  let regStatus = phaseLabel(raceDate, meta, now, registrationScheduled, raceEndDate);
  if (['cancelled', 'invalid'].includes(registration.status)) regStatus = registration.label;
  else if (future && registration.status !== 'unknown') regStatus = registration.status === 'not_open' ? '未开始' : registration.label;
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    province: row.province,
    district: field(row, "district", "district"),
    place: row.place,
    distances,
    distanceLabels: distances.map((d) => DISTANCE_LABEL[d] || d),
    raceDate,
    raceEndDate,
    raceDateLabel: multipleDays ? raceDate + ' — ' + raceEndDate : raceDate,
    deadline: row.deadline,
    deadlineName: meta.known ? field(row, "deadlineName", "deadline_name") || "报名截止" : "报名",
    regStart: field(row, "regStart", "reg_start"),
    drawAt: field(row, "drawAt", "draw_at"),
    payDeadline: field(row, "payDeadline", "pay_deadline"),
    source: field(row, "source", "source"),
    updatedAt: field(row, "updatedAt", "updated_at"),
    grade: row.grade || "",
    gradeLabel: gradeLabel(row.grade),
    officialUrl: field(row, "officialUrl", "official_url"),
    organizer: field(row, "organizer", "organizer"),
    eventUrl: field(row, "eventUrl", "event_url"),
    kinds,
    kindLabels: kinds.map((item) => KIND_LABEL[item] || item),
    groups: visibleDetails?.groups?.length ? visibleDetails.groups.map(item => item.name).filter(Boolean) : listed(field(row, "groups", "groups")),
    startAt: field(row, "startAt", "start_at"),
    bibAt: field(row, "bibAt", "bib_at"),
    fee: field(row, "fee", "fee"),
    scale: field(row, "scale", "scale"),
    phone: field(row, "phone", "phone"),
    route: field(row, "route", "route"),
    pickup: field(row, "pickup", "pickup"),
    pacers: field(row, "pacers", "pacers"),
    guideText: publicGuideText(guide),
    details: visibleDetails,
    registrationStatus: registration.status,
    registrationLabel: registration.label,
    links,
    signupChannel: signup ? signup.name : "",
    signupHost: signup ? signup.host : "",
    signupQrAvailable: !!signup,
    signupQrUrl: signup ? (process.env.BASE_PATH || '/marathon') + '/api/races/' + encodeURIComponent(row.id) + '/signup-qr' : '',
    nodes,
    nextNode,
    regStatus,
    kind: kinds.includes("trail") || KIND[row.id] === "trail" ? "trail" : "road",
    meet: field(row, "meet", "meet") === "online" ? "online" : "offline",
    ...meta
  };
}

function planProjects(race) {
  const namedGroups = race.details?.groups?.map(group => group.name || group.label).filter(Boolean);
  return [...new Set(namedGroups?.length ? namedGroups : [...race.distanceLabels, ...race.groups])];
}

function summarizeRace(race) {
  // Full chapters and source images are fetched only when opening the detail.
  // Carrying them through calendar/setData grows with every collected document.
  const { guideText, details, ...summary } = race;
  return summary;
}

const KIND = { huangyaguan: "trail" };

function gradeLabel(grade) {
  if (grade === "A" || grade === "B" || grade === "C") return grade + " 类";
  if (grade === "TEN") return "系列赛";
  return grade || "";
}

function inChannel(race, channel) {
  if (!channel) return true;
  // Track type and participation format are separate, overlapping dimensions.
  if (channel === "road") return race.kind === "road";
  if (channel === "trail") return race.kind === "trail";
  if (channel === "online") return race.meet === "online";
  if (channel === "offline") return race.meet === "offline";
  return false;
}

function phaseLabel(raceDate, meta, now, registrationScheduled = false, raceEndDate = raceDate) {
  const today = new Date(now.getTime() + TZ).toISOString().slice(0, 10);
  if (raceEndDate < today) return "已结束";
  if (raceDate <= today && raceEndDate >= today) return "比赛中";
  if (registrationScheduled) return "未开始";
  if (!meta.known) return "报名时间未录入";
  if (!meta.open) return "待开赛";
  return "报名中";
}

module.exports = {
  RACES,
  DISTANCE_LABEL,
  deadlineMeta,
  presentRace,
  planProjects,
  summarizeRace,
  inChannel,
  summarizeMarks,
  squadOf,
  drawnNames,
  drawPoster,
  nearbyOpen,
  alternativeNote,
  cardTitle,
  shareText,
  reminderHits,
  fullConflicts
};
