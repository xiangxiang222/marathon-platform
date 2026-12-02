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
  assert.ok(!links.includes('/pages/news/news?tab=athlete'));
  const manifest = JSON.parse(readFileSync(join(mini,'app.json'), 'utf8'));
  assert.equal(manifest.tabBar.list.find(tab => tab.text === '跑团').pagePath, 'pages/clubs/clubs');
  const header = home.slice(0, home.indexOf('<view class="home-header">'));
  assert.match(header, /<text[^>]*>{{todayLabel}}<\/text>/);
  assert.doesNotMatch(header, /<navigator|bindtap=|›|calendar-mark/);
  assert.doesNotMatch(home, /home-discover|discover-calendar|见证中国速度|跑圈新鲜事/);
  assert.doesNotMatch(css, /home-discover|discover-calendar|calendar-art|discover-card|home-calendar-link/);
  assert.match(css, /\.quick-entries\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
});

test('home keeps its archive and filtered race list, and queries only public races and reminders', async () => {
  const {page, requests} = fixture('races', url => {
    if (url.startsWith('/races?')) return {races:[race], total:1};
    return {};
  });
  await page.load();
  const input = '  北京  ';
  page.onQ(event({}, input));
  clearTimeout(page.searchTimer);
  assert.equal(page.data.searching, true);
  await page.load();
  assert.equal(page.data.races[0].id, race.id);
  page.onQ(event({}, ''));
  clearTimeout(page.searchTimer);
  await page.load();
  assert.equal(page.data.searching, false);
  const urls = requests.map(request => new URL(request.url, 'https://example.test'));
  assert.equal(urls.find(url => url.searchParams.get('q') === '北京').searchParams.get('status'), 'all');
  assert.ok(urls.some(url => url.pathname === '/reminders'));
  for (const url of urls.filter(item => ['/races','/reminders'].includes(item.pathname))) {
    assert.equal(url.searchParams.get('scope'), 'public', url.pathname);
  }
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
