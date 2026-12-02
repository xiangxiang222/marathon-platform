const { request } = require('../../utils/request');
const { landmarkSrc } = require('../../utils/race-landmarks');
const { beijingFeatures, beijingHistoryPreview, beijingOverview, championPlot } = require('./beijing-overview');

const { crossYearSeries } = require('./journal');
const { archiveUpdates } = require('./updates');

const TABS = [
  { id: 'overview', label: '概况' }, { id: 'entry', label: '参赛' }, { id: 'route', label: '赛道' },
  { id: 'results', label: '成绩' }, { id: 'gallery', label: '图鉴' }, { id: 'updates', label: '动态' }
];
const GALLERY = ['参赛服', '奖牌', '参赛包', '完赛包', '官方图集'];
const LEGACY = { registration: 'entry', logistics: 'entry', participation: 'results', gear: 'gallery', stories: 'updates' };
const REGISTRATION_METRICS = [
  ['applicants', '报名人数'], ['lotteryRate', '公布中签率'], ['eligibleApplicants', '有效报名'],
  ['lotteryPool', '抽签人数'], ['drawQuota', '抽签名额'], ['directQuota', '直通名额']
];
const GUIDE_SECTIONS = [
  ['collection', '领物安排', [['time', '时间'], ['place', '地点'], ['requirements', '领取要求']]],
  ['transport', '交通与离场', [['expo', '领物交通'], ['start', '前往起点'], ['finish', '终点离场']]],
  ['raceDay', '比赛日服务', [['startTime', '发枪与分区'], ['timeLimit', '关门安排'], ['bagDrop', '存取包'],
    ['aidStations', '补给与饮水'], ['toilets', '卫生间'], ['medical', '医疗服务']]]
];
const MEDIA_PATH = /^\/marathon\/(?:api\/race-archive-media\/(?:beijing|shanghai|xiamen|wuxi|wuhan|guangzhou|chongqing|dongying|hengshuihu|xian|taiyuan|changsha|chengdu|dalian|lanzhou|shenzhen|hangzhou)\/[a-f0-9]{64}\.(?:jpg|png|webp)|images\/(?:race-archives|race-archive-art\/covers)\/[a-z0-9_/-]+\.(?:png|jpe?g|webp))$/i;
const REMOTE_IMAGE = /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?(?:[/?#][^\s\\\x00-\x1f\x7f]*)?$/i;
const GEAR_MEDIA = { 参赛服: 'shirt', 奖牌: 'medal', 参赛包: 'race-kit', 完赛包: 'finish-kit' };

function cityPalette(art) {
  const colors = [];
  for (const [name, key] of [['accent', 'accent'], ['bg', 'paper'], ['secondary', 'secondary']]) {
    const value = art[key];
    if (!/^#[0-9a-f]{6}$/i.test(value || '')) continue;
    colors.push('--city-' + name + ':' + value);
    if (name === 'accent') {
      const light = value.slice(1).match(/../g).map(hex => Math.round(158 + 0.38 * parseInt(hex, 16)));
      colors.push('--city-night-accent:rgb(' + light.join(',') + ')');
    }
  }
  return colors.join(';');
}

function asset(value) {
  const url = String(value || '');
  const landmark = /^\/images\/race-landmarks\/([a-z]+)\.svg$/.exec(url);
  if (landmark) return landmarkSrc(landmark[1]);
  if (MEDIA_PATH.test(url)) return String(getApp().globalData.baseUrl || '').replace(/\/$/, '') + url;
  return REMOTE_IMAGE.test(url) ? url : '';
}

function photoList(items, fallback, failed) {
  const images = [
    ...(fallback?.url ? [fallback] : []),
    ...(items || [])
  ].map(item => ({
    url: asset(item.url),
    caption: plainText(item.caption || ''),
    credit: plainText(item.credit || item.mediaRights?.attribution || '')
  }));
  const seen = new Set();
  return images.filter(item => {
    if (!item.url || seen.has(item.url) || failed.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function plainText(value) {
  return String(value || '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/gi, '$1')
    .replace(/https?:\/\/[^\s<>"“”。，；、）]+/gi, '')
    .trim();
}

function officialPhotos(edition, category) {
  return (edition?.officialResources || []).filter(item =>
    item.category === category && item.inlineImage === true && REMOTE_IMAGE.test(item.url)
  ).map(({ url, title }) => ({ url, caption: title }));
}

function fields(value, labels) {
  return labels.filter(([key]) => value?.[key] != null && value[key] !== '')
    .map(([key, label]) => ({ label, value: value[key] }));
}

function statusLabel(value) {
  return { completed: '已举办', scheduled: '已公告', cancelled: '已取消', postponed: '延期', upcoming: '待举办' }[value] || value || '';
}

function certification(value) {
  return value?.label ? value.label + (value.year ? ' · ' + value.year : '') : '';
}

function indexFor(years, year) {
  return Math.max(0, years.indexOf(String(year)));
}

const CITATION_URL = /^https?:\/\/[^\s<>"\\]+$/i;

function beijingOverviewFeatures(archive) {
  const sources = new Map((archive.sources || []).map(source => [source.id, source]));
  return beijingFeatures(archive.highlights).map(feature => {
    if (feature.art !== 'field' && feature.art !== 'pace') return feature;
    const citations = (feature.sourceIds || []).map(id => sources.get(id))
      .filter(source => source && plainText(source.title))
      .map(source => ({
        id: source.id, title: plainText(source.title), publisher: plainText(source.publisher),
        publishedAt: source.publishedAt || '', url: CITATION_URL.test(source.url || '') ? source.url : ''
      }));
    return {
      ...feature, inline: true, citations, yearLabel: (feature.applicableYears || []).join('、'),
      pacerUrl: feature.art === 'pace' ? '/pages/news/news?tab=pacer&raceId=1000452015' : ''
    };
  });
}

function courseRows(stops) {
  const rows = [];
  for (let i = 0; i < stops.length; i += 4) {
    const points = stops.slice(i, i + 4).map((name, j) => ({
      name, order: i + j + 1,
      start: i + j === 0,
      end: i + j === stops.length - 1,
      turn: j === 3 && i + j < stops.length - 1
    }));
    rows.push({ first: i + 1, points });
  }
  return rows;
}

function articleIndex(archive) {
  const sources = (archive.sources || []).map(source => ({
    ...source, safeUrl: /^https?:\/\//i.test(source.url || '') ? source.url : ''
  }));
  return archiveUpdates(archive, sources, archive.editions || []).map((item, index) => ({
    ...item, title: plainText(item.title), body: plainText(item.body), key: item.channel + ':' + (item.id || index),
    summary: plainText(item.summary || item.body?.split('\n')[0])
  }));
}

Page({
  behaviors: typeof Behavior === "function" ? [require("../../utils/page-appearance")] : [],
  data: {
    race: null, archive: null, tabs: TABS, tab: 'overview', scrollTarget: 'archive-top-a', loading: true, message: '',
    landmarkSrc: '', heroUrl: '', heroFailed: false, waLabel: '', caaLabel: '', foundingYear: '', years: [],
    entryYear: '', entryIndex: 0, entrySection: 'registration', entryEdition: null, entryMetrics: [], entrySummary: [], entryFacts: [],
    guideSections: [], registrationExpanded: false, routeYear: '', routeIndex: 0, routeEdition: null, routeImages: [],
    resultsYear: '', resultsIndex: 0, resultsEdition: null, resultFacts: [], resultNotesExpanded: false,
    galleryTypes: GALLERY, galleryType: '参赛服', galleryGroups: [], albums: [], galleryYear: '', storyYear: '',
    galleryYearIndex: 0, storyYearIndex: 0, yearFilters: [], storyYearFilters: [],
    stories: [], activeArticle: null, latestEdition: null, fromRace: null, lotteryRows: [], history: [], visibleHistory: [],
    historyExpanded: false, records: [], entryNotes: [], entryTips: [], entryEvents: [], entryStatus: '',
    overviewHighlights: [], expandedFeatureSources: {}, beijing: null, chartGender: '男子', chartKey: '', routeStep: -1, themeClass: '', championGroup: 'men', introExpanded: false,
    directoryUrl: '/pages/race-catalog/race-catalog'
  },

  onLoad(query) {
    this._id = query.id || '';
    this._query = { ...query };
    for (const key of ['q', 'wa', 'caa', 'category']) {
      try { this._query[key] = decodeURIComponent(query[key] || ''); } catch { this._query[key] = query[key] || ''; }
    }
    this._seq = 0;
    this._disposed = false;
    this._failedImages = new Set();
    const tab = LEGACY[query.tab] || query.tab;
    this.setData({
      tab: TABS.some(item => item.id === tab) ? tab : 'overview',
      entrySection: query.tab === 'logistics' || query.section === 'guide' ? 'guide' : 'registration',
      galleryType: GALLERY.includes(this._query.category) ? this._query.category : '参赛服'
    });
    return this.load();
  },

  onUnload() {
    this._disposed = true;
    this._seq++;
  },

  async load() {
    const seq = ++this._seq;
    this.setData({ loading: true, message: '' });
    try {
      const data = await request('/race-catalog/' + encodeURIComponent(this._id));
      if (this._disposed || seq !== this._seq) return;
      const { race, archive } = data;
      if (!race || !archive) throw Error('这场赛事尚无档案');
      this._failedImages.clear();
      this._editions = (archive.editions || []).slice().sort((a, b) => Number(b.year) - Number(a.year));
      this._articles = articleIndex(archive);
      this._albums = archive.photoAlbums || [];
      const years = this._editions.map(e => String(e.year));
      const lastResult = this._editions.find(e => e.results?.length);
      const linked = (data.relatedRaces || []).find(r => String(r.id) === String(this._query.fromRaceId || ''));
      const preferred = String(this._query.year || linked?.raceDate?.slice(0, 4) || '');
      const initial = years.includes(String(data.defaultYear)) ? String(data.defaultYear) : years[0] || '';
      const selected = years.includes(preferred) ? preferred : initial;
      const { tab } = this.data;
      const entryYear = tab === 'entry' && years.includes(preferred) ? preferred : years[0] || '';
      const routeYear = tab === 'route' ? selected : initial;
      const resultsYear = tab === 'results' && years.includes(preferred) ? selected : String(lastResult?.year || initial);
      const filteredYear = years.includes(String(this._query.year || '')) ? String(this._query.year) : '';
      const galleryYear = tab === 'gallery' ? filteredYear : '';
      const updateYears = [...new Set([...years, ...this._articles.flatMap(item => item.years).filter(Boolean)])]
        .sort((a, b) => Number(b) - Number(a));
      const yearFilters = ['全部年份', ...years];
      const storyYearFilters = ['全部年份', ...updateYears];
      const queryYear = String(this._query.year || '');
      const storyYear = tab === 'updates' && updateYears.includes(queryYear) ? queryYear : '';
      const profile = archive.profile || {};
      const history = archive.history || [];
      this._sources = (archive.sources || []).map(source => ({
        id: source.id, title: plainText(source.title), publisher: plainText(source.publisher), publishedAt: source.publishedAt || ''
      })).filter(item => item.title);
      const directoryQuery = ['q', 'wa', 'caa'].filter(key => this._query[key])
        .map(key => key + '=' + encodeURIComponent(this._query[key])).join('&');
      const lotteryRows = this._editions.map(e => ({ year: String(e.year), cells: fields(e.registration, REGISTRATION_METRICS) }))
        .filter(row => row.cells.length);
      let beijing = null;
      let championGroup = 'men';
      if (race.id === 'beijing') {
        const overview = beijingOverview(this._editions);
        const men = championPlot(overview.champions.men);
        const women = championPlot(overview.champions.women);
        championGroup = men ? 'men' : 'women';
        beijing = {
          distance: overview.distanceKm,
          quota: overview.plannedParticipants?.toLocaleString('en-US') || '',
          course: courseRows(overview.routeStops),
          men, women,
          record: (archive.records || []).find(r => r.category === '赛会纪录' && r.project === '马拉松' && r.time && r.athlete) || null
        };
      }
      this._series = crossYearSeries(this._editions, true);
      this._archive = archive;
      this._sourceMap = new Map((archive.sources || []).map(source => [source.id, source]));
      const art = archive.artDirection || {};
      const themeStyle = cityPalette(art);
      const mainEvent = this._editions[0]?.events?.find(item => /^(全马|全程马拉松|马拉松)$/.test(item.project || item.name));
      const overviewFigures = fields({ distance: mainEvent?.distanceKm && mainEvent.distanceKm + ' km',
        planned: mainEvent?.plannedParticipants && mainEvent.plannedParticipants.toLocaleString('en-US') + ' 人'
      }, [['distance', '全马距离'], ['planned', '全马计划名额']]);
      const quotaRows = this._editions.map(edition => {
        const event = (edition.events || []).find(item => /^(全马|全程马拉松|马拉松)$/.test(item.project || item.name));
        return { year: String(edition.year), value: Number(event?.plannedParticipants || event?.planned) || 0,
          sourceIds: event?.sourceIds || [] };
      }).reverse();
      const maximum = Math.max(0, ...quotaRows.map(row => row.value));
      const quotaTrend = quotaRows.filter(row => row.value > 0).length > 1 ? quotaRows.map(row => ({
        ...row, label: row.value ? row.value.toLocaleString('en-US') + ' 人' : '—', width: maximum ? row.value / maximum * 100 : 0
      })) : [];
      this.setData({
        quotaTrend, race, beijing, themeStyle, overviewFigures, hasCoverArtwork: !!art.coverUrl, coverCaption: art.caption || '', themeClass: 'race-' + String(race.id || '').replace(/[^a-z0-9_-]/gi, '') + (race.id === 'beijing' ? ' bj-page' : ''), championGroup, introExpanded: false, archive: { intro: archive.intro || '', positioning: profile.positioning || '', updatedAt: archive.updatedAt || '' },
        landmarkSrc: landmarkSrc(race.id), heroUrl: asset(archive.hero?.imageUrl), journalCover: asset(art.coverUrl || art.asset), heroFailed: false, journalCoverFailed: false,
        waLabel: certification(race.worldAthletics), caaLabel: certification(race.caa), foundingYear: profile.foundingYear || '',
        years, entryYear, entryIndex: indexFor(years, entryYear), routeYear, routeIndex: indexFor(years, routeYear),
        resultsYear, resultsIndex: indexFor(years, resultsYear), yearFilters, storyYearFilters, galleryYear,
        galleryYearIndex: indexFor(yearFilters, galleryYear), storyYear,
        storyYearIndex: indexFor(storyYearFilters, storyYear), latestEdition: this._editions[0] || null,
        fromRace: linked || null, lotteryRows, history, visibleHistory: beijing ? beijingHistoryPreview(history) : history.slice(0, 5), historyExpanded: false,
        records: archive.records || [], entryNotes: Array.isArray(profile.entryNotes) ? profile.entryNotes : profile.entryNotes ? [profile.entryNotes] : [],
        expandedFeatureSources: {},
        overviewHighlights: beijing ? beijingOverviewFeatures(archive) : (archive.highlights || []).slice(0, 3),
        directoryUrl: '/pages/race-catalog/race-catalog' + (directoryQuery ? '?' + directoryQuery : ''),
        loading: false
      });
      this.paint();
      wx.setNavigationBarTitle({ title: race.name + ' · 赛事专题' });
    } catch (error) {
      if (!this._disposed && seq === this._seq) this.setData({ loading: false, message: error.message || '赛事档案暂时无法加载' });
    }
  },

  paint() {
    const { entryYear, routeYear, resultsYear, galleryYear, storyYear } = this.data;
    const entry = this._editions.find(e => String(e.year) === entryYear);
    const route = this._editions.find(e => String(e.year) === routeYear);
    const result = this._editions.find(e => String(e.year) === resultsYear);
    const photo = (items, fallback) => photoList(items, fallback, this._failedImages);
    const map = route?.route;
    const maps = [{ url: map?.mapUrl, credit: map?.mediaRights?.attribution }, ...(map?.images || [])]
      .filter(img => !/^\/marathon\/images\/race-archives\/.*-course\.png(?:$|[?#])/i.test(img.url || ''));
    const routeImages = photo([...officialPhotos(route, 'route-map'), ...maps]);
    const diagram = map?.mediaRights?.status === 'original' && /-course\.png$/.test(map.mapUrl || '')
      ? photo([], { url: map.mapUrl, credit: map.mediaRights.attribution }) : [];
    const guideSections = GUIDE_SECTIONS.map(([id, title, labels]) => ({ id, title, fields: fields(entry?.logistics?.[id], labels) }))
      .filter(section => section.fields.length);
    const scopedEditions = this._editions.filter(e => !galleryYear || String(e.year) === galleryYear);
    // Complete lists and the handout stage are verified separately for each kit.
    const availableGear = item => {
      if (!['参赛包', '完赛包'].includes(item.category)) return true;
      return item.inventoryComplete === true && !!item.collectionStage && item.sourceIds?.length && item.items?.length &&
        photo(item.images, { url: item.imageUrl }).length;
    };
    const galleryTypes = GALLERY.filter(type => type === '官方图集'
      ? this._albums.some(album => (!galleryYear || String(album.year) === galleryYear) && photo(album.media).length)
      : scopedEditions.some(e => (e.gear || []).some(item => item.category === type && availableGear(item)) ||
        (!['参赛包', '完赛包'].includes(type) && (e.officialResources || []).some(item => item.category === GEAR_MEDIA[type] && item.sourceIds?.length))));
    const galleryType = galleryTypes.includes(this.data.galleryType) ? this.data.galleryType : galleryTypes[0] || '';
    const galleryGroups = scopedEditions.map(e => {
      const year = String(e.year);
      const references = [...new Set((e.officialResources || []).filter(resource => resource.category === GEAR_MEDIA[galleryType])
        .flatMap(resource => resource.sourceIds || []))].filter(id => this._sourceMap.has(id));
      const items = (e.gear || []).filter(item => item.category === galleryType && availableGear(item)).map((item, index) => {
        const name = plainText(item.name).replace(new RegExp('^' + year + '\\s*年?\\s*'), '');
        return { id: year + '-' + index, name: name || galleryType, category: item.category, sourceIds: item.sourceIds || [],
          labels: (item.items || []).map(plainText).filter(Boolean).join(' · '), description: plainText(item.description),
          images: photo(item.images, { url: item.imageUrl, credit: item.mediaRights?.attribution }) };
      });
      return { year, items, references, visible: Boolean(items.length || references.length) };
    }).filter(group => group.visible);
    const resultsEdition = result ? { ...result, results: (result.results || []).map((item, key) => ({ ...item, key })) } : null;
    const entryMetrics = fields(entry?.registration, REGISTRATION_METRICS);
    const entrySummary = fields({
      ...entry?.registration,
      date: entry?.date,
      plannedQuota: entry?.registration?.plannedQuota || entry?.participation?.planned
    }, [['date', '比赛日期'], ['opens', '报名开始'], ['closes', '报名截止'],
      ['drawDate', '抽签公布'], ['plannedQuota', '计划名额'], ['fee', '报名费用']]);
    if (!entrySummary.length && !entryMetrics.length && entry?.registration?.direct) {
      entrySummary.push({ label: '已公布安排', value: entry.registration.direct });
    }
    const entryFacts = fields(entry?.registration, [
      ['qualification', '报名资格'], ['direct', '直通规则'],
      ['waitlist', '候补规则'], ['payment', '缴费时间与方式']
    ]).filter(item => entrySummary[0]?.label !== '已公布安排' || item.label !== '直通规则');
    // Older editions used name, distance and planned for the same fields.
    const entryEvents = (entry?.events || []).map(item => ({
      ...item, project: item.project || item.name || '', distanceKm: item.distanceKm === '' ? item.distance : item.distanceKm ?? item.distance,
      plannedParticipants: item.plannedParticipants === '' ? item.planned : item.plannedParticipants ?? item.planned
    }));
    const albums = this._albums.filter(item => !galleryYear || String(item.year) === galleryYear)
      .map((item, index) => ({ ...item, id: item.id || 'album-' + index, media: photo(item.media) }))
      .filter(item => item.media.length).sort((a, b) => Number(b.year) - Number(a.year));
    const stories = this._articles.filter(item => !storyYear || item.years.includes(storyYear))
      .map(({ key, title, tag, publishedAt, editionYear, summary, images, channel, authored }) => ({
        key, title, tag, publishedAt, editionYear, summary, channel, authored, image: photo(images)[0] || null
      }));
    const timeline = fields({ ...entry?.registration, payment: entry?.registration?.payment || (entry?.registration?.note || '').split(/[。；]/).find(line => /缴费/.test(line) && /前|截止/.test(line)), collection: entry?.logistics?.collection?.time,
      gun: entry?.logistics?.raceDay?.startTime || entry?.date
    }, [['opens', '报名开放'], ['closes', '报名截止'], ['drawDate', '抽签公布'], ['payment', '缴费'], ['collection', '领物'], ['gun', '起跑']]);
    const roadbook = map?.roadbook || [];
    const revision = map?.revision;
    const showRevision = /^\d{4}$/.test(revision?.previousYear || '') && Number(revision.previousYear) < Number(routeYear) &&
      revision.before && revision.after && revision.sourceIds?.some(id => this._sourceMap.has(id));
    const routeStep = roadbook[this.data.routeStep] ? this.data.routeStep : Math.max(0, roadbook.findIndex(step => step.focus));
    const genders = ['男子', '女子'].filter(gender => this._series.some(series => series.gender === gender));
    const chartGender = genders.includes(this.data.chartGender) ? this.data.chartGender : genders[0];
    const chartOptions = this._series.filter(s => s.gender === chartGender && (s.timing !== '未注明' ||
      !this._series.some(other => other.timing !== '未注明' && other.project === s.project && other.scope === s.scope &&
        other.rank === s.rank && other.gender === s.gender))).map(s => ({ ...s,
      label: [s.project, s.scope, '第' + s.rank + '名', s.timing].join(' · ') }));
    const chartIndex = Math.max(0, chartOptions.findIndex(s => s.key === this.data.chartKey));
    const chart = chartOptions[chartIndex] || null;
    const archiveYears = this.data.years.map(Number).filter(year => Number.isInteger(year) && year >= 1900 && year < 2200);
    const chartYears = chart && archiveYears.length ? Array.from({ length: Math.max(...archiveYears) - Math.min(...archiveYears) + 1 }, (_, index) => {
      const year = String(Math.min(...archiveYears) + index);
      return chart.rows.find(row => row.year === year) || { year };
    }) : [];
    const unspecified = chart && this._series.find(series => series.timing === '未注明' && series.gender === chart.gender &&
      series.project === chart.project && series.scope === chart.scope && series.rank === chart.rank);
    const reported = unspecified?.rows || [];
    const currentPoint = chart?.rows.find(row => row.year === resultsYear);
    const fastestPoint = chart?.rows.length > 1 ? chart.rows.reduce((best, row) => row.seconds < best.seconds ? row : best) : null;
    const guideIds = GUIDE_SECTIONS.flatMap(([key]) => entry?.logistics?.[key]?.sourceIds || []);
    const summaryIds = this.data.tab === 'overview' ? [
      ...(this._archive.introSourceIds || []), ...(this._archive.profile?.foundingYearSourceIds || []),
      ...(this.data.latestEdition?.dateSourceIds || []), ...(this.data.latestEdition?.events || []).flatMap(event => event.sourceIds || [])
    ] : [];
    const pageIds = { overview: summaryIds, entry: [...(entry?.registration?.sourceIds || []), ...guideIds, ...(entry?.events || []).flatMap(event => event.sourceIds || [])],
      route: [...(map?.sourceIds || []), ...(route?.logistics?.raceDay?.sourceIds || []), ...(route?.logistics?.transport?.sourceIds || [])],
      results: [...(result?.participation?.sourceIds || []), ...(result?.results || []).flatMap(row => row.sourceIds || [])] };
    const paths = fields(entry?.registration, [['method', '常规报名'], ['direct', '成绩与专项直通'], ['waitlist', '候补']]);
    const pageSourceIds = [...new Set(pageIds[this.data.tab] || [])].filter(id => this._sourceMap.has(id));
    const featured = stories.find(story => story.authored && story.image) ||
      stories.find(story => story.authored && story.channel === 'news') || stories.find(story => story.authored) || null;
    this.setData({
      revision: showRevision ? revision : null, diagram, paths, timeline, roadbook, routeStep, routeFocus: roadbook[routeStep] || null, galleryTypes, galleryType,
      genders, chartGender: chartGender || '', chartIndex, chartLabels: chartOptions.map(item => item.label),
      chartKeys: chartOptions.map(item => item.key), chart, chartYears, reported, fastestPoint, currentPoint: currentPoint || null,
      pageSourceIds, featured, otherStories: stories.filter(story => story.key !== featured?.key),
      entryEdition: entry || null, entryMetrics, entrySummary, entryFacts, guideSections,
      entryTips: entry?.logistics?.tips || [], entryEvents, entryStatus: statusLabel(entry?.status), routeEdition: route || null, routeImages,
      resultsEdition, resultFacts: fields(result?.participation, [['planned', '计划规模'], ['starters', '实际起跑'],
        ['finishers', '完赛人数'], ['finishRate', '完赛率']]), galleryGroups, albums, stories
    });
  },

  switchTab(tab, patch = {}) {
    if (!TABS.some(item => item.id === tab)) return;
    const scrollTarget = this.data.scrollTarget === 'archive-top-a' ? 'archive-top-b' : 'archive-top-a';
    this.setData({ tab, activeArticle: null, scrollTarget, ...patch });
    this.paint();
  },

  pickTab(e) { this.switchTab(e.currentTarget.dataset.id); },
  toggleIntro() { this.setData({ introExpanded: !this.data.introExpanded }); },
  pickChampionGroup(e) {
    const group = e.currentTarget.dataset.group;
    if (['men', 'women'].includes(group) && this.data.beijing?.[group]) this.setData({ championGroup: group });
  },
  openEdition(e) {
    const { id, year } = e.currentTarget.dataset;
    const selected = String(year);
    const index = this.data.years.indexOf(selected);
    if (index < 0) return;
    if (id === 'shirt') {
      this.switchTab('gallery', { galleryType: '参赛服', galleryYear: selected, galleryYearIndex: index + 1 });
    } else if (id === 'stories') {
      this.switchTab('updates', { storyYear: selected, storyYearIndex: indexFor(this.data.storyYearFilters, selected) });
    } else if (id === 'route') {
      this.switchTab('route', { routeYear: selected, routeIndex: index });
    } else if (id === 'results') {
      this.switchTab('results', { resultsYear: selected, resultsIndex: index, resultNotesExpanded: false });
    }
  },

  pickFilterYear(e) {
    const { scope } = e.currentTarget.dataset;
    const index = Number(e.detail.value);
    if (!['gallery', 'story'].includes(scope)) return;
    const years = scope === 'story' ? this.data.storyYearFilters : this.data.yearFilters;
    if (!Number.isInteger(index) || !years[index]) return;
    this.setData({ [scope + 'Year']: index ? years[index] : '', [scope + 'YearIndex']: index });
    this.paint();
  },

  pickEntrySection(e) {
    const value = e.currentTarget.dataset.id;
    if (['registration', 'guide'].includes(value)) this.setData({ entrySection: value });
  },

  pickYear(e) {
    const { scope } = e.currentTarget.dataset;
    const index = Number(e.detail.value);
    if (!['entry', 'route', 'results'].includes(scope) || !this.data.years[index]) return;
    this.setData({ routeStep: scope === 'route' ? -1 : this.data.routeStep, [scope + 'Year']: this.data.years[index], [scope + 'Index']: index, resultNotesExpanded: false, registrationExpanded: false });
    this.paint();
  },

  setEntryYear(e) {
    const year = String(e.currentTarget.dataset.year);
    const index = this.data.years.indexOf(year);
    if (index >= 0) this.switchTab('entry', { entryYear: year, entryIndex: index, registrationExpanded: false });
  },
  openGallery(e) {
    const galleryType = e.currentTarget.dataset.id;
    if (GALLERY.includes(galleryType)) this.switchTab('gallery', { galleryType });
  },
  pickGallery(e) {
    const galleryType = e.currentTarget.dataset.id;
    if (!GALLERY.includes(galleryType)) return;
    this.setData({ galleryType });
    this.paint();
  },

  toggleFeatureSources(e) {
    const { art } = e.currentTarget.dataset;
    const feature = this.data.overviewHighlights.find(item => item.inline && item.art === art);
    if (!feature?.citations.length) return;
    const expanded = this.data.expandedFeatureSources;
    this.setData({ expandedFeatureSources: { ...expanded, [art]: !expanded[art] } });
  },
  copyFeatureCitation(e) {
    const { url } = e.currentTarget.dataset;
    if (CITATION_URL.test(url || '')) wx.setClipboardData({ data: url });
  },
  openArticle(e) {
    const { section, index, key } = e.currentTarget.dataset;
    const overviewItems = section === 'feature' ? this.data.overviewHighlights : section === 'history' ? this.data.visibleHistory : null;
    const article = overviewItems ? overviewItems[index] : this._articles.find(item => item.key === key);
    if (!article) return;
    this.setData({
      activeArticle: {
        title: article.title, tag: article.tag || '', date: article.publishedAt || article.editionYear || article.date || article.year || '',
        paragraphs: plainText(article.body).split(/\n\s*\n/).map(text => text.trim()).filter(Boolean),
        images: photoList(article.images, null, this._failedImages),
        sources: this._sources.filter(source => (article.sourceIds || []).includes(source.id))
      }
    });
  },

  pickRouteStep(e) {
    this.setData({ routeStep: Number(e.currentTarget.dataset.index) });
    this.paint();
  },
  pickGender(e) {
    this.setData({ chartGender: e.currentTarget.dataset.gender, chartKey: this.data.chart?.key.replace(this.data.chartGender, e.currentTarget.dataset.gender) || '' });
    this.paint();
  },
  pickSeries(e) {
    const key = this.data.chartKeys[Number(e.detail.value)];
    if (key) { this.setData({ chartKey: key }); this.paint(); }
  },
  pickPoint(e) {
    const year = String(e.currentTarget.dataset.year);
    if (!this.data.years.includes(year)) return;
    this.setData({ resultsYear: year, resultsIndex: indexFor(this.data.years, year) });
    this.paint();
  },
  evidence(e) {
    const { ids, title } = e.currentTarget.dataset;
    if (!Array.isArray(ids)) return;
    const sources = this._sources.filter(source => ids.includes(source.id));
    if (sources.length) this.setData({ activeArticle: { title: title || '资料出处', sources, paragraphs: [], images: [] } });
  },
  openMapLink(e) {
    const url = String(e.currentTarget.dataset.url || '');
    if (!/^https?:\/\//i.test(url)) return;
    wx.showModal({ title: this.data.routeYear + ' 届路线原文', content: url, confirmText: '复制网址', cancelText: '返回',
      success: result => { if (result.confirm) wx.setClipboardData({ data: url }); } });
  },
  showCitation(e) {
    const source = this._sourceMap.get(e.currentTarget.dataset.id);
    if (!source || !/^https?:\/\//i.test(source.url || '')) return;
    wx.showModal({ title: '原文出处', content: [source.publisher, source.publishedAt, source.applicableYears?.length ? source.applicableYears.join('、') + ' 届' : '', source.url].filter(Boolean).join('\n'),
      confirmText: '复制网址', cancelText: '返回', success: res => { if (res.confirm) wx.setClipboardData({ data: source.url }); } });
  },
  closeArticle() { this.setData({ activeArticle: null }); },
  stopTap() {},
  previewImage(e) {
    const { url, images } = e.currentTarget.dataset;
    const origin = String(getApp().globalData.baseUrl || '').replace(/\/$/, '');
    const valid = value => value?.startsWith(origin + '/marathon/') ? MEDIA_PATH.test(value.slice(origin.length)) : REMOTE_IMAGE.test(value);
    const urls = (images || []).map(item => item.url).filter(item => valid(item) && !this._failedImages.has(item));
    if (urls.includes(url)) wx.previewImage({ current: url, urls });
  },
  previewAlbum(e) {
    const album = this.data.albums.find(item => item.id === e.currentTarget.dataset.id);
    if (album?.media.length) wx.previewImage({ current: album.media[0].url, urls: album.media.map(item => item.url) });
  },
  imageError(e) {
    const { url } = e.currentTarget.dataset;
    if (!url || this._failedImages.has(url)) return;
    this._failedImages.add(url);
    this.paint();
    if (this.data.activeArticle) {
      this.setData({ 'activeArticle.images': this.data.activeArticle.images.filter(item => item.url !== url) });
    }
  },
  journalCoverError() { this.setData({ journalCoverFailed: true }); },
  heroError() { this.setData({ heroFailed: true }); },
  toggleHistory() {
    const expanded = !this.data.historyExpanded;
    const { beijing, history } = this.data;
    const visibleHistory = expanded ? history : beijing ? beijingHistoryPreview(history) : history.slice(0, 5);
    this.setData({ historyExpanded: expanded, visibleHistory });
  },
  toggleRegistration() { this.setData({ registrationExpanded: !this.data.registrationExpanded }); },
  toggleResultNotes() { this.setData({ resultNotesExpanded: !this.data.resultNotesExpanded }); },

  onShareAppMessage() {
    const { tab, entryYear, routeYear, resultsYear, galleryYear, storyYear, galleryType, entrySection } = this.data;
    const year = { entry: entryYear, route: routeYear, results: resultsYear, gallery: galleryYear, updates: storyYear }[tab];
    const query = 'id=' + encodeURIComponent(this._id) + '&tab=' + tab + (year ? '&year=' + year : '') +
      (tab === 'gallery' ? '&category=' + encodeURIComponent(galleryType) : '') +
      (tab === 'entry' ? '&section=' + entrySection : '');
    return { title: (this.data.race?.name || '赛事') + ' · 赛事专题', path: '/pages/race-archive/race-archive?' + query };
  }
});
