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
    switchTab({ url }) { routes.push(url); },
    navigateTo({ url }) { routes.push(url); }
  };
  async function request(url) {
    const path = new URL(url, 'https://test.invalid');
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
