const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.VELAR_TEST_ORIGIN || 'http://127.0.0.1:4187';
const out = process.env.VELAR_PREVIEW_DIR;
(async () => {
  const browser = await chromium.launch(process.env.VELAR_CHROMIUM ? {executablePath:process.env.VELAR_CHROMIUM} : {});
  try {
    for (const [label, width, height] of [['desktop', 1240, 900], ['mobile', 390, 844]]) {
      const page = await browser.newPage({ viewport: {width, height}, serviceWorkers:'block' });
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin + '/tests/preview-live-catalog-stats.html');
      const panel = page.locator('#public-catalog-progress');
      const read = async () => ({
        pending: await panel.getByText('Готовятся к публикации', {exact:true}).locator('..').locator('strong').innerText(),
        spotify: await panel.getByText('Spotify', {exact:true}).locator('..').locator('strong').innerText(),
        chart: await panel.getByText(/ссылок добавлено/).innerText(),
        clipped: await panel.evaluate(el => el.scrollWidth > el.clientWidth),
      });
      await panel.waitFor({state:'visible'});
      assert.deepEqual(await read(), {pending:'32',spotify:'261',chart:'683 из 846 ссылок добавлено',clipped:false});
      await page.getByRole('button', {name:'Добавить прямую ссылку к ожидающей песне'}).click();
      assert.deepEqual(await read(), {pending:'31',spotify:'262',chart:'684 из 849 ссылок добавлено',clipped:false});
      assert.deepEqual(errors, []);
      if (out) await panel.screenshot({path:out + '/Velar_Catalog_QA_' + label + '.png'});
      await page.close();
      console.log('PASS browser ' + label + ': pending, Spotify and link chart update together; no horizontal clipping');
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
