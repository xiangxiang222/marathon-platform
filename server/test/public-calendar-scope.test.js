const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { app } = require("../src/index");
const { getDb } = require("../src/db");

test("public discovery filters marked examples before search, pagination, calendar facets and reminders", async () => {
  const db = getDb();
  const tomorrow = new Date(Date.now() + 32 * 3600_000).toISOString().slice(0, 10);
  const entries = [
    ["hand-public-river", "江岸环湖体验跑", "江岸", tomorrow, ""],
    ["hand-seeded-river", "【模拟】江岸冬日半程", "样例城", tomorrow, ""],
    ["account-experiences-v1-plan-99", "江岸跑步预览", "样例城", tomorrow, ""],
    ["hand-tagged-source", "江岸团体赛", "样例城", "2099-11-12", "[体验]场景样本"],
    ["radar-demo-scope", "江岸邀请赛", "样例城", tomorrow, ""]
  ];
  const insert = db.prepare("INSERT INTO races (id,name,city,race_date,source,province,distances,deadline,place) VALUES (?,?,?,?,?,'江岸省','half','','')");
  try {
    for (const row of entries) insert.run(...row);
    const list = await request(app).get("/marathon/api/races").query({scope:"public", q:"江岸", page:1, pageSize:1}).expect(200);
    assert.equal(list.body.total, 1);
    assert.equal(list.body.races[0].id, entries[0][0]);
    assert.ok(list.body.cities.includes("江岸"));
    assert.ok(!list.body.cities.includes("样例城"));
    assert.ok(!list.body.months.includes("2099-11"));
    const month = await request(app).get("/marathon/api/races").query({scope:"public",status:"all",month:"2099-11"}).expect(200);
    assert.equal(month.body.total, 0);
    const reminders = (await request(app).get("/marathon/api/reminders?scope=public").expect(200)).body.reminders;
    const fixtureIds = new Set(entries.map(row => row[0]));
    assert.deepEqual(reminders.filter(item => fixtureIds.has(item.race.id)).map(item => item.race.id), ["hand-public-river"]);
    const excluded = (await request(app).get("/marathon/api/races").query({scope:"public",q:"2025收官马拉松"}).expect(200)).body;
    assert.ok(!excluded.races.some(race => race.id === "closed-sample"));
    await request(app).get("/marathon/api/races/hand-seeded-river").expect(200);
  } finally {
    for (const [id] of entries) db.prepare("DELETE FROM races WHERE id=?").run(id);
  }
});
