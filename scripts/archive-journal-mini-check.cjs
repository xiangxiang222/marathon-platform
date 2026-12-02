'use strict';

// Run against a compiled project in WeChat DevTools with the local archive API configured.
// cli auto --project <project> --auto-port 14985 --trust-project
// NODE_PATH=<directory containing miniprogram-automator> node scripts/archive-journal-mini-check.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const automator = require('miniprogram-automator');
const { races } = require('../shared/race-catalog.json');

const output = path.resolve(process.env.ARCHIVE_MINI_OUTPUT || 'design/previews/race-journal-20261202/mini');
const endpoint = process.env.WECHAT_AUTOMATION_URL || 'ws://127.0.0.1:14985';
const sampleIds = new Set(['beijing', 'wuxi']);
const tabs = ['overview', 'entry', 'route', 'results', 'gallery', 'updates'];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function enter(mini, race) {
  if (!sampleIds.has(race.id)) return mini.reLaunch('/pages/race-archive/race-archive?id=' + race.id);
  const catalog = await mini.reLaunch('/pages/race-catalog/race-catalog?q=' + encodeURIComponent(race.city));
  await catalog.waitFor('.archive-directory-card');
  const cards = await catalog.$$('.archive-directory-card');
  for (const card of cards) {
    const url = await card.attribute('url');
    if (url.includes('id=' + race.id + '&') || url.endsWith('id=' + race.id)) {
      await card.tap();
      for (let tries = 0; tries < 35; tries++) {
        const page = await mini.currentPage();
        if (page.path === 'pages/race-archive/race-archive') return page;
        await sleep(140);
      }
      throw Error(race.name + ' 的目录卡片未打开档案');
    }
  }
  throw Error('目录未找到 ' + race.name);
}

async function readEvidence(page, selector) {
  await (await page.$(selector)).tap();
  await page.waitFor('.archive-reader');
  const sources = await page.$$('.archive-reader .archive-source');
  assert.ok(sources.length);
  const title = await sources[0].text();
  await (await page.$('.archive-reader-bar button')).tap();
  return title;
}

async function checkSample(page, race, tab, steps) {
  if (tab === 'entry') {
    assert.match(await (await page.$('.decision-rule')).text(), /20周岁/);
    const fee = await (await page.$('.decision-fee')).text();
    const payment = (await page.data('timeline')).find(step => step.label === '缴费');
    assert.ok(payment?.value);
    steps.push(race.name + ' 报名 · ' + fee + ' · ' + payment.value + ' · ' + await readEvidence(page, '.decision-panel .citation'));
  }
  if (tab === 'route') {
    const focus = await page.data('routeFocus');
    assert.ok(focus.focus && focus.analysis);
    steps.push(race.name + ' 重点赛段 · ' + focus.title + ' · ' + focus.analysis + ' · ' + await readEvidence(page, '.journal-route .citation'));
    const parts = await page.$$('.route-pill');
    const next = ((await page.data('routeStep')) + 1) % parts.length;
    await parts[next].tap();
    await sleep(200);
    assert.equal(await page.data('routeStep'), next);
  }
  if (tab === 'results') {
    await (await page.$('.switch-gender [data-gender="女子"]')).tap();
    await sleep(200);
    assert.equal(await page.data('chartGender'), '女子');
    const points = (await page.data('chartYears')).filter(point => point.time);
    assert.ok(points.length >= 2);
    if (race.id === 'wuxi') assert.ok(points.some(point => point.year === '2025'));
    const point = points[0];
    await (await page.$('.comparison-row[data-year="' + point.year + '"]')).tap();
    await sleep(250);
    assert.equal(await page.data('resultsYear'), point.year);
    steps.push(race.name + ' 历届女子同名次 · ' + points.map(p => p.year + ' ' + p.time).join(' / ') +
      ' · 查看 ' + point.athlete + ' · ' + await readEvidence(page, '.point-caption .citation'));
    const reported = await page.data('reported');
    if (reported.length) steps.push(race.name + ' 另表展示计时未注明的年份 · ' + reported.map(p => p.year).join(' / '));
  }
  if (tab === 'updates') assert.ok((await page.data('stories')).some(story => story.key.startsWith('news:')));
}

async function checkGuangzhouRevision(page, steps) {
  const revision = await page.data('revision');
  assert.equal(String(revision.previousYear), '2025');
  assert.match(await (await page.$('.revision')).text(), /2026/);
  assert.match(revision.before, /折返/);
  assert.match(revision.after, /取消.*折返/);
  const section = await page.$('.revision');
  const scroll = await page.$('.archive-scroll');
  const distance = (await section.offset()).top - (await scroll.offset()).top;
  await scroll.scrollTo(0, Math.max(0, (Number(await scroll.property('scrollTop')) || 0) + distance - 35));
  await sleep(250);
  const source = await readEvidence(page, '.revision .citation');
  steps.push('广州 2025/2026 赛道改版 · ' + revision.before + ' / ' + revision.after + ' · ' + source);
}

async function captureBeijingRecord(mini, page) {
  const scroll = await page.$('.archive-scroll');
  const record = await page.$('.archive-records');
  const current = Number(await scroll.property('scrollTop')) || 0;
  const distance = (await record.offset()).top - (await scroll.offset()).top;
  await scroll.scrollTo(0, Math.max(0, current + distance - 45));
  await sleep(320);
  assert.match(await record.text(), /02:03:10/);
  const details = path.resolve(process.env.ARCHIVE_MINI_DETAILS || 'docs/editorial/race-journal-20261202/details');
  fs.mkdirSync(details, { recursive: true });
  await mini.screenshot({ path: path.join(details, 'beijing-record-mini.png') });
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const mini = await automator.connect({ wsEndpoint: endpoint });
  const cities = [], steps = [];
  try {
    const { windowWidth, windowHeight, pixelRatio } = await mini.systemInfo();
    for (const race of [...races].sort((a, b) => Number(sampleIds.has(b.id)) - Number(sampleIds.has(a.id)))) {
      const page = await enter(mini, race);
      await page.waitFor('.archive-title');
      assert.equal(await page.data('race.id'), race.id);
      if (sampleIds.has(race.id)) steps.push(race.name + ' 从目录的城市搜索结果进入档案');
      await sleep(500);
      for (const tab of tabs) {
        if (tab !== 'overview') await (await page.$('.archive-tabs [data-id="' + tab + '"]')).tap();
        await sleep(220);
        assert.equal(await page.data('tab'), tab);
        await mini.screenshot({ path: path.join(output, race.id + '-' + tab + '.png') });
        if (sampleIds.has(race.id)) await checkSample(page, race, tab, steps);
        if (race.id === 'guangzhou' && tab === 'route') await checkGuangzhouRevision(page, steps);
        if (race.id === 'beijing' && tab === 'results') await captureBeijingRecord(mini, page);
      }
      cities.push({ id: race.id, name: race.name, views: tabs.length, years: await page.data('years') });
      console.log(race.name + ' · 六页通过');
    }
    const report = { kind: '微信开发者工具手机模拟器，真实本地 HTTP API 与原生页面', viewport: [windowWidth, windowHeight, pixelRatio], steps };
    fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(output, 'cities.json'), JSON.stringify(cities, null, 2) + '\n');
  } finally {
    await mini.disconnect();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
