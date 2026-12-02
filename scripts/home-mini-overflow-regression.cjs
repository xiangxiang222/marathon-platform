'use strict';
// Current WXML/WXSS in Chromium with isolated Page data. This is not a WeChat device test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { fixture, event, settle } = require('./participation-mini-regression.cjs');
const root = path.resolve(__dirname, '..');
const route = 'pages/races/races';
const scenarios = ['base', 'edition', 'long-selected', 'native-buttons', 'long-native', 'sdk-buttons', 'long-sdk', 'large-count', 'more', 'city', 'time'];
const fullWidthPressure = 'button{width:100%;margin-left:auto;margin-right:auto}';
// Local WeChat WAWebview.js uses wx-button:not([size=mini]) at 184px. The mirror
// maps wx-button to button, preserving the selector's specificity and dimensions.
const sdkButtonDefault = 'button:not([size=mini]){width:184px;margin-left:auto;margin-right:auto}';
const out = path.resolve(root, process.env.HOME_MINI_OVERFLOW_OUT || 'design/previews/home-overflow-regression/mini');
const observations = [];
const race = { city: '北京', raceDate: '2027-03-21', kind: 'road', kindLabels: ['路跑'], distanceLabels: ['全程马拉松'], regStatus: '报名中', deadlineLabel: '11月18日 18:00 截止', open: true, daysLeft: 2 };
const rows = [
  { ...race, id: 'beijing', name: '2027北京马拉松（合成验收）', myStatus: '确认参赛', following: true },
  { ...race, id: 'long', name: '2027环大美兴安岭森林湿地国际山地超级越野挑战赛暨城市半程马拉松（合成验收）', city: '呼和浩特', myStatus: '待抽签', following: false },
  { ...race, id: 'unknown', name: '下一场马拉松（合成验收）', city: '上海', raceDate: '', myStatus: '', following: false, regStatus: '报名未公布', deadlineLabel: '' }
];
const catalog = ['beijing', 'shanghai', 'xiamen'].map((id, index) => ({ id, name: ['北京马拉松', '上海马拉松', '厦门马拉松'][index], worldAthletics: { label: '金标', year: 2026 }, caa: { label: 'A类', year: 2026 }, years: [2026, 2025] }));

async function prepare(_route, _initial, scenario) {
  const edition = {
    cover: { kind: 'race', raceId: 'city-race', city: '深圳', cityKey: 'shenzhen', title: '2026深圳马拉松', edition: '2026', date: '2026-12-06' },
    news: { id: 'race-story', title: '深圳马拉松比赛日交通安排：12月6日多条地铁线路提前至5:30发车，市民中心站四个出口临时关闭', date: '2026-12-01' },
    athlete: { id: 'runner', name: '样例选手', pb: '2:06:57' }
  };
  const f = fixture('races', url => {
    if (url === '/home/edition') return edition;
    if (url === '/race-catalog') return { races: catalog };
    if (url.startsWith('/races?')) return { races: rows, total: 238, page: 1, pages: 1 };
    return {};
  });
  if (scenario === 'edition') {
    edition.covers = [{...edition.cover, news:edition.news}, {...edition.cover, city:'上海',cityKey:'shanghai',raceId:'other-city',title:'2026上海马拉松'}];
    await f.page.loadEdition();
    const localWebp = url => 'data:image/webp;base64,' + fs.readFileSync(path.join(root, 'web/public', new URL(url).pathname.replace(/^\/marathon\//, ''))).toString('base64');
    for (const cover of f.page.data.edition.covers) cover.image = localWebp(cover.image);
    f.page.data.heroImages = f.page.data.heroImages.map(({src}) => ({src: localWebp(src)}));
  }
  f.page.data.imageRoot = '';
  f.page.data.profileDirectories = f.page.data.profileDirectories.map(entry => ({
    ...entry, image: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, 'web/public/images', entry.image)).toString('base64')
  }));
  f.page.data.reading = { pageStyle: "", rootFont: "15px", appearanceClass: "" };
  f.page.paint();
  await f.page.load();
  await f.page.loadCatalog();
  await settle();
  f.page.setData({ statusBarHeight: 47, navHeight: 44, headerRight: 104, todayLabel: '11月16日 星期一' });
  if (['long-selected', 'long-native', 'long-sdk'].includes(scenario)) {
    f.page.paint({ kind: 'trail', city: '新疆维吾尔自治区伊犁哈萨克自治州', month: '2027-12', full: true, status: 'open', meet: 'offline' });
    f.page.setData({ monthLabel: '2027年12月', total: 12345 });
  }
  if (scenario === 'large-count') f.page.setData({ total: 123456789, statusLabel: '报名时间尚未公布' });
  if (scenario === 'more') {
    await f.page.setMeet(event({ meet: 'online' }));
    f.page.openSheet(event({ sheet: 'status' }));
  }
  if (scenario === 'time') { f.page.openSheet(event({ sheet: 'time' })); f.page.pickYear(event({year:2027})); }
  if (scenario === 'city') { f.page.openSheet(event({ sheet: 'city' })); f.page.pickProvince(event({name:'贵州'})); }
  // 100% is a controlled width-pressure scenario, not a claim about WeChat's default.
  // The separate SDK scenarios reproduce the observed 184px rule and specificity.
  const pressure = ['native-buttons', 'long-native'].includes(scenario) ? fullWidthPressure : ['sdk-buttons', 'long-sdk'].includes(scenario) ? sdkButtonDefault : '';
  return { data: f.page.data, components: {}, css: pressure };
}

async function audit({ page, scenario, width }) {
  const errors = [];
  const expect = (condition, message) => { if (!condition) errors.push(message); };
  if (scenario === 'edition') {
    const lead = await page.locator('.edition-cover').first().boundingBox();
    const title = await page.locator('.cover-title').first().boundingBox();
    const date = await page.locator('.cover-date').first().boundingBox();
    const headline = await page.locator('.edition-headline').boundingBox();
    const athlete = await page.locator('.profile-directory').first().boundingBox();
    const pacer = await page.locator('.profile-directory').last().boundingBox();
    expect(await page.locator('.edition-headline').evaluate(e => getComputedStyle(e).webkitLineClamp === 'none' && e.scrollHeight <= e.clientHeight + 1), 'The date, earlier trains and closed exits must all remain readable in the news headline');
    const finder = await page.locator('.finder').boundingBox(), search = await page.locator('.find').boundingBox();
    expect(finder && search && search.y > finder.y && search.y + search.height < 520, 'All finder controls and the submit action fit on the opening screen');
    expect(lead && title && date && title.y >= lead.y && date.y >= lead.y && title.y + title.height <= lead.y + lead.height, 'The city title and race date fit on their own cover');
    expect(headline && athlete && pacer && athlete.y >= headline.y + headline.height && athlete.x + athlete.width <= pacer.x + 1, 'Both profile directories are reachable below the report');
    for (const plate of await page.locator('.quick-entry .quick-icon').all()) {
      const box = await plate.boundingBox();
      expect(box && box.width >= 32 && box.height >= 32, 'Each service icon remains legible at phone width');
    }
    for (const item of await page.locator('.finder-field,.find,.quick-entry,.cover-city-option,.edition-news,.profile-directory').all()) {
      const box = await item.boundingBox();
      expect(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, 'Each edition destination must be a reachable mobile touch target');
    }
  }
  const metrics = await page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
    const outside = [...document.querySelectorAll('body *')].map(e => ({ tag: e.tagName, cls: e.className, text: e.textContent.slice(0, 50), ...box(e) })).filter(e => e.width > 0 && (e.right > innerWidth + 1 || e.left < -1));
    const controls = [...document.querySelectorAll('.kind-tab,.filter-more,.filter-chip,.race-plan-link,.race-follow,.filter-tag,.clear-filters')].map(e => ({ cls: e.className, ...box(e) }));
    const pseudoOverflow = [];
    for (const e of document.querySelectorAll('body *')) {
      for (const pseudo of ['::before', '::after']) {
        const s = getComputedStyle(e, pseudo);
        if (s.content === 'none' || s.content === 'normal') continue;
        if (parseFloat(s.width) > innerWidth || parseFloat(s.right) < 0 || parseFloat(s.left) < 0) pseudoOverflow.push({ cls: e.className, pseudo, width: s.width, left: s.left, right: s.right, hostOverflow: getComputedStyle(e).overflowX });
      }
    }
    return { viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth, root: box(document.querySelector('.page')), controls, outside, pseudoOverflow };
  });
  expect(metrics.documentWidth <= width, 'The document must not be wider than the viewport');
  expect(metrics.root.width <= width + 1, 'The page root must fit the viewport');
  expect(metrics.controls.every(e => e.height >= 43.5 && e.width >= 1 && e.left >= -1 && e.right <= width + 1), 'Every filter and race action must fit; clipping overflow must not hide broken controls');
  const kindButtons = metrics.controls.filter(e => e.cls.includes('kind-tab'));
  expect(kindButtons.length === 3 && kindButtons.every(e => e.width < width / 2), 'Category buttons must use their content width under SDK and width-pressure rules');
  expect(await page.locator('.race-name').count() === 3, 'Long-name and empty-date race fixtures must still render');
  await page.evaluate(() => scrollTo(110, 0));
  const pan = await page.evaluate(() => ({ scrollX, rootLeft: document.querySelector('.page').getBoundingClientRect().left, headerRight: document.querySelector('.home-navigation').getBoundingClientRect().right }));
  expect(pan.scrollX === 0 && Math.abs(pan.rootLeft) < 1 && Math.abs(pan.headerRight - width) < 1, 'A horizontal pan must not shift the entire page away from the native tab bar');
  await page.evaluate(() => scrollTo(0, 250));
  const sticky = await page.locator('.home-navigation').evaluate(e => ({ top: e.getBoundingClientRect().top, position: getComputedStyle(e).position }));
  expect(sticky.position === 'fixed' && Math.abs(sticky.top) < 1, 'The home navigation must keep its sticky position after horizontal containment');
  if (['more', 'city', 'time'].includes(scenario)) {
    const drawer = await page.locator('.drop').evaluate(e => {
      const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, viewportHeight: innerHeight };
    });
    expect(drawer.left >= -1 && drawer.right <= width + 1 && drawer.top >= 0 && Math.abs(drawer.bottom - drawer.viewportHeight) < 1, 'The filter drawer must remain visible at the bottom of the viewport');
    expect(await page.locator('.act.ok').count() === 0, 'Immediate filters must not expose an obsolete confirmation action');
    const options = page.locator('.drop button');
    for (let index = 0; index < await options.count(); index++) {
      const option = options.nth(index); await option.scrollIntoViewIfNeeded();
      const target = await option.evaluate(e => {
        const r=e.getBoundingClientRect();return {label:e.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
      });
      expect(target.left>=-1 && target.right<=width+1 && target.top>=0 && target.bottom<=page.viewportSize().height+1 && target.height>=43.5 && target.width>=43.5 && target.hit, 'Drawer option must remain reachable with a 44px target: '+JSON.stringify(target));
    }
    if(scenario==='time')expect(await page.locator('.month-grid button').count()===12,'The time drawer exposes all twelve months for the selected year');
    if(scenario==='city')expect(await page.locator('.panel-menu button').count()>=30,'Complete province navigation remains available');
  }
  if (scenario === 'more' && [320, 390].includes(width)) {
    const originalViewport = page.viewportSize();
    const shortHeight = width === 320 ? 780 : 844;
    await page.setViewportSize({ width, height: shortHeight });
    // Every immediate-apply option must remain reachable under both the actual
    // SDK selector and the separate full-width pressure scenario.
    for (const [name, css] of [['native-drawer', fullWidthPressure], ['sdk-drawer', sdkButtonDefault]]) {
      const nativeStyle = await page.addStyleTag({ content: css });
      const drawerControls = [];
      const buttons = page.locator('.drop button');
      for (let index=0;index<await buttons.count();index++) {
        const button=buttons.nth(index);await button.scrollIntoViewIfNeeded();
        drawerControls.push(await button.evaluate(e=>{
          const r=e.getBoundingClientRect();return {label:e.getAttribute('aria-label')||e.textContent.trim(),left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,clickable:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        }));
      }
      expect(drawerControls.every(e=>e.left>=-1&&e.right<=width+1&&e.top>=0&&e.bottom<=shortHeight+1&&e.height>=43.5&&e.width>=43.5&&e.clickable),'Every '+name+' option must remain reachable with a 44px target at '+width+'x'+shortHeight+': '+JSON.stringify(drawerControls.filter(e=>!e.clickable||e.bottom>shortHeight+1)));
      const shortName = name + '-' + width + 'x' + shortHeight + '.png';
      await page.screenshot({ path: path.join(out, shortName) });
      observations.push({ scenario: name + '-short-height', width, height: shortHeight, controls: drawerControls, errors: errors.slice() });
      await nativeStyle.evaluate(element => element.remove());
    }
    await page.setViewportSize(originalViewport);
  }
  await page.evaluate(() => scrollTo(0, 0));
  observations.push({ scenario, width, ...metrics, pan, sticky, errors });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'overflow-metrics.json'), JSON.stringify({ kind: 'Browser source mirror; not a native WeChat runtime or device', passed: observations.every(row => !row.errors.length), observations }, null, 2));
  return errors;
}

module.exports = { cases: scenarios.map(scenario => ({ route, scenario })), prepare, audit };
if (require.main === module) {
  Object.assign(process.env, { MINI_AUDIT_FIXTURE: __filename, MINI_AUDIT_ROUTES: route, UI_AUDIT_OUT: out, UI_AUDIT_REPORT: path.join(out, 'report.json') });
  // Reuse the repository's WXML renderer and asset resolver, adding the affected
  // 402px iPhone width to its normal 320/390 sweep without modifying that harness.
  const renderer = path.join(root, 'design/previews/mini-ui-source-audit.cjs');
  const source = fs.readFileSync(renderer, 'utf8');
  const widths = 'for(const width of[320,390])';
  assert.ok(source.includes(widths), 'The mirror runner must still expose its viewport sweep');
  const instance = new Module(renderer, module);
  instance.filename = renderer;
  instance.paths = Module._nodeModulePaths(path.dirname(renderer));
  instance._compile(source.replace(widths, 'for(const width of[320,390,402])'), renderer);
}
