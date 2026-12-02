const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

test('race home keeps one route per shortcut, plus clubs in the dock and athletes in news', async t => {
  let origin = process.env.HOME_NAV_ORIGIN;
  if (!origin) {
    assert.equal(process.env.NODE_ENV, 'test', 'Run with --require ./server/test/setup-env.js');
    const { app } = require('../server/src/index');
    const server = await new Promise(resolve => {
      const handle = app.listen(0, '127.0.0.1', () => resolve(handle));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 } });
    try {
      const apiCalls = [];
      page.on('request', request => apiCalls.push(new URL(request.url())));
      await page.goto(origin + '/marathon/');
      const shortcuts = page.getByRole('navigation', { name: '常用功能' });
      await shortcuts.waitFor();
      assert.deepEqual(await shortcuts.getByRole('link').allTextContents(), ['赛事日历', '拿奖雷达', '跑圈资讯']);
      const equalWidths = await shortcuts.evaluate(nav => [...nav.querySelectorAll('a')].every(
        link => Math.abs(link.getBoundingClientRect().width - nav.clientWidth / 3) <= 1
      ));
      assert.ok(equalWidths, 'the three shortcuts evenly fill one row');
      for (const link of await shortcuts.getByRole('link').all()) {
        const plate = link.locator('img');
        assert.equal(await plate.count(), 1);
        await plate.evaluate(image => image.decode());
        const image = await plate.boundingBox(), target = await link.boundingBox();
        assert.ok(image.width >= 48 && image.height >= 40, 'illustrations remain legible on a phone');
        assert.ok(target.height >= 70, 'the whole index entry is tappable');
      }
      assert.match(await page.locator('.home-brand-row').innerText(), /\d+月\d+日 星期[日一二三四五六]/);
      assert.equal(await page.locator('.home-brand-row a, .home-brand-row button').count(), 0);
      assert.equal(await page.getByText(/^(近期赛历|跑圈新鲜事|见证中国速度)$/).count(), 0);
      for (const suffix of ['/calendar', '/radar', '/news', '/clubs']) {
        assert.equal(await page.locator('a[href="/marathon' + suffix + '"]').count(), 1, 'one navigation link to ' + suffix);
      }
      for (const apiPath of ['/races', '/reminders']) {
        assert.ok(apiCalls.some(url => url.pathname === '/marathon/api' + apiPath && url.searchParams.get('scope') === 'public'));
      }
      const cards = page.locator('.home-catalog .catalog-race');
      await cards.first().waitFor();
      assert.equal(await cards.count(), 3);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const out = process.env.HOME_NAV_SCREENSHOTS;
      if (out) {
        fs.mkdirSync(out, { recursive: true });
        await page.screenshot({ path: path.join(out, 'web-' + width + '.png') });
      }
      for (const [label, target] of [['赛事日历', '/calendar'], ['拿奖雷达', '/radar'], ['跑圈资讯', '/news']]) {
        await shortcuts.getByRole('link', { name: label, exact: true }).click();
        await page.waitForURL('**/marathon' + target);
        if (target === '/news') {
          await page.getByRole('navigation', { name: '资讯栏目' }).getByRole('link', { name: '运动员', exact: true }).click();
          await page.locator('.person-row').first().waitFor();
          await page.goBack();
        }
        await page.goBack();
        await shortcuts.waitFor();
      }
      await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '跑团', exact: true }).click();
      await page.waitForURL('**/marathon/clubs');
      await page.goBack();
      await cards.first().click();
      await page.waitForURL('**/race-catalog/*');
      await page.goBack();
      await page.getByRole('searchbox', { name: '搜索赛事名称或城市' }).fill('朝阳');
      await page.getByRole('button', {name:'查找赛事'}).click();
      await page.getByRole('heading', { name: '搜索结果' }).waitFor();
      await page.locator('.home-results .race-card').filter({ hasText: '朝阳' }).first().waitFor();
      assert.ok(apiCalls.some(url => url.pathname === '/marathon/api/races' && url.searchParams.get('q') === '朝阳' && url.searchParams.get('scope') === 'public'));
      assert.equal(await shortcuts.count(), 0);
    } finally {
      await page.close();
    }
  }
});
