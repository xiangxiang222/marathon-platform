const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
const base = (process.env.MARATHON_PREVIEW_URL || 'http://127.0.0.1:5174/marathon').replace(/\/$/, '');
const output = process.env.APPEARANCE_SCREENSHOTS;

function useFixture(page) {
  return page.route('**/marathon/api/**', route => {
    const endpoint = new URL(route.request().url()).pathname.replace('/marathon/api', '');
    const body = endpoint === '/legal' ? require('../../shared/legal-documents.json') :
      endpoint === '/meta' ? { company:'同跑', icp:'' } : {};
    return route.fulfill({ json:body });
  });
}
async function hasPreference(page, theme, fontSize) {
  await page.waitForFunction(([theme, fontSize]) => {
    const root = document.documentElement;
    return root.dataset.theme === theme && root.dataset.fontSize === fontSize;
  }, [theme, fontSize]);
}
async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page fits ' + page.url());
}
async function screenshot(page, filename) {
  if (!output) return;
  await fs.mkdir(output, {recursive:true});
  await page.screenshot({path:path.join(output, filename)});
}
async function verify(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height},colorScheme:'light'});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await useFixture(page);
  await page.goto(base + '/mine');
  await page.getByRole('button',{name:'设置',exact:true}).click();
  await page.getByRole('heading',{name:'设置',exact:true}).waitFor();
  assert.equal(await page.locator('html').evaluate(el => parseFloat(getComputedStyle(el).fontSize)),15);
  if (width === 390) await screenshot(page, 'web-settings.png');
  await page.getByRole('button',{name:/夜间模式/}).click();
  await hasPreference(page,'light','standard');
  await page.emulateMedia({colorScheme:'dark'});
  await hasPreference(page,'dark','standard');
  const modes = page.getByRole('radiogroup',{name:'外观模式'});
  assert.equal(await modes.getByRole('radio',{name:/跟随系统/}).isChecked(),true);
  await modes.getByText('日间模式',{exact:true}).click();
  await hasPreference(page,'light','standard');
  await modes.getByText('夜间模式',{exact:true}).click();
  await page.emulateMedia({colorScheme:'light'});
  await hasPreference(page,'dark','standard');
  if (width === 390) await screenshot(page,'web-night.png');
  await page.getByRole('button',{name:'返回设置',exact:true}).click();
  await page.getByRole('button',{name:/字号设置/}).click();
  assert.equal(await page.getByRole('radio',{name:'默认',exact:true}).isChecked(),true);
  for (const [label, size, value] of [
    ['小号','small',14], ['默认','standard',15], ['中号','medium',16],
    ['大号','large',18], ['特大','xlarge',21], ['超大','xxlarge',24]
  ]) {
    await page.getByRole('radiogroup').getByText(label,{exact:true}).click();
    await hasPreference(page,'dark',size);
    assert.equal(await page.locator('.sample p').evaluate(p => parseFloat(getComputedStyle(p).fontSize)),value);
    const rows = await page.locator('.size-choices label').evaluateAll(labels => labels.map(el => el.getBoundingClientRect().top));
    assert.ok(rows.every(top => top === rows[0]),'All font choices stay on one row at ' + width);
    await noOverflow(page);
  }
  await page.getByRole('button',{name:'返回设置'}).click();
  await page.getByRole('button',{name:/夜间模式/}).click();
  await modes.getByText('日间模式',{exact:true}).click();
  await page.getByRole('button',{name:'返回设置'}).click();
  await page.getByRole('button',{name:/字号设置/}).click();
  if (width === 390) {
    await page.getByRole('radiogroup').getByText('小号',{exact:true}).click();
    await screenshot(page,'web-font.png');
    await page.getByRole('radiogroup').getByText('超大',{exact:true}).click();
  }
  await page.reload();
  await hasPreference(page,'light','xxlarge');
  assert.equal(await page.getByRole('radio',{name:'超大'}).isChecked(),true);
  await page.getByRole('button',{name:'返回设置'}).click();
  await noOverflow(page);
  await page.getByRole('link',{name:'隐私政策'}).click();
  await hasPreference(page,'light','xxlarge');
  const privacyHeading = page.locator('.legal-hero h1');
  await privacyHeading.waitFor();
  const headingSize = await privacyHeading.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const nextTab = await context.newPage();
  await useFixture(nextTab);
  await nextTab.goto(base + '/mine?settings=font');
  assert.equal(await nextTab.getByRole('radio',{name:'超大'}).isChecked(),true);
  await nextTab.getByRole('radiogroup').getByText('小号',{exact:true}).click();
  await hasPreference(page,'light','small');
  const small = await privacyHeading.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(headingSize > small * 1.65, 'Shared page text follows preference ' + headingSize + ' vs ' + small);
  await nextTab.reload();
  await hasPreference(nextTab,'light','small');
  assert.equal(await nextTab.getByRole('radio',{name:'小号',exact:true}).isChecked(),true);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Appearance settings OK at ' + width + ' × ' + height);
}
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
  try {
    for (const [width,height] of [[320,695],[390,844],[1440,900]]) await verify(browser,width,height);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
