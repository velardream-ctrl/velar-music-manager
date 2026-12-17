const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),w={};
for(const p of ['landing-schema.js','studio/story-batch.js','catalog-stats.js'])vm.runInNewContext(fs.readFileSync(p,'utf8'),{window:w});
const api=w.VMM_LANDING_SCHEMA, calc=w.VMM_CATALOG_STATS, story=w.VMM_STORY_BATCH;
const page=api.defaults(),p=page.about.progress;p.enabled=p.autoCatalog=true;
const sp='https://open.spotify.com/track/0123456789ABCDEFGHIJKL';
const ap='https://music.apple.com/fi/album/a/123?i=456';
const yt='https://youtu.be/0123456789A';
const rows=[
 {id:'1',title:'Private pending test',releaseStatus:'scheduled',links:{spotify:'https://open.spotify.com/search/private'}},
 {id:'2',title:'Legacy released',links:{}},
 {id:'3',sourceRow:3,title:'Track three',releaseStatus:'scheduled',links:{spotify:sp,appleMusic:ap,youtube:yt}},
 {id:'4',title:'Private draft test',releaseStatus:'draft',links:{spotify:sp}},
 {id:'5',title:'Instrumental',instrumental:true,releaseStatus:'released',links:{spotify:'https://open.spotify.com/album/something'}},
 {id:'6',title:'Extra',releaseStatus:'scheduled',links:{yandexTrack:'https://music.yandex.ru/album/1/track/2'}}
];
const lyric=[{catalogRow:3,title:'Track three',text:'PRIVATE SAMPLE TEXT'},{catalogRow:3,title:'Track three',text:'SECOND VERSION'}];
const value=calc.calculate(rows,lyric,page,api,story);
assert.deepEqual(JSON.parse(JSON.stringify(value)),{songs:5,pending:1,missing:2,spotify:1,appleMusic:1,youtube:1,eligible:4,textTotal:4,textCompleted:1,storiesTotal:0,storiesCompleted:0});
assert(!JSON.stringify(value).includes('Private'));
const updatedAt={toDate:()=>new Date('2026-12-17T12:00:00Z')};
assert.equal(calc.parse({...value,schemaVersion:1,updatedAt}).date,'2026-12-17');
assert.equal(calc.parse({...value,schemaVersion:1,spotify:9,updatedAt}),null);
const display=calc.overlay(p,calc.parse({...value,schemaVersion:1,updatedAt}));
assert.equal(display.completed,3);assert.equal(display.total,12);
assert.equal(display.coverage.textCompleted,1);assert.equal(display.updatedAt,'2026-12-17');
rows[0].links.spotify=sp;
const next=calc.calculate(rows,lyric,page,api,story);
assert.equal(next.pending,0);assert.equal(next.eligible,5);assert.equal(next.spotify,2);
assert.equal(api.normalize(page).about.progress.autoCatalog,true);
assert.equal(api.normalize(api.defaults()).about.progress.autoCatalog,false);
console.log('PASS: aggregate-only stats, links, legacy release, pending→published, drafts, lyrics, validation, opt-in and chart denominator');

// Exercise the real homepage entry point, with only the public snapshot and
// numeric aggregate exposed to the visitor.
function makeNode(){
  return {children:[],style:{},textContent:'',hidden:true,setAttribute(key,val){this[key]=val;},
    appendChild(n){this.children.push(n);},removeChild(n){this.children.splice(this.children.indexOf(n),1);},
    get firstChild(){return this.children[0]||null;}};
}
const panel=makeNode(), feeds={};
const mockFirebase={apps:[1],firestore(){return {collection(name){
  assert(['vmm_public_pages','vmm_public_stats'].includes(name),'visitor may only read public collections');
  return {doc(id){return {onSnapshot(ok,fail){feeds[name+'/'+id]={ok,fail};}}}};
}};}};
w.VELAR_FIREBASE_CONFIG={projectId:'test'};
w.firebase=mockFirebase;
const doc={readyState:'complete',getElementById(id){return id==='public-catalog-progress'?panel:null;},createElement:makeNode};
vm.runInNewContext(fs.readFileSync('landing-public.js','utf8'),{window:w,document:doc,firebase:mockFirebase,console});
const liveFeed=feeds['vmm_public_stats/catalog'], publishedFeed=feeds['vmm_public_pages/landing'];
p.completed=700;p.total=846;p.showBar=true;
function sendLanding(enabled){p.autoCatalog=enabled;publishedFeed.ok({exists:true,data:()=>({schemaVersion:1,status:'published',content:page})});}
function sendStats(stats){liveFeed.ok({exists:true,data:()=>({...stats,schemaVersion:1,updatedAt})});}
const progressNode=()=>panel.children.flatMap(n=>n.children).find(n=>n.role==='progressbar');
const chart=()=>[progressNode()['aria-valuenow'],progressNode()['aria-valuemax']];
sendLanding(true);
assert.deepEqual(chart(),['700','846']);
sendStats(value);
assert.deepEqual(chart(),['3','12']);
sendStats(next);
assert.deepEqual(chart(),['4','15']);
liveFeed.ok({exists:false});
assert.deepEqual(chart(),['700','846'],'deleted live document restores the published snapshot');
sendStats(value);
liveFeed.fail();
assert.deepEqual(chart(),['700','846'],'denied or failed live read restores the published snapshot');
sendStats({...value,spotify:999});
assert.deepEqual(chart(),['700','846'],'invalid aggregate cannot take over');
sendStats(next);
sendLanding(false);
assert.deepEqual(chart(),['700','846'],'opting out restores the published snapshot');
assert(!JSON.stringify(panel).includes('PRIVATE SAMPLE TEXT'));
console.log('PASS homepage live overlay: manual fallback, synchronized chart, deleted/failed/invalid feed and opt-out');

const studioHtml=fs.readFileSync('studio/index.html','utf8');
const studioBoot=studioHtml.indexOf('src="studio.js?');
assert(studioBoot>0);
for(const dependency of ['../landing-schema.js?','story-batch.js?','../catalog-stats.js?']){
  const script=studioHtml.indexOf('src="'+dependency);
  assert(script>=0&&script<studioBoot,dependency+' must be ready even when Studio already has a Google session');
}
console.log('PASS Studio loads catalog statistics dependencies before authentication can start');
