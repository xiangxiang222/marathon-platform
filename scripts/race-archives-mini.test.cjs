'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const catalog = require('../shared/race-catalog.json');
const { publicEdition } = require('../server/src/race-catalog');
const overview = require('../miniprogram/pages/race-archive/beijing-overview.js');
const archives = Object.fromEntries(catalog.races.map(race => [race.id, require('../shared/race-archives/' + race.id + '.json')]));
const copy = value => JSON.parse(JSON.stringify(value));
const settle = async () => { await Promise.resolve(); await new Promise(resolve => setImmediate(resolve)); };
const event = (dataset, value) => ({ currentTarget: { dataset: dataset || {} }, detail: { value } });
function fixture(pageName = 'race-archive', platform = {}) {
  let definition, reply;
  const requests = [], previews = [], patches = [];
  reply = async url => {
    if (url.startsWith('/race-catalog?')) return { races: copy(catalog.races), filterOptions: { worldAthletics: ['白金标','金标'], caa: ['A类'] } };
    const id = decodeURIComponent(url.split('/').at(-1)), race = catalog.races.find(item => item.id === id);
    if (!race) throw Error('不存在的档案');
    const raw = archives[id], archive = {...raw, editions:raw.editions.map(edition => publicEdition(edition,raw))}, years=archive.editions.map(e=>String(e.year)).sort((a,b)=>Number(b)-Number(a));
    return copy({race,archive,years,latestYear:years[0],defaultYear:years[0],relatedRaces:[{id:'full-'+id,name:'2025'+race.name,raceDate:'2025-11-01'}]});
  };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT,'miniprogram/pages',pageName,pageName+'.js'),'utf8'),{
    Page(value){definition=value;},getApp:()=>({globalData:{baseUrl:'https://runner.example'}}),
    require(name){
      if(name==='./beijing-overview')return overview;
      if(name==='./updates')return require('../miniprogram/pages/race-archive/updates');
      if(name==='./journal')return require('../miniprogram/pages/race-archive/journal');
      if(name==='../../utils/race-landmarks')return require('../miniprogram/utils/race-landmarks');
      assert.equal(name,'../../utils/request');
      return {request(url){requests.push(url);return Promise.resolve().then(()=>reply(url));}};
    },
    wx:{setNavigationBarTitle(){},previewImage(value){previews.push(value);},...platform}
  },{filename:pageName+'.js'});
  const page={...definition,data:copy(definition.data),setData(patch){patches.push(copy(patch));for(const [key,value] of Object.entries(patch))this.data[key]=value;}};
  return {page,requests,previews,patches,setReply(fn){reply=fn;}};
}

test('Beijing overview compares published gun times and keeps annual figures attached to their edition', () => {
  const editions = archives.beijing.editions.filter(edition => ['2023','2024','2025','2026'].includes(String(edition.year)));
  const {distanceKm,plannedParticipants,routeStops,champions} = overview.beijingOverview(editions);
  assert.equal(distanceKm, 42.195);
  assert.equal(plannedParticipants, 32000);
  assert.equal(routeStops.length, 8);
  assert.equal(routeStops[0], '天安门广场东侧路');
  assert.equal(routeStops.at(-1), '奥林匹克公园中心区景观大道');
  assert.deepEqual(champions.men.map(r=>r.time), ['02:07:41','02:09:16','02:08:10','02:03:10']);
  assert.deepEqual(champions.women.map(r=>r.time), ['02:21:57','02:21:56','02:26:08','02:20:36']);
  const results = [
    {group:'全国锦标赛男子冠军',timing:'枪时',time:'02:01:00'},
    {group:'男子冠军',timing:'净时',time:'02:03:00'},
    {group:'女子冠军',timing:'枪时',time:'待公布'}
  ];
  const next = overview.beijingOverview([...editions,{year:'2027',results}]);
  assert.equal(next.plannedParticipants, null);
  assert.equal(next.distanceKm, null);
  assert.deepEqual(next.routeStops, []);
  assert.deepEqual(next.champions, champions);
  const plot = overview.championPlot(champions.men);
  assert.equal(plot.from, '2:03:00');
  assert.equal(plot.to, '2:10:00');
  assert.ok(plot.rows.every(row => row.position >= 0 && row.position <= 100));
  assert.equal(overview.championPlot([{seconds: 7200}]).rows[0].position, 0);
  assert.equal(overview.championPlot([]), null);
});

test('Beijing champion chart opens the selected edition and the introduction remains available', async () => {
  const {page} = fixture();
  await page.onLoad({id:'beijing'});
  page.pickChampionGroup(event({group:'women'}));
  const {rows} = page.data.beijing[page.data.championGroup];
  assert.equal(rows.find(row => row.year === '2023').time, '02:21:57');
  page.openEdition(event({id:'results',year:'2023'}));
  assert.equal(page.data.tab, 'results');
  assert.equal(page.data.resultsYear, '2023');
  page.pickTab(event({id:'overview'}));
  page.toggleIntro();
  assert.equal(page.data.introExpanded, true);
  assert.equal(page.data.archive.intro, archives.beijing.intro);
});

test('Beijing overview resolves artwork and opens the selected milestone in either timeline view', async () => {
  const {page} = fixture();
  await page.onLoad({id:'beijing'});
  const archive = archives.beijing;
  assert.deepEqual(copy(page.data.overviewHighlights.map(item => item.art)), ['city', 'field', 'pace']);
  const miniAssets = path.join(ROOT, 'miniprogram/pages/race-archive');
  const webAssets = path.join(ROOT, 'web/public/images/race-archive-art');
  const features = page.data.overviewHighlights.map(item => 'feature-' + item.art);
  for (const name of ['beijing-cover', ...features]) {
    assert.ok(fs.existsSync(path.join(miniAssets, name + '.jpg')), 'Missing mini artwork ' + name);
    assert.ok(fs.existsSync(path.join(webAssets, name + '.svg')), 'Missing web artwork ' + name);
  }
  assert.equal(overview.beijingFeatures([{ title: '另一个看点', art: 'unavailable' }])[0].art, '');
  const selected = archive.history.filter(item => item.featured);
  assert.equal(selected.length, 5);
  assert.deepEqual(copy(page.data.visibleHistory), selected);
  for (const expanded of [false, true]) {
    if (expanded) page.toggleHistory();
    const rows = expanded ? archive.history : selected;
    assert.deepEqual(copy(page.data.visibleHistory), rows);
    page.openArticle(event({section:'history',index:2}));
    assert.equal(page.data.activeArticle.title, rows[2].title);
    assert.deepEqual(new Set(page.data.activeArticle.sources.map(source => source.id)), new Set(rows[2].sourceIds));
    page.closeArticle();
  }
});

test('all published event topics expose six categories with independent local year selections', async () => {
  for(const race of catalog.races){
    const {page}=fixture();page.onLoad({id:race.id});await settle();
    assert.equal(page.data.loading,false);assert.equal(page.data.race.id,race.id);
    assert.equal(page.data.landmarkSrc,'/images/race-landmarks/'+race.id+'.png');
    assert.ok(fs.existsSync(path.join(ROOT,'miniprogram',page.data.landmarkSrc)));
    assert.deepEqual(copy(page.data.tabs.map(t=>t.id)),['overview','entry','route','results','gallery','updates']);
    assert.equal('year' in page.data,false,'No global edition selection');
    const latest=page.data.years[0],old=page.data.years.at(-1),resultYear=page.data.resultsYear;
    page.pickTab(event({id:'entry'}));page.pickYear(event({scope:'entry'},String(page.data.years.length-1)));
    assert.equal(page.data.entryYear,old);assert.equal(page.data.entryEdition.year,old);assert.equal(page.data.routeYear,latest);assert.equal(page.data.resultsYear,resultYear);
    page.pickEntrySection(event({id:'guide'}));
    for(const group of page.data.guideSections)for(const field of group.fields)assert.ok(Object.values(page.data.entryEdition.logistics[group.id]).includes(field.value));
    page.pickTab(event({id:'route'}));page.pickYear(event({scope:'route'},String(page.data.years.length-1)));
    assert.equal(page.data.routeEdition.year,old);assert.equal(page.data.entryYear,old);assert.equal(page.data.resultsYear,resultYear);
    const otherIndex=Math.min(1,page.data.years.length-1),otherYear=page.data.years[otherIndex];
    page.pickTab(event({id:'results'}));page.pickYear(event({scope:'results'},String(otherIndex)));
    assert.equal(page.data.resultsEdition.year,otherYear);assert.equal(page.data.routeYear,old);
    page.pickTab(event({id:'gallery'}));
    if (page.data.galleryTypes.includes('参赛服')) {
      assert.equal(page.data.galleryGroups.length,archives[race.id].editions.filter(e=>e.gear?.some(g=>g.category==='参赛服') || e.officialResources?.some(item=>item.category==='shirt'&&item.sourceIds?.length)).length);
    }
    if (page.data.galleryTypes.includes('奖牌')) {
      page.pickGallery(event({id:'奖牌'}));
      assert.ok(page.data.galleryGroups.every(group=>group.items.every(g=>g.category==='奖牌')));
    }
    assert.equal(page.data.entryYear,old);assert.equal(page.data.resultsYear,otherYear);
    const archive=archives[race.id];
    page.pickTab(event({id:'updates'}));assert.equal(page.data.stories.filter(item=>item.authored).length,new Set([...(archive.updates||[]),...(archive.stories||[]),...(archive.news||[])].filter(item=>item.body?.trim()).map(item=>item.title)).size);
  }
});

test('annual tabs preserve every edition and overview shortcuts open the latest content', async () => {
  for (const race of catalog.races) {
    const { page } = fixture();
    page.onLoad({ id: race.id }); await settle();
    const { years, latestEdition } = page.data;
    assert.deepEqual(copy(years), archives[race.id].editions.map(edition => String(edition.year)).sort((a, b) => Number(b) - Number(a)));
    for (const [index, year] of years.entries()) {
      for (const [scope, key] of [['route','routeEdition'],['results','resultsEdition'],['entry','entryEdition']]) {
        page.pickTab(event({ id: scope }));
        page.pickYear(event({ scope }, String(index)));
        assert.equal(page.data[key].year, year);
      }
      page.pickTab(event({ id: 'gallery' }));
      page.pickFilterYear(event({ scope: 'gallery' }, String(index + 1)));
      assert.equal(page.data.galleryYear, year);
      page.pickTab(event({ id: 'updates' }));
      page.pickFilterYear(event({ scope: 'story' }, String(page.data.storyYearFilters.indexOf(year))));
      assert.equal(page.data.storyYear, year);
    }
    for (const [id, tab, key] of [['route','route','routeYear'],['shirt','gallery','galleryYear'],['stories','updates','storyYear']]) {
      page.openEdition(event({ id, year: latestEdition.year }));
      assert.equal(page.data.tab, tab);
      assert.equal(page.data[key], latestEdition.year);
    }
  }
});

test('Beijing exposes four distinct official maps, readable articles, and sourced apparel releases', async () => {
  const { page, previews } = fixture();
  page.onLoad({ id: 'beijing', tab: 'route' }); await settle();
  for (const [index, year] of page.data.years.entries()) {
    page.pickYear(event({ scope: 'route' }, String(index)));
    const images = page.data.routeImages;
    const edition = archives.beijing.editions.find(edition => edition.year === year);
    assert.equal(images[0].url, edition.officialResources.find(item => item.category === 'route-map' && item.inlineImage).url);
    page.previewImage(event({ url: images[0].url, images }));
    assert.equal(previews.at(-1).current, images[0].url);
  }
  const failed = page.data.routeImages[0].url;
  page.imageError(event({ url: failed }));
  assert.ok(page.data.routeImages.every(image => image.url !== failed));
  page.pickTab(event({ id: 'updates' }));
  assert.ok(archives.beijing.stories.every(story => page.data.stories.some(item => item.title === story.title)));
  page.openArticle(event({ key: page.data.stories.find(item => item.title === archives.beijing.stories[0].title).key }));
  assert.ok(page.data.activeArticle.paragraphs.length >= 3);
  assert.ok(page.data.activeArticle.sources.every(source => !source.url));
  page.closeArticle();
  assert.equal(page.data.activeArticle, null);
  page.openEdition(event({ id: 'shirt', year: '2023' }));
  assert.equal(page.data.galleryGroups[0].year, '2023');
  assert.ok(page.data.galleryGroups[0].references.length > 0);
});

test('route maps use reviewed HTTPS images and exhibit releases preserve captions without assuming reuse rights', async () => {
  const f = fixture();
  const mapUrl = 'https://official.example/map?a=1&size=large', shirtUrl = 'https://official.example/shirt.jpg', medalUrl = 'https://official.example/medal.jpg';
  const resource = (category, url, title, inlineImage = true) => ({ category, url, title, inlineImage, sourceIds: ['publication'] });
  f.setReply(() => ({ race: catalog.races[0], archive: { sources: [{ id: 'publication', title: '当届发布原文', url: 'https://official.example/release' }], editions: [{ year: '2025',
    gear: [{ category: '参赛服', name: '比赛背心', description: '红色面料，胸前印有赛事标志。' }],
    route: { mapUrl: '/marathon/images/race-archives/beijing-2025-course.png', summary: '起点至终点' },
    officialResources: [resource('route-map', mapUrl, '2025 官方赛道图'), resource('route-map', mapUrl, '重复赛道图'),
      resource('route-map', 'https://official.example/news.html', '文章', false),
      resource('route-map', 'http://official.example/unencrypted', 'HTTP'), resource('route-map', 'https://user@official.example/map', '凭据'),
      resource('route-map', 'javascript:alert(1)', '无效'), resource('route-map', 'https://official.example/a\\b', '无效路径'),
      resource('shirt', shirtUrl, '比赛背心正反面'), resource('shirt', shirtUrl, '重复服装'), resource('medal', medalUrl, '奖牌官方原图')]
  }] } }));
  await f.page.onLoad({ id: 'beijing', tab: 'route' });
  assert.deepEqual(copy(f.page.data.routeImages), [{ url: mapUrl, caption: '2025 官方赛道图', credit: '' }]);
  f.page.previewImage(event({ url: mapUrl, images: f.page.data.routeImages }));
  assert.equal(f.previews.at(-1).current, mapUrl);
  f.page.openEdition(event({ id: 'shirt', year: '2025' }));
  const shirt = f.page.data.galleryGroups[0];
  assert.equal(shirt.items[0].images.length, 0);
  assert.equal(shirt.items[0].description, '红色面料，胸前印有赛事标志。');
  assert.deepEqual(copy(shirt.references), ['publication']);
  assert.ok(!JSON.stringify(shirt).includes(shirtUrl));
  f.page.pickGallery(event({ id: '奖牌' }));
  assert.equal(f.page.data.galleryGroups[0].items.length, 0);
  assert.deepEqual(copy(f.page.data.galleryGroups[0].references), ['publication']);
  assert.ok(!JSON.stringify(f.page.data.galleryGroups).includes(medalUrl));
  f.page.imageError(event({ url: medalUrl }));
  assert.equal(f.page.data.galleryType, '奖牌');
  assert.deepEqual(copy(f.page.data.galleryGroups[0].references), ['publication']);
});

test('registration surfaces confirmed schedule, quota and fee even without a published lottery breakdown', async () => {
  const race = catalog.races.find(item => item.id === 'shanghai');
  const { page, setReply } = fixture();
  setReply(() => ({
    race,
    archive: { editions: [{
      year: '2026', date: '2026-11-29', status: 'scheduled',
      registration: { opens: '2026-04-27', plannedQuota: '23,000 人', fee: '200 元', applicants: '' }
    }] }
  }));
  await page.onLoad({ id: race.id, tab: 'entry' });
  assert.deepEqual(copy(page.data.entrySummary), [
    { label: '比赛日期', value: '2026-11-29' },
    { label: '报名开始', value: '2026-04-27' },
    { label: '计划名额', value: '23,000 人' },
    { label: '报名费用', value: '200 元' }
  ]);
  assert.equal(page.data.entryMetrics.length, 0);
});

test('edition filters show a sourced full article for each archived edition', async () => {
  const missing = [];
  for (const race of catalog.races) {
    if (race.id === 'beijing') continue;
    const archive = archives[race.id];
    const { page } = fixture();
    await page.onLoad({ id: race.id, tab: 'updates' });
    for (const edition of archive.editions) {
      const article = (archive.stories || []).find(item =>
        String(item.editionYear) === String(edition.year) && item.summary?.trim() &&
        item.body?.split(/\n\s*\n/).filter(Boolean).length >= 2 && item.sourceIds?.length
      );
      if (!article) {
        missing.push(race.id + ' ' + edition.year);
        continue;
      }
      const yearIndex = page.data.storyYearFilters.indexOf(String(edition.year));
      page.pickFilterYear(event({ scope: 'story' }, String(yearIndex)));
      const row = page.data.stories.find(item => item.title === article.title);
      assert.ok(row, race.id + ' ' + edition.year);
      page.openArticle(event({ key: row.key }));
      assert.ok(page.data.activeArticle.paragraphs.length >= 2);
      assert.ok(page.data.activeArticle.sources.length > 0);
      page.closeArticle();
    }
  }
  assert.deepEqual(missing, []);
});

test('Chongqing draw data keeps the full marathon and mini race pools distinct', async () => {
  const { page } = fixture();
  await page.onLoad({ id: 'chongqing', tab: 'entry', year: '2025' });
  const metrics = Object.fromEntries(page.data.entryMetrics.map(item => [item.label, item.value]));
  assert.match(metrics['抽签人数'] || '', /215116.*17133/);
  assert.match(metrics['抽签名额'] || '', /15680.*8000/);
  assert.match(metrics['公布中签率'] || '', /7\.29%.*46\.69%/);
});

test('an early edition with only an announced direct-entry arrangement shows that arrangement', async () => {
  const { page } = fixture();
  await page.onLoad({ id: 'changsha', tab: 'entry', year: '2027' });
  assert.match(page.data.entrySummary.find(item => item.label === '已公布安排')?.value || '', /10人/);
});

test('results default to the most recent edition with results and legacy links remain usable',async()=>{
  const f=fixture();f.page.onLoad({id:'shanghai'});await settle();
  assert.equal(f.page.data.entryYear,'2026');assert.equal(f.page.data.resultsYear,'2025');
  const bj=fixture();bj.page.onLoad({id:'beijing',tab:'logistics',year:'2024',fromRaceId:'full-beijing'});await settle();
  assert.equal(bj.page.data.tab,'entry');assert.equal(bj.page.data.entrySection,'guide');assert.equal(bj.page.data.entryYear,'2024');assert.equal(bj.page.data.routeYear,'2026');assert.equal(bj.page.data.fromRace.id,'full-beijing');
  const share=bj.page.onShareAppMessage();assert.ok(share.path.includes('tab=entry'));assert.ok(share.path.includes('year=2024'));assert.ok(share.path.includes('section=guide'));
  const invalid=fixture();invalid.page.onLoad({id:'beijing',tab:'unknown',year:'1900',fromRaceId:'unrelated'});await settle();assert.equal(invalid.page.data.tab,'overview');assert.equal(invalid.page.data.fromRace,null);
});

test('uploaded cover, annual multi-image groups, albums and stories use actual public media without fake placeholders',async()=>{
  const f=fixture(),media='/marathon/api/race-archive-media/beijing/'+('a'.repeat(64))+'.png',second='/marathon/api/race-archive-media/beijing/'+('b'.repeat(64))+'.jpg';
  const raw=copy(archives.beijing);raw.hero={imageUrl:media};raw.editions[0].gear.find(g=>g.category==='参赛服').images=[{url:media,caption:'正面'},{url:second,caption:'背面'}];raw.photoAlbums=[{id:'photos-2026',title:'2026赛事照片',year:'2026',media:[{url:media,caption:'起跑'},{url:second,caption:'冲线'}]}];raw.updates=[{id:'new-story',title:'后台维护的新鲜事',body:'真实内容',images:[{url:media}]}];raw.news=[{id:'new-news',title:'后台新闻',summary:'摘要',body:'正文',publishedAt:'2026-11-14'}];
  f.setReply(()=>({race:catalog.races[0],archive:raw,relatedRaces:[]}));f.page.onLoad({id:'beijing'});await settle();
  assert.equal(f.page.data.heroUrl,'https://runner.example'+media);
  const group=f.page.data.galleryGroups[0].items[0];assert.deepEqual(copy(group.images.map(i=>i.caption)),['正面','背面']);
  f.page.previewImage(event({url:group.images[1].url,images:group.images}));assert.equal(f.previews[0].current,'https://runner.example'+second);assert.equal(f.previews[0].urls.length,2);
  f.page.pickGallery(event({id:'官方图集'}));f.page.previewAlbum(event({id:'photos-2026'}));assert.equal(f.previews[1].urls.length,2);
  assert.ok(f.page.data.stories.some(story=>story.key==='stories:new-story'));
  for(const story of raw.stories)assert.ok(f.page.data.stories.some(item=>item.title===story.title),'Admin updates and researched stories stay visible');
  f.page.openArticle(event({key:'stories:new-story'}));assert.deepEqual(copy(f.page.data.activeArticle.paragraphs),['真实内容']);f.page.closeArticle();assert.equal(f.page.data.activeArticle,null);
  f.page.openArticle(event({key:'news:new-news'}));assert.deepEqual(copy(f.page.data.activeArticle.paragraphs),['正文']);
  const count=f.previews.length;for(const url of ['javascript:alert(1)','data:text/html,no','//evil.example/image','http://evil.example/image','/marathon/api/race-archive-media/beijing/../../secret.png'])f.page.previewImage(event({url,images:[{url}]}));assert.equal(f.previews.length,count);
  f.page.heroError();assert.equal(f.page.data.heroFailed,true);
});

test('topic load failures can retry, unloaded pages ignore late responses, empty archives stay readable',async()=>{
  const failure=fixture();failure.setReply(()=>{throw Error('连接失败');});failure.page.onLoad({id:'beijing'});await settle();assert.equal(failure.page.data.message,'连接失败');
  failure.setReply(()=>({race:catalog.races[0],archive:{intro:'空档案',editions:[],stories:[]},relatedRaces:[]}));await failure.page.load();assert.equal(failure.page.data.message,'');assert.equal(failure.page.data.entryEdition,null);assert.equal(failure.page.data.albums.length,0);
  for(const name of ['race-archive','race-catalog']){const f=fixture(name);let resolve;f.setReply(()=>new Promise(done=>{resolve=done;}));f.page.onLoad({id:'beijing'});await settle();f.page.onUnload();const before=f.patches.length;resolve({race:catalog.races[0],archive:archives.beijing,races:catalog.races});await settle();assert.equal(f.patches.length,before);}
});

test('template presents local years, article attribution and no archive audit panels',()=>{
  const template=fs.readFileSync(path.join(ROOT,'miniprogram/pages/race-archive/race-archive.wxml'),'utf8');
  assert.doesNotMatch(template,/本栏资料来源|activeSources|archive-edition-bar/);
  assert.doesNotMatch(template,/逐届资料与缺项|资料来源与核验|收录说明与待补充|toggleAnnual|toggleSources|toggleCoverage/);
  assert.doesNotMatch(template,/copyResource|copySource|查看原文|↗/);assert.match(template,/toggleHistory/);assert.match(template,/archive-records/);assert.match(template,/activeArticle\.sources/);
  assert.doesNotMatch(template,/copyArchiveResource|复制链接|resource-links/);
  assert.match(template,/wx:else[^>]*>暂未收录该届官方赛道图/);
  assert.match(template,/piece\.sourceIds/);
  for(const id of ['overview','entry','route','results','gallery','updates'])assert.ok(template.includes("tab === '"+id+"'"));
  assert.match(template,/piece.images/);assert.match(template,/data-images/);assert.match(template,/previewAlbum/);assert.match(template,/图片待补充/);
  assert.doesNotMatch(template,/道路顺序|跑法参考|这一版的变化/);
  const css=fs.readFileSync(path.join(ROOT,'miniprogram/pages/race-archive/race-archive.wxss'),'utf8');assert.doesNotMatch(css,/font-size:(?:[0-9]|1[01])px/);assert.match(css,/archive-accent/);
});

test('directory still intersects independent filters and handles failure, retry and empty lists',async()=>{
  const f=fixture('race-catalog');f.page.onLoad({});await settle();assert.equal(f.page.data.races.length,catalog.races.length);
  f.page.onQ(event({},'北马'));f.page.pickWa(event({},'1'));await settle();f.page.pickCaa(event({},'1'));await settle();const query=new URL(f.requests.at(-1),'https://local.example').searchParams;assert.equal(query.get('q'),'北马');assert.equal(query.get('wa'),'白金标');assert.equal(query.get('caa'),'A类');
  f.setReply(()=>{throw Error('不可用');});await f.page.load();assert.equal(f.page.data.message,'不可用');f.setReply(()=>({races:[]}));await f.page.load();assert.equal(f.page.data.message,'');assert.equal(f.page.data.races.length,0);
});

test('new city archive preserves history, records, year-specific advice and safe evidence without images',async()=>{
  const f=fixture(),source={id:'official',title:'2025官方公告',publisher:'赛事组委会',url:'https://official.example/notice',applicableYears:['2025'],verifiedAt:'2026-11-18'};
  const history=Array.from({length:7},(_,i)=>({date:String(2014+i),title:'历史节点'+i,body:'已核验的节点内容',sourceIds:['official']}));
  const record={group:'男子赛会纪录',project:'马拉松',athlete:'Test Runner',time:'02:08:01',editionId:'wuxi-2025',verifiedThroughEditionId:'wuxi-2025',verifiedAt:'2026-11-18'};
  const edition={year:'2025',editionName:'2025赛事',date:'2025-03-23',status:'completed',events:[{project:'马拉松',plannedParticipants:20000,fee:'以该届公告为准'}],route:{summary:'起点 → 城市公园 → 终点'},registration:{method:'2025抽签'},participation:{},results:[],gear:[],logistics:{tips:[{title:'提前安排领物',body:'依据2025公告预留本人领物时间',kind:'editorial-advice'}]}};
  const mapLink = { category:'route-map', title:'查看2025年官方赛道图', url:source.url, sourceIds:[source.id] };
  edition.officialResources = [mapLink,{...mapLink,url:'javascript:alert(1)'}];
  f.setReply(()=>({race:{id:'wuxi',name:'无锡马拉松',city:'无锡'},archive:{intro:'赛事简介',profile:{foundingYear:'2014',entryNotes:['2025报名设候补']},history,records:[record],editions:[edition],stories:[{id:'edition-story',title:'2025赛事故事',body:'2025赛事正文',editionYear:'2025',sourceIds:['official']}],sources:[source,{...source,id:'unrelated',url:'javascript:alert(1)'}],gaps:[{reason:'历史费用待核实'}]},relatedRaces:[]}));
  f.page.onLoad({id:'wuxi',q:'锡马',wa:'金标'});await settle();
  assert.equal(f.page.data.heroUrl,'');assert.equal(f.page.data.landmarkSrc,'/images/race-landmarks/wuxi.png');assert.equal(f.page.data.visibleHistory.length,5);
  f.page.toggleHistory();assert.equal(f.page.data.visibleHistory.length,7);f.page.toggleHistory();assert.equal(f.page.data.visibleHistory.length,5);
  assert.equal(f.page.data.records[0].time,'02:08:01');assert.deepEqual(copy(f.page.data.entryNotes),['2025报名设候补']);assert.equal(f.page.data.entryTips.length,1);assert.equal(f.page.data.entryEvents[0].plannedParticipants,20000);assert.equal(f.page.data.entryStatus,'已举办');
  assert.ok(f.page.data.directoryUrl.includes(encodeURIComponent('锡马')));
  assert.equal(f.page.data.routeImages.length, 0);
  f.page.pickTab(event({id:'updates'}));f.page.openArticle(event({key:'stories:edition-story'}));
  assert.deepEqual(copy(f.page.data.activeArticle.sources),[{id:'official',title:'2025官方公告',publisher:'赛事组委会',publishedAt:''}]);

});

test('directory consumes full certification options and preserves non-default certification links',async()=>{
  const f=fixture('race-catalog');f.setReply(()=>({races:[],filterOptions:{worldAthletics:['白金标','金标','标牌'],caa:['A类','B类']}}));f.page.onLoad({wa:'标牌',caa:'B类'});await settle();
  assert.equal(f.page.data.waOptions[f.page.data.waIndex],'标牌');assert.equal(f.page.data.caaOptions[f.page.data.caaIndex],'B类');
  f.page.pickCaa(event({},'1'));await settle();assert.equal(new URL(f.requests.at(-1),'https://local.example').searchParams.get('caa'),'A类');
});

test('comparison keeps project, country scope, timing and the source attached to each podium placing', () => {
  const { crossYearSeries } = require('../miniprogram/pages/race-archive/journal');
  const result = (group, patch = {}) => ({ group, athlete: 'Runner', time: '02:12:34', timing: '枪声成绩', sourceIds: ['official'], ...patch });
  const editions = [{ year: '2026', distance: '全程马拉松', results: [
    result('马拉松男子亚军／中国籍第一'), result('半程马拉松女子冠军', { timing: '净时' }),
    result('女子冠军', { sourceIds: [] }), result('马拉松女子第二十名'), result('迷你马拉松女子冠军'),
    result('女子冠军', { project: '10公里' }), result('全国锦标赛男子冠军'), result('马拉松女子冠军', { timing: '' })
  ] }];
  const keys = crossYearSeries(editions).map(series => series.key);
  assert.deepEqual(keys, ['全马|男子|公开组|2|枪时', '全马|男子|中国籍|1|枪时', '半马|女子|公开组|1|净时']);
  assert.equal(crossYearSeries(editions, true).filter(series => series.timing === '未注明').length, 1);
});

test('Wuxi qualification, route focus, dated exhibits and comparable results remain independent', async () => {
  const { page } = fixture();
  await page.onLoad({ id: 'wuxi', tab: 'entry', year: '2026' });
  assert.match(page.data.entryEdition.registration.qualification, /20周岁/);
  assert.ok(page.data.timeline.find(step => step.label === '缴费'));
  page.pickTab(event({ id: 'route' }));
  assert.equal(page.data.routeFocus.focus, true);
  assert.ok(page.data.routeFocus.analysis);
  page.evidence(event({ ids: page.data.routeFocus.sourceIds }));
  assert.ok(page.data.activeArticle.sources.length);
  page.closeArticle();
  page.pickTab(event({ id: 'results' }));
  page.pickGender(event({ gender: '女子' }));
  const chart = page.data.chart;
  assert.equal(chart.timing, '枪时');
  assert.equal(chart.project, '全马');
  assert.ok(page.data.reported.every(row => !chart.rows.some(point => row.year === point.year)));
  page.pickPoint(event({ year: chart.rows[0].year }));
  assert.equal(page.data.currentPoint.athlete, chart.rows[0].athlete);
  page.pickTab(event({ id: 'gallery' }));
  assert.ok(!page.data.galleryTypes.includes('完赛包'));
  assert.equal(page.data.entryYear, '2026');
});

test('dated route revision shows the two versions and opens their evidence only in the applicable edition', async () => {
  const f = fixture(), archive = copy(archives.guangzhou);
  const year = '2026', edition = archive.editions.find(item => String(item.year) === year);
  const prior = archive.editions.find(item => String(item.year) === '2025');
  const ids = [...new Set([...edition.route.sourceIds, ...prior.route.sourceIds])];
  edition.route.revision = { previousYear: '2025', before: prior.route.summary, after: edition.route.summary, sourceIds: ids };
  delete prior.route.revision;
  f.setReply(() => ({ race: catalog.races.find(race => race.id === 'guangzhou'), archive }));
  await f.page.onLoad({ id: 'guangzhou', tab: 'route', year });
  assert.equal(f.page.data.revision.before, prior.route.summary);
  assert.equal(f.page.data.revision.after, edition.route.summary);
  f.page.evidence(event({ ids: f.page.data.revision.sourceIds }));
  assert.ok(f.page.data.activeArticle.sources.length >= 2);
  f.page.closeArticle();
  f.page.pickYear(event({ scope: 'route' }, f.page.data.years.indexOf('2025')));
  assert.equal(f.page.data.revision, null);
});

test('Beijing short features open their own sources in the overview and link to the Beijing pacer roster', async () => {
  const copied = [];
  const {page} = fixture('race-archive', { setClipboardData({data}) { copied.push(data); } });
  await page.onLoad({id: 'beijing'});
  const [city, field, pace] = page.data.overviewHighlights;
  assert.equal(Boolean(city.inline), false);
  assert.equal(field.inline, true);
  assert.equal(pace.inline, true);
  assert.equal(pace.pacerUrl, '/pages/news/news?tab=pacer&raceId=1000452015');
  assert.ok(!field.pacerUrl);
  assert.equal(field.body, archives.beijing.highlights[1].body);
  assert.equal(pace.body, archives.beijing.highlights[2].body);
  assert.deepEqual(copy(page.data.expandedFeatureSources), {});
  for (const feature of [field, pace]) {
    assert.deepEqual(copy(feature.citations.map(item => item.id)), feature.sourceIds);
    for (const citation of feature.citations) {
      const original = archives.beijing.sources.find(item => item.id === citation.id);
      assert.equal(citation.publisher, original.publisher);
      assert.equal(citation.publishedAt, original.publishedAt);
      assert.equal(citation.url, original.url);
    }
    page.toggleFeatureSources(event({art: feature.art}));
    assert.equal(page.data.expandedFeatureSources[feature.art], true);
    assert.equal(page.data.tab, 'overview');
    assert.equal(page.data.activeArticle, null);
  }
  page.copyFeatureCitation(event({url: pace.citations[0].url}));
  page.copyFeatureCitation(event({url: 'javascript:noop()'}));
  assert.deepEqual(copied, [pace.citations[0].url]);
  page.toggleFeatureSources(event({art: 'field'}));
  assert.equal(page.data.expandedFeatureSources.field, false);
  assert.equal(page.data.expandedFeatureSources.pace, true);
  page.openArticle(event({section: 'feature', index: 0}));
  assert.equal(page.data.activeArticle.title, city.title);
  page.closeArticle();
  assert.equal(page.data.activeArticle, null);

  const atlas = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/race-archive/beijing-atlas.wxml'), 'utf8');
  assert.match(atlas, /<view wx:if="{{item.inline}}"[^>]*>[\s\S]*?{{item.body}}/);
  assert.match(atlas, /wx:if="{{expandedFeatureSources\[item.art\]}}"/);
  assert.match(atlas, /bindtap="toggleFeatureSources"/);
  assert.match(atlas, /<navigator wx:if="{{item.pacerUrl}}"[^>]*url="{{item.pacerUrl}}"/);
  assert.match(atlas, /<button wx:else[^>]*data-section="feature"[^>]*bindtap="openArticle"/);
});

test('unavailable feature source links and other cities keep their own presentation', async () => {
  const f = fixture();
  const archive = copy(archives.beijing);
  archive.highlights[1].sourceIds = ['missing', 'offline'];
  archive.sources.push({id: 'offline', title: '纸本赛事手册', publisher: '赛事组委会', url: 'javascript:noop()'});
  f.setReply(() => ({race: {id:'beijing',name:'北京马拉松'}, archive}));
  await f.page.onLoad({id:'beijing'});
  const field = f.page.data.overviewHighlights[1];
  assert.equal(field.citations.length, 1);
  assert.equal(field.citations[0].title, '纸本赛事手册');
  assert.equal(field.citations[0].url, '');

  const {page} = fixture();
  await page.onLoad({id:'wuxi'});
  assert.ok(page.data.overviewHighlights.every(item => !item.inline));
});
