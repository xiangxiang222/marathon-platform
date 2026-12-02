const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const origin = process.env.MARATHON_PREVIEW_URL;
assert.ok(origin, 'Set MARATHON_PREVIEW_URL to the running web app, including /marathon/');
const base = origin.replace(/\/?$/, '/');
const output = process.env.WEB_REVIEW_SCREENSHOTS;
const router = fs.readFileSync(path.join(root, 'web/src/router.js'), 'utf8');
const patterns = [...router.matchAll(/\{ path: "([^"]+)"/g)].map(match => match[1]);
const examples = {
  '/race-catalog/:id': '/race-catalog/beijing',
  '/races/:id': '/races/caa-1000454026',
  '/legal/:document?': '/legal/privacy',
  '/:pathMatch(.*)*': '/missing-route'
};
const samples = {
  '/calendar': ['.calendar-board', 'calendar'],
  '/radar': ['.guide-controls', 'radar'],
  '/clubs': ['.club-directory-cover', 'clubs'],
  '/news': ['.journal-search', 'news'],
  '/mine': ['.logbook', 'mine'],
  '/race-catalog': ['.archive-search', 'archives']
};
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({viewport:{width,height:width===390?844:900}});
      const runtime = [];
      page.on('pageerror', error => runtime.push(error.message));
      for (const pattern of patterns) {
        const route = examples[pattern] || pattern.replace(/:\w+/g, '1');
        await page.goto(base + route.slice(1));
        const scene = page.locator('.stage');
        await scene.locator('main').first().waitFor();
        const actual = await scene.evaluate(el=>({
          brand:getComputedStyle(el).getPropertyValue('--accent').trim(),
          sheet:getComputedStyle(el).getPropertyValue('--card').trim(),
          overflow:document.documentElement.scrollWidth - innerWidth
        }));
        assert.equal(actual.brand, '#593c91', route + ' should inherit the destination primary color');
        assert.equal(actual.sheet, '#ffffff', route + ' should inherit a white sheet');
        assert.ok(actual.overflow <= 1, route + ' should fit at ' + width + ', overflow ' + actual.overflow);
        if(samples[pattern]){
          const [selector,name] = samples[pattern];
          const section = scene.locator(selector).first();
          await section.waitFor();
          assert.ok(await section.evaluate(el=>parseInt(getComputedStyle(el).borderTopLeftRadius)>=12), name+' should have a rounded task surface');
          if(output){
            await page.waitForTimeout(200);
            fs.mkdirSync(output,{recursive:true});
            await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
          }
        }
      }
      assert.deepEqual(runtime,[], 'routes must mount without runtime errors');
      console.log(width+'px: '+patterns.length+' route patterns mounted, theme and overflow verified');
      await page.close();
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
