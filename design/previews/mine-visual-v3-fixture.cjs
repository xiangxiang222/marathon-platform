/* Synthetic presentation data for the current Mine WXML source mirror. */
const route = 'pages/mine/mine';
const careerRoute = 'pages/runner/runner';
const cases = [...['base', 'guest', 'settings', 'results', 'profile'].map(scenario => ({ route, scenario })), { route: careerRoute, scenario: 'career-summary' }];
function prepare(_route, data, scenario) {
  data = JSON.parse(JSON.stringify(data));
  if (_route === careerRoute) {
    data.view = 'career';
    data.currentView = { title: '赛事生涯' };
    data.payload.asOf = '2026-11-27';
    Object.assign(data.payload.career, { finished: 2, raceYears: 2, kmLabel: '63.29', totalTime: '5:04:36', byDistance: [{ key: 'full', label: '全马', count: 1 }, { key: 'half', label: '半马', count: 1 }] });
    data.posterAvailable = true;
    data.filteredResults = [{ key: 'full', day: '10.18', year: '2026', clock: '3:28:16', pb: true, distanceLabel: '全程马拉松', race: { id: 'sample-full', name: '城市马拉松', city: '杭州' } }, { key: 'half', day: '09.20', year: '2025', clock: '1:36:20', pb: true, distanceLabel: '半程马拉松', race: { id: 'sample-half', name: '湖畔半程马拉松', city: '南京' } }];
    data.payload.results = data.filteredResults;
    return { data, components: {}, css: '' };
  }
  data.nickname = '参加城市马拉松与周末跑团训练的跑者';
  data.leader = false;
  data.posterAvailable = true;
  data.career = { finished: 12, provinces: ['浙江', '江苏'], cities: ['杭州', '南京', '上海'], pb: { full: '3:28:16', half: '1:36:20' }, yearKm: 168.7 };
  data.runner.career.pb = [
    { distance: 'full', distanceLabel: '全马最好成绩', clock: '3:28:16', race: { id: 'sample-full', name: '城市马拉松', raceDate: '2026-10-18' } },
    { distance: 'half', distanceLabel: '半马最好成绩', clock: '1:36:20', race: { id: 'sample-half', name: '湖畔半程马拉松', raceDate: '2026-09-20' } }
  ];
  data.results = [{ raceId: 'sample-full', distance: 'full', clock: '3:28:16', pb: true, race: { id: 'sample-full', name: '城市马拉松', raceDate: '2026-10-18' } }, { raceId: 'sample-half', distance: 'half', clock: '1:36:20', pb: true, race: { id: 'sample-half', name: '湖畔半程马拉松', raceDate: '2026-09-20' } }];
  if (scenario === 'guest') Object.assign(data, { nickname: '', runner: null, clubs: [], plans: [], results: [], nextRace: null, ready: false, posterAvailable: false });
  else data.mainTab = scenario === 'base' ? 'overview' : scenario;
  return { data, components: {}, css: '' };
}
async function audit({ page, scenario }) {
  if (scenario === 'career-summary') {
    const history = page.locator('.history-entry');
    if (await history.count() !== 1 || (await history.boundingBox()).height < 44) return ['history link must remain accessible'];
    if (!(await page.locator('.career-number').innerText()).includes('2') || await page.locator('.timeline-row').count() !== 2) return ['career data must show actual finish and timeline counts'];
  }
  if (scenario === 'results' && await page.locator('.career-summary > view, .career-summary > div').count() !== 3) return ['complete-records summary must display all three statistics'];
  if (scenario === 'guest') {
    const login = await page.locator('.guest-login-row button').boundingBox();
    if (!login || login.height < 44 || await page.locator('.account-stats').count()) return ['guest login should stay accessible without signed-in stats'];
  }
  if (scenario === 'base') {
    const boxes = await page.locator('.account-stats > *').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    if (boxes.length !== 3 || boxes.some(({ width, height }) => width < 44 || height < 44)) return ['signed-in summary must keep three accessible targets'];
  }
  return [];
}
module.exports = { cases, prepare, audit };
