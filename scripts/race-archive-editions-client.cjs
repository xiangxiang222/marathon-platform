'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const origin = (process.env.RACE_ARCHIVE_ORIGIN || 'http://127.0.0.1:5187') + '/marathon';
const chrome = process.env.RACE_ARCHIVE_CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/chromium'].find(file => fs.existsSync(file));

async function get(path) {
  const response = await fetch(origin + '/api/race-catalog' + path);
  assert.ok(response.ok, path + ' public API ' + response.status);
  return response.json();
}
async function links(locator, urls) {
  const actual = await locator.evaluateAll(elements => elements.map(element => element.href));
  for (const url of urls) assert.ok(actual.includes(url), 'missing ' + url);
}
async function images(locator, edition, category) {
  const expected = [...new Set(edition.officialResources.filter(item => item.category === category && item.inlineImage === true).map(item => item.url))];
  const actual = await locator.evaluateAll(elements => elements.map(element => element.getAttribute('src')));
  for (const url of expected) assert.equal(actual.filter(src => src === url).length, 1, 'expected inline image: ' + url);
  return actual;
}
async function checkEntryControls(page) {
  const switcher = page.getByRole('navigation', { name: '参赛资料' });
  const geometry = await switcher.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const year = document.querySelector('[aria-label="选择参赛年份"]').getBoundingClientRect();
    const heading = document.querySelector('.entry-heading').getBoundingClientRect();
    const buttons = [...element.querySelectorAll('button')].map(button => button.getBoundingClientRect());
    return {
      left: rect.left, right: rect.right, top: rect.top, headingBottom: heading.bottom,
      fits: element.scrollWidth <= element.clientWidth && buttons.every(button => button.left >= rect.left && button.right <= rect.right && button.height >= 44),
      equal: Math.abs(buttons[0].width - buttons[1].width) < 1,
      yearFits: year.left >= heading.left && year.right <= heading.right && year.height >= 44,
      viewport: document.documentElement.clientWidth
    };
  });
  assert.ok(geometry.fits && geometry.left >= 0 && geometry.right <= geometry.viewport, 'Entry controls fit on screen without scrolling');
  assert.ok(geometry.equal && geometry.yearFits && geometry.top - geometry.headingBottom < 24, 'Both controls sit directly below the year header on one row');
}
async function run() {
  const browser = await chromium.launch(chrome ? { executablePath: chrome, headless: true } : { headless: true });
  const errors = [], views = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(origin).origin ? route.continue() :
      route.request().resourceType() === 'image' ? route.fulfill({ contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#be2543"/></svg>' }) : route.abort());
    const catalog = await get('');
    for (const race of catalog.races) {
      const { archive } = await get('/' + race.id);
      await page.goto(origin + '/race-catalog/' + race.id);
      const tabs = page.getByRole('navigation', { name: '赛事栏目' });
      await tabs.waitFor();
      assert.equal(await page.getByText(/逐届资料与缺项|资料来源与核验|收录说明与待补充/).count(), 0);
      for (const [tab, label, selector] of [['entry','参赛','选择参赛年份'],['results','成绩','选择成绩年份'],['gallery','图鉴','选择图鉴年份'],['updates','动态','选择故事年份']]) {
        await tabs.getByRole('button', { name: label, exact: true }).click();
        if (tab === 'entry') {
          await checkEntryControls(page);
          await page.setViewportSize({ width: 320, height: 900 });
          await checkEntryControls(page);
          await page.setViewportSize({ width: 390, height: 900 });
        }
        for (const edition of archive.editions) {
          await page.getByLabel(selector).selectOption(String(edition.year));
          const resources = category => edition.officialResources.filter(item => item.category === category).map(item => item.url);
          if (tab === 'entry') {
            await page.getByRole('button', { name: '报名与中签', exact: true }).click();
            assert.ok(await page.getByRole('heading', { name: edition.year + ' 报名安排', exact: true }).isVisible());
            if (edition.registration.opens) assert.ok((await page.locator('.entry-overview').first().innerText()).includes(edition.registration.opens));
            await page.getByRole('button', { name: '参赛指南', exact: true }).click();
            await links(page.locator('.section a.official-resource'), resources('guide'));
          } else if (tab === 'results') {
            assert.equal(await page.locator('.champion,.result-row').count(), edition.results.length);
            await links(page.locator('.section a.official-resource'), resources('results'));
            if (!edition.results.length && !edition.coverage.upcoming && resources('results').length) {
              assert.ok(await page.getByRole('heading', { name: '可通过下方链接查询本届成绩', exact: true }).isVisible());
            }
            const displayed = await page.locator('.champion,.result-row').allTextContents();
            for (const row of edition.results) assert.ok(displayed.some(text => text.includes(row.athlete) && (!row.timing || text.includes(row.timing))));
          } else if (tab === 'gallery') {
            for (const [name, category] of [['参赛服', 'shirt'], ['奖牌', 'medal'], ['参赛包', 'race-kit'], ['完赛包', 'finish-kit']]) {
              await page.getByRole('button', { name, exact: true }).click();
              await images(page.locator('.collection-year .gallery-picture img'), edition, category);
              assert.equal(await page.locator('.collection-year a.official-resource').count(), 0);
              const displayed = await page.locator('.collection-head b').allTextContents();
              assert.ok(displayed.every(year => year === String(edition.year)));
            }
          } else {
            assert.ok((await page.locator('.story-card .text small').allTextContents()).every(text => text.includes(String(edition.year))));
          }
        }
      }
      await tabs.getByRole('button', { name: '赛道', exact: true }).click();
      for (const edition of archive.editions) {
        await page.getByLabel('选择赛道年份').selectOption(String(edition.year));
        assert.ok(await page.getByRole('heading', { name: edition.year + ' 年赛道图', exact: true }).isVisible());
        const displayed = await images(page.locator('.route-photo-group img'), edition, 'route-map');
        assert.ok(displayed.every(src => !/-course\.png(?:$|[?#])/.test(src)));
        assert.equal(await page.locator('.page-content a.official-resource').count(), 0);
      }
      views.push({ id: race.id, years: archive.editions.map(item => item.year) });
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ races: views.length, editions: views.reduce((n, race) => n + race.years.length, 0), states: 5 * views.reduce((n, race) => n + race.years.length, 0), errors }, null, 2));
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
