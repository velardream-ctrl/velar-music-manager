const {chromium,webkit,firefox,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const origin='http://127.0.0.1:8705';
const releasePath='/release-audio/jouluyo.mp3';
const frameSample=Buffer.from(fs.readFileSync('tests/silent-release-fixture.mp3.base64','utf8'),'base64');
const silentMp3=Buffer.concat(Array(20).fill(frameSample));
const vm=require('node:vm');
const schemaContext={window:{}};
vm.runInNewContext(fs.readFileSync('landing-schema.js','utf8'),schemaContext);
const previous={
 schemaVersion:1,status:'published',revision:1,
 content:schemaContext.window.VMM_LANDING_SCHEMA.defaults()
};
delete previous.content.hero.featuredPlaylist;
delete previous.content.hero.crystalJourney;

(async()=>{
 const uploadUrl='https://audio.velardream.com/release-audio/studio-'+'1'.repeat(32)+'.mp3';
 let storageUsed=9000000000;
 let uploaded=false;
 let removed=false;
 const engine={webkit,chromium,firefox}[process.env.RUN205_ENGINE]||chromium;
 const browser=await engine.launch();
 try {
 if(engine===webkit)await require('./catalog-export-browser.cjs')(browser);
 let unexpected=[];
 async function setup(options,admin=false){
  const browserOptions={...options,serviceWorkers:'block'};
  if(engine===firefox)delete browserOptions.isMobile;
  const context=await browser.newContext(browserOptions);
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(url.startsWith('https://audio.velardream.com/api/files')){
    const request=route.request();
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type,x-file-name',
      'access-control-allow-methods':'GET,POST,DELETE,OPTIONS'};
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert.equal(request.headers().authorization,'Bearer fixture-id-token');
    if(request.method()==='POST')uploaded=true;
    if(request.method()==='DELETE')removed=true;
    const files=uploaded&&!removed?[{key:uploadUrl.split('/').pop(),name:'Joulun valo.mp3',url:uploadUrl,size:silentMp3.length,published:false}]:[];
    return route.fulfill({status:request.method()==='POST'?201:200,headers,json:{
     files,used:storageUsed,limit:9000000000,warning:8000000000,url:uploadUrl,deleted:removed
    }});
   }
   if(url===origin+releasePath){
    const range=/^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range||'');
    const start=range?Number(range[1]):0;
    const end=range&&range[2]?Math.min(Number(range[2]),silentMp3.length-1):silentMp3.length-1;
    const headers={'accept-ranges':'bytes','content-type':'audio/mpeg'};
    if(range)headers['content-range']='bytes '+start+'-'+end+'/'+silentMp3.length;
    return route.fulfill({status:range?206:200,headers,body:silentMp3.subarray(start,end+1)});
   }
   if(url.startsWith(origin)||url.startsWith('blob:'+origin+'/'))return route.continue();
   if(url.includes('firestore.googleapis.com/v1/projects/'))return route.fulfill({headers:{'access-control-allow-origin':origin},json:{}});
   if(url.includes('open.spotify.com/oembed'))return route.fulfill({headers:{'access-control-allow-origin':origin},json:{}});
   if(url.includes('open.spotify.com/embed'))return route.fulfill({body:'<p>Spotify fixture</p>',contentType:'text/html'});
   if(url.includes('gstatic.com/firebasejs')||url.includes('googleapis.com')||url.includes('fonts.gstatic.com')||url.includes('youtube'))return route.fulfill({body:'',contentType:route.request().resourceType()==='script'?'application/javascript':'text/plain'});
   return route.fulfill({status:204});
  });
  await context.addInitScript(({admin,previous,origin})=>{
   if(location.origin!==origin)return;
   if(!localStorage.getItem('vmm_public_pages/landing'))localStorage.setItem('vmm_public_pages/landing',JSON.stringify(previous));
   const read=key=>({exists:localStorage.getItem(key)!==null,data:()=>JSON.parse(localStorage.getItem(key))});
   const user=admin?{uid:'fixture-owner',getIdToken:async()=> 'fixture-id-token',emailVerified:true,providerData:[{providerId:'google.com'}]}:null;
   const db={
    collection(name){return {
     limit(){return {get:async()=>({forEach(fn){
      const song={origin:'studio-manual',title:'Jouluyö',artist:'Velar',sourceRow:1000001,releaseStatus:'draft'};
      const rows=name==='vmm_catalog'?[['christmas-track',song]]:
        name==='vmm_lyrics'?[
          ['fi-lyrics',{title:song.title,catalogRow:'1000001',language:'Финский',text:'Jouluyö, juhlayö'}],
          ['ru-lyrics',{title:song.title,catalogRow:'1000001',language:'Русский',text:'Тихая ночь'}]
        ]:[];
      rows.forEach(([id,data])=>fn({id,data:()=>({...data})}));
     }})};},
     doc(id){const key=name+'/'+id;return {key,get:async()=>name==='vmm_admins'?{exists:true,data:()=>({enabled:admin})}:read(key),
      onSnapshot(fn){queueMicrotask(()=>fn(read(key)));window.addEventListener('storage',e=>{if(e.key===key)fn(read(key));});return ()=>{};} };}
    };},
    async runTransaction(fn){
     const changes=[];
     const result=await fn({get:async ref=>read(ref.key),set:(ref,value)=>changes.push([ref.key,value]),
       update:(ref,patch)=>{
        const value=read(ref.key).data();
        for(const [key,replacement] of Object.entries(patch)){
          const components=key.split('.');
          const parent=components.slice(0,-1).reduce((a,k)=>a[k],value);
          parent[components.at(-1)]=replacement;
        }
        changes.push([ref.key,value]);
       }
     });
     changes.forEach(([key,value])=>localStorage.setItem(key,JSON.stringify(value)));return result;
    }
   };
   const firestore=()=>db;firestore.FieldValue={serverTimestamp:()=>new Date().toISOString()};
   window.fixtureFirebase={firestore,apps:[{}],auth:()=>({currentUser:user}),initializeApp(){}};
   Object.defineProperty(window,'firebase',{get:()=>window.fixtureFirebase});
  },{admin,previous,origin});
  return context;
 }
 function observe(page){
  page.on('pageerror',e=>unexpected.push(String(e)));
  page.on('console',message=>{
   if(message.type()!=='error')return;
   const value=message.text();
   // Linux WebKit headless has no Adwaita icon assets for native media controls.
   if(engine===webkit&&/^Button failed to load, iconName = [\w-]+, layoutTraits = \[AdwaitaLayoutTraits Inline\], src = blob:http:\/\/127\.0\.0\.1:8705\/[\w-]+$/.test(value))return;
   unexpected.push(value);
  });
 }
 const catalogContext=await setup({viewport:{width:390,height:844},hasTouch:true});
 const catalog=await catalogContext.newPage();observe(catalog);
 await catalog.goto(origin+'/songs/');
 const query=catalog.getByRole('searchbox');
 await query.waitFor();
 await query.fill('Любовь');
 assert.equal(await catalog.locator('#catalog-results a').first().getAttribute('href'),'/songs/lyubov/');
 await query.fill('для Ани');
 await catalog.locator('#catalog-results a[href="/songs/anna/"]').waitFor();
 await query.fill('Спокойная');
 await catalog.locator('#catalog-results a').first().waitFor();
 await catalog.goto(origin+'/songs/lyubov/');
 assert.equal(await catalog.locator('h1').textContent(),'Любовь');
 // Individual song pages must not create an iframe before a visitor clicks.
 const songFrame=catalog.locator('#story-player-frame iframe');
 const youtubeButton=catalog.getByRole('button',{name:'YouTube',exact:true});
 const spotifyButton=catalog.getByRole('button',{name:'Spotify',exact:true});
 await youtubeButton.waitFor();
 assert.equal(await songFrame.count(),0);
 assert.equal(await catalog.locator('#story-links-fallback').isVisible(),false);
 assert.equal(await catalog.getByRole('heading',{name:'Где послушать',exact:true}).isVisible(),false);
 assert.equal(await catalog.getByRole('link',{name:'Все песни Velar Dream',exact:true}).isVisible(),true);
 assert.equal(await youtubeButton.getAttribute('aria-expanded'),'false');
 assert.equal(await catalog.locator('#story-cover').isVisible(),true);
 assert.ok(await catalog.evaluate(()=>{
  const cover=document.querySelector('#story-cover').getBoundingClientRect();
  const shell=document.querySelector('main').getBoundingClientRect();
  return Math.abs(cover.width-shell.width)<2;
 }));
 await youtubeButton.click();await songFrame.waitFor();
 assert.match(await songFrame.getAttribute('src'),/youtube-nocookie\.com\/embed\/3xmye9wwCL0/);
 assert.equal(await youtubeButton.getAttribute('aria-expanded'),'true');
 assert.equal(await catalog.getByRole('link',{name:'Открыть в YouTube',exact:true}).isVisible(),true);
 assert.equal(await catalog.locator('#story-links-fallback').isVisible(),false);
 assert.equal(await catalog.locator('#story-cover').isVisible(),false);
 assert.equal(await catalog.locator('#story-player').evaluate(node=>getComputedStyle(node).position),'static');
 const originalFrame=await songFrame.elementHandle();
 await spotifyButton.click();
 assert.match(await songFrame.getAttribute('src'),/open\.spotify\.com\/embed\/track\/3u4nP80fuKrYdfpM7AipMK/);
 assert.equal(await originalFrame.evaluate(node=>node.isConnected),false);
 assert.equal(await songFrame.count(),1);
 assert.equal(await youtubeButton.getAttribute('aria-expanded'),'false');
 assert.equal(await spotifyButton.getAttribute('aria-expanded'),'true');
 assert.match(await catalog.locator('#story-player-note').textContent(),/фрагмент/);
 await spotifyButton.click();
 assert.equal(await songFrame.count(),0);
 assert.equal(await spotifyButton.getAttribute('aria-expanded'),'false');
 assert.equal(await catalog.locator('#story-cover').isVisible(),true);
 await catalog.locator('#lyrics > summary').click();
 await catalog.locator('#lyrics[open] > div').waitFor();
 assert.match(await catalog.locator('#lyrics > div').textContent(),/Как по стру-унам ток,/);
 await catalog.waitForFunction(()=>document.querySelector('.song-cover').naturalWidth===300);
 assert.ok(await catalog.evaluate(()=>{
  const cover=document.querySelector('.song-cover').getBoundingClientRect();
  const title=document.querySelector('h1').getBoundingClientRect();
  return cover.width===cover.height&&cover.bottom<title.top;
 }));
 await catalog.setViewportSize({width:1280,height:900});
 assert.ok(await catalog.evaluate(()=>{
  const cover=document.querySelector('.song-cover').getBoundingClientRect();
  const title=document.querySelector('h1').getBoundingClientRect();
  return cover.right<title.left&&Math.abs(cover.top-title.top)<2;
 }));
 await catalog.setViewportSize({width:390,height:844});
 assert.equal(await catalog.locator('link[rel=canonical]').getAttribute('href'),'https://velardream.com/songs/lyubov/');
 assert.ok(await catalog.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const publishedText='Одобренный тестовый текст <не HTML>';
 const firestoreMap=value=>{
   if(value===null)return {nullValue:null};
   if(Array.isArray(value))return {arrayValue:{values:value.map(firestoreMap)}};
   if(typeof value==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([k,v])=>[k,firestoreMap(v)]))}};
   if(typeof value==='string')return {stringValue:value};
   if(typeof value==='boolean')return {booleanValue:value};
   return Number.isInteger(value)?{integerValue:String(value)}:{doubleValue:value};
 };
 const publicFixture=schemaContext.window.VMM_LANDING_SCHEMA.defaults();
 const recording={title:'Любовь',artist:'Velar',provider:'spotify',url:'https://open.spotify.com/track/3u4nP80fuKrYdfpM7AipMK',alternateProvider:'youtube',alternateUrl:'https://www.youtube.com/watch?v=3xmye9wwCL0'};
 publicFixture.genres.topics.entries.find(x=>x.slug==='love').tracks=[recording];
 publicFixture.hero.songStories.entries=[{url:recording.url,description:'Проверочная история'}];
 publicFixture.hero.songStories.publicTexts=[{url:recording.url,approved:true,text:publishedText}];
 const encoded=firestoreMap({status:'published',schemaVersion:1,content:schemaContext.window.VMM_LANDING_SCHEMA.normalize(publicFixture)}).mapValue;
 await catalog.route('https://firestore.googleapis.com/**',r=>r.fulfill({headers:{'access-control-allow-origin':origin},json:encoded}));
 await catalog.goto(origin+'/songs/lyubov/#lyrics');
 await catalog.reload();
 await catalog.getByText(publishedText,{exact:true}).waitFor();
 assert.equal(await catalog.locator('#lyrics[open] > div').textContent(),publishedText);
 await catalog.goto(origin+'/songs/track/?url='+encodeURIComponent(recording.url));
 await catalog.getByRole('heading',{name:'Любовь',exact:true}).waitFor();
 await catalog.getByText('Проверочная история',{exact:true}).waitFor();
 assert.equal(await catalog.locator('#story-links-fallback').isVisible(),false);
 assert.equal(await catalog.locator('#story-player-frame iframe').count(),0);
 await catalog.getByRole('button',{name:'YouTube',exact:true}).click();
 await catalog.locator('#story-player-frame iframe').waitFor();
 await catalog.getByRole('button',{name:'YouTube',exact:true}).click();
 assert.equal(await catalog.locator('#story-player-frame iframe').count(),0);
 assert.equal(await catalog.locator('#story-cover').isVisible(),true);
 await catalog.locator('#lyrics > summary').click();
 assert.equal(await catalog.locator('#lyrics[open] > div').textContent(),publishedText);
 assert.ok(await catalog.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

 const detailRecord={schemaVersion:1,status:'published',provider:'spotify',trackId:'3u4nP80fuKrYdfpM7AipMK',canonicalUrl:recording.url,title:recording.title,artist:recording.artist,
   links:{spotify:recording.url,youtube:recording.alternateUrl},description:'Отдельная история',keywords:'',text:publishedText,revision:1};
 let detailReads=0,largeReads=0;
 const restCount=request=>{if(request.url().includes('/vmm_song_details/'))detailReads++;if(request.url().includes('/vmm_public_pages/landing'))largeReads++;};
 catalog.on('request',restCount);
 await catalog.route('https://firestore.googleapis.com/**/vmm_song_details/**',r=>r.fulfill({headers:{'access-control-allow-origin':origin},json:firestoreMap(detailRecord).mapValue}));
 await catalog.goto(origin+'/songs/track/?url='+encodeURIComponent(recording.url)+'&details=1');
 await catalog.getByText('Отдельная история',{exact:true}).waitFor();
 assert.equal(detailReads,1);assert.equal(largeReads,0);
 await catalog.reload();
 await catalog.getByText('Отдельная история',{exact:true}).waitFor();
 assert.equal(detailReads,1,'Short public cache avoids a repeated document request');assert.equal(largeReads,0);
 catalog.off('request',restCount);
 await catalog.goto(origin+'/custom-songs/');
 await catalog.getByRole('link',{name:'Оставить заявку на песню'}).click();
 await catalog.waitForFunction(()=>document.querySelector('select[name="Тема"]')?.value==='Заказ песни');
 assert.equal(await catalog.locator('select[name="Тема"]').inputValue(),'Заказ песни');
 assert.equal(await catalog.locator('form').getAttribute('method'),'post');
 await catalogContext.close();
 // With JS unavailable the same direct provider links remain visible near
 // the song title; no duplicated platform section and no embedded media.
 const fallbackContext=await setup({viewport:{width:390,height:844},javaScriptEnabled:false});
 const fallbackPage=await fallbackContext.newPage();
 await fallbackPage.goto(origin+'/songs/lyubov/');
 assert.equal(await fallbackPage.locator('#story-links-fallback').isVisible(),true);
 assert.ok(await fallbackPage.locator('#story-links-fallback a').count()>=2);
 assert.equal(await fallbackPage.locator('#story-player-frame iframe').count(),0);
 assert.equal(await fallbackPage.getByRole('link',{name:'Все песни Velar Dream',exact:true}).isVisible(),true);
 await fallbackContext.close();
 console.log('PASS public song pages, exact title, name and mood search, mobile layout and preselected commission form.');
 const navRoutes = {'/songs/':/Каталог песен/i,'/forum/':/Созвездия/i,'/contacts/':/^(?:Contact us|Ota yhteyttä|Связаться с нами) — Velar Dream Records$/i};
 const expectedAnchors = ['#artists','#releases','#albums','#playlists','#genres','#languages','#topics','#song-stories','#about'];
 for (const mobile of [false,true]) {
  const navContext=await setup({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile});
  const home=await navContext.newPage();
  const activate=link=>mobile?link.tap():link.click();
  const visibleHeading=hash=>home.waitForFunction(value=>{
   const section=document.getElementById(value.slice(1));
   const heading=document.getElementById(section.getAttribute('aria-labelledby'));
   const rect=heading.getBoundingClientRect();
   return location.hash===value&&!section.hidden&&rect.height>0&&rect.top>=0&&rect.bottom<=innerHeight;
  },hash,{timeout:10000}).catch(error=>{throw new Error('Heading not visible for '+hash+' ('+engine.name()+', mobile='+mobile+'): '+error.message);});
  await home.goto(origin+'/');
  assert.equal(await home.evaluate(()=>{
   const snapshot=JSON.parse(localStorage.getItem('vmm_public_pages/landing'));
   snapshot.content.hero.imageLoadingLevel=3;
   snapshot.content.hero.skin='compact';
   snapshot.content.hero.songStories.mode='showcase';
   snapshot.content.genres.entries=[{id:'pop',label:'Поп',visible:true,tracks:[{
    title:'Любовь',artist:'Velar',provider:'spotify',url:'https://open.spotify.com/track/3u4nP80fuKrYdfpM7AipMK'
   }]}];
   snapshot.content.hero.sectionOrder=['artists','releases','genres','languages','about','topics','playlists','albums','universe','song-stories'];
   return window.VMM_PUBLIC_LANDING.render(snapshot.content);
  }),true);
  await home.locator('#story-nav').waitFor();
  const links=await home.locator('.site-header a[href]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href')));
  const portfolioUrl='https://studio.velardream.com/';
  const schoolUrl='https://studio.velardream.com/school/';
  const businessUrl='/websites/';
  const karaokeUrl='/studio/karaoke/';
  const pianoUrl='https://piano.velardream.com/';
  const converterUrl='/audio-converter/';
  assert.deepEqual(links.slice().sort(),['#top',...expectedAnchors,...Object.keys(navRoutes),portfolioUrl,schoolUrl,pianoUrl,businessUrl,converterUrl,karaokeUrl].sort());
  const karaoke=home.locator('.site-nav > a[href="'+karaokeUrl+'"]');
  assert.equal((await karaoke.textContent()).trim(),'Караоке');
  assert.ok(await karaoke.isVisible());
  assert.ok(await karaoke.evaluate(link=>link.previousElementSibling.id==='story-nav'&&link.nextElementSibling.getAttribute('href')==='/forum/'));
  const business=home.locator('.site-nav > a[href="'+businessUrl+'"]');
  assert.equal((await business.textContent()).trim(),'Для бизнеса');
  assert.equal(await business.getAttribute('href'),businessUrl);
  assert.ok(await business.isVisible());
  const piano=home.locator('.site-nav > a[href="'+pianoUrl+'"]');
  assert.equal((await piano.textContent()).trim(),'Настройка пианино');
  assert.ok(await piano.isVisible());
  const checkBusinessFit=()=>home.evaluate(({businessUrl,portfolioUrl,schoolUrl,pianoUrl})=>{
   const link=document.querySelector('.site-nav > a[href="'+businessUrl+'"]');
   const advertising=document.querySelector('.site-nav > a[href="'+portfolioUrl+'"]');
   const school=document.querySelector('.site-nav > a[href="'+schoolUrl+'"]');
   const piano=document.querySelector('.site-nav > a[href="'+pianoUrl+'"]');
   const pr=piano.getBoundingClientRect();
   const p=getComputedStyle(piano);
   const brand=document.querySelector('.mini-brand');
   const lr=link.getBoundingClientRect(), br=brand.getBoundingClientRect();
   const a=getComputedStyle(advertising), b=getComputedStyle(link);
   const fields=['fontSize','fontWeight','lineHeight','padding','margin','border','backgroundColor','color','display'];
   return link.previousElementSibling===advertising&&link.nextElementSibling===school&&
    school.nextElementSibling===piano&&
    fields.every(field=>a[field]===b[field]&&a[field]===p[field])&&
    pr.width>0&&pr.height>0&&pr.left>=0&&pr.right<=innerWidth+1&&
    lr.width>0&&lr.height>0&&lr.left>=0&&lr.right<=innerWidth+1&&br.left>=0&&br.right<=innerWidth+1;
  },{businessUrl,portfolioUrl,schoolUrl,pianoUrl});
  assert.ok(await checkBusinessFit(), 'Ordinary business and piano links have the same style, correct order and fit the header');
  if(mobile){
   for(const width of [320,375,390,414]){
    await home.setViewportSize({width,height:844});
    assert.ok(await checkBusinessFit(), 'Ordinary business and piano links and brand fit at '+width+'px');
   }
   await home.setViewportSize({width:390,height:844});
  }
  const converter=home.locator('.site-nav a[href="'+converterUrl+'"]');
  assert.equal((await converter.textContent()).trim(),'Аудиоконвертер');
  assert.ok(await converter.evaluate(link=>link.previousElementSibling.getAttribute('href')==='/forum/'));
  if(mobile){
   await home.setViewportSize({width:768,height:355});
   assert.equal(await home.locator('.site-nav').evaluate(nav=>getComputedStyle(nav).justifyContent),'center');
   await home.setViewportSize({width:390,height:844});
  }
  assert.equal((await home.locator('.site-nav a[href="'+schoolUrl+'"]').textContent()).trim(),'Школа');
  assert.equal((await home.locator('.site-nav a[href="'+portfolioUrl+'"]').textContent()).trim(),'Реклама и видео');
  for (const hash of expectedAnchors) {
   await activate(home.locator('.site-nav a[href="'+hash+'"]'));
   await visibleHeading(hash);
  }
  await activate(home.locator('.site-nav a[href="#song-stories"]'));
  const storyCatalog=home.locator('#story-catalog-content');
  assert.equal(await storyCatalog.isVisible(),false);
  assert.equal(await storyCatalog.locator('.story-card, input, select').count(),0,'Closed stories catalog mounts no cards or filters');
  await activate(home.getByRole('button',{name:'Открыть музыкальные истории'}));
  await storyCatalog.waitFor();
  const storySearch=storyCatalog.getByRole('searchbox');
  await storySearch.fill('Любовь');
  await activate(storyCatalog.getByRole('button',{name:'Свернуть каталог'}));
  assert.equal(await storyCatalog.isVisible(),false);
  await activate(home.getByRole('button',{name:'Открыть музыкальные истории'}));
  assert.equal(await storySearch.inputValue(),'Любовь','Reopen retains cached search controls');
  await home.evaluate(()=>window.VELAR_STORIES.open('Любовь'));
  const storyLink=home.locator('#story-catalog-content a.story-page-link[href="/songs/lyubov/"]');
  await storyLink.waitFor();
  assert.match(await storyLink.locator('../..').locator('img').getAttribute('src'),/spotify-3u4nP80fuKrYdfpM7AipMK/);
  await activate(storyLink.locator('../..').locator('a.story-page-cover-link'));
  await home.waitForURL(origin+'/songs/lyubov/');
  assert.equal(await home.locator('h1').textContent(),'Любовь');
  await home.goto(origin+'/');
  await activate(home.locator('.site-header a[href="#top"]'));
  await home.waitForFunction(()=>location.hash==='#top'&&scrollY<2);
  for (const path of Object.keys(navRoutes)) {
   await activate(home.locator('.site-nav a[href="'+path+'"]'));
   await home.waitForURL(origin+path);
   assert.match(await home.title(),navRoutes[path]);
   await home.goto(origin+'/');
  }
  await home.goto(origin+'/#song-stories');
  await home.evaluate(()=>{
   const snapshot=JSON.parse(localStorage.getItem('vmm_public_pages/landing'));
   snapshot.content.hero.sectionOrder=['releases','albums','artists','genres','playlists','topics','universe','languages','song-stories','about'];
   window.VMM_PUBLIC_LANDING.render(snapshot.content);
  });
  await visibleHeading('#song-stories');
  await home.goto(origin+'/');
  await activate(business);
  await home.waitForURL(origin+businessUrl);
  assert.match(await home.title(),/Website catalogue|Verkkosivuluettelo|Каталог сайтов/);
  assert.equal(await home.locator('link[rel=canonical]').getAttribute('href'),'https://velardream.com'+businessUrl);
  assert.ok(await home.locator('h1').isVisible());
  await home.locator('#cards > *').first().waitFor({state:'visible'});
  await home.goto(origin+'/');
  await activate(karaoke);
  await home.waitForURL(origin+karaokeUrl);
  assert.equal(await home.title(),'Velar Dream Karaoke');
  assert.equal(await home.locator('link[rel=canonical]').getAttribute('href'),'https://velardream.com'+karaokeUrl);
  assert.ok(await home.locator('h1').isVisible());
  assert.ok(await home.locator('#catalog').isVisible());
  await home.goto(origin+'/');await activate(converter);await home.waitForURL(origin+converterUrl);
  assert.match(await home.title(),/Бесплатный аудиоконвертер/);
  assert.equal(await home.locator('link[rel=canonical]').getAttribute('href'),'https://velardream.com/audio-converter/');
  assert.equal(await home.locator('a.brand').getAttribute('href'),'/');
  assert.equal(await home.locator('h1').textContent(),'Аудиоконвертер');
  assert.equal(await home.locator('script[src^="http"]').count(),0,'All codec runtime scripts are same-domain');
  assert.equal(await home.locator('#converter-track').isVisible(),false,'Promotion remains optional');
  assert.ok(await home.evaluate(()=>!!window.lamejs&&typeof window.lamejs.Mp3Encoder==='function'),'Local MP3 library loads');
  if(!mobile){
   // Exercise real same-origin codecs from the new public entry point.
   // Files are synthetic and the optional commercial content is a mock.
   await home.route('https://studio.velardream.com/api/converter-track',r=>r.fulfill({
    headers:{'access-control-allow-origin':origin},json:{enabled:false,title:'',spotifyUrl:''}
   }));
   const rate=44100,n=rate/2,buffer=Buffer.alloc(44+2*n);
   buffer.write('RIFF',0);buffer.writeUInt32LE(36+2*n,4);buffer.write('WAVEfmt ',8);
   buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);
   buffer.writeUInt32LE(rate,24);buffer.writeUInt32LE(2*rate,28);buffer.writeUInt16LE(2,32);
   buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(2*n,40);
   for(let i=0;i<n;i++)buffer.writeInt16LE(Math.round(6000*Math.sin(2*Math.PI*440*i/rate)),44+2*i);
   await home.locator('#file').setInputFiles({name:'fixture.wav',mimeType:'audio/wav',buffer});
   await home.waitForFunction(()=>!document.getElementById('convert').disabled);
   for(const format of ['mp3','wav','flac']){
    await home.locator('#target-format').selectOption(format);
    await home.locator('#convert').click();
    await home.waitForFunction(name=>document.getElementById('status').textContent.startsWith('Готово: '+name),format.toUpperCase(),{timeout:30000});
    assert.match(await home.locator('#download').getAttribute('href'),/^blob:/);
    assert.ok((await home.locator('#download').getAttribute('download')).endsWith('.'+format));
   }
   assert.equal(await home.locator('#converter-track').isVisible(),false);
  }
  await navContext.close();
 }
 console.log('PASS every homepage header link on desktop and phone, direct story link and CMS reordering.');
 const scoped=await setup({},true);
 await scoped.route('**/studio/studio.js?*',route=>route.fulfill({body:'',contentType:'application/javascript'}));
 const modePage=await scoped.newPage();observe(modePage);modePage.on('dialog',d=>d.accept());
 await modePage.goto(origin+'/studio/');
 await modePage.waitForFunction(()=>window.VMM_LANDING);
 await modePage.evaluate(()=>{
   const live=JSON.parse(localStorage.getItem('vmm_public_pages/landing'));
   live.content.about.progress.enabled=true;live.content.about.notice='Working website';
   localStorage.setItem('vmm_public_pages/landing',JSON.stringify(live));
   const draft=structuredClone(live);draft.status='draft';draft.content.about.notice='PRIVATE PENDING CHANGE';
   localStorage.setItem('vmm_public_drafts/landing',JSON.stringify(draft));
   document.querySelector('#workspace').classList.remove('hidden');window.VMM_LANDING.open();
 });
 await modePage.locator('[data-landing-tab=about]').click();
 const savedMode=()=>modePage.evaluate(()=>['vmm_public_pages','vmm_public_drafts'].map(k=>{
   const d=JSON.parse(localStorage.getItem(k+'/landing'));
   return [d.content.about.progress.autoCatalog,d.content.about.notice];
 }));
 await modePage.getByRole('button',{name:'Включить только автопересчёт',exact:true}).click();
 await modePage.getByText('Автопересчёт включён. Другие правки не опубликованы.',{exact:true}).waitFor();
 assert.deepEqual(await savedMode(),[[true,'Working website'],[true,'PRIVATE PENDING CHANGE']]);
 await modePage.getByRole('button',{name:'Выключить только автопересчёт',exact:true}).click();
 await modePage.getByText('Автопересчёт выключен. Другие правки не опубликованы.',{exact:true}).waitFor();
 assert.deepEqual(await savedMode(),[[false,'Working website'],[false,'PRIVATE PENDING CHANGE']]);
 await scoped.close();
 console.log('PASS automatic catalog mode changes without publishing unrelated draft content.');

 const admin=await setup({},true);
 await admin.route('**/studio/studio.js?*',route=>route.fulfill({body:'',contentType:'application/javascript'}));
 const studio=await admin.newPage(); observe(studio);studio.on('dialog',d=>d.accept());
 const open=async()=>{
  await studio.goto(origin+'/studio/');
  await studio.waitForFunction(()=>window.VMM_LANDING);
  await studio.evaluate(()=>{document.querySelector('#workspace').classList.remove('hidden');window.VMM_LANDING.open();});
  await studio.waitForFunction(()=>/Загружена|Черновик загружен/.test(document.querySelector('#landing-status').textContent));
 };
 await open();
 const tab=key=>studio.locator('[data-landing-tab='+key+']').click();
 const save=async()=>{await studio.locator('#landing-save').click();await studio.waitForFunction(()=>document.querySelector('#landing-status').textContent.includes('Черновик сохранён'));};
 const publish=async()=>{await studio.locator('#landing-publish').click();await studio.waitForFunction(()=>JSON.parse(localStorage.getItem('vmm_public_pages/landing')).revision>1);};
 await studio.evaluate(() => {
  const auth = window.fixtureFirebase.auth;
  const user = auth().currentUser;
  user.reauthenticateWithPopup = async provider => {
   if (provider.scope !== 'https://www.googleapis.com/auth/webmasters.readonly') throw new Error('Invalid scope');
   return {credential:{accessToken:'fixture-search-token'}};
  };
  auth.GoogleAuthProvider = function () { this.addScope = scope => { this.scope = scope; }; };
  const fetch = window.fetch;
  window.fetch = (url, options) => {
   if (!url.startsWith('https://searchconsole.googleapis.com/')) return fetch(url,options);
   const request = JSON.parse(options.body);
   if (options.headers.Authorization !== 'Bearer fixture-search-token') throw new Error('Invalid access');
   const row = {clicks:12,impressions:400,ctr:0.03,position:9};
   if (request.inspectionUrl) return Promise.resolve(new Response(JSON.stringify({
    inspectionResult:{indexStatusResult:{coverageState:'Страница проиндексирована'}}
   })));
   const key = {date:request.endDate,query:'песня про любовь',page:'https://velardream.com/songs/lyubov/'}[request.dimensions[0]];
   return Promise.resolve(new Response(JSON.stringify({rows:[key ? {...row,keys:[key]} : row]})));
  };
  document.querySelector('#panel-future').classList.remove('hidden');
  document.querySelector('#analytics-report').classList.remove('hidden');
  document.querySelector('#panel-landing').classList.add('hidden');
  document.querySelector('#future-content').classList.add('hidden');
 });
 await studio.setViewportSize({width:390,height:844});
 await studio.getByRole('button',{name:'Загрузить отчёт Google'}).click();
 await studio.getByText('песня про любовь',{exact:true}).waitFor();
 assert.equal(await studio.locator('#statistics-search .statistics-card').count(),4);
 await studio.getByRole('button',{name:'Индексация',exact:true}).click();
 await studio.getByLabel('Адрес страницы Velar Dream').fill('https://velardream.com/songs/lyubov/');
 await studio.getByRole('button',{name:'Проверить индексацию'}).click();
 await studio.getByText('Страница проиндексирована',{exact:true}).waitFor();
 await studio.getByRole('button',{name:'Посещения и прослушивания'}).click();
 await studio.getByLabel('ID ресурса GA4').waitFor();
 assert.equal(await studio.locator('#statistics-search').isVisible(),false);
 await open();
 await studio.setViewportSize({width:1280,height:900});
 console.log('PASS Studio statistics on mobile, Search Console report and inspection, and GA4 tab.');
 await tab('crystal');
 const heading=studio.getByLabel('Заголовок',{exact:true});
 const initial=await heading.inputValue();
 await heading.fill('RUN-205 TEST');
 await studio.getByLabel('Текст кнопки',{exact:true}).fill('RUN-205 BUTTON');
 await studio.getByRole('button',{name:'+ Добавить этап',exact:true}).click();
 await studio.getByLabel('Этап 4',{exact:true}).fill('RUN-205 STAGE');
 await studio.locator('#landing-fields .landing-card').last().getByRole('button',{name:'↑ Выше'}).click();
 assert.equal(await studio.getByLabel('Этап 3',{exact:true}).inputValue(),'RUN-205 STAGE');
 await tab('playlists');
 const playlist=studio.getByLabel('Название главного плейлиста',{exact:true});
 const initialPlaylist=await playlist.inputValue();
 await playlist.fill('RUN-205 SPOTIFY');
 await studio.getByLabel('Описание главного плейлиста',{exact:true}).fill('RUN-205 DESCRIPTION');
 await save();
 assert.equal(await studio.evaluate(()=>JSON.parse(localStorage.getItem('vmm_public_pages/landing')).content.hero.crystalJourney),undefined);
 await open();await tab('crystal');
 assert.equal(await heading.inputValue(),'RUN-205 TEST');
 assert.equal(await studio.getByLabel('Этап 3',{exact:true}).inputValue(),'RUN-205 STAGE');
 await studio.locator('#landing-restore').click();await tab('crystal');
 assert.equal(await heading.inputValue(),initial);
 await studio.locator('#landing-reload').click();
 await studio.waitForFunction(()=>document.querySelector('#landing-status').textContent.includes('Черновик загружен'));
 await tab('crystal');assert.equal(await heading.inputValue(),'RUN-205 TEST');
 await publish();
 const published=await admin.newPage();observe(published);await published.goto(origin);
 await published.waitForFunction(()=>document.querySelector('#crystal-journey-title').textContent==='RUN-205 TEST');
 assert.equal(await published.locator('#vd-feature-title').textContent(),'RUN-205 SPOTIFY');
 assert.match(await published.locator('.crystal-journey-link').textContent(),/RUN-205 BUTTON/);
 // Restore pre-test content through the same editor and publish it as a new revision.
 await heading.fill(initial);
 await studio.getByLabel('Текст кнопки',{exact:true}).fill('Открыть музыкальные миры');
 await studio.locator('#landing-fields .landing-card').nth(2).getByRole('button',{name:'Удалить этап'}).click();
 await tab('playlists');await playlist.fill(initialPlaylist);
 await studio.getByLabel('Описание главного плейлиста',{exact:true}).fill('Избранные композиции наших артистов');
 await save();await studio.locator('#landing-publish').click();
 await published.waitForFunction(value=>document.querySelector('#crystal-journey-title').textContent===value,initial);
 assert.equal(await published.locator('#vd-feature-title').textContent(),initialPlaylist);
 console.log('PASS Studio browser draft saved/reloaded, restore from published, publication and restoration via second publication. Legacy published schema used as fixture.');
 await studio.getByRole('button',{name:'+ Добавить плейлист',exact:true}).click();
 const newCard=studio.locator('#landing-fields .landing-card').filter({hasText:'Плейлист 2'});
 await newCard.getByLabel('Название',{exact:true}).fill('Классический плейлист');
 const chosenUrl='https://open.spotify.com/playlist/0123456789ABCDEFGHIJKL';
 await newCard.getByLabel('Официальная ссылка на плейлист',{exact:true}).fill(chosenUrl);
 await tab('hero');
 const selectWithCaption=caption=>studio.locator('label.landing-field').filter({
  has:studio.getByText(caption,{exact:true})
 }).locator('select');
 const skin=selectWithCaption('Вид главной страницы');
 const classicSelector=selectWithCaption('Плейлист на классической главной');
 const songSelector=selectWithCaption('Главная песня компактного вида');
 await skin.selectOption('classic');
 assert.equal(await classicSelector.isVisible(),true);
 assert.equal(await songSelector.isVisible(),false);
 await classicSelector.selectOption({label:'Классический плейлист'});
 await skin.selectOption('compact');
 assert.equal(await classicSelector.isVisible(),false);
 assert.equal(await songSelector.isVisible(),true);
 await songSelector.selectOption('rotate');
 await skin.selectOption('classic');
 assert.equal(await classicSelector.locator('option:checked').textContent(),'Классический плейлист');
 await save();
 await open();
 await classicSelector.waitFor({state:'visible'});
 assert.equal(await classicSelector.locator('option:checked').textContent(),'Классический плейлист');
 await studio.locator('#landing-publish').click();
 await published.waitForFunction(()=>document.querySelector('#vd-feature-title').textContent==='Классический плейлист');
 assert.match(await published.locator('#vd-feature-iframe').getAttribute('src'),/0123456789ABCDEFGHIJKL/);
 await skin.selectOption('compact');
 assert.equal(await songSelector.inputValue(),'rotate');
 await save();
 await studio.locator('#landing-publish').click();
 await published.waitForFunction(value=>document.querySelector('#vd-feature-title').textContent===value,initialPlaylist);
 console.log('PASS mode-specific editor, catalog playlist selection, draft reload and independent public modes.');
 await tab('releases');
 await studio.getByLabel('Песни в каталоге').selectOption('unreleased');
 const songChoice=studio.getByLabel('Песня для добавления');
 assert.equal(await songChoice.inputValue(),'');
 assert.equal(await songChoice.locator('option:checked').textContent(),'Выбери песню');
 assert.equal(await studio.getByRole('button',{name:'+ Выбрать релиз',exact:true}).isDisabled(),true);
 await songChoice.selectOption({label:'Jouluyö · Velar'});
 await studio.getByRole('button',{name:'+ Выбрать релиз',exact:true}).click();
 const release=studio.locator('.landing-card').filter({has:studio.getByLabel('Источник воспроизведения')}).last();
 await release.getByLabel(/Путь к опубликованному файлу/).fill(releasePath);
 assert.equal(await release.getByLabel('Предпрослушивание публичного MP3').getAttribute('src'),releasePath);
 await save();
 await studio.locator('#landing-publish').click();
 await studio.waitForFunction(()=>document.querySelector('#landing-status').textContent.includes('Опубликовано!'));
 assert.equal(await studio.evaluate(()=>JSON.parse(localStorage.getItem('vmm_public_pages/landing')).content.releases.cards.some(c=>c.title==='Jouluyö')),false);
 await release.getByLabel('Вид MP3-плеера').selectOption('large');
 await release.getByLabel('Раскрыть обложку при входе без автозапуска').check();
 await release.getByLabel('Показывать эту карточку на главной',{exact:true}).check();
 await studio.getByLabel('Найти песню в каталоге').fill('нет такой песни');
 assert.equal(await songChoice.isDisabled(),true);
 await studio.getByText('Можно создать новый MP3-релиз без записи в каталоге.').waitFor();
 await studio.getByRole('button',{name:'Добавить MP3 без каталога',exact:true}).click();
 const second=studio.locator('.landing-card').last();
 const firstSummary=studio.getByRole('button',{name:/Релиз 1 · Jouluyö/});
 const secondSummary=second.locator('.landing-release-summary');
 assert.equal(await firstSummary.getAttribute('aria-expanded'),'false');
 assert.equal(await secondSummary.getAttribute('aria-expanded'),'true');
 assert.equal(await second.getByLabel('Название релиза').evaluate(el=>el===document.activeElement),true);
 await second.getByLabel('Название релиза').fill('Joulun valo');
 await second.getByLabel('Краткое публичное описание').fill('Рождественский релиз');
 assert.equal(await second.getByLabel('Источник воспроизведения').inputValue(),'mp3');
 await second.getByLabel(/Путь к опубликованному файлу/).fill(releasePath);
 await second.getByLabel('Показывать эту карточку на главной',{exact:true}).check();
 assert.match(await secondSummary.textContent(),/Релиз 2 · Joulun valo.*Показ включён/);
 await firstSummary.click();
 assert.equal(await secondSummary.getAttribute('aria-expanded'),'false');
 assert.equal(await studio.locator('.landing-release-fields:not([hidden])').count(),1);
 assert.equal(await release.getByLabel(/Путь к опубликованному файлу/).inputValue(),releasePath);
 await firstSummary.press('Enter');
 assert.equal(await studio.locator('.landing-release-fields:not([hidden])').count(),0);
 await secondSummary.click();
 assert.equal(await second.getByLabel('Название релиза').inputValue(),'Joulun valo');
 console.log('PASS release accordion summaries, focus, keyboard collapse and edits preserved across switching.');
 await save();
 await studio.locator('#landing-publish').click();
 const firstCard=published.locator('.cms-release-card').filter({has:published.getByRole('heading',{name:'Jouluyö',exact:true})});
 const secondCard=published.locator('.cms-release-card').filter({has:published.getByRole('heading',{name:'Joulun valo',exact:true})});
 const firstAudio=firstCard.locator('audio');
 const secondAudio=secondCard.locator('audio');
 const firstCover=firstCard.locator('.cms-mp3-cover');
 const secondCover=secondCard.locator('.cms-mp3-cover');
 await firstCover.waitFor({state:'visible'});
 assert.match(await firstCover.getAttribute('class'),/cms-mp3-cover--large/);
 assert.equal(await firstCover.locator('img').getAttribute('src'),'assets/velardream-symbol.svg');
 assert.equal(await secondCover.isVisible(),false);
 assert.deepEqual(await firstAudio.evaluate(a=>[a.getAttribute('src'),a.preload,a.paused]),[releasePath,'none',true]);
 assert.equal(await published.getByRole('button',{name:/Показать ещё/}).count(),0);
 await firstCard.getByRole('button',{name:'Слушать релиз: Jouluyö'}).click();
 await published.waitForFunction(()=>document.querySelector('.cms-release-audio').currentTime>0);
 await firstCard.getByRole('button',{name:'Свернуть обложку'}).click();
 assert.equal(await firstCover.isVisible(),false);
 assert.equal(await firstAudio.evaluate(a=>a.paused),false);
 await firstCard.getByRole('button',{name:'Показать обложку'}).click();
 await firstCover.waitFor({state:'visible'});
 await secondCard.getByRole('button',{name:'Слушать релиз: Joulun valo'}).click();
 await secondCover.waitFor({state:'visible'});
 assert.equal(await firstCover.isVisible(),false);
 assert.equal(await firstAudio.evaluate(a=>a.paused),true);
 await secondCard.getByRole('button',{name:'Пауза: Joulun valo'}).waitFor();
 const controls=secondCard.locator('.cms-mp3-player');
 assert.equal(await controls.evaluate(el=>{
  const play=el.querySelector('button').getBoundingClientRect();
  const seek=el.querySelector('input').getBoundingClientRect();
  return play.right<seek.left&&play.bottom>seek.top;
 }),true);
 const slider=secondCard.getByRole('slider');
 await slider.evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));});
 assert.ok(await secondAudio.evaluate(a=>a.currentTime>=a.duration*.45));
 await secondCard.getByRole('button',{name:'Пауза: Joulun valo'}).click();
 assert.equal(await secondAudio.evaluate(a=>a.paused),true);
 const fileInput=second.getByLabel('Выбрать MP3 (до 25 МБ)');
 const upload=second.getByRole('button',{name:'Загрузить MP3',exact:true});
 await fileInput.setInputFiles({name:'Joulun valo.mp3',mimeType:'audio/mpeg',buffer:silentMp3});
 await second.getByText(/Лимит достигнут/).waitFor();
 assert.equal(await upload.isDisabled(),true);
 storageUsed=8100000000;
 await fileInput.setInputFiles({name:'Joulun valo.mp3',mimeType:'audio/mpeg',buffer:silentMp3});
 await second.getByText(/Места осталось мало/).waitFor();
 assert.equal(await upload.isEnabled(),true);
 await upload.click();
 await studio.waitForFunction(()=>document.querySelector('#landing-status').textContent.includes('MP3 загружен'));
 assert.equal(await second.getByLabel(/Путь к опубликованному файлу/).inputValue(),uploadUrl);
 await save();
 await studio.locator('#landing-publish').click();
 await studio.waitForFunction(()=>document.querySelector('#landing-status').textContent.includes('Опубликовано!'));
 assert.equal(await secondCard.locator('audio').getAttribute('src'),uploadUrl);
 await second.getByLabel('Источник воспроизведения').selectOption('platforms');
 await second.getByLabel('Ссылка Spotify',{exact:true}).fill('https://open.spotify.com/track/0123456789ABCDEFGHIJKL');
 await second.getByLabel('Ссылка YouTube',{exact:true}).fill('https://youtu.be/ABCDEFGHIjk');
 await second.getByLabel('Ссылка Apple Music',{exact:true}).fill('https://music.apple.com/fi/song/joulun-valo/123456789');
 assert.equal(await second.getByLabel('Краткое публичное описание').inputValue(),'Рождественский релиз');
 await save();
 await studio.locator('#landing-publish').click();
 await secondCard.getByRole('link',{name:'Apple Music',exact:true}).waitFor();
 assert.equal(await secondCard.locator('audio').count(),0);
 assert.equal(await secondCard.getByRole('link',{name:'Spotify',exact:true}).count(),1);
 assert.equal(await secondCard.getByRole('link',{name:'YouTube',exact:true}).count(),1);
 assert.equal(await secondCard.getByText('Рождественский релиз',{exact:true}).count(),1);
 await studio.getByText('Файлы MP3 и свободное место',{exact:true}).click();
 await studio.getByRole('button',{name:'Удалить MP3',exact:true}).click();
 await studio.getByRole('button',{name:'Удалить MP3',exact:true}).waitFor({state:'hidden'});
 assert.equal(removed,true);
 assert.equal(await second.getByLabel('Ссылка Apple Music',{exact:true}).inputValue(),'https://music.apple.com/fi/song/joulun-valo/123456789');
 console.log('PASS MP3 draft without a catalog song, quota, direct upload, transition to three official links and MP3 deletion.');
 await studio.evaluate(()=>{window.VMM_LANDING.hide();window.VMM_RECORDINGS.open('christmas-track','fi-lyrics');});
 await studio.locator('#vmm-r-file').waitFor({state:'visible'});
 assert.equal(await studio.locator('#vmm-r-song-title').textContent(),'Jouluyö');
 await studio.getByText('Посмотреть текст песни',{exact:true}).click();
 await studio.getByText('Jouluyö, juhlayö',{exact:true}).waitFor();
 await studio.getByLabel('Версия текста').selectOption('ru-lyrics');
 await studio.getByText('Тихая ночь',{exact:true}).waitFor();
 console.log('PASS unreleased song MP3 draft, explicit public publication and private recordings form with selectable lyrics.');

 // Real IndexedDB test: exercise Safari's FileReader path and verify both records.
 await studio.evaluate(async()=>{
   const store=window.VMM_OFFLINE,uid='fixture-offline-owner';
   const blob=new Blob([new Uint8Array([1,2,3,4,5])],{type:'audio/mpeg'});
   Object.defineProperty(blob,'arrayBuffer',{value:undefined});
   const item={fileId:'fixture_audio_a',catalogId:'fixture_song_a',title:'Offline fixture',mimeType:'audio/mpeg',blob};
   const pin={fileId:item.fileId,catalogId:item.catalogId,title:item.title,size:5};
   await store.putPinned(uid,item,pin);
   const row=await store.get(uid,item.fileId),ops=await store.pendingPinChanges(uid);
   if(!row||row.blob.size!==5||ops.length!==1||ops[0].fileId!==item.fileId)throw Error('Atomic offline save failed');
   const data=new Uint8Array(await row.blob.arrayBuffer());
   if(data.join(',')!=='1,2,3,4,5')throw Error('Offline audio bytes changed');
 });
 await studio.reload();
 await studio.waitForFunction(()=>window.VMM_OFFLINE);
 assert.equal(await studio.evaluate(async()=>{const rows=await VMM_OFFLINE.list('fixture-offline-owner');return rows.length===1&&rows[0].blob.size===5;}),true);
 console.log('PASS real IndexedDB audio bytes, FileReader fallback, atomic pin and reload');
 await admin.close();
 const profiles=[
  ['Desktop '+engine.name(), {viewport:{width:1440,height:900}}],
  ['iPhone 11 UA / viewport',devices['iPhone 11']],
  ['Modern iPad UA / viewport',devices['iPad Pro 11']],
  ['Legacy iPad Safari 12 UA / viewport',{...devices['iPad (gen 7)'],viewport:{width:768,height:1024},userAgent:'Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1'}],
  ['Legacy iPad 3 iOS 9 UA / viewport',{viewport:{width:768,height:1024},deviceScaleFactor:2,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPad; CPU OS 9_3_5 like Mac OS X) AppleWebKit/601.1.46 (KHTML, like Gecko) Version/9.0 Mobile/13G36 Safari/601.1'}]
 ];
 for(const [name,opts] of profiles){
  const c=await setup(opts);const p=await c.newPage();observe(p);await p.goto(origin);
  await p.waitForFunction(()=>window.VMM_PUBLIC_LANDING&&window.VELAR_LIVING_ART);
  const result=await p.evaluate(async name=>{
   const assert=(v,m)=>{if(!v)throw Error(name+': '+m);};
   document.documentElement.style.scrollBehavior='auto';
   const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const landing=window.VMM_LANDING_SCHEMA.defaults();
   landing.hero.imageLoadingLevel=0;
   const chapter=document.querySelector('#crystal-journey');
   const stage=chapter.querySelector('.crystal-journey-stage');
   const render=()=>assert(window.VMM_PUBLIC_LANDING.render(landing),'render');
   const playlist=document.querySelector('#featured-spotify-playlist');
   const frame=playlist.querySelector('iframe');
   const counts=[];
   for(const skin of ['classic','compact']){
    landing.hero.skin=skin;render();await settle();
    assert(!playlist.hidden&&frame.src.includes('/embed/playlist/'),'missing player');
    assert(document.body.classList.contains('skin-compact')===(skin==='compact'),'skin mismatch');
    assert(document.querySelectorAll('#public-playlists-cards a[href="'+landing.hero.featuredPlaylist.url+'"]').length===1,'playlist must remain in gallery when featured in header');
    assert(document.querySelectorAll('.cms-playlists-shared-art .cms-playlist-art').length===1,'shared playlist crystal is present');
    assert(document.querySelectorAll('#public-playlists-cards .cms-playlist-art').length===1,'one crystal per gallery card');
    const sharedArt=document.querySelector('.cms-playlists-shared-art');
    const cardArt=document.querySelector('#public-playlists-cards .cms-playlist-art');
    const wide=innerWidth>=640;
    assert(getComputedStyle(sharedArt).display===(wide?'none':'block'),'shared art visibility at '+innerWidth);
    assert(getComputedStyle(cardArt).display===(wide?'block':'none'),'per-card art visibility at '+innerWidth);
    const art=wide?cardArt:sharedArt.querySelector('.cms-playlist-art');
    const crystal=art.querySelector('.playlist-resonance-crystal');
    const parent=art.getBoundingClientRect(),symbol=crystal.getBoundingClientRect();
    assert(symbol.top>=parent.top-1&&symbol.bottom<=parent.bottom+1,'Full playlist crystal fits vertically');
    assert(symbol.left>=parent.left-1&&symbol.right<=parent.right+1,'Full playlist crystal fits horizontally');
    assert(getComputedStyle(document.querySelector('#public-playlists-cards')).flexDirection==='column','playlist cards must stack vertically');
    assert(playlist.getBoundingClientRect().right<=innerWidth+1,'playlist width');
    assert(playlist.scrollWidth<=playlist.clientWidth+1,'playlist horizontal overflow');
   }
   for(const count of [1,3,12]){
    landing.hero.crystalJourney.stages=Array.from({length:count},(_,i)=>'CMS '+(i+1));render();await settle();
    counts.push(chapter.offsetHeight);
    const top=scrollY+chapter.getBoundingClientRect().top;
    const distance=chapter.offsetHeight-innerHeight;
    for(let i=0;i<count;i++){
     scrollTo(0,top+distance*(i+.5)/count);
     await settle();
     assert(chapter.querySelector('.is-current')?.textContent==='CMS '+(i+1),'stage '+(i+1)+'/'+count+' / '+chapter.dataset.journeyPhase);
     assert(Math.abs(stage.getBoundingClientRect().top)<=2,'stage not pinned / '+stage.getBoundingClientRect().top+' ('+getComputedStyle(stage).position+')');
    }
    assert(Math.abs(stage.getBoundingClientRect().height-innerHeight)<=2,'stage height '+stage.getBoundingClientRect().height+' / '+innerHeight+' ('+chapter.getAttribute('data-motion-status')+')');
   }
   assert(counts[0]<counts[1]&&counts[1]<counts[2],'scroll distance '+counts);
   landing.hero.featuredPlaylist.enabled=false;landing.hero.crystalJourney.enabled=false;render();await settle();
   assert(playlist.hidden&&!frame.hasAttribute('src')&&chapter.hidden,'disabled state');
   assert(document.querySelector('#public-playlists-cards a[href="'+landing.hero.featuredPlaylist.url+'"]'),'gallery playlist removed when hero disabled');
   landing.hero.featuredPlaylist.enabled=true;
   landing.hero.featuredPlaylist.url='https://open.spotify.com/playlist/0123456789ABCDEFGHIJKL';
   landing.hero.crystalJourney.enabled=true;render();await settle();
   assert(!chapter.hidden&&frame.src.includes('0123456789ABCDEFGHIJKL'),'re-enable / URL change');
   return counts;
  },name);
  if(name.indexOf('iPhone 11')===0){
    // RUN-207: rotation changes CSS without rebuilding cards or affecting controls.
    await p.setViewportSize({width:896,height:414});
    await p.waitForFunction(()=>getComputedStyle(document.querySelector(".cms-playlists-shared-art")).display==="none");
    const landscape=await p.evaluate(()=>{
      const grid=document.querySelector('#public-playlists-cards');
      const card=grid.querySelector('.cms-playlist-card');
      const shared=document.querySelector('.cms-playlists-shared-art');
      const art=card.querySelector('.cms-playlist-art');
      const details=card.querySelector('.cms-playlist-copy');
      return {
        shared:getComputedStyle(shared).display,art:getComputedStyle(art).display,
        layout:getComputedStyle(card).display,
        left:art.getBoundingClientRect().left,right:details.getBoundingClientRect().left,
        overflow:card.scrollWidth>card.clientWidth+1
      };
    });
    assert.equal(landscape.shared,'none','Landscape phone hides shared artwork');
    assert.equal(landscape.art,'block','Landscape phone shows art for each card');
    assert.equal(landscape.layout,'grid','Landscape phone uses side-by-side card layout');
    assert.ok(landscape.left<landscape.right&&!landscape.overflow,'Landscape card fits');
    await p.setViewportSize({width:414,height:896});
    await p.waitForFunction(()=>getComputedStyle(document.querySelector('.cms-playlists-shared-art')).display==='block');
    const portrait=await p.evaluate(()=>{
      const card=document.querySelector('#public-playlists-cards .cms-playlist-card');
      return {
        shared:getComputedStyle(document.querySelector('.cms-playlists-shared-art')).display,
        art:getComputedStyle(card.querySelector('.cms-playlist-art')).display,
        card:getComputedStyle(card).display
      };
    });
    assert.equal(portrait.shared,'block','Portrait phone shows single shared artwork');
    assert.equal(portrait.art,'none','Portrait phone hides card artwork');
    assert.equal(portrait.card,'block','Portrait phone keeps compact cards');
  }
  console.log('PASS '+name+' 1/3/12 stages, viewport pin, two skins, dedup, visibility and URL. Scene heights: '+result.join(', '));
  if(name.startsWith('Legacy iPad')){
   const colors=await p.locator('#playlists .cms-playlist-card').first().evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]);
   await p.addStyleTag({content:'#playlists .cms-playlist-card { display:flex !important } #playlists .playlist-resonance-crystal { transform:none !important }'});
   const fitted=await p.locator('#playlists .cms-playlist-card').first().evaluate(el=>{
    const a=el.querySelector('.cms-playlist-art').getBoundingClientRect();
    const c=el.querySelector('.playlist-resonance-crystal').getBoundingClientRect();
    return {fits:c.top>=a.top&&c.bottom<=a.bottom&&c.left>=a.left&&c.right<=a.right,
     colors:[getComputedStyle(el).color,getComputedStyle(el).backgroundColor]};
   });
   assert.ok(fitted.fits,'Crystal is centered without CSS grid or transform');
   assert.deepEqual(fitted.colors,colors,'Legacy playlist layout keeps its colors');
  }
  await c.close();
 }
 // Verify the real player stylesheet without relying on flex-gap support.
 const playerPage=await browser.newPage();
 await playerPage.setContent('<div id="vmm-repertoire"><div class="vmm-r-player" id="vmm-r-player-card"><div class="vmm-r-stage"><button class="vmm-r-play-button" aria-pressed="true"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16"/></svg></button><div class="vmm-r-timeline"><input type="range"><div class="vmm-r-clock">1:48</div></div><div class="vmm-r-quick-actions"><button class="vmm-r-quick-btn">A</button><button class="vmm-r-quick-btn">…</button></div></div></div></div>');
 await playerPage.addStyleTag({content:fs.readFileSync('studio/recordings.css','utf8')});
 for(const width of [320,414,768,1024]){
   await playerPage.setViewportSize({width,height:900});
   for(const minimized of [false,true]){
     const measured=await playerPage.evaluate(minimized=>{
       document.querySelector('#vmm-r-player-card').classList.toggle('is-minimized',minimized);
       const stage=document.querySelector('.vmm-r-stage');stage.style.gap='0';
       const b=document.querySelector('.vmm-r-play-button').getBoundingClientRect();
       const input=document.querySelector('.vmm-r-timeline input').getBoundingClientRect();
       const q=document.querySelector('.vmm-r-quick-actions').getBoundingClientRect();
       return {left:input.left-b.right,right:q.left-input.right,width:b.width,track:input.width};
     },minimized);
     assert.ok(measured.left>=7.9&&measured.right>=5.9,'Player spacing '+width+' '+JSON.stringify(measured));
     assert.ok(measured.width>=44&&measured.track>0,'Player touch target and timeline');
   }
 }
 await playerPage.close();
 console.log('PASS player spacing in normal/minimized controls at 320/414/768/1024px with flex gap disabled');
 console.log('Console errors: '+JSON.stringify(unexpected));
 assert.deepEqual(unexpected,[]);
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
