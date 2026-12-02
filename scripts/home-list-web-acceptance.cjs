'use strict';
// Actual Vue and Express against a disposable database. External requests are blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const root = path.resolve(__dirname, '..');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'home-list-web-'));
const out = process.env.HOME_LIST_OUT || path.join(root, 'design/previews/home-list-redesign-20261116/web');
Object.assign(process.env, { NODE_ENV: 'test', PORT: '0', BASE_PATH: '/marathon', MARATHON_DB: path.join(temporary, 'app.sqlite'), MARATHON_MEDIA: path.join(temporary, 'media'), CONTENT_DATA_DIR: path.join(temporary, 'content') });
const exists = fs.existsSync;
fs.existsSync = file => path.resolve(String(file)) === path.join(root, '.env') ? false : exists(file);
let app;
try { ({ app } = require('../server/src/index')); } finally { fs.existsSync = exists; }
const db = require('../server/src/db').getDb();
const report = { checks: [], views: [], errors: [], passed: false };
let server, vite, browser;
const token = 'home-list-browser-synthetic';
async function check(name, run) { await run(); report.checks.push(name); process.stderr.write('PASS ' + name + '\n'); }
async function main() {
  fs.mkdirSync(out, { recursive: true });
  const stamp = new Date().toISOString();
  const userId = Number(db.prepare('INSERT INTO users(nickname,token,created_at) VALUES(?,?,?)').run('合成跑者', token, stamp).lastInsertRowid);
  server = await new Promise(resolve => { const handle = app.listen(0, '127.0.0.1', () => resolve(handle)); });
  const apiOrigin = 'http://127.0.0.1:' + server.address().port;
  async function read(suffix) {
    const response = await fetch(apiOrigin + '/marathon/api' + suffix, { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 200, suffix); return response.json();
  }
  const { createServer } = await import(pathToFileURL(path.join(root, 'web/node_modules/vite/dist/node/index.js')).href);
  vite = await createServer({ root: path.join(root, 'web'), configFile: path.join(root, 'web/vite.config.js'), cacheDir: path.join(temporary, 'vite-cache'), server: { host: '127.0.0.1', port: 0, proxy: { '/marathon/api': apiOrigin } } });
  await vite.listen();
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || process.env.CHROME_BIN, ...(process.env.CHROME_PATH || process.env.CHROME_BIN ? {} : { channel: 'chrome' }), headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' });
  await context.addInitScript(token => { localStorage.setItem('marathon_token', token); localStorage.setItem('marathon_name', '合成跑者'); }, token);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(error.message));

  // All races and personal records below are disposable local fixtures.
  db.prepare('DELETE FROM races').run();
  const yr = new Date(Date.now() + 8*3600000).getUTCFullYear()+1;
  const future = new Date(Date.now()+10*86400000).toISOString();
  const insert = db.prepare('INSERT INTO races(id,name,city,province,distances,race_date,deadline,place,kinds,meet) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const entries = [
    ['home-full', yr+'北京环城马拉松暨城市绿道长距离邀请赛（合成验收）','北京','北京','full',yr+'-03-21',future,'合成起点','road','offline'],
    ['home-half', yr+'上海滨江半程马拉松（合成验收）','上海','上海','half',yr+'-03-28',future,'合成起点','road','offline'],
    ['home-trail', yr+'杭州云上越野挑战赛（合成验收）','杭州','浙江','half',yr+'-04-14',future,'合成起点','trail','online'],
    ['home-wait', yr+'北京城郊马拉松（合成验收）','北京','北京','full',yr+'-04-18','2020-01-01','合成起点','road','offline'],
    ['home-unknown', yr+'成都公园半程马拉松（合成验收）','成都','四川','half',yr+'-05-09','','合成起点','road','offline'],
    ['home-past', (yr-4)+'杭州往届马拉松（合成验收）','杭州','浙江','full',(yr-4)+'-02-03','2020-01-01','合成起点','road','offline']
  ];
  entries.forEach(row=>insert.run(...row));
  for(const [id,status] of [['home-full','已报名'],['home-half','想跑'],['home-trail','确认参赛']]) db.prepare('INSERT INTO plans(user_id,race_id,status,updated_at) VALUES(?,?,?,?)').run(userId,id,status,stamp);
  db.prepare('INSERT INTO race_follows(user_id,race_id,created_at) VALUES(?,?,?)').run(userId,'home-half',stamp);
  const home = origin+'/marathon/';
  const listing = page.locator('.home-results');
  const raceRequests=[];
  page.on('request',request=>{const u=new URL(request.url()); if(u.pathname==='/marathon/api/races')raceRequests.push(Object.fromEntries(u.searchParams));});
  async function action(run, expected={}) {
    const response = page.waitForResponse(response=>new URL(response.url()).pathname==='/marathon/api/races' && response.request().method()==='GET');
    await run();
    const result=await response;assert.equal(result.status(),200);
    const data=await result.json();
    await page.waitForFunction(()=>!document.querySelector('.home-results .results-loading'));
    await page.waitForFunction(count=>document.querySelectorAll('.home-results .race-card-shell').length===count,data.races.length);
    const query=Object.fromEntries(new URL(result.url()).searchParams);
    for(const [key,value] of Object.entries(expected))assert.equal(query[key],value,key+' query');
    return {data,query};
  }
  const drawer=page.locator('.home-filter-sheet[open]');
  async function openFilter(name){await listing.getByRole('button',{name,exact:true}).click();await drawer.waitFor();}
  async function more(){await openFilter('更多筛选');await page.locator('.status-sheet').waitFor();}
  async function picked(run,expected={}){const result=await action(run,expected);await drawer.waitFor({state:'hidden'});return result;}
  async function distance(value,expected={}){await more();return picked(()=>page.getByRole('navigation',{name:'比赛距离',exact:true}).getByRole('button',{name:value,exact:true}).click(),expected);}
  async function format(value,expected={}){await more();return picked(()=>page.getByRole('navigation',{name:'赛事形式',exact:true}).getByRole('button',{name:value,exact:true}).click(),expected);}
  async function publicStatus(value,expected={}){await more();return picked(()=>page.locator('.status-sheet').getByRole('button',{name:value,exact:true}).click(),expected);}
  async function chooseCity(province,city,expected={}){await openFilter('比赛地点');await page.getByRole('navigation',{name:'省份导航'}).getByRole('button',{name:province,exact:true}).click();return picked(()=>page.locator('.cities').getByRole('button',{name:city,exact:true}).click(),expected);}
  async function chooseMonth(year,month,expected={}){await openFilter('比赛时间');await page.getByRole('navigation',{name:'年份导航'}).getByRole('button',{name:year+'年',exact:true}).click();return picked(()=>page.locator('.months').getByRole('button',{name:month+'月',exact:true}).click(),expected);}
  async function reset(){
    const button=listing.getByRole('button',{name:/^(清空筛选|清空|重置筛选|重置)$/});
    if(await button.count())return action(()=>button.first().click(),{status:'upcoming'});
    await page.goto(home,{waitUntil:'networkidle'});
  }
  async function shot(name,width){
    const metrics=await page.evaluate(()=>{
      const area=document.querySelector('.home-results'), tinyText=[],smallControls=[];
      const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0'&&!e.closest('svg,.visually-hidden');};
      // The appearance stylesheet scales authored text sizes from a 16px design root.
      const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const minimumFontSize = rootFontSize * (12 / 16);
      const walker=document.createTreeWalker(area,NodeFilter.SHOW_TEXT);
      for(let n;(n=walker.nextNode());){const e=n.parentElement;if(!n.textContent.trim()||!visible(e))continue;const range=document.createRange();range.selectNodeContents(n);if(![...range.getClientRects()].some(r=>r.width>1&&r.height>1))continue;const size=parseFloat(getComputedStyle(e).fontSize);if(size + 0.01 < minimumFontSize)tinyText.push({text:n.textContent.trim(),size});}
      for(const e of area.querySelectorAll('button,a[href]')){if(!visible(e))continue;const r=e.getBoundingClientRect();if(r.width<43.5||r.height<43.5)smallControls.push({text:e.getAttribute('aria-label')||e.textContent.trim(),width:r.width,height:r.height});}
      for(const e of document.querySelectorAll('.drop button')){if(!visible(e))continue;const r=e.getBoundingClientRect();if(r.width<43.5||r.height<43.5)smallControls.push({text:e.getAttribute('aria-label')||e.textContent.trim(),width:r.width,height:r.height});}
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,rootFontSize,minimumFontSize,tinyText,smallControls};
    });
    assert.equal(metrics.rootFontSize, 15, 'The default appearance uses the 15px root');
    assert.ok(metrics.scrollWidth<=width,name+' overflow');assert.deepEqual(metrics.tinyText,[],name+' tiny text');assert.deepEqual(metrics.smallControls,[],name+' small targets');
    if(process.env.HOME_LIST_NO_SHOTS)return;
    const filename=name+'-'+width+'.png';
    if(await drawer.count()){
      // Capturing the background locator while a modal is open can scroll its
      // nested panes in Chromium. Capture the live dialog before any full-page sizing.
      await drawer.screenshot({path:path.join(out,name+'-dialog-'+width+'.png')});
      await page.screenshot({path:path.join(out,filename),timeout:30000});
    }else{
      await listing.evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.screenshot({path:path.join(out,filename),fullPage:true,timeout:30000});await listing.screenshot({path:path.join(out,name+'-section-'+width+'.png'),timeout:30000});
    }
    report.views.push({name,screenshot:filename,...metrics});
  }
  async function auditDialog(width) {
    const dialog=page.locator('.home-filter-sheet[open]');
    const metrics=await dialog.evaluate(element=>{
      const box=element.getBoundingClientRect(),css=getComputedStyle(element);
      return {width:box.width,left:box.left,right:box.right,bottom:box.bottom,viewport:innerWidth,height:innerHeight,paddingLeft:css.paddingLeft,topLeft:parseFloat(css.borderTopLeftRadius),topRight:parseFloat(css.borderTopRightRadius),bodyOverflow:document.body.style.overflow};
    });
    assert.ok(Math.abs(metrics.width-Math.min(430,width))<1,'Filter drawer width: '+JSON.stringify(metrics));
    assert.ok(Math.abs(metrics.bottom-metrics.height)<1,'Filter drawer must sit on viewport bottom: '+JSON.stringify(metrics));
    assert.ok(metrics.left>=-1&&metrics.right<=width+1,'Filter drawer must stay in the viewport');
    assert.equal(metrics.paddingLeft,'0px','Page-specific drawer layout must override generic dialog padding');
    assert.ok(Math.abs(metrics.topLeft-23)<1&&Math.abs(metrics.topRight-23)<1,'Drawer needs 23px top corners');
    assert.equal(metrics.bodyOverflow,'hidden','The background cannot scroll while a filter is open');
    for(const key of ['Tab','Tab','Shift+Tab']){
      await page.keyboard.press(key);
      const focus=await dialog.evaluate(element=>({contained:element.contains(document.activeElement),active:document.activeElement?.outerHTML.slice(0,240),modal:element.matches(':modal')}));
      assert.equal(focus.contained,true,'Tab focus stays inside the modal: '+JSON.stringify({key,...focus}));
    }
    await listing.getByRole('button',{name:'更多筛选',exact:true}).evaluate(element=>element.focus());
    assert.equal(await dialog.evaluate(element=>element.contains(document.activeElement)),true,'Inert background cannot receive focus while the modal is open');
    const filename='home-list-drawer-'+width+'.png';await dialog.screenshot({path:path.join(out,filename)});
    report.views.push({name:'home-list-drawer-geometry',screenshot:filename,...metrics});
  }
  await check('Every upcoming card can open and save its project directly on the home list', async () => {
    const ids = Array.from({length: 42}, (_, i) => 'home-extra-' + String(i).padStart(2, '0'));
    for (const id of ids) insert.run(id, id + ' 城市马拉松', '北京', '北京', 'full,half', yr + '-06-01', future, '起点', 'road', 'offline');
    const target = ids.at(-1);
    await page.goto(home, {waitUntil: 'networkidle'});
    const row = listing.locator('.race-card-shell').filter({hasText: target});
    await row.waitFor();
    assert.equal(await listing.locator('.race-card-shell').count(), ids.length + 5);
    assert.equal(await listing.locator('.pager').count(), 0);
    const trigger = row.getByRole('button', {name: '添加参赛计划'});
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.equal(page.url(), home);
    await dialog.getByText('半程马拉松', {exact:true}).click();
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal((await read('/me')).plans.length, 3);
    await trigger.click();
    await dialog.getByText('半程马拉松', {exact:true}).click();
    const save = dialog.getByRole('button', {name: '保存计划', exact:true});
    await page.route('**/api/me/races/' + target, route => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({error: '计划暂未保存'})
    }), {times: 1});
    await save.click();
    await dialog.getByRole('alert').filter({hasText: '计划暂未保存'}).waitFor();
    assert.equal(await dialog.getByRole('radio', {name:'半程马拉松'}).isChecked(), true);
    assert.equal((await read('/me')).plans.length, 3);
    await save.click();
    await dialog.waitFor({state:'hidden'});
    await row.getByRole('button', {name:/我的计划/}).waitFor();
    assert.ok((await row.innerText()).includes('想跑'));
    assert.equal(page.url(), home);
    await page.reload({waitUntil: 'networkidle'});
    const saved = row.getByRole('button', {name:/我的计划/});
    assert.ok((await saved.innerText()).includes('半程马拉松'));
    assert.ok((await saved.innerText()).includes('想跑'));
    db.prepare('DELETE FROM plans WHERE user_id=? AND race_id=?').run(userId, target);
    for (const id of ids) db.prepare('DELETE FROM races WHERE id=?').run(id);
  });
  await page.goto(home,{waitUntil:'networkidle'});
  await page.locator('.race-card-shell').first().waitFor();
  await check('Default upcoming list separates public event state and private plan state',async()=>{
    assert.equal(await listing.locator('.race-card-shell').count(),5);
    const row=listing.locator('.race-card-shell').filter({hasText:entries[0][1]});
    assert.ok((await row.innerText()).includes('已报名'));assert.ok((await row.innerText()).includes('报名中'));
    assert.equal((await read('/me')).plans.length,3);
  });
  await check('Track type and independent distance options apply immediately and remain selected',async()=>{
    const nav=page.getByRole('navigation',{name:'赛事类型'});
    let r=await action(()=>nav.getByRole('button',{name:'越野赛',exact:true}).click(),{kind:'trail'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    r=await distance('马拉松',{kind:'trail',distance:'full'});assert.deepEqual(r.data.races,[],'distance must not silently replace the track type');
    await more();assert.equal(await page.getByRole('navigation',{name:'比赛距离'}).getByRole('button',{name:'马拉松',exact:true}).getAttribute('aria-pressed'),'true');
    r=await picked(()=>page.getByRole('navigation',{name:'比赛距离'}).getByRole('button',{name:'半程马拉松',exact:true}).click(),{kind:'trail',distance:'half'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    await distance('10公里',{kind:'trail',distance:'10k'});
    r=await distance('不限距离',{kind:'trail'});assert.ok(!r.query.distance);assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    await reset();
  });
  await check('Province and year only browse; city and month apply, close and reopen with their selected values',async()=>{
    await openFilter('比赛地点');const before=raceRequests.length;
    assert.equal(await page.getByRole('navigation',{name:'省份导航'}).getByRole('button',{name:'全国',exact:true}).getAttribute('aria-pressed'),'true','no city starts with nationwide navigation');
    for(const city of ['北京','上海','杭州','成都'])assert.equal(await page.locator('.cities').getByRole('button',{name:city,exact:true}).count(),1,'nationwide grid includes API city '+city);
    await page.getByRole('navigation',{name:'省份导航'}).getByRole('button',{name:'浙江',exact:true}).click();
    assert.equal(raceRequests.length,before,'province navigation must not query');assert.equal(await drawer.count(),1);
    const provinceLayout=await page.locator('.loc').evaluate(panel=>{
      const nav=panel.querySelector('.prov'),content=panel.querySelector('.city-content'),first=panel.querySelector('.cities button');
      const box=e=>{const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom,height:r.height};};
      return {scrollTop:panel.scrollTop,panel:box(panel),nav:box(nav),content:box(content),first:box(first)};
    });
    assert.ok(Math.abs(provinceLayout.scrollTop)<1,'province navigation must not pan the entire two-column grid: '+JSON.stringify(provinceLayout));
    assert.ok(provinceLayout.nav.height<=provinceLayout.panel.height+1,'the province list must scroll within its own column: '+JSON.stringify(provinceLayout));
    assert.ok(provinceLayout.first.top>=provinceLayout.content.top-1&&provinceLayout.first.bottom<=provinceLayout.content.bottom+1,'the initial city options must remain visible after province navigation: '+JSON.stringify(provinceLayout));
    await shot('home-list-location',390);
    let r=await picked(()=>page.locator('.cities').getByRole('button',{name:'杭州',exact:true}).click(),{city:'杭州'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    await openFilter('比赛地点');assert.equal(await page.getByRole('navigation',{name:'省份导航'}).getByRole('button',{name:'浙江',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.cities').getByRole('button',{name:'杭州',exact:true}).getAttribute('aria-pressed'),'true');
    r=await picked(()=>page.locator('.cities').getByRole('button',{name:'全国不限',exact:true}).click(),{status:'upcoming'});assert.ok(!r.query.city);
    await chooseCity('北京','北京全市',{city:'北京'});
    await openFilter('比赛时间');const beforeYear=raceRequests.length;
    const historyYear=page.getByRole('navigation',{name:'年份导航'}).getByRole('button',{name:(yr-4)+'年',exact:true});
    assert.equal(await historyYear.count(),1,'API historical months extend the default year range');await historyYear.click();
    assert.equal(await historyYear.getAttribute('aria-pressed'),'true','an API historical year can be browsed');
    assert.equal(raceRequests.length,beforeYear,'historical year navigation also avoids a race query');
    await page.getByRole('navigation',{name:'年份导航'}).getByRole('button',{name:yr+'年',exact:true}).click();
    assert.equal(raceRequests.length,beforeYear,'year navigation must not query');assert.equal(await drawer.count(),1);assert.equal(await page.locator('.months button').count(),13,'one unrestricted option and twelve months');
    r=await picked(()=>page.locator('.months').getByRole('button',{name:'3月',exact:true}).click(),{city:'北京',month:yr+'-03'});assert.deepEqual(r.data.races.map(r=>r.id),['home-full']);
    await openFilter('比赛时间');assert.equal(await page.getByRole('navigation',{name:'年份导航'}).getByRole('button',{name:yr+'年',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.months').getByRole('button',{name:'3月',exact:true}).getAttribute('aria-pressed'),'true');
    await shot('home-list-time',390);
    r=await picked(()=>page.locator('.months').getByRole('button',{name:'不限时间',exact:true}).click(),{city:'北京'});assert.ok(!r.query.month);await reset();
  });
  await check('Format and public state each apply once without a confirmation step; all states includes past races',async()=>{
    let r=await format('线上赛',{meet:'online'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    await more();assert.equal(await page.getByRole('navigation',{name:'赛事形式'}).getByRole('button',{name:'线上赛',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await drawer.getByRole('button',{name:/^(确认|查看赛事)$/}).count(),0);
    const count=raceRequests.length;await page.getByRole('button',{name:'关闭筛选',exact:true}).click();assert.equal(raceRequests.length,count,'closing is not an extra apply action');
    r=await publicStatus('报名中',{meet:'online',status:'open'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);
    r=await format('全部形式',{status:'open'});assert.ok(!r.query.meet);
    r=await publicStatus('全部状态',{status:'all'});assert.equal(r.data.races.length,6);assert.ok(r.data.races.some(row=>row.id==='home-past'));
    await more();assert.equal(await drawer.getByRole('button',{name:'全部状态',exact:true}).getAttribute('aria-pressed'),'true');await page.getByRole('button',{name:'关闭筛选',exact:true}).click();await reset();
  });
  await check('Every selected condition has an independent clear action and filter updates preserve the page position',async()=>{
    const nav=page.getByRole('navigation',{name:'赛事类型'});
    await listing.evaluate(el=>el.scrollIntoView({block:'start'}));
    await action(()=>nav.getByRole('button',{name:'路跑',exact:true}).click(),{kind:'road'});
    await chooseCity('北京','北京全市',{kind:'road',city:'北京'});
    await chooseMonth(yr,3,{kind:'road',city:'北京',month:yr+'-03'});
    await distance('马拉松',{kind:'road',city:'北京',month:yr+'-03',distance:'full'});
    await format('线下赛',{kind:'road',city:'北京',month:yr+'-03',distance:'full',meet:'offline'});
    await publicStatus('报名中',{kind:'road',city:'北京',month:yr+'-03',distance:'full',meet:'offline',status:'open'});
    assert.equal(await listing.locator('.filter-tag').count(),6);
    await shot('home-list-selected',390);
    await listing.evaluate(el=>el.scrollIntoView({block:'start'}));const top=await page.evaluate(()=>scrollY);assert.ok(top>100,'exercise a scrolled page');
    await more();await picked(()=>page.getByRole('navigation',{name:'赛事形式'}).getByRole('button',{name:'线上赛',exact:true}).click(),{kind:'road',city:'北京',month:yr+'-03',distance:'full',meet:'online',status:'open'});
    assert.ok(Math.abs(await page.evaluate(()=>scrollY)-top)<2,'applying a filter must preserve scrollY even when results become empty');
    const expected={kind:'road',city:'北京',month:yr+'-03',distance:'full',meet:'online',status:'open'};
    for(const [category,label,key] of [['距离','马拉松','distance'],['时间',yr+'年3月','month'],['地点','北京','city'],['类型','路跑','kind'],['形式','线上赛','meet'],['状态','报名中','status']]){
      delete expected[key];if(key==='status')expected.status='upcoming';
      const before=await page.evaluate(()=>scrollY);
      const result=await action(()=>listing.getByRole('button',{name:'取消'+category+'：'+label,exact:true}).click(),expected);
      if(key!=='status')assert.ok(!result.query[key],key+' alone is removed');
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-before)<2,'clearing '+key+' preserves position');
    }
    assert.equal(await listing.locator('.filter-tag').count(),0);assert.equal(await listing.getByRole('button',{name:'清空筛选',exact:true}).count(),0);
  });
  await check('Search ignores active filters without losing them after clearing the query',async()=>{
    await chooseCity('北京','北京全市',{city:'北京'});
    const search=page.getByRole('searchbox',{name:'搜索赛事名称或城市',exact:true});
    await search.fill('云上越野');
    const r=await action(()=>search.press('Enter'),{q:'云上越野',status:'all'});assert.deepEqual(r.data.races.map(r=>r.id),['home-trail']);assert.ok(!r.query.city&&!r.query.kind&&!r.query.month&&!r.query.meet&&!r.query.distance);
    await action(()=>page.locator('.results-back').click(),{city:'北京'});await reset();
  });
  await check('Following remains independent from the card navigation and personal plan',async()=>{
    const row=listing.locator('.race-card-shell').filter({hasText:entries[3][1]});
    await row.getByRole('button',{name:'关注'+entries[3][1],exact:true}).click();
    await row.getByRole('button',{name:'取消关注'+entries[3][1],exact:true}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/marathon/');assert.equal((await read('/me')).plans.length,3);
    assert.ok((await read('/me')).followedRaces.some(r=>r.id==='home-wait'));
    await page.reload({waitUntil:'networkidle'});await row.getByRole('button',{name:'取消关注'+entries[3][1],exact:true}).waitFor();
    await row.getByRole('button',{name:'取消关注'+entries[3][1],exact:true}).click();await row.getByRole('button',{name:'关注'+entries[3][1],exact:true}).waitFor();
  });
  await check('Small screens and desktop retain readable labels and accessible actions',async()=>{
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:1000});await page.goto(home,{waitUntil:'networkidle'});await page.locator('.race-card-shell').first().waitFor();
      await shot('home-list-default',width);
      const originalOverflow=await page.evaluate(()=>document.body.style.overflow);
      await more();await auditDialog(width);await shot('home-list-filters',width);
      await page.getByRole('button',{name:/关闭筛选|关闭/}).click();
      await page.waitForFunction(value=>!document.querySelector('.home-filter-sheet')&&document.body.style.overflow===value,originalOverflow);
      assert.equal(await listing.getByRole('button',{name:'更多筛选',exact:true}).evaluate(element=>document.activeElement===element),true,'Closing restores focus to the filter trigger');
      for(const name of ['比赛地点','比赛时间']){
        await openFilter(name);await auditDialog(width);
        for(const option of await drawer.locator('button').all()){
          await option.scrollIntoViewIfNeeded();const box=await option.boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1&&box.height>=43.5,name+' controls remain reachable');
        }
        await page.getByRole('button',{name:'关闭筛选',exact:true}).click();
      }
      await more();await page.keyboard.press('Escape');
      await page.waitForFunction(value=>!document.querySelector('.home-filter-sheet')&&document.body.style.overflow===value,originalOverflow);
      assert.equal(await listing.getByRole('button',{name:'更多筛选',exact:true}).evaluate(element=>document.activeElement===element),true,'Escape restores focus to the filter trigger');
      await page.locator('.finder-keyword').fill('云上越野');
      await action(()=>page.locator('.finder-submit').click(),{q:'云上越野'});await shot('home-list-search',width);
    }
    for(const [width,height] of [[320,780],[390,844]]){
      await page.setViewportSize({width,height});await page.goto(home,{waitUntil:'networkidle'});await more();
      for(const option of await drawer.locator('button').all()){
        await option.scrollIntoViewIfNeeded();const metrics=await option.evaluate(el=>{const r=el.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
        assert.ok(metrics.left>=-1&&metrics.right<=width+1&&metrics.top>=0&&metrics.bottom<=height+1&&metrics.height>=43.5&&metrics.hit,'short-screen options must be reachable: '+JSON.stringify(metrics));
      }
      await page.getByRole('button',{name:'关闭筛选',exact:true}).click();
    }
  });
  const guest=await browser.newContext({viewport:{width:390,height:1000}});await guest.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await check('Guest following returns through login without creating personal data',async()=>{
    const p=await guest.newPage();await p.goto(home,{waitUntil:'networkidle'});const row=p.locator('.race-card-shell').filter({hasText:entries[3][1]});await row.getByRole('button',{name:'关注'+entries[3][1],exact:true}).click();await p.waitForURL('**/marathon/mine');
    assert.equal(await p.evaluate(()=>localStorage.getItem('marathon_return_after_login')),'/races/home-wait?follow=1');assert.equal((await read('/me')).plans.length,3);
  });
  await check('Guest account creation returns to the same search and reopens the selected plan', async () => {
    const p = await guest.newPage();
    await p.goto(home, {waitUntil:'networkidle'});
    await p.getByRole('searchbox', {name:'搜索赛事名称或城市'}).fill('北京城郊');
    await p.getByRole('button', {name:'查找赛事'}).click();
    const row = p.locator('.race-card-shell').filter({hasText:entries[3][1]});
    await row.getByRole('button', {name:'添加参赛计划'}).click();
    const path = p.url();
    const dialog = p.getByRole('dialog');
    await dialog.getByRole('button', {name:'登录后添加计划'}).click();
    await p.waitForURL('**/marathon/mine');
    await p.getByRole('button', {name:'注册账号'}).click();
    await p.getByRole('textbox', {name:'昵称'}).fill('首页计划验收');
    await p.getByPlaceholder('密码，至少 8 位').fill('local-fixture-password');
    await p.getByPlaceholder('再输入一次密码').fill('local-fixture-password');
    await p.getByRole('checkbox', {name:/我已阅读/}).check();
    await p.getByRole('button', {name:'注册', exact:true}).click();
    await p.waitForURL(path);
    await dialog.getByText(entries[3][1], {exact:true}).waitFor();
    assert.equal(await p.locator('.race-card-shell').count(), 1);
    await dialog.getByRole('radio', {name:'马拉松', exact:true}).check();
    await dialog.getByRole('button', {name:'保存计划'}).click();
    await dialog.waitFor({state:'hidden'});
    assert.ok((await row.getByRole('button', {name:/我的计划/}).innerText()).includes('马拉松'));
    await p.close();
  });
  await guest.close();assert.deepEqual(report.errors,[]);report.passed=true;await context.close();
}
main().catch(error => { report.error = error.stack; process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (vite) await vite.close();
  if (server) await new Promise(resolve => server.close(resolve));
  db.close();
  fs.rmSync(temporary, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});
