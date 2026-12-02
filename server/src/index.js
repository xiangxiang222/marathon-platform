const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const { getDb } = require("./db");
const { presentRace, summarizeRace, planProjects, inChannel, summarizeMarks, cardTitle, shareText, reminderHits, fullConflicts, squadOf, nearbyOpen, alternativeNote, drawPoster } = require("./races");
const { slicePage } = require("./page");
const { parseClock, decorateResults, careerOf, yearOf, bestRanks } = require("./career");
const { syncOfficial, listOfficial, publishOfficial, openUpcoming, ignoreOfficial, applyOfficial } = require("./official");
const { ensureAdmin, loginAdmin, adminSession, logoutAdmin, changeAdminPassword, listAdmins, createAdmin, setAdminRole } = require("./admin-auth");
const { adminRoleLabel, clubRoleLabel } = require("./roles");
const { mountClubLife, enrichBoard, clubLife } = require("./club-life");
const { mountActivityTemplates } = require("./activity-templates");
const { mountMileage } = require("./mileage");
const { mountTrainingGroups } = require("./training-groups");
const { mountRunnerCenter } = require("./runner-center");
const { mountRaceHistory } = require("./race-history");
const { mountHistoryOcr } = require("./history-ocr");
const { mountWearable } = require("./wearable");
const { mountActivityFiles } = require("./activity-file");
const { mountPartner } = require("./partner");
const { personalAgenda } = require("./personal-agenda");
const { mountRadar } = require("./radar");
const { mountFeed } = require("./feed");
const { mountDraws, ratesOf } = require("./draws");
const { mountClubOps } = require("./club-ops");
const { mountClubGather } = require("./club-gather");
const { mountRaceGuide, attachGuide } = require("./race-guide");
const { mountBotRaces } = require("./bot-races");
const { mountNews } = require("./news");
const { mountContent } = require("./content");
const { mountAdminDesk } = require("./admin-desk");
const { mountFeedback } = require("./feedback");
const { mountLegal } = require("./legal");
const { publicIdentity, createClub, directory, mountClubIdentity } = require("./club-identity");
const { issueCaptcha, registerUser, loginUser, loginWechat, verifyWechatCode, changeOwnPassword, unbindWechat } = require("./user-auth");
const { avatarRoot, avatarUrlOf, saveAvatar, removeAvatar } = require("./avatars");
const { signupTarget } = require("./signup-channel");
const QRCode = require("qrcode");
const { mountRaceCatalog, raceArchiveId, archiveBaseline, listCatalog } = require("./race-catalog");
const { mountArchiveEditor } = require("./race-archive-editor");
const { STATUSES, sharedClubIds, validateClubIds, replaceShares } = require("./participation");
const { mountRaceOutings } = require("./race-outings");

function loadEnv() {
  const file = path.join(__dirname, "../../.env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && process.env[match[1]] == null) process.env[match[1]] = match[2];
  }
}

loadEnv();

const { homeEdition, isPublicCalendarRace } = require("./home-edition");
const BASE = process.env.BASE_PATH || "/marathon";
const COMPANY = "北京华创科技有限公司";
const ICP = "京ICP备2026060284号-2";

const app = express();
app.use(express.json({ limit: "8mb" }));

function userFrom(req) {
  const header = req.get("authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!token || token === header) return null;
  const row = getDb().prepare("SELECT id, nickname, leader, avatar FROM users WHERE token = ?").get(token);
  if (!row) return null;
  return { id: row.id, nickname: row.nickname, leader: Boolean(row.leader), avatar: avatarUrlOf(row.id, row.avatar) };
}

function marksOf(clubId, raceId) {
  return getDb()
    .prepare(
      `SELECT u.id AS userId, u.nickname, p.status, p.companion_note AS note FROM plans p
       JOIN users u ON u.id = p.user_id
       JOIN club_members m ON m.user_id = u.id AND m.club_id = ?
       JOIN plan_club_shares s ON s.user_id=p.user_id AND s.race_id=p.race_id AND s.club_id=m.club_id
       WHERE p.race_id = ?
       ORDER BY p.updated_at DESC`
    )
    .all(clubId, raceId);
}

function packCard(race, club, marks) {
  const counts = {};
  for (const status of STATUSES) counts[status] = 0;
  for (const mark of marks) counts[mark.status] += 1;
  const card = {
    club: club ? { id: club.id, name: club.name, code: club.code } : null,
    title: cardTitle(race),
    summary: summarizeMarks(counts),
    counts,
    marks,
    unpaid: marks.filter((mark) => mark.status === "中签").map((mark) => ({ nickname: mark.nickname })),
    squad: squadOf(marks)
  };
  card.text = shareText(card);
  return card;
}

function presentedRaces(now = new Date()) {
  return getDb().prepare("SELECT * FROM races").all().map((row) => summarizeRace(presentRace(row, now)));
}

function gapDays() {
  const n = Number(process.env.FULL_MARATHON_GAP_DAYS || 21);
  return Number.isFinite(n) && n > 0 ? n : 21;
}

function plansFor(userId, now = new Date()) {
  return getDb()
    .prepare(
      `SELECT p.status, p.project, p.sheet, p.updated_at, p.companion_note, r.* FROM plans p
       JOIN races r ON r.id = p.race_id
       WHERE p.user_id = ? ORDER BY r.race_date`
    )
    .all(userId)
    .map((row) => {
      const race = presentRace(row, now);
      const group = race.details?.groups?.find(item => (item.name || item.label) === row.project);
      return {
        status: row.status, project: row.project, projectDistanceKm: group?.distanceKm ?? null,
        hasSheet: Boolean(row.sheet), updatedAt: row.updated_at, companionNote: row.companion_note,
        sharedClubIds: sharedClubIds(getDb(), userId, row.id), race: summarizeRace(race)
      };
    });
}

function resultsFor(userId, now = new Date()) {
  const rows = getDb()
    .prepare(
      `SELECT res.distance AS result_distance, res.seconds, res.story, res.proof, res.proof_kind, r.*
       FROM results res
       JOIN races r ON r.id = res.race_id
       WHERE res.user_id = ?
       ORDER BY r.race_date DESC, r.id`
    )
    .all(userId);
  return decorateResults(
    rows.map((row) => {
      const race = presentRace(row, now);
      return {
        distance: row.result_distance,
        seconds: row.seconds,
        story: row.story,
        proof: row.proof || "",
        proofKind: row.proof_kind || "",
        race: {
          id: race.id,
          name: race.name,
          raceDate: race.raceDate,
          city: race.city,
          province: race.province,
          kind: race.kind
        }
      };
    })
  );
}

function calendarRows(scope) {
  const rows = getDb().prepare("SELECT * FROM races ORDER BY race_date, id").all();
  if (scope !== "public") return rows;
  return rows.filter(isPublicCalendarRace);
}

function remindable(now = new Date(), scope) {
  const items = [];
  for (const row of calendarRows(scope)) {
    const race = presentRace(row, now);
    for (const hit of reminderHits(race)) {
      items.push({
        race: { id: race.id, name: race.name, raceDate: race.raceDate, city: race.city },
        hit
      });
    }
  }
  items.sort((a, b) => a.hit.daysLeft - b.hit.daysLeft || a.race.raceDate.localeCompare(b.race.raceDate));
  return items;
}

function personalReminders(userId, plans, reminders) {
  const planStatus = new Map(plans.map(plan => [plan.race.id, plan.status]));
  const follows = new Set(getDb().prepare('SELECT race_id FROM race_follows WHERE user_id=?').all(userId).map(row => row.race_id));
  const unique = new Map();
  for (const item of reminders) {
    if (!planStatus.has(item.race.id) && !follows.has(item.race.id)) continue;
    unique.set(item.race.id + ':' + item.hit.key, { ...item, myStatus: planStatus.get(item.race.id) || '', following: follows.has(item.race.id) });
  }
  return [...unique.values()];
}

function requireUser(req, res) {
  const user = userFrom(req);
  if (!user) {
    res.status(401).json({ error: "请先登录" });
    return null;
  }
  return user;
}

function cstDay(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDay(day, delta) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function dayLabel(day, today) {
  if (day === today) return "今天";
  if (day === shiftDay(today, -1)) return "昨天";
  return day;
}

function checkinsOf(clubId, userId) {
  const today = cstDay();
  const rows = getDb()
    .prepare(
      `SELECT u.nickname, c.user_id, c.day, c.note
       FROM checkins c
       JOIN users u ON u.id = c.user_id
       WHERE c.club_id = ? AND c.day >= ?
       ORDER BY c.day DESC, c.created_at`
    )
    .all(clubId, shiftDay(today, -13));
  const checkins = [];
  for (const row of rows) {
    let group = checkins.find((item) => item.date === row.day);
    if (!group) {
      group = { date: row.day, label: dayLabel(row.day, today), rows: [] };
      checkins.push(group);
    }
    group.rows.push({
      userId: row.user_id,
      nickname: row.nickname,
      note: row.note,
      mine: row.user_id === userId
    });
  }
  const mine = rows.find((row) => row.user_id === userId && row.day === today);
  return { checkins, checkedIn: Boolean(mine), myNote: mine ? mine.note : "" };
}

app.get(BASE + "/api/meta", (_req, res) => {
  res.json({ company: COMPANY, icp: ICP, product: "赛历" });
});

app.get(BASE + "/api/home/edition", (_req, res) => res.json(homeEdition(getDb())));
mountRaceCatalog(app, { BASE, getDb });
mountArchiveEditor(app, { BASE, getDb, requireAdmin, oneUpload, baseline: archiveBaseline, listCatalog });

app.get(BASE + "/api/races", (req, res) => {
  const now = new Date();
  const catalog = calendarRows(req.query.scope);
  let rows = catalog.map((row) => presentRace(row, now));
  const q = String(req.query.q || "").trim();
  const city = String(req.query.city || "").trim();
  const month = String(req.query.month || "").trim();
  const distance = String(req.query.distance || "").trim();
  const status = String(req.query.status || "open");
  const kind = String(req.query.kind || "").trim();
  const meet = String(req.query.meet || "").trim();
  const fold = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
  if (q) {
    const needle = fold(q);
    rows = rows.filter((r) => [r.name, r.city, r.place, r.province].some((part) => fold(part).includes(needle)));
  }
  const applyFilters = !q || req.query.finder === "1";
  if (applyFilters && city) rows = rows.filter((r) => r.city === city || r.province === city);
  if (applyFilters && month) rows = rows.filter((r) => r.raceDate.slice(0, 7) <= month && (r.raceEndDate || r.raceDate).slice(0, 7) >= month);
  if (applyFilters && distance) rows = rows.filter((r) => r.distances.includes(distance));
  if (applyFilters && kind) rows = rows.filter((r) => inChannel(r, kind));
  if (applyFilters && meet) rows = rows.filter((r) => r.meet === meet);
  if (applyFilters && status === "upcoming") {
    const today = cstDay(now);
    rows = rows.filter((r) => (r.raceEndDate || r.raceDate) >= today);
  }
  if (applyFilters && status === "open") rows = rows.filter((r) => r.regStatus === "报名中");
  if (applyFilters && status === "wait") rows = rows.filter((r) => ['待开赛', '报名已截止', '报名已满'].includes(r.regStatus));
  if (applyFilters && status === "live") rows = rows.filter((r) => r.regStatus === "比赛中");
  if (applyFilters && status === "soon") rows = rows.filter((r) => r.regStatus === "未开始");
  if (applyFilters && status === "closed") rows = rows.filter((r) => r.regStatus === "已结束");
  if (applyFilters && status === "unannounced") rows = rows.filter((r) => r.regStatus === "报名时间未录入");
  const cities = [...new Set(catalog.map(row => row.city))].sort();
  const months = [...new Set(catalog.map(row => row.race_date.slice(0, 7)))];
  const paged = slicePage(rows, req.query);
  const user = userFrom(req);
  const follows = new Set(user ? getDb().prepare('SELECT race_id FROM race_follows WHERE user_id=?').all(user.id).map(row => row.race_id) : []);
  const plans = new Map(user ? getDb().prepare('SELECT race_id,status,project FROM plans WHERE user_id=?').all(user.id).map(row => [row.race_id, row]) : []);
  paged.rows = paged.rows.map(race => ({
    ...summarizeRace(race), planProjects: planProjects(race), following: follows.has(race.id),
    myStatus: plans.get(race.id)?.status || '', myProject: plans.get(race.id)?.project || ''
  }));
  res.set('Cache-Control', 'private, no-store');
  res.json({ races: paged.rows, total: paged.total, page: paged.page, pageSize: paged.pageSize, pages: paged.pages, cities, months, statuses: STATUSES });
});

app.get(BASE + "/api/races/:id/signup-qr", async (req, res) => {
  const row = getDb().prepare("SELECT * FROM races WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "没有这场比赛" });
  const target = signupTarget(row.signup_url);
  if (!target) return res.status(404).json({ error: "这场还没有报名页" });
  if (!presentRace(row, new Date()).signupQrAvailable) return res.status(404).json({ error: "这场当前没有有效的报名入口" });
  try {
    const png = await QRCode.toBuffer(target.url, { width: 360, margin: 1, errorCorrectionLevel: "M" });
    res.set("Content-Type", "image/png");
    res.set("Cache-Control", "private, max-age=300");
    res.send(png);
  } catch (err) {
    res.status(500).json({ error: "报名二维码没有生成" });
  }
});

app.get(BASE + "/api/races/:id", (req, res) => {
  const row = getDb().prepare("SELECT * FROM races WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "没有这场比赛" });
  const race = attachGuide(getDb(), presentRace(row, new Date()));
  race.archiveId = raceArchiveId(race);
  const user = userFrom(req);
  const mine = user
    ? getDb().prepare("SELECT status, project, sheet, companion_note FROM plans WHERE user_id = ? AND race_id = ?").get(user.id, race.id)
    : null;
  const sharedIds = user ? sharedClubIds(getDb(), user.id, race.id) : [];
  const following = Boolean(user && getDb().prepare('SELECT 1 FROM race_follows WHERE user_id=? AND race_id=?').get(user.id, race.id));
  const clubs = user
    ? getDb()
        .prepare(
          `SELECT c.id, c.name, c.code FROM clubs c
           JOIN club_members m ON m.club_id = c.id
           WHERE m.user_id = ? ORDER BY c.id`
        )
        .all(user.id)
        .map((club) => ({
          ...club,
          shared: sharedIds.includes(club.id),
          mates: getDb()
            .prepare(
              `SELECT u.id AS userId, u.nickname, p.status, p.companion_note AS note FROM club_members m
               JOIN users u ON u.id = m.user_id
               JOIN plans p ON p.user_id = u.id AND p.race_id = ?
               JOIN plan_club_shares s ON s.user_id=p.user_id AND s.race_id=p.race_id AND s.club_id=m.club_id
               WHERE m.club_id = ? AND u.id != ?
               ORDER BY p.updated_at DESC`
            )
            .all(race.id, club.id, user.id)
        }))
    : [];
  const cards = clubs.map((club) => packCard(race, club, marksOf(club.id, race.id)));
  const conflicts = user
    ? fullConflicts(plansFor(user.id), gapDays()).filter((item) => item.races.some((r) => r.id === race.id))
    : [];
  const myResults = user ? resultsFor(user.id, new Date()).filter((item) => item.race.id === race.id) : [];
  const myResult = myResults[0] || null;
  const myStatus = mine ? mine.status : "";
  const missed = [];
  for (const club of clubs) {
    for (const mate of club.mates) {
      if (mate.status === "未中签" && !missed.includes(mate.nickname)) missed.push(mate.nickname);
    }
  }
  const alternatives = myStatus === "未中签" || missed.length ? nearbyOpen(race, presentedRaces()) : [];
  res.json({
    race,
    myStatus,
    myProject: mine?.project || '',
    following,
    sharedClubIds: sharedIds,
    companionNote: mine ? mine.companion_note : '',
    hasSheet: Boolean(mine && mine.sheet),
    myResult,
    myResults,
    clubs,
    cards,
    conflicts,
    statuses: STATUSES,
    alternatives,
    missed,
    alternativeNote: alternativeNote(myStatus, missed, alternatives),
    drawText: user && myStatus === "中签" ? drawPoster(user.nickname, race) : "",
    drawRates: ratesOf(getDb(), race.id)
  });
});

function todayPayload(user, now = new Date()) {
  const plans = user ? plansFor(user.id, now) : [];
  const tasks = [];
  if (user) {
    for (const item of fullConflicts(plans, gapDays())) {
      tasks.push({
        id: "conflict:" + item.races.map((race) => race.id).join(":"),
        kind: "conflict",
        title: "全马隔得太近",
        body: item.text,
        raceId: item.races[0].id,
        clubId: null
      });
    }
  }
  for (const item of user ? personalReminders(user.id, plans, remindable(now)) : []) {
    const plan = plans.find((row) => row.race.id === item.race.id);
    tasks.push({
      id: "reminder:" + item.race.id + ":" + item.hit.key,
      kind: "reminder",
      title: item.hit.reason,
      body: item.race.name + (plan ? " · 你标的是" + plan.status : " · 已关注"),
      raceId: item.race.id,
      clubId: null
    });
  }
  if (user) {
    const clubs = getDb()
      .prepare(
        `SELECT c.id, c.name FROM clubs c
         JOIN club_members m ON m.club_id = c.id
         WHERE m.user_id = ? ORDER BY c.id`
      )
      .all(user.id);
    for (const club of clubs) {
      const marks = getDb()
        .prepare(
          `SELECT u.nickname, p.status, r.id AS race_id, r.name
           FROM plans p
           JOIN users u ON u.id = p.user_id
           JOIN races r ON r.id = p.race_id
           JOIN club_members m ON m.user_id = u.id AND m.club_id = ?
           JOIN plan_club_shares s ON s.user_id=p.user_id AND s.race_id=p.race_id AND s.club_id=m.club_id
           ORDER BY r.race_date, r.id`
        )
        .all(club.id);
      const grouped = [];
      for (const row of marks) {
        let item = grouped.find((race) => race.id === row.race_id);
        if (!item) {
          item = { id: row.race_id, name: row.name, marks: [] };
          grouped.push(item);
        }
        item.marks.push({ nickname: row.nickname, status: row.status });
      }
      for (const race of grouped) {
        const names = race.marks.filter((mark) => mark.status === "中签").map((mark) => mark.nickname);
        if (!names.length) continue;
        tasks.push({
          id: "unpaid:" + club.id + ":" + race.id,
          kind: "unpaid",
          title: "还有人没缴",
          body: club.name + " · " + race.name + "：" + names.join("、"),
          raceId: race.id,
          clubId: club.id
        });
      }
    }
  }
  return { user: user ? { id: user.id, nickname: user.nickname } : null, tasks };
}

app.get(BASE + "/api/today", (req, res) => {
  res.json(todayPayload(userFrom(req)));
});

app.get(BASE + "/api/reminders", (req, res) => {
  const reminders = remindable(new Date(), req.query.scope);
  const user = userFrom(req);
  const plans = user ? plansFor(user.id) : [];
  res.json({
    gapDays: gapDays(),
    reminders,
    mine: user ? personalReminders(user.id, plans, reminders) : [],
    conflicts: user ? fullConflicts(plans, gapDays()) : []
  });
});

app.get(BASE + "/api/races/:id/card", (req, res) => {
  const row = getDb().prepare("SELECT * FROM races WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "没有这场比赛" });
  const code = String(req.query.code || "").trim().toUpperCase();
  if (!code) return res.status(400).json({ error: "带上跑团口令" });
  const club = getDb().prepare("SELECT id, name, code FROM clubs WHERE code = ?").get(code);
  if (!club) return res.status(404).json({ error: "没有这个跑团口令" });
  const user = requireUser(req, res);
  if (!user) return;
  const member = getDb().prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?").get(club.id, user.id);
  if (!member) return res.status(403).json({ error: "加入跑团后才能查看团内参赛名单" });
  const race = presentRace(row, new Date());
  res.json(packCard(race, club, marksOf(club.id, race.id)));
});

if (process.env.NODE_ENV === "test") {
  app.post(BASE + "/api/session", (req, res) => {
    const nickname = String((req.body && req.body.nickname) || "").trim();
    if (!nickname || nickname.length > 20) return res.status(400).json({ error: "昵称用 1 到 20 个字" });
    const token = crypto.randomBytes(24).toString("hex");
    const info = getDb()
      .prepare("INSERT INTO users (nickname, token, created_at) VALUES (?, ?, ?)")
      .run(nickname, token, new Date().toISOString());
    res.json({ token, user: { id: Number(info.lastInsertRowid), nickname } });
  });
}

app.get(BASE + "/api/auth/captcha", (_req, res) => {
  const issued = issueCaptcha(getDb());
  res.set("Cache-Control", "no-store");
  res.json({ token: issued.token, image: issued.image });
});

app.post(BASE + "/api/auth/register", (req, res) => {
  const result = registerUser(getDb(), req.body || {});
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/auth/login", (req, res) => {
  const result = loginUser(getDb(), req.body || {});
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/auth/wechat", async (req, res) => {
  const result = await loginWechat(getDb(), req.body && req.body.code, {
    appId: process.env.WECHAT_MINIPROGRAM_APP_ID || "",
    secret: process.env.WECHAT_MINIPROGRAM_APP_SECRET || ""
  }, app.locals.wechatCodeExchange, { createAccount: req.body && req.body.createAccount === true, legalConsent: req.body && req.body.legalConsent });
  if (result.error) return res.status(result.status).json({ error: result.error, ...(result.code ? { code: result.code } : {}) });
  res.json(result);
});

app.get(BASE + "/api/me", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const plans = plansFor(user.id);
  const planStatus = new Map(plans.map(plan => [plan.race.id, plan.status]));
  const followedRaces = getDb().prepare(`SELECT r.* FROM races r JOIN race_follows f ON f.race_id=r.id
    WHERE f.user_id=? ORDER BY r.race_date,r.id`).all(user.id).map(row => ({ ...summarizeRace(presentRace(row, new Date())), following: true, myStatus: planStatus.get(row.id) || '' }));
  const clubs = getDb()
    .prepare(
      `SELECT c.*, (SELECT nickname FROM users WHERE id=c.owner_id) AS owner_nickname,
              (SELECT COUNT(*) FROM club_members cm WHERE cm.club_id=c.id) AS member_count, m.role AS member_role FROM clubs c
       JOIN club_members m ON m.club_id = c.id
       WHERE m.user_id = ? ORDER BY c.id`
    )
    .all(user.id)
    .map((row) => {
      const role = Number(row.owner_id) === Number(user.id) ? "owner" : row.member_role === "manager" ? "manager" : "member";
      return { id: row.id, name: row.name, code: row.code, leader: row.owner_nickname || "", members: row.member_count, memberCount: row.member_count, ...publicIdentity(getDb(), row), role, roleLabel: clubRoleLabel(role) };
    });
  const reminders = personalReminders(user.id, plans, remindable());
  const results = resultsFor(user.id);
  const applications = getDb()
    .prepare("SELECT id, name, status FROM club_applications WHERE user_id = ? AND status = 'pending' ORDER BY id DESC")
    .all(user.id)
    .map((row) => ({ id: row.id, name: row.name, status: row.status }));
  const account = getDb().prepare("SELECT password_hash, openid FROM users WHERE id = ?").get(user.id);
  res.json({
    user: { id: user.id, nickname: user.nickname, avatar: user.avatar || "", leader: Boolean(user.leader), hasPassword: Boolean(account && account.password_hash), hasWechatLogin: Boolean(account && account.openid) },
    applications,
    plans,
    followedRaces,
    clubs,
    reminders,
    agenda: personalAgenda(plans, reminders, cstDay()),
    conflicts: fullConflicts(plans, gapDays()),
    gapDays: gapDays(),
    results,
    career: careerOf(results, yearOf(new Date()))
  });
});

app.put(BASE + "/api/me/profile", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const nickname = String((req.body && req.body.nickname) || "").trim();
  const avatarInput = req.body && req.body.avatar;
  const introduction = req.body && req.body.introduction;
  if (introduction !== undefined && (typeof introduction !== "string" || [...introduction].length > 300 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(introduction))) return res.status(400).json({ error: "个人介绍最多300字" });
  if (!nickname || nickname.length > 20 || /[\u0000-\u001f\u007f]/.test(nickname)) {
    return res.status(400).json({ error: "昵称须为 1 到 20 个字" });
  }
  const duplicate = getDb().prepare("SELECT 1 FROM users WHERE nickname = ? COLLATE NOCASE AND id <> ? LIMIT 1").get(nickname, user.id);
  if (duplicate) return res.status(409).json({ error: "这个昵称已被使用，请换一个" });
  const previous = getDb().prepare("SELECT avatar FROM users WHERE id = ?").get(user.id).avatar;
  let stored = previous;
  if (avatarInput) {
    if (typeof avatarInput !== "string") return res.status(400).json({ error: "头像格式不正确" });
    if (avatarInput.startsWith("data:")) {
      try { stored = saveAvatar(user.id, avatarInput); }
      catch (err) { return res.status(err.status || 500).json({ error: err.status ? err.message : "头像保存失败，请重试" }); }
    } else {
      const currentUrl = avatarUrlOf(user.id, previous);
      let providedPath = avatarInput;
      if (/^https?:\/\//.test(avatarInput)) {
        try { const url = new URL(avatarInput); providedPath = url.pathname + url.search + url.hash; }
        catch (err) { return res.status(400).json({ error: "头像地址无效" }); }
      }
      if (!currentUrl || providedPath !== currentUrl) return res.status(400).json({ error: "请上传自己的头像图片" });
    }
  }
  getDb().prepare("UPDATE users SET nickname = ?, avatar = ? WHERE id = ?").run(nickname, stored, user.id);
  if (introduction !== undefined) getDb().prepare("UPDATE users SET introduction=? WHERE id=?").run(introduction.trim(), user.id);
  if (stored !== previous) removeAvatar(previous);
  res.json({ user: { id: user.id, nickname, avatar: avatarUrlOf(user.id, stored), introduction: getDb().prepare("SELECT introduction FROM users WHERE id=?").get(user.id).introduction } });
});

app.post(BASE + "/api/me/avatar", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const previous = getDb().prepare("SELECT avatar FROM users WHERE id = ?").get(user.id).avatar;
  let stored;
  try { stored = saveAvatar(user.id, req.body && req.body.avatar); }
  catch (err) { return res.status(err.status || 500).json({ error: err.status ? err.message : "头像保存失败，请重试" }); }
  getDb().prepare("UPDATE users SET avatar = ? WHERE id = ?").run(stored, user.id);
  if (previous !== stored) removeAvatar(previous);
  res.json({ avatar: avatarUrlOf(user.id, stored) });
});

app.get(BASE + "/api/avatars/:userId/:file", (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.userId) || !/^[a-f0-9]{64}\.(?:png|jpg|webp)$/.test(req.params.file)) return res.sendStatus(404);
  const row = getDb().prepare("SELECT avatar FROM users WHERE id = ?").get(req.params.userId);
  const stored = req.params.userId + "-" + req.params.file;
  if (!row || row.avatar !== stored) return res.sendStatus(404);
  const file = path.join(avatarRoot(), stored);
  if (!fs.existsSync(file)) return res.sendStatus(404);
  res.set("Cache-Control", "public, max-age=86400, immutable");
  res.set("X-Content-Type-Options", "nosniff");
  res.sendFile(file);
});

app.delete(BASE + "/api/me/wechat", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const result = unbindWechat(getDb(), user.id, req.body && req.body.password);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/me/wechat", async (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const identity = await verifyWechatCode(req.body && req.body.code, {
    appId: process.env.WECHAT_MINIPROGRAM_APP_ID || "",
    secret: process.env.WECHAT_MINIPROGRAM_APP_SECRET || ""
  }, app.locals.wechatCodeExchange);
  if (identity.error) return res.status(identity.status).json({ error: identity.error });
  const current = getDb().prepare("SELECT openid FROM users WHERE id = ?").get(user.id);
  if (current.openid && current.openid !== identity.openid) return res.status(409).json({ error: "当前账号已绑定其他微信，请验证密码解绑后再绑定" });
  const linked = getDb().prepare("SELECT id FROM users WHERE openid = ?").get(identity.openid);
  if (linked && linked.id !== user.id) return res.status(409).json({ error: "这个微信已绑定其他账号，请先登录原账号" });
  try {
    getDb().prepare("UPDATE users SET openid = ? WHERE id = ?").run(identity.openid, user.id);
  } catch (err) {
    if (/UNIQUE/i.test(String(err.message))) return res.status(409).json({ error: "这个微信已绑定其他账号" });
    throw err;
  }
  res.json({ ok: true, hasWechatLogin: true });
});

app.put(BASE + "/api/me/password", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const result = changeOwnPassword(getDb(), user.id, req.body && req.body.current, req.body && req.body.password);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json({ ok: true });
});

app.put(BASE + "/api/me/races/:id/follow", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const db = getDb(), raceId = req.params.id;
  if (!db.prepare('SELECT 1 FROM races WHERE id=?').get(raceId)) return res.status(404).json({ error: '没有这场比赛' });
  const following = req.body && req.body.following;
  if (typeof following !== 'boolean') return res.status(400).json({ error: '请选择关注或取消关注' });
  if (following) db.prepare('INSERT OR IGNORE INTO race_follows(user_id,race_id,created_at) VALUES(?,?,?)').run(user.id, raceId, new Date().toISOString());
  else db.prepare('DELETE FROM race_follows WHERE user_id=? AND race_id=?').run(user.id, raceId);
  res.json({ ok: true, following });
});

app.put(BASE + "/api/me/races/:id/sharing", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const db = getDb(), raceId = req.params.id;
  if (!db.prepare('SELECT 1 FROM plans WHERE user_id=? AND race_id=?').get(user.id, raceId)) return res.status(404).json({ error: '请先记录参赛状态' });
  const selected = validateClubIds(db, user.id, req.body && req.body.clubIds);
  if (selected.error) return res.status(selected.status).json({ error: selected.error });
  db.transaction(() => replaceShares(db, user.id, raceId, selected.ids))();
  res.json({ ok: true, sharedClubIds: selected.ids });
});

app.get(BASE + "/api/me/races/:id/companionship", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const plan = getDb().prepare('SELECT companion_note FROM plans WHERE user_id=? AND race_id=?').get(user.id, req.params.id);
  if (!plan) return res.status(404).json({ error: '请先记录参赛状态' });
  res.json({ companionNote: plan.companion_note });
});

app.put(BASE + "/api/me/races/:id/companionship", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const db = getDb(), raceId = req.params.id;
  if (!db.prepare('SELECT 1 FROM plans WHERE user_id=? AND race_id=?').get(user.id, raceId)) return res.status(404).json({ error: '请先记录参赛状态' });
  const note = req.body && req.body.note;
  if (typeof note !== 'string' || note.trim().length > 200) return res.status(400).json({ error: '同行备注不超过200字' });
  db.prepare('UPDATE plans SET companion_note=?,updated_at=? WHERE user_id=? AND race_id=?').run(note.trim(), new Date().toISOString(), user.id, raceId);
  res.json({ ok: true, companionNote: note.trim() });
});

app.put(BASE + "/api/me/races/:id", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const db = getDb();
  const race = db.prepare("SELECT * FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const status = String((req.body && req.body.status) || "");
  if (!STATUSES.includes(status)) return res.status(400).json({ error: "状态不对" });
  const project = req.body.project;
  if (project !== undefined && project !== '' && !planProjects(presentRace(race)).includes(project)) {
    const previous = db.prepare('SELECT project FROM plans WHERE user_id=? AND race_id=?').get(user.id, race.id);
    if (!previous || previous.project !== project) return res.status(400).json({ error: '请选择这场赛事的参赛项目' });
  }
  const selected = req.body && Object.hasOwn(req.body, 'sharedClubIds') ? validateClubIds(db, user.id, req.body.sharedClubIds) : null;
  if (selected && selected.error) return res.status(selected.status).json({ error: selected.error });
  const saved = db.transaction(() => {
    const plan = db.prepare(`INSERT INTO plans (user_id, race_id, status, project, updated_at)
      VALUES (@userId, @raceId, @status, COALESCE(@project, ''), @updated)
      ON CONFLICT(user_id, race_id) DO UPDATE SET status=excluded.status,
        project=COALESCE(@project, plans.project), updated_at=excluded.updated_at
      RETURNING status, project`).get({ userId: user.id, raceId: race.id, status, project: project ?? null, updated: new Date().toISOString() });
    if (selected) replaceShares(db, user.id, race.id, selected.ids);
    return plan;
  })();
  res.json({ ok: true, ...saved, sharedClubIds: sharedClubIds(db, user.id, race.id) });
});

app.delete(BASE + "/api/me/races/:id", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const plan = getDb().prepare("SELECT sheet FROM plans WHERE user_id = ? AND race_id = ?").get(user.id, race.id);
  getDb().prepare("DELETE FROM plans WHERE user_id = ? AND race_id = ?").run(user.id, race.id);
  if (plan) removeSignupFile(plan.sheet);
  res.json({ ok: true });
});

app.put(BASE + "/api/me/races/:id/result", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const row = getDb().prepare("SELECT * FROM races WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "没有这场比赛" });
  const race = presentRace(row, new Date());
  const distance = String((req.body && req.body.distance) || "");
  if (!race.distances.includes(distance)) return res.status(400).json({ error: "这场没有这个项目" });
  const seconds = parseClock(req.body && req.body.time);
  if (seconds == null) return res.status(400).json({ error: "成绩写成 45:30 或 3:29:59" });
  const story = String((req.body && req.body.story) || "").trim();
  if (story.length > 200) return res.status(400).json({ error: "故事最多 200 字" });
  const now = new Date().toISOString();
  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO results (user_id, race_id, distance, seconds, story, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, race_id, distance) DO UPDATE SET
         seconds = excluded.seconds,
         story = excluded.story,
         source_call_id = 0,
         updated_at = excluded.updated_at`
    ).run(user.id, race.id, distance, seconds, story, now);
    db.prepare(
      `INSERT INTO plans (user_id, race_id, status, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, race_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`
    ).run(user.id, race.id, "完赛", now);
  })();
  const results = resultsFor(user.id);
  res.json({
    ok: true,
    result: results.find((item) => item.race.id === race.id && item.distance === distance) || null,
    results: results.filter((item) => item.race.id === race.id),
    career: careerOf(results, yearOf(new Date()))
  });
});

app.delete(BASE + "/api/me/races/:id/result", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const distance = String(req.query.distance || "");
  const existing = distance
    ? getDb().prepare("SELECT proof FROM results WHERE user_id = ? AND race_id = ? AND distance = ?").all(user.id, race.id, distance)
    : getDb().prepare("SELECT proof FROM results WHERE user_id = ? AND race_id = ?").all(user.id, race.id);
  if (distance && !existing.length) return res.status(400).json({ error: "没有这项成绩" });
  if (distance) getDb().prepare("DELETE FROM results WHERE user_id = ? AND race_id = ? AND distance = ?").run(user.id, race.id, distance);
  else getDb().prepare("DELETE FROM results WHERE user_id = ? AND race_id = ?").run(user.id, race.id);
  for (const row of existing) removeProofFile(row.proof);
  const results = resultsFor(user.id);
  res.json({ ok: true, career: careerOf(results, yearOf(new Date())) });
});

const PROOF_KINDS = { certificate: "证书", medal: "奖牌" };
const PROOF_MAX = 8 * 1024 * 1024;

function proofRoot() {
  return path.join(process.env.MARATHON_MEDIA || path.join(__dirname, "../data/media"), "results");
}

function signupRoot() {
  return path.join(process.env.MARATHON_MEDIA || path.join(__dirname, "../data/media"), "signups");
}

function sniffProof(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.length >= 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return { ext: "png", mime: "image/png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

function readUpload(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(Object.assign(new Error("文件太大"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function oneUpload(buffer, header) {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(header || "");
  if (!boundary) return null;
  const token = "--" + (boundary[1] || boundary[2]).trim();
  const marker = Buffer.from(token);
  const start = buffer.indexOf(marker);
  if (start < 0) return null;
  let part = buffer.subarray(start + marker.length);
  if (part[0] === 13 && part[1] === 10) part = part.subarray(2);
  const headerEnd = part.indexOf("\r\n\r\n");
  if (headerEnd < 0) return null;
  const head = part.subarray(0, headerEnd).toString("utf8");
  let body = part.subarray(headerEnd + 4);
  const next = body.indexOf(Buffer.from("\r\n" + token));
  if (next >= 0) body = body.subarray(0, next);
  if (!/filename=/.test(head)) return null;
  return body;
}

function removeProofFile(filename) {
  if (!filename) return;
  const file = path.join(proofRoot(), path.basename(filename));
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function removeSignupFile(filename) {
  if (!filename) return;
  const file = path.join(signupRoot(), path.basename(filename));
  if (fs.existsSync(file)) fs.unlinkSync(file);
}

function userByToken(req) {
  const direct = userFrom(req);
  if (direct) return direct;
  const token = String(req.query.t || "");
  if (!token) return null;
  const row = getDb().prepare("SELECT id, nickname, leader FROM users WHERE token = ?").get(token);
  if (!row) return null;
  return { id: row.id, nickname: row.nickname, leader: Boolean(row.leader) };
}

function proofTarget(userId, raceId, distance) {
  const rows = getDb()
    .prepare("SELECT distance, proof FROM results WHERE user_id = ? AND race_id = ? ORDER BY distance")
    .all(userId, raceId);
  if (distance) {
    const row = rows.find((item) => item.distance === distance);
    return row ? { row } : { error: "先记下成绩，再上传照片", status: 400 };
  }
  if (!rows.length) return { error: "先记下成绩，再上传照片", status: 400 };
  if (rows.length > 1) return { error: "先选项目", status: 400 };
  return { row: rows[0] };
}

function proofAnswer(userId, raceId, distance) {
  const results = resultsFor(userId);
  return results.find((item) => item.race.id === raceId && item.distance === distance) || null;
}

app.post(BASE + "/api/me/races/:id/result/proof/:kind", async (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  if (!PROOF_KINDS[req.params.kind]) return res.status(400).json({ error: "照片选证书或奖牌" });
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const picked = proofTarget(user.id, race.id, String(req.query.distance || ""));
  if (picked.error) return res.status(picked.status).json({ error: picked.error });
  let buffer;
  try {
    buffer = oneUpload(await readUpload(req, PROOF_MAX + 64 * 1024), req.get("content-type"));
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.status === 413 ? "照片不超过 8MB" : "没有读到文件" });
  }
  if (!buffer || !buffer.length) return res.status(400).json({ error: "没有读到文件" });
  const photo = sniffProof(buffer);
  if (!photo) return res.status(400).json({ error: "只收 jpg、png、webp" });
  if (buffer.length > PROOF_MAX) return res.status(413).json({ error: "照片不超过 8MB" });
  const filename = user.id + "-" + String(race.id).replace(/[^A-Za-z0-9_-]/g, "") + "-" + picked.row.distance + "." + photo.ext;
  fs.mkdirSync(proofRoot(), { recursive: true });
  fs.writeFileSync(path.join(proofRoot(), filename), buffer);
  if (picked.row.proof && picked.row.proof !== filename) removeProofFile(picked.row.proof);
  getDb()
    .prepare("UPDATE results SET proof = ?, proof_kind = ?, source_call_id = 0 WHERE user_id = ? AND race_id = ? AND distance = ?")
    .run(filename, req.params.kind, user.id, race.id, picked.row.distance);
  res.json({ ok: true, result: proofAnswer(user.id, race.id, picked.row.distance) });
});

app.delete(BASE + "/api/me/races/:id/result/proof", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const picked = proofTarget(user.id, race.id, String(req.query.distance || ""));
  if (picked.error) return res.status(picked.status).json({ error: picked.error === "先记下成绩，再上传照片" ? "还没有照片" : picked.error });
  if (!picked.row.proof) return res.status(400).json({ error: "还没有照片" });
  getDb()
    .prepare("UPDATE results SET proof = '', proof_kind = '' WHERE user_id = ? AND race_id = ? AND distance = ?")
    .run(user.id, race.id, picked.row.distance);
  removeProofFile(picked.row.proof);
  res.json({ ok: true, result: proofAnswer(user.id, race.id, picked.row.distance) });
});

app.get(BASE + "/api/me/races/:id/result/proof", (req, res) => {
  const user = userByToken(req);
  if (!user) return res.status(401).json({ error: "请先登录" });
  const picked = proofTarget(user.id, req.params.id, String(req.query.distance || ""));
  if (picked.error || !picked.row.proof) return res.status(404).json({ error: "没有这张照片" });
  const file = path.join(proofRoot(), path.basename(picked.row.proof));
  if (!fs.existsSync(file)) return res.status(404).json({ error: "没有这张照片" });
  const photo = sniffProof(fs.readFileSync(file));
  res.set("Content-Type", photo ? photo.mime : "application/octet-stream");
  res.set("Cache-Control", "private, no-cache");
  fs.createReadStream(file).pipe(res);
});

app.post(BASE + "/api/me/races/:id/sheet", async (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const plan = getDb().prepare("SELECT sheet FROM plans WHERE user_id = ? AND race_id = ?").get(user.id, race.id);
  if (!plan) return res.status(400).json({ error: "先标状态，再上传截图" });
  let buffer;
  try {
    buffer = oneUpload(await readUpload(req, PROOF_MAX + 64 * 1024), req.get("content-type"));
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.status === 413 ? "照片不超过 8MB" : "没有读到文件" });
  }
  if (!buffer || !buffer.length) return res.status(400).json({ error: "没有读到文件" });
  const photo = sniffProof(buffer);
  if (!photo) return res.status(400).json({ error: "只收 jpg、png、webp" });
  if (buffer.length > PROOF_MAX) return res.status(413).json({ error: "照片不超过 8MB" });
  const filename = user.id + "-" + String(race.id).replace(/[^A-Za-z0-9_-]/g, "") + "." + photo.ext;
  fs.mkdirSync(signupRoot(), { recursive: true });
  fs.writeFileSync(path.join(signupRoot(), filename), buffer);
  if (plan.sheet && plan.sheet !== filename) removeSignupFile(plan.sheet);
  getDb().prepare("UPDATE plans SET sheet = ? WHERE user_id = ? AND race_id = ?").run(filename, user.id, race.id);
  res.json({ ok: true, hasSheet: true });
});

app.delete(BASE + "/api/me/races/:id/sheet", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const race = getDb().prepare("SELECT id FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const plan = getDb().prepare("SELECT sheet FROM plans WHERE user_id = ? AND race_id = ?").get(user.id, race.id);
  if (!plan || !plan.sheet) return res.status(400).json({ error: "还没有截图" });
  getDb().prepare("UPDATE plans SET sheet = '' WHERE user_id = ? AND race_id = ?").run(user.id, race.id);
  removeSignupFile(plan.sheet);
  res.json({ ok: true, hasSheet: false });
});

app.get(BASE + "/api/me/races/:id/sheet", (req, res) => {
  const user = userByToken(req);
  if (!user) return res.status(401).json({ error: "请先登录" });
  const plan = getDb().prepare("SELECT sheet FROM plans WHERE user_id = ? AND race_id = ?").get(user.id, req.params.id);
  if (!plan || !plan.sheet) return res.status(404).json({ error: "没有这张截图" });
  const file = path.join(signupRoot(), path.basename(plan.sheet));
  if (!fs.existsSync(file)) return res.status(404).json({ error: "没有这张截图" });
  const photo = sniffProof(fs.readFileSync(file));
  res.set("Content-Type", photo ? photo.mime : "application/octet-stream");
  res.set("Cache-Control", "private, no-cache");
  fs.createReadStream(file).pipe(res);
});

app.post(BASE + "/api/clubs", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const result = createClub(getDb(), user, req.body || {});
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

function clubSummary(db, club, userId) {
  const canManageIdentity = Boolean(userId && userId === club.owner_id);
  const isMember = userId
    ? db.prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?").get(club.id, userId)
    : null;
  if (club.public_status === "restricted") return { id: club.id, name: club.name, city: club.city || "", intro: "", logo: "", leader: "", memberCount: 0, joined: Boolean(isMember), canManageIdentity, pending: false, verified: false, verifiedAt: "", verificationScope: "", organization: "", publicStatus: "restricted", restricted: true, statusMessage: "该跑团目前暂停公开展示与招募。团内记录保留，已有成员可进入跑团，团长可在跑团身份页补充说明。" };
  const owner = db.prepare("SELECT nickname FROM users WHERE id = ?").get(club.owner_id);
  const members = db.prepare("SELECT COUNT(*) AS count FROM club_members WHERE club_id = ?").get(club.id);
  const pending = userId
    ? db.prepare("SELECT 1 FROM club_requests WHERE club_id = ? AND user_id = ? AND status = 'pending'").get(club.id, userId)
    : null;
  return {
    id: club.id,
    name: club.name,
    ...publicIdentity(db, club),
    leader: owner ? owner.nickname : "",
    memberCount: members.count,
    joined: Boolean(isMember),
    canManageIdentity,
    pending: Boolean(pending)
  };
}

function requestClubMembership(db, club, userId) {
  const member = db.prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?").get(club.id, userId);
  if (member) return { joined: true };
  if (club.public_status === "restricted") return { error: "该跑团目前暂停公开招募，团长可在跑团身份页补充说明", status: 403 };
  const pending = db.prepare("SELECT id FROM club_requests WHERE club_id = ? AND user_id = ? AND status = 'pending'").get(club.id, userId);
  if (!pending) {
    try {
      db.prepare("INSERT INTO club_requests (club_id, user_id, status, created_at) VALUES (?, ?, 'pending', ?)").run(
        club.id,
        userId,
        new Date().toISOString()
      );
    } catch (err) {
      if (!/UNIQUE/i.test(String(err.message))) throw err;
    }
  }
  return { pending: true };
}

app.get(BASE + "/api/clubs/directory", (req, res) => {
  const user = userFrom(req);
  res.json(directory(getDb(), req.query, user ? user.id : 0));
});

app.get(BASE + "/api/clubs/invite/:code", (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const code = String(req.params.code || "").trim().toUpperCase();
  const club = getDb().prepare("SELECT * FROM clubs WHERE code = ?").get(code);
  if (!club) return res.status(404).json({ error: "没有找到这个跑团" });
  const user = userFrom(req);
  res.json({ club: clubSummary(getDb(), club, user && user.id) });
});

app.get(BASE + "/api/clubs/:id/public", (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const club = getDb().prepare("SELECT * FROM clubs WHERE id = ?").get(req.params.id);
  if (!club) return res.status(404).json({ error: "没有找到这个跑团" });
  const user = userFrom(req);
  res.json({ club: clubSummary(getDb(), club, user && user.id) });
});

app.post(BASE + "/api/clubs/join", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const body = req.body || {};
  const code = String(body.code || "").trim().toUpperCase();
  const db = getDb();
  if (code) {
    const club = db.prepare("SELECT * FROM clubs WHERE code = ?").get(code);
    if (!club) return res.status(404).json({ error: "没有这个跑团口令" });
    const status = requestClubMembership(db, club, user.id);
    if (status.error) return res.status(status.status).json({ error: status.error });
    return res.json({ ...status, club: { id: club.id, name: club.name } });
  }
  const clubId = Number(body.clubId);
  if (!Number.isInteger(clubId) || clubId < 1) return res.status(400).json({ error: "填口令，或选一个跑团申请" });
  const club = db.prepare("SELECT * FROM clubs WHERE id = ?").get(clubId);
  if (!club) return res.status(404).json({ error: "没有这个跑团" });
  const status = requestClubMembership(db, club, user.id);
  if (status.error) return res.status(status.status).json({ error: status.error });
  res.json({ ...status, club: { id: club.id, name: club.name } });
});

app.get(BASE + "/api/clubs/:id", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const member = getDb()
    .prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?")
    .get(req.params.id, user.id);
  if (!member) return res.status(403).json({ error: "你不在这个跑团里" });
  const clubRow = getDb().prepare("SELECT * FROM clubs WHERE id = ?").get(req.params.id);
  const club = { id: clubRow.id, name: clubRow.name, code: clubRow.code };
  const plans = getDb()
    .prepare(
      `SELECT u.id AS user_id, u.nickname, p.status, p.companion_note, r.* FROM plans p
       JOIN users u ON u.id = p.user_id
       JOIN races r ON r.id = p.race_id
       JOIN club_members m ON m.user_id = u.id AND m.club_id = ?
       JOIN plan_club_shares s ON s.user_id=p.user_id AND s.race_id=p.race_id AND s.club_id=m.club_id
       ORDER BY r.race_date, p.updated_at DESC`
    )
    .all(club.id);
  const catalog = presentedRaces();
  const board = [];
  for (const row of plans) {
    const race = presentRace(row, new Date());
    let item = board.find((b) => b.race.id === race.id);
    if (!item) {
      item = { race, marks: [] };
      board.push(item);
    }
    item.marks.push({ userId: row.user_id, nickname: row.nickname, status: row.status, note: row.companion_note });
  }
  const finished = getDb().prepare(
    `SELECT DISTINCT u.id AS user_id, u.nickname, r.* FROM results res
     JOIN users u ON u.id = res.user_id
     JOIN races r ON r.id = res.race_id
     JOIN club_members m ON m.user_id = u.id AND m.club_id = ?
     JOIN plan_club_shares s ON s.user_id=res.user_id AND s.race_id=res.race_id AND s.club_id=m.club_id
     ORDER BY r.race_date, u.id`
  ).all(club.id);
  for (const row of finished) {
    const race = presentRace(row, new Date());
    let item = board.find((entry) => entry.race.id === race.id);
    if (!item) {
      item = { race, marks: [] };
      board.push(item);
    }
    if (!item.marks.some((mark) => mark.userId === row.user_id)) {
      item.marks.push({ userId: row.user_id, nickname: row.nickname, status: "完赛" });
    }
  }
  board.sort((left, right) => String(left.race.raceDate).localeCompare(String(right.race.raceDate)));
  for (const item of board) {
    const counts = {};
    for (const status of STATUSES) counts[status] = 0;
    for (const mark of item.marks) counts[mark.status] += 1;
    item.summary = summarizeMarks(counts);
    item.title = cardTitle(item.race);
    item.unpaid = item.marks.filter((mark) => mark.status === "中签").map((mark) => mark.nickname);
    item.squad = squadOf(item.marks);
    item.missed = item.marks.filter((mark) => mark.status === "未中签").map((mark) => mark.nickname);
    item.alternatives = item.missed.length ? nearbyOpen(item.race, catalog) : [];
    item.alternativeNote = alternativeNote("", item.missed, item.alternatives);
    item.text = shareText({ ...item, club });
  }
  const rankRows = getDb()
    .prepare(
      `SELECT u.id AS result_user_id, u.nickname, u.avatar, res.distance AS result_distance, res.seconds, r.*
       FROM results res
       JOIN users u ON u.id = res.user_id
       JOIN races r ON r.id = res.race_id
       JOIN club_members m ON m.user_id = u.id AND m.club_id = ?
       JOIN plan_club_shares s ON s.user_id=res.user_id AND s.race_id=res.race_id AND s.club_id=m.club_id`
    )
    .all(club.id)
    .map((row) => {
      const race = presentRace(row, new Date());
      return {
        nickname: row.nickname,
        userId: row.result_user_id,
        avatar: avatarUrlOf(row.result_user_id, row.avatar),
        distance: row.result_distance,
        seconds: row.seconds,
        race: { id: race.id, name: race.name, raceDate: race.raceDate }
      };
    });
  enrichBoard(getDb(), clubRow.id, board);
  res.json({ ...clubLife(getDb(), clubRow, user.id), board, ranks: bestRanks(rankRows), ...checkinsOf(clubRow.id, user.id) });
});

app.post(BASE + "/api/clubs/:id/checkins", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const member = getDb()
    .prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?")
    .get(req.params.id, user.id);
  if (!member) return res.status(403).json({ error: "你不在这个跑团里" });
  const note = String((req.body && req.body.note) || "").trim();
  if (note.length > 40) return res.status(400).json({ error: "一句最多 40 个字" });
  const day = cstDay();
  getDb()
    .prepare(
      `INSERT INTO checkins (club_id, user_id, day, note, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(club_id, user_id, day) DO UPDATE SET note = excluded.note`
    )
    .run(req.params.id, user.id, day, note, new Date().toISOString());
  res.json({ ok: true, ...checkinsOf(req.params.id, user.id) });
});

app.delete(BASE + "/api/clubs/:id/checkins", (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const member = getDb()
    .prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?")
    .get(req.params.id, user.id);
  if (!member) return res.status(403).json({ error: "你不在这个跑团里" });
  getDb()
    .prepare("DELETE FROM checkins WHERE club_id = ? AND user_id = ? AND day = ?")
    .run(req.params.id, user.id, cstDay());
  res.json({ ok: true, ...checkinsOf(req.params.id, user.id) });
});

function bearerToken(req) {
  return (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
}

function requireAdmin(req, res, scope) {
  const token = bearerToken(req);
  const session = token ? adminSession(getDb(), token) : null;
  if (session) {
    req.adminUser = session.username;
    req.adminRole = session.role || "admin";
  } else {
    const expected = process.env.ADMIN_TOKEN || "";
    if (expected && token) {
      const left = Buffer.from(token);
      const right = Buffer.from(expected);
      if (left.length === right.length && crypto.timingSafeEqual(left, right)) {
        req.adminUser = "";
        req.adminRole = "admin";
      }
    }
  }
  if (!req.adminRole) {
    res.status(401).json({ error: "请重新登录" });
    return false;
  }
  const allowed = scope === "desk" ? ["admin", "club"] : ["admin"];
  if (!allowed.includes(req.adminRole)) {
    res.status(403).json({ error: "只有管理员可以改" });
    return false;
  }
  return true;
}

app.post(BASE + "/api/admin/login", (req, res) => {
  const body = req.body || {};
  const result = loginAdmin(getDb(), body.username, body.password);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json({ token: result.token, username: result.username, role: result.role, roleLabel: result.roleLabel });
});

app.post(BASE + "/api/admin/logout", (req, res) => {
  logoutAdmin(getDb(), bearerToken(req));
  res.json({ ok: true });
});

app.get(BASE + "/api/admin/session", (req, res) => {
  if (!requireAdmin(req, res, "desk")) return;
  res.json({ username: req.adminUser, role: req.adminRole, roleLabel: adminRoleLabel(req.adminRole) });
});

app.get(BASE + "/api/admin/accounts", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ accounts: listAdmins(getDb()) });
});

app.post(BASE + "/api/admin/accounts", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const body = req.body || {};
  const result = createAdmin(getDb(), body.username, body.password, String(body.role || ""));
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.put(BASE + "/api/admin/accounts/:username", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const result = setAdminRole(getDb(), req.adminUser, req.params.username, String((req.body && req.body.role) || ""));
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/admin/password", (req, res) => {
  if (!requireAdmin(req, res, "desk")) return;
  const body = req.body || {};
  const result = changeAdminPassword(getDb(), req.adminUser, body.current, body.next);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json({ ok: true });
});

app.get(BASE + "/api/admin/official", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const q = String(req.query.q || "").trim();
  const status = String(req.query.status || "pending").trim();
  const changedOnly = status === "changed";
  const paged = slicePage(
    listOfficial(getDb(), {
      q,
      status: changedOnly || status === "all" ? "" : status,
      limit: 0,
      upcomingFrom: q ? "" : cstDay(),
      changedOnly
    }),
    req.query
  );
  res.json({ rows: paged.rows, total: paged.total, page: paged.page, pageSize: paged.pageSize, pages: paged.pages });
});

app.post(BASE + "/api/admin/official/sync", async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const name = String((req.body && req.body.name) || "").trim();
  try {
    const saved = await syncOfficial(getDb(), {
      raceName: name,
      upcomingOnly: !name,
      pauseMs: name ? 0 : 250,
      maxDetails: name ? 40 : undefined
    });
    const opened = name ? 0 : openUpcoming(getDb());
    res.json({
      ...saved,
      opened,
      rows: listOfficial(getDb(), { q: name, status: name ? "" : "pending", upcomingFrom: name ? "" : cstDay() })
    });
  } catch (err) {
    res.status(502).json({ error: err.message || "官网赛历暂时打不开" });
  }
});

app.post(BASE + "/api/admin/official/:id/publish", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const result = publishOfficial(getDb(), req.params.id);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/admin/official/:id/ignore", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const result = ignoreOfficial(getDb(), req.params.id);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

app.post(BASE + "/api/admin/official/:id/apply", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const result = applyOfficial(getDb(), req.params.id);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result);
});

mountBotRaces(app, { BASE, getDb, requireAdmin });
mountNews(app, { BASE, getDb, requireAdmin });
mountContent(app, { BASE, getDb, requireAdmin, userFrom });

app.put(BASE + "/api/admin/races/:id", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const race = getDb().prepare("SELECT id, race_date, meet, reg_start, deadline, draw_at, pay_deadline, deadline_name, source FROM races WHERE id = ?").get(req.params.id);
  if (!race) return res.status(404).json({ error: "没有这场比赛" });
  const body = req.body || {};
  const source = String(body.source || "").trim();
  const deadlineName = String(body.deadlineName || "").trim();
  const nodeKeys = ["regStart", "deadline", "drawAt", "payDeadline"];
  const dates = nodeKeys.map((key) => {
    const text = String(body[key] || "").trim();
    if (!text) return "";
    const parsed = Date.parse(text + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== text) return null;
    return text;
  });
  const invalidDate = dates.findIndex(item => item == null);
  if (invalidDate >= 0) return res.status(400).json({ error: "请填写真实的日期，格式如 2026-10-28", field: nodeKeys[invalidDate] });
  if (!dates.some(Boolean)) return res.status(400).json({ error: "请填写需要记录的报名时间" });
  if (!source) return res.status(400).json({ error: "修改报名时间须填写本次来源" });
  if (source.length > 80) return res.status(400).json({ error: "来源不超过 80 个字" });
  if (deadlineName.length > 12) return res.status(400).json({ error: "截止说明不超过 12 个字" });
  const current = [race.reg_start, race.deadline, race.draw_at, race.pay_deadline];
  // Re-entering an unchanged calendar day preserves a stored exact official time.
  const next = dates.map((value, index) => value && String(current[index] || '').includes('T') && value === current[index].slice(0, 10) ? current[index] : value || current[index]);
  const nodeLabels = ["报名开始", "报名截止", "中签公布", "缴费截止"];
  let previous = -1;
  for (let index = 0; index < next.length; index++) {
    if (!next[index]) continue;
    if (previous >= 0 && next[index].slice(0, 10) < next[previous].slice(0, 10)) return res.status(400).json({ error: nodeLabels[index] + "不能早于" + nodeLabels[previous], field: nodeKeys[index] });
    previous = index;
  }
  for (const [index, field] of ["regStart", "deadline", "drawAt", "payDeadline"].entries()) {
    if (race.meet !== "online" && next[index] && race.race_date && next[index].slice(0, 10) > race.race_date) return res.status(400).json({ error: "报名节点不能晚于比赛日", field });
  }
  getDb()
    .prepare(
      `UPDATE races
       SET reg_start = ?, deadline = ?, draw_at = ?, pay_deadline = ?, deadline_name = ?, source = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(next[0], next[1], next[2], next[3], deadlineName || race.deadline_name || "报名截止", source, cstDay(), race.id);
  res.json({ ok: true, race: presentRace(getDb().prepare("SELECT * FROM races WHERE id = ?").get(race.id), new Date()) });
});

mountLegal(app, { BASE, getDb, userFrom, requireAdmin });
mountClubIdentity(app, { BASE, getDb, userFrom, requireAdmin });
mountClubLife(app, { BASE, getDb, userFrom });
mountActivityTemplates(app, { BASE, getDb, userFrom });
mountMileage(app, { BASE, getDb, userFrom });
mountTrainingGroups(app, { BASE, getDb, userFrom });
mountRunnerCenter(app, { BASE, getDb, userFrom, resultsFor, oneUpload });
mountRaceHistory(app, { BASE, getDb, userFrom, oneUpload });
mountHistoryOcr(app, { BASE, getDb, userFrom });
mountWearable(app, { BASE, getDb, userFrom });
mountActivityFiles(app, { BASE, getDb, userFrom });
mountPartner(app, { BASE, getDb, userFrom, requireAdmin });
mountRadar(app, { BASE, getDb, userFrom, requireAdmin });
mountFeed(app, { BASE, getDb, userFrom });
mountDraws(app, { BASE, getDb, requireAdmin });
mountClubOps(app, { BASE, getDb, userFrom });
mountClubGather(app, { BASE, getDb, userFrom });
mountRaceOutings(app, { BASE, getDb, userFrom });
mountRaceGuide(app, { BASE, getDb, requireAdmin });
mountAdminDesk(app, { BASE, getDb, requireAdmin });
mountFeedback(app, { BASE, getDb, userFrom, requireAdmin, oneUpload });

const webDist = path.join(__dirname, "../../web/dist");
if (fs.existsSync(webDist)) {
  app.use(BASE, express.static(webDist));
  app.get(BASE, (_req, res) => res.sendFile(path.join(webDist, "index.html")));
  app.get(BASE + "/*", (req, res, next) => {
    if (req.path.startsWith(BASE + "/api")) return next();
    res.sendFile(path.join(webDist, "index.html"));
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3790);
  app.listen(port, () => {
    console.log(`marathon listening on ${port} base ${BASE}`);
    ensureAdmin(getDb());
    const released = openUpcoming(getDb());
    console.log(`official released ${released}`);
    if (!process.env.ADMIN_TOKEN) return;
    const pull = () => {
      syncOfficial(getDb(), { upcomingOnly: true }).then(
        (saved) => {
          const opened = openUpcoming(getDb());
          console.log(`official calendar ${saved.count} changed ${saved.changed || 0} opened ${opened}`);
        },
        (err) => console.error("official calendar", err.message)
      );
    };
    setTimeout(pull, 15000);
    setInterval(pull, 24 * 3600 * 1000);
  });
}

module.exports = { app };
