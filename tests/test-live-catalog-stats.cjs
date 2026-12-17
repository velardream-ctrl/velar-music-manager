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
