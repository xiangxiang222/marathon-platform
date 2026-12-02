const { createHash } = require('node:crypto');
const { installImportState, canUpgradeGenerated, rememberImport } = require('./content-import-state');
const desk = require('../../shared/content-starter-articles.json');

function copyHash({title, summary, body}) {
  return createHash('sha256').update(JSON.stringify([title, summary, body])).digest('hex');
}

function applyReviewedArticleCopy(db, articles = desk) {
  installImportState(db);
  const byUrl = db.prepare("SELECT * FROM content_articles WHERE source_url=? AND category='industry' AND club_id IS NULL AND status='published'");
  const edit = db.prepare('UPDATE content_articles SET title=?, summary=?, body=?, updated_at=? WHERE id=?');
  return db.transaction(() => {
    let changed = 0;
    const stamp = new Date().toISOString();
    for (const article of articles) {
      if (!article.previousCopyHash) continue;
      for (const row of byUrl.all(article.sourceUrl)) {
        if (copyHash(row) !== article.previousCopyHash || !canUpgradeGenerated(db, row)) continue;
        edit.run(article.title, article.summary, article.body, stamp, row.id);
        rememberImport(db, row.id, stamp);
        changed++;
      }
    }
    return changed;
  }).immediate();
}

module.exports = { applyReviewedArticleCopy, copyHash };
