import test from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { fontOptions, readAppearance, resolveTheme, settingsPageFromQuery } from '../src/appearance.js';
import { appearanceStyles } from '../appearance-styles.js';

test('device preferences default independently even after malformed storage', () => {
  assert.deepEqual(readAppearance('oops'), {theme:'system',fontSize:'standard'});
  assert.deepEqual(readAppearance('{"theme":"other","fontSize":"large"}'), {theme:'system',fontSize:'large'});
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(settingsPageFromQuery('font'), 'font');
  assert.equal(settingsPageFromQuery(['theme','main']), '');
});

test('new and existing users can select the smaller default, small and previous body size', () => {
  assert.deepEqual(fontOptions.map(option => option.value), ['small','standard','medium','large','xlarge','xxlarge']);
  assert.equal(readAppearance(null).fontSize,'standard');
  assert.deepEqual(readAppearance('{"theme":"dark","fontSize":"standard"}'), {theme:'dark',fontSize:'standard'});
  for (const {value} of fontOptions) assert.equal(readAppearance(JSON.stringify({fontSize:value})).fontSize, value);
});

test('legacy components scale type and line-height while preserving page dimensions and image URLs', async () => {
  const original='.reader{width:320px;font:600 18px/24px serif;background:#fff;color:#555}.map{background:url("map.svg#fff")}';
  const {css}=await postcss([appearanceStyles()]).process(original,{from:undefined});
  assert.match(css,/width:320px/);
  assert.match(css,/font:600 1.125rem\/1.5rem serif/);
  assert.match(css,/var\(--night-card,\s*#fff\)/);
  assert.match(css,/url\("map.svg#fff"\)/);
});

test('overrides preserve authored art, QR quiet zones and color variable names', async () => {
  const original = '.photo{background:linear-gradient(#fff,#361e04)}.qr-preview{background:#fff}.sample{background:var(--brand-white);color:var(--black)}html[data-theme="dark"]{--bg:#fff}';
  const {css} = await postcss([appearanceStyles()]).process(original,{from:undefined});
  assert.equal(css,original);
});
