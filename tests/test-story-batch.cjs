const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),window={};for(const p of ['landing-schema.js','studio/story-batch.js'])vm.runInNewContext(fs.readFileSync(p,'utf8'),{window});
const api=window.VMM_LANDING_SCHEMA,b=window.VMM_STORY_BATCH,d=api.defaults(),u='https://open.spotify.com/track/0123456789ABCDEFGHIJKL',song={title:'Друг',artist:'Velar',provider:'spotify',url:u};d.genres.topics.entries.find(t=>t.slug==='friendship').tracks=[song];const cat=[{id:'x',title:'Друг',sourceRow:1,upc:'u',links:{spotify:u}}],lyrics=[{title:'Друг',catalogRow:1,text:'Мой любимый друг',language:'Русский'}];assert.equal(b.build(d,cat,lyrics,api).items.length,1);cat[0].instrumental=true;assert.equal(b.build(d,cat,lyrics,api).items.length,0);cat[0].instrumental=false;const r=b.review({format:'velar-story-results-v1',items:[{url:u,title:'Друг',description:'Песня о дружбе',keywords:'друг',topics:['Верность','НЕИЗВЕСТНО'],text:'PRIVATE'}]},d,api);assert.equal(r.items.length,1);assert.equal(r.items[0].unknown.length,1);const a=b.apply(r.items,d,api,true);assert.equal(a.added,1);assert.equal(a.assigned,1);assert.equal(a.hero.entries[0].text,undefined);assert.equal(d.hero.songStories.entries.length,0);d.hero.songStories=a.hero;assert.equal(b.review({format:'velar-story-results-v1',items:r.items},d,api).items.length,0);console.log('PASS: owner story batch, instrumental exclusion, exact links, preview, safe additive topics');

const input=[{title:'Друг',catalogRow:1,text:'Друг всегда рядом, вместе мы идём.',language:'Русский'}];
const suggested=b.suggest(d,cat,input,api);
assert.equal(suggested.length,0,'Already assigned topics need no change when a description exists');
d.genres.topics.entries.find(t=>t.slug==='friendship').tracks=[];
d.genres.topics.entries.find(t=>t.slug==='loyalty').tracks=[song];
const recommended=b.suggest(d,cat,input,api);
assert.equal(recommended[0].topics[0],'friendship');
assert.equal(recommended[0].description,'Песня о дружбе');
const result=b.apply(recommended,d,api,true);
assert.equal(result.added,0,'Existing descriptions are preserved');
assert.equal(result.assigned,1);
assert.equal(b.suggest(d,cat,[...input,{title:'Друг',catalogRow:1,text:'Ночь и далекие звезды'}],api).length,0);
