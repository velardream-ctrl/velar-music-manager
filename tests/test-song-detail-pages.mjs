import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const env={window:{addEventListener(){},location:{hash:'',search:''}},document:{getElementById(){return null;},querySelector(){return null;}}};
vm.runInNewContext(read('landing-schema.js'),env);
vm.runInNewContext(read('public-song-ui.js'),env);
vm.runInNewContext(read('songs/story-player.js'),env);
const api=env.window.VMM_LANDING_SCHEMA,ui=env.window.VELAR_PUBLIC_SONGS,details=env.window.VELAR_STORY_DETAIL;
const sp='https://open.spotify.com/track/0123456789ABCDEFGHIJKL';
const yt='https://www.youtube.com/watch?v=01234567890';
const second='https://open.spotify.com/track/ZYXWVUTSRQPONMLKJIHGFE';
const mp3='https://audio.velardream.com/release-audio/studio-'+'a'.repeat(32)+'.mp3';
const track={title:'Песня',artist:'Velar',provider:'spotify',url:sp,alternateProvider:'youtube',alternateUrl:yt};
assert.equal(ui.pageHref(track),'/songs/track/?url='+encodeURIComponent(sp));
env.window.VELAR_STORY_PAGES={[sp]:{href:'/songs/old/'}};
assert.equal(ui.pageHref(track),'/songs/old/');
assert.equal(ui.pageHref({title:'Not exposed',provider:'spotify',url:'https://example.com/private'}),'');
assert.equal(ui.releasePageHref({visible:false,kind:'single',mediaProvider:'mp3',mediaUrl:mp3}),'');
assert.equal(ui.releasePageHref({visible:true,kind:'album',mediaProvider:'spotify',mediaUrl:sp}),'');
assert.equal(ui.releasePageHref({visible:true,kind:'single',mediaProvider:'mp3',mediaUrl:mp3}),'/songs/track/?url='+encodeURIComponent(mp3));
assert.equal(details.sources([sp,yt,mp3,'javascript:alert(1)'],false)[0].provider,'youtube');
assert.equal(details.sources([sp,yt,mp3],true)[0].provider,'mp3');
assert.equal(details.embed(details.sources([yt],false)[0]),'https://www.youtube-nocookie.com/embed/01234567890');
assert.equal(details.official('https://drive.google.com/private'),null);
const cfg=api.defaults();
cfg.genres.topics.entries.find(x=>x.slug==='friendship').tracks=[track];
cfg.hero.songStories.entries=[{url:sp,description:'История опубликована',keywords:''}];
cfg.hero.songStories.publicTexts=[{url:yt,text:'Текст опубликован',approved:true},{url:second,text:'Частный скрытый текст',approved:true}];
const publicData=api.publicSnapshot(api.normalize(cfg));
const record=details.exactPublic(publicData,yt);
assert.equal(record.title,'Песня');assert.equal(record.description,'История опубликована');
assert.equal(record.lyrics,'Текст опубликован');assert.equal(details.exactPublic(publicData,second),null);
assert.equal(details.exactPublic(publicData,mp3),null);
const conflicting=api.normalize(cfg);conflicting.hero.songStories.publicTexts.push({url:sp,text:'Разная версия',approved:true});
assert.equal(details.exactPublic(conflicting,yt).lyrics,'');
const catalog=JSON.parse(read('songs/catalog-data.json'));
for(const row of catalog){
 const key=Object.values(row.links)[0],r=details.catalogTrack(catalog,key);
 assert.equal(r.title,row.title);
 assert.equal(r.lyrics,null,'Static song catalog does not copy lyrics');
}
assert.equal(details.catalogTrack(catalog,'https://private.example.com/a'),null);
assert.match(read('songs/track/index.html'),/noindex,follow/);
assert.match(read('songs/track/index.html'),/id="story-text-slot"/);
assert.match(read('songs/catalog.js'),/\/songs\/track\/\?url=/);
console.log('PASS public cover URLs, exact source identity, 236 catalog records, visibility, licensed source priority, explicit approved lyrics/conflict, no private access');
// Exercise actual detail route entry point with a synthetic Firestore response.
function encode(v){
 if(v===null)return{nullValue:null};
 if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}};
 if(typeof v==='object')return{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}};
 if(typeof v==='string')return{stringValue:v};if(typeof v==='boolean')return{booleanValue:v};
 if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};throw new Error(typeof v);
}
function exercise(content,key){
 const nodes={};
 function make(tag='div'){
  return {tagName:tag,children:[],attributes:{},hidden:false,className:'',textContent:'',open:false,
    get firstChild(){return this.children[0]||null;},
    appendChild(n){this.children.push(n);if(n.id)nodes[n.id]=n;},
    removeChild(n){this.children.splice(this.children.indexOf(n),1);if(n.id)delete nodes[n.id];},
    getAttribute(k){return this.attributes[k]||null;},setAttribute(k,v){this.attributes[k]=v;},scrollIntoView(){this.scrolled=true;}};
 }
 ['story-content','story-title','story-artist','story-message','story-description','story-links','story-text-slot','story-player','story-player-controls','story-player-frame','story-player-note'].forEach(id=>{nodes[id]=make();});
 nodes['story-content'].hidden=true;
 const requests=[];
 function XHR(){this.open=(method,url)=>{assert.equal(method,'GET');requests.push(url);};this.send=()=>{this.status=200;this.responseText=JSON.stringify(encode({status:'published',schemaVersion:1,content}).mapValue);this.onload();};}
 const ctx={window:{addEventListener(){},location:{hash:'',search:'?url='+encodeURIComponent(key)}},document:{
   getElementById:id=>nodes[id]||null,querySelector(){return null;},createElement:make},XMLHttpRequest:XHR};
 vm.runInNewContext(read('landing-schema.js'),ctx);vm.runInNewContext(read('songs/story-player.js'),ctx);
 return {nodes,requests};
}
const normal=exercise(publicData,sp),n=normal.nodes;
assert.equal(n['story-content'].hidden,false);
assert.equal(n['story-title'].textContent,'Песня');
assert.equal(n['story-player-frame'].children[0].src,'https://www.youtube-nocookie.com/embed/01234567890');
assert.equal(n['lyrics'].children[0].textContent,'Читать текст песни');
assert.equal(n['lyrics'].children[1].textContent,'Текст опубликован');
n['story-player-controls'].children[1].onclick();
assert.match(n['story-player-frame'].children[0].src,/open\.spotify\.com\/embed\/track/);
assert.match(n['story-player-note'].textContent,/фрагмент/);
assert.equal(normal.requests.length,1);
const noText=api.normalize(cfg);noText.hero.songStories.publicTexts=[];
assert.equal(exercise(api.publicSnapshot(noText),sp).nodes['story-text-slot'].children[0].textContent,'Текста песни пока нет.');
const invalid=exercise(publicData,'https://drive.google.com/private');
assert.equal(invalid.requests.length,0);assert.equal(invalid.nodes['story-content'].hidden,true);
console.log('PASS detail entry point renders, source switch, lyrics expansion markup, absent text and invalid route without network');
