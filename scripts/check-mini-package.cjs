'use strict';
// Raw runtime-source budget, with headroom for DevTools compilation overhead.
// This is not a substitute for the package size returned by a WeChat preview.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..', 'miniprogram');
const config = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'));
const budget = 1536 * 1024;
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const packageRoots = (app.subPackages || app.subpackages || []).map(pkg => pkg.root.replace(/\/$/, ''));
const rules = config.packOptions || {};
function matches(file, rule) {
  const name = file.toLowerCase(), value = rule.value.toLowerCase().replace(/^\/+/, '');
  if (rule.type === 'suffix') return name.endsWith(value);
  if (rule.type === 'file') return name === value;
  if (rule.type === 'folder') return name === value || name.startsWith(value + '/');
  throw Error('Unsupported packaging rule: ' + rule.type);
}
function included(file) {
  if (/^project(?:\.private)?\.config\.json$/.test(file)) return false;
  return (rules.include || []).some(rule => matches(file, rule)) || !(rules.ignore || []).some(rule => matches(file, rule));
}
function files(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name;
    assert.ok(!entry.isSymbolicLink(), 'Unexpected package symlink: ' + name);
    if (entry.isDirectory()) return files(path.join(dir, entry.name), name + '/');
    return [{ name, bytes: fs.statSync(path.join(root, name)).size }];
  });
}
const all = files(root), runtime = all.filter(file => included(file.name));
const bytes = runtime.reduce((sum, file) => sum + file.bytes, 0);
const assets = new Set();
for (const file of runtime.filter(file => /\.(?:js|wxml|wxss|json)$/.test(file.name))) {
  const source = fs.readFileSync(path.join(root, file.name), 'utf8');
  for (const match of source.matchAll(/(?:\/)?images\/[\w/-]+\.(?:png|jpe?g|webp|svg)/g)) {
    const asset = match[0].replace(/^\//, '');
    assets.add(asset);
    assert.ok(fs.existsSync(path.join(root, asset)), file.name + ' references missing asset ' + asset);
    assert.ok(included(asset), file.name + ' references excluded asset ' + asset);
  }
}
// Both clients ship the same three index illustrations. Any other local image
// referenced by a page is already checked against the packaging rules above.
for (const key of ['calendar', 'radar', 'news']) {
  assert.ok(assets.has('images/field-guide/' + key + '.png'), 'Required home illustration: ' + key);
}
for (const option of ['minified', 'minifyWXSS', 'minifyWXML']) {
  assert.equal(config.setting[option], true, 'Enable ' + option + ' to preserve package headroom');
}
assert.equal(config.setting.uploadWithSourceMap, false, 'Source maps must stay outside the runtime package');
const packageBytes = Object.fromEntries(['main', ...packageRoots].map(name => [name, 0]));
for (const file of runtime) {
  const packageName = packageRoots.find(folder => file.name.startsWith(folder + '/')) || 'main';
  packageBytes[packageName] += file.bytes;
}
for (const [name, size] of Object.entries(packageBytes)) {
  assert.ok(size <= budget, `Mini package ${name} sources ${(size / 1024).toFixed(1)} KiB exceed ${budget / 1024} KiB budget`);
}
const report = {
  kind: 'Raw runtime-source budget; actual compiled size must be verified in DevTools',
  passed: true,
  sourceBytes: bytes,
  budgetBytes: budget,
  packageBytes,
  headroomToTwoMiB: 2 * 1024 * 1024 - Math.max(...Object.values(packageBytes)),
  packagedFiles: runtime.length,
  referencedImages: assets.size,
  excludedBytes: all.reduce((sum, file) => sum + file.bytes, 0) - bytes,
  excluded: all.filter(file => !included(file.name)),
};
console.log(JSON.stringify(report, null, 2));
