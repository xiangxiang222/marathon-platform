const crypto = require('node:crypto');

const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const markerFor = (url,title) => 'starter:' + digest(url + '\n' + title);
const fingerprint = row => digest(JSON.stringify(['title','summary','body','category','club_id','status','source','source_url','cover_url','source_refs','rights','published_at','featured'].map(key=>key==='source_refs'?(row[key] || '[]'):(row[key] ?? null))));
function installImportState(db) {
  db.exec('CREATE TABLE IF NOT EXISTS content_import_state (article_id INTEGER PRIMARY KEY, applied_hash TEXT NOT NULL, updated_at TEXT NOT NULL)');
}
function canUpgradeGenerated(db, row) {
  if (!row || row.status !== 'published' || !String(row.created_by || '').startsWith('starter:') || row.club_id != null) return false;
  const state = db.prepare('SELECT applied_hash FROM content_import_state WHERE article_id=?').get(row.id);
  if (state) return state.applied_hash === fingerprint(row);
  // Legacy imports did not record a fingerprint. Only their unchanged link-only
  // rows are eligible for the first upgrade; existing authored bodies are kept.
  return row.rights === 'link' && !row.body && row.created_at === row.updated_at && row.created_by === markerFor(row.source_url,row.title);
}
function rememberImport(db, id, stamp) {
  const row=db.prepare('SELECT * FROM content_articles WHERE id=?').get(id);
  db.prepare('INSERT INTO content_import_state(article_id,applied_hash,updated_at) VALUES(?,?,?) ON CONFLICT(article_id) DO UPDATE SET applied_hash=excluded.applied_hash,updated_at=excluded.updated_at').run(id,fingerprint(row),stamp);
}

module.exports = { markerFor, installImportState, canUpgradeGenerated, rememberImport };
