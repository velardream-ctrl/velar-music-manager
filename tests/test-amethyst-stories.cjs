const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};const context={window,Array,String,Number,Object,JSON,Math,Error,Date};
vm.runInNewContext(fs.readFileSync('landing-schema.js','utf8'),context);
vm.runInNewContext(fs.readFileSync('song-stories.js','utf8'),context);
const api=window.VMM_LANDING_SCHEMA,d=api.defaults(),url='https://open.spotify.com/track/0123456789ABCDEFGHIJKL';
assert.equal(api.normalize(d).hero.palette,'amethyst');d.hero.palette='classic';d.hero.skin='compact';assert.equal(api.normalize(d).hero.palette,'classic');assert.equal(api.normalize(d).hero.skin,'compact');
const t={title:'Друг',artist:'Velar',provider:'spotify',url};d.genres.topics.entries.find(x=>x.slug==='friendship').tracks=[t];d.hero.songStories.entries=[{url,description:'История о собаке',keywords:'собака',lyrics:'PRIVATE'}];
const v=api.normalize(d);assert.equal(v.hero.songStories.entries[0].lyrics,undefined);assert.equal(window.VELAR_STORIES.lookup(v,'собака')[0].song.title,'Друг');assert.equal(window.VELAR_STORIES.answer('Песня о собаке',v).actions[0].target,'#song-stories');v.hero.songStories.mode='off';assert.equal(window.VELAR_STORIES.answer('Песня о собаке',v),null);d.hero.songStories.entries=[{url:'https://example.com/private',description:'bad'}];assert.throws(()=>api.normalize(d));console.log('PASS: independent palette, safe public stories and assistant lookup');

const approvedData=api.defaults();
approvedData.genres.topics.entries.find(x=>x.slug==='friendship').tracks=[t];
approvedData.hero.songStories.publicTexts=[
 {url,text:'Строка для публикации',approved:true,privateNotes:'private-fixture'},
 {url:'https://open.spotify.com/track/ZYXWVUTSRQPONMLKJIHGFE',text:'Скрытая песня',approved:true}
];
const approved=api.normalize(approvedData);
assert.equal(approved.hero.songStories.publicTexts[0].privateNotes,undefined);
assert.equal(api.publicSnapshot(approved).hero.songStories.publicTexts.length,1);
approvedData.hero.songStories.publicTexts[0].approved=false;
assert.throws(()=>api.normalize(approvedData));

// First-open only: the collapsed catalog has no cards, search widgets or lyrics
// DOM. A second expansion reuses the already built controls and content.
function node(tag='div'){
 return {tagName:tag,className:'',children:[],attributes:{},style:{},textContent:'',hidden:false,open:false,
  appendChild(x){this.children.push(x);x.parentNode=this;return x;},
  removeChild(x){this.children.splice(this.children.indexOf(x),1);x.parentNode=null;},
  get firstChild(){return this.children[0]||null;},
  setAttribute(k,v){this.attributes[k]=v;},getAttribute(k){return this.attributes[k];}
 };
}
const nodes={'song-stories-host':node(),'song-stories':node(),'story-nav':node()};
const document={body:node('body'),getElementById:id=>nodes[id]||null,createElement:node};
const ctx={...context,document};vm.runInNewContext(fs.readFileSync('song-stories.js','utf8'),ctx);
const page=api.defaults();page.hero.songStories.mode='showcase';page.genres.topics.entries.find(x=>x.slug==='friendship').tracks=[t];
page.hero.songStories.entries=[{url,description:'История о собаке',keywords:'друг'}];
page.hero.songStories.publicTexts=[{url,text:'Строка для публикации',approved:true}];
const pageData=api.normalize(page),stories=window.VELAR_STORIES;
stories.render(pageData);
const host=nodes['song-stories-host'],preview=host.children[0],catalog=host.children[1];
assert.equal(catalog.hidden,true);assert.equal(catalog.children.length,0);
const lyrics=preview.children[1].children.find(n=>n.tagName==='details');assert.ok(lyrics);assert.equal(lyrics.children.length,1);
lyrics.open=true;lyrics.ontoggle();const builtLyrics=lyrics.children[1];assert.equal(builtLyrics.textContent,'Строка для публикации');
lyrics.open=false;lyrics.ontoggle();lyrics.open=true;lyrics.ontoggle();assert.equal(lyrics.children.length,2);assert.equal(lyrics.children[1],builtLyrics);
preview.children.at(-1).onclick();assert.equal(catalog.hidden,false);assert.equal(preview.hidden,true);
const firstControls=catalog.children[0],list=catalog.children.find(n=>n.className==='story-grid');assert.equal(list.children.length,1);
firstControls.onclick();assert.equal(catalog.hidden,true);assert.equal(preview.hidden,false);
preview.children.at(-1).onclick();assert.equal(catalog.children[0],firstControls);assert.equal(catalog.children.find(n=>n.className==='story-grid'),list);
assert.equal(stories.open('Другое название'),true);assert.match(catalog.children.find(n=>n.className==='story-meta').textContent,/0/);
console.log('PASS first-open story catalog, deferred lyric DOM, repeated disclosure reuse, open via search');
