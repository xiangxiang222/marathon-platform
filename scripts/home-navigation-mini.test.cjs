const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {fixture, event, settle, race} = require('./participation-mini-regression.cjs');

const mini = join(__dirname, '..', 'miniprogram');
const home = readFileSync(join(mini, 'pages/races/races.wxml'), 'utf8');
const css = readFileSync(join(mini, 'pages/races/races.wxss'), 'utf8');
const news = readFileSync(join(mini, 'pages/news/news.wxml'), 'utf8');

test('home shows today as text and one shortcut per destination, with clubs in the tab bar', () => {
  const shortcuts = [...home.matchAll(/<navigator class="quick-entry" url="([^"]+)">\s*<image[^>]*\/>\s*<text>([^<]+)<\/text>/g)];
  assert.deepEqual(shortcuts.map(match => match.slice(1,3)), [
    ['/pages/calendar/calendar','赛事日历'], ['/pages/radar/radar','拿奖雷达'], ['/pages/news/news','跑圈资讯']
  ]);
  const links = [...home.matchAll(/<navigator\b[^>]*\burl="([^"]+)"/g)].map(match => match[1]);
  for (const [,url] of shortcuts) assert.equal(links.filter(link => link === url).length, 1, url);
  assert.ok(!links.includes('/pages/clubs/clubs'));
  assert.ok(links.includes('/pages/news/news?tab={{item.tab}}'));
  const manifest = JSON.parse(readFileSync(join(mini,'app.json'), 'utf8'));
  assert.equal(manifest.tabBar.list.find(tab => tab.text === '跑团').pagePath, 'pages/clubs/clubs');
  for (const plate of ['calendar','radar','news']) {
    const file = 'images/destination/' + plate + '.png';
    assert.ok(home.includes('src="/' + file + '"'), 'local shortcut art ' + plate);
    const png = readFileSync(join(mini,file));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.ok(png.readUInt32BE(16) >= 3 * 25 && png.readUInt32BE(20) >= 3 * 25, 'native art is sharp at 3x');
  }
  const header = home.slice(0, home.indexOf('<view class="home-header">'));
  assert.match(header, /<text[^>]*>{{todayLabel}}<\/text>/);
  assert.doesNotMatch(header, /<navigator|bindtap=|›|calendar-mark/);
  assert.doesNotMatch(home, /home-discover|discover-calendar|见证中国速度|跑圈新鲜事/);
  assert.doesNotMatch(css, /home-discover|discover-calendar|calendar-art|discover-card|home-calendar-link/);
  assert.match(css, /\.quick-entries\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
});

test('home keeps its archive and filtered race list, and queries only public races and reminders', async () => {
  const races = Array.from({length: 55}, (_, i) => ({...race, id: 'race-' + i}));
  const {page, requests} = fixture('races', url => {
    if (url.startsWith('/races?')) return {races, total:races.length};
    return {};
  });
  await page.load();
  assert.deepEqual(Array.from(page.data.races, item => item.id), races.map(item => item.id));
  const input = '  北京  ';
  page.onQ(event({}, input));
  assert.equal(page.data.searching, false);
  page.openFinderMonth();
  page.pickFinderMonth(event({value:'2026-12'}));
  page.openFinderProject();
  page.pickFinderProject(event({value:'full'}));
  assert.equal(requests.filter(call => call.url.startsWith('/races?')).length,1);
  await page.submitFinder();
  assert.equal(page.data.searching,true);
  assert.equal(page.data.races.length, races.length);
  const combined = new URL(requests.filter(call => call.url.startsWith('/races?')).at(-1).url, 'https://example.test').searchParams;
  assert.deepEqual([combined.get('finder'),combined.get('q'),combined.get('month'),combined.get('distance')],['1','北京','2026-12','full']);
  page.onQ(event({}, '深圳'));
  await page.load();
  assert.ok(requests.filter(call => call.url.startsWith('/races?')).at(-1).url.includes(encodeURIComponent('北京')));
  await page.resetFinder();
  assert.equal(page.data.searching, false);
  assert.equal(page.data.finderProject,'');
  assert.equal(page.data.finderMonth,'');
  assert.equal(page.data.finderQ,'');
  const urls = requests.map(request => new URL(request.url, 'https://example.test'));
  assert.equal(urls.find(url => url.searchParams.get('q') === '北京').searchParams.get('status'), 'all');
  assert.ok(urls.some(url => url.pathname === '/reminders'));
  for (const url of urls.filter(item => ['/races','/reminders'].includes(item.pathname))) {
    assert.equal(url.searchParams.get('scope'), 'public', url.pathname);
    assert.ok(!url.searchParams.has('page'), url.href);
  }
  assert.doesNotMatch(home, /上一页|下一页/);
  assert.match(home, /<block wx:if="{{!searching}}">\s*<view class="quick-entries">/);
  assert.match(home, /wx:if="{{!searching}}" class="home-race-catalog"/);
  assert.match(home, /url="\/pages\/race-catalog\/race-catalog"/);
  assert.match(home, /url="\/pages\/race\/race\?id={{item.id}}"/);
  assert.match(home, /searching \? '搜索结果' : '全部赛事'/);
});

test('runners can still open the athlete directory from running news', async () => {
  assert.match(news, /class="profile-entry" data-tab="{{entry.id}}" bindtap="switchTab"/);
  const {page,requests} = fixture('news', () => ({profiles:[],meta:{}}));
  page.onLoad({});
  assert.equal(page.data.tab, 'all');
  const athlete = page.data.profileEntries.find(entry => entry.id === 'athlete');
  assert.equal(athlete.title, '运动员档案');
  page.switchTab(event({tab:athlete.id}));
  await settle();
  assert.equal(page.data.tab, 'athlete');
  assert.ok(requests.some(item => new URL(item.url, 'https://example.test').searchParams.get('type') === 'athlete'));
});

test('the current edition links its race and report alongside both profile directories', async () => {
  const edition = {
    cover: {kind:'race',cityKey:'shenzhen',archiveId:'shenzhen',edition:'2026',title:'2026深圳马拉松',city:'深圳',date:'2026-12-06',raceId:'race-深圳',distances:['全马']},
    news: {id:37,title:'深圳公布赛事路线',date:'2026-11-28',raceId:'race-深圳',city:'深圳'},
    athlete: {id:'pb-1',name:'选手甲',pb:'2:06:57',gender:'男'}
  };
  const {page,requests} = fixture('races', url => url === '/home/edition' ? edition : {});
  page.onShow();
  await settle();
  assert.equal(requests.filter(item=>item.url === '/home/edition').length,1);
  const {cover,news} = page.data.edition;
  assert.equal(cover.url, '/pages/race/race?id='+encodeURIComponent('race-深圳'));
  assert.equal(cover.image, 'https://runner.example/marathon/images/home-edition/shenzhen.webp');
  assert.equal(cover.displayTitle, '深圳马拉松');
  assert.equal(cover.dateLabel, '2026.12.06');
  assert.equal(news.url, '/pages/news/detail?type=race&id=37');
  assert.deepEqual(Array.from(page.data.profileDirectories, entry => entry.tab), ['athlete', 'pacer']);
  for (const {tab} of page.data.profileDirectories) {
    const directory = fixture('news');
    directory.page.onLoad({tab});
    assert.equal(directory.page.data.tab,tab);
    assert.equal(directory.page.data.isProfile,true);
  }
  assert.match(home, /wx:if="{{!searching}}" class="home-edition"/);
  assert.ok(home.indexOf('class="quick-entries"') < home.indexOf('class="home-edition"'));
  assert.ok(home.indexOf('class="home-edition"') < home.indexOf('class="home-race-catalog"'));
  assert.doesNotMatch(css, /\.edition-headline\s*\{[^}]*line-clamp/, 'The full reported news headline must remain visible on small screens');
  assert.ok(home.includes('url="{{cover.url}}"'));
  assert.ok(home.includes('url="{{edition.news.url}}"'));
  page.coverImageError(event({src:cover.image}));
  assert.equal(page.data.edition.cover.imageFailed, true);
  assert.equal(page.data.edition.cover.url,cover.url);
});

test('the city caption accompanies its loaded photograph and ignores stale network callbacks', () => {
  const { page } = fixture('races', () => ({}));
  page.selectPhoto('深圳');
  const first = page.data.heroSrc;
  page.heroReady(event({src:first}));
  assert.equal(page.data.heroLoaded, true);
  assert.equal(page.data.heroLocation, '深圳湾公园');
  page.selectPhoto('上海');
  const second = page.data.heroSrc;
  assert.ok(second.endsWith('/shanghai-harbor.webp'));
  assert.equal(page.data.heroLoaded, false);
  page.heroReady(event({src:first}));
  page.heroError(event({src:first}));
  assert.equal(page.data.heroLoaded, false);
  assert.equal(page.data.heroFailed, false);
  page.heroReady(event({src:second}));
  assert.equal(page.data.heroLoaded, true);
  assert.equal(page.data.heroLocation, '上海 · 黄浦江');
  page.heroError(event({src:second}));
  assert.equal(page.data.heroLoaded, false);
  page.selectPhoto('其他城市');
  assert.equal(page.data.heroLocation, '深圳湾公园');
  assert.equal(page.data.heroSrc, first);
});

test('archive covers carry their edition and absent or failed stories leave the rest of the page usable', async () => {
  let reply = { cover: {kind:'archive',archiveId:'beijing',edition:'2025',title:'北京马拉松',cityKey:'../unknown'}, news:null, athlete:null };
  const {page} = fixture('races', () => reply);
  await page.loadEdition();
  assert.equal(page.data.edition.cover.url, '/pages/race-archive/race-archive?id=beijing&year=2025');
  assert.equal(page.data.edition.cover.image,'');
  assert.equal(page.data.edition.news,null);
  reply = {cover:null,news:{id:'a/b',title:'赛事新闻'},athlete:{name:'没有详情'}};
  await page.loadEdition();
  assert.equal(page.data.edition.cover,null);
  assert.equal(page.data.edition.news.url,'/pages/news/detail?type=race&id=a%2Fb');
  assert.equal(page.data.profileDirectories.length,2);
  reply = Promise.reject(Error('offline'));
  await page.loadEdition();
  assert.equal(page.data.edition.news.title,'赛事新闻');
});

test('same-day city buttons and swipes select one matching cover, race link, artwork and report', async () => {
  const shenzhen = {kind:'race', raceId:'sz26', cityKey:'shenzhen', city:'深圳', title:'2026深圳马拉松', edition:'2026', date:'2026-12-06', news:{id:7,title:'深圳地铁调整'}};
  const shanghai = {...shenzhen, raceId:'sh26', cityKey:'shanghai', city:'上海', title:'2026上海马拉松', news:{id:8,title:'上海发布路线'}};
  let reply = {covers:[shenzhen,shanghai],cover:shenzhen,news:shenzhen.news,athlete:{id:'p1',name:'李大林',pb:'2:08:30'}};
  const {page} = fixture('races', url => url === '/home/edition' ? reply : {});
  page.onShow(); await settle();
  assert.deepEqual(Array.from(page.data.edition.covers, c=>c.city), ['深圳','上海']);
  assert.equal(page.data.coverIndex,0);
  page.pickCoverCity(event({index:1}));
  assert.equal(page.data.coverIndex,1);
  assert.equal(page.data.edition.cover.url,'/pages/race/race?id=sh26');
  assert.ok(page.data.edition.cover.image.endsWith('/shanghai.webp'));
  assert.equal(page.data.edition.news.url,'/pages/news/detail?type=race&id=8');
  assert.equal(page.data.profileDirectories.length,2);
  page.onCoverSwipe({detail:{current:0,currentItemId:page.data.edition.cover.url,source:''}});
  assert.equal(page.data.coverIndex,1,'a change for a stale slide cannot select another race');
  page.onCoverSwipe({detail:{current:0,currentItemId:page.data.edition.covers[0].url,source:''}});
  assert.equal(page.data.coverIndex,0,'a native swiper change also works when the platform omits the gesture source');
  page.pickCoverCity(event({index:1}));
  page.onHide();
  reply = {...reply,covers:[shanghai,shenzhen]};
  page.onShow(); await settle();
  assert.equal(page.data.coverIndex,0,'return keeps the city even if the list reorders');
  assert.equal(page.data.edition.cover.city,'上海');
  page.onCoverSwipe({detail:{current:1,source:'touch'}});
  assert.equal(page.data.edition.cover.city,'深圳');
  assert.equal(page.data.edition.news.title,'深圳地铁调整');
  page.coverImageError(event({src:page.data.edition.covers[0].image}));
  assert.equal(page.data.edition.covers[0].imageFailed,true);
  assert.ok(!page.data.edition.cover.imageFailed);
  reply = {...reply,covers:[{...shanghai,news:null},shenzhen]};
  await page.loadEdition();
  page.pickCoverCity(event({index:0}));
  assert.equal(page.data.edition.news,null,'a multi-city cover may only show its own report');
  reply = {...reply,covers:[{...shanghai,news:null}]};
  await page.loadEdition();
  assert.equal(page.data.coverIndex,0);
  assert.equal(page.data.edition.cover.city,'上海');
  assert.equal(page.data.edition.news.title,shenzhen.news.title,'a standalone cover keeps the general editorial story when it has no paired report');
  assert.match(home, /wx:if="{{edition.covers.length > 1}}"/);
  assert.match(home, /<swiper\b[^>]*autoplay="{{false}}"[^>]*bindchange="onCoverSwipe"/);
  assert.match(home, /bindtap="pickCoverCity"/);
});
