const update = require("./race-calendar-20261201.json");
const { readDetails, writeDetails } = require("./race-details");

const fields = [
  "id", "name", "city", "province", "district", "place", "distances", "groups", "kinds",
  "race_date", "start_at", "deadline", "deadline_name", "reg_start", "draw_at", "pay_deadline",
  "organizer", "fee", "scale", "route", "pickup", "event_url", "signup_url", "source", "updated_at", "guide_text"
];

const normalizedName = (name) => name.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");

function installRaceCalendarUpdate(db) {
  db.exec("CREATE TABLE IF NOT EXISTS race_calendar_batches (id TEXT PRIMARY KEY)");
  const applied = db.prepare("SELECT 1 FROM race_calendar_batches WHERE id = ?");
  if (applied.get(update.id)) return;

  db.transaction(() => {
    if (applied.get(update.id)) return;
    const findRace = db.prepare("SELECT * FROM races WHERE id = ?");
    const racesOnDay = db.prepare("SELECT name, city FROM races WHERE race_date = ?");
    const findSignup = db.prepare("SELECT 1 FROM races WHERE signup_url = ?");
    const insert = db.prepare(`INSERT INTO races (${fields.join(", ")}) VALUES (${fields.map((field) => "@" + field).join(", ")})`);
    const defaults = Object.fromEntries(fields.map((field) => [field, ""]));
    for (const { row, guide, details } of update.races) {
      if (findRace.get(row.id) || (row.signup_url && findSignup.get(row.signup_url))) continue;
      if (racesOnDay.all(row.race_date).some((saved) => saved.city === row.city && normalizedName(saved.name) === normalizedName(row.name))) continue;
      insert.run({ ...defaults, deadline_name: "报名截止", updated_at: update.id, ...row, guide_text: writeDetails(guide, details) });
    }

    const saveSignup = db.prepare("UPDATE races SET deadline = ?, guide_text = ?, updated_at = ? WHERE id = ?");
    for (const verified of update.deadlines) {
      const row = findRace.get(verified.id);
      if (!row || row.deadline !== verified.previous || row.signup_url !== verified.url) continue;
      const { text, details } = readDetails(row.guide_text);
      const registration = details?.registration || {};
      if (["cancelled", "invalid", "sold_out"].includes(registration.status) || /^赛事已取消[。\s]/.test(text)) continue;
      if (Date.parse(registration.checkedAt) > Date.parse(update.checkedAt)) continue;
      const previousClosesAt = verified.previousClosesAt || verified.previous;
      if (registration.closesAt && ![previousClosesAt, verified.closesAt].includes(registration.closesAt)) continue;
      if (verified.closesAt === verified.previous && registration.closesAt === verified.closesAt && registration.status !== "closed") continue;
      const checkedRegistration = { ...registration, status: "open", verified: true, closesAt: verified.closesAt,
        url: verified.url, sourceUrl: verified.url, checkedAt: update.checkedAt };
      const guide = writeDetails(verified.note + (text ? "\n\n" + text : ""), { ...details, registration: checkedRegistration });
      saveSignup.run(verified.closesAt, guide, update.id, row.id);
    }

    for (const { id, expected, changes } of update.info) {
      const row = findRace.get(id);
      if (!row || Object.entries(expected).some(([key, value]) => row[key] !== value)) continue;
      const columns = Object.keys(changes);
      if (columns.some((key) => !["place", "route", "pickup", "start_at", "organizer", "event_url"].includes(key))) throw new Error("Unsupported race information field");
      db.prepare(`UPDATE races SET ${columns.map((key) => key + " = ?").join(", ")}, updated_at = ? WHERE id = ?`)
        .run(...Object.values(changes), update.id, id);
    }
    db.prepare("INSERT INTO race_calendar_batches (id) VALUES (?)").run(update.id);
  }).immediate();
}

module.exports = { installRaceCalendarUpdate };
