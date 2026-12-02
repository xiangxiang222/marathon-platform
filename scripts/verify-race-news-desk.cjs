'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const desk = require('../shared/race-news-edition-desk.json');
const prior = require('../shared/recent-race-news-20261112.json');
const root = process.env.RACE_NEWS_PUBLIC_ROOT || 'https://togetherbetter.cn/marathon';
const output = path.resolve(process.argv[2] || 'design/reviews/runner-workflows/news/publication.json');

async function get(endpoint) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(root+endpoint,{signal:AbortSignal.timeout(12000)});
      if (!response.ok) throw Error(response.status+' '+endpoint);
      return await response.json();
    } catch (error) { last = error; }
  }
  throw last;
}

async function main() {
  const list = await get('/api/news?page=1&pageSize=100');
  const visible = list.news.slice();
  for (let page = 2; page <= list.pages; page++) {
    const next = await get('/api/news?pageSize=100&page='+page);
    visible.push(...next.news);
  }
  assert.equal(new Set(visible.map(row=>row.id)).size,list.total);
  const byKey = new Map(visible.map(row=>[row.key,row]));
  const receipt = [];
  const localOnly = [];
  const existing = [];
  const queue = desk.articles.slice();
  const keyFor = url => 'race-news-'+crypto.createHash('sha256').update(new URL(url).href).digest('hex').slice(0,20);
  async function readPublication(article, row) {
    const data = (await get('/api/news/'+row.id)).news;
    for (const field of ['title','body','summary','publishedAt']) assert.equal(data[field],article[field],article.race.raceId+' '+field);
    assert.equal(data.raceId,article.race.raceId);
    assert.ok([article.race.raceDate,article.race.revisedRaceDate].includes(data.raceDate));
    for(const field of ['url','sourceUrl','sourceRefs']) assert.equal(data[field],undefined);
    assert.doesNotMatch(data.body+' '+data.summary,/https?:\/\/|来源[：:]|出处[：:]|新华社|人民网记者|《.{1,12}日报》|现场报道记录/);
    return {raceId:data.raceId,id:data.id,title:data.title,publicUrl:root+'/news/'+data.id,apiRaceDate:data.raceDate,bodySha256:crypto.createHash('sha256').update(data.body).digest('hex')};
  }
  async function verify() {
    while (queue.length) {
      const article = queue.shift();
      const row = byKey.get(keyFor(article.sourceUrl));
      if (!row) {
        localOnly.push({raceId:article.race.raceId,title:article.title});
        continue;
      }
      receipt.push(await readPublication(article,row));
    }
  }
  await Promise.all(Array.from({length:4},verify));
  for(const article of prior) {
    const row=byKey.get(keyFor(article.sourceUrl));
    assert.ok(row,article.title);
    existing.push(await readPublication(article,row));
  }
  receipt.sort((a,b)=>a.id-b.id);
  localOnly.sort((a,b)=>a.raceId.localeCompare(b.raceId));
  fs.writeFileSync(output,JSON.stringify({verifiedAt:new Date().toISOString(),publicRoot:root,publicNewsCount:list.total,originalArticles:existing,newArticles:receipt,notPublished:localOnly},null,2)+'\n');
  console.log(JSON.stringify({publicTotal:list.total,readBack:receipt.length,prior:existing.length,notPublished:localOnly.length}));
}

main().catch(err=>{console.error(err);process.exitCode=1;});
