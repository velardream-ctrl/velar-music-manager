import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const window = {};
vm.runInNewContext(fs.readFileSync('landing-schema.js', 'utf8'), { window });
const api = window.VMM_LANDING_SCHEMA;
const artists = 'Velar';
const featured = [
  ['Анна','anna','анна анны анне анну аней аня ане ани аню аннушка имя'],
  ['Мария','maria','мария марии марию маша маше маши машу имя'],
  ['Надежда','nadezhda','надежда надежде надежды надя наде нади надю имя'],
  ['Максим','maksim','максим максима максиму макс максу имя'],
  ['Жанна','zhanna','жанна жанны жанне жанну имя'],
  ['Александр','aleksandr','александр александра александру саша саше саши имя'],
  ['Виктория','viktoria','виктория виктории викторию вика вике вики имя'],
  ['Любовь твоя как дым','lyubov-tvoya-kak-dym','любовь о любви'],
  ['Океан любви','okean-lyubvi','любовь о любви'],
  ['Крылья любви','krylya-lyubvi','любовь о любви'],
  ['Белые розы в апреле','belye-rozy-v-aprele','любовь расставание грусть ностальгия'],
  ['Ласковая, нежная','laskovaya-nezhnaya','любовь семье жене романтика'],
  ['Игристая весна','igristaya-vesna','весна радость настроение'],
  ['Новый год','novyy-god','новогодняя песня праздник зима'],
  ['Любовь','lyubov','любовь о любви lyubov','«Любовь» — песня Velar. Она входит в подборку о любви и доступна на Spotify, YouTube и Apple Music.'],
];
const nameAliases = {
  'Роман':'романа роману рома роме', 'Борис':'бориса борису боря боре',
  'Алексей':'алексея алексею лёша лёше', 'Алёна':'алены алене алёне',
  'Анастасия':'анастасии настя насте насти', 'Анатолий':'анатолия анатолию толя толе',
  'Елена':'елены елене лена лене', 'Диана':'дианы диане',
  'Вениамин':'вениамина вениамину веня вене', 'Рита-Маргарита':'рита рите маргарита маргарите',
  'Капитан Игорь':'игорю игоря', 'Олег':'олегу олега', 'Людмила':'людмиле людмилы люда люде',
  'Дима':'диме димы дмитрий дмитрию', 'Лиза':'лизе лизы елизавета елизавете',
  'Илья':'илье ильи', 'Константин':'константину константина костя косте',
  'Оля':'оле оли ольга ольге', 'Валентин':'валентина валентину',
  'Виталий':'виталия виталию', 'Паша':'паше павел павлу', 'Владимир':'владимиру владимира володя володе',
  'Леонид':'леониду леонида лёня лёне', 'Тётя Зина':'зине зинаиде зинаида',
  'Танечка-Танюша':'таня тане татьяна татьяне', 'Наташа':'наташе наталья наталье',
  'Инна':'инне инны'
};
function decode(value) {
  const [[type, data]] = Object.entries(value);
  if (type === 'mapValue') return Object.fromEntries(Object.entries(data.fields || {}).map(([k, v]) => [k, decode(v)]));
  if (type === 'arrayValue') return (data.values || []).map(decode);
  return type === 'integerValue' ? Number(data) : data;
}
const file = process.argv[2];
if (!file) throw new Error('Pass the public landing Firestore REST document as input.');
const document = JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(document.name.split('/documents/')[1], 'vmm_public_pages/landing');
assert.equal(document.fields.status.stringValue, 'published');
const page = api.normalize(decode(document.fields.content));
const songs = api.homepageSongs(page);
const urls = track => [track.url, track.alternateUrl, track.thirdUrl].filter(Boolean);
const stories = new Map(page.hero.songStories.entries.filter(story => story.description).map(story => [story.url, story]));
const topics = page.genres.topics.entries.filter(group => group.visible && group.tracks.length);
const moods = page.genres.topics.moods?.entries?.filter(mood => mood.visible) || [];
const groups = [
  ...topics.map(group => [group.label, new Set(group.tracks.flatMap(urls))]),
  ...moods.map(mood => [mood.label, new Set(api.moodTracks(page.genres.topics, mood).flatMap(urls))])
];
const entries = songs.map(song => {
  const links = {};
  for (const [provider, link] of [[song.provider,song.url],[song.alternateProvider,song.alternateUrl],[song.thirdProvider,song.thirdUrl]]) {
    if (provider && api.songUrl(link, provider)) links[provider] = api.songUrl(link, provider);
  }
  const story = urls(song).map(url => stories.get(url)).find(Boolean);
  const match = song.artist === artists && featured.find(([title]) => song.title === title);
  const row = { title:song.title,artist:song.artist,links,tags:[...new Set(groups.filter(([,links]) => urls(song).some(url => links.has(url))).map(([label]) => label))] };
  if (story?.keywords) row.keywords=story.keywords;
  if (row.tags.includes('Имена') && nameAliases[song.title]) row.aliases=nameAliases[song.title];
  if (match) {
    assert.ok(story?.description || match[3], 'Published story or verified summary required for '+song.title);
    row.slug=match[1];row.aliases=match[2];row.description=story?.description||match[3];
  }
  return row;
});
assert.equal(entries.filter(row => row.slug).length, featured.length);
fs.writeFileSync('songs/catalog-data.json', JSON.stringify(entries)+'\n');
