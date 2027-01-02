(function () {
  'use strict';
  function el(id) { return document.getElementById(id); }
  var slots = el('scriptSlot'), field = el('script'), paper = el('paper'), copy = el('copy');
  var titleField = el('scriptTitle'), returnTo = null;
  var speed = el('speed'), live = el('liveSpeed'), size = el('size'), play = el('play');
  var prefix = 'velar-pupitr-guest-prompter-v1:', active = 1, pieces = {}, running = false, reading = false, ended = false;
  var pos = 0, last = null, frame = 0, countdown = 0, wake = null;
  var status = '', syncTimer = 0, syncing = false, again = false, storageFailed = false;
  var camera = window.PupitrRecorder, videoMode = false, askingCamera = false, recordingCountdown = false;
  var raf = window.requestAnimationFrame ? function (fn) { return window.requestAnimationFrame(fn); } :
    function (fn) { return window.setTimeout(function () { fn(Date.now()); }, 17); };
  var caf = window.cancelAnimationFrame ? function (id) { window.cancelAnimationFrame(id); } :
    function (id) { window.clearTimeout(id); };
  var santaToasts=[];
  function get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function put(key, value) {
    try { localStorage.setItem(prefix + key, value); }
    catch (_) { storageFailed = true; }
  }
  function clearTimer() {
    if (countdown) window.clearTimeout(countdown);
    countdown = 0; el('countdown').hidden = true;
  }
  function wakeOff() {
    if (wake) { var old = wake; wake = null; old.release().catch(function () {}); }
  }
  function wakeOn() {
    if (navigator.wakeLock && !wake) navigator.wakeLock.request('screen').then(function (lock) {
      if (!reading || wake) { lock.release().catch(function () {}); return; }
      wake = lock;
      lock.addEventListener('release', function () { if (wake === lock) wake = null; });
    }).catch(function () {});
  }
  function allDrafts(){var raw=get(prefix+'drafts-v1');if(raw){try{return JSON.parse(raw)||{};}catch(_){}}var all={};for(var i=1;i<=7;i++){var saved=get(prefix+'sync-slot'+i);if(saved){try{all[i]=JSON.parse(saved);}catch(_){}}}return all;}
  function readSlot(i){if(storageFailed&&pieces[i])return pieces[i];var saved=allDrafts()[i];return saved||{text:'',title:'',revision:'',dirty:false,conflict:null};}
  function writeSlot(i,value){pieces[i]=value;var all=allDrafts();all[i]=value;try{localStorage.setItem(prefix+'drafts-v1',JSON.stringify(all));storageFailed=false;}catch(_){storageFailed=true;}}
  function validCloud(value) {
    return value && typeof value.text === 'string' && typeof value.revision === 'string';
  }
  function sameDraft(a, b) { return a.text === b.text && (a.title || '') === (b.title || ''); }
  function showState() {
    var record = readSlot(active), notice;
    el('conflict').hidden = !record.conflict;
    el('cloudCopy').textContent = record.conflict
      ? ((record.conflict.title || 'Без названия') + '\n\n' + (record.conflict.text || 'Пустой текст')) : '';
    for (var i = 1; i <= 7; i += 1) {
      var draft = readSlot(i);
      slots.options[i - 1].textContent = (draft.title || 'Текст ' + i) + (draft.conflict ? ' · две версии' : '');
    }
    notice='Текст сохранён только на этом устройстве.';
    if (storageFailed) notice += ' Браузер не сохраняет локальную копию.';
    el('saveStatus').textContent = notice;
  }
  function updateButtons() {
    el('start').disabled = askingCamera || !field.value.trim();
    el('videoMode').disabled = el('start').disabled || !camera || !camera.supported();
  }
  function storeText() {
    var record = readSlot(active);
    var title = titleField.value.trim();
    if (record.text !== field.value || (record.title || '') !== title) {
      record.text = field.value; record.title = title; record.dirty = false;
      writeSlot(active,record); queueSync(650);
    }
    updateButtons();
  }
  function loadText() {
    var record = readSlot(active);
    if (field.value !== record.text) field.value = record.text;
    if (document.activeElement !== titleField || titleField.value.trim() !== (record.title || '')) {
      titleField.value = record.title || '';
    }
    updateButtons();
    showState();
  }
  function queueSync(){status='ready';showState();}
  function resolveConflict(){return;}

  function speedChange(value) {
    var v = Math.max(10, Math.min(140, Number(value) || 34));
    speed.value = live.value = v;
    el('speedValue').textContent = el('liveValue').textContent = v + ' пкс/с';
    put('speed', String(v));
  }
  function textSize(value) {
    var n = Math.max(22,Math.min(88,Number(value) || 40));
    size.value = n; el('sizeValue').textContent = n + ' пкс';
    copy.style.fontSize = n + 'px'; put('size', String(n));
  }
  function pause() {
    if (frame) caf(frame);
    frame = 0; last = null; running = false; clearTimer();
    if (recordingCountdown) { recordingCountdown = false; camera.countdownCancelled(); }
    play.textContent = ended ? 'Сначала' : 'Продолжить';
  }
  function tick(now) {
    if (!running) return;
    if (last !== null) pos += (Math.min(64, Math.max(0, now - last)) / 1000) * Number(live.value);
    last = now;
    var limit = Math.max(0, paper.scrollHeight - paper.clientHeight);
    paper.scrollTop = Math.min(pos, limit);
    if (pos >= limit) { ended = true; pause(); return; }
    frame = raf(tick);
  }
  function resume() {
    if (!reading || running) return;
    clearTimer(); ended = false; pos = paper.scrollTop; last = null; running = true;
    play.textContent = 'Пауза'; wakeOn(); frame = raf(tick);
  }
  function fromStart(beginRecording) {
    ended = false; pause(); paper.scrollTop = 0; wakeOn();
    var n = 3, badge = el('countdown');
    if (beginRecording) { recordingCountdown = true; camera.countdownStarted(); }
    badge.textContent = String(n); badge.hidden = false; play.textContent = 'Пауза';
    function next() {
      n -= 1;
      if (n === 0) {
        recordingCountdown = false; clearTimer();
        if (!beginRecording || beginRecording()) resume();
        return;
      }
      badge.textContent = String(n); countdown = setTimeout(next, 1000);
    }
    countdown = setTimeout(next, 1000);
  }
  function showReading(isVideo, toastText, sourceButton) {
    el('readingMore').removeAttribute('open');
    if (!sourceButton) storeText();
    copy.textContent = sourceButton ? toastText : field.value.trim();
    returnTo = sourceButton || null;
    reading = true; videoMode = isVideo; el('setup').hidden = true; el('reading').hidden = false;
    paper.scrollTop = 0; ended = false; pause(); wakeOn();
    if (isVideo) el('take').focus(); else { play.focus(); fromStart(); }
  }
  function start() { if (!askingCamera && field.value.trim()) showReading(false); }
  function openRecording() {
    if (askingCamera || !camera || !field.value.trim()) return;
    askingCamera = true; updateButtons();
    var support = el('videoSupport');
    support.hidden = false; support.textContent = 'Разрешите камеру и микрофон, чтобы начать.';
    camera.prepare(function () {
      askingCamera = false; updateButtons(); support.hidden = true; showReading(true);
    },function (error) {
      askingCamera = false; updateButtons(); support.hidden = false; support.textContent = error;
    });
  }
  function edit() {
    if (videoMode && !camera.leave()) return;
    reading = false; videoMode = false; pause(); wakeOff(); el('reading').hidden = true; el('setup').hidden = false;
    (returnTo || el('start')).focus(); returnTo = null;
  }

  for (var i = 1; i <= 7; i += 1) {
    var option = document.createElement('option');
    option.value = i; option.textContent = 'Текст ' + i; slots.appendChild(option);
  }
  active = Math.max(1,Math.min(7,Number(get(prefix + 'active')) || 1));
  slots.value = active; loadText(); speedChange(get(prefix + 'speed') || 34); textSize(get(prefix + 'size') || 40);
  el('blocked').hidden = true; el('setup').hidden = false;
  slots.addEventListener('change',function () { storeText(); active = Number(slots.value); put('active',String(active)); loadText(); });
  field.addEventListener('input',function () { storeText(); showState(); });
  titleField.addEventListener('input',function () { storeText(); showState(); });
  santaToasts.forEach(function (toast) {
    var button = document.createElement('button');
    button.type = 'button'; button.textContent = toast[0];
    button.onclick = function () { if (!askingCamera) showReading(false, toast[1], button); };
    el('toastCards').appendChild(button);
  });
  el('syncNow').onclick=function(){storeText();var file=new Blob([JSON.stringify({format:'velar-prompter-guest-v1',drafts:Array.from({length:7},function(_,i){var d=readSlot(i+1);return {title:d.title||'',text:d.text||''};})})],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='pupitr-texts.json';a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);};
  el('importTexts').onclick=function(){el('importTextsFile').click();}; el('importTextsFile').onchange=function(){var f=this.files[0];this.value='';if(!f||f.size>3000000)return;var r=new FileReader();r.onload=function(){try{var d=JSON.parse(r.result);if(d.format!=='velar-prompter-guest-v1'||!Array.isArray(d.drafts)||d.drafts.length!==7||d.drafts.some(function(x){return !x||typeof x.title!=='string'||x.title.length>80||typeof x.text!=='string'||x.text.length>70000;}))throw Error('Неверный формат');if(!confirm('Заменить 7 черновиков на этом устройстве?'))return;var all={};d.drafts.forEach(function(x,i){all[i+1]={title:x.title,text:x.text,dirty:false,revision:'',conflict:null};});localStorage.setItem(prefix+'drafts-v1',JSON.stringify(all));pieces=all;storageFailed=false;loadText();}catch(e){el('saveStatus').textContent='Файл не открыт: '+e.message;}};r.readAsText(f);};
  el('keepLocal').onclick = function () { resolveConflict(false); };
  el('useCloud').onclick = function () { resolveConflict(true); };
  window.addEventListener('online',function () { queueSync(0); });
  window.addEventListener('offline',function () { status = 'offline'; showState(); });
  window.addEventListener('pageshow',function () { queueSync(0); });

  queueSync(0);
  speed.addEventListener('input',function () { speedChange(speed.value); });
  live.addEventListener('input',function () { speedChange(live.value); });
  size.addEventListener('input',function () { textSize(size.value); });
  if (camera) camera.init({
    start:function () { fromStart(camera.record); },
    cancel:pause, pause:pause, slot:function () { return active; }
  });
  if (!camera || !camera.supported()) {
    el('videoSupport').hidden = false;
    el('videoSupport').textContent = 'На этом устройстве можно читать текст. Для записи видео попробуйте Safari на iPhone или используйте вторую камеру.';
  }
  el('videoMode').onclick = openRecording;
  el('start').onclick = start;
  el('restart').onclick = function () { if (!recordingCountdown) fromStart(); };
  el('edit').onclick = edit;
  function toggle() { if (running || countdown) pause(); else if (ended) fromStart(); else resume(); }
  play.onclick = toggle;
  function manual() { if (running || countdown) pause(); ended = false; play.textContent = 'Продолжить'; }
  paper.addEventListener('wheel',manual);
  paper.addEventListener('touchstart',manual);
  document.addEventListener('keydown',function (e) {
    if (!reading) return;
    if (e.key === 'Escape' || e.keyCode === 27) {
      e.preventDefault();
      if (el('readingMore').open) { el('readingMore').removeAttribute('open'); el('readingMoreLabel').focus(); }
      else edit();
      return;
    }
    if (e.target && /^(INPUT|BUTTON|SELECT|SUMMARY|A|VIDEO)$/.test(e.target.tagName)) return;
    if (e.key === ' ' || e.keyCode === 32) { e.preventDefault(); toggle(); }
    else if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/.test(e.key || '')) manual();
  });
  document.addEventListener('visibilitychange',function () { if (document.hidden && reading) pause(); else if (!document.hidden) queueSync(0); });
  window.addEventListener('pagehide',function () { if (reading) { pause(); wakeOff(); } });
  window.addEventListener('storage',function (e) {

    if (e.key === prefix + 'sync-slot' + active || e.key===prefix+'drafts-v1') loadText();
  });
}());
