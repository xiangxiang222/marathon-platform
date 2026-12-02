const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..', 'miniprogram');
const template = readFileSync(path.join(root, 'pages/news/news.wxml'), 'utf8');

function harness() {
  const app = { globalData: {} };
  const routes = [], queries = [];
  const wx = {
    pageScrollTo() {},
    setNavigationBarTitle() {},
    switchTab({ url }) { routes.push(url); },
    navigateTo({ url }) { routes.push(url); }
  };
  async function request(url) {
    const path = new URL(url, 'https://test.invalid');
    if (path.pathname === '/content/profiles') {
      queries.push(path.searchParams);
      return { profiles: [], meta: { raceFilters: [{ id: '1000452015', name: '2026北京马拉松' }] } };
    }
    if (path.pathname === '/races') {
      queries.push(path.searchParams);
      return { races: [{ id: 'example', name: '2019江岸半程马拉松', raceDate: '2019-05-12' }], total: 1 };
    }
    return {};
  }
  function load(file) {
    let page;
    const filename = path.join(root, file + '.js');
    vm.runInNewContext(readFileSync(filename, 'utf8'), {
      Page(definition) { page = definition; }, wx, getApp: () => app, clearTimeout, setTimeout,
      require(name) {
        if (name === '../../utils/request') return { request, ready: () => false };
        if (name === '../../utils/news-sections') return { default: {} };
        return require(path.resolve(path.dirname(filename), name));
      }
    });
    page.setData = (patch, callback) => {
      Object.assign(page.data, patch);
      callback?.();
    };
    return page;
  }
  const button = template.match(/<button\b([^>]*)>去赛历查这场比赛<\/button>/);
  assert.ok(button, 'The race empty state must offer a calendar action');
  assert.match(button[1], /tab\s*===\s*'race'/);
  const action = button[1].match(/bindtap="([^"]+)"/)[1];
  return { news: load('pages/news/news'), races: load('pages/races/races'), action, routes, queries };
}

test('race-news empty action opens the searchable race tab and consumes the keyword once', async () => {
  const { news, races, action, routes, queries } = harness();
  news.setData({ tab: 'race', query: '  江岸 & 海湾  ' });
  news[action]();
  assert.deepEqual(routes, ['/pages/races/races']);
  races.setData({ page: 5, q: 'previous', city: '旧城市' });
  races.onShow();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(races.data.q, '江岸 & 海湾');
  assert.equal(queries[0].get('q'), '江岸 & 海湾');
  assert.equal(queries[0].get('status'), 'all');
  assert.equal(queries[0].get('page'), '1');
  assert.equal(queries[0].has('city'), false);
  assert.equal(races.data.races[0].yearText, '2019');
  races.setData({ q: '下一个关键词' });
  races.onShow();
  assert.equal(queries[1].get('q'), '下一个关键词');
});

test('race-news empty action with a blank query opens the monthly calendar', () => {
  const { news, action, routes } = harness();
  news.setData({ tab: 'race', query: '  ' });
  news[action]();
  assert.deepEqual(routes, ['/pages/calendar/calendar']);
});

test('a Beijing pacer link requests the Beijing edition and preserves it when shared', async () => {
  const { news, queries } = harness();
  news.onLoad({ tab: 'pacer', raceId: '1000452015' });
  await news.load();
  assert.equal(queries[0].get('raceId'), '1000452015');
  assert.equal(news.data.raceFilterOptions[news.data.raceFilterIndex].name, '2026北京马拉松');
  assert.equal(news.onShareAppMessage().path, '/pages/news/news?tab=pacer&raceId=1000452015');
  news.resetPacerFilters();
  assert.equal(queries.at(-1).has('raceId'), false);
  assert.equal(news.onShareAppMessage().path, '/pages/news/news?tab=pacer');
});

test('other news tabs ignore a pacer edition in the entry URL', () => {
  const { news } = harness();
  news.onLoad({ tab: 'athlete', raceId: '1000452015' });
  assert.equal(news.data.raceId, '');
  assert.equal(news.onShareAppMessage().path, '/pages/news/news?tab=athlete');
});
