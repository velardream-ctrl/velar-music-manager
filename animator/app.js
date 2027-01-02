function flatten(items, map) {
  return items.reduce((all, item) => all.concat(map(item)), []);
}

function cloneState(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  if (Array.isArray(value)) return value.map(cloneState);
  if (!value || typeof value !== 'object' || value instanceof Blob) return value;
  const copy = {};
  Object.keys(value).forEach(key => { copy[key] = cloneState(value[key]); });
  return copy;
}

function uniqueId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => ('0' + byte.toString(16)).slice(-2)).join('');
  return hex.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}

function clearContents(element) {
  element.textContent = '';
}

function deadline(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

function prepareDialog(dialog) {
  if (typeof dialog.showModal === 'function') return;
  dialog.classList.add('catalog-dialog-legacy');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.showModal = () => { dialog.open = true; dialog.setAttribute('open', ''); };
  dialog.close = () => {
    dialog.open = false;
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
  };
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') dialog.close(); });
}

const byId = id => document.getElementById(id);
const standardAudio = byId('audio');
let audio = standardAudio;
const screen = byId('screen');
const icons = ['♫', '✦', '▧'];
const initial = ['Праздник и шоу', 'Детская программа'].map((name, index) => ({
  id: String(index), name, icon: index ? '◉' : '✦',
  groups: ['Фоновая музыка', 'Игры', 'Танцы'].map((name, i) => ({id: String(i), name, icon: icons[i], tracks: []}))
}));
let shows = initial;
let db, current, noticeTimer;
let route = {page: 'home'};
let performanceRoute = route;
let saving = false;
let syncState = {revision: null, dirty: false};
let syncing = false;
let localWrite;
let localStamp;
let connectionProbe;
const maxProgramTracks = 50;
const maxTrackBytes = 50 * 1024 * 1024;

const hatCategories = {women: 'Женщины', men: 'Мужчины', kids: 'Дети', phrases: 'Фразы'};
const emptyHat = () => ({pass: null, clips: [], backgroundId: '', autoBackground: false});
const hatData = (show, gameId) => gameId ? show.games.find(game => game.id === gameId).hat : show.hat || emptyHat();
const extraGames = show => show.games || [];
const hatTracks = hat => [hat.pass,hat.background,...hat.clips].filter(Boolean);
const gameTracks = game => game.kind === 'hat' ? hatTracks(game.hat) : [game.dance, game.cue].filter(Boolean);
let gameEditorId = '';

const programTracks = show => flatten(show.groups, group => group.tracks);
const allTracks = library => flatten(library, show => {
  return [...programTracks(show), ...(show.playback && show.playback.background ? [show.playback.background] : []), ...hatTracks(hatData(show)), ...flatten(extraGames(show), gameTracks)];
});
const audioKey = track => track.assetId || track.id;
function libraryTrackInUse(library, effects, id) {
  return allTracks(library).some(track => audioKey(track) === id) ||
    effects.some(pad => pad.assetId === id);
}

function removeLibraryTrack(library, catalog, effects, id) {
  if (libraryTrackInUse(library, effects, id)) return false;
  const index = catalog.findIndex(track => track.id === id);
  if (index < 0) return false;
  catalog.splice(index, 1);
  return true;
}

function catalogTracks(library, catalog = []) {
  const tracks = new Map(catalog.map(track => [track.id, track]));
  for (const track of allTracks(library)) {
    const id = audioKey(track);
    if (!tracks.has(id)) tracks.set(id, {id, name: track.name, file: track.file});
  }
  return [...tracks.values()];
}

let hatCategory = '';
let hatNext = '';
let hatUploadCategory = 'phrases';
let audioMode = '';

function el(tag, className, value) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value !== undefined) item.textContent = value;
  return item;
}

function button(label, action, style = 'outline') {
  const item = el('button', style, label);
  item.type = 'button';
  item.onclick = action;
  return item;
}

function toast(message) {
  clearTimeout(noticeTimer);
  byId('notice').textContent = message;
  noticeTimer = setTimeout(() => byId('notice').textContent = '', 5500);
}

function openLibrary() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('velar-animator-guest-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('library');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

let cachedAudio = new Map();

async function readLibrary(connection = db) {
  const [snapshot, saved, state, oldStamp] = await readKeys(connection, ['snapshot', 'shows', 'sync', 'stamp']);
  // Keep the legacy records intact so local-only audio is never dropped.
  const legacy = catalogTracks(saved || [], state && state.catalog);
  const [programs, sync, stamp] = snapshot || [saved, state, oldStamp];
  if (!programs) return [programs, sync, stamp];
  const stored = catalogTracks(programs, sync && sync.catalog);
  const ids = stored.map(track => track.id);
  const legacyFiles = new Map(legacy.filter(track => track.file).map(track => [track.id, track.file]));
  const localFiles = await readKeys(connection, ids.map(id => 'audio:' + id));
  cachedAudio = new Map(ids.map((id, i) => [id, localFiles[i] || legacyFiles.get(id)]).filter(entry => entry[1]));
  return [programs, {...sync, catalog: stored.map(track => ({...track, file: cachedAudio.get(track.id)}))}, stamp];
}

function readKeys(connection, keys) {
  const store = connection.transaction('library').objectStore('library');
  return Promise.all(keys.map(key => new Promise((resolve, reject) => {
    const request = store.get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  })));
}

function saveLibrary(library, state) {
  const write = new Promise((resolve, reject) => {
    const transaction = db.transaction('library', 'readwrite');
    const store = transaction.objectStore('library');
    const stamp = uniqueId();
    let conflict = false;
    transaction.onabort = () => reject(conflict ? new Error('local_conflict') : transaction.error);
    transaction.oncomplete = () => {
      shows = library;
      syncState = state;
      for (const track of state.catalog) if (track.file) cachedAudio.set(track.id, track.file);
      localStamp = stamp;
      for (const dialog of document.querySelectorAll('.catalog-dialog[open]')) {
        dialog.dispatchEvent(new Event('libraryupdated'));
      }
      resolve();
    };
    const currentSnapshot = store.get('snapshot');
    const legacyStamp = store.get('stamp');
    legacyStamp.onsuccess = () => {
      const stampInStorage = currentSnapshot.result ? currentSnapshot.result[2] : legacyStamp.result;
      if (stampInStorage !== localStamp) {
        conflict = true;
        transaction.abort();
        return;
      }
      const meta = metadata(library, state.catalog);
      for (const track of state.catalog) {
        if (track.file && !cachedAudio.has(track.id)) store.put(track.file, 'audio:' + track.id);
      }
      store.put([meta.shows, {...state, catalog: meta.catalog}, stamp], 'snapshot');
    };
  });
  localWrite = write.catch(() => {});
  return write;
}

async function change(edit, refresh = true) {
  if (saving) return toast('Сохранение уже идёт');
  if (!db) return toast('Хранилище недоступно. Откройте пульт в обычной вкладке.');
  const next = cloneState(shows);
  const effects = cloneState(syncState.effects || defaultEffects);
  saving = true;
  try {
    const catalog = catalogTracks(next, syncState.catalog);
    if (edit(next, catalog, effects) === false) return false;
    const nextState = {revision:null,dirty:false,catalog,effects};
    await saveLibrary(next,nextState);
    syncStatus('Сохранено только на этом устройстве');
    if (refresh) render();
    toast('Сохранено на устройстве');

    return true;
  } catch (error) {
    if ((error && error.message) === 'local_conflict') toast('Изменения внесены в другой вкладке. Обновите страницу.');

    else toast((error && error.name) === 'QuotaExceededError' ? 'На устройстве недостаточно места' : 'Не удалось сохранить изменения');
  } finally {
    saving = false;
  }
}

function syncStatus(message, retry = false) {
  byId('sync-status').textContent = message;
  byId('sync-display').textContent = message;
  const catalogStatus = document.querySelector('.catalog-sync-status');
  if (catalogStatus) catalogStatus.textContent = message;
  byId('sync-now').hidden = !retry;
}

function showConnection() {
  const badge=byId('connection'); badge.dataset.state='online'; badge.querySelector('span').textContent='Локально';
}
function checkConnection(){showConnection();}
function metadataTrack({file,...track}) {return track;}
function metadata(library, catalog, effects = syncState.effects || defaultEffects) {
  const stripFile = metadataTrack;
  const stripHat = hat => ({...hat, pass: hat.pass && stripFile(hat.pass), clips: hat.clips.map(stripFile),
    ...(hat.background ? {background:stripFile(hat.background)} : {})});
  const programs = library.map(show => {
    const {hat, games, ...program} = show;
    return {
      ...program,
      ...(program.playback && program.playback.background ? {playback:{...program.playback,background:stripFile(program.playback.background)}} : {}),
      groups: show.groups.map(group => ({...group, tracks: group.tracks.map(stripFile)})),
      ...(hat ? {hat: stripHat(hat)} : {}),
      ...(games ? {games: games.map(game => game.kind === 'hat' ? {...game, hat: stripHat(game.hat)} :
        {...game, dance: game.dance && stripFile(game.dance), cue: game.cue && stripFile(game.cue)})} : {})
    };
  });
  return {shows: programs, catalog: catalog.map(stripFile), effects};
}

async function libraryRequest(){throw new Error('В гостевом режиме облако отключено');}
function availableRoute(candidate) {
  if (!candidate.showId) return candidate;
  const show = shows.find(item => item.id === candidate.showId);
  if (!show) return {page: 'home'};
  if (candidate.gameId) {
    const game = extraGames(show).find(item => item.id === candidate.gameId);
    if (!game) return {page:'show', showId:candidate.showId};
    return {...candidate, groupId: show.groups.some(group => group.id === game.groupId) ? game.groupId : undefined};
  }
  if (candidate.groupId && !show.groups.some(group => group.id === candidate.groupId)) {
    return {page: candidate.page === 'hat' ? 'hat' : 'show', showId: candidate.showId};
  }
  return candidate;
}

// Replay local edits against the confirmed cloud copy. A stale snapshot alone
// cannot remove an item. Objects in library collections have stable IDs.
function mergeTrackTags(base, local, remote) {
  const prior = new Set((base || []).map(tag => tag.toLowerCase()));
  const keys = new Set(local.map(tag => tag.toLowerCase()));
  const kept = remote.filter(tag => !prior.has(tag.toLowerCase()) || keys.has(tag.toLowerCase()));
  return cleanTrackTags([...kept,...local.filter(tag => !prior.has(tag.toLowerCase()))]).slice(0,24);
}

function mergeLibrary(base, local, remote) {
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (equal(base, local) || equal(local, remote)) return remote;
  if (equal(base, remote)) return local;
  if (Array.isArray(local) && Array.isArray(remote) &&
      [...local, ...remote].every(item => item && typeof item.id === 'string')) {
    const index = items => new Map((items || []).map(item => [item.id, item]));
    const before = index(base), edits = index(local), cloud = index(remote);
    const ids = [...new Set([...cloud.keys(), ...edits.keys()])];
    return ids.map(id => mergeLibrary(before.get(id), edits.get(id), cloud.get(id)))
      .filter(item => item !== undefined);
  }
  if (local && remote && typeof local === 'object' && typeof remote === 'object' &&
      !Array.isArray(local) && !Array.isArray(remote)) {
    const result = {};
    for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const before = base == null ? undefined : base[key];
      const value = key === 'tags' && Array.isArray(local[key]) && Array.isArray(remote[key]) ?
        mergeTrackTags(before,local[key],remote[key]) : mergeLibrary(before,local[key],remote[key]);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }
  return remote;
}

// A title in the catalog is not proof that its audio is on this device.
const offlineDownloads = new Map();
const localPlaybackFailures = new Set();
const legacyPrepared = new Map();
// Keep only a few small, successfully opened data URLs in memory.
function rememberLegacyData(id,file,url) {
  legacyPrepared.delete(id);
  legacyPrepared.set(id,{file,url});
  while (legacyPrepared.size > 4 || Array.from(legacyPrepared.values()).reduce((size,item)=>size+item.url.length,0)>16*1024*1024) {
    legacyPrepared.delete(legacyPrepared.keys().next().value);
  }
}

function assignedAudio(library, effects) {
  const ids = new Set(allTracks(library).map(audioKey));
  for (const pad of effects) if (pad.assetId) ids.add(pad.assetId);
  return Array.from(ids);
}

function offlineAudioCounts(ids) {
  return {ready: ids.filter(id => cachedAudio.has(id)).length, total: ids.length};
}

function offlineAudioLabel() {
  const count = offlineAudioCounts(assignedAudio(shows, syncState.effects || defaultEffects));
  if (count.ready < count.total) return 'На устройстве ' + count.ready + ' из ' + count.total;
  if (assignedAudio(shows, syncState.effects || defaultEffects).some(id => localPlaybackFailures.has(id))) return 'Офлайн · есть треки, которые iPad не смог открыть';
  return syncState.dirty ? 'Офлайн · файлы на устройстве' : 'Офлайн · треки на устройстве';
}

function oldIOSAudio() {
  return /(?:iPad|iPhone|iPod).* OS 12[_.]/i.test(navigator.userAgent || '');
}

function knownAudioType(prefix) {
  const b = new Uint8Array(prefix);
  const tag = (offset, value) => value.split('').every((ch, index) => b[offset + index] === ch.charCodeAt(0));
  if ((tag(0, 'RIFF') || tag(0, 'RF64')) && tag(8, 'WAVE')) return 'audio/wav';
  if (tag(0, 'FORM') && (tag(8, 'AIFF') || tag(8, 'AIFC'))) return 'audio/aiff';
  if (tag(4, 'ftyp')) return 'audio/mp4';
  if (tag(0, 'fLaC')) return 'audio/flac';
  if (b.length > 3 && b[0] === 255 && (b[1] & 246) === 240) return 'audio/aac';
  if (tag(0, 'ID3') || (b.length > 3 && b[0] === 255 && (b[1] & 224) === 224 &&
      (b[1] & 24) !== 8 && (b[1] & 6) !== 0 && (b[2] & 240) !== 240 && (b[2] & 12) !== 12)) return 'audio/mpeg';
  return '';
}

function audioPrefix(file) {
  const sample = file.slice(0, 16);
  if (typeof sample.arrayBuffer === 'function') return sample.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reader.onabort = () => reject(reader.error || new Error('audio_read_failed'));
    reader.readAsArrayBuffer(sample);
  });
}

const legacyAudioAliases = {'audio/mp3':'audio/mpeg','audio/x-mp3':'audio/mpeg','audio/x-mpeg':'audio/mpeg',
  'audio/x-wav':'audio/wav','audio/x-m4a':'audio/mp4'};
const legacyCheckedFiles = new WeakSet();
const legacyReadableFiles = new WeakSet();

function needsLegacyAudioType(file) {
  return oldIOSAudio() && file && !legacyCheckedFiles.has(file) &&
    (!file.type || file.type === 'application/octet-stream' || legacyAudioAliases[file.type]);
}

async function repairLegacyAudioType(file) {
  if (!needsLegacyAudioType(file)) return file;
  let kind = legacyAudioAliases[file.type];
  if (!kind) {
    try { kind = knownAudioType(await audioPrefix(file)); } catch {}
  }
  const typed = kind ? file.slice(0, file.size, kind) : file;
  legacyCheckedFiles.add(typed);
  return typed;
}

function saveOfflineAudio(id) {
  if (offlineDownloads.has(id)) return offlineDownloads.get(id);
  const existing = cachedAudio.get(id);
  if (existing && !needsLegacyAudioType(existing) && (!oldIOSAudio() || legacyReadableFiles.has(existing))) return Promise.resolve(existing);
  const task = (async () => {
    let original = existing;
    // Some old iPads retain a Blob record whose bytes are no longer readable.
    // Replace only that file after a fresh download; never wipe the library.
    if (original && oldIOSAudio() && !legacyReadableFiles.has(original)) {
      try { if (!(await audioPrefix(original)).byteLength) throw new Error('incomplete_audio'); }
      catch { original = undefined; }
    }
    if (!original) throw new Error('Файл недоступен на устройстве');
    if (!(original instanceof Blob) || !original.size ||
        (original.type && !/^audio\//i.test(original.type) && original.type !== 'application/octet-stream')) {
      throw new Error('incomplete_audio');
    }
    const file = await repairLegacyAudioType(original);
    if (oldIOSAudio() && !legacyReadableFiles.has(file)) {
      if (!(await audioPrefix(file)).byteLength) throw new Error('incomplete_audio');
      legacyReadableFiles.add(file);
    }
    if (existing !== file) {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('library', 'readwrite');
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error || new Error('offline_write_failed'));
        transaction.objectStore('library').put(file, 'audio:' + id);
      });
    }
    cachedAudio.set(id, file);
    const entry = (syncState.catalog || []).find(item => item.id === id);
    if (entry) entry.file = file;
    return file;
  })().finally(() => offlineDownloads.delete(id));
  offlineDownloads.set(id, task);
  return task;
}

async function prepareOfflineAudio(ids, stillCurrent) {
  const report = () => {
    const {ready, total} = offlineAudioCounts(ids);
    syncStatus('Синхронизация: ' + ready + ' из ' + total + ' треков');
  };
  if (!stillCurrent()) return false;
  const pending = ids.filter(id => !cachedAudio.has(id) || needsLegacyAudioType(cachedAudio.get(id)) ||
    (oldIOSAudio() && !legacyReadableFiles.has(cachedAudio.get(id))));
  if (!pending.length) return true;
  report();
  let next = 0, failure;
  const fetchNext = async () => {
    while (!failure && stillCurrent() && next < pending.length) {
      const id = pending[next++];
      try {
        await saveOfflineAudio(id);
        if (stillCurrent()) report();
      } catch (error) {
        failure = error || new Error('offline_download_failed');
      }
    }
  };
  await Promise.all([fetchNext(), fetchNext()]);
  for (const dialog of document.querySelectorAll('.catalog-dialog[open]')) {
    dialog.dispatchEvent(new Event('libraryupdated'));
  }
  if (!stillCurrent()) return false;
  if (failure) throw failure;
  return offlineAudioCounts(ids).ready === ids.length;
}

async function syncLibrary(){syncStatus(db ? 'Гостевой режим · только на этом устройстве' : 'Хранилище устройства недоступно');}
function navigate(page, showId, groupId, gameId) {
  // Browsing another section is not a playback command. Keep the active deck,
  // its loop and queue until the performer presses Stop or selects another track.
  if (page === 'hat' && (performanceRoute.page !== 'hat' || performanceRoute.showId !== showId || performanceRoute.gameId !== gameId)) {
    hatCategory = '';
    hatNext = '';
  }
  route = {page, showId, groupId, gameId};
  if (!isEditing()) performanceRoute = route;
  render();
  window.scrollTo(0, 0);
}

function isEditing() {
  return route.page === 'settings' || route.page === 'edit';
}

function finishEditing() {
  if (saving) return toast('Подождите, пока изменения сохранятся');
  const {page, showId, groupId, gameId} = availableRoute(performanceRoute);
  const show = shows.find(item => item.id === showId);
  if (page === 'tracks' && !show.groups.some(group => group.id === groupId)) {
    return navigate('show', showId);
  }
  navigate(page, showId, groupId, gameId);
}

function card(icon, title, caption, action, end = '›') {
  const item = button('', action, 'card');
  const copy = el('div');
  copy.append(el('strong', '', title), el('small', '', caption));
  const symbol = el('span', 'tile-icon', icon);
  const arrow = el('span', 'arrow', end);
  symbol.setAttribute('aria-hidden', 'true');
  arrow.setAttribute('aria-hidden', 'true');
  item.append(symbol, copy, arrow);
  return item;
}

function heading(title, backLabel, back, mode = 'Выступление') {
  const section = el('div', 'subhead');
  if (back) {
    const actions = el('div', 'mode-actions');
    actions.append(button('‹  ' + backLabel, back));
    section.append(actions);
  }
  section.append(el('p', 'mode-label', mode), el('h1', '', title));
  screen.append(section);
}

const playlistViewKey = 'velar-animator-guest-playlist-view-v1';
let playlistView;
function getPlaylistView() {
  if (playlistView) return playlistView;
  try { playlistView = window.localStorage.getItem(playlistViewKey) === 'tiles' ? 'tiles' : 'list'; }
  catch { playlistView = 'list'; }
  return playlistView;
}

function renderPlaylist(show, group) {
  const section = el('div', 'playlist-heading');
  const title = el('h1', '', group.name);
  title.id = 'playlist-title';
  const back = button('‹  ' + show.name, () => navigate('show', show.id));
  back.classList.add('playlist-back');
  const choice = el('div', 'playlist-view');
  choice.setAttribute('role', 'group');
  choice.setAttribute('aria-label', 'Вид плейлиста');
  const grid = el('div', 'grid playlist-grid');
  grid.id = 'playlist-tracks';
  grid.setAttribute('aria-labelledby', title.id);
  const list = button('Список', () => apply('list', true));
  const tiles = button('Плитки', () => apply('tiles', true));
  function apply(mode, remember) {
    grid.dataset.view = mode;
    list.setAttribute('aria-pressed', mode === 'list' ? 'true' : 'false');
    tiles.setAttribute('aria-pressed', mode === 'tiles' ? 'true' : 'false');
    if (remember) {
      playlistView = mode;
      try { window.localStorage.setItem(playlistViewKey, mode); } catch {}
    }
  }
  for (const control of [list, tiles]) control.setAttribute('aria-controls', grid.id);
  choice.append(list, tiles);
  section.append(back, title, choice);
  apply(getPlaylistView(), false);
  if (isGames(group)) grid.append(card('✦', 'Шляпа', 'Открыть игру', () => navigate('hat', show.id, group.id)));
  const sectionGames = extraGames(show).filter(game => game.groupId === group.id);
  for (const game of sectionGames) grid.append(gameCard(show, game, group));
  for (const [index, track] of group.tracks.entries()) {
    const item = card('♫', track.name, 'Воспроизвести', () => selectProgramTrack(show, group, track), '▶');
    const order = el('span', 'playlist-order', String(index + 1));
    order.setAttribute('aria-hidden', 'true');
    item.insertBefore(order, item.firstChild);
    item.dataset.track = track.id;
    item.setAttribute('aria-label', (index + 1) + '. ' + track.name);
    grid.append(item);
  }
  screen.append(section);
  renderProgramBackground(show);
  screen.append(grid);
  if (isGames(group)) screen.append(button('+ Добавить игру', () => {
    gameEditorId = '';
    navigate('edit',show.id);
  }));
  if (!group.tracks.length && !isGames(group) && !sectionGames.length) {
    screen.append(el('p', 'muted', 'В этом разделе пока нет фонограмм.'),
      button('Добавить фонограммы', () => navigate('edit', show.id), 'primary'));
  }
  updatePlayer();
}

function renderProgramBackground(show) {
  if (!show.playback || show.playback.mode !== 'background' || !show.playback.background) return;
  const prefs = show.playback;
  const launch = button('♫ Включить фон: ' + prefs.background.name, () => {
    if (audioMode === 'program-background' && current && current.id === prefs.background.id && !audio.ended) return toggle();
    select(prefs.background,show.name + ' · фон','program-background');
  });
  launch.classList.add('program-background-button');
  screen.append(launch);
}

function trackCount(n) {
  return n === 1 ? '1 фонограмма' : n >= 2 && n <= 4 ? n + ' фонограммы' : n + ' фонограмм';
}

function render() {
  clearContents(screen);
  const editMode = isEditing();
  const settings = byId('settings');
  settings.setAttribute('aria-label', editMode ? 'Готово' : 'Настройка');
  settings.querySelector('.settings-label').textContent = editMode ? 'Готово' : 'Настройка';
  settings.querySelector('.settings-icon').textContent = editMode ? '✓' : '⚙';
  settings.classList.toggle('editing', editMode);
  screen.classList.toggle('performance', !editMode);
  if (document.body) document.body.classList.toggle('playlist-open', route.page === 'tracks');
  const show = shows.find(item => item.id === route.showId);
  const group = show && show.groups.find(item => item.id === route.groupId);
  switch (route.page) {
    case 'settings':
      return renderSettings();
    case 'edit':
      return renderEditor(show);
    case 'hat':
      return renderHat(show, group, route.gameId);
    case 'cue-game':
      return renderCueGame(show, group, extraGames(show).find(game => game.id === route.gameId));
    case 'tracks':
      return renderPlaylist(show, group);
    case 'show': {
      heading(show.name);
      renderProgramBackground(show);
      const grid = el('div', 'grid');
      if (!show.groups.some(isGames)) {
        grid.append(card('✦', 'Шляпа', 'Открыть игру', () => navigate('hat', show.id)));
      }
      for (const game of extraGames(show).filter(entry => !show.groups.some(group => group.id === entry.groupId))) grid.append(gameCard(show,game));
      for (const item of show.groups) {
        const gamesHere = extraGames(show).filter(game => game.groupId === item.id).length + (isGames(item) ? 1 : 0);
        const caption = gamesHere ? 'Игры: ' + gamesHere + ' · ' + trackCount(item.tracks.length) : trackCount(item.tracks.length);
        grid.append(card(item.icon, item.name, caption,
          () => navigate('tracks', show.id, item.id)));
      }
      screen.append(grid);
      if (!show.groups.length) screen.append(button('Добавить раздел', () => navigate('edit', show.id)));
      return;
    }
    default:
      screen.append(byId('landing').content.cloneNode(true));
      byId('program-count').textContent = String(shows.length) + ' · локально';
      byId('quick-program-settings').onclick = () => { navigate('settings'); const field = screen.querySelector('input[placeholder="Название новой программы"]'); if (field) { field.focus(); field.scrollIntoView({block:'center'}); } };
      byId('quick-library').onclick = () => openCatalog(null);
      byId('quick-all-effects').onclick = () => openEffects();
      byId('quick-dj').onclick = () => openEffects('dj');
      const quickGrid = byId('quick-effect-grid');
      const quickPads = (syncState.effects || defaultEffects).slice(0, 6);
      if (!quickPads.length) quickGrid.append(el('p','muted','Добавьте кнопки в пульте эффектов.'));
      for (const pad of quickPads) {
        const control = button('', null, 'effect-pad quick-pad');
        control.append(el('span','effect-name',pad.name), el('small','effect-status'));
        control.dataset.color = pad.color;
        control.disabled = !pad.assetId && !pad.builtin;
        wirePad(control,pad);
        quickGrid.append(control);
      }
      for (const [index, item] of shows.entries()) {
        const caption = ['Выходы, номера и музыкальные паузы', 'Конкурсы, танцы и интерактив'][index] || 'Открыть программу';
        byId('show-list').append(card(item.icon, item.name, caption, () => navigate('show', item.id)));
      }
  }
}

const queueModes = {stop:'Стоп',background:'Фоновая музыка',next:'Следующий трек',fade:'Плавный переход'};
function showPlayback(show) {
  const value = show.playback;
  return {mode:value && (['next','fade'].includes(value.mode) || (value.mode === 'background' && value.background)) ? value.mode : 'stop',
    background:value && value.background,
    fadeSeconds:value && Number.isInteger(value.fadeSeconds) && value.fadeSeconds >= 1 && value.fadeSeconds <= 10
      ? value.fadeSeconds : 4};
}

function renderPlaybackSettings(show, edit) {
  const selected = showPlayback(show);
  const form = el('form','panel playback-settings');
  form.append(el('h2','','После окончания трека'));
  const mode = el('select','hat-select');
  mode.setAttribute('aria-label','После окончания трека');
  for (const [value,name] of Object.entries(queueModes)) {
    const option = el('option','',name);
    option.value = value;
    mode.append(option);
  }
  mode.value = selected.mode;
  const label = el('label','playback-fade','Длительность перехода, сек');
  const duration = el('input','hat-select');
  duration.type = 'number';
  duration.min = 1;
  duration.max = 10;
  duration.required = true;
  duration.value = selected.fadeSeconds;
  label.append(duration);
  const background = el('div','playback-background');
  background.append(el('p','muted',selected.background ? 'Выбран фон: ' + selected.background.name : 'Фоновый трек не выбран.'),
    button(selected.background ? 'Заменить фоновый трек' : 'Выбрать фоновый трек', () => openCatalog(track => edit(item => {
      const previous = showPlayback(item);
      item.playback = {mode:'background',fadeSeconds:previous.fadeSeconds,
        background:previous.background && audioKey(previous.background) === track.id ? previous.background : assignment(track)};
    })), 'primary'));
  const reveal = () => {
    label.hidden = mode.value !== 'fade'; duration.disabled = label.hidden;
    background.hidden = mode.value !== 'background';
  };
  mode.onchange = reveal;
  reveal();
  const submit = button('Сохранить режим',null,'primary');
  submit.type = 'submit';
  form.append(mode,label,background,el('p','muted','Фоновая музыка: после любого обычного номера выбранный фон играет по кругу до следующего номера или кнопки «Стоп». Режимы «Следующий трек» и «Плавный переход» воспроизводят программу по порядку.'),submit);
  form.onsubmit = event => {
    event.preventDefault();
    const value = Number(duration.value);
    const playback = {mode:mode.value,fadeSeconds:Number.isInteger(value) && value >= 1 && value <= 10 ? value : 4};
    if (mode.value === 'background' && !selected.background) return toast('Сначала выберите фоновый трек.');
    if (mode.value === 'background') playback.background = selected.background;
    edit(item => { item.playback = playback; });
  };
  screen.append(form);
}

let checkingAppUpdate = false;
const updateResumeKey = 'velar-animator-guest-app-update-resume';

function appUpdateBusy() {
  const audible = deck => deck && !deck.paused && !deck.ended;
  return audible(audio) || Boolean(mix && mix.decks.some(audible)) ||
    Boolean(playingEffects.size || synthEffects.size || soundPreview);
}

async function applyAppUpdate(report){if(appUpdateBusy())return report('Остановите звук перед обновлением.'); await localWrite; report('Обновляю приложение');location.reload();}
function restoreAppUpdate() {
  try {
    const build = new URLSearchParams(window.location.search).get('velar-animator-guest-build');
    if (!build || !/^[1-9][0-9]{0,8}$/.test(build)) return;
    const saved = JSON.parse(sessionStorage.getItem(updateResumeKey) || 'null');
    sessionStorage.removeItem(updateResumeKey);
    if (saved && saved.version === Number(build) && saved.route && saved.performanceRoute) {
      route = saved.route;
      performanceRoute = saved.performanceRoute;
    }
  } catch { /* Startup remains independent of sessionStorage access. */ }
}

function renderAppUpdate() {
  const row = el('section','panel app-update');
  const message = el('p','muted','Файлы остаются только на этом устройстве. Сделайте резервную копию перед очисткой браузера.');
  message.setAttribute('role','status');
  const update = button('Обновить приложение', async () => {
    update.disabled = true;
    try {
      await applyAppUpdate(text => {
        message.textContent = text;
        if (!message.isConnected) toast(text);
      });
    } finally {update.disabled = false;}
  });
  row.append(update, message);
  screen.append(row);
}

function renderSettings() {
  heading('Настройка', 'Все программы', () => navigate('home'), 'Редактирование');
  renderAppUpdate();
  screen.append(button('Фонотека и метки', () => openCatalog(null))); screen.append(guestBackupPanel());
  screen.append(el('p', 'muted', 'До ' + maxProgramTracks + ' фонограмм в каждой программе. Выбирайте их из общей библиотеки.'));
  const grid = el('div', 'grid');
  for (const show of shows) {
    grid.append(card(show.icon, show.name, 'Разделы и фонограммы', () => navigate('edit', show.id)));
  }
  screen.append(grid);
  const form = el('form', 'row');
  const name = nameInput('Новая программа', '');
  name.placeholder = 'Название новой программы';
  const add = button('Добавить программу', null, 'primary');
  add.type = 'submit';
  form.append(name, add);
  form.onsubmit = event => {
    event.preventDefault();
    if (name.value.trim()) change(items => items.push({id: uniqueId(), icon: '▧', name: name.value.trim(), groups: []}));
  };
  screen.append(form);
  if (!shows.some(show => show.name.trim().toLowerCase() === 'дискотека')) {
    screen.append(button('+ Создать «Дискотеку»', async () => {
      const id = uniqueId();
      const saved = await change(items => {
        if (items.some(show => show.name.trim().toLowerCase() === 'дискотека')) return false;
        items.push({id,name:'Дискотека',icon:'♫',playback:{mode:'next',fadeSeconds:4},
          groups:[{id:uniqueId(),name:'Танцы',icon:'♫',tracks:[]}]});
      });
      if (saved) navigate('edit',id);
    }));
  }
}

function nameInput(label, value) {
  const input = el('input');
  input.required = true;
  input.maxLength = 100;
  input.value = value;
  input.setAttribute('aria-label', label);
  return input;
}

function rename(parent, label, name, apply, remove) {
  const form = el('form', 'row');
  const input = nameInput(label, name);
  const save = button('Сохранить', null);
  save.type = 'submit';
  form.append(input, save);
  if (remove) form.append(button('Удалить', remove, 'danger'));
  form.onsubmit = event => {
    event.preventDefault();
    if (input.value.trim()) apply(input.value.trim());
  };
  parent.append(form);
}

function renderEditor(show) {
  heading(show.name, 'Настройка программ', () => navigate('settings'), 'Редактирование');
  renderAppUpdate();
  screen.append(el('p', 'muted', 'После сохранения нажмите «Готово», чтобы вернуться к кнопкам запуска.'));
  const count = programTracks(show).length;
  const edit = (action, refresh) => change(items => action(items.find(item => item.id === show.id)), refresh);
  rename(screen, 'Название программы', show.name, name => edit(item => item.name = name));
  renderPlaybackSettings(show, edit);
  screen.append(el('p', 'muted', count + ' из ' + maxProgramTracks + ' фонограмм в программе.' + (count >= maxProgramTracks ? ' Лимит программы достигнут. Добавьте отдельную программу или уберите ненужный трек из этой.' : '')));
  renderGamesEditor(show, edit);
  renderGameImport(show);
  for (const group of show.groups) {
    const panel = el('section', 'panel');
    const editGroup = action => edit(item => action(item.groups.find(entry => entry.id === group.id)));
    panel.append(el('h2', '', group.name));
    rename(panel, 'Название раздела', group.name, name => editGroup(item => item.name = name), () => {
      if (confirm('Удалить раздел «' + group.name + '» со всеми фонограммами?')) {
        edit(item => {
          item.groups = item.groups.filter(entry => entry.id !== group.id);
          for (const game of extraGames(item)) if (game.groupId === group.id) game.groupId = '';
        });
      }
    });
    for (const [index, track] of group.tracks.entries()) {
      const row = el('div', 'editor-track');
      const move = offset => editGroup(item => {
        const [moved] = item.tracks.splice(index, 1);
        item.tracks.splice(index + offset, 0, moved);
      });
      const up = button('↑', () => move(-1));
      const down = button('↓', () => move(1));
      up.setAttribute('aria-label', 'Переместить выше');
      down.setAttribute('aria-label', 'Переместить ниже');
      up.disabled = index === 0;
      down.disabled = index === group.tracks.length - 1;
      const title = el('span', 'editor-track-title', track.name);
      const actions = el('div', 'editor-track-actions');
      const preview = button('▶', () => select(track, group.name));
      preview.setAttribute('aria-label', 'Прослушать ' + track.name);
      actions.append(preview, up, down,
        button('Переименовать', () => {
          if (row.nextElementSibling && row.nextElementSibling.dataset.rename) return row.nextElementSibling.remove();
          const holder = el('div');
          holder.dataset.rename = 'true';
          rename(holder, 'Название фонограммы', track.name, name => editGroup(item =>
            item.tracks.find(entry => entry.id === track.id).name = name));
          row.after(holder);
          holder.querySelector('input').focus();
        }),
        button('Удалить', () => {
          if (confirm('Удалить фонограмму «' + track.name + '»?')) {
            editGroup(item => item.tracks = item.tracks.filter(entry => entry.id !== track.id));
          }
        }, 'danger'));
      row.append(title, actions);
      panel.append(row);
    }
    const section = {showId:show.id,groupId:group.id,name:group.name};
    const appoint = button('Выбрать песню', () => openCatalog(track => change(items => {
      const currentShow = items.find(item => item.id === show.id);
      const target = currentShow && currentShow.groups.find(item => item.id === group.id);
      if (target && target.tracks.some(entry => audioKey(entry) === track.id)) {
        toast('Эта песня уже есть в разделе');
        return false;
      }
      return assignSectionTracks(items,show.id,group.id,[track]);
    }),null,section),'primary');
    appoint.disabled = count >= maxProgramTracks;
    panel.append(appoint);
    screen.append(panel);
  }
  screen.append(button('+ Добавить раздел', () => edit(item => item.groups.push({
    id: uniqueId(), name: 'Новый раздел', icon: '♫', tracks: []
  }))));
}

function assignment(track) {
  return {id: uniqueId(), assetId: track.id, name: track.name};
}

const stockTrackTags = ['Песни','Танцы','Игры','Эффекты','Детские'];
function cleanTrackTags(values) {
  const names = new Map();
  for (const value of values || []) {
    if (typeof value !== 'string') continue;
    const label = value.trim().replace(/\s+/g,' ');
    if (label && label.length <= 100) names.set(label.toLowerCase(),label);
  }
  return [...names.values()];
}
function trackTagIndex(programs, catalog, effects) {
  const available = [...stockTrackTags];
  const byTrack = new Map();
  const byProgram = new Map();
  const addTags = (id, tags) => {
    const currentTags = byTrack.get(id) || [];
    byTrack.set(id,cleanTrackTags([...currentTags,...tags]));
  };
  for (const track of catalog) {
    available.push(...(track.tags || []));
    addTags(track.id,track.tags || []);
  }
  for (const show of programs) {
    const ids = new Set();
    for (const group of show.groups) {
      available.push(group.name);
      for (const track of group.tracks) {
        const id = audioKey(track);
        ids.add(id);
        addTags(id,[group.name]);
      }
    }
    byProgram.set(show.id,ids);
  }
  for (const pad of effects || []) if (pad.assetId) addTags(pad.assetId,['Эффекты']);
  return {available:cleanTrackTags(available),byTrack,byProgram};
}
function taggedTracks(catalog, index, {query='', tag='', showId} = {}) {
  const program = showId && index.byProgram.get(showId);
  const needle = query.trim().toLowerCase();
  const expected = tag.toLowerCase();
  return catalog.filter(track => {
    if (program && !program.has(track.id)) return false;
    const tags = (index.byTrack.get(track.id) || []).map(value => value.toLowerCase());
    return (!expected || tags.includes(expected)) &&
      (!needle || track.name.toLowerCase().includes(needle) || tags.some(value => value.includes(needle)));
  }).sort((a,b) => a.name.localeCompare(b.name,'ru'));
}
function assignSectionTracks(programs, showId, groupId, tracks) {
  const show = programs.find(item => item.id === showId);
  const group = show && show.groups.find(item => item.id === groupId);
  if (!group) return false;
  const ids = new Set(group.tracks.map(audioKey));
  const pending = [];
  for (const track of tracks) {
    if (ids.has(track.id)) continue;
    ids.add(track.id);
    pending.push(track);
  }
  if (programTracks(show).length + pending.length > maxProgramTracks) {
    toast('Достигнут лимит программы: ' + maxProgramTracks + ' фонограмм');
    return false;
  }
  group.tracks.push(...pending.map(assignment));
  return true;
}
function fillTagSelect(select, available) {
  const selected = select.value;
  clearContents(select);
  select.append(new Option('Все метки',''));
  for (const tag of available) select.append(new Option(tag,tag));
  select.value = available.includes(selected) ? selected : '';
}
function makeTagEditor(available, selected, title) {
  const box = el('details','track-tag-editor');
  box.append(el('summary','',title));
  const names = new Set(cleanTrackTags(selected).map(value => value.toLowerCase()));
  const checks = [];
  for (const tag of available) {
    const field = el('input');
    field.type = 'checkbox';
    field.checked = names.has(tag.toLowerCase());
    const label = el('label','track-tag-option');
    label.append(field,el('span','',tag));
    box.append(label);
    checks.push({field,tag});
  }
  return {box,selected:() => checks.filter(item => item.field.checked).map(item => item.tag)};
}

function openCatalog(assign, batchAssign, section) {
  const dialog = el('dialog', 'catalog-dialog');
  prepareDialog(dialog);
  const title = el('h2', '', 'Общая библиотека');
  title.id = 'catalog-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = button('Закрыть', () => dialog.close());
  const top = el('div', 'mode-actions');
  top.append(title, close);
  const search = el('input', 'hat-select');
  search.type = 'search';
  search.placeholder = 'Поиск по названию или метке';
  search.setAttribute('aria-label', search.placeholder);
  const filter = el('select','hat-select');
  filter.setAttribute('aria-label','Фильтр по метке');
  const list = el('div', 'catalog-list');
  const initialCatalog = catalogTracks(shows,syncState.catalog);
  const initialTags = trackTagIndex(shows,initialCatalog,syncState.effects).available;
  const uploadTags = makeTagEditor(initialTags,section ? [section.name] : [],'Метки для новых файлов');
  const addToSection = el('input');
  addToSection.type = 'checkbox';
  addToSection.checked = true;
  const sectionOption = el('label','track-tag-option');
  if (section) sectionOption.append(addToSection,el('span','','Добавлять загрузки в «' + section.name + '»'));
  const selectedIds = new Set();
  const addSelected = button('Добавить выбранные в «Шляпу»', async () => {
    const ids = new Set(selectedIds);
    const saved = await change((next, catalog) => batchAssign(next, catalog.filter(track => ids.has(track.id))));
    if (saved && dialog.open) dialog.close();
  }, 'primary');
  addSelected.disabled = true;

  function renderCatalog() {
    const query = search.value;
    const all = catalogTracks(shows,syncState.catalog);
    const index = trackTagIndex(shows,all,syncState.effects);
    fillTagSelect(filter,index.available);
    const tracks = taggedTracks(all,index,{query,tag:filter.value});
    clearContents(list);
    for (const track of tracks) {
      const row = el('div', 'hat-tags');
      if (batchAssign) {
        const checkbox = el('input');
        checkbox.type = 'checkbox';
        checkbox.checked = selectedIds.has(track.id);
        checkbox.setAttribute('aria-label', 'Выбрать: ' + track.name);
        checkbox.onchange = () => {
          if (checkbox.checked) selectedIds.add(track.id);
          else selectedIds.delete(track.id);
          addSelected.disabled = !selectedIds.size;
          addSelected.textContent = 'Добавить выбранные в «Шляпу» (' + selectedIds.size + ')';
        };
        row.append(checkbox);
      }
      row.append(assign ? button(track.name, async () => {
        if (await assign(track)) dialog.close();
      }) : el('strong','',track.name));
      if (!track.file && !syncState.dirty) row.append(button('Скачать для офлайна', async () => {
        if (!navigator.onLine || !db) return toast('Подключитесь к интернету, чтобы сохранить файл');
        try {
          await saveOfflineAudio(track.id);
          renderCatalog();
          toast('Теперь доступно без интернета');
        } catch { toast('Не удалось сохранить файл для офлайна. Проверьте место на устройстве.'); }
      }));
      const remove = button('Удалить из библиотеки', async () => {
        if (libraryTrackInUse(shows, syncState.effects || defaultEffects, track.id)) {
          uploadStatus.textContent = 'Эта песня используется в программе, «Шляпе» или эффектах. Сначала уберите её оттуда.';
          return;
        }
        if (!confirm('Удалить «' + track.name + '» из библиотеки на этом устройстве?')) return;
        const saved = await change((next, catalog, effects) => {
          if (removeLibraryTrack(next, catalog, effects, track.id)) return true;
          uploadStatus.textContent = 'Не удалось убрать песню: она используется или уже удалена.';
          return false;
        }, false);
        if (!saved) return;
        selectedIds.delete(track.id);
        addSelected.disabled = !selectedIds.size;
        addSelected.textContent = selectedIds.size
          ? 'Добавить выбранные в «Шляпу» (' + selectedIds.size + ')' : 'Добавить выбранные в «Шляпу»';
        uploadStatus.textContent = '«' + track.name + '» удалена из списка.';
        if (dialog.open) renderCatalog();
      }, 'danger');
      remove.setAttribute('aria-label', 'Удалить из библиотеки: ' + track.name);
      row.append(remove);
      const entry = el('div','catalog-tagged-row');
      const labels = index.byTrack.get(track.id) || [];
      if (labels.length) row.append(el('span','muted track-tag-list',labels.join(' · ')));
      const editor = el('details','track-tag-editor');
      editor.setAttribute('aria-label','Метки: ' + track.name);
      editor.append(el('summary','','Изменить метки'));
      editor.addEventListener('toggle',() => {
        if (!editor.open || editor.children.length > 1) return;
        const fields = makeTagEditor(index.available,track.tags || [],'');
        const options = Array.from(fields.box.children).slice(1);
        editor.append(...options,button('Сохранить метки', async () => {
          const tags = fields.selected();
          if (tags.length > 24) return toast('Для одной песни можно выбрать до 24 меток.');
          const saved = await change((_,catalog) => {
            const index = catalog.findIndex(item => item.id === track.id);
            if (index < 0) return false;
            catalog[index] = {...catalog[index],tags};
          },false);
          if (saved && dialog.open) renderCatalog();
        }));
      });
      entry.append(row,editor);
      list.append(entry);
    }
    if (!tracks.length) list.append(el('p', 'muted', query || filter.value ? 'Совпадений нет' : 'Песен пока нет'));
  }

  search.oninput = renderCatalog;
  filter.onchange = renderCatalog;
  dialog.addEventListener('libraryupdated', renderCatalog);
  const uploadStatus = el('p', 'catalog-upload-status');
  uploadStatus.setAttribute('role', 'status');
  const cloudStatus = el('p', 'catalog-sync-status muted', byId('sync-status').textContent);
  const saveTracks = async (tracks, assignNow = false) => {
    const tags = uploadTags.selected();
    if (tags.length > 24) {toast('Для одной песни можно выбрать до 24 меток.'); return false;}
    const attachToSection = section && addToSection.checked;
    const saved = await change((next, catalog) => {
      for (const track of tracks) {
        const pos = catalog.findIndex(item => item.id === track.id);
        if (pos < 0) catalog.push(tags.length ? {...track,tags} : track);
        else if (tags.length) {
          const combined = cleanTrackTags([...(catalog[pos].tags || []),...tags]);
          if (combined.length > 24) {toast('У одной из песен больше 24 меток.'); return false;}
          catalog[pos] = {...catalog[pos],tags:combined};
        }
      }
      if (attachToSection) return assignSectionTracks(next,section.showId,section.groupId,tracks);
      if (assignNow && batchAssign) return batchAssign(next, tracks);
    }, Boolean(attachToSection || (assignNow && batchAssign)));
    if (!saved) return false;
    search.value = '';
    filter.value = '';
    if (dialog.open) renderCatalog();
    return true;
  };
  const upload = audioPicker(batchAssign ? 'Выбрать файлы и добавить в «Шляпу»' : 'Загрузить с устройства',
    uploadStatus, tracks => saveTracks(tracks, Boolean(batchAssign)));
  const folder = audioPicker(batchAssign ? 'Добавить всю папку в «Шляпу»' : 'Добавить всю папку',
    uploadStatus, tracks => saveTracks(tracks, true), true);

  dialog.append(top,uploadTags.box);
  if (section) dialog.append(sectionOption);
  dialog.append(upload,folder,uploadStatus,cloudStatus,search,filter);
  if (batchAssign) dialog.append(addSelected);
  dialog.append(list);
  dialog.addEventListener('close', () => { dialog.remove(); });
  document.body.append(dialog);
  renderCatalog();
  dialog.showModal();
}

function isGames(group) {
  return group.id === '1' || group.name.trim().toLowerCase() === 'игры';
}

function audioPicker(label, status, onSelect, folder = false) {
  const holder = el('label', 'file-picker primary');
  const files = el('input', 'catalog-file');
  files.type = 'file';
  files.multiple = true;
  if (folder) {
    if (!('webkitdirectory' in files)) { holder.hidden = true; return holder; }
    files.setAttribute('webkitdirectory', '');
  }
  holder.append(el('span', '', label), files);

  files.onchange = async () => {
    const picked = Array.from(files.files);
    const selected = folder ? picked.filter(file => file.webkitRelativePath.split('/').length === 2 &&
      (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|aif|aiff|m4b)$/i.test(file.name)))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru', {numeric: true})) : picked;
    if (!selected.length) {
      if (folder) status.textContent = 'В выбранной папке нет аудиофайлов.';
      files.value = '';
      return;
    }
    files.disabled = true;
    try {
      if (selected.length > 100) throw new Error('Выберите до 100 файлов за раз.');
      const tracks = [];
      for (const [index, file] of selected.entries()) {
        if (file.size > maxTrackBytes) throw new Error('Файл «' + file.name + '» больше 50 МБ.');
        const suffix = file.name.match(/\.([^.]+)$/);
        const extension = suffix ? suffix[1].toLowerCase() : '';
        const audioTypes = {
          mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac',
          ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', opus: 'audio/ogg',
          aif: 'audio/aiff', aiff: 'audio/aiff', m4b: 'audio/mp4'
        };
        const type = file.type.startsWith('audio/') ? file.type : audioTypes[extension];
        if (!type || !file.size) throw new Error('Файл «' + file.name + '» не распознан. Выберите аудиофайл.');
        status.textContent = 'Читаем файл ' + (index + 1) + ' из ' + selected.length + '…';
        tracks.push({
          id: uniqueId(), name: file.name.replace(/\.[^.]+$/, '') || file.name,
          file: file.slice(0, file.size, type)
        });
      }
      status.textContent = 'Сохраняем в библиотеку…';
      status.textContent = await onSelect(tracks)
        ? 'Добавлено файлов: ' + tracks.length + '.'
        : 'Не удалось сохранить песни. Проверьте свободное место или обновите страницу и повторите.';
    } catch (error) {
      status.textContent = error.message || 'Не удалось открыть выбранные файлы.';
    } finally {
      files.value = '';
      files.disabled = false;
    }
  };
  return holder;
}

function gameCard(show, game, group) {
  return card(game.kind === 'hat' ? '✦' : '▧', game.name, 'Открыть игру',
    () => navigate(game.kind === 'hat' ? 'hat' : 'cue-game', show.id, group && group.id, game.id));
}

function renderCueGame(show, group, game) {
  if (!game) return navigate('show',show.id);
  heading(game.name, group ? group.name : show.name,
    () => group ? navigate('tracks', show.id, group.id) : navigate('show', show.id), 'Игра');
  const controls = el('section','hat-controls cue-controls');
  const addControl = (key, mode, label) => {
    const track = game[key];
    const play = button(label, () => {
      if (!trackSource(track)) { stopAudio(); return toast(unavailableAudio); }
      select(track, game.name + ' · ' + (key === 'dance' ? 'танцы' : 'задание'),mode);
    },'primary');
    play.id = mode;
    if (track) play.dataset.trackId = track.id;
    play.disabled = !track;
    const card = el('div','cue-card');
    card.append(play, el('p','muted',track ? track.name : 'Трек ещё не выбран'));
    controls.append(card);
  };
  addControl('dance','game-dance','▶ Танцуем');
  addControl('cue','game-cue','▶ Замри / задание');
  controls.append(button('■ Стоп',stopAudio));
  screen.append(controls,el('p','muted','«Танцуем» играет по кругу. «Замри / задание» сразу переключает музыку на второй трек. После задания нажмите «Танцуем» для нового раунда.'));
  if (!game.dance || !game.cue) screen.append(button('Настроить треки этой игры', () => {
    gameEditorId = game.id;
    navigate('edit',show.id);
  }));
  updatePlayer();
}

function cloneGameTrack(track) {
  return track && {...cloneState(track), id:uniqueId(), assetId:audioKey(track)};
}
function copyHat(hat) {
  return {...hat, pass:cloneGameTrack(hat.pass), clips:hat.clips.map(cloneGameTrack),
    ...(hat.background ? {background:cloneGameTrack(hat.background)} : {})};
}
function renderGamesEditor(show, edit) {
  const panel = el('section','panel game-editor');
  panel.append(el('h2','','Игры'),el('p','muted','У каждой игры свой набор треков. Можно создать несколько «Шляп» и «Кутерьм» и разместить их в нужных разделах.'));
  const add = el('form','row game-add');
  const input = nameInput('Название новой игры','');
  input.placeholder = 'Например, Кутерьма для детей';
  const type = el('select','hat-select');
  type.setAttribute('aria-label','Тип новой игры');
  type.append(new Option('Кутерьма · два трека','cue'), new Option('Шляпа · передача и нарезки','hat'));
  const placement = el('select','hat-select');
  placement.setAttribute('aria-label','Раздел новой игры');
  placement.append(new Option('На главном экране программы',''));
  for (const group of show.groups) placement.append(new Option(group.name,group.id));
  const suggested = show.groups.find(isGames);
  placement.value = performanceRoute.showId === show.id && show.groups.some(group => group.id === performanceRoute.groupId) ?
    performanceRoute.groupId : suggested ? suggested.id : '';
  const submit = button('+ Добавить игру',null,'primary');
  submit.type = 'submit';
  add.append(input,type,placement,submit);
  function insert(item,game) {
    if (extraGames(item).length >= 40) { toast('В программе уже 40 игр'); return false; }
    item.games = [...extraGames(item),game];
  }
  add.onsubmit = async event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return input.focus();
    const id = uniqueId();
    gameEditorId = id;
    const kind = type.value;
    const groupId = placement.value;
    await edit(item => insert(item, {id,name,kind,groupId,
      ...(kind === 'hat' ? {hat:emptyHat()} : {dance:null,cue:null})}));
    const added = byId('game-edit-' + id);
    if (added && added.scrollIntoView) added.scrollIntoView({block:'nearest'});
  };
  panel.append(add);
  const legacy = el('details','game-details');
  legacy.append(el('summary','','Шляпа · исходная игра'));
  const activeId = gameEditorId || (performanceRoute.showId === show.id ?
    performanceRoute.gameId || (performanceRoute.page === 'hat' ? 'legacy' : '') : '');
  legacy.open = activeId === 'legacy';
  legacy.ontoggle = () => { if (legacy.open) gameEditorId = 'legacy'; };
  const duplicate = (game, hat) => async () => {
    const id = uniqueId();
    gameEditorId = id;
    await edit(item => insert(item, game ? {...game,id,name:(game.name + ' (копия)').slice(0,100),
      ...(game.kind === 'hat' ? {hat:copyHat(game.hat)} : {dance:cloneGameTrack(game.dance),cue:cloneGameTrack(game.cue)})} :
      {id,name:'Шляпа (копия)',kind:'hat',groupId:suggested ? suggested.id : '',hat:copyHat(hat)}));
  };
  legacy.append(button('Скопировать «Шляпу»',duplicate(null,hatData(show))));
  renderHatEditor(show,edit,legacy);
  panel.append(legacy);
  for (const game of extraGames(show)) {
    const part = el('details','game-details');
    part.id = 'game-edit-' + game.id;
    part.open = activeId === game.id;
    part.ontoggle = () => { if (part.open) gameEditorId = game.id; };
    part.append(el('summary','',game.name));
    const update = action => edit(item => {
      const currentGame = extraGames(item).find(entry => entry.id === game.id);
      if (!currentGame) return false;
      return action(currentGame);
    });
    rename(part,'Название игры',game.name,name => update(item => item.name = name));
    const folder = el('select','hat-select');
    folder.setAttribute('aria-label','Раздел игры «' + game.name + '»');
    folder.append(new Option('На главном экране программы',''));
    for (const group of show.groups) folder.append(new Option(group.name,group.id));
    folder.value = game.groupId || '';
    folder.onchange = () => update(item => item.groupId = folder.value);
    const label = el('label','game-placement','Раздел: ');
    label.append(folder);
    part.append(label);
    if (game.kind === 'hat') renderHatEditor(show,edit,part,game.id);
    else for (const [key,labelText] of [['dance','Музыка для танцев'],['cue','Трек на остановку / задание']]) {
      const track = game[key];
      part.append(el('h3','',labelText),el('p','muted',track ? track.name : 'Не выбрано'));
      part.append(button(track ? 'Заменить трек' : 'Выбрать трек',
        () => openCatalog(track => update(item => item[key] = assignment(track))),'primary'));
      if (track) part.append(button('Убрать из игры', () => update(item => item[key] = null)));
    }
    const actions = el('div','row game-actions');
    actions.append(button('Скопировать игру',duplicate(game)),button('Удалить игру', () => {
      if (!confirm('Удалить игру «' + game.name + '»? Файлы останутся в фонотеке.')) return;
      gameEditorId = '';
      return edit(item => item.games = extraGames(item).filter(entry => entry.id !== game.id));
    },'danger'));
    part.append(actions);
    panel.append(part);
  }
  screen.append(panel);
}

// Copy a game with new assignment IDs, retaining the shared audio assets.
function importGame(items, sourceId, sourceGameId, targetId, groupId, id) {
  const source = items.find(item => item.id === sourceId);
  const target = items.find(item => item.id === targetId);
  if (!source || !target || source === target || (groupId && !target.groups.some(group => group.id === groupId))) {
    toast('Программа или раздел больше не существует.'); return false;
  }
  if (extraGames(target).length >= 40) { toast('В программе уже 40 игр'); return false; }
  const game = sourceGameId === 'legacy' ? {name:'Шляпа',kind:'hat',hat:hatData(source)} :
    extraGames(source).find(item => item.id === sourceGameId);
  if (!game) { toast('Игра больше не существует.'); return false; }
  const copied = {id,name:game.name,kind:game.kind,groupId};
  if (game.kind === 'hat') {
    copied.hat = copyHat(game.hat);
    // Older hats can reference a playlist assignment in the source program.
    if (!copied.hat.background && game.hat.backgroundId) {
      const background = programTracks(source).find(track => track.id === game.hat.backgroundId);
      if (background) copied.hat.background = cloneGameTrack(background);
    }
    copied.hat.backgroundId = '';
  } else {
    copied.dance = cloneGameTrack(game.dance);
    copied.cue = cloneGameTrack(game.cue);
  }
  target.games = [...extraGames(target),copied];
  return true;
}

function renderGameImport(show) {
  const sources = [];
  for (const other of shows) {
    if (other.id === show.id) continue;
    for (const game of extraGames(other)) sources.push({showId:other.id,gameId:game.id,label:other.name + ' · ' + game.name});
    const hat = hatData(other);
    if (hat.pass || hat.clips.length || hat.background || hat.backgroundId) {
      sources.push({showId:other.id,gameId:'legacy',label:other.name + ' · Шляпа'});
    }
  }
  if (!sources.length) return;
  const panel = el('section','panel game-editor');
  panel.append(el('h2','','Скопировать игру из другой программы'),
    el('p','muted','Оригинал останется на месте. Музыка и настройки будут скопированы без повторной загрузки файлов.'));
  const form = el('form','game-import');
  const source = el('select','hat-select');
  source.setAttribute('aria-label','Игра из другой программы');
  source.append(new Option('Выберите игру',''));
  for (let index = 0; index < sources.length; index++) source.append(new Option(sources[index].label,String(index)));
  source.value = '';
  source.required = true;
  const placement = el('select','hat-select');
  placement.setAttribute('aria-label','Куда скопировать игру');
  placement.append(new Option('На главном экране программы',''));
  for (const group of show.groups) placement.append(new Option(group.name,group.id));
  const suggested = show.groups.find(isGames);
  placement.value = suggested ? suggested.id : '';
  const label = el('label','game-placement','Раздел: ');
  label.append(placement);
  const submit = button('Скопировать игру',null,'primary');
  submit.type = 'submit';
  form.append(source,label,submit);
  form.onsubmit = async event => {
    event.preventDefault();
    if (source.value === '') return source.focus();
    const entry = sources[Number(source.value)];
    if (!entry) return;
    const id = uniqueId();
    gameEditorId = id;
    const saved = await change(items => importGame(items,entry.showId,entry.gameId,show.id,placement.value,id));
    if (saved) {
      const added = byId('game-edit-' + id);
      if (added && added.scrollIntoView) added.scrollIntoView({block:'nearest'});
    }
  };
  panel.append(form);
  screen.append(panel);
}

function startHatBackground(ownerRoute = route) {
  audioMode = '';
  playingGameRoute = undefined;
  const show = shows.find(item => item.id === ownerRoute.showId);
  if (!show) return updatePlayer();
  const game = extraGames(show).find(item => item.id === ownerRoute.gameId);
  if (ownerRoute.gameId && !game) return updatePlayer();
  const hat = hatData(show, game && game.id);
  const background = hat.autoBackground && (hat.background || programTracks(show).find(track => track.id === hat.backgroundId));
  if (background) select(background, (game ? game.name : 'Шляпа') + ' · фон', 'hat-background', ownerRoute);
  else updatePlayer();
}

// Play history belongs to this device and this game, not to the synchronized audio library.
const hatHistory = new Map();

function hatHistoryKey(showId, gameId) {
  return 'animator:hat-played:' + JSON.stringify([showId, gameId || null]);
}

function playedHatClips(key) {
  if (!hatHistory.has(key)) {
    let ids = [];
    try {
      const stored = JSON.parse(window.localStorage.getItem(key));
      if (Array.isArray(stored)) ids = stored.filter(id => typeof id === 'string');
    } catch {}
    hatHistory.set(key, new Set(ids));
  }
  return hatHistory.get(key);
}

function saveHatHistory(key, played) {
  try { window.localStorage.setItem(key, JSON.stringify(Array.from(played))); } catch {}
}

function markHatClip(key, played, track) {
  if (playedHatClips(key) !== played || played.has(audioKey(track))) return false;
  played.add(audioKey(track));
  saveHatHistory(key, played);
  return true;
}

function hatPlayedCount(clips, played) {
  const keys = new Set(clips.map(audioKey));
  let count = 0;
  keys.forEach(key => { if (played.has(key)) count++; });
  return count + '/' + keys.size;
}

function renderHat(show, group, gameId) {
  const game = extraGames(show).find(item => item.id === gameId);
  const title = game ? game.name : 'Шляпа';
  const hat = hatData(show, gameId);
  const historyKey = hatHistoryKey(show.id, gameId);
  const played = playedHatClips(historyKey);
  const headingRow = el('div', 'hat-heading');
  headingRow.append(button((group && group.name) || show.name, () => group ? navigate('tracks', show.id, group.id) : navigate('show', show.id)),
    el('h1', '', title));
  const controls = el('section', 'hat-controls');
  const pass = button('', () => {
    if (!hat.pass) { gameEditorId = gameId || 'legacy'; return navigate('edit', show.id); }
    if (audioMode === 'hat-pass' && current && current.id === hat.pass.id && !audio.paused && !audio.ended) {
      stopAudio();
      return startHatBackground();
    }
    select(hat.pass, title + ' · передача', 'hat-pass');
  }, 'primary hat-pass');
  pass.id = 'hat-pass';
  if (hat.pass) pass.dataset.trackId = hat.pass.id;
  pass.dataset.hasTrack = String(Boolean(hat.pass));
  controls.append(pass);
  if (hat.pass) controls.append(el('div', 'hat-pass-name', hat.pass.name));
  const pending = hat.clips.find(track => track.id === hatNext);
  if (pending) {
    const next = button('▶ Следующая · ' + pending.name, () => {
      hatNext = '';
      select(pending, title + ' · нарезка', 'hat-clip');
      render();
    }, 'primary hat-next');
    next.id = 'hat-next';
    controls.append(next);
  }
  const progress = el('div', 'hat-progress');
  const summary = el('span', 'hat-progress-status');
  summary.setAttribute('role', 'status');
  progress.append(summary, button('Новая игра', () => {
    const currentClipHere = audioMode === 'hat-clip' && current && hat.clips.some(clip => clip.id === current.id);
    if ((played.size || hatNext || currentClipHere) &&
        !confirm('Начать новую игру «' + title + '»? Галочки и выбор следующей нарезки сбросятся. Треки останутся.')) return;
    if (currentClipHere) stopAudio();
    const empty = new Set();
    hatHistory.set(historyKey, empty);
    saveHatHistory(historyKey, empty);
    hatNext = '';
    hatCategory = '';
    toast('Новая игра: все нарезки можно выбрать заново.');
    render();
  }));
  screen.append(headingRow, controls, progress);
  summary.textContent = 'Прозвучало: ' + hatPlayedCount(hat.clips, played);

  if (!hatCategory) {
    const grid = el('div', 'hat-grid');
    for (const [id, label] of Object.entries(hatCategories)) {
      const count = el('small', 'hat-count', hatPlayedCount(hat.clips.filter(track => track.categories.includes(id)), played));
      const categoryButton = button('', () => {
        hatCategory = id;
        render();
        window.scrollTo(0, 0);
      }, 'hat-square');
      categoryButton.append(el('span', '', label), count);
      grid.append(categoryButton);
    }
    screen.append(grid);
  } else {
    const toolbar = el('div', 'hat-category');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Поиск по названию или имени';
    search.setAttribute('aria-label', search.placeholder);
    toolbar.append(button('Все категории', () => {
      hatCategory = '';
      render();
      window.scrollTo(0, 0);
    }), el('h2', '', hatCategories[hatCategory]), search);
    const clips = el('div', 'grid hat-clips');
    function list() {
      const query = search.value.trim().toLowerCase();
      clearContents(clips);
      for (const track of hat.clips) {
        if (!track.categories.includes(hatCategory) || !track.name.toLowerCase().includes(query)) continue;
        const wasPlayed = played.has(audioKey(track));
        const caption = track.id === hatNext ? 'Выбрана следующей' :
          wasPlayed ? 'Уже звучала · выбрать повтор' : 'Выбрать следующей';
        const cue = card('♫', track.name, caption, () => {
          if (played.has(audioKey(track)) && !confirm('«' + track.name + '» уже звучала в этой игре. Выбрать её для повтора?')) return;
          hatNext = track.id;
          hatCategory = '';
          render();
          window.scrollTo(0, 0);
        }, wasPlayed ? '✓' : '+');
        if (wasPlayed) cue.classList.add('hat-played');
        clips.append(cue);
      }
      if (!clips.childElementCount) clips.append(el('p', 'muted', query ? 'Совпадений нет' : 'В этой категории пока нет нарезок'));
    }
    search.oninput = list;
    list();
    screen.append(toolbar, clips);
  }
  updatePlayer();
}

function renderHatEditor(show, edit, panel, gameId) {
  const hat = hatData(show, gameId);
  const targetHat = item => {
    if (gameId) {
      const game = extraGames(item).find(entry => entry.id === gameId);
      return game && game.hat;
    }
    item.hat = hatData(item);
    return item.hat;
  };
  const update = action => edit(item => {
    const target = targetHat(item);
    if (target) return action(target);
    return false;
  });
  panel.append(el('h3', '', 'Трек передачи'));
  if (hat.pass) {
    rename(panel, 'Название трека передачи', hat.pass.name, name => update(item => item.pass.name = name), () => {
      if (confirm('Удалить трек передачи?')) update(item => item.pass = null);
    });
  }
  panel.append(button(hat.pass ? 'Заменить трек передачи' : 'Выбрать трек передачи', () =>
    openCatalog(track => update(item => item.pass = assignment(track))), 'primary'));

  const background = el('select', 'hat-select');
  background.setAttribute('aria-label', 'Фоновая музыка для игры');
  const tracks = programTracks(show);
  const ordered = flatten(show.groups.filter(group => group.id === '0' || group.name.toLowerCase().includes('фон')), group => group.tracks);
  ordered.push(...tracks.filter(track => !ordered.includes(track)));
  background.append(new Option('Выберите фонограмму', ''));
  for (const track of ordered) background.append(new Option(track.name, track.id));
  background.value = tracks.some(track => track.id === hat.backgroundId) ? hat.backgroundId : '';
  const automatic = el('input');
  automatic.type = 'checkbox';
  automatic.checked = hat.autoBackground && Boolean(hat.background || background.value);
  const label = el('label', 'hat-check');
  label.append(automatic, el('span', '', 'Включать фон между раундами'));
  background.onchange = () => update(item => {
    item.backgroundId = background.value;
    delete item.background;
    if (!item.backgroundId) item.autoBackground = false;
  });
  automatic.onchange = () => {
    if (automatic.checked && !hat.background && !background.value) {
      automatic.checked = false;
      background.focus();
      return toast('Сначала выберите фоновую фонограмму');
    }
    update(item => item.autoBackground = automatic.checked);
  };
  panel.append(el('h3', '', 'Автофон'), background, label);
  if (gameId) {
    panel.append(button('Выбрать фон из фонотеки', () => openCatalog(track => update(item => {
      item.background = assignment(track);
      item.backgroundId = '';
    }))));
    if (hat.background) panel.append(el('p','muted','Фон: ' + hat.background.name),
      button('Убрать фон', () => update(item => {
        delete item.background;
        item.backgroundId = '';
        item.autoBackground = false;
      })));
  }
  if (!tracks.length) panel.append(el('p', 'muted', 'Загрузите фонограмму в программу, чтобы выбрать её здесь.'));

  panel.append(el('h3', '', 'Нарезки'));
  const category = el('select', 'hat-select');
  category.setAttribute('aria-label', 'Категория новых нарезок');
  for (const [id, name] of Object.entries(hatCategories)) category.append(new Option(name, id));
  category.value = hatUploadCategory;
  category.onchange = () => hatUploadCategory = category.value;
  panel.append(category, button('Выбрать нарезку', () => {
    const selected = category.value;
    const setClips = (item, tracks) => {
      const byId = new Map(item.clips.map(clip => [audioKey(clip), clip]));
      if (item.clips.length + tracks.filter(track => !byId.has(track.id)).length > 500) {
        toast('В этой игре уже 500 нарезок');
        return false;
      }
      for (const track of tracks) {
        const existing = byId.get(track.id);
        if (existing) {
          if (!existing.categories.includes(selected)) existing.categories.push(selected);
        } else item.clips.push({...assignment(track), categories: [selected]});
      }
    };
    openCatalog(track => update(item => setClips(item, [track])), (next, tracks) => {
      const item = next.find(program => program.id === show.id);
      if (!item) return false;
      const target = targetHat(item);
      return target ? setClips(target, tracks) : false;
    });
  }, 'primary'));

  for (const track of hat.clips) {
    const row = el('div', 'hat-edit-clip');
    rename(row, 'Название нарезки', track.name, name => update(item => {
      item.clips.find(clip => clip.id === track.id).name = name;
    }), () => {
      if (confirm('Удалить нарезку «' + track.name + '»?')) {
        update(item => item.clips = item.clips.filter(clip => clip.id !== track.id));
      }
    });
    const tags = el('div', 'hat-tags');
    for (const [id, name] of Object.entries(hatCategories)) {
      const tag = el('input');
      tag.type = 'checkbox';
      tag.checked = track.categories.includes(id);
      tag.onchange = () => {
        const categories = tag.checked ? [...track.categories, id] : track.categories.filter(value => value !== id);
        if (!categories.length) {
          tag.checked = true;
          return toast('Оставьте хотя бы одну категорию');
        }
        update(item => item.clips.find(clip => clip.id === track.id).categories = categories);
      };
      const tagLabel = el('label', 'hat-check');
      tagLabel.append(tag, el('span', '', name));
      tags.append(tagLabel);
    }
    row.append(tags);
    panel.append(row);
  }
}

function updatePlayer() {
  const active = !audio.paused && !audio.ended;
  const pass = byId('hat-pass');
  const passingHere = active && audioMode === 'hat-pass' && pass && current && pass.dataset.trackId === current.id;
  if (pass) pass.textContent = passingHere ? '■ Стоп, шляпа!' :
    (pass.dataset.hasTrack === 'true' ? '▶ Передаём шляпу' : 'Загрузить трек шляпы');
  const next = byId('hat-next');
  if (next) next.disabled = Boolean(passingHere);
  for (const mode of ['game-dance', 'game-cue']) {
    const control = byId(mode);
    if (control) control.setAttribute('aria-pressed', String(Boolean(active && audioMode === mode && current && control.dataset.trackId === current.id)));
  }
  const play = byId('play');
  play.textContent = active ? 'Ⅱ' : '▶';
  play.setAttribute('aria-label', active ? 'Пауза' : 'Воспроизвести');
  play.disabled = !current;
  byId('stop').disabled = !current;
  for (const item of screen.querySelectorAll('[data-track]')) {
    item.setAttribute('aria-current', item.dataset.track === (current && current.id) ? 'true' : 'false');
    item.lastElementChild.textContent = active && item.dataset.track === (current && current.id) ? 'Ⅱ' : '▶';
  }
}

let musicQueue, mix, transition, tail, fadeTimer, suspendedDjQueue, programBackground, playingGameRoute;
const deckURLs = new WeakMap();
const playAttempts = new WeakMap();
const unavailableAudio = 'Эта фонограмма не сохранена на устройстве. Добавьте файл с устройства.';

function trackSource(track) {
  const id = audioKey(track);
  const entry = (syncState.catalog || []).find(item => item.id === id);
  const file = cachedAudio.get(id) || track.file || (entry && entry.file);
  if (!file) return null;
  if (oldIOSAudio()) {
    const prepared = legacyPrepared.get(id);
    if (prepared && prepared.file === file) return {file,localURL:prepared.url};
  }
  // Old Safari rejects some IndexedDB Blob URLs. Prefer a local, byte-range HTTP response.
  const localURL = oldIOSAudio() && navigator.serviceWorker && navigator.serviceWorker.controller ?
    '/animator/__animator_local_audio/' + encodeURIComponent(id) : '';
  return localURL ? {file,localURL} : {file};
}

function releaseDeck(deck) {
  playAttempts.delete(deck);
  deck.pause();
  deck.removeAttribute('src');
  deck.load();
  if (deckURLs.has(deck)) URL.revokeObjectURL(deckURLs.get(deck));
  deckURLs.delete(deck);
}

function setDeckSource(deck, source) {
  releaseDeck(deck);
  if (source.file && !source.localURL) deckURLs.set(deck, URL.createObjectURL(source.file));
  deck.src = source.localURL || deckURLs.get(deck) || source.url;
}

function applyCurrent(track, group, mode, ownerRoute = route) {
  current = track;
  audioMode = mode;
  playingGameRoute = /^(hat|game)-/.test(mode) ? {page:ownerRoute.page,showId:ownerRoute.showId,gameId:ownerRoute.gameId} : undefined;
  audio.loop = mode === 'hat-background' || mode === 'game-dance' || mode === 'program-background';
  byId('track-name').textContent = track.name;
  byId('track-info').textContent = group;
  updatePlayer();
  updateMusicSession();
}

// Small tracks can also be played from local data if the old WebKit media loader
// cannot read the service-worker response. Never send these bytes to a server.
function legacyDataURL(file) {
  if (!file || file.size > 12 * 1024 * 1024) return Promise.reject(new Error('local_data_too_large'));
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' && /^data:audio\//i.test(reader.result)
      ? resolve(reader.result) : reject(new Error('invalid_audio'));
    reader.onerror = reader.onabort = () => reject(reader.error || new Error('local_audio_read_failed'));
    reader.readAsDataURL(file);
  });
}

function startAudio() {
  const deck = audio;
  const track = current;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch { /* Older browsers use their default audio session. */ }
  if (mix && deck !== standardAudio && mix.context.state !== 'running') mix.context.resume().catch(() => {});
  const origin = playingGameRoute;
  const historyKey = audioMode === 'hat-clip' && origin && origin.page === 'hat'
    ? hatHistoryKey(origin.showId, origin.gameId) : '';
  const played = historyKey && playedHatClips(historyKey);
  const local = Boolean(deckURLs.get(deck) || /\/__animator_local_audio\//.test(deck.src || '') || /^data:audio\//.test(deck.src || ''));
  const attempt = {};
  playAttempts.set(deck, attempt);
  const stillCurrent = () => deck === audio && track === current && playAttempts.get(deck) === attempt;
  const formatError = error => error.name === 'NotSupportedError' || error.name === 'NotReadableError';
  const playOnce = () => Promise.resolve(deck.play());
  const replaceSource = source => {
    const loop = deck.loop;
    setDeckSource(deck,source);
    deck.loop = loop;
    playAttempts.set(deck,attempt);
  };
  return playOnce().catch(async error => {
    if (!local || !stillCurrent() || !oldIOSAudio() || !formatError(error)) throw error;
    if (!/^data:audio\//.test(deck.src || '')) {
      try {
        const source = trackSource(track);
        const data = await legacyDataURL(source && source.file);
        if (!stillCurrent()) return;
        replaceSource({url:data});
        await playOnce();
        if (stillCurrent()) rememberLegacyData(audioKey(track),source.file,data);
        return;
      } catch (dataError) {
        if (!stillCurrent()) return;
        if (dataError.name === 'NotAllowedError' || dataError.name === 'AbortError') throw dataError;
      }
    }
    if (!stillCurrent()) return;
    localPlaybackFailures.add(audioKey(track));
    syncStatus('iPad не открыл локальный файл. Попробуйте MP3 или WAV'); throw error;
  }).then(() => {
    if (stillCurrent() && oldIOSAudio() && (/\/__animator_local_audio\//.test(deck.src || '') || /^data:audio\//.test(deck.src || '') || deckURLs.get(deck))) {
      localPlaybackFailures.delete(audioKey(track));
    }
    if (played && stillCurrent() && audioMode === 'hat-clip' &&
        markHatClip(historyKey, played, track) && route.page === 'hat' && historyKey === hatHistoryKey(route.showId, route.gameId)) render();
  }).catch(error => {
    if (!stillCurrent() || error.name === 'AbortError') return;
    if (error.name === 'NotAllowedError') toast('Нажмите ▶, чтобы продолжить воспроизведение.');
    else if (oldIOSAudio() && !navigator.onLine) toast('Старый iPad не смог открыть локальный аудиофайл.');
    else toast('Не удалось воспроизвести файл. Попробуйте MP3 или WAV.');
  });
}

function gainFor(deck, value) {
  if (!mix || !mix.gains.has(deck)) return;
  const gain = mix.gains.get(deck).gain;
  const now = mix.context.currentTime;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(value,now);
}

function endTail() {
  clearTimeout(fadeTimer);
  if (tail) releaseDeck(tail);
  tail = undefined;
  gainFor(audio,1);
}

function cancelTransition() {
  const waiting = transition;
  transition = undefined;
  if (waiting && waiting.deck !== audio) releaseDeck(waiting.deck);
}

function stopQueue(keepDeck) {
  programBackground = undefined;
  musicQueue = undefined;
  cancelTransition();
  endTail();
  if (mix) for (const deck of mix.decks) if (deck !== audio && deck !== keepDeck) releaseDeck(deck);
}

function makeMix() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  if (mix) return mix;
  let context;
  try {
    context = new Context();
    const master = context.createGain();
    master.gain.value = Number(byId('volume').value);
    master.connect(context.destination);
    const decks = [document.createElement('audio'),document.createElement('audio')];
    const gains = new Map();
    for (const deck of decks) {
      deck.preload = 'auto';
      deck.setAttribute('playsinline','');
      const gain = context.createGain();
      context.createMediaElementSource(deck).connect(gain);
      gain.connect(master);
      gains.set(deck,gain);
      monitorDeck(deck);
    }
    mix = {context,master,decks,gains};
    return mix;
  } catch {
    if (context && context.close) context.close().catch(() => {});
    return null;
  }
}

function select(track, group, mode = '', ownerRoute = route) {
  const source = trackSource(track);
  if (!source) return toast(unavailableAudio);
  suspendedDjQueue = undefined;
  if ((current && current.id) === track.id && !mode && !audioMode && !musicQueue) return toggle();
  stopQueue();
  if (audio !== standardAudio) releaseDeck(audio);
  audio = standardAudio;
  setDeckSource(audio, source);
  applyCurrent(track,group,mode,ownerRoute);
  startAudio();
}

function selectProgramTrack(show, group, track) {
  const prefs = showPlayback(show);
  if (prefs.mode === 'background') {
    if (!trackSource(track)) return toast(unavailableAudio);
    const pending = {track:prefs.background,group:show.name + ' · фон',cue:track.id};
    select(track,group.name);
    if (current && current.id === track.id && !audioMode) programBackground = pending;
    return;
  }
  if (prefs.mode === 'stop') return select(track,group.name);
  if (musicQueue && musicQueue.showId === show.id && current && current.id === track.id && !audio.ended) {
    return toggle();
  }
  const source = trackSource(track);
  if (!source) return toast(unavailableAudio);
  stopQueue();
  const items = flatten(show.groups, section => section.tracks.map(item => ({track:item,group:section.name})));
  const index = items.findIndex(item => item.track.id === track.id);
  if (index < 0) return select(track,group.name);
  suspendedDjQueue = undefined;
  const crossfade = prefs.mode === 'fade' && makeMix();
  if (crossfade && crossfade.context.state !== 'running') crossfade.context.resume().catch(() => {});
  if (audio !== (crossfade ? crossfade.decks[0] : standardAudio)) releaseDeck(audio);
  audio = crossfade ? crossfade.decks[0] : standardAudio;
  musicQueue = {showId:show.id,items,index,fadeSeconds:crossfade ? prefs.fadeSeconds : 0,blocked:false, prepared:null};
  gainFor(audio,1);
  setDeckSource(audio,source);
  applyCurrent(track,group.name,'');
  startAudio();
  prepareNext();
}

function prepareNext() {
  const queue = musicQueue;
  if (!queue || !queue.fadeSeconds || queue.blocked || tail || transition) return;
  const next = queue.items[queue.index + 1];
  if (!next) return;
  const source = trackSource(next.track);
  if (!source) return;
  const deck = mix.decks.find(item => item !== audio);
  gainFor(deck,0);
  setDeckSource(deck,source);
  queue.prepared = {trackId:next.track.id,deck};
}

function advanceAtEnd() {
  const queue = musicQueue;
  if (!queue) return;
  cancelTransition();
  endTail();
  const next = queue.items[queue.index + 1];
  if (!next) { stopQueue(); updateMusicSession(); return; }
  const source = trackSource(next.track);
  if (!source) {
    stopQueue();
    updateMusicSession();
    return toast('Следующая фонограмма недоступна офлайн. Скачайте её заранее.');
  }
  queue.index++;
  if (queue.djCue && queue.index === 1) queue.fadeSeconds = queue.afterFadeSeconds;
  queue.prepared = null;
  setDeckSource(audio,source);
  applyCurrent(next.track,next.group,'');
  startAudio();
  prepareNext();
}

function tryCrossfade() {
  const queue = musicQueue;
  if (!queue || !queue.fadeSeconds || queue.blocked || transition || tail || !queue.prepared ||
      !mix || mix.context.state !== 'running' || audio.paused || audio.ended) return;
  const old = audio;
  const deck = queue.prepared.deck;
  const next = queue.items[queue.index+1];
  if (!next || next.track.id !== queue.prepared.trackId || deck.readyState < 2) return;
  const remaining = old.duration - old.currentTime;
  // Do not swallow tiny sound cues or attempt a late fade after a stalled download.
  const length = Math.min(queue.fadeSeconds, old.duration/2, deck.duration/2);
  const force = queue.djCue && queue.index === 0 && queue.force;
  if (!Number.isFinite(length) || length < .5 || (!force && remaining > length + .05) || remaining < .25) return;
  const attempt = {deck};
  transition = attempt;
  gainFor(deck,0);
  deadline(deck.play(),1800,'autoplay_timeout').then(() => {
    if (transition !== attempt || musicQueue !== queue || audio !== old || old.ended) return;
    transition = undefined;
    queue.index++;
    if (queue.djCue && queue.index === 1) queue.fadeSeconds = queue.afterFadeSeconds;
    queue.prepared = null;
    const time = Math.max(.15,Math.min(length,old.duration-old.currentTime));
    const now = mix.context.currentTime;
    gainFor(old,1);
    gainFor(deck,0);
    mix.gains.get(old).gain.linearRampToValueAtTime(0,now+time);
    mix.gains.get(deck).gain.linearRampToValueAtTime(1,now+time);
    tail = old;
    audio = deck;
    applyCurrent(next.track,next.group,'');
    fadeTimer = setTimeout(() => {
      if (tail !== old) return;
      endTail();
      prepareNext();
    },time*1000+60);
  }).catch(() => {
    if (transition !== attempt) return;
    queue.blocked = true;
    queue.prepared = null;
    cancelTransition(); // Same active element goes to the next track on ended.
  });
}

// HTML audio remains the system player for ordinary tracks and sequential playback.
function setMusicAction(session, name, handler) {
  try { session.setActionHandler(name, handler); } catch { /* Action not supported on this device. */ }
}
function updateMusicSession() {
  const session = navigator.mediaSession;
  if (!session) return;
  const hasTrack = !!current;
  const active = hasTrack && !audio.paused && !audio.ended;
  try { session.playbackState = !hasTrack || audio.ended ? 'none' : active ? 'playing' : 'paused'; } catch {}
  if (hasTrack && typeof MediaMetadata === 'function' && (!session.metadata || session.metadata.title !== current.name)) {
    try { session.metadata = new MediaMetadata({title:current.name,artist:'Пульт аниматора'}); } catch {}
  }
  setMusicAction(session,'play', hasTrack ? () => { if (audio.paused || audio.ended) startAudio(); } : null);
  setMusicAction(session,'pause', hasTrack ? () => { if (!audio.paused && !audio.ended) toggle(); } : null);
  setMusicAction(session,'stop', hasTrack ? stopAudio : null);
  // Never skip performance cues unless sequence playback was selected for this program.
  setMusicAction(session,'nexttrack', musicQueue && musicQueue.index + 1 < musicQueue.items.length ? advanceAtEnd : null);
}

function monitorDeck(deck) {
  for (const event of ['play','pause']) deck.addEventListener(event,() => {
    if (deck === audio) { updatePlayer(); updateMusicSession(); }
  });
  deck.addEventListener('timeupdate',() => {
    if (deck === audio) tryCrossfade();
  });
  deck.addEventListener('canplay',() => {
    if (musicQueue && musicQueue.djCue && musicQueue.force && musicQueue.prepared && musicQueue.prepared.deck === deck) tryCrossfade();
  });
  deck.addEventListener('ended',() => {
    if (deck === tail) { endTail(); prepareNext(); return; }
    if (deck !== audio) return;
    updatePlayer();
    updateMusicSession();
    if (musicQueue) { advanceAtEnd(); updateMusicSession(); }
    else if (playingGameRoute && playingGameRoute.page === 'hat' && (audioMode === 'hat-pass' || audioMode === 'hat-clip')) startHatBackground(playingGameRoute);
    else if (programBackground && !audioMode && current && current.id === programBackground.cue) {
      const background = programBackground;
      programBackground = undefined;
      select(background.track,background.group,'program-background');
    }
  });
}

function toggle() {
  if (!current) return;
  if (audio.paused) startAudio();
  else {
    if (transition && musicQueue) musicQueue.blocked = true;
    cancelTransition();
    endTail();
    audio.pause();
    prepareNext();
  }
}

const effectColors = {red:'Красный', amber:'Янтарный', green:'Зелёный', blue:'Синий', violet:'Фиолетовый', pink:'Розовый'};
const effectSounds = {
  applause:'Аплодисменты', drum:'Барабанная дробь', bells:'Колокольчики', fanfare:'Фанфары',
  kick:'Бочка', snare:'Малый барабан', crash:'Тарелка', scratch:'Скрэтч', laser:'DJ-лазер', impact:'Бум!'
};
const defaultEffects = Object.keys(effectSounds).map((builtin, index) => ({
  id: '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'), builtin,
  name: effectSounds[builtin], color: ['green','amber','blue','violet','red','pink','amber','violet','blue','red'][index]
}));
const recordedEffects = {};
const guestEffectsFallback={upfilter:'laser',downfilter:'scratch',vinylstop:'scratch',vinylreal:'scratch',airhorn:'impact',claproom:'applause',kick909:'kick',kickpunch:'kick'};
let soundPreview;
const decodedEffects = new Map();
const previewId = 'effect-preview';
let effectsContext;
const playingEffects = new Map();
const synthEffects = new Map();

function effectState(id) {
  const running = playingEffects.get(id);
  if (running) return running.active ? 'playing' : 'loading';
  const builtIn = synthEffects.get(id);
  return builtIn ? (builtIn.active ? 'playing' : 'loading') : 'ready';
}

function showPadState(pad) {
  const state = pad.disabled ? 'empty' : effectState(pad.dataset.padId);
  pad.dataset.state = state;
  if (pad.dataset.mode === 'toggle') pad.setAttribute('aria-pressed', String(state === 'playing'));
  const label = pad.querySelector('.effect-status');
  label.textContent = {empty:'Нет звука',ready:'',loading:'Загружается',playing:'▶ Играет'}[state];
}

function updatePadState(id) {
  if (id === previewId && soundPreview) {
    const state = effectState(id);
    soundPreview.textContent = state === 'playing' ? '■ Стоп' : state === 'loading' ? '■ Отмена' : '▶ Слушать';
  }
  for (const pad of document.querySelectorAll('.effect-pad')) {
    if (pad.dataset.padId === id) showPadState(pad);
  }
}

function stopEffect(id) {
  const running = playingEffects.get(id);
  if (running) {
    running.sound.pause();
    running.finish();
    running.sound.removeAttribute('src');
    running.sound.load();
  }
  const synth = synthEffects.get(id);
  if (synth) {
    synthEffects.delete(id);
    if (synth.active) synth.source.stop();
  }
  updatePadState(id);
}

function playEffect(pad) {
  stopEffect(pad.id);
  if (pad.builtin) return playBuiltIn(pad.id,guestEffectsFallback[pad.builtin]||pad.builtin);
  if (!pad.assetId) return;
  const entry = (syncState.catalog || []).find(item => item.id === pad.assetId);
  const file = (entry && entry.file) || cachedAudio.get(pad.assetId);
  if (!file) return toast('Эффект отсутствует на этом устройстве');
  const localUrl = file && URL.createObjectURL(file);
  const sound = new Audio(localUrl);
  sound.setAttribute('playsinline', '');
  const running = {sound, active:false, finish() {
    if (playingEffects.get(pad.id) !== running) return;
    if (localUrl) URL.revokeObjectURL(localUrl);
    playingEffects.delete(pad.id);
    updatePadState(pad.id);
  }};
  playingEffects.set(pad.id, running);
  updatePadState(pad.id);
  sound.addEventListener('playing', () => {
    if (playingEffects.get(pad.id) !== running) return;
    running.active = true;
    updatePadState(pad.id);
  });
  sound.addEventListener('waiting', () => {
    if (playingEffects.get(pad.id) !== running) return;
    running.active = false;
    updatePadState(pad.id);
  });
  sound.addEventListener('ended', running.finish, {once:true});
  sound.addEventListener('error', () => {
    if (playingEffects.get(pad.id) !== running) return;
    running.finish();
    toast('Не удалось воспроизвести эффект');
  }, {once:true});
  sound.play().catch(() => {
    if (playingEffects.get(pad.id) !== running) return;
    running.finish();
    toast('Не удалось воспроизвести эффект');
  });
}

function wirePad(control, pad) {
  const mode = pad.mode || 'toggle';
  control.dataset.mode = mode;
  control.dataset.padId = pad.id;
  if (mode === 'hold') {
    // Pointer capture covers releases outside the pad. Touch events cover
    // older iPad Safari; a touch gesture never generates a second mouse cue.
    let held = false;
    const press = () => { if (!held) { held = true; playEffect(pad); } };
    const release = () => { if (held) { held = false; stopEffect(pad.id); } };
    const isKey = e => e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter';
    if (window.PointerEvent) {
      control.onpointerdown = e => {
        if (e.button !== 0) return;
        e.preventDefault();
        control.setPointerCapture(e.pointerId);
        press();
      };
      control.onpointerup = control.onpointercancel = control.onlostpointercapture = release;
    } else {
      control.addEventListener('touchstart', e => { e.preventDefault(); press(); }, {passive:false});
      control.addEventListener('touchend', release);
      control.addEventListener('touchcancel', release);
      control.onmousedown = e => { if (e.button === 0) press(); };
      control.onmouseup = control.onmouseleave = release;
    }
    control.onkeydown = e => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(); } };
    control.onkeyup = e => { if (isKey(e)) { e.preventDefault(); release(); } };
    control.onblur = release;
  } else {
    control.onclick = () => {
      if (mode === 'toggle' && effectState(pad.id) !== 'ready') stopEffect(pad.id);
      else playEffect(pad);
    };
  }
  showPadState(control);
}


function pickEffectSound(assignSound) {
  const dialog = el('dialog','catalog-dialog effect-picker');
  prepareDialog(dialog);
  dialog.setAttribute('aria-label','Выбрать DJ-звук');
  const close = button('✕', () => dialog.close(), 'outline effect-close');
  close.setAttribute('aria-label','Закрыть список DJ-звуков');
  const header = el('div','mode-actions');
  header.append(close,el('h2','', 'DJ-звуки'));
  dialog.append(header,el('p','muted','Сначала послушайте, затем нажмите «Назначить». Фоновая музыка не остановится.'));
  let currentName;
  function showGroup(label, sounds) {
    dialog.append(el('h3','',label));
    for (const [id,name] of Object.entries(sounds)) {
      const row = el('div','effect-picker-row');
      const audition = button('▶ Слушать', () => {
        if (soundPreview === audition && effectState(previewId) !== 'ready') {
          stopEffect(previewId);
          return;
        }
        stopEffect(previewId);
        soundPreview = audition;
        currentName = name;
        audition.setAttribute('aria-label','Прослушать или остановить: ' + currentName);
        playEffect({id:previewId,builtin:id});
      });
      audition.setAttribute('aria-label','Прослушать или остановить: ' + name);
      const assign = button('Назначить', async () => {
        if (await assignSound(id,name)) dialog.close();
      });
      assign.setAttribute('aria-label','Назначить: ' + name);
      row.append(el('strong','',name),audition,assign);
      dialog.append(row);
    }
  }
  for (const [label,sounds] of Object.entries(recordedEffects)) showGroup(label,sounds);
  showGroup('Первый набор',effectSounds);
  dialog.addEventListener('close', () => {
    stopEffect(previewId);
    soundPreview = undefined;
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
}

function playBuiltIn(id, sound) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return toast('Этот браузер не воспроизводит встроенные эффекты');
  if (!effectsContext) effectsContext = new AudioContext();
  const context = effectsContext;

  const lengths = {applause: 1.8, drum: 1.1, bells: 1.65, fanfare: 1.3,
    kick:.38, snare:.28, crash:1.55, scratch:.72, laser:.54, impact:1.18};
  const duration = lengths[sound];
  const source = context.createBufferSource();
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  const seed = source => Math.sin(source * 12.9898) * 43758.5453;
  const random = i => seed(i) - Math.floor(seed(i));
  for (let i=0; i<samples.length; i++) {
    const t = i/context.sampleRate;
    let wave;
    if (sound === 'applause') {
      let clicks = 0;
      for (let row=0; row<6; row++) {
        const u = (t*(8+row*.67) + row*.181) % 1;
        clicks += Math.exp(-u*(20+row*2));
      }
      wave = (random(i)*2-1)*clicks*.39;
    } else if (sound === 'drum') {
      const rate = (t*18 + t*t*12) % 1;
      wave = ((random(i)*2-1)*.52 + Math.sin(t*2*Math.PI*138)*.25)*Math.exp(-rate*3.1);
    } else if (sound === 'bells') {
      wave = [784,1046,1318,1568].reduce((sum, hz, n) => {
        const u = t-n*.14;
        return u < 0 ? sum : sum + Math.exp(-u*5)*(Math.sin(u*2*Math.PI*hz)+.22*Math.sin(u*2*Math.PI*hz*2.7))*.26;
      },0);
    } else if (sound === 'kick') {
      wave = Math.sin(2*Math.PI*(46*t + 1.95*(1-Math.exp(-t*48))))*Math.exp(-t*11);
    } else if (sound === 'snare') {
      const grit = random(i)*2-1;
      wave = grit*Math.exp(-t*16)*.76 + Math.sin(2*Math.PI*t*184)*Math.exp(-t*29)*.32;
    } else if (sound === 'crash') {
      const bright = random(i) - random(i-1);
      const shimmer = [2237,3283,4339,5393].reduce((sum,hz) => sum + Math.sin(2*Math.PI*t*hz),0);
      wave = (bright*.66 + shimmer*.072)*Math.exp(-t*3.1);
    } else if (sound === 'scratch') {
      const motion = .45 + .55*Math.sin(t*2*Math.PI*3.6)**2;
      wave = (.39*Math.sin(2*Math.PI*(330*t+9*Math.sin(t*2*Math.PI*3.6))) + .41*(random(i)*2-1))*motion*Math.exp(-t*1.1);
    } else if (sound === 'laser') {
      const phase = 2*Math.PI*(110*t + 86*(1-Math.exp(-t*15)));
      wave = (Math.sin(phase)+.28*Math.sin(phase*2))*Math.exp(-t*4);
    } else if (sound === 'impact') {
      wave = .72*Math.sin(2*Math.PI*(39*t+2.7*(1-Math.exp(-t*24))))*Math.exp(-t*3.5) +
        .37*(random(i)*2-1)*Math.exp(-t*7);
    } else {
      const notes = [523.25,659.25,783.99,1046.5];
      const n = Math.min(3, Math.floor(t/.2));
      const u = t-n*.2, a = t*2*Math.PI*notes[n];
      wave = (Math.sin(a)+.21*Math.sin(a*2)+.13*Math.sin(a*3))*.45*Math.min(1,u*75)*Math.exp(-u*1.1);
    }
    samples[i] = Math.max(-1,Math.min(1,wave))*.62*Math.min(1,t*125,(duration-t)*7);
  }
  source.buffer = buffer;
  source.connect(context.destination);
  const playing = {source, active:false};
  synthEffects.set(id, playing);
  updatePadState(id);
  source.onended = () => {
    if (synthEffects.get(id) !== playing) return;
    synthEffects.delete(id);
    updatePadState(id);
  };
  const start = () => {
    if (synthEffects.get(id) !== playing) return;
    source.start();
    playing.active = true;
    updatePadState(id);
  };
  if (context.state === 'running') start();
  else context.resume().then(start).catch(() => {
    if (synthEffects.get(id) !== playing) return;
    synthEffects.delete(id);
    updatePadState(id);
    toast('Не удалось включить звук. Попробуйте ещё раз.');
  });
}

function effectLayout(wide) {
  const options = wide ? [6,8,10,12,14,16,18,20,24] : [4,6,8,10,12,14,16,18,20];
  const previousKey = 'velar-animator-guest-effect-count-' + (wide ? 'wide' : 'phone');
  const key = wide ? previousKey : previousKey + '-v2';
  let saved;
  try {
    const current = window.localStorage.getItem(key);
    const previous = !wide && Number(window.localStorage.getItem(previousKey));
    saved = current == null && !wide ? (previous === 10 ? 12 : previous) : Number(current);
  } catch {}
  return {options, key, count:options.includes(saved) ? saved : wide ? 16 : 12};
}

// Keep every pad the same size, preferring the largest squares that fit.
function effectGeometry(count, width, height, gap = 8, occupied = count) {
  let best = {columns: 2, side: 0};
  for (let columns = 2; columns <= Math.min(count, 10); columns++) {
    if (occupied % 2 && occupied % columns === 0) continue;
    const rows = Math.ceil(count / columns);
    const side = Math.floor(Math.min((width - gap * (columns - 1)) / columns,
      (height - gap * (rows - 1)) / rows));
    if (side > best.side || (side === best.side && count % columns === 0 && count % best.columns !== 0)) {
      best = {columns, side};
    }
  }
  const tailSpan = occupied % 2 ? best.columns - (occupied - 1) % best.columns : 1;
  return {columns:best.columns, side:Math.max(44, best.side), tailSpan};
}

function effectPage(pads, count, requested) {
  const pages = Math.max(1, Math.ceil(pads.length / count));
  const index = Math.max(0, Math.min(requested, pages - 1));
  return {index, pages, pads:pads.slice(index * count, (index + 1) * count)};
}

function moveEffectPad(pads, source, target) {
  const from = pads.findIndex(pad => pad.id === source);
  const to = pads.findIndex(pad => pad.id === target);
  if (from < 0 || to < 0 || from === to) return false;
  pads.splice(to, 0, pads.splice(from, 1)[0]);
  return true;
}

function djGains(percent) {
  const b = Math.max(0, Math.min(1, Number(percent) / 100 || 0));
  return [1 - b, b];
}

function djQueueIndex(queue, track) {
  if (!queue || !track) return -1;
  const exact = queue.items.findIndex(item => item.track.id === track.id);
  if (exact >= 0) return exact;
  const matching = queue.items.map((item,index) => audioKey(item.track) === audioKey(track) ? index : -1)
    .filter(index => index >= 0);
  return matching.length === 1 ? matching[0] : -1;
}

function djSeekDeck(target, other, position, locked = false) {
  // A stale deck assignment or a crossfade in progress must not scrub the live track.
  if (locked || !target || target === other || target.readyState < 1 ||
      !Number.isFinite(target.duration) || target.duration <= 0 ||
      !Number.isFinite(position)) return false;
  try {
    target.currentTime = Math.max(0, Math.min(target.duration, position));
    return true;
  } catch { return false; }
}

function createDjPanel() {
  const panel = el('div','dj-panel');
  const status = el('p','muted');
  status.setAttribute('role','status');
  const grid = el('div','dj-decks');
  let armed = false, preparing = false, closed = false, bDeck, bTrack;
  let aDeck, fader = 0, invalidate = () => {};
  const library = () => catalogTracks(shows,syncState.catalog || []);
  const filterBar = el('div','dj-library-filters');
  const program = shows.find(show => show.id === route.showId) ||
    shows.find(show => musicQueue && show.id === musicQueue.showId);
  const scope = el('select','hat-select');
  scope.setAttribute('aria-label','Источник треков для дек');
  if (program) scope.append(new Option('Из этой программы','program'));
  scope.append(new Option('Вся библиотека','all'));
  const tagFilter = el('select','hat-select');
  tagFilter.setAttribute('aria-label','Метка треков для дек');
  const search = el('input','hat-select');
  search.type = 'search';
  search.placeholder = 'Найти трек или метку';
  search.setAttribute('aria-label',search.placeholder);
  const pickers = [];
  const count = el('p','muted');
  filterBar.append(scope,tagFilter,search,count);
  function refreshPickers() {
    const all = library();
    const index = trackTagIndex(shows,all,syncState.effects);
    fillTagSelect(tagFilter,index.available);
    const found = taggedTracks(all,index,{query:search.value,tag:tagFilter.value,
      showId:scope.value === 'program' && program ? program.id : undefined});
    for (const picker of pickers) {
      clearContents(picker);
      picker.append(new Option(found.length ? 'Выбрать трек…' : 'Нет подходящих треков',''));
      for (const track of found) picker.append(new Option(track.name,track.id));
    }
    count.textContent = 'Треков в списке: ' + found.length;
  }
  scope.onchange = tagFilter.onchange = search.oninput = refreshPickers;
  const time = seconds => {
    const n = Math.floor(seconds || 0);
    return Math.floor(n / 60) + ':' + ('0' + n % 60).slice(-2);
  };
  function setBlend() {
    if (!armed) return;
    const [a,b] = djGains(fader);
    gainFor(aDeck,a);
    gainFor(bDeck,b);
  }
  function useDeckB() {
    const aPlaying = !aDeck.paused && !aDeck.ended;
    const bPlaying = bTrack && !bDeck.paused && !bDeck.ended;
    return !!(bPlaying && (!aPlaying || fader > 50));
  }
  function stopManual(keepB = armed && useDeckB()) {
    invalidate();
    if (!armed) return;
    if (keepB) {
      audio = bDeck;
      applyCurrent(bTrack,'DJ-пульт','');
      releaseDeck(aDeck);
    } else {
      releaseDeck(bDeck);
    }
    armed = false;
    gainFor(audio,1);
    updatePlayer();
    updateMusicSession();
  }
  function restoreAuto() {
    if (!suspendedDjQueue) return;
    const keepB = armed && useDeckB();
    const index = djQueueIndex(suspendedDjQueue,keepB ? bTrack : current);
    if (index < 0) {
      status.textContent = 'Сейчас играет трек вне исходного плейлиста. Выведите в звук трек из этой программы, затем верните автопереходы.';
      return;
    }
    const queue = suspendedDjQueue;
    if (armed) stopManual(keepB);
    else stopQueue();
    if (keepB) bTrack = undefined;
    fader = 0;
    blend.value = 0;
    suspendedDjQueue = undefined;
    musicQueue = {...queue,index,blocked:false,prepared:null};
    prepareNext();
    updateMusicSession();
    status.textContent = index + 1 < queue.items.length
      ? 'Автопереходы возвращены. Текущий трек продолжает играть с того же места.'
      : 'Автопереходы возвращены. Это последний трек программы.';
    if (audio.ended) advanceAtEnd();
    update();
  }
  function arm(onReady, onFallback) {
    if (armed || preparing || !current) return;
    const runningMix = makeMix();
    if (!runningMix) {
      status.textContent = 'Для сведения нужен браузер с поддержкой Web Audio.';
      if (onFallback) onFallback();
      return;
    }
    const sourceDeck = audio, sourceTrack = current;
    const source = trackSource(sourceTrack);
    if (!source && sourceDeck === standardAudio) {
      if (onFallback) onFallback();
      return;
    }
    const wasPlaying = !sourceDeck.paused && !sourceDeck.ended;
    preparing = true;
    const resumed = runningMix.context.resume();
    function finish(target) {
      if (closed || sourceDeck !== audio || sourceTrack !== current) throw new Error('track_changed');
      if (runningMix.context.state !== 'running') throw new Error('context_suspended');
      if (musicQueue && !musicQueue.djCue) suspendedDjQueue = musicQueue;
      stopQueue(target);
      aDeck = target;
      if (target !== sourceDeck) {
        audio = target;
        applyCurrent(sourceTrack,byId('track-info').textContent,'');
        releaseDeck(sourceDeck);
      }
      bDeck = runningMix.decks.find(deck => deck !== target);
      armed = true;
      const standby = bTrack && trackSource(bTrack);
      if (standby) setDeckSource(bDeck,standby);
      setBlend();
      preparing = false;
      status.textContent = 'Ручное сведение включено. Автопереходы остановлены.';
      if (onReady) onReady();
      update();
    }
    if (sourceDeck !== standardAudio) {
      resumed.then(() => finish(sourceDeck)).catch(() => fail());
      return;
    }
    const target = runningMix.decks[0];
    let abort;
    const failed = new Promise((_,reject) => { abort = reject; });
    const align = () => {
      const position = sourceDeck.currentTime || 0;
      if (Number.isFinite(target.duration)) target.currentTime = Math.min(position,Math.max(0,target.duration - .01));
    };
    function fail() {
      preparing = false;
      if (!closed) {
        status.textContent = 'Не удалось включить сведение. Трек остался в обычном плеере.';
        if (onFallback && sourceDeck === audio && sourceTrack === current) onFallback();
      }
      update();
    }
    function detach() {
      target.removeEventListener('loadedmetadata',align);
      target.removeEventListener('error',abort);
      invalidate = () => {};
    }
    invalidate = () => abort(new Error('cancelled'));
    setDeckSource(target,source);
    gainFor(target,0);
    target.addEventListener('loadedmetadata',align);
    target.addEventListener('error',abort);
    // Keep the original deck playing until the silent replacement actually starts.
    const ready = wasPlaying ? target.play() : Promise.resolve();
    status.textContent = 'Подключаем деку…';
    update();
    deadline(Promise.race([Promise.all([resumed,ready]),failed]),3500,'dj_timeout').then(() => {
      if (target.readyState >= 1) align();
      finish(target);
      detach();
    }).catch(() => {
      detach();
      if (target !== audio) releaseDeck(target);
      fail();
    });
  }
  let queuedB;
  function scheduleB(force) {
    if (!bTrack || preparing) return;
    const target = bTrack;
    if (!trackSource(target)) return toast(unavailableAudio);
    if (!current || audio.paused || audio.ended) {
      if (!force) return;
      select(target,'DJ-пульт');
      bTrack = undefined;
      status.textContent = 'Трек B запущен.';
      update();
      return;
    }
    const existing = musicQueue;
    if (existing && existing.djCue && existing.index === 0 && existing.items[1].track.id === target.id) {
      if (force) {
        existing.force = true;
        status.textContent = 'Переходим на B плавно, как только трек готов.';
        if (!existing.fadeSeconds) advanceAtEnd();
        else tryCrossfade();
        update();
      }
      return;
    }
    const program = shows.find(show => show.id === ((existing && existing.showId) || route.showId));
    const seconds = showPlayback(program || {}).fadeSeconds;
    function install(canBlend) {
      if (closed || !current) return;
      const original = suspendedDjQueue || (existing && !existing.djCue ? existing : null);
      const a = {track:current,group:byId('track-info').textContent};
      if (armed) stopManual(false);
      else {
        if (existing && !existing.djCue) suspendedDjQueue = existing;
        stopQueue();
      }
      audio.loop = false;
      const bIndex = djQueueIndex(original,target);
      const remainder = bIndex < 0 ? [] : original.items.slice(bIndex + 1);
      const bEntry = bIndex < 0 ? {track:target,group:'DJ-пульт'} : original.items[bIndex];
      musicQueue = {showId:program ? program.id : route.showId, items:[a,bEntry,...remainder],index:0,
        fadeSeconds:canBlend ? seconds : 0,afterFadeSeconds:canBlend && original ? original.fadeSeconds : 0,
        blocked:false,prepared:null,djCue:true,force};
      queuedB = {queue:musicQueue,track:target,reported:false};
      prepareNext();
      updateMusicSession();
      if (force && !canBlend) advanceAtEnd();
      else if (force) tryCrossfade();
      status.textContent = canBlend
        ? (force ? 'Переходим на B плавно, как только трек готов.' : 'Трек B начнётся в конце A. Плавный переход: ' + seconds + ' сек.')
        : (force ? 'Трек B запущен без наложения.' : 'Трек B начнётся после A, без наложения.');
      update();
    }
    const canBlend = mix && mix.gains.has(audio) && mix.context.state === 'running';
    if (canBlend) install(true);
    else arm(() => install(true), () => install(false));
  }
  function deckView(name, secondary) {
    const box = el('section','dj-deck dj-' + name.toLowerCase());
    const title = el('strong','dj-title');
    const state = el('span','dj-state');
    const seek = el('input','dj-seek');
    seek.type = 'range'; seek.min = 0; seek.step = .1;
    seek.setAttribute('aria-label','Позиция деки ' + name);
    const clock = el('div','dj-clock');
    const rewind = () => scrub(0);
    const cue = button('В начало',rewind);
    cue.setAttribute('aria-label','В начало · дека ' + name);
    const play = button('Пуск',() => {
      if (secondary && !armed) return scheduleB(true);
      const deck = getDeck();
      if (!deck || preparing) return;
      if (!secondary) return toggle();
      if (!deck.paused && !deck.ended) deck.pause();
      else {
        mix.context.resume().catch(() => {});
        deck.play().catch(() => {status.textContent='Не удалось запустить деку B. Проверьте файл.';});
      }
      update();
    },'primary');
    const picker = el('select','hat-select dj-picker');
    picker.setAttribute('aria-label','Выбрать трек для деки ' + name);
    pickers.push(picker);
    function getDeck() {return secondary ? (armed ? bDeck : undefined) : (armed ? aDeck : audio);}
    function getTrack() {return secondary ? bTrack : current;}
    function scrub(position) {
      const other = armed ? (secondary ? aDeck : bDeck) : null;
      if (djSeekDeck(getDeck(),other,position,preparing || (!armed && Boolean(transition || tail)))) update();
    }
    picker.onchange = () => {
      const track = library().find(item => item.id === picker.value);
      picker.value = '';
      if (!track || preparing) return;
      const source = trackSource(track);
      if (!source) return toast(unavailableAudio);
      if (!armed) {
        if (secondary) {
          bTrack = track;
          status.textContent = 'Трек B выбран. Пуск начнёт переход сразу; «Авто: B в конце A» дождётся конца текущего трека.';
          if (musicQueue && !audio.paused && !audio.ended) return scheduleB(false);
        } else select(track,'DJ-пульт');
      } else {
        const deck = getDeck();
        setDeckSource(deck,source);
        deck.loop = false;
        if (secondary) bTrack = track;
        else applyCurrent(track,'DJ-пульт','');
        setBlend();
      }
      update();
    };
    seek.oninput = () => scrub(Number(seek.value));
    box.append(el('div','dj-label','ДЕКА '+name),title,state,picker,clock,seek,play,cue);
    grid.append(box);
    return () => {
      const deck = getDeck(), track = getTrack();
      const playing = deck && !deck.paused && !deck.ended;
      const duration = deck && Number.isFinite(deck.duration) ? deck.duration : 0;
      const position = deck ? deck.currentTime : 0;
      const audible = !armed || (secondary ? fader > 0 : fader < 100);
      box.dataset.playing = String(!!playing);
      const nextState = playing ? (audible ? 'Играет' : 'Играет без звука')
        : track ? (secondary && !armed ? 'Выбран' : 'На паузе') : 'Пусто';
      if (state.textContent !== nextState) state.textContent = nextState;
      if (title.textContent !== (track ? track.name : 'Нет трека')) title.textContent = track ? track.name : 'Нет трека';
      const nextClock = time(position) + ' / ' + time(duration);
      if (clock.textContent !== nextClock) clock.textContent = nextClock;
      seek.max = duration || 1;
      if (document.activeElement !== seek) seek.value = position || 0;
      seek.disabled = cue.disabled = !duration || preparing || (!armed && Boolean(transition || tail));
      play.disabled = !track || preparing;
      const playLabel = playing ? 'Пауза' : 'Пуск';
      if (play.textContent !== playLabel) play.textContent = playLabel;
      play.setAttribute('aria-label',playLabel + ' · дека ' + name);
      picker.disabled = preparing;
    };
  }
  const updateA = deckView('A',false), updateB = deckView('B',true);
  const modeRow = el('div','dj-mode');
  const modeLabel = el('strong','dj-mode-label');
  const modeButton = button('Включить ручное сведение',() => {
    if (!armed) return arm();
    if (suspendedDjQueue && djQueueIndex(suspendedDjQueue,useDeckB() ? bTrack : current) >= 0) return restoreAuto();
    stopManual();
    fader = 0;
    blend.value = 0;
    status.textContent = suspendedDjQueue
      ? 'Автосведение включено. Исходная очередь на паузе: текущий трек не из неё.'
      : 'Автосведение включено. Выберите трек на B для перехода.';
    update();
  },'primary');
  modeRow.append(modeLabel,modeButton);
  const cueButton = button('Авто: B в конце A',() => scheduleB(false),'primary');
  const autoButton = button('Вернуть автопереходы',restoreAuto,'primary');
  const mixer = el('div','dj-mixer');
  const blend = el('input','dj-blend');
  blend.type='range'; blend.min=0; blend.max=100; blend.step=1; blend.value=0;
  blend.setAttribute('aria-label','Сведение между деками A и B');
  blend.oninput = () => {fader = Number(blend.value); setBlend(); update();};
  const slider = el('div','dj-sliders');
  slider.append(el('span','','A'),blend,el('span','','B'));
  const level = el('p','muted');
  mixer.append(el('strong','','Кроссфейдер'),slider,level);
  panel.append(modeRow,status,filterBar,grid,cueButton,autoButton,mixer,el('p','muted','Сведение работает при открытом экране. При закрытии окна остаётся более громкая играющая дека.'));
  status.textContent = 'В авторежиме «Пуск» на B сразу переводит звук на выбранный трек. Ручное сведение оставляет управление ползунком.';
  function update() {
    if (queuedB && queuedB.queue.index > 0) {
      if (bTrack === queuedB.track) bTrack = undefined;
      queuedB = undefined;
      status.textContent = 'Переход на B выполнен. Теперь эта песня на основной деке, B свободна.';
    } else if (queuedB && musicQueue !== queuedB.queue && !preparing) {
      queuedB = undefined;
    } else if (queuedB && queuedB.queue.blocked && !queuedB.reported) {
      queuedB.reported = true;
      status.textContent = 'Браузер не разрешил наложение. Трек B начнётся после окончания A.';
    }
    updateA(); updateB();
    cueButton.hidden = armed;
    cueButton.disabled = !bTrack || !current || audio.paused || audio.ended || preparing;
    const mode = armed ? 'Режим: ручное сведение' : 'Режим: автосведение';
    const action = armed ? 'Переключиться на авто' : 'Переключиться на ручное';
    if (modeLabel.textContent !== mode) modeLabel.textContent = mode;
    if (modeButton.textContent !== action) modeButton.textContent = action;
    modeButton.disabled = preparing || (!armed && !current);
    autoButton.hidden = armed || !suspendedDjQueue || Boolean(musicQueue && !musicQueue.djCue);
    autoButton.disabled = preparing;
    blend.disabled = !armed;
    const mixLabel = 'A ' + (100-fader) + '%  ·  B ' + fader + '%';
    if (level.textContent !== mixLabel) level.textContent = mixLabel;
  }
  let timer;
  return {panel,show(){refreshPickers();update();if (!timer) timer=setInterval(update,250);},
    hide(){clearInterval(timer); timer=undefined;},
    close(){closed=true;this.hide();stopManual();}};
}

function openEffects(initialView) {
  const dialog = el('dialog', 'catalog-dialog effect-console');
  prepareDialog(dialog);
  dialog.setAttribute('aria-label', 'Эффекты и DJ-пульт');
  let tabName = initialView === 'dj' ? 'dj' : 'effects', dj;
  let editing = false, sorting = false, selected = null, page = 0, selectedCount;
  let stopDrag = function () {}, fitCurrent = function () {};
  const viewportSize = window.visualViewport;
  const resize = () => fitCurrent();
  const device = window.screen;
  const wide = window.innerWidth >= 600 && (!device || Math.min(device.width, device.height) >= 600);
  const layout = effectLayout(wide);
  selectedCount = layout.count;
  function edit(id, action) {
    return change((_, __, pads) => {
      const index = pads.findIndex(pad => pad.id === id);
      return index < 0 ? false : action(pads[index], pads, index);
    }, false);
  }
  function draw() {
    if (!dialog.open) return;
    stopDrag();
    clearContents(dialog);
    const pads = syncState.effects || defaultEffects;
    const visible = effectPage(pads, selectedCount, page);
    page = visible.index;
    const header = el('header', 'effect-header');
    const switchView = (label, value) => {
      const control = button(label, () => {
        tabName = value;
        draw();
        const activeTab = dialog.querySelector('.dj-tabs button[aria-pressed="true"]');
        if (activeTab && activeTab.focus) activeTab.focus();
      }, 'outline effect-control dj-tab');
      control.setAttribute('aria-pressed',String(tabName === value));
      return control;
    };
    const tabs = el('nav','dj-tabs');
    tabs.setAttribute('aria-label','Пульты');
    tabs.append(switchView('Эффекты','effects'),switchView('DJ-пульт','dj'));
    function icon(symbol, label, action) {
      const control = button(symbol, action, 'outline effect-control');
      control.setAttribute('aria-label', label);
      control.title = label;
      return control;
    }
    const finish = () => {editing = false; sorting = false; selected = null; draw();};
    const heading = el('h2');
    const back = button('‹ Пульт эффектов', () => dialog.close(), 'effect-back');
    back.setAttribute('aria-label', 'Закрыть пульт эффектов');
    heading.append(back);
    header.append(heading,tabs);
    if (tabName === 'dj') {
      back.textContent = '‹ Закрыть';
      if (!dj) dj = createDjPanel();
      dialog.append(header,dj.panel);
      dj.show();
      fitCurrent = function () {};
      return;
    }
    if (dj) dj.hide();
    header.append(
      icon(editing || sorting ? '✓' : '⚙', editing || sorting ? 'Готово' : 'Настроить кнопки', () => {
        if (editing || sorting) return finish();
        editing = true; draw();
      }));
    dialog.append(header);
    if (sorting) dialog.append(el('p','muted',
      'Удерживайте и перетащите. Для переноса на другой экран подведите к краю или выберите кнопку, перелистните и нажмите на нужное место.'));
    if (editing) {
      const tools = el('div', 'mode-actions');
      tools.append(button('Порядок кнопок', () => { editing = false; sorting = true; selected = null; draw(); }),
        button('Стоп эффектов', () => {
          for (const id of new Set([...playingEffects.keys(), ...synthEffects.keys()])) stopEffect(id);
        }));
      dialog.append(tools);
      const row = el('label', 'effect-display');
      const count = el('select', 'hat-select');
      count.setAttribute('aria-label', 'Кнопок на одном экране');
      for (const value of layout.options) count.append(new Option(String(value), String(value)));
      count.value = String(selectedCount);
      count.onchange = () => {
        selectedCount = Number(count.value);
        try { window.localStorage.setItem(layout.key, count.value); } catch {}
        page = 0;
        draw();
        const select = dialog.querySelector('.effect-display select');
        if (select) select.focus();
      };
      row.append(el('span','', 'Кнопок на одном экране · только на этом устройстве'),count);
      dialog.append(row);
    }
    const viewport = el('div','effect-pages');
    viewport.setAttribute('aria-label','Наборы звуковых эффектов');
    if (sorting) viewport.classList.add('effect-sorting');
    let gesture = null, ignoreClick = false, edgeTimer = null, edgeSide = 0;
    const go = index => {
      page = Math.max(0, Math.min(visible.pages - 1, index));
      viewport.scrollLeft = page * viewport.clientWidth;
    };
    function paintSelection() {
      for (const pad of viewport.querySelectorAll('[data-sort-id]')) {
        pad.setAttribute('aria-pressed', String(pad.dataset.sortId === selected));
      }
    }
    function clearEdge() {
      clearTimeout(edgeTimer);
      edgeTimer = null;
      edgeSide = 0;
    }
    stopDrag = () => { if (gesture) clearTimeout(gesture.timer); gesture = null; clearEdge(); };
    async function place(target) {
      if (!selected || target === selected) return;
      const source = selected;
      selected = null;
      paintSelection();
      if (await change((_, __, list) => moveEffectPad(list, source, target), false)) {
        const updated = syncState.effects || defaultEffects;
        const index = updated.findIndex(pad => pad.id === source);
        if (index >= 0) page = Math.floor(index / selectedCount);
        draw();
      }
    }
    function dragStart(sound, id, point, pointerId) {
      if (gesture) return;
      ignoreClick = false;
      gesture = {x:point.clientX, y:point.clientY, id, pointerId, active:false};
      gesture.timer = setTimeout(() => {
        if (!gesture) return;
        gesture.active = true;
        selected = id;
        paintSelection();
        if (pointerId != null && sound.setPointerCapture) {
          try { sound.setPointerCapture(pointerId); } catch {}
        }
      }, 350);
    }
    function dragMove(point) {
      if (!gesture) return;
      if (!gesture.active) {
        if (Math.abs(point.clientX - gesture.x) + Math.abs(point.clientY - gesture.y) > 10) stopDrag();
        return;
      }
      const rect = viewport.getBoundingClientRect();
      const direction = point.clientX < rect.left + 22 && page > 0 ? -1 :
        point.clientX > rect.right - 22 && page < visible.pages - 1 ? 1 : 0;
      if (direction === edgeSide) return;
      clearEdge();
      if (direction) {
        edgeSide = direction;
        edgeTimer = setTimeout(() => {edgeTimer = null; go(page + direction);}, 440);
      }
    }
    function dragEnd(point, cancelled) {
      if (!gesture) return;
      const active = gesture.active;
      stopDrag();
      if (!active) return;
      ignoreClick = true;
      if (cancelled) { selected = null; paintSelection(); return; }
      const under = document.elementFromPoint(point.clientX, point.clientY);
      const target = under && under.closest('[data-sort-id]');
      if (target && viewport.contains(target)) place(target.dataset.sortId);
    }
    const grids = [];
    for (let group = 0; group < visible.pages; group++) {
      const grid = el('div','effect-grid');
      grid.dataset.size = selectedCount <= 6 ? 'large' : selectedCount >= 14 ? 'dense' : 'normal';
      grid.setAttribute('aria-label','Набор ' + (group + 1));
      const groupPads = effectPage(pads, selectedCount, group).pads;
      grids.push({grid, occupied:groupPads.length});
      for (const pad of groupPads) {
      const cell = el('div','effect-cell');
      const sound = button('', null,'effect-pad');
      sound.append(el('span','effect-name',pad.name), el('small','effect-status'));
      sound.dataset.color = pad.color;
      if (sorting) {
        sound.dataset.sortId = pad.id;
        sound.setAttribute('aria-label', pad.name);
        sound.onclick = () => {
          if (ignoreClick) { ignoreClick = false; return; }
          if (selected && selected !== pad.id) return place(pad.id);
          selected = selected === pad.id ? null : pad.id;
          paintSelection();
        };
        sound.oncontextmenu = event => event.preventDefault();
        if (window.PointerEvent) {
          sound.onpointerdown = event => { if (event.button === 0) dragStart(sound, pad.id, event, event.pointerId); };
          sound.onpointermove = event => dragMove(event);
          sound.onpointerup = event => dragEnd(event, false);
          sound.onpointercancel = event => dragEnd(event, true);
          sound.onlostpointercapture = event => dragEnd(event, true);
        } else {
          sound.addEventListener('touchstart', event => {
            if (event.touches.length === 1) dragStart(sound, pad.id, event.touches[0], null);
          }, {passive:true});
          sound.addEventListener('touchmove', event => {
            if (gesture && gesture.active && event.cancelable) event.preventDefault();
            if (event.touches.length === 1) dragMove(event.touches[0]);
          }, {passive:false});
          sound.addEventListener('touchend', event => dragEnd(event.changedTouches[0], false));
          sound.addEventListener('touchcancel', event => dragEnd(event.changedTouches[0], true));
        }
      } else {
        sound.disabled = !pad.assetId && !pad.builtin;
        wirePad(sound, pad);
      }
      cell.append(sound);
      if (editing) {
        const colors = el('select', 'hat-select');
        colors.setAttribute('aria-label','Цвет: ' + pad.name);
        for (const [value,name] of Object.entries(effectColors)) colors.append(new Option(name,value));
        colors.value = pad.color;
        colors.onchange = () => edit(pad.id, item => {item.color = colors.value;});
        const mode = el('select', 'hat-select');
        mode.setAttribute('aria-label','Режим: ' + pad.name);
        mode.append(new Option('Нажать: пуск / стоп','toggle'), new Option('Пока держу','hold'),
          new Option('При нажатии с начала','retrigger'));
        mode.value = pad.mode || 'toggle';
        mode.onchange = () => { stopEffect(pad.id); edit(pad.id, item => {item.mode = mode.value;}); };
        cell.append(colors,mode,
          button('DJ-звуки · выбрать', () => pickEffectSound((id,name) => edit(pad.id, item => {
            stopEffect(pad.id); item.builtin = id; item.name = name; delete item.assetId;
          }))),
          button('Своя фонограмма', () => openCatalog(track =>
          edit(pad.id, item => {stopEffect(pad.id); item.assetId = track.id; item.name = track.name; delete item.builtin;}))),
          button('Убрать кнопку', () => {
            if (confirm('Убрать кнопку «' + pad.name + '»? Файл останется в библиотеке.')) {
              stopEffect(pad.id);
              edit(pad.id, (_, list, index) => {list.splice(index,1);});
            }
          }));
      }
        grid.append(cell);
      }
      viewport.append(grid);
    }
    let navigation;
    if (visible.pages > 1) {
      const controls = el('nav','mode-actions effect-navigation');
      navigation = controls;
      controls.setAttribute('aria-label','Страницы эффектов');
      const previous = icon('‹', 'Назад', () => go(page - 1));
      const next = icon('›', 'Дальше', () => go(page + 1));
      const counter = el('span','');
      function updateNav() {
        if (viewport.clientWidth) page = Math.max(0, Math.min(visible.pages - 1,
          Math.round(viewport.scrollLeft / viewport.clientWidth)));
        previous.disabled = page === 0;
        next.disabled = page === visible.pages - 1;
        counter.textContent = (page + 1) + ' / ' + visible.pages;
      }
      viewport.addEventListener('scroll', updateNav, {passive:true});
      controls.append(previous,counter,next);
      dialog.append(controls);
      dialog.append(viewport);
      go(page);
      updateNav();
    } else dialog.append(viewport);
    fitCurrent = () => {
      if (!dialog.open || editing || !viewport.style || !viewport.clientWidth) return;
      const browserHeight = Math.min(window.innerHeight || 0, viewportSize ? viewportSize.height : Infinity);
      if (!browserHeight) return;
      const height = Math.floor(browserHeight * .92) - (header.offsetHeight || 44) -
        (navigation ? navigation.offsetHeight || 44 : 0) - (sorting ? 110 : 40);
      // The grid has another 8px total of horizontal padding.
      viewport.classList.add('effect-fit');
      for (const {grid, occupied} of grids) {
        const fit = effectGeometry(selectedCount, viewport.clientWidth - 8, height, 8, occupied);
        grid.style.setProperty('--pad-columns', String(fit.columns));
        grid.style.setProperty('--pad-side', fit.side + 'px');
        grid.style.setProperty('--last-pad-span', String(fit.tailSpan));
      }
      go(page);
    };
    fitCurrent();
    paintSelection();
    if (!pads.length) dialog.append(el('p','muted','Добавьте кнопку в настройках пульта.'));
    if (editing) {
      const add = button('+ Добавить кнопку', async () => {
        const saved = await change((_,__,list) => {
          if (list.length >= 32) return false;
          list.push({id:uniqueId(), name:'Назначьте звук',color:'pink'});
        },false);
        if (saved) { page = Math.floor(pads.length / selectedCount); draw(); }
      },'primary');
      add.disabled = pads.length >= 32;
      dialog.append(add);
      if (pads.length < selectedCount) {
        dialog.append(button('Добавить пустые кнопки до ' + selectedCount, async () => {
          if (await change((_, __, list) => {
            while (list.length < selectedCount) list.push({id:uniqueId(),name:'Назначьте звук',color:'pink'});
          }, false)) draw();
        }));
      }
    }
  }
  dialog.addEventListener('libraryupdated', draw);
  window.addEventListener && window.addEventListener('resize', resize);
  if (viewportSize) viewportSize.addEventListener('resize', resize);
  dialog.addEventListener('close', () => {
    window.removeEventListener && window.removeEventListener('resize', resize);
    if (viewportSize) viewportSize.removeEventListener('resize', resize);
    stopDrag();
    if (dj) dj.close();
    for (const pad of syncState.effects || defaultEffects) if (pad.mode === 'hold') stopEffect(pad.id);
    dialog.remove();
    if (route.page === 'home') render();
  });
  document.body.append(dialog);
  dialog.showModal();
  draw();
}

byId('effects').onclick = openEffects;

byId('home').onclick = () => navigate('home');
byId('all-programs').onclick = () => {
  if (saving) return toast('Подождите, пока изменения сохранятся');
  if (route.page !== 'home') navigate('home');
  const programs = byId('show-list');
  if (programs && typeof programs.scrollIntoView === 'function') programs.scrollIntoView({block:'start'});
};
byId('settings').onclick = () => {
  if (isEditing()) return finishEditing();
  if (route.showId) return navigate('edit', route.showId);
  navigate('settings');
};
byId('play').onclick = toggle;
function stopAudio() {
  playAttempts.delete(audio);
  suspendedDjQueue = undefined;
  stopQueue();
  endTail();
  audio.pause();
  audio.currentTime = 0;
  audio.loop = false;
  audioMode = '';
  playingGameRoute = undefined;
  updatePlayer();
  updateMusicSession();
}

byId('stop').onclick = stopAudio;
monitorDeck(standardAudio);
byId('volume').oninput = event => {
  const value = Number(event.target.value);
  standardAudio.volume = value;
  if (mix) mix.master.gain.value = value;
};

async function initialize() {
  // The home screen must not depend on IndexedDB, a service worker, or the network.
  render();
  let opening;
  try {
    opening = await deadline(openLibrary(), 5000, 'Хранилище не отвечает');
    const [saved, state, stamp] = await deadline(readLibrary(opening), 5000, 'Хранилище не отвечает');
    db = opening;
    shows = saved || initial;
    syncState = state || {revision: null, dirty: Boolean(saved)};
    localStamp = stamp;
  } catch (error) {
    if (opening) opening.close();
    db = undefined;
    toast('Хранилище недоступно в этом браузере');
  }
  restoreAppUpdate();
  route = availableRoute(route);
  performanceRoute = availableRoute(performanceRoute);
  render();
  if (db) syncLibrary();
  else syncStatus('Хранилище устройства недоступно');
  try {
    if (navigator.serviceWorker) await navigator.serviceWorker.register('./sw.js');
  } catch {
    // The local library remains usable in this tab when a service worker is unavailable.
  }
}
byId('sync-now').onclick = () => {
  if (navigator.storage && typeof navigator.storage.persist === 'function') navigator.storage.persist().catch(() => {});
  syncLibrary();
};
checkConnection();
initialize();

const backupTrackId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i; const backupProgramLimit=50;
const textField = value => typeof value === 'string' && value.length > 0 && value.length <= 512;


const categories = new Set(['women', 'men', 'kids', 'phrases']);

function unpack(value) {
  return Array.isArray(value) ? {shows: value, catalog: []} : value;
}

function validGuestLibrary({shows, catalog, effects} = {}) {
  if (!Array.isArray(shows) || !Array.isArray(catalog)) return false;
  const assets = new Set();
  for (const track of catalog) {
    if (!track || !backupTrackId.test(track.id) || !textField(track.name) || assets.has(track.id)) return false;
    if (track.tags !== undefined && (!Array.isArray(track.tags) || track.tags.length > 24 ||
        !track.tags.every(tag => typeof tag === 'string' && tag.trim() && tag.length <= 100))) return false;
    assets.add(track.id);
  }
  if (effects !== undefined) {
    if (!Array.isArray(effects) || effects.length > 32) return false;
    const pads = new Set();
    for (const pad of effects) {
      if (!pad || !backupTrackId.test(pad.id) || pads.has(pad.id) || !textField(pad.name) ||
          (pad.mode !== undefined && !['toggle','hold','retrigger'].includes(pad.mode)) ||
          !['red','amber','green','blue','violet','pink'].includes(pad.color) ||
          (pad.assetId != null && (!backupTrackId.test(pad.assetId) || !assets.has(pad.assetId))) ||
          (pad.builtin != null && !['applause','drum','bells','fanfare','kick','snare','crash','scratch','laser','impact','vinylstop','vinylreal','airhorn','upfilter','downfilter','kick909','kickpunch','claproom'].includes(pad.builtin)) ||
          (pad.assetId && pad.builtin)) return false;
      pads.add(pad.id);
    }
  }
  const ids = new Set();
  const programs = new Set();
  function validTrack(track) {
    if (!track || !backupTrackId.test(track.id) || !textField(track.name) || ids.has(track.id)) return false;
    if (track.assetId !== undefined && (!backupTrackId.test(track.assetId) || !assets.has(track.assetId))) return false;
    ids.add(track.id);
    return true;
  }
  return shows.every(show => {
    if (!show || !textField(show.id) || !textField(show.name) || !textField(show.icon) ||
        !Array.isArray(show.groups) || programs.has(show.id)) return false;
    const playback = show.playback;
    if (playback !== undefined && (!playback || !['stop','next','fade','background'].includes(playback.mode) ||
        !Number.isInteger(playback.fadeSeconds) || playback.fadeSeconds < 1 || playback.fadeSeconds > 10 ||
        (playback.mode === 'background' && !playback.background) ||
        (playback.background !== undefined && !validTrack(playback.background)))) return false;
    programs.add(show.id);
    let count = 0;
    const groups = new Set();
    for (const group of show.groups) {
      if (!group || !textField(group.id) || !textField(group.name) || !textField(group.icon) ||
          !Array.isArray(group.tracks) || groups.has(group.id)) return false;
      groups.add(group.id);
      count += group.tracks.length;
      if (count > backupProgramLimit || !group.tracks.every(validTrack)) return false;
    }
    function validHat(hat) {
      return hat && (hat.pass === null || validTrack(hat.pass)) &&
        (hat.background === undefined || validTrack(hat.background)) &&
        typeof hat.autoBackground === 'boolean' &&
        typeof hat.backgroundId === 'string' &&
        (!hat.backgroundId || backupTrackId.test(hat.backgroundId)) &&
        Array.isArray(hat.clips) && hat.clips.length <= 500 &&
        hat.clips.every(track => validTrack(track) && Array.isArray(track.categories) &&
          track.categories.length > 0 && track.categories.length <= categories.size &&
          track.categories.every(category => categories.has(category)));
    }
    if (show.hat !== undefined && !validHat(show.hat)) return false;
    if (show.games === undefined) return true;
    if (!Array.isArray(show.games) || show.games.length > 40) return false;
    const gameIds = new Set();
    return show.games.every(game => {
      if (!game || !backupTrackId.test(game.id) || !textField(game.name) || gameIds.has(game.id) ||
          typeof game.groupId !== 'string' || (game.groupId && !groups.has(game.groupId))) return false;
      gameIds.add(game.id);
      if (game.kind === 'hat') return validHat(game.hat);
      return game.kind === 'cue' && (game.dance === null || validTrack(game.dance)) &&
        (game.cue === null || validTrack(game.cue));
    });
  });
}


function guestBackupPanel(){
 const panel=el('section','panel');panel.append(el('h2','','Мои файлы и резервная копия'),el('p','muted','Сохраните программы и фонограммы в файл (до 256 МБ). Никакие данные не отправляются на сервер.'));
 const loadInput=el('input');loadInput.type='file';loadInput.accept='.velarbackup';loadInput.hidden=true;
 panel.append(button('Скачать резервную копию',async()=>{try{const meta=metadata(shows,catalogTracks(shows,syncState.catalog),syncState.effects||defaultEffects);const files=meta.catalog.map(tr=>({id:tr.id,file:cachedAudio.get(tr.id)||((syncState.catalog||[]).find(x=>x.id===tr.id)||{}).file}));await VelarBackup.save('animator',meta,files,'animator.velarbackup');toast('Резервная копия готова');}catch(e){toast(e.message||'Не удалось скачать резервную копию');}}));
 panel.append(button('Открыть резервную копию',()=>loadInput.click()),loadInput);
 loadInput.onchange=async()=>{const file=loadInput.files[0];loadInput.value='';if(!file)return;try {
 const {meta,files}=await VelarBackup.read(file,'animator');if(!validGuestLibrary(meta)||meta.catalog.length!==files.size||meta.catalog.some(t=>!files.has(t.id)))throw Error('Некорректная структура программы');
 if(!confirm('Заменить текущие программы и файлы данными из этой копии? Старые файлы рекомендуется сначала сохранить.'))return;
 if(!db||saving)throw Error('Хранилище недоступно или выполняется сохранение');
 const catalog=meta.catalog.map(t=>({...t,file:files.get(t.id)}));const state={revision:null,dirty:false,catalog,effects:meta.effects||defaultEffects};
 // One atomic transaction: replace only public guest DB, never other applications.
 const stamp=uniqueId(),before=localStamp;await new Promise((ok,bad)=>{const tx=db.transaction('library','readwrite'),st=tx.objectStore('library'),snapshot=st.get('snapshot');tx.oncomplete=ok;tx.onabort=()=>bad(tx.error||Error('Библиотека изменилась в другой вкладке'));tx.onerror=()=>bad(tx.error);snapshot.onsuccess=()=>{if((snapshot.result&&snapshot.result[2])!==before){tx.abort();return;}st.clear();for(const t of catalog)st.put(t.file,'audio:'+t.id);st.put([meta.shows,{...state,catalog:meta.catalog},stamp],'snapshot');};});
 stopAudio();cachedAudio=new Map(files);shows=meta.shows;syncState=state;localStamp=stamp;route={page:'home'};performanceRoute=route;render();toast('Резервная копия восстановлена');
 }catch(e){toast(e.message||'Некорректный файл; текущие данные не изменены');}};
 return panel;
}