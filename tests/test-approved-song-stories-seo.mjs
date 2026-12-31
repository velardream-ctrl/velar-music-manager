import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {planPublicStories} from '../scripts/sync-approved-song-stories.mjs';
const world={window:{}};vm.runInNewContext(fs.readFileSync('landing-schema.js','utf8'),world);
const api=world.window.VMM_LANDING_SCHEMA;
const url='https://open.spotify.com/track/0123456789ABCDEFGHIJKL';
const second='https://youtu.be/01234567890', yt=api.songUrl(second,'youtube');
const catalog=[{title:'Песня',artist:'Velar',links:{spotify:url,youtube:yt},tags:['Семья']}];
const description='Песня о неожиданном возвращении домой. < Далее >';
const published={status:'published',schemaVersion:1,content:{hero:{songStories:{entries:[{url:second,description,lyrics:'PRIVATE_LYRICS',internal:'PRIVATE'}]}}}};
const plan=planPublicStories(catalog,published,[yt],api);
assert.equal(plan.catalog[0].description,description);
assert.equal(catalog[0].slug,undefined);
assert.match(plan.review[0].path,/^\/songs\/song-[0-9a-f]{12}\/$/);
assert.match(JSON.stringify(plan),/Семья/);
assert.doesNotMatch(JSON.stringify(plan),/PRIVATE/);
assert.throws(()=>planPublicStories(catalog,{...published,status:'draft'},[yt],api),/published/);
assert.throws(()=>planPublicStories([...catalog,...catalog],published,[yt],api),/exactly one/);
assert.throws(()=>planPublicStories(catalog,published,['https://open.spotify.com/artist/1234'],api),/exactly one/);
assert.equal(planPublicStories([{...catalog[0],slug:'stable-page'}],published,[yt],api).catalog[0].slug,'stable-page');

// Run the actual page builder in an isolated virtual filesystem. No publication.
const data=JSON.parse(fs.readFileSync('songs/catalog-data.json','utf8')).concat(plan.catalog);
const outputs=new Map(), fake={readFileSync:p=>p==='songs/catalog-data.json'?JSON.stringify(data):fs.readFileSync(p,'utf8'),
  writeFileSync:(p,v)=>outputs.set(p,v),mkdirSync(){},existsSync:p=>fs.existsSync(p)};
const builder=fs.readFileSync('scripts/build-public-song-pages.mjs','utf8').replace(/^import .*?;\n/gm,'');
vm.runInNewContext(builder,{fs:fake,vm,assert});
const file=outputs.get('.'+plan.review[0].path+'index.html');
assert.match(file,/<meta name="description" content="Песня о неожиданном возвращении домой/);
assert.match(file,/<p id="story-description" class="story">Песня о неожиданном возвращении домой\. &lt; Далее &gt;<\/p>/);
assert.match(file,/Темы и настроение:<\/strong> Семья/);
assert.match(file,/rel="canonical"/);
assert.doesNotMatch(file,/PRIVATE|id="lyrics"/);
assert.ok(outputs.get('sitemap.xml').includes('https://velardream.com'+plan.review[0].path));
for(const route of ['/studio/karaoke/','/websites/']) assert.ok(outputs.get('sitemap.xml').includes('<loc>https://velardream.com'+route+'</loc>'), 'Preserve migrated public page '+route);

// Run public search with a minimal DOM and the actual generated record.
const make=()=>({children:[],appendChild(v){this.children.push(v)},get firstChild(){return this.children[0]},removeChild(){this.children.shift()}});
const form=make(),input=make(),list=make(),status=make();
const elements={'catalog-search':form,'song-query':input,'catalog-results':list,'catalog-status':status};
function XMLHttpRequest(){this.open=()=>{};this.send=()=>{this.status=200;this.responseText=JSON.stringify(plan.catalog);this.onload()};}
vm.runInNewContext(fs.readFileSync('songs/catalog.js','utf8'),{window:{location:{search:''}},document:{getElementById:id=>elements[id],createElement:make},XMLHttpRequest});
input.value='песня про возвращение';
input.oninput();
assert.equal(list.children[0].children[0].href,plan.review[0].path);
assert.match(list.children[0].children.at(-1).textContent,/возвращении домой/);
console.log('PASS approved public story sync, stable slug, private separation, HTML/sitemap, search by theme');
