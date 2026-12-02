const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright-core');

test('the race-home edition opens a particular race, report and athlete at three widths', async t => {
  let origin = process.env.HOME_EDITION_ORIGIN;
  if (!origin) {
    assert.equal(process.env.NODE_ENV, 'test', 'Run with --require ./server/test/setup-env.js');
    const {app} = require('../server/src/index');
    // Isolated, date-relative news keeps all three detail journeys testable between race seasons.
    const db = require('../server/src/db').getDb();
    const day = new Date().toISOString().slice(0,10);
    db.prepare('INSERT INTO races(id,name,city,province,distances,race_date,deadline,place) VALUES(?,?,?,?,?,?,?,?)')
      .run('home-feature-fixture','海岸半程验收赛事','厦门','福建','half',day,'','海岸');
    db.prepare('INSERT INTO news(race_id,title,body,source,url,published_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .run('home-feature-fixture','海岸半程起点交通安排','选手从起点东侧入口检录。','测试编辑','https://example.org/start-access',day,day,day);
    const server = await new Promise(resolve => {
      const handle = app.listen(0, '127.0.0.1', () => resolve(handle));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
  t.after(() => browser.close());
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({viewport:{width, height:width === 1440 ? 960 : width === 390 ? 844 : 780}});
    try {
      await page.goto(origin + '/marathon/');
      const home = page.locator('.home-page');
      await home.waitFor();
      if (width === 1440) assert.ok((await home.boundingBox()).width >= 1000, 'desktop uses a magazine spread');
      const edition = page.locator('.home-edition');
      await edition.waitFor();
      const cover = edition.locator('.edition-cover');
      const brief = edition.locator('.edition-news');
      const runner = edition.locator('.edition-athlete');
      await runner.waitFor();
      await page.locator('.home-catalog .catalog-race').first().waitFor();
      assert.equal(await edition.getByRole('link').count(), 3);
      await cover.locator('img').evaluate(img => img.decode());
      assert.ok(await cover.locator('img').evaluate(img => img.naturalWidth > 0));
      assert.match(await runner.innerText(), /\d:\d{2}:\d{2}/);
      const headline = brief.locator('h3');
      if ((await headline.innerText()).includes('四个出口临时关闭')) {
        assert.ok(await headline.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'the Shenzhen station closures are completely visible');
      }
      const coverBox = await cover.boundingBox(), briefBox = await brief.boundingBox();
      if (width === 1440) {
        assert.ok(briefBox.x >= coverBox.x + coverBox.width - 1);
        assert.ok((await page.locator('.home-results').boundingBox()).y < 940);
      } else {
        assert.ok(briefBox.y >= coverBox.y + coverBox.height - 1);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.HOME_EDITION_SCREENSHOTS) {
        const out = process.env.HOME_EDITION_SCREENSHOTS;
        fs.mkdirSync(out, {recursive:true});
        await page.screenshot({path:path.join(out, 'web-' + width + '.png')});
      }
      for (const [card, pattern] of [
        [cover, /\/marathon\/(?:race-catalog|races)\/[^/?#]+/],
        [brief, /\/marathon\/news\/(?:articles\/)?[^/?#]+/],
        [runner, /\/marathon\/news\/profiles\/[^/?#]+/]
      ]) {
        const href = await card.getAttribute('href');
        const title = await card.getByRole('heading').innerText();
        assert.match(href, pattern);
        await card.click();
        await page.waitForURL(url => url.pathname === new URL(href,origin).pathname);
        await page.getByRole('heading').filter({hasText:title}).first().waitFor();
        await page.goBack();
        await edition.waitFor();
      }
      const search = page.getByRole('textbox', {name:'搜索赛事名称或城市'});
      await search.fill('朝阳');
      await page.getByRole('heading',{name:'搜索结果'}).waitFor();
      assert.equal(await edition.count(),0);
      await page.locator('.race-card').filter({hasText:'朝阳'}).first().waitFor();
      await search.fill('');
      await edition.waitFor();
      if (width === 390) {
        await page.route('**/api/home/edition', route => route.fulfill({json:{cover:null,news:null,athlete:null}}));
        await page.reload();
        await page.locator('.catalog-race').first().waitFor();
        assert.equal(await edition.count(),0, 'empty editorial slots leave the archive and list accessible');
        await page.unroute('**/api/home/edition');
        await page.route('**/images/home-edition/*.webp', route => route.abort());
        await page.reload();
        await cover.waitFor();
        await page.waitForFunction(() => !document.querySelector('.edition-cover img'));
        assert.ok((await cover.innerText()).trim(), 'the race title remains legible if its illustration fails');
      }
    } finally { await page.close(); }
  }
});
