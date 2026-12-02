const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../src/index');
const { getDb } = require('../src/db');
const { homeEdition } = require('../src/home-edition');

const at = day => new Date(day + 'T07:00:00+08:00');
const db = getDb();
function addRace(id, name, city, date, extra = {}) {
  db.prepare('INSERT INTO races(id,name,city,race_date,province,place,deadline,distances,source,kinds,guide_text) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(id,name,city,date,'','','',extra.distances || 'full',extra.source || '',extra.kinds || '',extra.guide || '');
}
function addNews(raceId, title, date, url = 'https://example.org/marathon/notice') {
  return Number(db.prepare('INSERT INTO news(race_id,title,summary,body,source,url,published_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(raceId,title,'摘要','完整的已发布正文。','赛事编辑部',url,date,date,date).lastInsertRowid);
}
function isolated(fn) {
  const work = db.transaction(() => {
    db.prepare('DELETE FROM news').run();
    db.prepare('DELETE FROM races').run();
    fn();
    throw rollback;
  });
  const rollback = new Error('rollback');
  try { work(); } catch (error) { if (error !== rollback) throw error; }
}

test('the public edition endpoint supplies a closed shape and a real athlete detail', async () => {
  const response = await request(app).get('/marathon/api/home/edition').expect(200);
  assert.deepEqual(Object.keys(response.body).sort(), ['athlete','cover','covers','news']);
  const athlete = response.body.athlete;
  assert.ok(athlete.id && athlete.name);
  assert.match(athlete.pb,/^\d:\d{2}:\d{2}$/);
  const details = await request(app).get('/marathon/api/content/profiles/'+athlete.id).expect(200);
  assert.equal(details.body.profile.personalBest,athlete.pb);
});

test('the nearest race day features each city once with its own report and detail link', () => isolated(() => {
  addRace('other-name','2026深圳南山半程马拉松','深圳','2026-12-03',{distances:'half'});
  addRace('other-trail','2026深圳马拉松','深圳','2026-12-06',{kinds:'trail'});
  addRace('fake','2026深圳马拉松','深圳','2026-12-06',{source:'【模拟】内部资料'});
  addRace('sh','2026上海马拉松','上海','2026-12-06');
  addRace('sz','2026深圳马拉松','深圳','2026-12-06');
  addRace('sz-duplicate','2026深圳马拉松','深圳','2026-12-06');
  addRace('gz','2026广州马拉松','广州','2026-12-20');
  const published = addNews('sz','深圳起点交通安排','2026-12-02');
  const shanghaiNews = addNews('sh','上海终点会合安排','2026-12-01');
  addNews('sz','【模拟】空白通告','2026-12-02');
  addNews('sz','未来稿','2026-12-03');
  addNews('fake','内部模拟','2026-12-02');
  const issue = homeEdition(db,at('2026-12-02'));
  assert.deepEqual(issue.cover, {kind:'race',cityKey:'shenzhen',archiveId:'shenzhen',edition:'2026',raceId:'sz',title:'2026深圳马拉松',city:'深圳',date:'2026-12-06',distances:['full']});
  assert.equal(issue.news.id,published);
  assert.equal(issue.news.raceId,'sz');
  assert.equal(issue.news.date,'2026-12-02');
  assert.deepEqual(issue.covers.map(c => [c.raceId,c.news.id]),[['sz',published],['sh',shanghaiNews]]);
  assert.deepEqual(homeEdition(db,at('2026-12-07')).covers.map(c => c.raceId),['gz']);
  db.prepare("DELETE FROM news WHERE race_id='sh'").run();
  assert.equal(homeEdition(db,at('2026-12-02')).covers[1].news,null);
  db.prepare("UPDATE races SET guide_text='赛事已取消。' WHERE city='深圳'").run();
  assert.equal(homeEdition(db,at('2026-12-02')).cover.raceId,'sh');
}));

test('missing or conflicting edition dates produce an explicitly undated archive and no invented news', () => isolated(() => {
  addRace('sz','2026深圳马拉松','深圳','2026-12-04');
  addRace('sz-old','2025深圳马拉松','深圳','2025-12-07');
  addNews('sz-old','去年的路线','2025-11-29');
  const issue = homeEdition(db,at('2026-12-02'));
  assert.equal(issue.cover.kind,'archive');
  assert.ok(issue.cover.archiveId);
  assert.equal(issue.cover.raceId,'');
  assert.equal(issue.cover.date,'');
  assert.deepEqual(issue.cover.distances,[]);
  assert.equal(issue.covers.length,1);
  assert.equal(issue.covers[0].kind,'archive');
  assert.equal(issue.news,null);
}));

test('unlinked candidates, unpublished dates and explicitly labelled staff demos cannot fill a news slot', () => isolated(() => {
  addRace('sz','2026深圳马拉松','深圳','2026-12-06');
  addNews('missing','没有对应公开赛事','2026-12-02');
  addNews('sz','【测试】模板','2026-12-02');
  addNews('sz','未来的刊发日','2026-12-03');
  assert.equal(homeEdition(db,at('2026-12-02')).news,null);
  const approved = addNews('sz','交通信息编辑部独立采写','2026-12-02','');
  assert.equal(homeEdition(db,at('2026-12-02')).news.id,approved);
}));

test('a single cover keeps the general news slot available to existing clients', () => isolated(() => {
  addRace('sh','2026上海马拉松','上海','2026-12-06');
  addRace('gz','2026广州马拉松','广州','2026-12-20');
  const guangzhou = addNews('gz','广州赛前安排','2026-12-02');
  const edition = homeEdition(db,at('2026-12-02'));
  assert.equal(edition.cover.raceId,'sh');
  assert.equal(edition.covers[0].news,null);
  assert.equal(edition.news.id,guangzhou);
}));

test('past edition names and other towns with the same event name never fill the cover', () => isolated(() => {
  addRace('old-title','2025深圳马拉松','深圳','2026-12-06');
  addRace('empty-city','2026深圳马拉松','','2026-12-06');
  assert.equal(homeEdition(db,at('2026-12-02')).cover.kind,'archive');
}));

test('empty then restored athlete publications are visible immediately to repeated reads', () => isolated(() => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'home-athlete-edition-'));
  const previous = process.env.CONTENT_DATA_DIR;
  const file = path.join(directory,'china-marathon-feature.json');
  try {
    process.env.CONTENT_DATA_DIR = directory;
    fs.writeFileSync(file,'[]');
    assert.equal(homeEdition(db,at('2026-12-02')).athlete,null);
    const source = require('../../shared/china-marathon-feature.json').athletes[0];
    fs.writeFileSync(file,JSON.stringify([source]));
    const edition = homeEdition(db,at('2026-12-02'));
    assert.equal(edition.athlete.id,source.id);
    db.prepare("INSERT INTO content_profiles(id,type,origin,public_state,created_by,created_at,updated_at) VALUES(?,'athlete','collected','withdrawn','staff','','')").run(source.id);
    assert.equal(homeEdition(db,at('2026-12-02')).athlete,null);
  } finally {
    if (previous === undefined) delete process.env.CONTENT_DATA_DIR;
    else process.env.CONTENT_DATA_DIR = previous;
    fs.rmSync(directory,{recursive:true,force:true});
  }
}));
