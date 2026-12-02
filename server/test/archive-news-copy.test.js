const test = require('node:test');
const assert = require('node:assert/strict');
const load = city => require('../../shared/race-archives/'+city+'.json');
test('historical stories preserve timing, the population counted and the edition of each instruction', () => {
  const chongqing = load('chongqing').stories.find(row => row.title.includes('最后百米'));
  assert.match(chongqing.body, /2小时13分46秒/);
  assert.match(chongqing.body, /中国籍/);
  const dongying = load('dongying').stories.find(row => row.title.includes('同秒'));
  assert.match(dongying.body, /2小时29分51秒/);
  const wx = load('wuxi').news.find(row => row.title.includes('成绩证书'));
  assert.match(wx.body, /2026/);
  assert.match(wx.body, /NFC/);
  const shenzhen = load('shenzhen').news.find(row => row.title.includes('出口'));
  assert.match(shenzhen.body, /12月6日/);
  assert.ok(shenzhen.sourceIds.length > 0);
});
