const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { app } = require("../src/index");

test("public radar separates editions, currencies and clocks, and uses an observed last paid place", async () => {
  const res = await request(app).get("/marathon/api/radar/field-guide").query({ gender: "男", distance: "full", target: "2:09:50" });
  assert.equal(res.status, 200);
  const cq = res.body.editions.find(item => item.id === "chongqing-2027");
  const overall = cq.groups.find(g => g.scope === "公开组");
  assert.equal(overall.timing, "枪声");
  assert.equal(overall.prizeLabel, "1,000 美元");
  assert.equal(cq.groups.find(g => g.scope === "中国籍").prizeLabel, "6,000 元");
  const wx = res.body.editions.find(item => item.id === "wuxi-2025");
  const line = wx.groups.find(g => g.scope === "公开组");
  assert.equal(line.reference.clock, "2:09:49");
  assert.equal(line.reference.year, 2025);
  assert.equal(line.gapSeconds, -1);
  assert.ok(line.reference.source.startsWith("https://worldathletics.org/"));
  assert.ok(wx.groups.every(g => g.gender === "男"));
});

test("non-comparable and invalid radar queries never fabricate an award line", async () => {
  const res = await request(app).get("/marathon/api/radar/field-guide").query({ gender: "女", distance: "half", target: "1:12:00" });
  assert.equal(res.status, 200);
  assert.ok(res.body.editions.length);
  const groups = res.body.editions.flatMap(e => e.groups);
  assert.ok(groups.every(g => g.gender === "女" && g.distance === "half"));
  assert.ok(groups.some(g => g.reference === null && g.gapSeconds === null));
  for (const query of [{ target: "2:76:00" }, { gender: "other" }, { distance: "5k" }]) {
    assert.equal((await request(app).get("/marathon/api/radar/field-guide").query(query)).status, 400);
  }
});

test("personal agenda gives actionable reminders and confirmed races on China calendar dates", () => {
  const { personalAgenda } = require("../src/personal-agenda");
  const race = (id, raceDate) => ({ id, name: id, raceDate });
  const plans = [["dream","想跑","2026-12-03"],["lost","未中签","2026-12-03"],["old","中签","2026-11-01"],["start","已领物","2026-12-05"]].map(([id,status,date]) => ({ race:race(id,date),status }));
  const reminders = [{ race:race("lost","2026-12-03"), hit:{ key:"race", reason:"比赛临近" } }, { race:race("entry","2027-01-10"), hit:{ key:"reg", reason:"报名即将截止" } }];
  const rows = personalAgenda(plans,reminders,"2026-12-02");
  assert.deepEqual(rows.map(r=>r.raceId),["entry","start"]);
  assert.equal(rows[0].action,"报名即将截止");
  assert.equal(rows[1].when,"3 天后");
  assert.equal(personalAgenda(plans,[],"2026-12-05")[0].when,"今天");
  assert.deepEqual(personalAgenda([],[],"2026-12-02"),[]);
});

test("an amateur matches the actual age band, with breaks when next year's bands change", async () => {
  const get = age => request(app).get("/marathon/api/radar/field-guide").query({ gender:"女", distance:"full", category:"age", age, target:"3:03:00" });
  const seasons = (await get(52)).body.editions;
  const over50 = seasons.find(e=>e.id==="xiamen-2026");
  assert.equal(seasons.find(e=>e.id==="xiamen-2027").groups[0].reference,null);
  assert.equal(over50.groups.length,1);
  assert.equal(over50.groups[0].reference.clock,"3:02:26");
  assert.equal(over50.groups[0].gapSeconds,-34);
  const over30 = (await get(32)).body.editions.find(e=>e.id==="xiamen-2027");
  assert.equal(over30.groups[0].reference,null);
  assert.equal(over30.groups[0].scope,"大众 30–34 岁");
  assert.equal((await get("2.5")).status,400);
});
