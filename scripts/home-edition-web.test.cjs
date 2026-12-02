const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright-core');

test('the race-home edition opens the race, report and both profile directories at three widths', async t => {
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
      const directories = edition.locator('.profile-directory');
      await directories.first().waitFor();
      await page.locator('.home-catalog .catalog-race').first().waitFor();
      assert.equal(await edition.getByRole('link').count(), 4);
      await cover.locator('img').evaluate(img => img.decode());
      assert.ok(await cover.locator('img').evaluate(img => img.naturalWidth > 0));
      assert.deepEqual(await directories.getByRole('heading').allTextContents(), ['中国马拉松运动员档案','官兔档案']);
      const headline = brief.locator('h3');
      if ((await headline.innerText()).includes('四个出口临时关闭')) {
        assert.ok(await headline.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'the Shenzhen station closures are completely visible');
      }
      const coverBox = await cover.boundingBox(), briefBox = await brief.boundingBox();
      if (width === 1440) {
        assert.ok(briefBox.x >= coverBox.x + coverBox.width - 1);
        assert.ok(await page.locator('.race-finder').isVisible());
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
        [brief, /\/marathon\/news\/(?:articles\/)?[^/?#]+/]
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
      for (const tab of ['athlete','pacer']) {
        const href = '/marathon/news?tab=' + tab;
        await directories.locator('img').first().evaluate(img => img.decode());
        await edition.locator('a[href="' + href + '"]').click();
        await page.waitForURL(origin + href);
        await page.locator('.journal-page[data-tab="' + tab + '"] .person-row').first().waitFor();
        await page.goBack();
      }
      const search = page.getByRole('searchbox', {name:'搜索赛事名称或城市'});
      await search.fill('朝阳');
      await search.press('Enter');
      await page.getByRole('heading',{name:'搜索结果'}).waitFor();
      assert.equal(await edition.count(),0);
      await page.locator('.race-card').filter({hasText:'朝阳'}).first().waitFor();
      await page.getByRole('button', {name: '返回首页'}).click();
      await edition.waitFor();
      if (width === 390) {
        await page.route('**/api/home/edition', route => route.fulfill({json:{cover:null,news:null,athlete:null}}));
        await page.reload();
        await page.locator('.catalog-race').first().waitFor();
        assert.equal(await directories.count(),2, 'both destinations remain available without a cover or report');
        assert.equal(await cover.count(),0);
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

test('same-day editions let runners choose a city, swipe and return to its own report', async t => {
  let origin = process.env.HOME_EDITION_ORIGIN;
  if (!origin) {
    assert.equal(process.env.NODE_ENV, 'test');
    const {app} = require('../server/src/index');
    const server = await new Promise(resolve => {
      const handle = app.listen(0, '127.0.0.1', () => resolve(handle));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
  t.after(() => browser.close());
  const cities = [
    ['shenzhen', '深圳', 'caa-1000454026', 1],
    ['shanghai', '上海', 'caa-1000479094', 2]
  ].map(([cityKey, city, raceId, id]) => ({
    kind:'race', cityKey, city, archiveId:cityKey, title:'2026' + city + '马拉松',
    edition:'2026', date:'2026-12-06', distances:['full'], raceId,
    news:{id,city,title:city + '比赛日出行提示',date:'2026-12-02'}
  }));
  for (const width of [320,1440]) {
    const page = await browser.newPage({viewport:{width,height:900}, isMobile:width===320, hasTouch:width===320});
    try {
      let covers = cities;
      await page.route('**/api/home/edition', route => route.fulfill({json:{covers, cover:covers[0],news:covers[0].news}}));
      await page.goto(origin + '/marathon/');
      const cover = page.locator('.edition-cover'), report = page.locator('.edition-news');
      await cover.waitFor();
      const choose = page.getByRole('group',{name:'同日赛事封面'});
      const sh = choose.getByRole('button',{name:'上海马拉松',exact:true});
      assert.equal(await choose.getByRole('button').count(),2);
      const layout = await cover.evaluate(el => {
        const styles = getComputedStyle(el);
        const search = document.querySelector('.home-search');
        const button = search.querySelector('button');
        return {
          coverRadius: parseFloat(styles.borderTopLeftRadius),
          clipped: styles.overflow === 'hidden',
          buttonInset: search.getBoundingClientRect().right - button.getBoundingClientRect().right
        };
      });
      assert.ok(layout.coverRadius >= 20 && layout.clipped, 'the city artwork is clipped by its soft frame');
      assert.ok(layout.buttonInset >= 3, 'the search action sits inside the capsule');
      await choose.getByRole('button').first().focus();
      await page.keyboard.press('Tab');
      assert.ok(await sh.evaluate(el => el.matches(':focus-visible')));
      await page.keyboard.press('Enter');
      assert.equal(await sh.getAttribute('aria-pressed'),'true');
      assert.equal(await cover.locator('h2').innerText(),'上海马拉松');
      assert.match(await page.locator('.destination-photo').getAttribute('src'),/shanghai-harbor\.webp$/);
      assert.ok((await page.locator('.hero-city').innerText()).includes('上海'));
      assert.match(await cover.locator('img').getAttribute('src'),/shanghai\.webp$/);
      assert.match(await cover.getAttribute('href'),/races\/caa-1000479094$/);
      assert.equal(await report.locator('h3').innerText(),'上海比赛日出行提示');
      assert.match(await report.getAttribute('href'),/news\/2$/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (const [card, destination] of [[report,'**/news/2'],[cover,'**/races/caa-1000479094']]) {
        await card.click();
        await page.waitForURL(destination);
        await page.goBack();
        await cover.waitFor();
        assert.equal(await cover.locator('h2').innerText(),'上海马拉松');
      }
      if (width === 320) {
        await cover.scrollIntoViewIfNeeded();
        const box = await cover.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const point = {x:box.x+40,y:box.y+100};
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        for (const step of [20,45,75,110]) {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,x:point.x+step}]});
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.getByRole('heading',{name:'深圳马拉松',exact:true}).first().waitFor();
        assert.equal(await cover.locator('h2').innerText(),'深圳马拉松');
        assert.match(await page.locator('.destination-photo').getAttribute('src'),/shenzhen-harbor\.webp$/);
        assert.match(await page.locator('.hero-city').innerText(),/深圳湾公园/);
        assert.equal(await report.locator('h3').innerText(),'深圳比赛日出行提示');
      }
      covers = [cities[0],{...cities[1],news:null}];
      await page.reload();
      await sh.click();
      assert.equal(await report.count(),0,'a cover without a report never borrows the other city’s report');
      covers = [cities[0]];
      await page.reload();
      await cover.waitFor();
      assert.equal(await choose.count(),0);
      assert.equal(await cover.locator('h2').innerText(),'深圳马拉松');
    } finally { await page.close(); }
  }
});

test('destination finder intersects the chosen keyword, month and distance and supports back', async t => {
  let origin = process.env.HOME_EDITION_ORIGIN;
  if (!origin) {
    assert.equal(process.env.NODE_ENV, 'test');
    const {app} = require('../server/src/index');
    const server = await new Promise(resolve => {
      const handle = app.listen(0, '127.0.0.1', () => resolve(handle));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(origin + '/marathon/');
  await page.locator('.destination-hero').waitFor({timeout:3000});
  await page.locator('.finder-keyword').fill('深圳');
  await page.locator('.finder-month').selectOption('2026-12');
  await page.locator('.finder-project').selectOption('full');
  const request = page.waitForRequest(req => {
    const url = new URL(req.url());
    return url.pathname.endsWith('/api/races') && ['finder','q','month','distance','status'].every((key,i) => url.searchParams.get(key) === ['1','深圳','2026-12','full','all'][i]);
  });
  await page.locator('.finder-submit').click();
  await request;
  await page.getByRole('heading',{name:'搜索结果'}).waitFor();
  assert.match(await page.locator('.finder-summary').innerText(),/2026年12月/);
  await page.reload();
  assert.equal(await page.locator('.finder-project').inputValue(),'full');
  await page.locator('.results-back').click();
  await page.locator('.home-shortcuts').waitFor();
  assert.equal(await page.locator('.finder-keyword').inputValue(),'');
  await page.goBack();
  await page.getByRole('heading',{name:'搜索结果'}).waitFor();
  assert.equal(await page.locator('.finder-month').inputValue(),'2026-12');
});
