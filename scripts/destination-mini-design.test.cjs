const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'miniprogram');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('every registered mini page uses the same navigation and service surfaces', () => {
  const app = JSON.parse(read('app.json'));
  const routes = [...app.pages, ...app.subPackages.flatMap(pkg => pkg.pages.map(page => pkg.root + '/' + page))];
  assert.equal(new Set(routes).size, routes.length);
  assert.equal(app.tabBar.selectedColor, '#593c91');
  assert.equal(app.tabBar.backgroundColor, '#ffffff');
  assert.equal(app.window.backgroundColor, '#f6f5f8');
  assert.doesNotMatch(read('pages/races/races.js'), /setTabBarStyle|setTabBarItem/, 'leaving home must retain the same navigation');
  for (const route of routes) {
    const options = JSON.parse(read(route + '.json'));
    const page = read(route + '.wxss');
    if (options.navigationStyle !== 'custom') assert.equal(options.navigationBarBackgroundColor || app.window.navigationBarBackgroundColor, '#ffffff', route);
    assert.ok(read(route + '.wxml').trim(), route);
    assert.doesNotMatch(page, /#(?:173e3a|fffaf0|f5f0e6|204e40|163b38|ecedde)\b/i, route);
  }
  for (const tab of app.tabBar.list) {
    const icon = fs.readFileSync(path.join(root, tab.selectedIconPath));
    assert.ok(icon.readUInt32BE(16) >= 75);
    assert.ok(!icon.equals(fs.readFileSync(path.join(root, tab.iconPath))));
  }
});
