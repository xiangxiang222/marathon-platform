'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const origin = process.env.RACE_ARCHIVE_ORIGIN || 'http://127.0.0.1:5187';
const out = process.env.RACE_ARCHIVE_CATEGORY_OUT || path.join(__dirname, '../design/previews/race-archive-category-20261114');
const executablePath = process.env.RACE_ARCHIVE_CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find(file => fs.existsSync(file));
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#be2543"/></svg>';
const report = { checks: [], errors: [], views: [] };
let browser;

async function main() {
  fs.mkdirSync(out, { recursive: true });
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(origin).origin ? route.continue() :
      route.request().resourceType() === 'image' ? route.fulfill({ contentType: 'image/svg+xml', body: image }) : route.abort());
    await page.goto(origin + '/marathon/race-catalog/beijing');
    const tabs = page.getByRole('navigation', { name: '赛事栏目' });
    const switchTab = name => tabs.getByRole('button', { name, exact: true }).click();
    await tabs.waitFor();
    for (const label of ['概况', '参赛', '赛道', '成绩', '图鉴', '动态']) {
      await switchTab(label);
      assert.equal(await page.locator('.main-tabs button[aria-selected=true]').innerText(), label);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        tiny: [...document.querySelectorAll('.event-shell *')].filter(element => element.getBoundingClientRect().width &&
          [...element.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()) &&
          parseFloat(getComputedStyle(element).fontSize) < 12).map(element => element.className)
      }));
      assert.ok(metrics.scrollWidth <= width, label + ': no horizontal overflow');
      assert.deepEqual(metrics.tiny, [], label + ': text remains at least 12px');
      if (label === '赛道') {
        assert.equal(await page.locator('.page-content a.official-resource').count(), 0);
        assert.equal(await page.locator('.route-photo-group img[src$="-course.png"]').count(), 0);
      }
      if (label === '图鉴') assert.equal(await page.locator('.collection-year a.official-resource').count(), 0);
      if (width !== 1440 || label === '概况') {
        const file = 'web-' + label + '-' + width + '.png';
        await page.screenshot({ path: path.join(out, file), fullPage: true });
        report.views.push(file);
      }
    }
    await switchTab('成绩');
    await page.getByLabel('选择成绩年份').selectOption('2023');
    assert.match(await page.locator('.champion-grid').innerText(), /02:07:41/);
    await switchTab('参赛');
    await page.getByLabel('选择参赛年份').selectOption('2025');
    assert.ok(await page.getByRole('heading', { name: '2025 报名安排', exact: true }).isVisible());
    await switchTab('成绩');
    assert.equal(await page.getByLabel('选择成绩年份').inputValue(), '2023');
    report.checks.push('Six categories fit at ' + width + 'px, selected years stay independent, and media stays inline');
    await context.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
}

main().catch(error => { report.error = error.stack; process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});
