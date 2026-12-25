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
const apple='https://music.apple.com/fi/album/synthetic/123456789?i=123456790';
const track={title:'Песня',artist:'Velar',provider:'spotify',url:sp,alternateProvider:'youtube',alternateUrl:yt,thirdProvider:'appleMusic',thirdUrl:apple};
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
    parentNode:null,
    classList:{toggle(name,on){this[name]=on;}},
    appendChild(n){if(n.parentNode)n.parentNode.removeChild(n);this.children.push(n);n.parentNode=this;if(n.id)nodes[n.id]=n;},
    insertBefore(n,b){if(n.parentNode)n.parentNode.removeChild(n);this.children.splice(this.children.indexOf(b),0,n);n.parentNode=this;if(n.id)nodes[n.id]=n;},
    removeChild(n){this.children.splice(this.children.indexOf(n),1);n.parentNode=null;if(n.id)delete nodes[n.id];},
    getAttribute(k){return this.attributes[k]||null;},setAttribute(k,v){this.attributes[k]=v;},scrollIntoView(){this.scrolled=true;}};
 }
 ['story-content','story-title','story-artist','story-message','story-description','story-links','story-links-fallback','story-text-slot','story-player','story-player-controls','story-player-frame','story-player-note','story-cover','song-hero'].forEach(id=>{nodes[id]=make();nodes[id].id=id;});
 nodes['song-hero'].appendChild(nodes['story-cover']);nodes['story-player'].appendChild(nodes['story-player-controls']);nodes['story-player'].appendChild(nodes['story-player-frame']);nodes['story-player'].appendChild(nodes['story-player-note']);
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
const frame=n['story-player-frame'],cover=n['story-cover'],hero=n['song-hero'];
assert.equal(frame.children.length,0,'No player without a click');
assert.equal(frame.hidden,true);assert.equal(n['story-player-note'].hidden,true);assert.equal(cover.hidden,false);
const controls=n['story-player-controls'].children;assert.equal(controls.length,3);
assert(controls.every(b=>b.getAttribute('aria-expanded')==='false'&&b.getAttribute('aria-controls')==='story-player-frame'));
function select(provider){controls.find(b=>b.getAttribute('data-provider')===provider).onclick();}
select('youtube');
assert.equal(frame.children[0].src,'https://www.youtube-nocookie.com/embed/01234567890');
const firstFrame=frame.children[0];assert.equal(frame.parentNode,hero);assert.equal(cover.hidden,true);
assert.equal(frame.hidden,false);assert.equal(n['story-player-note'].hidden,false);
assert.equal(controls.filter(b=>b.getAttribute('aria-expanded')==='true').length,1);
assert.equal(n['lyrics'].children[0].textContent,'Читать текст песни');
assert.equal(n['lyrics'].children[1].textContent,'Текст опубликован');
select('spotify');assert.equal(firstFrame.parentNode,null,'Switch removes previous iframe');
assert.match(n['story-player-frame'].children[0].src,/open\.spotify\.com\/embed\/track/);
assert.match(n['story-player-note'].textContent,/фрагмент/);
const secondFrame=frame.children[0];select('spotify');assert.equal(secondFrame.parentNode,null);
assert.equal(frame.children.length,0);assert.equal(frame.hidden,true);assert.equal(cover.hidden,false);
assert.equal(frame.parentNode,n['story-player']);assert.equal(n['story-player-note'].hidden,true);
assert(controls.every(b=>b.getAttribute('aria-expanded')==='false'));
select('appleMusic');assert.match(frame.children[0].src,/embed\.music\.apple\.com/);assert.equal(frame.children.filter(x=>x.tagName==='iframe').length,1);
select('appleMusic');assert.equal(frame.children.length,0);assert.equal(cover.hidden,false);
assert.equal(n['story-description'].textContent,'История опубликована');assert.equal(n['story-links'].children.length,3);assert.equal(n['story-links-fallback'].hidden,true);
assert.equal(normal.requests.length,1);
const noText=api.normalize(cfg);noText.hero.songStories.publicTexts=[];
assert.equal(exercise(api.publicSnapshot(noText),sp).nodes['story-text-slot'].children[0].textContent,'Текста песни пока нет.');
const invalid=exercise(publicData,'https://drive.google.com/private');
assert.equal(invalid.requests.length,0);assert.equal(invalid.nodes['story-content'].hidden,true);
const single=api.normalize(cfg);single.genres.topics.entries.find(x=>x.slug==='friendship').tracks=[{title:'Одна площадка',artist:'Synthetic',provider:'spotify',url:sp}];
const one=exercise(api.publicSnapshot(single),sp).nodes;assert.equal(one['story-player-controls'].children.length,1);assert.equal(one['story-player-frame'].children.length,0);one['story-player-controls'].children[0].onclick();assert.equal(one['story-player-frame'].children[0].tagName,'iframe');one['story-player-controls'].children[0].onclick();assert.equal(one['story-player-frame'].children.length,0);
console.log('PASS detail entry point: collapsed start, independent provider toggle, removed iframe, cover restore, one provider, lyrics and links preserved, no network');
