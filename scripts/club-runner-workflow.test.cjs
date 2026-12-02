const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => readFileSync(path.join(__dirname, '..', name), 'utf8');

test('A guest can discover a public club and search a city without requesting personal memberships', async () => {
  const requests = []; let page;
  const wx = { pageScrollTo() {}, navigateTo() {} };
  vm.runInNewContext(read('miniprogram/pages/clubs/clubs.js'), { Page(p){page=p},getApp:()=>({globalData:{token:''}}),wx,clearTimeout,setTimeout,require(name){
    if(name==='../../utils/club-identity')return {publicClub: row=>row};
    if(name==='../../utils/request')return {ready:()=>false,request:async url=>{requests.push(url);return {clubs:[{id:101,name:'江畔跑团'}],total:1,pages:1,page:1}}};
    throw Error(name);
  }});
  page.setData = patch=>Object.assign(page.data,patch);page.onShow();await new Promise(r=>setImmediate(r));
  assert.equal(page.data.openClubs[0]?.name,'江畔跑团');
  page.onSearchCity({detail:{value:'上海'}});await page.search();assert.ok(requests.some(url=>url.includes('city='+encodeURIComponent('上海'))));assert.ok(!requests.includes('/me'));
});

test('Both club race boards offer a member-facing race finder that opens the private plan for the current club',()=>{
  for(const [file,route] of [['web/src/views/Club.vue',/plan: ?['"]1['"]/],['miniprogram/pages/club/club.wxml',/plan=1/]]){const template=read(file);assert.match(template,/查找要参加的赛事/);assert.match(template,route);}
});

test('The directory offers direct navigation to discovery and memberships on both platforms',()=>{
  for(const file of ['web/src/views/Sport.vue','miniprogram/pages/clubs/clubs.wxml']){assert.ok(read(file).includes('directory-jumps'),file);}
});

test('Native club-to-race navigation carries plan, clubId and outings as actual query keys',()=>{
  const template=read('miniprogram/pages/club/club.wxml');
  const urls=[...template.matchAll(/url="(\/pages\/race\/race\?[^"\n]+)"/g)].map(match=>match[1]);
  const plan=urls.find(url=>url.includes('plan=1')), outing=urls.find(url=>url.includes('outings=1'));
  for(const [href,flag] of [[plan,'plan'],[outing,'outings']]){const params=new URL(href,'https://local.invalid').searchParams;assert.equal(params.get(flag),'1');assert.equal(params.get('clubId'),'{{club.id}}');}
});
