'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname,'..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(),'archive-journal-'));
const out = path.join(root,'design','previews','race-journal-20261202','web');
const tabs = ['概况','参赛','赛道','成绩','图鉴','动态'];
const ids = ['overview','entry','route','results','gallery','updates'];
Object.assign(process.env,{NODE_ENV:'test',BASE_PATH:'/marathon',MARATHON_DB:path.join(temp,'archive.sqlite'),MARATHON_MEDIA:path.join(temp,'media'),CONTENT_DATA_DIR:path.join(temp,'content'),ADMIN_TOKEN:'local-archive-preview'});
fs.mkdirSync(out,{recursive:true});
const {app} = require('../server/src/index');
let api,vite,browser;
async function recordDetails(origin) {
  const destination = path.join(root,'docs','editorial','race-journal-20261202','details');
  fs.mkdirSync(destination,{recursive:true});
  const context=await browser.newContext({viewport:{width:1440,height:960},deviceScaleFactor:1,reducedMotion:'reduce'});
  const page=await context.newPage();
  for(const race of ['beijing','wuxi']){
    await page.goto(origin+'/marathon/race-catalog/'+race+'?tab=results',{waitUntil:'domcontentloaded'});
    const section=page.locator('.archive-records');
    await section.locator('.record-crown').first().waitFor();
    const record=section.locator('.archive-record').first();
    assert.match(await record.innerText(),/\d{4}-\d{2}-\d{2}/);
    await record.locator('summary').click();
    await section.scrollIntoViewIfNeeded();
    await section.screenshot({path:path.join(destination,race+'-record.png'),animations:'disabled'});
    if(race==='wuxi'){
      const point=page.locator('.result-figure button.point-row').filter({hasText:'2025'});
      await point.click();
      const dialog=page.locator('dialog[open]');
      assert.match(await dialog.innerText(),/Samsom AMARE/);
      assert.match(await dialog.innerText(),/枪时/);
      assert.ok(await dialog.locator('a').count() >= 2);
      await dialog.screenshot({path:path.join(destination,'wuxi-2025-winner.png'),animations:'disabled'});
    }
  }
  await page.goto(origin+'/marathon/race-catalog/guangzhou?tab=route&year=2026',{waitUntil:'domcontentloaded'});
  const revision=page.locator('.route-revision');
  await revision.getByRole('heading',{name:'官方路段变更对照'}).waitFor();
  assert.deepEqual(await revision.locator('.revision-columns h4').allTextContents(),['2025 年赛道','2026 年赛道']);
  assert.ok((await revision.locator('.revision-columns p').allTextContents()).every(text=>text.trim().length>0));
  await page.setViewportSize({width:390,height:844});
  assert.ok(await revision.evaluate(e=>e.scrollWidth<=e.clientWidth));
  await revision.getByRole('button',{name:/改线依据/}).click();
  assert.ok(await page.locator('dialog[open] a').count()>0);
  await context.close();
}
async function verify() {
  api=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));});
  const apiOrigin='http://127.0.0.1:'+api.address().port;
  const {createServer}=await import(pathToFileURL(path.join(root,'web/node_modules/vite/dist/node/index.js')).href);
  vite=await createServer({root:path.join(root,'web'),configFile:path.join(root,'web/vite.config.js'),cacheDir:path.join(temp,'vite'),server:{host:'127.0.0.1',port:0,proxy:{'/marathon/api':apiOrigin}}});
  await vite.listen();
  const origin='http://127.0.0.1:'+vite.httpServer.address().port;
  browser=await chromium.launch({channel:'chrome',headless:true});
  if(process.argv.includes('--details')) return recordDetails(origin);
  const catalog=await (await fetch(apiOrigin+'/marathon/api/race-catalog')).json();
  const errors=[],checks=[];
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:960},deviceScaleFactor:1,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    for(const race of catalog.races){
      const sample=['beijing','wuxi'].includes(race.id);

      if(sample){
        await page.goto(origin+'/marathon/race-catalog',{waitUntil:'domcontentloaded'});
        await page.locator('.archive-directory-card').filter({has:page.getByRole('heading',{name:race.name,exact:true})}).click();
      } else await page.goto(origin+'/marathon/race-catalog/'+race.id,{waitUntil:'domcontentloaded'});
      await page.locator('.reader-index').waitFor();
      const view=async index=>{
        await page.locator('.main-tabs button').nth(index).click();
        await page.waitForFunction(label=>document.querySelector('.main-tabs button[aria-selected=true]')?.textContent===label,tabs[index]);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth ? [...document.querySelectorAll('.page-content *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,10).map(e=>[e.className,e.tagName,e.getBoundingClientRect().right]):[]);assert.deepEqual(overflow,[],race.id+' '+tabs[index]+' overflow '+JSON.stringify(overflow));
        {
          await page.evaluate(()=>{window.scrollTo({top:0,behavior:'instant'});});
          await page.locator('.jacket-art img').evaluate(img=>img.decode());
          assert.ok((await page.locator('.jacket-art img').getAttribute('src')).endsWith('/covers/'+race.id+'.jpg'));
          await page.screenshot({path:path.join(out,`${race.id}-${ids[index]}-${width}.png`),animations:'disabled'});
        }
      };
      for(let i=0;i<6;i++){
        await view(i);
        if(i===1){
          const chooser=page.getByLabel('选择参赛年份',{exact:true});
          assert.equal(await chooser.inputValue(),await chooser.locator('option').first().getAttribute('value'),race.id+' opens on latest entry year');
        }
      }
      const head=await page.locator('.lead-news h3').textContent();
      const source=await (await fetch(apiOrigin+'/marathon/api/race-catalog/'+race.id)).json();
      assert.ok(source.archive.news.some(article=>article.title===head),race.id+' displays a curated news lead');
      if(sample){
        for(const [channel,label] of [['news','相关新闻'],['stories','赛事故事']]){
          await page.locator('.subnav').getByRole('button',{name:label,exact:true}).click();
          await page.getByLabel('选择动态年份').selectOption('2025');
          await page.waitForFunction(channel=>new URL(location.href).searchParams.get('type')===channel&&new URL(location.href).searchParams.get('year')==='2025',channel);
          await page.reload({waitUntil:'domcontentloaded'});
          await page.locator('.main-tabs').waitFor();
          assert.equal(await page.getByLabel('选择动态年份').inputValue(),'2025');
          assert.equal(await page.locator('.subnav button[aria-pressed=true]').textContent(),label);
        }
        await page.getByLabel('选择动态年份').selectOption('');
        await page.getByRole('button',{name:'全部动态',exact:true}).click();
        await view(0);
        await page.locator('.reader-index button').nth(0).click();
        const rules=page.locator('.qualification');
        await rules.getByText('参赛资格',{exact:true}).waitFor();
        assert.match(await rules.innerText(),/20周岁/);
        assert.match(await rules.innerText(),/200元/);
        await rules.locator('.source-action').click();
        assert.ok(await page.locator('dialog[open] a').count()>0);
        await page.getByLabel('关闭',{exact:true}).click();
        const yearSelect=page.getByLabel('选择参赛年份',{exact:true});
        const oldest=await yearSelect.locator('option').last().getAttribute('value');
        await yearSelect.selectOption(oldest);
        await page.waitForFunction(year=>new URL(location.href).searchParams.get('year')===year,oldest);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.locator('.main-tabs').waitFor();
        assert.equal(await yearSelect.inputValue(),oldest);
        await view(0);
        await page.locator('.reader-index button').nth(1).click();
        await page.locator('.focus-jump').click();
        const names={'beijing':'到冰丝带还要留一段','wuxi':'校内连续转向'};
        await page.locator('.route-book article.focus').getByText(names[race.id],{exact:true}).waitFor();
        assert.ok(await page.locator('.route-book article.focus').first().evaluate(e=>e.getBoundingClientRect().top<innerHeight));
        await view(0);
        await page.locator('.reader-index button').nth(2).click();
        const plot=page.locator('.result-figure');
        if(race.id==='wuxi'){
          const years=await plot.locator('button.point-row span:first-child').allTextContents();
          assert.ok(years.includes('2025')&&years.includes('2026'),'锡马公开组冠军必须能跨两届比较');
          await plot.locator('button.point-row').filter({hasText:'2025'}).click();
          assert.match(await page.locator('dialog[open]').innerText(),/Samsom AMARE/);
          await page.getByLabel('关闭',{exact:true}).click();
        }
        await plot.getByRole('button',{name:'女子',exact:true}).click();
        await plot.getByLabel('排名',{exact:true}).selectOption('中国籍');
        await plot.locator('.point-row:is(button)').first().click();
        assert.match(await page.locator('dialog[open]').innerText(),/中国籍.*女子第1名/);
        assert.ok(await page.locator('dialog[open] a').count()>0);
        await page.getByLabel('关闭',{exact:true}).click();
        checks.push({race:race.id,width,paths:['qualification and fee → source','course → roadbook','results → women → Chinese ranking → sourced point']});
      }
      console.log(width,race.id);
    }
    await context.close();
  }
  assert.deepEqual(errors,[]);
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const index=catalog.races.map(r=>{
    const cells=ids.map((tab,i)=>'<td><a href="'+r.id+'-'+tab+'-390.png">'+tabs[i]+' 窄屏</a><br><a href="'+r.id+'-'+tab+'-1440.png">桌面</a></td>').join('');
    return '<tr><th>'+escape(r.name)+'</th>'+cells+'</tr>';
  }).join('');
  fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>赛事档案 · 网页截图</title><style>body{max-width:1000px;margin:40px auto;padding:0 16px;font:16px/1.7 system-ui;color:#263b32;background:#faf8f2}section{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:10px;border-bottom:1px solid #c1cdc4;white-space:nowrap}a{color:#385f58}</style><h1>赛事档案 · 网页截图</h1><p>17 场赛事，六个页面。窄屏 390 × 844，桌面 1440 × 960。</p><section><table><tbody>'+index+'</tbody></table></section></html>');
  fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({
    cities:catalog.races.map(r=>r.id),widths:[390,1440],tabs:ids,screenshots:catalog.races.length*ids.length*2,
    cityChecks:['six tabs','latest entry edition','cover URL and image decoded','no document overflow','newly edited news lead'],
    sampleChecks:['directory entry','registration year persists on reload','news and stories year filters persist on reload'],
    samplePaths:checks,pageErrors:errors
  },null,2));
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await browser?.close();await vite?.close();if(api)await new Promise(r=>api.close(r));fs.rmSync(temp,{recursive:true,force:true});
});
