const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { app } = require("../server/src/index");
const { getDb } = require("../server/src/db");

// start with --require ./server/test/setup-env.js, which allocates an isolated database
test("public prize lookup and a runner's next actions work through the product navigation", async context => {
  assert.equal(process.env.NODE_ENV, "test");
  const db = getDb();
  const day = new Date(Date.now() + 4 * 86400000).toISOString().slice(0,10);
  const raceId = "personal-ui-review-race";
  db.prepare("INSERT INTO races(id,name,city,province,distances,race_date,deadline,place) VALUES(?,?,?,?,?,?,?,?)")
    .run(raceId,"验收跑者的下一场","厦门","福建","full",day,"","");
  const token = "isolated-personal-workflow";
  const athlete = db.prepare("INSERT INTO users(nickname,token,created_at) VALUES(?,?,?)").run("晨跑手记",token,day);
  db.prepare("INSERT INTO plans(user_id,race_id,status,updated_at) VALUES(?,?,?,?)").run(athlete.lastInsertRowid,raceId,"已领物",day);
  const server = await new Promise(resolve => { const handle=app.listen(0,"127.0.0.1",()=>resolve(handle)); });
  context.after(() => new Promise(resolve => server.close(resolve)));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless:true });
  context.after(() => browser.close());
  const base = "http://127.0.0.1:" + server.address().port + "/marathon";
  for (const width of [320,390,1440]) {
    const page = await browser.newPage({ viewport:{width,height:900} });
    await page.goto(base+"/radar");
    await page.getByRole("button",{name:"女子",exact:true}).click();
    await page.locator(".guide-category select").selectOption("age");
    await page.getByLabel("该届年龄").fill("52");
    await page.getByLabel("我的目标成绩",{exact:false}).fill("3:03:00");
    await page.getByRole("button",{name:"对照成绩"}).click();
    const xiamen = page.getByRole("button",{name:/01.11.*2026.*厦门马拉松/});
    if ((await xiamen.getAttribute("aria-expanded")) !== "true") await xiamen.click();
    await page.getByText("目标比当届末位慢 34 秒",{exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if (width>900) assert.ok((await page.locator(".prize-guide").boundingBox()).width >= 700);
    await page.goto(base+"/mine");
    await page.getByRole("link",{name:"选比赛"}).click();
    await page.waitForURL("**/calendar");
    await page.evaluate(t=>{localStorage.setItem("marathon_token",t);localStorage.setItem("marathon_name","晨跑手记");},token);
    await page.goto(base+"/mine");
    await page.locator(".agenda-list").getByRole("link",{name:/验收跑者的下一场/}).click();
    await page.waitForURL("**/races/"+raceId);
    await page.goto(base+"/mine");
    await page.getByRole("link",{name:"记跑步"}).click();
    await page.getByRole("heading",{name:"记录一次跑步",exact:true}).waitFor();
    await page.close();
  }
});
