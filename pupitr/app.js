const $ = id => document.getElementById(id);
const audio = $('audio');
const editor = $('editor');
const library = $('library');
const converterDialog = $('converterDialog');
const converterFrame = $('converterFrame');
const stage = document.querySelector('.stage');
const form = $('songForm');
const MAX_SIZE = 45 * 1024 * 1024;
let songs = new Map();
let selected;
let editing;
let objectUrl;
let audioSourceRequest = 0;
let syncTask;
let active = false;
let shellReady = false;
let notice = '';
const db = new Promise((resolve, reject) => {
  const request = indexedDB.open('velar-pupitr-guest-v1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('songs', { keyPath: 'id' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => ('0' + byte.toString(16)).slice(-2)).join('');
  return hex.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
}

function openDialog(dialog) {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.returnFocus = document.activeElement;
    dialog.setAttribute('open', '');
    dialog.setAttribute('aria-modal', 'true');
    dialog.querySelector('button').focus();
  }
}

function closeDialog(dialog) {
  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
    dialog.removeAttribute('aria-modal');
    if (dialog.returnFocus) dialog.returnFocus.focus();
    dialog.dispatchEvent(new Event('close'));
  }
}

async function store(mode, callback) {
  const connection = await db;
  return new Promise((resolve, reject) => {
    const transaction = connection.transaction('songs', mode);
    const operation = callback(transaction.objectStore('songs'));
    transaction.oncomplete = () => resolve(operation.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

function displayStatus(label) {
  $('status').textContent = label;
}
function message(text) {
  $('playerMessage').textContent = text;
  $('playerMessage').hidden = !text;
  fitLyrics();
}
function openWorkspace() {
  active = true;
  if ($('workspace').hidden) $('home').hidden = false;
  $('logout').hidden = true;
  $('login').hidden = true;
  render();
}
function openPlayer() {
  $('home').hidden = true;
  $('workspace').hidden = false;
}

$('homePlayer').onclick = () => {
  openPlayer();
  $('title').focus();
};
$('homeLibrary').onclick = () => openDialog(library);
$('homeAdd').onclick = () => openEditor();
$('goHome').onclick = () => {
  audio.pause();
  $('workspace').hidden = true;
  $('home').hidden = false;
  $('homeTitle').focus();
};

function render() {
  const visible = Array.from(songs.values()).filter(song => !song.deleted).sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  $('count').textContent = visible.length ? String(visible.length) : '';
  const focusedSong = $('songs').contains(document.activeElement) ? document.activeElement.dataset.songId : undefined;
  $('songs').textContent = '';
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'Добавьте первую фонограмму и текст.';
    $('songs').appendChild(empty);
  }
  for (const song of visible) {
    const button = document.createElement('button');
    button.className = 'song';
    button.dataset.songId = song.id;
    button.setAttribute('aria-current', String(song.id === selected));
    button.textContent = song.title;
    const caption = document.createElement('small');
    caption.textContent = song.pending ? 'Ожидает синхронизации' :
      song.onlineOnly ? 'Доступно в этой вкладке' : 'Скачано на устройство';
    button.appendChild(caption);
    button.onclick = () => {
      openPlayer();
      if (song.id !== selected) select(song.id);
      closeDialog(library);
    };
    $('songs').appendChild(button);
    if (song.id === focusedSong) button.focus();
  }
  if (!visible.some(song => song.id === selected)) select(visible.length ? visible[0].id : undefined, false);
}
function showLyrics(song) {
  $('lyrics').textContent = '';
  if (!song) {
    $('lyrics').textContent = 'Здесь появится текст выбранной песни.';
    return;
  }
  for (const stanza of song.lyrics.split(/\n\s*\n/)) {
    const paragraph = document.createElement('p');
    paragraph.textContent = stanza;
    $('lyrics').appendChild(paragraph);
  }
}
let lyricFitFrame;
function fitLyrics() {
  cancelAnimationFrame(lyricFitFrame);
  lyricFitFrame = requestAnimationFrame(() => {
    const sheet = $('sheet');
    const lyrics = $('lyrics');
    lyrics.style.fontSize = '';
    // Large mode prioritizes legibility: long songs scroll instead of shrinking.
    if (!lyrics.classList.contains('columns') || !selected || !stage.classList.contains('expanded')) return;

    const style = getComputedStyle(sheet);
    const availableHeight = sheet.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (availableHeight <= 0) return;

    // Keep long songs readable and let the sheet scroll when they cannot fit.
    let best = 17;
    let low = best;
    let high = Math.max(low, Math.min(availableHeight, lyrics.clientWidth));
    while (low <= high) {
      const size = Math.floor((low + high) / 2);
      lyrics.style.fontSize = size + 'px';
      if (lyrics.offsetHeight <= availableHeight && lyrics.scrollWidth <= lyrics.clientWidth) {
        best = size;
        low = size + 1;
      } else {
        high = size - 1;
      }
    }
    lyrics.style.fontSize = best + 'px';
  });
}
window.addEventListener('resize', fitLyrics);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitLyrics);

const iosVersion = navigator.userAgent.match(/(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)/);
const safariVersion = navigator.userAgent.match(/Version\/(\d+)/);
const legacyAppleAudio = (iosVersion && Number(iosVersion[1]) < 15) ||
  (safariVersion && Number(safariVersion[1]) < 15 && /AppleWebKit/.test(navigator.userAgent));

const AudioGraph = window.AudioContext || window.webkitAudioContext;
const canShiftPitch = !legacyAppleAudio && Boolean(AudioGraph && window.AudioWorkletNode);
const nativePreservesPitch = 'preservesPitch' in audio || 'webkitPreservesPitch' in audio || 'mozPreservesPitch' in audio;
const pitchControl = $('pitchShift');
const tempoControl = $('tempoRate');
let audioContext, mediaSource, pitchNode, registerPitch, pitchOn = false;
let pitch = 0, rate = 1, pitchRequest = 0;
pitchControl.disabled = !canShiftPitch;
function updateTuningReadout() {
  const value = Number(pitchControl.value);
  const absolute = Math.abs(value);
  const signed = value > 0 ? '+' + value : value < 0 ? '−' + absolute : '0';
  const unit = absolute === 1 ? 'полутон' : absolute >= 2 && absolute <= 4 ? 'полутона' : 'полутонов';
  const pitchText = signed + ' ' + unit;
  const tempoText = tempoControl.value + '%';
  $('pitchValue').textContent = pitchText;
  $('tempoValue').textContent = tempoText;
  pitchControl.setAttribute('aria-valuetext', pitchText);
  tempoControl.setAttribute('aria-valuetext', tempoText);
}


function adjustNotice(value) {
  const box = $('audioAdjustNotice');
  box.textContent = value;
  box.hidden = !value;
}
function applyTuning() {
  const compensated = !(pitchOn && pitchNode);
  if ('preservesPitch' in audio) audio.preservesPitch = compensated;
  if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = compensated;
  if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = compensated;
  audio.playbackRate = rate;
  if (pitchNode) {
    pitchNode.parameters.get('pitchSemitones').value = pitch;
    pitchNode.parameters.get('playbackRate').value = rate;
  }
}
function useNativeTuning() {
  if (!pitchOn) return;
  if (mediaSource) {
    mediaSource.disconnect();
    mediaSource.connect(audioContext.destination);
  }
  if (pitchNode) pitchNode.disconnect();
  pitchNode = undefined;
  pitchOn = false;
  applyTuning();
}
function resetTuning() {
  pitchRequest++;
  pitch = 0;
  rate = 1;
  pitchControl.value = '0';
  tempoControl.value = '100';
  updateTuningReadout();
  useNativeTuning();
  applyTuning();
  adjustNotice(canShiftPitch ? '' : 'На этом устройстве доступен темп, но не тональность.');
}
function freshPitchNode() {
  const node = new AudioWorkletNode(audioContext, 'soundtouch-processor', {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
    parameterData: { pitchSemitones: pitch, playbackRate: rate },
  });
  node.addEventListener('processorerror', () => {
    if (pitchNode !== node) return;
    pitch = 0;
    pitchControl.value = '0';
    updateTuningReadout();
    useNativeTuning();
    adjustNotice('Не удалось изменить тональность. Играет оригинал.');
  });
  return node;
}
function routePitch() {
  const next = freshPitchNode();
  if (!mediaSource) {
    mediaSource = audioContext.createMediaElementSource(audio);
    mediaSource.connect(audioContext.destination);
  }
  next.connect(audioContext.destination);
  mediaSource.disconnect();
  if (pitchNode) pitchNode.disconnect();
  pitchNode = next;
  mediaSource.connect(next);
  pitchOn = true;
  applyTuning();
}
function clearPitchTail() {
  if (!pitchOn) return;
  try { routePitch(); }
  catch (error) {
    pitch = 0;
    pitchControl.value = '0';
    updateTuningReadout();
    useNativeTuning();
    adjustNotice('Не удалось изменить тональность. Играет оригинал.');
  }
}
async function setPitchFromControl(beforePlay = false) {
  if (!canShiftPitch || !selected) return;
  const requested = Number(pitchControl.value);
  const ticket = ++pitchRequest;
  if (!requested) {
    pitch = 0;
    useNativeTuning();
    applyTuning();
    adjustNotice('');
    return;
  }
  if (!beforePlay && audio.paused && (!audioContext || audioContext.state !== 'running')) {
    adjustNotice('Тональность применится при запуске.');
    return;
  }
  let timeout;
  try {
    if (!audioContext) audioContext = new AudioGraph();
    if (!audioContext.audioWorklet) throw new Error('Audio worklet unavailable');
    const resume = audioContext.resume();
    if (!registerPitch) {
      registerPitch = audioContext.audioWorklet.addModule('/pupitr/vendor/soundtouch-processor.js').catch(error => {
        registerPitch = undefined;
        throw error;
      });
    }
    await Promise.race([Promise.all([resume, registerPitch]), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Audio start timeout')), 1800);
    })]);
    if (ticket !== pitchRequest) return;
    if (audioContext.state !== 'running') throw new Error('Audio context not running');
    pitch = requested;
    if (!pitchOn) routePitch();
    else applyTuning();
    adjustNotice('');
  } catch (error) {
    if (ticket !== pitchRequest) return;
    pitch = 0;
    pitchControl.value = '0';
    updateTuningReadout();
    useNativeTuning();
    adjustNotice('Браузер не включил смену тональности. Играет оригинал.');
  } finally { clearTimeout(timeout); }
}
pitchControl.oninput = () => {
  updateTuningReadout();
  if (pitchOn) {
    pitch = Number(pitchControl.value);
    applyTuning();
  }
};
pitchControl.onchange = () => setPitchFromControl();
tempoControl.oninput = () => {
  updateTuningReadout();
  rate = Number(tempoControl.value) / 100;
  applyTuning();
  if (!nativePreservesPitch && !pitchOn && rate !== 1) adjustNotice('Этот браузер может менять высоту звука вместе с темпом.');
  else adjustNotice(canShiftPitch ? '' : 'На этом устройстве доступен темп, но не тональность.');
};
$('resetAudioAdjust').onclick = resetTuning;
audio.addEventListener('seeking', clearPitchTail);

function loadCompatibleAudio(song) {
  const request = ++audioSourceRequest;
  $('play').disabled = $('stop').disabled = true;
  const reader = new FileReader();
  reader.onload = () => {
    if (request !== audioSourceRequest) return;
    audio.src = reader.result;
    $('play').disabled = $('stop').disabled = false;
    message('');
  };
  reader.onerror = () => {
    if (request === audioSourceRequest) message('Не удалось прочитать скачанную фонограмму.');
  };
  reader.readAsDataURL(song.audio);
}

function select(id, redraw = true) {
  const changed = selected !== id;
  selected = id;
  audioSourceRequest++;
  const song = id ? songs.get(id) : undefined;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (changed) resetTuning();
  else clearPitchTail();
  $('audioAdjust').disabled = !song;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = song && !legacyAppleAudio ? URL.createObjectURL(song.audio) : null;
  if (objectUrl) audio.src = objectUrl;
  $('title').textContent = (song && song.title) || 'Выберите песню';
  $('edit').hidden = !song;
  $('play').disabled = $('stop').disabled = !song;
  showLyrics(song);
  $('sheet').scrollTop = 0;
  message('');
  if (song && legacyAppleAudio) loadCompatibleAudio(song);
  if (redraw) render();
}

function readAudio(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function restoreSong(record) {
  if (record.audio) return record;
  return Object.assign({}, record, { audio: new Blob([record.audioBytes], { type: record.audioType }) });
}

async function persist(song, allowMemoryOnly = false) {
  try {
    const record = Object.assign({}, song, {
      audioBytes: song.audioBytes || await readAudio(song.audio),
      audioType: song.audio.type,
    });
    delete record.audio;
    delete record.onlineOnly;
    await store('readwrite', bucket => bucket.put(record));
    songs.set(song.id, song);
  } catch (error) {
    if (!allowMemoryOnly) throw error;
    songs.set(song.id, Object.assign({}, song, { onlineOnly: true }));
  }
}

async function forget(id) {
  if (!songs.get(id) || !songs.get(id).onlineOnly) {
    await store('readwrite', bucket => bucket.delete(id));
  }
  songs.delete(id);
}
async function synchronize(){displayStatus('Гостевой режим · файлы на устройстве');render();}

$('showPrompter').onclick = () => {
  audio.pause();
  location.href = '/pupitr/prompter/';
};
$('showConverter').onclick = () => {
  audio.pause();
  if (!converterFrame.getAttribute('src')) converterFrame.src = '/pupitr/converter/?v=guest1';
  openDialog(converterDialog);
};
$('closeConverter').onclick = () => closeDialog(converterDialog);
converterDialog.addEventListener('close', () => {
  if (converterFrame.contentWindow) converterFrame.contentWindow.postMessage({channel:'pupitr-converter',type:'pause'},location.origin);
});
let converterSaveQueue = Promise.resolve();
async function saveConvertedCopies(files, target) {
  const entries = [];
  if (syncTask) await syncTask;
  for (const file of files) {
    if (!file || typeof file.id !== 'string' || typeof file.name !== 'string' || !(file.blob instanceof Blob) || !file.blob.type.startsWith('audio/') || !file.blob.size || file.blob.size > MAX_SIZE) {
      if (file && typeof file.id === 'string') entries.push({ id:file.id, state:'failed' });
      continue;
    }
    const baseName = file.name.replace(/\.[^.]+$/, '').trim().slice(0,160) || 'Фонограмма';
    const copy = { id:newId(), title:baseName, lyrics:'', audio:file.blob, filename:file.name.slice(0,250), revision:'', pending:false };
    try {
      await persist(copy);
      entries.push({ id:file.id, state:'local', songId:copy.id });
    } catch (error) {
      entries.push({ id:file.id, state:'failed' });
    }
  }
  render();
  if (entries.some(item => item.state === 'local')) await synchronize();
  for (const entry of entries) {
    const song = entry.songId && songs.get(entry.songId);
    if (song && song.revision && !song.pending) entry.state = 'cloud';
  }
  const count = state => entries.filter(item => item.state === state).length;
  const summary = [
    count('cloud') ? 'В библиотеке и облаке: ' + count('cloud') : '',
    count('local') ? 'На устройстве: ' + count('local') : '',
    count('failed') ? 'Не сохранились: ' + count('failed') : '',
  ].filter(Boolean).join(' · ');
  target.postMessage({ channel:'pupitr-converter', type:'saved', entries, message:summary },location.origin);
}
window.addEventListener('message', event => {
  if (!active || !converterDialog.hasAttribute('open') || event.origin !== location.origin ||
      event.source !== converterFrame.contentWindow || !event.data || event.data.channel !== 'pupitr-converter' ||
      event.data.type !== 'save' || !Array.isArray(event.data.files) || !event.data.files.length || event.data.files.length > 20) return;
  const files = event.data.files, target = event.source;
  converterSaveQueue = converterSaveQueue.then(() => saveConvertedCopies(files,target)).catch(() => {
    target.postMessage({ channel:'pupitr-converter', type:'saved', entries:files.filter(file=>file && typeof file.id === 'string').map(file=>({id:file.id,state:'failed'})), message:'Не удалось сохранить файлы. Скачивание по-прежнему доступно.' },location.origin);
  });
});

async function openEditor(song) {
  await syncTask;
  song = song ? songs.get(song.id) : undefined;
  editing = song || {};
  form.reset();
  form.elements.title.value = (song && song.title) || '';
  form.elements.lyrics.value = (song && song.lyrics) || '';
  form.elements.audio.required = !song;
  $('editorTitle').textContent = song ? 'Изменить песню' : 'Добавить песню';
  $('remove').hidden = !song;
  $('editError').textContent = '';
  openDialog(editor);
}
$('showLibrary').onclick = () => openDialog(library);
$('closeLibrary').onclick = () => closeDialog(library);
$('add').onclick = () => {
  closeDialog(library);
  void openEditor();
};
$('quickAdd').onclick = () => openEditor();
$('edit').onclick = () => openEditor(songs.get(selected));
$('close').onclick = () => closeDialog(editor);
editor.addEventListener('close', () => { editing = undefined; void synchronize(); });
form.onsubmit = async event => {
  event.preventDefault();
  const file = form.elements.audio.files[0];
  const track = file || editing.audio;
  const title = form.elements.title.value.trim();
  const lyrics = form.elements.lyrics.value.trim();
  if (!title || !track || !track.size || track.size > MAX_SIZE) {
    $('editError').textContent = 'Заполните название. Фонограмма должна быть от 1 байта до 45 МБ.';
    return;
  }
  $('save').disabled = true;
  try {
    const song = { id: editing.id || newId(), title, lyrics, audio: track, filename: (file && file.name) || editing.filename, revision: editing.revision || '', pending: false };
    await persist(song);
    openPlayer();
    select(song.id);
    closeDialog(editor);
  } catch (error) {
    $('editError').textContent = 'Сохранить песню не удалось. Проверьте свободное место в браузере.';
  } finally {
    $('save').disabled = false;
  }
};
$('remove').onclick = async () => {
  if (!editing.id || !confirm('Удалить эту песню с данного устройства?')) return;
  try {
    await forget(editing.id);
    render();
    closeDialog(editor);
  } catch (error) {
    $('editError').textContent = 'Удалить песню не удалось.';
  }
};
function time(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}
function progress() {
  $('elapsed').textContent = time(audio.currentTime);
  $('duration').textContent = time(audio.duration);
  $('seek').disabled = !Number.isFinite(audio.duration);
  $('seek').max = Number.isFinite(audio.duration) ? audio.duration : 0;
  $('seek').value = audio.currentTime;
}
for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'emptied']) audio.addEventListener(event, progress);
for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, () => {
  const label = audio.paused ? 'Воспроизвести' : 'Пауза';
  $('play').setAttribute('aria-label', label);
  $('playLabel').textContent = label;
  $('playIcon').textContent = audio.paused ? '▶' : 'Ⅱ';
});
audio.onerror = () => {
  const song = songs.get(selected);
  const source = audio.getAttribute('src');
  if (!song || !source) return;
  if (source.indexOf('blob:') === 0) loadCompatibleAudio(song);
  else message('Браузер не смог открыть скачанную фонограмму.');
};
$('seek').oninput = () => { audio.currentTime = Number($('seek').value); };
$('play').onclick = async () => {
  if (!audio.paused) return audio.pause();
  const request = audioSourceRequest;
  const desiredPitch = Number(pitchControl.value);
  const resumeAudio = desiredPitch && (!pitchOn || audioContext.state !== 'running') ? setPitchFromControl(true)
    : mediaSource && audioContext.state !== 'running' ? audioContext.resume() : Promise.resolve();
  try {
    await Promise.all([audio.play(), resumeAudio]);
    if (request !== audioSourceRequest) return;
    message('');
    performanceMode(true);
  } catch (error) {
    if (request !== audioSourceRequest) return;
    const source = audio.getAttribute('src') || '';
    if (source.indexOf('blob:') === 0 && error.name === 'NotSupportedError') {
      loadCompatibleAudio(songs.get(selected));
      return;
    }
    message('Не удалось запустить фонограмму.');
  }
};
$('stop').onclick = () => { audio.pause(); audio.currentTime = 0; };
function layout(columns) {
  $('lyrics').classList.toggle('columns', columns);
  $('sheet').classList.toggle('large-lyrics', !columns);
  $('large').setAttribute('aria-pressed', String(!columns));
  $('columns').setAttribute('aria-pressed', String(columns));
  localStorage.setItem('velar-pupitr-guest-columns', String(columns));
  fitLyrics();
}
$('large').onclick = () => layout(false);
$('columns').onclick = () => layout(true);
layout(localStorage.getItem('velar-pupitr-guest-columns') === 'true');
function performanceMode(expanded) {
  stage.classList.toggle('expanded', expanded);
  $('fullscreen').setAttribute('aria-pressed', String(expanded));
  $('fullscreen').setAttribute('aria-label', expanded ? 'Выйти из режима выступления' : 'Режим выступления');
  $('fullscreenIcon').textContent = expanded ? '↙' : '⛶';
  $('sheet').focus({ preventScroll: true });
  fitLyrics();
}
$('fullscreen').onclick = () => performanceMode(!stage.classList.contains('expanded'));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const dialog = converterDialog.hasAttribute('open') ? converterDialog : editor.hasAttribute('open') ? editor : library.hasAttribute('open') ? library : null;
  if (dialog) {
    if (typeof dialog.close !== 'function') closeDialog(dialog);
    return;
  }
  if (stage.classList.contains('expanded')) {
    performanceMode(false);
    $('fullscreen').focus();
  }
});

(async()=>{try{songs=new Map((await store('readonly',bucket=>bucket.getAll())).map(song=>[song.id,restoreSong(song)]));openWorkspace();displayStatus('Гостевой режим · файлы на устройстве');}catch(e){openWorkspace();displayStatus('Хранилище недоступно');}if('serviceWorker' in navigator){try{await navigator.serviceWorker.register('/pupitr/sw.js',{scope:'/pupitr/'});await navigator.serviceWorker.ready;shellReady=true;displayStatus('Гостевой режим · готово офлайн');}catch(e){}}})();
$('backupExport').onclick=async()=>{try{const visible=Array.from(songs.values()).filter(x=>!x.deleted),meta=visible.map(x=>({id:x.id,title:x.title,lyrics:x.lyrics,filename:x.filename||''}));await VelarBackup.save('pupitr',meta,visible.map(x=>({id:x.id,file:x.audio})),'pupitr.velarbackup');displayStatus('Резервная копия готова');}catch(e){displayStatus(e.message||'Не удалось сохранить копию');}};
$('backupImport').onclick=()=>$('backupInput').click();
$('backupInput').onchange=async()=>{const input=$('backupInput'),file=input.files[0];input.value='';if(!file)return;try{const {meta,files}=await VelarBackup.read(file,'pupitr');if(!Array.isArray(meta)||meta.length!==files.size)throw Error('Некорректная библиотека');const records=[],ids=new Set();for(const item of meta){if(!item||typeof item.title!=='string'||!item.title.trim()||item.title.length>160||typeof item.lyrics!=='string'||item.lyrics.length>100000||ids.has(item.id)||!files.has(item.id)||files.get(item.id).size>MAX_SIZE)throw Error('Некорректная песня в копии');ids.add(item.id);const audio=files.get(item.id);records.push({id:newId(),title:item.title,lyrics:item.lyrics,filename:typeof item.filename==='string'?item.filename.slice(0,250):'',audioType:audio.type,audioBytes:await readAudio(audio),pending:false,revision:''});}if(!confirm('Добавить '+records.length+' песен из резервной копии? Текущие песни останутся.'))return;const connection=await db;await new Promise((ok,bad)=>{const tx=connection.transaction('songs','readwrite'),st=tx.objectStore('songs');tx.oncomplete=ok;tx.onabort=()=>bad(tx.error);tx.onerror=()=>bad(tx.error);for(const r of records)st.add(r);});for(const r of records)songs.set(r.id,restoreSong(r));render();displayStatus('Песни восстановлены на устройстве');}catch(e){displayStatus(e.message||'Копия не открыта; данные сохранены');}};

const artistDraftKey='velar-pupitr-guest-prompter-v1:drafts-v1';
function artistPupitrExport(){let drafts;try{drafts=JSON.parse(localStorage.getItem(artistDraftKey)||'{}')}catch(e){drafts={}}return {format:'velar-pupitr-metadata-v1',drafts:Array.from({length:7},(_,i)=>({title:(drafts[i+1]||{}).title||'',text:(drafts[i+1]||{}).text||''})),songs:Array.from(songs.values()).filter(x=>!x.deleted).map(x=>({id:x.id,title:x.title,lyrics:x.lyrics,filename:x.filename||''}))};}
async function artistPupitrImport(project){if(!project||project.format!=='velar-pupitr-metadata-v1'||!Array.isArray(project.drafts)||project.drafts.length!==7||project.drafts.some(x=>!x||typeof x.title!=='string'||x.title.length>80||typeof x.text!=='string'||x.text.length>70000)||!Array.isArray(project.songs)||project.songs.length>4000||project.songs.some(x=>!x||typeof x.id!=='string'||typeof x.title!=='string'||x.title.length>160||typeof x.lyrics!=='string'||x.lyrics.length>100000))throw Error('Некорректная копия');const local=project.songs.filter(x=>songs.has(x.id)),missing=project.songs.length-local.length;const drafts={};project.drafts.forEach((x,i)=>drafts[i+1]={title:x.title,text:x.text,dirty:false,revision:'',conflict:null});if(!confirm('Заменить 7 черновиков суфлёра и обновить тексты совпадающих локальных песен? Остальные файлы сохранятся. Перед заменой рекомендуем скачать полную локальную резервную копию.'))return 'Отменено';const connection=await db;const changes=[];for(const x of local){const prior=songs.get(x.id),data={...prior,title:x.title,lyrics:x.lyrics,audioBytes:prior.audioBytes||await readAudio(prior.audio),audioType:prior.audio.type};delete data.audio;changes.push(data);}await new Promise((ok,bad)=>{const tx=connection.transaction('songs','readwrite');tx.oncomplete=ok;tx.onabort=()=>bad(tx.error);tx.onerror=()=>bad(tx.error);for(const data of changes)tx.objectStore('songs').put(data)});for(const data of changes)songs.set(data.id,restoreSong(data));localStorage.setItem(artistDraftKey,JSON.stringify(drafts));render();return 'Тексты и черновики восстановлены.'+(missing?' Фонограмм отсутствует на устройстве: '+missing+'. Для их восстановления нужна полная локальная копия.':'');}
if(window.VelarArtist)VelarArtist.mount(document.getElementById('artistMount'),'pupitr',{produce:artistPupitrExport,apply:artistPupitrImport});
