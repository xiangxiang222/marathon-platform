'use strict';
/* Real local Express + Vue acceptance. Public archive JSON is read unchanged;
 * all registration rows, SQLite, media and output are disposable test data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(__dirname, '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'marathon-archives-runtime-'));
const OUT = process.env.RACE_ARCHIVE_OUT ? path.resolve(process.env.RACE_ARCHIVE_OUT) : path.join(ROOT, 'design/previews/race-archive-expansion-20261118');
const screenshots = process.env.RACE_ARCHIVE_SCREENSHOTS === '1';
const widths = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [320, 390, 1440];
assert.ok(widths.every(width => Number.isInteger(width) && width > 0), 'Expected browser viewport widths');
Object.assign(process.env, { NODE_ENV: 'test', BASE_PATH: '/marathon', PORT: '0', MARATHON_DB: path.join(temporary, 'app.sqlite'), MARATHON_MEDIA: path.join(temporary, 'media'), CONTENT_DATA_DIR: path.join(temporary, 'content'), ADMIN_TOKEN: 'disposable-race-archive-client' });
const exists = fs.existsSync;
fs.existsSync = file => path.resolve(String(file)) === path.join(ROOT, '.env') ? false : exists(file);
let app;
try { ({ app } = require('../server/src/index')); } finally { fs.existsSync = exists; }
const db = require('../server/src/db').getDb();
const report = { startedAt: new Date().toISOString(), isolation: 'Actual local Express API and Vue with versioned event archives; temporary registration rows/SQLite/media; .env hidden; external browser traffic isolated.', checks: [], views: [], errors: [], passed: false, limitations: ['Chromium viewports are not a WeChat or mobile device test.', '503 responses are injected only for the explicit failure/retry check.', 'Remote images are served by a browser fixture, other remote traffic is blocked, and local archive assets are served by Vite.'] };
const placeholderImage = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#be2543"/></svg>';
const inlineUrls = (edition, category) => [...new Set((edition.officialResources || []).filter(item => item.category === category && item.inlineImage === true).map(item => item.url))];
async function includesImages(locator, expected) {
  const actual = await locator.evaluateAll(images => images.map(image => image.getAttribute('src')));
  for (const url of expected) assert.equal(actual.filter(src => src === url).length, 1, 'Expected one inline image: ' + url);
  return actual;
}
let server, vite, browser;
async function check(name, run) { await run(); report.checks.push(name); }
async function snapshot(page, name, width) {
  const metrics = await page.evaluate(() => {
    const area = document.querySelector('.event-shell,.home-catalog,.archive-directory');
    const visible = element => { const box = element.getBoundingClientRect(), css = getComputedStyle(element); return box.width > 0 && box.height > 0 && css.display !== 'none' && css.visibility !== 'hidden'; };
    const text = area ? [...area.querySelectorAll('*')].filter(element => visible(element) && [...element.childNodes].some(node => node.nodeType === 3 && node.textContent.trim())) : [];
    return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, tinyText: text.filter(element => parseFloat(getComputedStyle(element).fontSize) < 11.9).map(element => ({ class: element.className, text: element.textContent.trim().slice(0, 35) })) };
  });
  assert.ok(metrics.scrollWidth <= width, name + ': horizontal overflow');
  assert.deepEqual(metrics.tinyText, [], name + ': fonts below 12px');
  const filename = name + '-' + width + '.png';
  if (screenshots) await page.screenshot({ path: path.join(OUT, filename), fullPage: true });
  const view = { name, ...metrics, ...(screenshots ? {screenshot:filename} : {}) };
  if (name.startsWith('home')) {
    const module = page.locator('.home-catalog');
    const moduleMetrics = await module.evaluate(element => {
      const box = element.getBoundingClientRect();
      const cards = [...element.querySelectorAll('.catalog-race')].map(card => { const rect = card.getBoundingClientRect(); return { left: rect.left, top: rect.top, right: rect.right, width: rect.width, height: rect.height }; });
      const images = [...element.querySelectorAll('.catalog-landmark img')].map(image => ({ src: image.getAttribute('src'), loaded: image.complete && image.naturalWidth > 0 }));
      return { width: box.width, height: box.height, cards, images };
    });
    for (const card of moduleMetrics.cards) {
      assert.ok(card.width >= 44 && card.height >= 44, name + ': archive card hit area');
      assert.ok(card.left >= 0 && card.right <= width, name + ': card stays inside viewport');
    }
    if (moduleMetrics.cards.length) {
      assert.equal(moduleMetrics.cards.length, 3);
      assert.ok(moduleMetrics.cards.every(card => Math.abs(card.top - moduleMetrics.cards[0].top) < 1), 'Three archive cards remain on one row');
      assert.equal(moduleMetrics.images.length, 3);
      assert.ok(moduleMetrics.images.every(image => image.loaded), 'All three local landmark icons load');
    }
    const moduleFilename = name + '-module-' + width + '.png';
    if (screenshots) await module.screenshot({ path: path.join(OUT, moduleFilename) });
    view.module = { ...moduleMetrics, ...(screenshots ? {screenshot:moduleFilename} : {}) };
  }
  report.views.push(view);
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const insert = db.prepare('INSERT INTO races(id,name,city,province,distances,race_date,deadline,place,kinds,meet) VALUES(?,?,?,?,?,?,?,?,?,?)');
  for (const [id, name, city] of [['beijing', '北京马拉松', '北京'], ['shanghai', '上海马拉松', '上海'], ['xiamen', '厦门马拉松', '厦门']]) {
    insert.run('archive-client-' + id, '2026' + name, city, city, 'full', '2026-11-01', '', city, 'road', 'offline');
  }
  insert.run('archive-client-beijing-2025', '2025北京马拉松', '北京', '北京', 'full', '2025-11-02', '', '北京', 'road', 'offline');
  insert.run('archive-client-half', '2026北京半程马拉松', '北京', '北京', 'half', '2026-11-01', '', '北京', 'road', 'offline');
  insert.run('archive-client-online', '2026北京马拉松', '北京', '北京', 'full', '2026-11-01', '', '北京', 'road', 'online');
  server = await new Promise(resolve => { const handle = app.listen(0, '127.0.0.1', () => resolve(handle)); });
  const apiOrigin = 'http://127.0.0.1:' + server.address().port;
  const read = async suffix => { const response = await fetch(apiOrigin + '/marathon/api' + suffix); assert.equal(response.status, 200, suffix); return response.json(); };
  const catalog = await read('/race-catalog');
  assert.deepEqual(catalog.races.map(race => race.id), require('../shared/race-catalog.json').races.map(race => race.id));
  const featured=(catalog.featuredIds||['beijing','shanghai','xiamen']).map(id=>catalog.races.find(race=>race.id===id)).filter(Boolean).slice(0,3);
  const archives = Object.fromEntries(await Promise.all(catalog.races.map(async race => [race.id, await read('/race-catalog/' + race.id)])));
  const { createServer } = await import(pathToFileURL(path.join(ROOT, 'web/node_modules/vite/dist/node/index.js')).href);
  vite = await createServer({ root: path.join(ROOT, 'web'), configFile: path.join(ROOT, 'web/vite.config.js'), cacheDir: path.join(temporary, 'vite-cache'), server: { host: '127.0.0.1', port: 0, proxy: { '/marathon/api': apiOrigin } } });
  await vite.listen();
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port;
  const executablePath = process.env.CHROME_PATH || process.env.CHROME_BIN || [path.join(process.env.PROGRAMFILES||'C:/Program Files','Google/Chrome/Application/chrome.exe'),path.join(process.env.LOCALAPPDATA||'','Google/Chrome/Application/chrome.exe'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(file => fs.existsSync(file));
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chrome' }), headless: true });
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => report.errors.push({ width, error: error.message }));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() :
      route.request().resourceType() === 'image' ? route.fulfill({ status: 200, contentType: 'image/svg+xml', body: placeholderImage }) : route.abort());
    await check('home archive cards and directory entry at ' + width, async () => {
      await page.goto(origin + '/marathon/', { waitUntil: 'networkidle' });
      await page.locator('.catalog-race').first().waitFor();
      assert.equal(await page.locator('.home-catalog .catalog-race').count(), 3);
      for (const race of featured) assert.ok((await page.locator('.home-catalog').innerText()).includes(race.name));
      await page.locator('.catalog-landmark img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
      for (const race of featured) {
        assert.equal(await page.locator('.home-catalog .catalog-race').filter({ has: page.getByRole('heading', { name: race.name, exact: true }) }).getAttribute('href'), '/marathon/race-catalog/' + race.id);
      }
      await snapshot(page, 'home', width);
      await page.locator('.home-catalog .catalog-race').first().click();
      await page.locator('.main-tabs').waitFor();
      assert.equal(new URL(page.url()).pathname, '/marathon/race-catalog/beijing');
      await page.goBack({ waitUntil: 'networkidle' });
      await page.locator('.home-catalog .catalog-race').first().waitFor();
      await page.getByLabel('搜索赛事名称或城市').fill('北京');
      await page.waitForFunction(() => !document.querySelector('.home-catalog'));
      await page.getByLabel('搜索赛事名称或城市').fill('');
      await page.locator('.home-catalog').waitFor();
      let unavailable = true;
      const homeFault = async route => unavailable ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '测试注入：首页档案暂时不可用' }) }) : route.fallback();
      await page.route('**/marathon/api/race-catalog', homeFault);
      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('.catalog-error').waitFor();
      assert.equal(await page.locator('.home-results .load-error').count(), 0, 'Archive failure is isolated from the race calendar');
      await snapshot(page, 'home-error', width);
      unavailable = false;
      await page.locator('.catalog-error').getByRole('button', { name: '重试', exact: true }).click();
      await page.locator('.home-catalog .catalog-race').first().waitFor();
      assert.equal(await page.locator('.home-catalog .catalog-race').count(), 3);
      await page.unroute('**/marathon/api/race-catalog', homeFault);
      await page.getByRole('link', { name: '全部档案 ›', exact: true }).click();
      await page.locator('.archive-directory-card').first().waitFor();
      assert.equal(await page.locator('.archive-directory-card').count(), catalog.races.length);
      const landmarks = page.locator('.archive-directory-card img');
      assert.equal(await landmarks.count(), catalog.races.length);
      await landmarks.evaluateAll(images => Promise.all(images.map(image => image.decode())));
      await snapshot(page, 'directory-all', width);
    });
    await check('independent certification filters and search at ' + width, async () => {
      await page.getByLabel('世界田联标牌').selectOption('白金标');
      await page.getByLabel('中国田协认证').selectOption('A类');
      const platinum=catalog.races.filter(race=>race.worldAthletics?.label==='白金标'&&race.caa?.label==='A类');
      await page.waitForFunction(count => document.querySelectorAll('.archive-directory-card').length === count,platinum.length);
      assert.ok(!(await page.locator('.archive-directory').innerText()).includes('北京马拉松'));
      await page.getByLabel('搜索赛事档案').fill('北马');
      await page.getByRole('button', { name: '搜索', exact: true }).click();
      await page.getByRole('heading', { name: '没有符合条件的档案' }).waitFor();
      await page.getByRole('button', { name: '清除筛选', exact: true }).click();
      await page.waitForFunction(count => document.querySelectorAll('.archive-directory-card').length === count,catalog.races.length);
      await page.getByLabel('世界田联标牌').selectOption('金标');
      await page.waitForFunction(count => document.querySelectorAll('.archive-directory-card').length === count,catalog.races.filter(race=>race.worldAthletics?.label==='金标').length);
      assert.match(await page.locator('.archive-directory').innerText(), /北京马拉松/);
      await snapshot(page, 'directory-filtered', width);
      await page.getByLabel('世界田联标牌').selectOption('');
    });
    for (const race of catalog.races) {
      const data = archives[race.id];
      await check(race.id + ' categories, annual facts and local year state at ' + width, async () => {
        await page.goto(origin + '/marathon/race-catalog/' + race.id, { waitUntil: 'networkidle' });
        await page.locator('.main-tabs').waitFor();
        assert.equal(await page.locator('.main-tabs button').count(), 6);
        assert.equal(await page.locator('.page-content select').count(), 0, 'Overview has no global year selector');
        if(await page.locator('.hero-photo').count())assert.ok(await page.locator('.hero-photo').evaluate(image => image.complete && image.naturalWidth > 0), 'Event cover loads');
        else assert.equal(await page.locator('.hero-city').innerText(),race.city,'Unknown city uses readable fallback without a missing asset');
        assert.equal(await page.locator('.archive-history li').count(),Math.min(5,data.archive.history?.length||0));
        if((data.archive.history?.length||0)>5){await page.locator('.history-section button[aria-expanded]').click();assert.equal(await page.locator('.archive-history li').count(),data.archive.history.length);}
        if(data.archive.profile?.positioning)assert.ok((await page.locator('.page-content').innerText()).includes(data.archive.profile.positioning));
        for (const [tab, label] of [['overview', '概况'], ['entry', '参赛'], ['route', '赛道'], ['results', '成绩'], ['gallery', '图鉴'], ['updates', '动态']]) {
          await page.locator('.main-tabs').getByRole('button', { name: label, exact: true }).click();
          assert.equal(new URL(page.url()).searchParams.get('tab'), tab);
          assert.equal(await page.locator('.main-tabs button[aria-selected=true]').innerText(), label);
          assert.equal(await page.getByText(/逐届资料与缺项|资料来源与核验|收录说明与待补充/).count(), 0);
          assert.equal(await page.getByText('复制原文链接', {exact:true}).count(), 0);
          await snapshot(page, race.id + '-' + tab, width);
        }
        for (const year of data.years) {
          const edition = data.archive.editions.find(item => String(item.year) === String(year));
          await page.getByRole('button', { name: '参赛', exact: true }).click();
          await page.getByLabel('选择参赛年份').selectOption(String(year));
          await page.getByRole('button', { name: '报名与中签', exact: true }).click();
          await page.getByRole('heading', { name: year + ' 报名安排', exact:true }).waitFor();
          const overview = await page.locator('.entry-summary').innerText();
          if (edition.date) assert.ok(overview.includes(edition.date), race.id + ' ' + year + ' race date');
          const quota = edition.registration.plannedQuota || edition.participation?.planned;
          if (quota) assert.ok(overview.includes(String(quota)), race.id + ' ' + year + ' planned capacity');
          if (await page.getByText('报名规则与数据说明', { exact: true }).count()) await page.getByText('报名规则与数据说明', { exact: true }).click();
          const registrationText = await page.locator('.page-content').innerText();
          for(const note of [].concat(data.archive.profile?.entryNotes||[]))assert.ok(registrationText.includes(note),race.id+' long-term entry notes');
          for(const project of edition.events||[]){assert.ok(registrationText.includes(project.project),race.id+' '+year+' project: '+project.project);if(project.plannedParticipants)assert.ok(registrationText.includes(String(project.plannedParticipants)),race.id+' '+year+' project scale: '+project.project);}
          for (const key of ['opens','closes','drawDate','fee','qualification','applicants','eligibleApplicants','lotteryPool','drawQuota','directQuota','lotteryRate']) {
            if (edition.registration[key]) assert.ok(registrationText.includes(String(edition.registration[key])), race.id + ' ' + key + ' in ' + year);
          }
          await page.getByRole('button', { name: '参赛指南', exact: true }).click();
          const guideText = await page.locator('.page-content').innerText();
          for(const tip of edition.logistics?.tips||[]){assert.ok(guideText.includes(tip.title));assert.ok(guideText.includes(tip.body));}
          for (const key of ['collection','transport','raceDay']) {
            const group = edition.logistics && edition.logistics[key] || {};
            for (const [field,value] of Object.entries(group)) if (field !== 'sourceIds' && value) assert.ok(guideText.includes(value), race.id + ' ' + year + ' guide: ' + field);
          }
          await page.getByRole('button', { name: '成绩', exact: true }).click();
          assert.equal(await page.locator('.archive-record').count(),data.archive.records?.length||0);
          await page.getByLabel('选择成绩年份').selectOption(String(year));
          assert.equal(await page.locator('.champion,.result-row').count(), edition.results.length);
          const resultText = await page.locator('.page-content').innerText();
          for(const record of data.archive.records||[]){assert.ok(resultText.includes(record.athlete));assert.ok(resultText.includes(record.time));}
          for (const result of edition.results) {
            assert.ok(resultText.includes(result.group), 'Preserve actual result groups');
            assert.ok(resultText.includes(result.athlete), 'Preserve athlete names');
            assert.ok(resultText.includes(result.time), 'Preserve verified times');
          }
          for (const key of ['planned','starters','finishers','finishRate']) if (edition.participation[key]) assert.ok(resultText.includes(edition.participation[key]), race.id + ' ' + year + ' participation: ' + key);
          await page.getByRole('button', { name: '赛道', exact: true }).click();
          await page.getByLabel('选择赛道年份').selectOption(String(year));
          const stages = String(edition.route.summary||'').split('→').map(value=>value.trim()).filter(Boolean);
          if(stages.length){
            const routeText=await page.locator('.road-order').innerText();
            for(const stage of stages)assert.ok(routeText.includes(stage),race.id+' '+year+' correct route');
          }
          const routeImages = await includesImages(page.locator('.route-photo-group img'), inlineUrls(edition, 'route-map'));
          assert.ok(routeImages.every(src => !/-course\.png(?:$|[?#])/.test(src)), 'Do not render editorial course schematics as official maps');
          assert.equal(await page.locator('.page-content a.official-resource').count(), 0, 'Keep image-only route assets out of outbound links');
        }
        await page.getByRole('button', { name: '成绩', exact: true }).click();
        const selectedYear = String(data.years.at(-1));
        await page.getByLabel('选择成绩年份').selectOption(selectedYear);
        await page.getByRole('button', { name: '参赛', exact: true }).click();
        await page.getByLabel('选择参赛年份').selectOption(String(data.years[0]));
        await page.getByRole('button', { name: '成绩', exact: true }).click();
        assert.equal(await page.getByLabel('选择成绩年份').inputValue(), selectedYear, 'Entry year does not change result year');
        await page.waitForFunction(year=>new URL(location.href).searchParams.get('year')===year,selectedYear);
        await page.getByRole('button', { name: '图鉴', exact: true }).click();
        assert.equal(await page.getByLabel('选择图鉴年份').inputValue(), '', 'Gallery defaults to all years');
        for (const category of ['参赛服','奖牌','参赛包','完赛包']) {
          await page.getByRole('button', { name: category, exact:true }).click();
          const resourceCategory = {'参赛服':'shirt','奖牌':'medal','参赛包':'race-kit','完赛包':'finish-kit'}[category];
          const groups = data.archive.editions.map(edition => ({items:(edition.gear||[]).filter(item=>item.category===category), images:inlineUrls(edition, resourceCategory)})).filter(group=>group.items.length || group.images.length);
          assert.equal(await page.locator('.collection-year').count(), groups.length);
          const text = await page.locator('.page-content').innerText();
          for (const group of groups) {
            for (const item of group.items) if(item.description) assert.ok(text.includes(item.description), category + ': preserved description');
          }
          const galleryImages = await page.locator('.collection-year .gallery-picture img').evaluateAll(images => images.map(image => image.getAttribute('src')));
          for (const url of groups.flatMap(group => group.images)) assert.ok(galleryImages.includes(url), category + ': preserved inline official image');
          assert.equal(await page.locator('.collection-year a.official-resource').count(), 0, 'Show verified gallery images inline');
        }
        await page.getByRole('button', { name: '官方图集', exact:true }).click();
        assert.equal(await page.locator('.album-card').count(), data.archive.photoAlbums?.length || 0);
        await page.reload({ waitUntil: 'networkidle' });
        await page.locator('.main-tabs').waitFor();
        assert.equal(await page.locator('.main-tabs button[aria-selected=true]').innerText(), '图鉴', 'Reload restores category');
        await page.goto(origin + '/marathon/race-catalog/' + race.id + '?tab=entry&year=1900&fromRaceId=untrusted', { waitUntil: 'networkidle' });
        assert.equal(await page.getByLabel('选择参赛年份').inputValue(), data.defaultYear || data.latestYear);
        assert.equal(await page.locator('.return-link').count(), 0);
      });
    }
    await check('registration and archive round trip only for matching full race at ' + width, async () => {
      await page.goto(origin + '/marathon/races/archive-client-beijing', { waitUntil: 'networkidle' });
      await page.locator('.race-archive-entry').waitFor();
      await page.locator('.race-archive-entry').click();
      await page.locator('.return-link').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('fromRaceId'), 'archive-client-beijing');
      assert.equal(await page.locator('.return-link').getAttribute('href'), '/marathon/races/archive-client-beijing');
      const related = archives.beijing.relatedRaces;
      assert.ok(!related.some(item=>['archive-client-half','archive-client-online'].includes(item.id)), 'Half/online races stay outside the archive return links');
      await page.locator('.return-link').click();
      await page.locator('.race-archive-entry').waitFor();
      await page.goto(origin + '/marathon/races/archive-client-beijing-2025', { waitUntil: 'networkidle' });
      await page.locator('.race-archive-entry').click();
      await page.locator('.return-link').waitFor();
      await page.getByRole('button', {name:'参赛',exact:true}).click();
      assert.equal(await page.getByLabel('选择参赛年份').inputValue(), '2025', 'Registration entry selects its matching year inside the participant category');
    });
    await check('archived years stay local and overview shortcuts select the latest edition at ' + width, async () => {
      const data = archives.beijing;
      const old = String(data.years.at(-1));
      const latest = String(data.years[0]);
      await page.goto(origin + '/marathon/race-catalog/beijing?tab=route&year=' + old);
      const tabs = page.getByRole('navigation', { name: '赛事栏目' });
      await tabs.waitFor();
      assert.equal(await page.getByLabel('选择赛道年份').inputValue(), old);
      assert.equal(await page.getByText('道路顺序示意', { exact: true }).count(), 0);
      assert.equal(await page.getByRole('heading', { name: '赛道版本', exact: true }).count(), 0);
      await tabs.getByRole('button', { name: '参赛', exact: true }).click();
      assert.equal(await page.getByLabel('选择参赛年份').inputValue(), data.defaultYear || latest);
      await tabs.getByRole('button', { name: '图鉴', exact: true }).click();
      await page.getByLabel('选择图鉴年份').selectOption(old);
      await tabs.getByRole('button', { name: '概况', exact: true }).click();
      const shortcuts = page.getByRole('navigation', { name: latest + ' 年赛事资料' });
      await shortcuts.getByRole('button', { name: '赛道图', exact: true }).click();
      assert.equal(await page.getByLabel('选择赛道年份').inputValue(), latest);
      await tabs.getByRole('button', { name: '概况', exact: true }).click();
      await shortcuts.getByRole('button', { name: '奖牌与参赛服', exact: true }).click();
      assert.equal(await page.getByLabel('选择图鉴年份').inputValue(), latest);
      await tabs.getByRole('button', { name: '概况', exact: true }).click();
      await shortcuts.getByRole('button', { name: '赛事动态', exact: true }).click();
      assert.equal(await page.getByLabel('选择故事年份').inputValue(), latest);

      await tabs.getByRole('button', { name: '概况', exact: true }).click();
      const groups = page.getByRole('group', { name: '选择冠军组别' });
      for (const group of ['女子', '男子']) {
        await groups.getByRole('button', { name: group, exact: true }).click();
        const champion = row => row.group === group + '冠军' && row.timing === '枪时' && row.time;
        const edition = [...data.archive.editions].sort((a, b) => a.year - b.year)
          .find(edition => edition.results?.some(champion));
        const result = edition.results.find(champion);
        const chartRow = page.getByRole('button', { name: edition.year + ' 年，' + result.athlete + '，' + result.time + '，查看本届成绩', exact: true });
        await chartRow.click();
        assert.equal(await page.getByLabel('选择成绩年份').inputValue(), String(edition.year));
        await tabs.getByRole('button', { name: '概况', exact: true }).click();
      }
    });
    await check('explicit presentation fixture for long history, missing art, record evidence and HTTP sources at ' + width,async()=>{
      const edition={year:'2025',date:'2025-03-23',editionName:'2025本地展示夹具',status:'completed',route:{summary:'测试起点 → 测试地标 → 测试终点'},registration:{closes:'2025-02-28 18:00',fee:'200 元',plannedQuota:'12,345 人',lotteryRate:'25%',method:'仅用于测试的2025规则',sourceIds:['fixture-source']},participation:{},results:[],gear:[],logistics:{collection:{place:'测试展馆二楼'},tips:[{title:'测试建议',body:'2025届指南的本地展示测试',kind:'editorial-advice'}]},events:[{project:'马拉松',plannedParticipants:12345,sourceIds:['fixture-source']}]};
      const oldEdition={year:'2024',date:'2024-03-24',registration:{applicants:'20,000 人'},participation:{planned:'11,000 人'}};
      const fixture={race:{id:'fixture-city',name:'本地展示夹具赛事',city:'测试城市'},archive:{intro:'仅用于浏览器验收的本地夹具，不写入档案数据。',profile:{foundingYear:'2014',entryNotes:['2025届测试报名特点']},history:Array.from({length:7},(_,i)=>({date:String(2014+i),title:'测试历史节点'+i,body:'较长的历史说明用于窄屏排版验证。'})),records:[{group:'男子赛会纪录',athlete:'Test Runner',time:'02:08:01',editionId:'fixture-2025',verifiedThroughEditionId:'fixture-2025',verifiedAt:'2026-11-18'}],editions:[edition,oldEdition],sources:[{id:'fixture-source',title:'本地HTTP来源夹具',publisher:'测试发布者',url:'http://official.example/notice',applicableYears:['2025'],verifiedAt:'2026-11-18'}],gaps:[{reason:'仅用于测试的待补充说明'}]},years:['2025','2024'],defaultYear:'2025'};
      const fixtureRoute=route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture)});
      await page.route('**/marathon/api/race-catalog/wuxi',fixtureRoute);
      await page.goto(origin+'/marathon/race-catalog/wuxi',{waitUntil:'networkidle'});await page.locator('.main-tabs').waitFor();
      assert.equal(await page.locator('.hero-photo').count(),0);assert.equal(await page.locator('.hero-city').innerText(),'测试城市');
      assert.equal(await page.locator('.archive-history li').count(),5);await page.locator('.history-section button[aria-expanded]').click();assert.equal(await page.locator('.archive-history li').count(),7);await snapshot(page,'fixture-history',width);
      await page.getByRole('button',{name:'成绩',exact:true}).click();assert.equal(await page.locator('.archive-record strong').innerText(),'02:08:01');await snapshot(page,'fixture-record',width);
      await page.getByRole('button',{name:'参赛',exact:true}).click();
      assert.deepEqual(await page.locator('.entry-summary dt').allTextContents(),['比赛日期','报名截止','计划名额','报名费用']);
      assert.deepEqual(await page.locator('.entry-summary dd').allTextContents(),['2025-03-23','2025-02-28 18:00','12,345 人','200 元']);
      assert.match(await page.locator('.archive-entry section').filter({hasText:'报名与中签数据'}).first().innerText(),/25%/);
      assert.equal(await page.locator('.entry-details').isVisible(),false);
      await page.getByText('报名规则与数据说明',{exact:true}).click();
      assert.match(await page.locator('.entry-details').innerText(),/仅用于测试的2025规则/);
      assert.match(await page.locator('.entry-projects').innerText(),/12345/);
      await snapshot(page,'fixture-entry-summary',width);
      assert.match(await page.locator('.entry-history').innerText(),/2024.*20,000 人/s);
      await page.locator('.entry-history').getByRole('button',{name:'2024 年',exact:true}).click();
      assert.equal(await page.getByLabel('选择参赛年份').inputValue(),'2024');
      assert.match(await page.locator('.entry-summary').innerText(),/11,000 人/);
      await page.locator('.entry-history').getByRole('button',{name:'2025 年',exact:true}).click();
      await page.getByText('2025 年报名与抽签来源',{exact:true}).click();
      assert.equal(await page.getByRole('link',{name:'本地HTTP来源夹具 ↗',exact:true}).getAttribute('href'),'http://official.example/notice');
      await snapshot(page,'fixture-evidence',width);
      await page.getByRole('button',{name:'参赛指南',exact:true}).click();
      assert.deepEqual(await page.locator('.archive-entry h3').allTextContents(),['领物安排','参赛提醒']);
      assert.match(await page.locator('.archive-entry > .entry-hint').innerText(),/比赛日 2025-03-23/);
      assert.match(await page.locator('.entry-details').innerText(),/测试展馆二楼/);
      assert.ok((await page.locator('.page-content').innerText()).includes('2025届指南的本地展示测试'));
      assert.equal(await page.getByText(/逐届资料与缺项|资料来源与核验|收录说明与待补充|仅用于测试的待补充说明/).count(), 0);
      await snapshot(page,'fixture-entry-guide',width);
      await page.unroute('**/marathon/api/race-catalog/wuxi',fixtureRoute);
    });
    await check('verified maps and gallery photos open inline without link or schematic fallbacks at ' + width, async () => {
      const official = 'https://official.example/';
      const uploaded = '/marathon/api/race-archive-media/wuxi/' + 'a'.repeat(64) + '.jpg';
      const classed = (category, name, inlineImage = true) => ({ category, title: name, url: official + name, inlineImage });
      const fixture = {
        race: { id: 'wuxi', name: '本地图片验收赛事', city: '无锡' },
        archive: { intro: '本地图片验收', editions: [{
          year: '2025', route: { summary: '起点 → 城市地标 → 终点',
            mapUrl: '/marathon/images/race-archives/beijing-2025-course.png',
            images: [{ url: uploaded, caption: '已授权上传路线图' }] },
          gear: [{ category: '参赛服', name: '比赛背心', description: '正面为赛事标志。' }],
          officialResources: [
            classed('route-map', 'route.png'), classed('route-map', 'notice.html', false),
            classed('shirt', 'shirt.png'), classed('shirt', 'shirt.png'), classed('medal', 'medal.png'),
            classed('race-kit', 'race-kit.png'), classed('finish-kit', 'finish-kit.png'), classed('medal', 'guessed-photo.jpg', false)
          ]
        }] },
        defaultYear: '2025'
      };
      const fixtureRoute = route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) });
      const uploadedRoute = route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: placeholderImage });
      await page.route('**/marathon/api/race-catalog/wuxi', fixtureRoute);
      await page.route('**' + uploaded, uploadedRoute);
      await page.goto(origin + '/marathon/race-catalog/wuxi?tab=route');
      const maps = page.locator('.route-photo-group img');
      await maps.first().waitFor();
      assert.deepEqual((await includesImages(maps, [uploaded, official + 'route.png'])).sort(), [uploaded, official + 'route.png'].sort());
      assert.equal(await page.locator('.page-content a.official-resource').count(), 0);
      await snapshot(page, 'fixture-inline-route', width);
      const openMap = page.locator('.route-photo-group button').filter({ has: page.locator('img[src="' + official + 'route.png"]') });
      await openMap.click();
      await page.locator('dialog[open]').waitFor();
      assert.equal(await page.locator('dialog img').getAttribute('src'), official + 'route.png');
      assert.ok(await page.locator('dialog img').evaluate(async image => { await image.decode(); return image.naturalWidth > 1; }));
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      await page.getByRole('button', { name: '图鉴', exact: true }).click();
      for (const [name, image] of [['参赛服','shirt.png'],['奖牌','medal.png'],['参赛包','race-kit.png'],['完赛包','finish-kit.png']]) {
        await page.getByRole('button', { name, exact: true }).click();
        const pictures = page.locator('.collection-year .gallery-picture img');
        assert.deepEqual(await includesImages(pictures, [official + image]), [official + image]);
        assert.equal(await page.locator('.collection-year a.official-resource').count(), 0);
      }
      await page.getByRole('button', { name: '参赛服', exact: true }).click();
      assert.match(await page.locator('.collection-year').innerText(), /正面为赛事标志/);
      await snapshot(page, 'fixture-inline-gear', width);
      await page.locator('.collection-year .gallery-picture').click();
      await page.locator('dialog[open]').waitFor();
      assert.equal(await page.locator('dialog img').getAttribute('src'), official + 'shirt.png');
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      await page.unroute('**/marathon/api/race-catalog/wuxi', fixtureRoute);
      await page.unroute('**' + uploaded, uploadedRoute);
    });
    await check('injected 503 retry and actual API 404 at ' + width, async () => {
      let unavailable = true;
      const fault = async route => { if (unavailable) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '测试注入：暂时无法读取档案' }) }); return route.fallback(); };
      await page.route('**/marathon/api/race-catalog/beijing', fault);
      await page.goto(origin + '/marathon/race-catalog/beijing', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '重新加载', exact: true }).waitFor();
      unavailable = false;
      await page.getByRole('button', { name: '重新加载', exact: true }).click();
      await page.locator('.main-tabs').waitFor();
      await page.unroute('**/marathon/api/race-catalog/beijing', fault);
      await page.goto(origin + '/marathon/race-catalog/missing-race', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: '重新加载', exact: true }).waitFor();
      assert.equal(await page.locator('.main-tabs').count(), 0);
      const response = await fetch(apiOrigin + '/marathon/api/race-catalog/missing-race');
      assert.equal(response.status, 404);
      await snapshot(page, 'missing-archive', width);
    });
    await context.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
}
main().catch(error => { report.error = error.stack; process.exitCode = 1; console.error(error); }).finally(async () => {
  if (browser) await browser.close();
  if (vite) await vite.close();
  if (server) await new Promise(resolve => server.close(resolve));
  try { db.close(); } catch {}
  fs.rmSync(temporary, { recursive: true, force: true });
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, views: report.views.length, errors: report.errors.length, report: path.join(OUT, 'report.json') }));
});
