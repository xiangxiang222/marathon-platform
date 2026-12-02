const test = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { installContent } = require('../src/content');
const { importStarters } = require('../../scripts/import-content-starters.cjs');
const { applyReviewedArticleCopy, copyHash } = require('../src/content-copy-review');

test('published copy is amended once without inserting missing articles or touching later edits, club articles or withdrawals', () => {
  const db = new Database(':memory:');
  try {
    installContent(db);
    const originals = ['accept','edit','archive','club','missing','ahead'].map(key => ({
      title:key, summary:'旧摘要', body:'首发正文', source:'编辑部', sourceUrl:'https://example.org/'+key,
      category:'industry', rights:'digest', publishedAt:'2026-01-12', featured:true
    }));
    const revisions = originals.map(row => ({...row, title:row.title+'赛事回顾', summary:'新摘要', body:'经核对的正文',previousCopyHash:copyHash(row)}));
    importStarters(db, originals.filter(row => row.title !== 'missing'));
    db.prepare("UPDATE content_articles SET summary='编辑补充了交通安排' WHERE title='edit'").run();
    db.prepare("UPDATE content_articles SET status='archived' WHERE title='archive'").run();
    db.prepare("UPDATE content_articles SET club_id=1 WHERE title='club'").run();
    importStarters(db,[{...originals[5], body:'又一次采集后的更新'}], {upgradeGenerated:true});
    const row=title=>db.prepare('SELECT * FROM content_articles WHERE title=?').get(title);
    const published=row('accept');
    assert.equal(applyReviewedArticleCopy(db,revisions),1);
    assert.equal(applyReviewedArticleCopy(db,revisions),0);
    const result=row('accept赛事回顾');
    for(const key of ['id','published_at','created_at','featured','source_url','cover_url','source_refs']) assert.equal(result[key],published[key]);
    assert.equal(result.body,'经核对的正文');
    assert.equal(row('edit').summary,'编辑补充了交通安排');
    assert.equal(row('archive').status,'archived');
    assert.equal(row('club').body,'首发正文');
    assert.equal(row('ahead').body,'又一次采集后的更新');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM content_articles').get().n,5);
  } finally { db.close(); }
});
