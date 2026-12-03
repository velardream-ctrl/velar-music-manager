import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const schema=read('landing-schema.js'),choicesSrc=read('studio/artist-choices.js'),linksSrc=read('studio/artist-track-links.js'),source=read('studio/landing-editor.js'),studio=read('studio/studio.js');
const nodes={},tabNames=['hero','artists','releases','playlists','radio','universe','languages','topics','assistant','genres','about','publish','albums'];
function elem(tag='div'){
 const el={tagName:tag,type:'',value:'',textContent:'',className:'',disabled:false,checked:false,
   children:[],events:{},style:{},attributes:{},
   setAttribute(k,v){this.attributes[k]=v;},getAttribute(k){return this.attributes[k];},
   appendChild(child){this.children.push(child);return child;},
   removeChild(child){this.children.splice(this.children.indexOf(child),1);},
   addEventListener(name,cb){this.events[name]=cb;},
   input(value){this.value=value;if(this.events.input)this.events.input.call(this);},
   get firstChild(){return this.children[0]||null;}
 };
 return el;
}
const get=id=>nodes[id]||(nodes[id]=elem());
const nav=tabNames.map(name=>{const n=elem('button');n.attributes['data-landing-tab']=name;return n;});
const document={getElementById:get,createElement:elem,
 createTextNode(t){const n=elem('#text');n.textContent=t;return n;},
 querySelectorAll(q){return q==='#landing-tabs [data-landing-tab]'?nav:[];}};
const records=new Map(),reads=[];
function snapshot(id){return {exists:records.has(id),data(){return records.get(id);}};}
const database={
 collection(collection){return {
  limit(n){assert.equal(n,1200);return {get(){return Promise.resolve({
   forEach(cb){[
    {id:'songVelar1',data:()=>({title:'Белая берёза',artist:'Velar',links:{spotify:'https://open.spotify.com/track/0123456789ABCDEFGHIJKL',youtube:'https://youtu.be/ABCDEFGHIjk',appleMusic:'https://music.apple.com/fi/album/white-birch/1234567890?i=1234567891'}})},
    {id:'songVelar2',data:()=>({title:'Crazy Bobr Party',artist:'Velar'})},
    {id:'songIlya',data:()=>({title:'Север',artist:'Илья Дмитриев'})}
   ].forEach(cb);}
  });}};},
  doc(id){
  const key=collection+'/'+id;
  return {id,key,get(options){reads.push({key,options});if(collection==='vmm_admins')
   return Promise.resolve({exists:true,data:()=>({enabled:true})});
   return Promise.resolve(snapshot(key));}};
 }};},
 runTransaction(callback){
  const pending=[];
  const tx={
   get(ref){return Promise.resolve(snapshot(ref.key));},
   set(ref,data){pending.push({key:ref.key,data});}
  };
  return Promise.resolve().then(()=>callback(tx)).then(v=>{
   for(const x of pending)records.set(x.key,x.data);
   return v;
  });
 }
};
const account={uid:'owner1234',emailVerified:true,providerData:[{providerId:'google.com'}]};
const firebase={apps:[1],auth(){return {currentUser:account};},firestore(){return database;}};
firebase.firestore.FieldValue={serverTimestamp:()=> 'SERVER_TIME'};
const window={firebase,confirm:()=>true,VMM_LANDING_SCHEMA:null};
vm.runInNewContext(schema,{window,Array,String,Number,Object,JSON,Error},{timeout:1000});
vm.runInNewContext(choicesSrc,{window,Array,String,Number,Object,JSON,Math,Error},{timeout:1000});
vm.runInNewContext(linksSrc,{window,Array,String,Number,Object,JSON,Math,Promise,Error,firebase,navigator:{onLine:true}},{timeout:1000});
vm.runInNewContext(source,{document,window,firebase,navigator:{onLine:true},Promise,Array,String,Number,Object,JSON,Error},{timeout:1000});
const api=window.VMM_LANDING;
assert.ok(api&&typeof api.open==='function');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function traverse(root,fn){
 if(fn(root))return root;
 for(const child of root.children){const found=traverse(child,fn);if(found)return found;}
 return null;
}
function findInput(label){
 const node=traverse(get('landing-fields'),el=>el.tagName==='label'&&el.children[0]?.textContent===label);
 assert.ok(node,'Missing form input: '+label);
 return node.children[1];
}
// RUN-099: even before Firebase catalog hydration the MAIN searchable catalog
// field must exist, and an empty assigned list must not steal the search input.
nav[7].onclick();
const pendingCatalogSearch=traverse(get('landing-fields'),el=>el.className==='landing-language-catalog-search');
assert.ok(pendingCatalogSearch,'Theme catalog search is visible while loading or awaiting admin connection');
assert.match(pendingCatalogSearch.placeholder,/всём каталоге/);
assert.equal(traverse(get('landing-fields'),el=>el.placeholder==='Поиск среди назначенных песен…'),null,
 'An empty attached-song filter must not be mistaken for the catalog search');
pendingCatalogSearch.value='Люб';pendingCatalogSearch.oninput.call(pendingCatalogSearch);
assert.equal(pendingCatalogSearch.value,'Люб');
pendingCatalogSearch.value='';pendingCatalogSearch.oninput.call(pendingCatalogSearch);
nav[0].onclick();
api.open();await flush();
assert.ok(reads.some(x=>x.key==='vmm_admins/owner1234'&&x.options?.source==='server'));
assert.ok(reads.some(x=>x.key==='vmm_public_drafts/landing'));
assert.ok(reads.some(x=>x.key==='vmm_public_pages/landing'));
assert.equal(api.isDirty(),false);
findInput('Подзаголовок').input('Музыка меняет мир');
const slider=traverse(get('landing-fields'),n=>n.type==='range'&&n.attributes['aria-label']?.includes('Степень ленивой загрузки'));
assert.ok(slider,'Image loading slider must be inside Studio -> Homepage -> First Screen');
assert.equal(slider.value,'0','Existing sites default to eager loading');
const previewLink=traverse(get('landing-fields'),n=>n.textContent==='Проверить выбранный режим на сайте');
assert.ok(previewLink);
slider.value='2';slider.oninput.call(slider);
const priority=traverse(get('landing-fields'),n=>n.tagName==='select'&&
 n.children.some(o=>o.value==='youtube-first'));
assert.ok(priority,'Cover priority selector must be next to image-loading slider');
assert.equal(priority.value,'spotify-first','Existing sites keep Spotify-first by default');
priority.value='youtube-first';priority.onchange.call(priority);
assert.equal(api.isDirty(),true,'Cover source preference marks a draft dirty');
assert.equal(previewLink.href,'../?imageLoadingTest=2',
 'Testing a mode must use a non-persistent URL override');
assert.equal(api.isDirty(),true);

assert.equal(api.isDirty(),true);
const beforeConfirm=window.confirm;
window.confirm=()=>false;
assert.equal(api.canLeave(),false,'Unsaved CMS changes must block navigation');
window.confirm=beforeConfirm;
get('landing-save').onclick();await flush();
assert.equal(api.isDirty(),false);
assert.equal(records.get('vmm_public_drafts/landing').content.hero.subtitle,'Музыка меняет мир');
assert.equal(records.get('vmm_public_drafts/landing').content.hero.imageLoadingLevel,2);
assert.equal(records.get('vmm_public_drafts/landing').content.hero.coverSourcePriority,'youtube-first');
assert.equal(records.has('vmm_public_pages/landing'),false,'Preview must not publish the slider value');
assert.equal(records.has('vmm_public_pages/landing'),false,'Saving a draft must not publish');
assert.equal(get('landing-publish').disabled,false);
get('landing-publish').onclick();await flush();
const live=records.get('vmm_public_pages/landing');
assert.equal(live.status,'published');
assert.equal(live.content.hero.subtitle,'Музыка меняет мир');
assert.equal(live.content.hero.imageLoadingLevel,2,'Owner publishes loading only explicitly');
assert.equal(live.content.hero.coverSourcePriority,'youtube-first');
assert.equal(live.updatedBy,'owner1234');
// Artist card editor works independently from the private release catalog.
nav[1].onclick();await flush();
const select=traverse(get('landing-fields'),n=>n.className==='landing-artist-select');
assert.ok(select);
select.value='velar';
const add=traverse(get('landing-fields'),n=>n.className==='landing-add');
assert.ok(add);
add.onclick();
findInput('Имя / название артиста').input('DJ Velar');
findInput('Роль / стиль').input('Бас и композитор');
findInput('Публичная HTTPS-ссылка (профиль, Spotify, YouTube…) — необязательно')
 .input('https://example.com/velar');
const bestRow=traverse(get('landing-fields'),node=>node.className==='landing-featured-row');
assert.ok(bestRow,'Artist with a direct Spotify/YouTube track should offer a best-song checkbox');
assert.match(bestRow.children[2].className,/landing-featured-sources/);
assert.equal(bestRow.children[2].children.length,3,'Each artist song offers Spotify, YouTube and Apple Music');
assert.equal(bestRow.children[2].children[0].children[0].disabled,false);
assert.equal(bestRow.children[2].children[1].children[0].disabled,false);
bestRow.children[0].checked=true;
bestRow.children[0].onchange.call(bestRow.children[0]);
const checkedRow=traverse(get('landing-fields'),node=>node.className==='landing-featured-row');
assert.equal(checkedRow.children[2].children[0].children[0].checked,true);
assert.equal(checkedRow.children[2].children[1].children[0].checked,false);
const youtubeTick=checkedRow.children[2].children[1].children[0];
youtubeTick.checked=true;youtubeTick.onchange.call(youtubeTick);
assert.equal(api.isDirty(),true);
const checkbox=traverse(get('landing-fields'),n=>n.type==='checkbox');
assert.ok(checkbox);checkbox.checked=true;checkbox.onchange.call(checkbox);
assert.equal(api.isDirty(),true);
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards.length,1);
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards[0].featuredTracks.length,1);
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards[0].featuredTracks[0].url,
 'https://open.spotify.com/track/0123456789ABCDEFGHIJKL');
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards[0].featuredTracks[0].alternateProvider,'youtube');
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards[0].featuredTracks[0].alternateUrl,
 'https://www.youtube.com/watch?v=ABCDEFGHIjk');
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards.length,0);
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards[0].title,'DJ Velar');
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards[0].artistId,'velar');
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards[0].featuredTracks.length,1);
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards[0].visible,true);
// Crazy Bobr is a separate preset even when the catalog still credits Velar.
const chooser=traverse(get('landing-fields'),n=>n.className==='landing-artist-select');
chooser.value='crazy-bobr';
traverse(get('landing-fields'),n=>n.className==='landing-add').onclick();
assert.equal(traverse(get('landing-fields'),n=>n.textContent==='Имя / название артиста')!==null,true);
function all(root,predicate,out=[]){
 if(predicate(root))out.push(root);
 for(const x of root.children)all(x,predicate,out);
 return out;
}
let trackButtons=all(get('landing-fields'),n=>n.textContent==='Назначить песни');
assert.equal(trackButtons.length,2);
trackButtons[1].onclick();
const trackSearch=traverse(get('landing-fields'),n=>n.className==='landing-track-search');
assert.ok(trackSearch);
trackSearch.value='Crazy Bobr Party';
trackSearch.oninput.call(trackSearch);
const trackRow=traverse(get('landing-fields'),n=>n.className==='landing-track-row');
assert.ok(trackRow);
assert.match(trackRow.children[1].textContent,/Crazy Bobr Party/);
const tick=trackRow.children[0];
tick.checked=true;tick.onchange.call(tick);
assert.equal(api.isDirty(),true);
const saveLinks=traverse(get('landing-fields'),n=>n.textContent==='Сохранить привязки песен');
assert.ok(saveLinks&&!saveLinks.disabled);
saveLinks.onclick();await flush();
const links=records.get('vmm_links/artist_track_assignments_v1');
assert.equal(links.overrides.songVelar2,'crazy-bobr');
assert.equal(links.revision,1);
assert.equal(records.get('vmm_public_pages/landing').content.artists.cards.length,1,
 'Private song assignments must not publish the new artist without explicit public publish');
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.artists.cards[1].title,'Crazy Bobr');
// RUN-069: release from verified private song + deliberate publish.
nav[2].onclick();await flush();
const releasePicker=traverse(get('landing-fields'),n=>n.className==='landing-release-picker');
assert.ok(releasePicker,'Private release catalog picker is in the editor');
const addCatalogRelease=traverse(releasePicker,n=>n.textContent==='+ Выбрать релиз');
assert.ok(addCatalogRelease&&addCatalogRelease.disabled);
const releaseChoice=traverse(releasePicker,n=>n.attributes['aria-label']==='Песня для добавления');
assert.equal(releaseChoice.children[0].textContent,'Выбери песню');
assert.equal(releaseChoice.value,'');
releaseChoice.value=releaseChoice.children[1].value;releaseChoice.onchange();
assert.equal(addCatalogRelease.disabled,false);
addCatalogRelease.onclick();
const releaseVisibility=traverse(get('landing-fields'),n=>n.type==='checkbox');
assert.ok(releaseVisibility);
releaseVisibility.checked=true;releaseVisibility.onchange.call(releaseVisibility);
get('landing-save').onclick();await flush();
const releaseDraft=records.get('vmm_public_drafts/landing').content.releases;
assert.equal(releaseDraft.cards.length,1);
assert.equal(releaseDraft.cards[0].mediaProvider,'spotify');
assert.equal(releaseDraft.cards[0].mediaUrl,'https://open.spotify.com/track/0123456789ABCDEFGHIJKL');
assert.equal(records.get('vmm_public_pages/landing').content.releases.cards.length,0,
  'Private releases stay draft until manual publication');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.releases.cards.length,1);
// RUN-078: dedicated radio tab is independent from playlists and defaults OFF.
nav[3].onclick();await flush();
assert.ok(traverse(get('landing-fields'),n=>n.textContent==='Плейлисты'),
  'Playlist manager remains independent from radio settings');
const openRadio=traverse(get('landing-fields'),n=>n.textContent==='Настроить VELAR RADIO');
assert.ok(openRadio);
openRadio.onclick();await flush();
const radioTitle=findInput('Название радио');
const radioMode=findInput('Режим анимации радио');
assert.equal(radioMode.value,'heartbeat');
radioMode.value='music';radioMode.onchange.call(radioMode);
const glowSlider=traverse(get('landing-fields'),n=>n.type==='range'&&n.attributes['aria-label']==='Яркость свечения');
const spreadSlider=traverse(get('landing-fields'),n=>n.type==='range'&&n.attributes['aria-label']==='Размер светового ореола');
assert.ok(glowSlider&&spreadSlider);
assert.equal(spreadSlider.min,'1');
assert.equal(spreadSlider.max,'100');
assert.equal(spreadSlider.step,'1');
assert.equal(spreadSlider.value,'20','New sites should begin with the gentler 20% halo');
glowSlider.value='5';glowSlider.oninput.call(glowSlider);
spreadSlider.value='100';spreadSlider.oninput.call(spreadSlider);
assert.equal(radioTitle.value,'VELAR RADIO');
assert.equal(findInput('Официальная ссылка на публичный плейлист радио').value,
 'https://open.spotify.com/playlist/11Vdx5lXmtfMiXh63YhIwh');
const radioToggle=traverse(get('landing-fields'),n=>n.type==='checkbox');
assert.ok(radioToggle);
assert.equal(radioToggle.checked,false,'No automatic radio opt-in');
radioTitle.input('VELAR RADIO TEST');
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.releases.radio.title,'VELAR RADIO TEST');
assert.equal(records.get('vmm_public_drafts/landing').content.releases.radio.visual.mode,'music');
assert.equal(records.get('vmm_public_drafts/landing').content.releases.radio.visual.intensity,5);
assert.equal(records.get('vmm_public_drafts/landing').content.releases.radio.visual.spread,100);
assert.equal(records.get('vmm_public_drafts/landing').content.releases.radio.enabled,false);
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.visual.mode,'heartbeat',
 'A draft-only visual change must not affect the public radio');
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.title,'VELAR RADIO',
  'Unpublished radio changes cannot affect the live site');
radioToggle.checked=true;radioToggle.onchange.call(radioToggle);
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.enabled,false,
 'Enabling a draft does not start radio for the public');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.title,'VELAR RADIO TEST');
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.enabled,true);
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.controlVersion,2);
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.visual.mode,'music');
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.visual.spread,100);
assert.equal(records.get('vmm_public_pages/landing').content.releases.playlists.length,1);
assert.equal(records.get('vmm_public_pages/landing').content.releases.subscriptions.length,1);
radioToggle.checked=false;radioToggle.onchange.call(radioToggle);
get('landing-save').onclick();await flush();
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.releases.radio.enabled,false,
 'Radio stays off after explicit owner publication');
// RUN-072: owner can curate the orbit without modifying private music.
nav[5].onclick();await flush();
assert.equal(findInput('Заголовок вселенной').value,'Вселенная, которую можно услышать');
findInput('Заголовок вселенной').input('Вселенная VELARDREAM — новая история');
const addWorld=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить созвездие');
assert.ok(addWorld);addWorld.onclick();
assert.equal(api.isDirty(),true);
get('landing-save').onclick();await flush();
const newWorlds=records.get('vmm_public_drafts/landing').content.genres.universe.nodes;
assert.equal(newWorlds.length,9);
assert.equal(newWorlds[8].visible,false,'A new constellation must be hidden until curator approval');
assert.equal(records.get('vmm_public_pages/landing').content.genres.universe.nodes.length,8);
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.universe.nodes.length,9);
// Language-specific songs are manually selected from the owner-only catalog.
nav[6].onclick();await flush();
const english=traverse(get('landing-fields'),n=>n.tagName==='button'&&
 n.textContent.indexOf('Английский · ')===0);
assert.ok(english,'English language can be edited');
english.onclick();
assert.equal(findInput('Название языка').value,'Английский');
// RUN-097: one searchable language/topic song picker and independent source checkboxes.
const languageOption=traverse(get('landing-fields'),n=>n.className==='landing-topic-catalog-row');
assert.ok(languageOption,'Language uses the same row picker as themes');
const languageChoice=languageOption.children[0].children[0];
assert.equal(languageChoice.type,'checkbox');
const languageSources=languageOption.children[1];
assert.equal(languageSources.className,'landing-song-sources');
assert.equal(languageSources.children.length,3,'Spotify, YouTube and Apple Music have separate selectors');
assert.equal(languageSources.children[0].children[0].checked,false);
assert.equal(languageSources.children[1].children[0].checked,false);
languageChoice.checked=true;languageChoice.onchange.call(languageChoice);
assert.equal(languageSources.children[0].children[0].checked,true,
 'Selecting a song uses the available Spotify source by default');
assert.equal(languageSources.children[1].children[0].checked,false);
assert.equal(api.isDirty(),true);
get('landing-save').onclick();await flush();
let languageDraft=records.get('vmm_public_drafts/landing').content.genres.languages.entries;
assert.equal(languageDraft.find(x=>x.code==='en').tracks.length,1);
assert.equal(languageDraft.find(x=>x.code==='en').tracks[0].url,
 'https://open.spotify.com/track/0123456789ABCDEFGHIJKL');
assert.equal(records.get('vmm_public_pages/landing').content.genres.languages.entries.find(x=>x.code==='en').tracks.length,0,
 'A language song must not become public at draft save');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.languages.entries.find(x=>x.code==='en').tracks.length,1);
// Editing an already published attachment must be possible IN PLACE.
let attachedRow=traverse(get('landing-fields'),n=>n.className==='landing-attached-song');
assert.ok(attachedRow,'Attached language song has inline editor');
let editPlayer=traverse(attachedRow,n=>n.textContent==='Изменить плеер');
assert.ok(editPlayer);editPlayer.onclick();
let sourceChoices=traverse(attachedRow,n=>n.className==='landing-song-sources');
assert.ok(sourceChoices,'Existing song has Spotify/YouTube checkboxes, not a dropdown');
let spotifyChoice=sourceChoices.children[0].children[0];
let youtubeChoice=sourceChoices.children[1].children[0];
assert.equal(spotifyChoice.checked,true);
assert.equal(youtubeChoice.checked,false);
spotifyChoice.checked=false;youtubeChoice.checked=true;
let applyPlayer=traverse(attachedRow,n=>n.textContent==='Применить');
applyPlayer.onclick();
attachedRow=traverse(get('landing-fields'),n=>n.className==='landing-attached-song');
editPlayer=traverse(attachedRow,n=>n.textContent==='Изменить плеер');
editPlayer.onclick();
sourceChoices=traverse(attachedRow,n=>n.className==='landing-song-sources');
spotifyChoice=sourceChoices.children[0].children[0];
youtubeChoice=sourceChoices.children[1].children[0];
assert.equal(spotifyChoice.checked,false);
assert.equal(youtubeChoice.checked,true);
spotifyChoice.checked=true;
applyPlayer=traverse(attachedRow,n=>n.textContent==='Применить');
applyPlayer.onclick();
assert.equal(api.isDirty(),true);
get('landing-save').onclick();await flush();
languageDraft=records.get('vmm_public_drafts/landing').content.genres.languages.entries;
const switched=languageDraft.find(x=>x.code==='en').tracks;
assert.equal(switched.length,1,'Switching provider must NOT create a duplicate track');
assert.equal(switched[0].provider,'youtube');
assert.equal(switched[0].url,'https://www.youtube.com/watch?v=ABCDEFGHIjk');
assert.equal(switched[0].alternateProvider,'spotify');
assert.equal(switched[0].alternateUrl,'https://open.spotify.com/track/0123456789ABCDEFGHIJKL');
assert.equal(records.get('vmm_public_pages/landing').content.genres.languages.entries.find(x=>x.code==='en').tracks[0].provider,'spotify',
 'Saving an edited player must not publish it immediately');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.languages.entries.find(x=>x.code==='en').tracks[0].provider,'youtube');

const addLanguage=traverse(get('landing-fields'),n=>n.tagName==='button'&&n.textContent==='+ Добавить язык');
assert.ok(addLanguage);addLanguage.onclick();
get('landing-save').onclick();await flush();
languageDraft=records.get('vmm_public_drafts/landing').content.genres.languages.entries;
assert.equal(languageDraft.length,14);
assert.equal(languageDraft[13].visible,false);
assert.equal(records.get('vmm_public_pages/landing').content.genres.languages.entries.length,13);
// RUN-073: attach one song to many topics using the same checkbox concept
// as artist-track assignments, and verify draft remains private.
nav[7].onclick();await flush();
assert.equal(findInput('Название темы').value,'Любовь');
const firstTopic=traverse(get('landing-fields'),n=>n.className==='landing-topic-catalog-row');
assert.ok(firstTopic,'Catalog songs appear as selectable checkboxes for the chosen theme');
const loveCheckbox=firstTopic.children[0].children[0];
const loveSources=firstTopic.children[1];
assert.equal(loveSources.className,'landing-song-sources');
assert.equal(loveSources.children.length,3,'Topics support Spotify, YouTube and Apple Music');
const loveSpotify=loveSources.children[0].children[0];
const loveYoutube=loveSources.children[1].children[0];
assert.equal(loveCheckbox.type,'checkbox');
loveSpotify.checked=true;loveSpotify.onchange.call(loveSpotify);
assert.equal(loveCheckbox.checked,true,'Checking Spotify also attaches the song');
loveYoutube.checked=true;loveYoutube.onchange.call(loveYoutube);
assert.equal(loveCheckbox.checked,true,'Two sources keep one attached song');
assert.equal(api.isDirty(),true);
let topicSave=traverse(get('landing-fields'),n=>n.textContent.indexOf('Свадьба · ')===0);
assert.ok(topicSave);
topicSave.onclick();
assert.equal(findInput('Название темы').value,'Свадьба');
const weddingRow=traverse(get('landing-fields'),n=>n.className==='landing-topic-catalog-row');
assert.ok(weddingRow);
weddingRow.children[0].children[0].checked=true;
weddingRow.children[0].children[0].onchange.call(weddingRow.children[0].children[0]);
get('landing-save').onclick();await flush();
const topicsDraft=records.get('vmm_public_drafts/landing').content.genres.topics;
assert.equal(topicsDraft.entries.find(x=>x.slug==='love').tracks.length,1);
assert.equal(topicsDraft.entries.find(x=>x.slug==='love').tracks[0].alternateProvider,'youtube',
 'Choosing two providers in topics still saves one composition');
assert.equal(topicsDraft.entries.find(x=>x.slug==='wedding').tracks.length,1);
assert.equal(topicsDraft.entries.find(x=>x.slug==='love').tracks[0].url,
 topicsDraft.entries.find(x=>x.slug==='wedding').tracks[0].url,
 'One song must be assignable to multiple topics');
assert.equal(records.get('vmm_public_pages/landing').content.genres.topics.entries.find(x=>x.slug==='wedding').tracks.length,0,
 'Tag assignments must not become public until explicitly published');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.topics.entries.find(x=>x.slug==='wedding').tracks.length,1);
const newTopic=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить тему');
assert.ok(newTopic);newTopic.onclick();
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.genres.topics.entries.length,23);
assert.equal(records.get('vmm_public_drafts/landing').content.genres.topics.entries[22].visible,false);
assert.equal(records.get('vmm_public_pages/landing').content.genres.topics.entries.length,22);
// RUN-080: Owner-configurable chat strings, fast tags, portrait mapping and reactions.
nav[8].onclick();await flush();
assert.equal(findInput('Надпись на кнопке открытия').value,'Помощник VELAR');
findInput('Надпись на кнопке открытия').input('VELAR спрашивает');
findInput('Надпись кнопки отправки').input('Написать');
findInput('Строка под полем сообщения (пусто — скрыть)').input('Только на вашем телефоне');
findInput('Ответ на приветствие').input('Привет из Studio!');
findInput('Любимая песня помощника').input('Velar Superstar (выбор автора)');
const typingToggle=traverse(get('landing-fields'),n=>n.className==='landing-checkbox'&&
 n.children[1]?.textContent==='Показывать ответы по буквам (эффект живой печати)');
assert.ok(typingToggle,'Typing toggle exists in Studio');
typingToggle.children[0].checked=false;
typingToggle.children[0].onchange.call(typingToggle.children[0]);
const typingSpeed=findInput('Скорость печати (мс на символ, от 15 до 90)');
typingSpeed.value='55';typingSpeed.oninput.call(typingSpeed);
const quickAdd=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить быструю тему');
assert.ok(quickAdd,'Quick-topic add button must exist');
quickAdd.onclick();
findInput('Надпись кнопки №5').input('Зимние песни');
findInput('Запрос кнопки №5').input('природа');
const avatarLaunch=findInput('Аватар кнопки открытия чата');
avatarLaunch.value='heart';avatarLaunch.onchange.call(avatarLaunch);
const portraitHeart=findInput('Любовь / сердечко');
portraitHeart.value='wave';portraitHeart.onchange.call(portraitHeart);
const addAvatarRule=traverse(get('landing-fields'),n=>n.textContent==='+ Правило для аватарки');
assert.ok(addAvatarRule,'Avatar mapping rule editor must exist');
addAvatarRule.onclick();
findInput('Ключевые слова аватара №1').input('север,лес');
const avatarSource=findInput('Где искать слова');
avatarSource.value='answer';avatarSource.onchange.call(avatarSource);
const selectedAvatar=findInput('Показывать аватар');
selectedAvatar.value='night';selectedAvatar.onchange.call(selectedAvatar);
get('landing-save').onclick();await flush();
const draftAssistant=records.get('vmm_public_drafts/landing').content.genres.assistant;
assert.equal(draftAssistant.labels.launcher,'VELAR спрашивает');
assert.equal(draftAssistant.typing.enabled,false);
assert.equal(draftAssistant.typing.speedMs,55);
assert.equal(draftAssistant.favoriteSongTitle,'Velar Superstar (выбор автора)');
assert.equal(draftAssistant.labels.submit,'Написать');
assert.equal(draftAssistant.replies.hello,'Привет из Studio!');
assert.equal(draftAssistant.quickTopics.length,5);
assert.equal(draftAssistant.quickTopics[4].label,'Зимние песни');
assert.equal(draftAssistant.quickTopics[4].query,'природа');
assert.equal(draftAssistant.avatars.launcher,'heart');
assert.equal(draftAssistant.avatars.reactions.heart,'wave');
assert.equal(draftAssistant.avatars.keywordRules[0].expression,'night');
assert.equal(draftAssistant.avatars.keywordRules[0].source,'answer');
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.quickTopics.length,4,
 'Chat tags must stay private until publication');
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.favoriteSongTitle,'Velar Superstar','Favorite changes must not go live on draft save');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.quickTopics.length,5);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.typing.enabled,false);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.typing.speedMs,55);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.favoriteSongTitle,'Velar Superstar (выбор автора)');
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.avatars.launcher,'heart');
const tagRemove=traverse(get('landing-fields'),n=>n.textContent==='Удалить кнопку');
assert.ok(tagRemove);
tagRemove.onclick();
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.genres.assistant.quickTopics.length,4);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.quickTopics.length,5);
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.quickTopics.length,4);
// RUN-083: admin can add, edit, save and separately publish a FAQ.
nav[8].onclick();await flush();
const addKnowledge=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить вопрос и ответ');
assert.ok(addKnowledge,'Owner sees the knowledge-base editor');
addKnowledge.onclick();
assert.equal(findInput('Категория FAQ').value,'Мои ответы');
findInput('Вопросы и ключевые фразы через запятую').input('уникальная новая песня');
findInput('Ответ VELAR').input('Мой новый ответ с музыкальной подсказкой.');
const knowledgeRoute=findInput('Что предложить после ответа');
knowledgeRoute.value='topic:love';knowledgeRoute.onchange.call(knowledgeRoute);
get('landing-save').onclick();await flush();
const savedFaq=records.get('vmm_public_drafts/landing').content.genres.assistant.faq;
assert.equal(savedFaq.length,114);
assert.equal(savedFaq[113].keywords,'уникальная новая песня');
assert.equal(savedFaq[113].route,'topic:love');
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.faq.length,113,
 'New FAQ must remain a private draft before publication');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.faq.length,114);
// RUN-084 — joke editor and special-answer deduplication remain draft-only until publish.
nav[8].onclick();await flush();
const firstJoke=findInput('Анекдот №1');
assert.ok(firstJoke,'Editable jokes shown in Studio');
firstJoke.input('— Почему бас не спорит? — Он остаётся на низких тонах!');
const jokeSwitch=traverse(get('landing-fields'),n=>n.className==='landing-checkbox'&&
 n.children[1]?.textContent==='Включить музыкальные анекдоты');
assert.ok(jokeSwitch);
jokeSwitch.children[0].checked=false;
jokeSwitch.children[0].onchange.call(jokeSwitch.children[0]);
const suggestSix=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить 6 особых ответов');
assert.ok(suggestSix);
suggestSix.onclick();
assert.ok(findInput('Ключевые слова через запятую'));
const firstRuleField=findInput('Ключевые слова через запятую');
const firstAlias=firstRuleField.value.split(',')[0];
firstRuleField.input(firstRuleField.value+','+firstAlias);
nav[8].onclick();await flush();
const auditBtn=traverse(get('landing-fields'),n=>n.textContent==='Очистить только точные повторы');
assert.ok(auditBtn&&!auditBtn.disabled,'Duplicate rule can be cleaned safely');
auditBtn.onclick();
get('landing-save').onclick();await flush();
const jokesDraft=records.get('vmm_public_drafts/landing').content.genres.assistant;
assert.equal(jokesDraft.jokes.length,18);
assert.match(jokesDraft.jokes[0],/низких тонах/);
assert.equal(jokesDraft.jokesEnabled,false);
assert.equal(jokesDraft.rules.length,6);
assert.equal(jokesDraft.rules[0].keywords.split(',').filter(x=>x===firstAlias).length,1);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.rules.length,0,
 'Special answers must remain private until explicit publication');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.rules.length,6);
assert.equal(records.get('vmm_public_pages/landing').content.genres.assistant.jokesEnabled,false);
// RUN-096: add a genuine curated album with cover and catalog-backed singles.
const albumTab=nav.find(x=>x.attributes['data-landing-tab']==='albums');
assert.ok(albumTab,'Album Studio tab exists');
albumTab.onclick();await flush();
const createAlbum=traverse(get('landing-fields'),n=>n.textContent==='+ Создать альбом');
assert.ok(createAlbum,'Can create a curated album in Studio');
createAlbum.onclick();
findInput('Название альбома').input('Музыкальный Север');
findInput('Исполнитель').input('Velar');
findInput('HTTPS-ссылка на публичную обложку (не Google Drive) — необязательно')
 .input('https://example.com/cover-singles.jpg');
const albumVisible=traverse(get('landing-fields'),n=>n.className==='landing-checkbox');
assert.ok(albumVisible);
albumVisible.children[0].checked=true;albumVisible.children[0].onchange.call(albumVisible.children[0]);
const albumCatalogRow=traverse(get('landing-fields'),n=>n.className==='landing-topic-catalog-row');
assert.ok(albumCatalogRow,'Album uses the SAME official song picker as language/topic sections');
const albumSongCheck=albumCatalogRow.children[0].children[0];
albumSongCheck.checked=true;albumSongCheck.onchange.call(albumSongCheck);
assert.equal(api.isDirty(),true);
get('landing-save').onclick();await flush();
const albumDraft=records.get('vmm_public_drafts/landing').content.albums.entries;
assert.equal(albumDraft.length,1);
assert.equal(albumDraft[0].kind,'collection');
assert.equal(albumDraft[0].visible,true);
assert.equal(albumDraft[0].tracks.length,1);
assert.equal(albumDraft[0].imageUrl,'https://example.com/cover-singles.jpg');
assert.equal(records.get('vmm_public_pages/landing').content.albums.entries.length,0,
 'Album and cover remain PRIVATE until owner publishes');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.albums.entries[0].tracks.length,1);
nav[0].onclick();await flush();
const albumView=findInput('Показ: Песни в альбомах');
albumView.value='covers';albumView.onchange.call(albumView);
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.genres.displayModes.albums,'covers');
assert.equal(records.get('vmm_public_pages/landing').content.genres.displayModes.albums,'rows',
 'Design settings are also draft-only until published');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.genres.displayModes.albums,'covers');
nav[0].onclick();await flush();
const featuredDisplay=findInput('Показ лучших песен на главной');
featuredDisplay.value='tiles';featuredDisplay.onchange.call(featuredDisplay);
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.artists.featuredView,'tiles');
get('landing-publish').onclick();await flush();
// RUN-181: artist profile presentation belongs in the Artist tab, not homepage settings.
nav[1].onclick();await flush();
const profileStyle=findInput('Песни в профиле артиста');
profileStyle.value='tiles';profileStyle.onchange.call(profileStyle);
get('landing-save').onclick();await flush();
assert.equal(records.get('vmm_public_drafts/landing').content.artists.detailTrackView,'tiles');
get('landing-publish').onclick();await flush();
assert.equal(records.get('vmm_public_pages/landing').content.artists.detailTrackView,'tiles');
// RUN-178: a genre has one song checkbox. All three links are built at publish.
const genreTab=nav.find(x=>x.attributes['data-landing-tab']==='genres');
assert.ok(genreTab,'Genre tab exists');
genreTab.onclick();await flush();
const genreName=findInput('Название жанра');
genreName.input('Новая опера');
const firstGenreRow=traverse(get('landing-fields'),n=>n.className==='landing-track-row');
assert.ok(firstGenreRow,'Genre uses a simple catalog checkbox');
assert.equal(traverse(get('landing-fields'),n=>n.className==='landing-song-sources'),null,
 'Genres must not ask users to check Spotify, YouTube, or Apple Music individually');
const firstGenreCheckbox=firstGenreRow.children[0];
firstGenreCheckbox.checked=true;firstGenreCheckbox.onchange.call(firstGenreCheckbox);
assert.equal(api.isDirty(),true);
const addGenre=traverse(get('landing-fields'),n=>n.textContent==='+ Добавить жанр');
assert.ok(addGenre);addGenre.onclick();await flush();
findInput('Название жанра').input('Новый жанр');
const showNew=traverse(get('landing-fields'),n=>n.className==='landing-checkbox');
showNew.children[0].checked=true;showNew.children[0].onchange.call(showNew.children[0]);
const secondGenreRow=traverse(get('landing-fields'),n=>n.className==='landing-track-row');
secondGenreRow.children[0].checked=true;secondGenreRow.children[0].onchange.call(secondGenreRow.children[0]);
get('landing-save').onclick();await flush();
const genreDraft=records.get('vmm_public_drafts/landing').content.genres.entries;
assert.equal(genreDraft.length,8);
assert.equal(genreDraft[0].label,'Новая опера');
assert.equal(genreDraft[0].songIds.length,1);
assert.equal(genreDraft[7].label,'Новый жанр');
assert.equal(genreDraft[7].songIds[0],genreDraft[0].songIds[0],
 'One catalog song can belong to two genres without entering links twice');
assert.equal(genreDraft[0].tracks.length,0,
 'Draft stores a single song ID, not independently edited platform links');
assert.equal(records.get('vmm_public_pages/landing').content.genres.entries.length,0,
 'Genre edits stay draft-only until manual publication');
get('landing-publish').onclick();await flush();
const liveGenres=records.get('vmm_public_pages/landing').content.genres.entries;
assert.equal(liveGenres.length,2);
assert.equal(liveGenres[0].label,'Новая опера');
assert.equal(liveGenres[0].tracks.length,1);
assert.equal(liveGenres[0].tracks[0].provider,'spotify');
assert.equal(liveGenres[0].tracks[0].alternateProvider,'youtube');
assert.equal(liveGenres[0].tracks[0].thirdProvider,'appleMusic',
 'Apple Music is attached automatically at publication');
assert.match(liveGenres[0].tracks[0].thirdUrl,/^https:\/\/music\.apple\.com/);
assert.equal(liveGenres[1].tracks.length,1);
assert.equal(liveGenres[0].songIds,undefined,'Private genre IDs never enter the public snapshot');
assert.equal(genreDraft[0].songIds.length,1,'Private assignments remain in the draft');

// Remote write must never be overwritten by stale admin tab.
nav[0].onclick();
findInput('Подзаголовок').input('Несохранённый локальный текст');
const remote=records.get('vmm_public_drafts/landing');
records.set('vmm_public_drafts/landing',{...remote,revision:remote.revision+100,content:{...remote.content}});
get('landing-save').onclick();await flush();
assert.match(get('landing-status').textContent,/другого устройства/);
assert.equal(records.get('vmm_public_drafts/landing').revision,remote.revision+100);
assert.equal(api.isDirty(),true);
assert.equal(get('landing-publish').disabled,true);
assert.match(studio,/window\.VMM_LANDING\.canLeave\(\)/);
assert.match(studio,/window\.VMM_LANDING\.reset/);
console.log('PASS: admin-only landing editor, catalog-backed artist chooser, isolated draft/publication and conflict protection');
