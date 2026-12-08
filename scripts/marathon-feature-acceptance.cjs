'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const ROOT=path.resolve(__dirname,'..'),OUT=process.env.ATHLETE_FEATURE_REVIEW_DIR||path.join(os.tmpdir(),'marathon-feature-previews'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'marathon-feature-'));
Object.assign(process.env,{NODE_ENV:'test',BASE_PATH:'/marathon',PORT:'0',MARATHON_DB:path.join(temp,'app.sqlite'),MARATHON_MEDIA:path.join(temp,'media'),CONTENT_DATA_DIR:path.join(temp,'content')});
const exists=fs.existsSync;fs.existsSync=f=>path.resolve(String(f))===path.join(ROOT,'.env')?false:exists(f);let app;try{({app}=require('../server/src/index'));}finally{fs.existsSync=exists;}
const report={scope:'Isolated localhost with real reviewed collection, no production writes',checks:[],screenshots:[],errors:[]};let browser,server;
async function main(){fs.mkdirSync(OUT,{recursive:true});server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const origin='http://127.0.0.1:'+server.address().port,base=origin+'/marathon';
 const get=async suffix=>{const r=await fetch(origin+'/marathon/api'+suffix);assert.equal(r.status,200);return r.json();};
 const all=[];for(const gender of ['men','women']){const data=await get('/content/profiles?type=athlete&collection=china-marathon&gender='+gender);assert.equal(data.total,20);assert.equal(data.meta.asOf,gender==='women'?'2026-12-07':'2026-11-17');assert.match(data.meta.rankingNotice,/全马个人最好成绩/);for(const p of data.profiles){assert.equal(p.gender,gender);all.push(p);}}
 assert.equal(new Set(all.map(p=>p.worldAthleticsId)).size,40);
 for(const p of all){const d=await get('/content/profiles/'+p.id);assert.equal(d.profile.article.body,p.article.body);assert.equal(d.profile.personalBest,p.personalBest);assert.ok(p.feature.activityEvidence.some(e=>e.date>=(p.gender==='women'?'2024-12-07':'2024-11-17')&&e.date<=p.feature.asOf));assert.ok(p.feature.sourceCard.facts.length);assert.ok(p.article.body.length>450);const image=await fetch(origin+p.feature.graphicUrl);assert.equal(image.status,200);assert.match(image.headers.get('content-type'),/image\/png/);}
 const season=await get('/content/profiles?type=athlete&gender=men');assert.equal(season.total,100);assert.ok(!season.profiles[0].feature);report.checks.push('40 distinct full articles, linked evidence, activity window, real graphics and legacy season API');
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 for(const width of [320,390,1440]){const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());const page=await ctx.newPage();page.on('pageerror',e=>report.errors.push(e.message));await page.goto(base+'/news?tab=athlete',{waitUntil:'networkidle'});await page.locator('.person-row').first().waitFor();assert.equal(await page.locator('.person-row').count(),20);assert.match(await page.locator('.ranking-note').innerText(),/2026-11-17/);await page.getByRole('button',{name:'女子',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.person-row h3')?.textContent==='张德顺');await page.locator('.person-row').filter({has:page.getByRole('heading',{name:'杨以婷',exact:true})}).waitFor();
 const names=await page.locator('.person-row h3').allTextContents();
 for(const name of ['魏亚楠','白雪','任秀娟','朱晓琳'])assert.ok(!names.includes(name),name);
 assert.deepEqual(names.slice(-4),['许双双','郑小倩','沈妮','杨以婷']);
 await page.screenshot({path:path.join(OUT,'women-'+width+'.png'),fullPage:true});
 await page.goto(base+'/news/profiles/athlete-women-8',{waitUntil:'networkidle'});
 await page.locator('.profile-article-lead').waitFor();
 assert.equal(await page.getByText('现役全马 PB 榜',{exact:true}).count(),0);
 const photos=page.locator('.story-figure');assert.equal(await photos.count(),2);
 for(const figure of await photos.all()){const img=figure.locator('img');await img.scrollIntoViewIfNeeded();await img.evaluate(image=>image.decode());assert.ok(await img.getAttribute('alt'));assert.equal(await figure.locator('figcaption a').count(),0);}
 await page.locator('.profile-portrait img').evaluate(img=>img.decode());assert.equal(await page.locator('.source-box,.inline-citation').count(),0);assert.ok(await page.locator('.article-contents a').count()>0);await page.getByRole('button',{name:'收藏档案',exact:true}).click();assert.equal(await page.getByRole('button',{name:'已收藏',exact:true}).getAttribute('aria-pressed'),'true');await page.reload({waitUntil:'networkidle'});await page.getByRole('button',{name:'已收藏',exact:true}).waitFor();await page.locator('.chapter-index summary').click();await page.locator('.article-contents a').first().click();assert.ok((await page.evaluate(()=>location.hash)).includes('#chapter-'));const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));assert.ok(overflow.scroll<=width+1,JSON.stringify(overflow));await page.screenshot({path:path.join(OUT,'profile-'+width+'.png'),fullPage:true});report.screenshots.push('women-'+width+'.png','profile-'+width+'.png');await ctx.close();}
 assert.deepEqual(report.errors,[]);report.checks.push('320/390/1440px list, gender switch, full reader without research citations, TOC, persistent bookmark and no horizontal overflow');
 const split = await get('/content/profiles?type=athlete&collection=china-marathon&gender=women&division=amateur');
 const runner = split.profiles.at(-1);
 assert.ok(runner);
 const rankingPage = await browser.newPage({ viewport: { width: 390, height: 900 } });
 rankingPage.on('pageerror', error => report.errors.push(error.message));
 await rankingPage.goto(base+'/news?tab=athlete&gender=women&division=amateur', { waitUntil: 'networkidle' });
 assert.equal(await rankingPage.getByRole('button', { name: '大众跑者', exact: true }).getAttribute('aria-pressed'), 'true');
 assert.equal(await rankingPage.locator('.person-row').count(), split.total);
 const row = rankingPage.locator('.person-row').filter({ has: rankingPage.getByRole('heading', { name: runner.name, exact: true }) });
 const search = rankingPage.getByRole('textbox', { name: '搜索运动员姓名' });
 await search.fill(runner.name);
 await search.press('Enter');
 await rankingPage.waitForFunction(() => document.querySelectorAll('.person-row').length === 1);
 assert.equal(Number(await row.locator('.person-number').textContent()), runner.divisionRank);
 assert.match(await row.locator('.person-time').innerText(), new RegExp(runner.divisionRanking.mark));
 await row.click();
 const facts = rankingPage.locator('.competition-facts');
 await facts.waitFor();
 assert.match(await facts.innerText(), new RegExp(runner.competitionIdentity.label));
 assert.match(await facts.innerText(), /女子大众跑者第/);
 assert.equal(await facts.getByRole('link').count(), 0);
 await rankingPage.getByRole('link', { name: /返回资讯列表/ }).click();
 await rankingPage.waitForURL(url => url.searchParams.get('division') === 'amateur' && url.searchParams.get('gender') === 'women');
 await rankingPage.getByRole('button', { name: '专业组', exact: true }).click();
 await rankingPage.waitForURL(url => url.searchParams.get('division') === 'professional');
 await rankingPage.locator('.person-row').first().waitFor();
 await rankingPage.screenshot({ path: path.join(OUT, 'professional-women-390.png') });
 report.screenshots.push('professional-women-390.png');
 await rankingPage.close();
 report.checks.push('Division deep links, fixed ranks during search, and return to the selected board');
 const divisionStories = require('../shared/china-marathon-division-profiles.json');
 const reader = await browser.newPage({ viewport: { width: 390, height: 900 } });
 reader.on('pageerror', error => report.errors.push(error.message));
 for (const [id, story] of Object.entries(divisionStories)) {
   await reader.goto(base + '/news/profiles/' + id, { waitUntil: 'networkidle' });
   const article = reader.locator('.profile-article');
   assert.equal(await article.locator('h2').textContent(), story.title);
   const chapters = story.body.split('\n').filter(line => line.startsWith('## '));
   assert.equal(await article.locator('.md-h2').count(), chapters.length);
   await reader.getByRole('button', { name: '收藏档案', exact: true }).waitFor();
   assert.equal(await reader.locator('.journal-detail a[href^="http"], .story-photo-report').count(), 0);
   const photos = article.locator('.story-figure img');
   assert.equal(await photos.count(), story.figures.length);
   for (const image of await photos.all()) {
     await image.scrollIntoViewIfNeeded();
     await image.evaluate(photo => photo.decode());
     assert.ok(await image.getAttribute('alt'));
   }
   if (story.portrait) {
     const avatar = reader.locator('.profile-portrait img');
     assert.equal(await avatar.getAttribute('src'), story.portrait.src);
     await avatar.evaluate(photo => photo.decode());
   }
 }
 await reader.close();
 report.checks.push('Professional and amateur editorial profiles render inline photos without source links');
 const suppliedProfiles = [
   ['丰配友', '14913520', 4],
   ['何杰', '14795227', 4],
   ['杨绍辉', '14523268', 4],
   ['毛金虎', '14913625', 4],
   ['吴向东', '14430085', 4],
   ['陈天宇', '14694073', 3],
   ['董国建', '14172732', 4],
   ['索朗才仁', '14694176', 3],
   ['王佳浩', '15111707', 5],
   ['李大林', '15182213', 4],
   ['贾俄仁加', '14821206', 4],
   ['杨克古', '14754426', 4],
   ['洪跃', '15058848', 4],
   ['桑吉东知', '14714456', 4],
   ['蒋发坤', '14839796', 2],
   ['高鹏', '14750614', 4],
   ['扎西次仁', '15136844', 4],
   ['解云策', '15073011', 4],
   ['彭建华', '14750662', 5],
   ['苏飞', '14811588', 5],
   ['张德顺', '14693572', 4, '女子'],
   ['次仁措姆', '14663881', 4, '女子'],
   ['路颖', '14752711', 4, '女子'],
   ['李美珍', '14702479', 4, '女子'],
   ['丁常琴', '14334270', 4, '女子'],
   ['夏雨雨', '14714417', 4, '女子'],
   ['朱卿', '15123187', 4, '女子'],
   ['徐冰洁', '14913613', 3, '女子'],
 ];
 for (const [name, athleteId, photoCount, genderLabel] of suppliedProfiles) {
   const page = await browser.newPage({viewport:{width:390,height:900}});
   page.on('pageerror',error=>report.errors.push(error.message));
   await page.goto(base+'/news?tab=athlete',{waitUntil:'networkidle'});
   if (genderLabel) await page.getByRole('button',{name:genderLabel,exact:true}).click();
   const row = page.locator('.person-row').filter({has:page.getByRole('heading',{name,exact:true})});
   const expectedPortrait = '/'+athleteId+'-portrait.webp';
   assert.ok((await row.locator('img').getAttribute('src')).endsWith(expectedPortrait));
   await row.click();
   const portrait = page.locator('.profile-portrait img');
   assert.ok((await portrait.getAttribute('src')).endsWith(expectedPortrait));
   await portrait.evaluate(image=>image.decode());
   const figures = page.locator('.story-figure');
   assert.equal(await figures.count(),photoCount + 1);
   assert.equal(await figures.locator('img[src*="/'+athleteId+'-"]').count(),photoCount);
   for (const figure of await figures.all()) {
     const img = figure.locator('img');
     await img.scrollIntoViewIfNeeded();
     await img.evaluate(image=>image.decode());
     const caption = figure.locator('figcaption');
     assert.equal(await caption.locator('a, span').count(),0);
     assert.ok((await caption.textContent()).trim());
   }
   assert.ok(await page.locator('.profile-article .md-h2').count() >= 8);
   const screenshot = 'profile-'+athleteId+'.png';
   await page.screenshot({path:path.join(OUT,screenshot),fullPage:true});
   report.screenshots.push(screenshot);
   await page.close();
 }
 assert.deepEqual(report.errors,[]);
 report.checks.push(suppliedProfiles.length+' long profiles with supplied portraits, supplied race photos, a results chart and captions without credits');
 report.passed=true;
}
main().catch(e=>{report.passed=false;report.error=e.stack;process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));require('../server/src/db').getDb().close();fs.rmSync(temp,{recursive:true,force:true});fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));});
