'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

test('read both short Beijing features inline and open the Beijing pacer roster', async t => {
  let origin = process.env.RACE_ARCHIVE_ORIGIN;
  if (!origin) {
    assert.equal(process.env.NODE_ENV, 'test', 'Run with --require ./server/test/setup-env.js');
    const { app } = require('../server/src/index');
    const server = await new Promise(resolve => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });
    t.after(() => new Promise(resolve => server.close(resolve)));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const executablePath = process.env.CHROME_PATH || [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
    '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  ].find(file => fs.existsSync(file));
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 960 } });
    try {
      await page.goto(origin + '/marathon/race-catalog/beijing');
      const features = page.locator('#beijing-features-title').locator('..');
      await features.waitFor();
      const city = features.getByRole('button', { name: /从天安门跑进双奥地标/ });
      await city.click();
      await page.locator('dialog[open]').waitFor();
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      for (const [title, expected, sources] of [
        ['从专业邀请到大众全马', /1998 年北马向大众开放/, 3],
        ['和官方配速员一起跑', /80 位官方配速员/, 2]
      ]) {
        const article = features.locator('.feature-story').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
        assert.equal(await article.count(), 1, title + ' is an inline heading');
        assert.equal(await article.getByRole('button', { name: title }).count(), 0);
        assert.match(await article.locator('p').first().innerText(), expected);
        const references = article.locator('details');
        assert.equal(await references.count(), 1);
        assert.equal(await references.getAttribute('open'), null);
        await references.locator('summary').click();
        const links = references.getByRole('link');
        assert.ok(await links.count() >= sources);
        for (const link of await links.all()) assert.match(await link.getAttribute('href'), /^https?:\/\//);
        assert.match(await references.innerText(), /20\d{2}-\d{2}-\d{2}/);
        await references.locator('summary').click();
        assert.equal(await page.locator('dialog[open]').count(), 0);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const out = process.env.BEIJING_INLINE_SCREENSHOTS;
      if (out) {
        fs.mkdirSync(out, { recursive: true });
        const start = width === 390 ? features.locator('.inline-feature').first() : features;
        await start.evaluate(element => {
          const tabs = document.querySelector('.main-tabs').getBoundingClientRect();
          window.scrollBy({ top: element.getBoundingClientRect().top - Math.max(60, tabs.bottom + 16), behavior: 'instant' });
        });
        await page.screenshot({ path: path.join(out, 'web-' + width + '.png') });
      }
      const roster = features.getByRole('link', { name: '查看 2026 北马官兔名单' });
      await roster.click();
      await page.waitForURL(url => url.pathname.endsWith('/news') && url.searchParams.get('raceId') === '1000452015' && url.searchParams.get('tab') === 'pacer');
      await page.waitForFunction(() => document.querySelector('#pacer-race')?.value === '1000452015');
      assert.match(await page.locator('#pacer-race option:checked').innerText(), /北京马拉松/);
      await page.getByRole('heading', { name: '马自强', exact: true }).waitFor();
      await page.goBack();
      await city.waitFor();
    } finally {
      await page.close();
    }
  }
});
