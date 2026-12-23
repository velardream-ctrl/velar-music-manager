import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const env={window:{},Number,Promise,JSON,Object};
for(const name of ['landing-schema.js','song-details-store.js','studio/song-detail-editor.js','studio/story-batch.js'])vm.runInNewContext(read(name),env);
const api=env.window.VMM_LANDING_SCHEMA,D=env.window.VELAR_SONG_DETAIL_STORE,E=env.window.VELAR_SONG_DETAIL_EDITOR;
const clone=x=>JSON.parse(JSON.stringify(x));
const make=(i)=>({title:'Synthetic song '+i,artist:'Velar QA',provider:'spotify',url:'https://open.spotify.com/track/'+String(i).padStart(22,'0')});
const songs=Array.from({length:236},(_,i)=>make(i+1));
const liveData=api.defaults(),group=liveData.genres.topics.entries.find(x=>x.slug==='friendship');group.tracks=songs;
liveData.hero.songStories.entries=songs.slice(0,128).map((s,i)=>({url:s.url,description:'Already public story '+i+' '+('описание '.repeat(21)),keywords:'public'}));
liveData.hero.songStories.publicTexts=songs.slice(0,39).map((s,i)=>({url:s.url,text:'Already public verse '+i+'\n'+('строка\n'.repeat(90)),approved:true}));
const live=api.publicSnapshot(api.normalize(liveData)),draft=clone(live);
draft.hero.songStories.publicTexts[0].text='OWNER ONLY newer private text';
const published={status:'published',schemaVersion:1,revision:17,content:live};
const plan=D.legacyPlan(published,draft,api);
assert.equal(plan.publicRecords.length,236);
assert.equal(plan.publicRecords.filter(r=>r.data.description).length,128);
assert.equal(plan.publicRecords.filter(r=>r.data.text).length,39);
assert.equal(plan.publicRecords[0].data.text,live.hero.songStories.publicTexts[0].text);
assert.equal(plan.draftRecords[0].data.text,'OWNER ONLY newer private text');
assert.doesNotMatch(JSON.stringify(plan.publicRecords),/OWNER ONLY/);
assert.equal(Object.keys(plan.manifest.urls).length,236);
assert.ok(JSON.stringify(plan.manifest).length<50000);
for(const row of plan.publicRecords){assert.ok(JSON.stringify(row.data).length<13000);assert.equal(row.data.status,'published');}
const hidden=make(999), hiddenId=D.identity(hidden.url,api);
assert.equal(D.exact(D.list(live,api),hidden.url,api),null);
const unknown=clone(live);unknown.hero.songStories.entries.push({url:hidden.url,description:'PRIVATE hidden',keywords:''});
const bad=D.legacyPlan({status:'published',schemaVersion:1,revision:17,content:unknown},draft,api);
assert.ok(bad.unmatched.some(x=>x.url===hidden.url));assert.doesNotMatch(JSON.stringify(bad.publicRecords),/PRIVATE hidden/);
const draftDocs=Object.fromEntries(plan.draftRecords.map(x=>[x.id,x.data])),publicDocs=Object.fromEntries(plan.publicRecords.map(x=>[x.id,x.data]));
const compact=D.compactVerified(draft,draftDocs,publicDocs,api);
assert.equal(compact.removed,128+39);
assert.equal(compact.content.hero.songStories.entries.length,0);
assert.equal(compact.content.hero.songStories.publicTexts.length,0);
assert.equal(Object.keys(compact.content.hero.songStories.detailFlags).length,128);
assert.ok(JSON.stringify(compact.content).length<JSON.stringify(draft).length-25000);
assert.equal(D.rollbackLegacy(compact.content,{schemaVersion:1,draft:draft.hero.songStories,published:live.hero.songStories},api).hero.songStories.publicTexts[0].text,'OWNER ONLY newer private text');
const unverified={...draftDocs};delete unverified[plan.draftRecords[0].id];
assert.ok(D.compactVerified(draft,unverified,publicDocs,api).content.hero.songStories.entries.length>0);
const hiddenFlags=clone(compact.content);hiddenFlags.hero.songStories.detailFlags[hiddenId.id]=3;
assert.ok(!api.publicSnapshot(api.normalize(hiddenFlags)).hero.songStories.detailFlags[hiddenId.id]);
assert.throws(()=>D.identity('https://drive.google.com/private',api)?.id||(()=>{throw Error('rejected')})(),/rejected/);
assert.equal(D.identity('https://music.apple.com/fi/album/a/123?i=456',api).id,'appleMusic_456');
assert.equal(D.identity('https://www.youtube.com/watch?v=abcdefghijk',api).id,'youtube_abcdefghijk');
const multi=clone(live);multi.genres.topics.entries.find(x=>x.slug==='friendship').tracks[0].alternateProvider='youtube';multi.genres.topics.entries.find(x=>x.slug==='friendship').tracks[0].alternateUrl='https://www.youtube.com/watch?v=abcdefghijk';
D.configure(multi,api);
assert.equal(D.primary(['https://www.youtube.com/watch?v=abcdefghijk'],api),songs[0].url);
const docs=new Map([['vmm_public_pages/landing',published]]);
function snapshot(path){return {exists:docs.has(path),id:path.split('/').pop(),data:()=>clone(docs.get(path))};}
function ref(path){return {path,get:async()=>snapshot(path)};}
const db={collection(name){return {doc:id=>ref(name+'/'+id),limit(){return {get:async()=>{const keys=[...docs.keys()].filter(k=>k.startsWith(name+'/'));return {size:keys.length,forEach(fn){keys.forEach(k=>fn(snapshot(k)));}};}};}};},
async runTransaction(fn){const writes=[];let wrote=false;
 const result=await fn({get:async r=>{assert.equal(wrote,false,'Read before writes');return snapshot(r.path);},set(r,d){wrote=true;writes.push([r.path,clone(d)]);}});
 writes.forEach(([k,v])=>docs.set(k,v));return result;
}};
const stamp=()=>123;
const migrated=await E.migrate(db,published,draft,stamp);
assert.equal(Object.keys(migrated.published).length,236);
assert.equal(Object.keys(migrated.drafts).length,128);
assert.equal(docs.get('vmm_song_detail_migration_backups/landing-17').draft.publicTexts[0].text,'OWNER ONLY newer private text');
assert.equal(docs.get('vmm_song_details_manifest/current').landingRevision,17);
const rowList=D.list(live,api).rows;
const moreStories=rowList.slice(128,154).map(row=>({row,proposal:{description:'New approved story for '+row.title,keywords:'new'}}));
await E.stage(db,moreStories,'story',false,stamp);
assert.equal(docs.get('vmm_song_details/'+moreStories[0].row.id).description,'','Stage does not publish');
await E.publishField(db,moreStories,'story',stamp);
assert.equal([...docs].filter(([k,v])=>k.startsWith('vmm_song_details/')&&v.description).length,154);
const texts=rowList.slice(0,154).map(row=>({row,proposal:{text:'New candidate '+row.title+'\n'+('long verse\n'.repeat(45))}}));
// Existing protected nonempty drafts remain unchanged unless owner explicitly selects overwrite.
const newTexts=texts.slice(39);await E.stage(db,newTexts,'text',false,stamp);
assert.equal(docs.get('vmm_song_details/'+newTexts[0].row.id).text,'');
await E.publishField(db,newTexts,'text',stamp);
assert.equal([...docs].filter(([k,v])=>k.startsWith('vmm_song_details/')&&v.text).length,154);
assert.equal(docs.get('vmm_song_details/'+rowList[0].id).text,live.hero.songStories.publicTexts[0].text);
assert.equal(docs.get('vmm_public_pages/landing').revision,17,'No change to live landing from detail publish');
assert.equal(docs.get('vmm_public_pages/landing').content.hero.songStories.entries.length,128);
await assert.rejects(E.publishField(db,[{row:newTexts[0].row,proposal:{text:'different unreviewed content'}}],'text',stamp),/изменён/);
const removed=clone(live);removed.genres.topics.entries.find(x=>x.slug==='friendship').tracks=group.tracks.slice(1);
const newManifest=D.manifest(removed,18,api);
assert.equal(newManifest.urls[rowList[0].id],undefined);
const manifestRef=docs.get('vmm_song_details_manifest/current');
await db.runTransaction(tx=>E.prepareLanding(tx,db,manifestRef,api.publicSnapshot(api.normalize(removed)),18,stamp).then(()=>{tx.set(ref('vmm_public_pages/landing'),{status:'published',schemaVersion:1,revision:18,content:removed});}));
await assert.rejects(E.publishField(db,[{row:rowList[0],proposal:{text:'OWNER ONLY newer private text'}}],'text',stamp),/больше не опубликована/);
const rerun=await E.migrate(db,{status:'published',schemaVersion:1,revision:18,content:removed},removed,stamp);
assert.ok(rerun.conflicts.length>0,'Idempotent migration does not overwrite distinct updated descriptions');
assert.equal([...docs].filter(([k,v])=>k.startsWith('vmm_song_details/')&&v.description).length,154);
assert.equal(docs.get('vmm_song_details/'+rowList[0].id).text,live.hero.songStories.publicTexts[0].text,'Hidden song data remains preserved but eligibility removed');
const rules=read('firestore.rules');
assert.match(rules,/match \/vmm_song_detail_drafts\/\{id\} \{\n\s*allow get, list, delete: if studioAdmin\(\)/);
assert.match(rules,/allow get: if studioAdmin\(\) \|\| \(resource != null/);
assert.match(rules,/getAfter\(songManifestPath\(\)\).data.landingRevision == request.resource.data.revision/);
assert.match(rules,/m.schemaVersion == 1 && id in m.urls && m.urls\[id\] == url/);
assert.match(rules,/match \/vmm_lyrics\/\{itemId\} \{ allow read, write: if studioAdmin\(\); \}/);
assert.match(rules,/match \/vmm_catalog\/\{itemId\} \{ allow read, write: if studioAdmin\(\); \}/);
assert.match(rules,/allow update, delete: if false/);
console.log('PASS 236-song migration, 128 old + 26 new stories, 39 old + 115 new texts, private/public separation, compact, rollback, exact approval, conflicts and removal gate model');

// Direct per-song public reader uses one REST get and a short public-only cache.
function encoded(v){if(v===null)return{nullValue:null};if(Array.isArray(v))return{arrayValue:{values:v.map(encoded)}};if(typeof v==='object')return{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encoded(x)]))}};if(typeof v==='string')return{stringValue:v};if(typeof v==='number')return{integerValue:String(v)};if(typeof v==='boolean')return{booleanValue:v};}
const directRecord=publicDocs[rowList[0].id],stored=new Map(),reads=[];
const e={window:{addEventListener(){},location:{hash:'',search:''},sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)}},
 document:{getElementById(){return null;},querySelector(){return null;}},
 XMLHttpRequest:function(){this.open=(method,url)=>{assert.equal(method,'GET');reads.push(url);};this.send=()=>{this.status=200;this.responseText=JSON.stringify(encoded(directRecord).mapValue);this.onload();};}
};
for(const name of ['landing-schema.js','song-details-store.js','songs/story-player.js'])vm.runInNewContext(read(name),e);
const reader=e.window.VELAR_STORY_DETAIL;
let detail=null;reader.direct(directRecord.canonicalUrl,row=>detail=row);
assert.equal(detail.description,directRecord.description);assert.equal(detail.lyrics,directRecord.text);
assert.equal(reads.length,1);assert.match(reads[0],/\/vmm_song_details\/spotify_/);assert.doesNotMatch(reads[0],/vmm_public_pages|vmm_lyrics|vmm_catalog/);
reader.direct(directRecord.canonicalUrl,row=>detail=row);assert.equal(reads.length,1);
const key=e.window.VELAR_SONG_DETAIL_STORE.identity(directRecord.canonicalUrl,e.window.VMM_LANDING_SCHEMA);
assert.equal(reader.individual(encoded({...directRecord,status:'draft'}).mapValue,key,e.window.VELAR_SONG_DETAIL_STORE),null);
assert.equal(reader.individual(encoded({...directRecord,canonicalUrl:hidden.url}).mapValue,key,e.window.VELAR_SONG_DETAIL_STORE),null);
console.log('PASS direct public document fetch (one request), 60-second cache, draft and wrong identity rejected');
