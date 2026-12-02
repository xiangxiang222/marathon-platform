// Parse only an explicitly published podium placing. Never infer a national placing from a name.
export function crossYearSeries(editions = [], includeUnspecified = false) {
  const series = new Map();
  const ranks = { 冠军: 1, 第一: 1, 亚军: 2, 第二: 2, 季军: 3, 第三: 3 };
  for (const edition of editions) {
    const year = String(edition.year);
    if (!/^\d{4}$/.test(year)) continue;
    for (const row of edition.results || []) {
      const group = row.group || '';
      const clock = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(row.time || '');
      const timing = { 枪时: '枪时', 枪声成绩: '枪时', 净时: '净时', 净成绩: '净时', 净计时: '净时' }[row.timing] || (includeUnspecified && (!row.timing || /未注明/.test(row.timing)) ? '未注明' : '');
      const gender = group.match(/男子|女子/)?.[0];
      if (!timing || !clock || !gender || !row.athlete || !Array.isArray(row.sourceIds) || !row.sourceIds.length) continue;
      if (/锦标赛|特别奖|年龄组|轮椅|接力|欢乐|迷你|公里|越野|健康跑/.test(group)) continue;
      const seconds = Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
      const namedProject = row.project || group.match(/半程马拉松|半马|全程马拉松|马拉松|全马/)?.[0];
      const projectLabel = namedProject || edition.distance || '';
      const project = /^(半程马拉松|半马)$/.test(projectLabel) ? '半马'
        : /^(全程马拉松|马拉松|全马)$/.test(projectLabel) ? '全马' : '';
      if (!project || seconds <= 0) continue;
      for (const part of group.split(/[／/]/)) {
        const label = part.replace(/[（(].*$/, '');
        const placing = label.replace(/半程马拉松|全程马拉松|马拉松|全马|半马|男子|女子|总排名|公开组|中国籍大众|中国籍|国内/g, '');
        const rank = ranks[/^(冠军|亚军|季军|第[一二三])名?$/.exec(placing)?.[1]];
        if (!rank) continue;
        const scope = /中国籍大众/.test(label) ? '中国籍大众' : /中国籍/.test(label) ? '中国籍' : /国内/.test(label) ? '国内组' : '公开组';
        const key = [project, gender, scope, rank, timing].join('|');
        if (!series.has(key)) series.set(key, { key, project, scope, gender, rank, timing, rows: [] });
        const rows = series.get(key).rows;
        if (rows.some(point => point.year === year)) continue;
        rows.push({ year, group, seconds, time: row.time, athlete: row.athlete, sourceIds: row.sourceIds || [] });
      }
    }
  }
  const format = seconds => [Math.floor(seconds / 3600), String(Math.floor(seconds / 60) % 60).padStart(2, '0'), '00'].join(':');
  return Array.from(series.values(), item => {
    const seconds = item.rows.map(point => point.seconds);
    const min = Math.floor(Math.min(...seconds) / 60) * 60;
    const max = Math.max(min + 60, Math.ceil(Math.max(...seconds) / 60) * 60);
    const rows = item.rows.sort((a, b) => Number(a.year) - Number(b.year)).map(point => ({
      ...point, position: (point.seconds - min) / (max - min) * 100
    }));
    return { ...item, rows, from: format(min), to: format(max) };
  });
}
