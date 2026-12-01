function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function beijingFeatures(highlights = []) {
  if (!Array.isArray(highlights)) return [];
  const illustrations = ['city', 'field', 'pace'];
  return highlights.map(item => ({ ...item, art: illustrations.includes(item.art) ? item.art : '' }));
}

export function beijingHistoryPreview(history = []) {
  const limit = 5;
  if (history.length <= limit) return history;
  const highlights = history.filter(item => item.featured);
  // Archives with no editorial selection still span the full timeline.
  const pool = highlights.length >= limit ? highlights : history;
  return Array.from({ length: limit }, (_, index) =>
    pool[Math.round(index * (pool.length - 1) / (limit - 1))]);
}

function routeStops(route = {}) {
  const start = (route.start || '').trim();
  const finish = (route.finish || '').trim();
  const summary = route.summary || '';
  const roads = summary.includes('→') ? summary.split('→').map(road => road.trim()).filter(Boolean) : [];
  if (start && start !== roads[0]) roads.unshift(start);
  if (finish && finish !== roads[roads.length - 1]) roads.push(finish);
  return roads;
}

function championTimes(editions, group) {
  const rows = [];
  for (const edition of editions) {
    const result = (edition.results || []).find(row => row.group === group && row.timing === '枪时');
    const parts = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(result?.time || '');
    if (!parts) continue;
    const seconds = Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
    if (seconds > 0) rows.push({ year: String(edition.year), time: result.time, seconds, athlete: result.athlete || '' });
  }
  return rows;
}

export function championPlot(rows) {
  if (!rows.length) return null;
  const seconds = rows.map(row => row.seconds);
  const min = Math.floor(Math.min(...seconds) / 60) * 60;
  const max = Math.max(min + 60, Math.ceil(Math.max(...seconds) / 60) * 60);
  const label = value => Math.floor(value / 3600) + ':' + String(Math.floor(value / 60) % 60).padStart(2, '0') + ':00';
  return {
    from: label(min),
    to: label(max),
    rows: rows.map(row => ({ ...row, position: (row.seconds - min) * 100 / (max - min) }))
  };
}

export function beijingOverview(editions = []) {
  const ordered = editions.filter(edition => /^\d{4}$/.test(edition?.year))
    .sort((a, b) => Number(a.year) - Number(b.year));
  const latest = ordered[ordered.length - 1];
  const marathon = latest?.events?.find(event => ['马拉松', '全程马拉松', '全马'].includes(event.project));
  return {
    distanceKm: positiveNumber(marathon?.distanceKm),
    plannedParticipants: positiveNumber(marathon?.plannedParticipants),
    routeStops: routeStops(latest?.route || {}),
    champions: {
      men: championTimes(ordered, '男子冠军'),
      women: championTimes(ordered, '女子冠军')
    }
  };
}
