const { botGate } = require("./bot-races");
const { readPage, finishPage, pageFields, slicePage } = require("./page");
const { likeParams } = require("./search-like");

function cstDay(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function clip(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max + 1);
}

function limited(value, max, label) {
  const text = clip(value, max);
  if (text.length > max) return { error: label + "不超过 " + max + " 个字" };
  return { text };
}

function day(value) {
  const text = clip(value, 10);
  if (!text) return { text: "" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return { error: "日期须为 2026-10-28 这种格式" };
  return { text };
}

function parseKey(value) {
  const text = String(value == null ? "" : value).trim();
  if (!text) return { text: "" };
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(text)) return { error: "编号用 1 到 40 个字母或数字" };
  return { text };
}

function parseItem(body, { requireDate, now }) {
  const title = limited(body.title, 80, "标题");
  if (title.error) return title;
  if (!title.text) return { error: "标题要写" };
  const source = limited(body.source, 40, "来源");
  if (source.error) return source;
  if (!source.text) return { error: "来源要写" };
  const article = limited(body.body != null ? body.body : body.markdown, 20000, "正文");
  if (article.error) return article;
  if (!article.text) return { error: "正文要写" };
  const key = parseKey(body.key);
  if (key.error) return key;
  const published = day(body.publishedAt);
  if (published.error) return published;
  const item = { title: title.text, body: article.text, source: source.text, key: key.text, publishedAt: published.text };
  if (!published.text) {
    if (requireDate) return { error: "发布时间要写" };
    item.publishedAt = cstDay(now);
  }
  return item;
}

function resolveRace(db, body) {
  const raceId = String((body && body.raceId) || "").trim();
  const officialId = String((body && body.officialId) || "").trim();
  if (!raceId && !officialId) return { error: "先选一场比赛", status: 400 };
  if (raceId) {
    const race = db.prepare("SELECT id, name, race_date, city FROM races WHERE id = ?").get(raceId);
    if (!race) return { error: "赛历里没有这场", status: 404 };
    return { race };
  }
  const byCode = db.prepare("SELECT id, name, race_date, city FROM races WHERE id = ?").get("caa-" + officialId);
  if (byCode) return { race: byCode };
  const linked = db.prepare("SELECT race_id FROM official_races WHERE official_id = ? AND race_id != ''").get(officialId);
  if (!linked) return { error: "赛历里没有这场", status: 404 };
  const race = db.prepare("SELECT id, name, race_date, city FROM races WHERE id = ?").get(linked.race_id);
  if (!race) return { error: "赛历里没有这场", status: 404 };
  return { race };
}

function articleText(row) {
  return String((row && (row.body || row.summary)) || "");
}

function articleSummary(row) {
  if (row.summary) return String(row.summary).slice(0, 180);
  const paragraph = articleText(row).split(/\n\s*\n/).map(part => part.trim()).find(part => part && !/^#{1,6}\s/.test(part)) || "";
  const plain = paragraph.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/<[^>]*>/g, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > 180 ? plain.slice(0, 179) + "…" : plain;
}

const desk = require("../../shared/race-news-edition-desk.json");
const deskArticles = desk.articles;
const editionAliasGroups = new Map();
for (const row of desk.scope.filter(item => item.canonicalRaceId)) {
  const group = editionAliasGroups.get(row.canonicalRaceId) || [row.canonicalRaceId];
  group.push(row.id);
  editionAliasGroups.set(row.canonicalRaceId, group);
  editionAliasGroups.set(row.id, group);
}
const deskByUrl = new Map(deskArticles.map(article => [new URL(article.sourceUrl).href, article]));
const raceScheduleNotices = new Map(
  deskArticles
    .filter(article => article.race.revisedRaceDate || article.race.originalRaceDate || article.race.status === 'cancelled')
    .map(article => [new URL(article.sourceUrl).href, article.race])
);

function present(row, extra, options) {
  const item = {
    id: row.id,
    raceId: row.race_id,
    raceName: row.race_name,
    raceDate: row.race_date,
    city: row.city,
    title: row.title,
    summary: articleSummary(row),
    source: row.source,
    publishedAt: row.published_at,
    ...extra
  };
  const notice = raceScheduleNotices.get(row.url);
  if (notice && row.race_id === notice.raceId && [notice.raceDate, notice.revisedRaceDate].includes(row.race_date)) {
    if (notice.status === 'cancelled') {
      item.eventStatus = 'cancelled';
    } else {
      item.originalRaceDate = notice.originalRaceDate || notice.raceDate;
      item.raceDate = notice.revisedRaceDate || notice.raceDate;
      if (notice.dateBasis === 'regulation') item.dateBasis = 'regulation';
    }
  }
  if (row.article_key) item.key = row.article_key;
  if (!options || options.withBody !== false) item.body = articleText(row);
  return item;
}

function editorialSources(db, rows) {
  if (!rows.length) return [];
  const stateTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='recent_race_news_import_state'").get();
  const imported = stateTable
    ? db.prepare('SELECT news_id, source_refs FROM recent_race_news_import_state WHERE news_id IN (' + rows.map(() => '?').join(',') + ')').all(...rows.map(row => row.id))
    : [];
  const sources = new Map(imported.map(row => [row.news_id, JSON.parse(row.source_refs)]));
  return rows.map(row => present(row, {
    status: 'published', note: '',
    sourceRefs: sources.get(row.id) || (row.url ? [{ title: '核验原文', url: row.url }] : [])
  }));
}

function linesOf(row) {
  return ["赛事 " + row.race_name, "来源 " + row.source];
}

function sameText(row, item) {
  return row.title === item.title && articleText(row) === item.body && row.source === item.source && row.published_at === item.publishedAt;
}

function writePublished(db, existingId, raceId, item, stamp) {
  try {
    if (existingId) {
      db.prepare(
        "UPDATE news SET race_id = ?, title = ?, summary = '', body = ?, source = ?, url = '', article_key = ?, published_at = ?, updated_at = ? WHERE id = ?"
      ).run(raceId, item.title, item.body, item.source, item.key || "", item.publishedAt, stamp, existingId);
      return { id: existingId };
    }
    const inserted = db
      .prepare(
        "INSERT INTO news (race_id, title, summary, body, source, url, article_key, published_at, created_at, updated_at) VALUES (?, ?, '', ?, ?, '', ?, ?, ?, ?)"
      )
      .run(raceId, item.title, item.body, item.source, item.key || "", item.publishedAt, stamp, stamp);
    return { id: Number(inserted.lastInsertRowid) };
  } catch (err) {
    if (/UNIQUE constraint failed/.test(String(err && err.message))) return { error: "这场已经有这条", status: 400 };
    throw err;
  }
}

function loadPublished(db, id) {
  return db
    .prepare(
      `SELECT n.*, r.name AS race_name, r.race_date, r.city
       FROM news n JOIN races r ON r.id = n.race_id
       WHERE n.id = ?`
    )
    .get(id);
}

function createNews(db, body) {
  const item = parseItem(body || {}, { requireDate: true, now: new Date() });
  if (item.error) return { error: item.error, status: 400 };
  const found = resolveRace(db, body || {});
  if (found.error) return found;
  const stamp = new Date().toISOString();
  const written = writePublished(db, 0, found.race.id, item, stamp);
  if (written.error) return written;
  return { news: present(loadPublished(db, written.id), { status: "published", note: "" }) };
}

function updateNews(db, id, body) {
  const current = db.prepare("SELECT id, article_key FROM news WHERE id = ?").get(id);
  if (!current) return { error: "没有这条资讯", status: 404 };
  const item = parseItem(body || {}, { requireDate: true, now: new Date() });
  if (item.error) return { error: item.error, status: 400 };
  if (!item.key) item.key = current.article_key || "";
  const found = resolveRace(db, body || {});
  if (found.error) return found;
  const written = writePublished(db, current.id, found.race.id, item, new Date().toISOString());
  if (written.error) return written;
  return { news: present(loadPublished(db, written.id), { status: "published", note: "" }) };
}

function removeNews(db, id) {
  const row = db.prepare("SELECT id, race_id, title, article_key FROM news WHERE id = ?").get(id);
  if (!row) return { error: "没有这条资讯", status: 404 };
  db.transaction(() => {
    if (row.article_key) {
      db.prepare("DELETE FROM news_submissions WHERE news_id = ? OR (race_id = ? AND article_key = ?)").run(row.id, row.race_id, row.article_key);
    } else {
      db.prepare("DELETE FROM news_submissions WHERE news_id = ? OR (race_id = ? AND article_key = '' AND title = ?)").run(row.id, row.race_id, row.title);
    }
    db.prepare("DELETE FROM news WHERE id = ?").run(row.id);
  })();
  return { ok: true };
}

function pendingCount(db) {
  return db.prepare("SELECT COUNT(*) AS n FROM news_submissions WHERE status = 'pending'").get().n;
}

function listAdmin(db, status, q, query) {
  const count = pendingCount(db);
  const wanted = status === "pending" || status === "returned" ? status : "published";
  const text = String(q || "").trim();
  if (wanted === "published") {
    const filter = text ? likeParams(text, ["n.title", "r.name", "r.city"]) : null;
    const where = filter ? "WHERE " + filter.sql : "";
    const params = filter ? filter.params : [];
    const total = db.prepare(`SELECT COUNT(*) AS n FROM news n JOIN races r ON r.id = n.race_id ${where}`).get(...params).n;
    const window = finishPage(total, readPage(query));
    const rows = db
      .prepare(
        `SELECT n.*, r.name AS race_name, r.race_date, r.city
         FROM news n JOIN races r ON r.id = n.race_id
         ${where}
         ORDER BY n.published_at DESC, n.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, window.limit, window.offset);
    return { rows: editorialSources(db, rows), pendingCount: count, ...pageFields(window) };
  }
  const filter = text ? likeParams(text, ["s.title", "r.name", "r.city"]) : null;
  const params = [wanted, ...(filter ? filter.params : [])];
  const where = `WHERE s.status = ? ${filter ? "AND (" + filter.sql + ")" : ""}`;
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM news_submissions s JOIN races r ON r.id = s.race_id ${where}`)
    .get(...params).n;
  const window = finishPage(total, readPage(query));
  const rows = db
    .prepare(
      `SELECT s.*, r.name AS race_name, r.race_date, r.city
       FROM news_submissions s JOIN races r ON r.id = s.race_id
       ${where}
       ORDER BY s.published_at DESC, s.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, window.limit, window.offset);
  return {
    rows: rows.map((row) => present(row, { status: row.status, note: row.note || "", lines: linesOf(row) })),
    pendingCount: count,
    ...pageFields(window)
  };
}

function listForRace(db, raceId) {
  const race = db.prepare("SELECT id FROM races WHERE id = ?").get(raceId);
  if (!race) return { error: "没有这场比赛", status: 404 };
  const published = db
    .prepare(
      `SELECT n.*, r.name AS race_name, r.race_date, r.city
       FROM news n JOIN races r ON r.id = n.race_id
       WHERE n.race_id = ?
       ORDER BY n.published_at DESC, n.id DESC`
    )
    .all(raceId);
  const waiting = db
    .prepare(
      `SELECT s.*, r.name AS race_name, r.race_date, r.city
       FROM news_submissions s JOIN races r ON r.id = s.race_id
       WHERE s.race_id = ? AND s.status IN ('pending', 'returned')
       ORDER BY s.published_at DESC, s.id DESC`
    )
    .all(raceId);
  return {
    news: editorialSources(db, published),
    waiting: waiting.map((row) => present(row, { status: row.status, note: row.note || "" }))
  };
}

function issuePriority(row) {
  const article = deskByUrl.get(row.url);
  if (!article || article.race.raceId !== row.race_id) return 0;
  const raceDay = article.race.revisedRaceDate || article.race.raceDate;
  const daysToRace = (Date.parse(raceDay) - Date.parse(row.published_at)) / 86400000;
  if (daysToRace < 0 || daysToRace > 30) return 0;
  if (article.race.status === 'cancelled') return 4;
  if (article.topic === '赛程变更' || article.race.originalRaceDate || article.race.revisedRaceDate) return 3;
  if (['起点交通','候补','报名与服务','参赛办法'].includes(article.topic)) return 2;
  return 1;
}

function listPublic(db, raceId, query) {
  const ids = raceId ? (editionAliasGroups.get(raceId) || [raceId]) : [];
  const placeholders = ids.map(() => "?").join(",");
  if (raceId) {
    const race = db.prepare("SELECT id FROM races WHERE id IN (" + placeholders + ")").get(...ids);
    if (!race) return { error: "没有这场比赛", status: 404 };
  }
  const rows = db
    .prepare(
      `SELECT n.*, r.name AS race_name, r.race_date, r.city
       FROM news n JOIN races r ON r.id = n.race_id
       ${raceId ? "WHERE n.race_id IN (" + placeholders + ")" : ""}
       ORDER BY n.published_at DESC, n.id DESC`
    )
    .all(...ids)
    .filter((row) => {
      const q = String((query && query.q) || "").trim().toLowerCase();
      return !q || [row.title, row.race_name, row.source].join(" ").toLowerCase().includes(q);
    })
    .sort((a, b) => b.published_at.localeCompare(a.published_at) || issuePriority(b) - issuePriority(a) || b.id - a.id)
    .map((row) => present(row, {}, { withBody: false }));
  if (raceId) return { news: rows };
  const paged = slicePage(rows, query);
  return { news: paged.rows, total: paged.total, page: paged.page, pageSize: paged.pageSize, pages: paged.pages };
}

function getPublic(db, id) {
  const row = loadPublished(db, id);
  if (!row) return { error: "没有这条资讯", status: 404 };
  return { news: present(row) };
}

function findPublished(db, raceId, item) {
  if (item.key) return db.prepare("SELECT * FROM news WHERE race_id = ? AND article_key = ?").get(raceId, item.key);
  return db.prepare("SELECT * FROM news WHERE race_id = ? AND article_key = '' AND title = ? ORDER BY id DESC LIMIT 1").get(raceId, item.title);
}

function findOpen(db, raceId, item) {
  if (item.key) {
    return db
      .prepare("SELECT id FROM news_submissions WHERE race_id = ? AND article_key = ? AND status IN ('pending', 'returned') ORDER BY id DESC LIMIT 1")
      .get(raceId, item.key);
  }
  return db
    .prepare("SELECT id FROM news_submissions WHERE race_id = ? AND article_key = '' AND title = ? AND status IN ('pending', 'returned') ORDER BY id DESC LIMIT 1")
    .get(raceId, item.title);
}

function acceptNews(db, body, now = new Date()) {
  const list = Array.isArray(body && body.news) ? body.news : body && (body.title || body.body || body.markdown || body.raceId || body.officialId) ? [body] : null;
  if (!list || !list.length) return { error: "请带上资讯", status: 400 };
  if (list.length > 40) return { error: "一次最多 40 条", status: 400 };
  const accepted = [];
  const errors = [];
  const seen = new Set();
  const stamp = now.toISOString();
  const prepared = [];
  for (const raw of list) {
    const parsed = parseItem(raw || {}, { requireDate: false, now });
    if (parsed.error) {
      errors.push({ title: String((raw && raw.title) || "").trim(), error: parsed.error });
      continue;
    }
    const found = resolveRace(db, raw || {});
    if (found.error) {
      errors.push({ title: parsed.title, error: found.error });
      continue;
    }
    const identity = found.race.id + "\n" + (parsed.key || "title:" + parsed.title);
    if (seen.has(identity)) {
      errors.push({ title: parsed.title, error: "同一批里重复" });
      continue;
    }
    seen.add(identity);
    prepared.push({ race: found.race, item: parsed });
  }
  const save = db.transaction(() => {
    for (const entry of prepared) {
      const published = findPublished(db, entry.race.id, entry.item);
      const open = findOpen(db, entry.race.id, entry.item);
      if (published && sameText(published, entry.item)) {
        if (open) {
          db.prepare(
            "UPDATE news_submissions SET title = ?, summary = '', body = ?, source = ?, article_key = ?, published_at = ?, status = 'published', note = '', news_id = ?, updated_at = ? WHERE id = ?"
          ).run(entry.item.title, entry.item.body, entry.item.source, entry.item.key, entry.item.publishedAt, published.id, stamp, open.id);
        }
        accepted.push({ id: published.id, raceId: entry.race.id, title: entry.item.title, status: "published" });
        continue;
      }
      const newsId = published ? published.id : 0;
      let id = open && open.id;
      if (open) {
        db.prepare(
          "UPDATE news_submissions SET title = ?, summary = '', body = ?, source = ?, article_key = ?, published_at = ?, status = 'pending', note = '', news_id = ?, updated_at = ? WHERE id = ?"
        ).run(entry.item.title, entry.item.body, entry.item.source, entry.item.key, entry.item.publishedAt, newsId, stamp, open.id);
      } else {
        const inserted = db
          .prepare(
            `INSERT INTO news_submissions (race_id, title, summary, body, source, url, article_key, published_at, status, note, news_id, created_at, updated_at)
             VALUES (?, ?, '', ?, ?, '', ?, ?, 'pending', '', ?, ?, ?)`
          )
          .run(entry.race.id, entry.item.title, entry.item.body, entry.item.source, entry.item.key, entry.item.publishedAt, newsId, stamp, stamp);
        id = Number(inserted.lastInsertRowid);
      }
      accepted.push({ id, raceId: entry.race.id, title: entry.item.title, status: "pending" });
    }
  });
  save();
  return { accepted, errors };
}

function listForBot(db) {
  const rows = db
    .prepare(
      `SELECT s.*, r.name AS race_name, r.race_date, r.city
       FROM news_submissions s JOIN races r ON r.id = s.race_id
       WHERE s.status IN ('pending', 'returned')
       ORDER BY s.id DESC`
    )
    .all();
  const presentRow = (row) => present(row, { status: row.status, note: row.note || "" });
  return {
    pending: rows.filter((row) => row.status === "pending").map(presentRow),
    returned: rows.filter((row) => row.status === "returned").map(presentRow)
  };
}

function publishSubmission(db, id) {
  const row = db.prepare("SELECT * FROM news_submissions WHERE id = ?").get(id);
  if (!row) return { error: "没有这条待审", status: 404 };
  if (row.status !== "pending") return { error: "这条不在待审里", status: 400 };
  const race = db.prepare("SELECT id FROM races WHERE id = ?").get(row.race_id);
  if (!race) return { error: "赛历里没有这场", status: 404 };
  const item = { title: row.title, body: articleText(row), source: row.source, key: row.article_key || "", publishedAt: row.published_at };
  const linked = row.news_id ? db.prepare("SELECT id FROM news WHERE id = ?").get(row.news_id) : null;
  const matched = findPublished(db, row.race_id, item);
  const existingId = (linked && linked.id) || (matched && matched.id) || 0;
  const stamp = new Date().toISOString();
  let newsId = 0;
  try {
    db.transaction(() => {
      const written = writePublished(db, existingId, row.race_id, item, stamp);
      if (written.error) {
        const err = new Error(written.error);
        err.status = written.status;
        err.expose = true;
        throw err;
      }
      newsId = written.id;
      db.prepare("UPDATE news_submissions SET status = 'published', news_id = ?, note = '', updated_at = ? WHERE id = ?").run(newsId, stamp, row.id);
    })();
  } catch (err) {
    if (err.expose) return { error: err.message, status: err.status };
    throw err;
  }
  return { ok: true, id: newsId };
}

function returnSubmission(db, id, note) {
  const text = String(note || "").trim();
  if (!text) return { error: "打回要写原因", status: 400 };
  if (text.length > 200) return { error: "原因不超过 200 个字", status: 400 };
  const row = db.prepare("SELECT * FROM news_submissions WHERE id = ?").get(id);
  if (!row) return { error: "没有这条待审", status: 404 };
  if (row.status !== "pending") return { error: "这条不在待审里", status: 400 };
  db.prepare("UPDATE news_submissions SET status = 'returned', note = ?, updated_at = ? WHERE id = ?").run(text, new Date().toISOString(), row.id);
  return { ok: true };
}

function mountNews(app, { BASE, getDb, requireAdmin }) {
  app.get(BASE + "/api/news", (req, res) => {
    res.json(listPublic(getDb(), "", req.query));
  });

  app.get(BASE + "/api/news/:id", (req, res) => {
    const result = getPublic(getDb(), req.params.id);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get(BASE + "/api/races/:id/news", (req, res) => {
    const result = listPublic(getDb(), req.params.id);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get(BASE + "/api/admin/races/:id/news", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = listForRace(getDb(), req.params.id);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get(BASE + "/api/admin/news", (req, res) => {
    if (!requireAdmin(req, res)) return;
    res.json(listAdmin(getDb(), String(req.query.status || "published"), req.query.q, req.query));
  });

  app.post(BASE + "/api/admin/news", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = createNews(getDb(), req.body || {});
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.put(BASE + "/api/admin/news/:id", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = updateNews(getDb(), req.params.id, req.body || {});
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.delete(BASE + "/api/admin/news/:id", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = removeNews(getDb(), req.params.id);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post(BASE + "/api/admin/news-submissions/:id/publish", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = publishSubmission(getDb(), req.params.id);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post(BASE + "/api/admin/news-submissions/:id/return", (req, res) => {
    if (!requireAdmin(req, res)) return;
    const result = returnSubmission(getDb(), req.params.id, req.body && req.body.note);
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post(BASE + "/api/bot/news", (req, res) => {
    const denied = botGate(req);
    if (denied) return res.status(denied.status).json({ error: denied.error });
    const result = acceptNews(getDb(), req.body || {});
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get(BASE + "/api/bot/news", (req, res) => {
    const denied = botGate(req);
    if (denied) return res.status(denied.status).json({ error: denied.error });
    res.json(listForBot(getDb()));
  });
}

module.exports = { mountNews };
