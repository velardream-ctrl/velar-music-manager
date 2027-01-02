const { chromium, webkit, firefox } = require('playwright');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:8705';
const app = origin + '/pakkasukko/calendar/';
const browserType = {chromium, webkit, firefox}[process.env.RUN205_ENGINE || 'chromium'];
(async () => {
  const browser = await browserType.launch();
  try {
    for (const width of [320, 390, 1440]) {
      const page = await browser.newPage({viewport: {width, height: 900}, acceptDownloads: true});
      const problems = [], outside = [];
      page.on('pageerror', e => problems.push(e.message));
      page.on('response', r => {if (r.url().startsWith(app) && r.status() >= 400) problems.push(r.status() + ' ' + r.url());});
      page.on('request', r => {if (!r.url().startsWith(origin + '/') && !/^(data:|blob:)/.test(r.url())) outside.push(r.url());});
      await page.route('**/*', r => r.request().url().startsWith(origin + '/') || /^(data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
      await page.goto(app + '?lang=ru', {waitUntil:'networkidle'});
      assert.match(await page.title(), /Новогодний фотокалендарь \d+/);
      const canvas = page.locator('#calendar');
      const original = await canvas.evaluate(c => c.toDataURL());
      const sample = await page.evaluate(() => {const c=document.createElement('canvas');c.width=64;c.height=64;const g=c.getContext('2d');g.fillStyle='red';g.fillRect(0,0,64,64);g.fillStyle='blue';g.fillRect(0,0,32,32);return c.toDataURL().split(',')[1]});
      await page.locator('#upload').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(sample,'base64')});
      await page.waitForFunction(() => document.getElementById('status').textContent.includes('Фото добавлено'));
      assert.notEqual(await canvas.evaluate(c => c.toDataURL()), original);
      await page.locator('#add-hero').click();
      assert.equal(await page.locator('#slot2').isVisible(), true);
      await page.locator('#year-mode').selectOption('manual');
      await page.locator('#year-input').fill('2028');
      await page.locator('#year-input').press('Tab');
      assert.match(await page.title(), /2028/);
      await page.locator('#save').click();
      assert.match(await page.locator('#saved-image').getAttribute('src'), /^data:image\/png/);
      assert.equal(await canvas.evaluate(c => c.width), 1748);
      assert.equal(await canvas.evaluate(c => c.height), 2480);
      await page.locator('#calendar-language').selectOption('fi');
      assert.equal(await page.locator('html').getAttribute('lang'), 'fi');
      assert.match(await page.title(), /valokuvakalenteri 2028/);
      assert.equal(await page.locator('#slot2').isVisible(), true);
      assert.equal(await page.locator('#year-input').inputValue(), '2028');
      await page.locator('#calendar-language').selectOption('en');
      assert.match(await page.title(), /New Year photo calendar 2028/);
      assert.equal(await page.locator('#slot2').isVisible(), true);
      await page.goto(app + 'standard.html?lang=ru', {waitUntil:'networkidle'});
      await page.locator('#save-pdf').click();
      assert.match(await page.locator('#open-pdf').getAttribute('href'), /^blob:/);
      await page.locator('#save-png').click();
      assert.match(await page.locator('#saved-image').getAttribute('src'), /^data:image\/png/);
      assert.deepEqual(problems, []);
      assert.deepEqual(outside, []);
      console.log(browserType.name(), width, 'PASS: local photo, extra hero, year, A4 PNG/PDF, no external requests');
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e => {console.error(e);process.exitCode=1;});
