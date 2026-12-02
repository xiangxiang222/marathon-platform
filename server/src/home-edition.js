const fs = require('node:fs');
const { archiveBaseline, archiveRecord, raceArchiveId } = require('./race-catalog');
const { registrationOf, readDetails } = require('./race-details');
const { readProfileData, profileFile } = require('./content');
const { publicDataset } = require('./content-profiles');
const desk = require('../../shared/race-news-edition-desk.json');

const dayMs = 86400000;
const nearbyDays = 45;
const artCities = ['shenzhen', 'guangzhou', 'xiamen', 'shanghai', 'beijing', 'wuxi'];
const exampleTag = /^\s*(?:【(?:模拟|体验|测试)】|\[(?:模拟|体验|测试)\])/u;
const scheduleNotices = new Map(desk.articles.filter(({race}) =>
  race.status === 'cancelled' || race.revisedRaceDate || race.originalRaceDate
).map(article => [article.race.raceId, article.race]));

function isPublicCalendarRace(row) {
  return row.id !== 'closed-sample' && !row.id.startsWith('radar-demo-') &&
    !/^account-experiences-v1-(?:plan|history)-\d+$/.test(row.id) &&
    ![row.name, row.source, row.organizer].some(value => exampleTag.test(value || ''));
}

function describeArchive({race, archive}) {
  const verified = new Set([...(race.sources || []), ...(archive.sources || [])]
    .filter(source => /^https?:\/\//.test(source.url || '')).map(source => source.id));
  const editions = (archive.editions || []).filter(edition => edition.date &&
    (edition.dateSourceIds || []).some(source => verified.has(source)));
  return {id:race.id, name:race.name, city:race.city, editions};
}
const baselines = new Map(artCities.map(id => [id, describeArchive(archiveBaseline(id))]));

function archiveCandidates(db) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='race_archive_edits'").get()) return baselines;
  const edited = db.prepare('SELECT race_id FROM race_archive_edits').all().filter(row => baselines.has(row.race_id));
  if (!edited.length) return baselines;
  const archives = new Map(baselines);
  for (const {race_id:id} of edited) archives.set(id, describeArchive(archiveRecord(id,db)));
  return archives;
}

function coversFor(db, today, until, now) {
  const archives = archiveCandidates(db);
  const rows = db.prepare(`SELECT id,name,city,race_date,distances,meet,kinds,source,organizer
    FROM races WHERE race_date BETWEEN ? AND ? ORDER BY race_date,id`).all(today,until);
  const guides = db.prepare('SELECT guide_text FROM races WHERE id=?');
  const options = [];
  for (const row of rows) {
    if (!isPublicCalendarRace(row)) continue;
    const archiveId = raceArchiveId(row), archive = archives.get(archiveId);
    if (!archive || !row.city) continue;
    const edition = archive.editions.find(e => e.date === row.race_date && ['scheduled','upcoming','confirmed'].includes(e.status));
    if (!edition) continue;
    const yearInTitle = row.name.match(/(?:19|20)\d{2}/)?.[0];
    if (yearInTitle && yearInTitle !== String(edition.year)) continue;
    const notice = scheduleNotices.get(row.id);
    if (notice && (notice.status === 'cancelled' || notice.revisedRaceDate && notice.revisedRaceDate !== row.race_date)) continue;
    const guide = guides.get(row.id);
    if (registrationOf(guide, readDetails(guide.guide_text).details, now).status === 'cancelled') continue;
    const distances = row.distances.split(',').filter(Boolean);
    if (!distances.includes('full')) continue;
    options.push({kind:'race',cityKey:archiveId,archiveId,edition:edition.year,title:row.name,
      city:row.city,date:row.race_date,raceId:row.id,distances});
  }
  options.sort((a,b) => a.date.localeCompare(b.date) || artCities.indexOf(a.cityKey) - artCities.indexOf(b.cityKey));
  if (options.length) {
    const cities = new Set();
    return options.filter(cover => {
      if (cover.date !== options[0].date || cities.has(cover.cityKey)) return false;
      cities.add(cover.cityKey);
      return true;
    });
  }
  const archive = [...archives.values()].find(a => a.editions.some(e => e.status === 'completed' && e.date <= today));
  return archive ? [{kind:'archive',cityKey:archive.id,archiveId:archive.id,edition:'',title:archive.name,
    city:archive.city,date:'',raceId:'',distances:[]}] : [];
}

function currentReport(db, today, since, until, raceId = '') {
  const raceFilter = raceId ? 'AND n.race_id = ?' : '';
  const parameters = raceId ? [since,today,raceId] : [since,today];
  const rows = db.prepare(`SELECT n.id AS article_id,n.title,n.published_at,n.article_key,n.source AS author,
    r.id,r.name,r.city,r.race_date,r.source,r.organizer FROM news n JOIN races r ON n.race_id=r.id
    WHERE n.published_at BETWEEN ? AND ? AND n.body != '' ${raceFilter}
    ORDER BY n.published_at DESC,n.id DESC`).iterate(...parameters);
  for (const row of rows) {
    if (!isPublicCalendarRace(row) || exampleTag.test(row.title) || exampleTag.test(row.author) || /^scenario-news-[1-8]$/.test(row.article_key || '')) continue;
    const raceDate = scheduleNotices.get(row.id)?.revisedRaceDate || row.race_date;
    if (raceDate < since || raceDate > until) continue;
    return {id:row.article_id,title:row.title,date:row.published_at,raceId:row.id,raceName:row.name,raceDate,city:row.city};
  }
  return null;
}

// Cache the expensive source-file parsing only. Visibility and editorial corrections are read on every request.
let athleteList;
function featuredRunner(db, today) {
  const file = profileFile('china-marathon-feature.json');
  const stat = fs.statSync(file,{throwIfNoEntry:false});
  if (!stat) return null;
  const version = [file,stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs].join(':');
  if (athleteList?.version !== version) {
    const {profiles} = readProfileData('athleteFeature');
    athleteList = {version, profiles:profiles.filter(p => p.feature && p.id && p.name && /^\d:\d{2}:\d{2}$/.test(p.personalBest))
      .map(({id,name,type,gender,personalBest,feature}) => ({id,name,type,gender,personalBest,feature:!!feature}))};
  }
  const featuredIds = new Set(athleteList.profiles.map(person => person.id));
  const visible = publicDataset(db, 'athlete', {profiles:athleteList.profiles}).profiles.filter(person => featuredIds.has(person.id));
  if (!visible.length) return null;
  const index = Math.floor(Date.parse(today) / dayMs / 7) % visible.length;
  const person = visible[index];
  return {id:person.id,name:person.name,pb:person.personalBest,gender:person.gender};
}

function homeEdition(db, now = new Date()) {
  const beijingDay = now.getTime() + 8 * 60 * 60 * 1000;
  const day = offset => new Date(beijingDay + offset * dayMs).toISOString().slice(0,10);
  const today = day(0), until = day(nearbyDays);
  const since = day(-nearbyDays);
  const candidates = coversFor(db,today,until,now);
  const covers = candidates.map(cover => ({
    ...cover,
    news: cover.raceId ? currentReport(db,today,since,until,cover.raceId) : null
  }));
  const news = covers[0]?.news || currentReport(db,today,since,until);
  return {cover:candidates[0] || null,covers,news,athlete:featuredRunner(db,today)};
}

module.exports = { homeEdition, isPublicCalendarRace };
