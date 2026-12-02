const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const {importRecentRaceNews, reviseManagedRaceNews} = require('../../scripts/import-recent-race-news.cjs');

test('editorial revision updates owned copy once and preserves operator changes, withdrawals and source identities', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'desk-revision-'));
  t.after(() => fs.rmSync(tmp,{recursive:true,force:true}));
  const db = new Database(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE races(id TEXT PRIMARY KEY,name TEXT,city TEXT,race_date TEXT);
    INSERT INTO races VALUES ('fixture','试跑','试城','2026-12-06');
    CREATE TABLE news(id INTEGER PRIMARY KEY,race_id TEXT,title TEXT,summary TEXT,body TEXT,source TEXT,url TEXT,article_key TEXT,published_at TEXT,created_at TEXT,updated_at TEXT);
    CREATE TABLE news_submissions(id INTEGER PRIMARY KEY);`);
  const input = [1,2,3,4].map(n => ({title:'当届安排'+n,body:'本届线路从体育场出发。'.repeat(8),summary:'原摘要',source:'赛事编辑部',sourceUrl:'https://example.com/'+n,race:{raceId:'fixture',city:'试城',raceDate:'2026-12-06',name:'试跑'},publishedAt:'2026-12-02'}));
  assert.equal(reviseManagedRaceNews(db,input),0);
  importRecentRaceNews(db,input,{editionDispatch:true,dryRun:false,backupFile:path.join(tmp,'before.json'),now:'2026-12-02'});
  db.exec("UPDATE news SET body='作者补采稿' WHERE id=2; DELETE FROM news WHERE id=3; DELETE FROM recent_race_news_import_state WHERE news_id=4");
  const edits = input.map(a => ({...a,title:'分组发枪安排',summary:'两组相隔半小时',body:'本届两组分别出发。'.repeat(9)}));
  assert.equal(reviseManagedRaceNews(db,edits),1);
  const result=db.prepare('SELECT * FROM news WHERE id=1').get();
  assert.equal(result.title,edits[0].title);
  assert.equal(result.published_at,'2026-12-02');
  assert.equal(result.url,input[0].sourceUrl);
  assert.equal(reviseManagedRaceNews(db,edits),0);
  assert.equal(db.prepare('SELECT body FROM news WHERE id=2').pluck().get(),'作者补采稿');
  assert.equal(db.prepare('SELECT count(*) FROM news').pluck().get(),3);
  assert.equal(db.prepare('SELECT title FROM news WHERE id=4').pluck().get(),input[3].title);
});


test('the Guangzhou 100 report keeps all three starts and the matching overnight cutoffs', () => {
  const article = require('../../shared/race-news-edition-desk.json').articles.find(row => row.race.raceId === 'zuiku-41753');
  assert.match(article.title, /三枪/);
  for (const time of ['19时30分','第二枪20时出发','20时30分','22时关门','22时30分','23时关门','26小时30分']) {
    assert.ok(article.body.includes(time), time);
  }
});

test('headlines and teasers do not reappear as body paragraphs or generated race-calendar rows', () => {
  const articles = [
    ...require('../../shared/race-news-edition-desk.json').articles,
    ...require('../../shared/recent-race-news-20261112.json'),
  ];
  for (const {title, summary, body} of articles) {
    assert.ok(!body.includes(title), 'headline pasted into copy: ' + title);
    assert.ok(!body.includes(summary), 'teaser pasted into copy: ' + title);
    assert.doesNotMatch(body, /安排在.{2,100}举行。|当届报名费为|这一站的报名截止日为|赛前计划接纳/, title);
  }
  const {articles: desk} = require('../../shared/race-news-edition-desk.json');
  for (const title of ['南香山', '杭州亲子欢乐跑', '南昌赣江半马']) {
    const row = desk.find(article => article.title.includes(title));
    const fees = row.body.match(/\d+(?:\.\d+)?元/g) || [];
    assert.equal(new Set(fees).size, fees.length, title + ' repeats the same price');
  }
});
