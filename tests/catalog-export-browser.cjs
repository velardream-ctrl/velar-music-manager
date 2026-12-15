const assert = require('node:assert/strict');
const fs = require('node:fs');
const {devices} = require('playwright');

module.exports = async function testCatalogExport(browser) {
  const context = await browser.newContext({...devices['iPhone 13'], acceptDownloads:true});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const downloads = [], errors = [];
    page.on('download', file => downloads.push(file));
    page.on('pageerror', e => errors.push(e.message));
    await context.route('**/*', route => route.abort());
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<div id="workspace"><button data-panel="catalog">Каталог</button><main class="workspace-content"></main></div>');
    await page.addStyleTag({path:'studio/studio.css'});
    await page.evaluate(() => {
      const account={uid:'private-uid', emailVerified:true, providerData:[{providerId:'google.com'}]};
      const auth={currentUser:account};
      window.mode='allow';
      window.calls=[];
      const docs=Array.from({length:1201},(_,i)=>({
        id:'id-'+i,
        data:()=>({id:'spoof', title:'Трек '+i, artist:'Artist', token:'secret',
          sourceRow:i===0?undefined:i+2, upc:i===0?'001234':1234567890123,
          isrc:i===0?'AA-ABC 12-12345':null, extra:{private:true}})
      }));
      const db={collection(name){
        return {
          doc:()=>({get:async options=>{
            if(options.source!=='server')throw Error('server required');
            return {exists:true,data:()=>({enabled:window.mode!=='revoked'})};
          }}),
          limit:()=>({get:async()=>name==='vmm_catalog'?docs.slice(0,30):[]}),
          get:async options=>{
            window.calls.push([name,options.source]);
            if(window.mode==='denied')throw Error('denied');
            if(window.mode==='switched')auth.currentUser=null;
            return {docs,metadata:{fromCache:window.mode==='cache',hasPendingWrites:window.mode==='pending'}};
          }
        };
      }};
      window.firebase={apps:[{}],auth:()=>auth,firestore:()=>db};
      window.openCatalog=()=>{
        auth.currentUser=account;
        window.mode='allow';
        window.VMM_WORKFLOWS.open('catalog');
      };
    });
    await page.addScriptTag({path:'studio/workflows.js'});
    const button=page.getByRole('button',{name:'Экспорт для проверки'});
    await page.evaluate(()=>window.openCatalog());
    await page.locator('#vmm-search').fill('Трек 17');
    await page.locator('[data-vmm-select]').check();
    const [download]=await Promise.all([page.waitForEvent('download'),button.tap()]);
    assert.match(download.suggestedFilename(),/^Velar-catalog-review-.*\.json$/);
    const file=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    assert.deepEqual(Object.keys(file),['exportedAt','catalog']);
    assert.equal(new Date(file.exportedAt).toISOString(),file.exportedAt);
    assert.equal(file.catalog.length,1201);
    for(const row of file.catalog)assert.deepEqual(Object.keys(row),['id','sourceRow','title','artist','upc','isrc']);
    assert.deepEqual(file.catalog[0],{id:'id-0',sourceRow:null,title:'Трек 0',artist:'Artist',upc:'001234',isrc:'AA-ABC 12-12345'});
    assert.deepEqual(file.catalog[1200],{id:'id-1200',sourceRow:1202,title:'Трек 1200',artist:'Artist',upc:'1234567890123',isrc:''});
    for(const mode of ['denied','cache','pending','switched','revoked','anonymous']){
      await page.evaluate(()=>window.openCatalog());
      await button.waitFor();
      await page.evaluate(value=>{
        window.mode=value;
        if(value==='anonymous')window.firebase.auth().currentUser=null;
      },mode);
      await button.tap();
      if(mode==='anonymous'||mode==='revoked')await button.waitFor({state:'detached'});
      else if(mode==='switched')await page.waitForFunction(()=>window.firebase.auth().currentUser===null);
      else await page.getByText('Экспорт не выполнен',{exact:false}).waitFor();
    }
    assert.deepEqual(await page.evaluate(()=>window.calls),Array(5).fill(['vmm_catalog','server']));
    assert.equal(downloads.length,1);
    assert.deepEqual(errors,[]);
    console.log('PASS mobile catalog JSON download, full server snapshot and authorization failures');
  } finally {await context.close();}
};
