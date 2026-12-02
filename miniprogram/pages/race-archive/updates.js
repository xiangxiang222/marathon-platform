// A notice already used in an edited story is available through that story's
// sources. Reserve a separate time-line entry for material with its own event.
export function archiveUpdates(archive, sources, editions) {
  const result = [];
  const titles = new Set();
  const coveredIds = new Set();
  const coveredUrls = new Set();
  const byId = new Map(sources.map(source => [source.id, source]));
  const indexedYears = new Set(editions.map(edition => String(edition.year)));
  const cleanTitle = title => String(title || '').replace(/[\p{P}\p{Z}\s]/gu, '').toLowerCase();
  const add = (item, channel, authored = true) => {
    const ids = item.sourceIds || [];
    const applied = ids.flatMap(id => byId.get(id)?.applicableYears || []);
    const years = [...new Set(item.editionYear ? String(item.editionYear).match(/\d{4}/g) || [] : applied.map(String))];
    const key = years.join('/') + '|' + cleanTitle(item.title);
    if (!item.title || titles.has(key)) return;
    result.push({ ...item, channel, authored, years, editionYear:years.join('、') });
    titles.add(key);
    for (const id of ids) {
      coveredIds.add(id);
      const source = byId.get(id);
      if (source?.safeUrl) coveredUrls.add(source.safeUrl);
    }
  };
  for (const item of archive?.news || []) add(item, 'news');
  for (const item of [...archive?.updates || [], ...archive?.stories || []]) add(item, 'stories');
  for (const source of sources) {
    if (!source.safeUrl || !source.publishedAt || coveredIds.has(source.id) || coveredUrls.has(source.safeUrl)) continue;
    const years = (source.applicableYears || []).map(String).filter(year => indexedYears.has(year));
    if (!years.length || !/(组委会|体育局|赛事官网|政府|组委|组办|公众号)/.test(source.publisher || '')) continue;
    const types = [['报名节点',/报名|抽签|中签|候补/],['赛道更新',/路线|交通|赛道/],['装备发布',/奖牌|服装|参赛服|装备/],
      ['赛前服务',/领物|报到|参赛指南/],['赛后公示',/成绩公示|获奖名单/]];
    const tag = types.find(([,match]) => match.test(source.title))?.[0];
    if (!tag) continue;
    add({ title:source.title,tag,editionYear:years.join('、'),publishedAt:source.publishedAt,
      summary:source.publisher,sourceIds:[source.id] },'news',false);
  }
  return result.sort((a,b) => String(b.publishedAt || b.editionYear || '').localeCompare(String(a.publishedAt || a.editionYear || '')));
}
