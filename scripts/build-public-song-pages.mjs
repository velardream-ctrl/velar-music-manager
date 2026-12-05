import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const site = 'https://velardream.com';
const entries = JSON.parse(fs.readFileSync('songs/catalog-data.json', 'utf8'));
const spotifyCovers = JSON.parse(fs.readFileSync('songs/spotify-covers.json', 'utf8'));
const context = { window: {} };
vm.runInNewContext(fs.readFileSync('landing-schema.js', 'utf8'), context);
const api = context.window.VMM_LANDING_SCHEMA;
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const platforms = { spotify:'Spotify', youtube:'YouTube', appleMusic:'Apple Music' };
const routes = new Set(['/']);
const featured = entries.filter(row => row.slug);
const featuredSlugs = new Set();
for (const row of entries) {
  assert.ok(row.title && Object.keys(row.links).length, 'Each public song needs a title and an official link');
  for (const [platform,url] of Object.entries(row.links)) assert.ok(platforms[platform] && api.songUrl(url,platform)===url);
  if (!row.slug) continue;
  assert.match(row.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(!featuredSlugs.has(row.slug) && row.description && row.artist, 'Featured songs need stable, unique addresses and descriptions');
  featuredSlugs.add(row.slug);
}

function songCover(row) {
  const track = row.links.spotify?.split('/').pop();
  if (!track) return '/assets/velardream-symbol.svg';
  const image = spotifyCovers[track];
  assert.ok(image, 'Missing Spotify cover for '+row.slug);
  assert.match(image, /^\/assets\/(?:song-covers\/[a-f0-9]{40}|spotify-[A-Za-z0-9]{22})\.jpg$/);
  assert.ok(fs.existsSync('.'+image), 'Missing cover file: '+image);
  return image;
}

function write(route, title, description, body, {script=false, image='/assets/velardream-records.jpg'}={}) {
  assert.ok(!routes.has(route), 'Duplicate route: '+route);
  routes.add(route);
  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${site+route}">
  <meta property="og:image" content="${site+image}">
  <link rel="canonical" href="${site+route}">
  <link rel="stylesheet" href="/songs/catalog.css?v=2">
  <title>${esc(title)}</title>
  ${script?'<script defer src="/songs/catalog.js"></script>':''}
</head>
<body>
  <a class="skip" href="#content">Перейти к содержанию</a>
  <header class="shell header">
    <a class="brand" href="/"><img src="/assets/velardream-symbol.svg" width="22" height="40" alt="">VELARDREAM RECORDS</a>
    <nav aria-label="Основное меню"><a href="/songs/">Песни</a><a href="/custom-songs/">Песни на заказ</a></nav>
  </header>
  <main class="shell" id="content">
${body}
  </main>
  <footer class="shell footer"><a href="/">Главная Velar Dream</a> <a href="/contacts/">Контакты</a></footer>
</body>
</html>
`;
  fs.mkdirSync('.'+route,{recursive:true});
  fs.writeFileSync('.'+route+'index.html',html);
}

function songList(rows) {
  return `<ul class="songs">${rows.map(row=>`<li><a href="/songs/${row.slug}/">${esc(row.title)}</a> <span>${esc(row.artist)}</span></li>`).join('')}</ul>`;
}
const collections=[
  {slug:'about-love',title:'Песни о любви',description:'Авторские песни Velar о любви, близости и отношениях. Послушайте композиции и прочитайте их истории.',matches:row=>row.tags.includes('Любовь')},
  {slug:'by-name',title:'Песни на имена',description:'Именные песни Velar. Найдите композицию для Анны, Марии, Максима и других имён.',matches:row=>row.tags.includes('Имена')&&featuredNames.has(row.slug)},
  {slug:'by-mood',title:'Песни по настроению',description:'Музыка Velar для разных настроений: романтические, спокойные и энергичные композиции.',matches:row=>row.tags.some(tag=>moodLabels.includes(tag))}
];
const featuredNames = new Set(['anna','maria','nadezhda','maksim','zhanna','aleksandr','viktoria']);
const moodLabels = ['Весёлая','Грустная','Танцевальная','Романтическая','Спокойная','Энергичная'];
const collectionNav = `<ul class="links">${collections.map(group=>`<li><a href="/songs/${group.slug}/">${group.title}</a></li>`).join('')}</ul>`;

write('/songs/','Каталог песен — Velar Dream Records','Авторские песни Velar Dream Records. Поиск по названию, имени и настроению, истории песен и ссылки для прослушивания.',
`    <h1>Каталог песен</h1>
    <p>Найдите песню по названию, имени или настроению.</p>
    <form id="catalog-search" role="search" hidden>
      <label for="song-query">Название, имя или тема</label>
      <div class="search"><input id="song-query" name="q" type="search" placeholder="Например, Любовь или Анна"><button>Найти</button></div>
    </form>
    <p id="catalog-status" role="status"></p><ul class="songs" id="catalog-results" hidden></ul>
    <h2>Подборки</h2>${collectionNav}
    <h2>Песни с отдельными страницами</h2>${songList(featured)}`,{script:true});

for (const group of collections) {
  assert.ok(featured.filter(group.matches).length>=2);
  const list=group.slug==='by-mood'?moodLabels.map(label=>{
    const rows=featured.filter(row => row.tags.includes(label));
    return rows.length?`<h2>${label}</h2>${songList(rows)}`:'';
  }).join(''):songList(featured.filter(group.matches));
  write('/songs/'+group.slug+'/',group.title+' — Velar Dream Records',group.description,
    `    <h1>${group.title}</h1><p>${group.description}</p>${list}<p><a href="/songs/">Искать по всему каталогу</a></p>`);
}

for (const row of featured) {
  const links=Object.entries(row.links).map(([provider,url])=>`<li><a href="${esc(url)}" rel="noopener noreferrer">${platforms[provider]}</a></li>`).join('');
  const related=collections.filter(group=>group.matches(row)).map(group=>`<li><a href="/songs/${group.slug}/">${group.title}</a></li>`).join('');
  const cover = songCover(row);
  const coverAlt = row.links.spotify ? 'Обложка «'+row.title+'»' : '';
  write('/songs/'+row.slug+'/',row.title+' — '+row.artist+' | Velar Dream Records',row.description,
    `    <div class="song-hero">
      <img class="song-cover${row.links.spotify?'':' song-cover--crystal'}" src="${cover}" alt="${esc(coverAlt)}" width="300" height="300" fetchpriority="high">
      <div class="song-info">
        <h1>${esc(row.title)}</h1>
        <p class="artist">${esc(row.artist)}</p>
        <p class="story">${esc(row.description)}</p>
        <h2>Где послушать</h2><ul class="links">${links}</ul>
      </div>
    </div>
    ${related?`<h2>Похожие подборки</h2><ul class="links">${related}</ul>`:''}
    <p><a href="/songs/">Все песни Velar Dream</a></p>`,{image:row.links.spotify?cover:undefined});
}

write('/custom-songs/','Авторские песни на заказ — Velar Dream Records','Закажите авторскую песню для близкого человека, праздника или особого события. Примеры песен и контакты Velar Dream Records.',
`    <h1>Авторские песни на заказ</h1>
    <p>Песня для близкого человека, дня рождения, свадьбы или важного события.</p>
    <h2>Примеры песен</h2>
    ${songList(featured.filter(row=>['anna','maksim','laskovaya-nezhnaya'].includes(row.slug)))}
    <h2>Что рассказать в заявке</h2>
    <ul class="details"><li>Для кого песня и какой повод.</li><li>Какие слова, имена или истории важно передать.</li><li>Какое настроение, язык и дата нужны.</li></ul>
    <p>Стоимость и срок обсуждаются после знакомства с задачей.</p>
    <p><a class="action" href="/contacts/?topic=song-order">Оставить заявку на песню</a></p>`);

fs.writeFileSync('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...routes].map(route=>'  <url><loc>'+site+route+'</loc></url>').join('\n')+'\n</urlset>\n');
