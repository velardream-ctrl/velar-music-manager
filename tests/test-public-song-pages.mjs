import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = path => fs.readFileSync(path, 'utf8');
const entries = JSON.parse(read('songs/catalog-data.json'));
const sitemap = read('sitemap.xml');
const routes = [...sitemap.matchAll(/<loc>https:\/\/velardream\.com([^<]*)<\/loc>/g)].map(match=>match[1]);
assert.equal(new Set(routes).size,routes.length);
assert.ok(routes.includes('/')&&routes.includes('/songs/')&&routes.includes('/custom-songs/'));
assert.equal(entries.filter(row=>row.slug).length,15);
assert.ok(entries.some(row=>row.slug==='lyubov'&&row.title==='Любовь'));
for (const path of routes) {
  assert.match(path,/^\/(?:[a-z0-9-]+\/)*$/);
  const html=read('.'+path+'index.html');
  assert.ok(html.includes('rel="canonical" href="https://velardream.com'+path+'"'));
  assert.doesNotMatch(html,/<meta name="robots" content="noindex/);
  assert.match(html,/<h1(?:\s|>)/);
}
for (const path of ['studio/index.html','app/index.html','forum/index.html','artist.html','contacts/index.html','404.html']){
  assert.match(read(path),/<meta name="robots" content="noindex/);
}
for (const row of entries) {
  assert.deepEqual(Object.keys(row).filter(k=>!['title','artist','links','tags','keywords','slug','aliases','description'].includes(k)),[]);
  assert.ok(Object.values(row.links).every(url=>/^https:\/\/(?:open\.spotify\.com|www\.youtube\.com|music\.apple\.com)\//.test(url)));
}
assert.match(read('robots.txt'),/^Sitemap: https:\/\/velardream\.com\/sitemap\.xml$/m);
assert.match(read('contacts/index.html'),/name="_gotcha"/);
console.log('PASS indexable song pages, canonicals, sitemap, public-data whitelist and private noindex.');
