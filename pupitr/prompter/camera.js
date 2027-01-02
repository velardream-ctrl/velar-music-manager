(function () {
  'use strict';
  function el(id) { return document.getElementById(id); }
  var stream = null, recorder = null, chunks = [], bytes = 0, url = '', file = null, clock = 0, started = 0, stopMessage = '';
  var mode = false, opening = false, finishing = false, exported = false, generation = 0, hooks = null;
  var raw = el('cameraImage'), review = el('takeFilePreview'), tray = el('cameraControls'), preview = el('cameraPreview');
  var take = el('take'), stopButton = el('stopTake'), previewToggle = el('previewToggle'), share = el('shareTake');
  var download = el('downloadTake'), result = el('takeResult'), time = el('takeClock'), status = el('cameraStatus');
  var facing = el('cameraFacing'), quality = el('cameraQuality'), options = el('cameraOptions');
  var format = el('cameraFormat'), savedFormat = el('takeFormat');
  var notice = el('cameraNotice'), label = el('readingMoreLabel'), panel = el('readingMore');
  var profiles = {'720':{w:1280,h:720,bps:3500000},'1080':{w:1920,h:1080,bps:8000000},'2160':{w:3840,h:2160,bps:24000000}};
  var requested = null;
  var mimeTypes = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
  var maxBytes = 125 * 1024 * 1024, maxTime = 7 * 60 * 1000;
  function supported() {
    return Boolean(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && window.URL && window.URL.createObjectURL);
  }
  function setNotice(value) { notice.textContent = value || ''; notice.hidden = !value; }
  function message(value, attention) { status.textContent = value; if (attention) setNotice(value); }
  function takeLabel(ready) {
    take.textContent = ready ? 'Запись' : 'Камера';
    take.setAttribute('aria-label', ready ? 'Начать запись' : 'Включить камеру');
  }
  function toggleTakeLabel(value) {
    label.textContent = value ? 'Дубль' : 'Ещё';
    label.classList.toggle('has-take',value);
  }
  function lockSettings(value) { facing.disabled = quality.disabled = value; }
  function displayFormat(value, warning) {
    format.textContent = value; format.classList.toggle('warning', Boolean(warning)); format.hidden = !value;
  }
  function videoSettings(track) { return typeof track.getSettings === 'function' ? track.getSettings() : {}; }
  function dimensions(width, height) { return width && height ? width + ' × ' + height : ''; }
  function refreshFormat() {
    if (!stream || !requested) return;
    var settings = videoSettings(stream.getVideoTracks()[0]);
    var width = settings.width || raw.videoWidth, height = settings.height || raw.videoHeight;
    var size = dimensions(width,height), fps = settings.frameRate;
    var notes = [], warning = false;
    var smaller = Boolean(size && (Math.min(width,height) < requested.profile.h || Math.max(width,height) < requested.profile.w));
    var wrongCamera = settings.facingMode && settings.facingMode !== requested.facing;
    raw.classList.toggle('mirrored', (settings.facingMode || requested.facing) === 'user');
    if (!size) { notes.push('Браузер пока не сообщил разрешение камеры.'); warning = true; }
    else if (smaller) {
      notes.push('Выбрано ' + requested.label + ', но камера даёт меньше.'); warning = true;
    }
    if (wrongCamera) {
      notes.push('Выбранная камера недоступна. Браузер открыл другую.'); warning = true;
    } else if (!settings.facingMode && requested.facing === 'environment') {
      notes.push('Проверьте в предпросмотре, что включилась задняя камера.');
    }
    if (requested.profile.h === 2160) notes.push('4K лучше использовать для коротких дублей: лимит файла 125 МиБ.');
    displayFormat((size ? 'Камера: ' + size + (fps ? ', ' + Math.round(fps) + ' кадр/с' : '') + '. ' : '') + notes.join(' '),warning);
    if (!recorder && !finishing && !options.hidden) setNotice(smaller ? 'Камера: ' + size + '. Ниже выбранного качества.' :
      wrongCamera ? 'Выбранная камера недоступна.' : !size ? 'Уточняю разрешение камеры…' : '');
  }
  function releaseCamera() {
    var old = stream; stream = null;
    displayFormat('',false); setNotice(''); raw.pause(); raw.srcObject = null; preview.hidden = true; previewToggle.hidden = true;
    if (old) old.getTracks().forEach(function (track) { track.stop(); });
  }
  function discard() {
    if (url) window.URL.revokeObjectURL(url);
    url = ''; file = null; exported = false; toggleTakeLabel(false);
    savedFormat.hidden = true; savedFormat.textContent = ''; review.pause(); review.removeAttribute('src'); review.load();
    download.removeAttribute('href'); result.hidden = true; share.hidden = true;
    var details = result.querySelector('details');
    if (details) details.removeAttribute('open');
  }
  function captureError(error) {
    var name = error && error.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'Разрешите камеру и микрофон в Safari. Обычный суфлёр доступен без разрешений.';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'Камера или микрофон не найдены. Можно использовать суфлёр без записи.';
    return 'Не удалось включить камеру и микрофон. Попробуйте открыть «Пюпитр» в Safari или снимайте на другом устройстве.';
  }
  function openCamera(then, failed) {
    if (opening || stream) return;
    opening = true; lockSettings(true); var gen = ++generation;
    requested = {facing:facing.value, profile:profiles[quality.value] || profiles['1080'],
      label:quality.options[quality.selectedIndex].textContent};
    function getVideo(exact) {
      return navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { facingMode: exact ? {exact:requested.facing} : {ideal:requested.facing},
          width:{ideal:requested.profile.w}, height:{ideal:requested.profile.h}, frameRate:{ideal:30} }
      });
    }
    Promise.resolve().then(function () { if (gen === generation) return getVideo(true); }).catch(function (error) {
      if (gen === generation && error && /^(OverconstrainedError|ConstraintNotSatisfiedError|NotFoundError)$/.test(error.name))
        return getVideo(false);
      throw error;
    }).then(function (value) {
      if (gen !== generation) { if (value) value.getTracks().forEach(function (track) { track.stop(); }); return; }
      opening = false; lockSettings(false);
      if (!value.getAudioTracks().length || !value.getVideoTracks().length) {
        value.getTracks().forEach(function (track) { track.stop(); }); failed(captureError({name:'NotFoundError'})); return;
      }
      stream = value;
      stream.getTracks().forEach(function (track) {
        track.addEventListener('ended',function () {
          if (stream !== value) return;
          if (recorder) stop('Камера или микрофон отключились.');
          else { releaseCamera(); message('Камера или микрофон отключились. Попробуйте снова.',true); takeLabel(false); take.disabled = false; hooks.cancel(); }
        });
      });
      then();
      if (stream !== value) return;
      raw.srcObject = value; refreshFormat(); preview.hidden = false; previewToggle.hidden = false;
      previewToggle.textContent = 'Скрыть камеру';
      var playResult = raw.play();
      if (playResult && playResult.catch) playResult.catch(function () {});
    }).catch(function (error) {
      if (gen !== generation) return;
      opening = false; lockSettings(false); releaseCamera(); failed(captureError(error));
    });
  }
  function prepare(ready, failed) {
    if (!supported()) { failed('Этот браузер не поддерживает запись видео. Обычный суфлёр по-прежнему работает.'); return; }
    openCamera(function () {
      mode = true; tray.hidden = false; el('cameraPanel').hidden = false; take.hidden = false; take.disabled = false; takeLabel(true);
      el('reading').classList.add('camera-layout'); message('Проверьте кадр, затем нажмите «Начать запись».');
      ready();
    },failed);
  }
  function countdownStarted() { panel.removeAttribute('open'); setNotice(''); take.disabled = true; lockSettings(true); options.hidden = true; message('Приготовьтесь. Запись и прокрутка начнутся после отсчёта.'); }
  function countdownCancelled() {
    if (mode && !recorder && !finishing) { take.disabled = false; lockSettings(false); options.hidden = false; refreshFormat(); message('Готово к записи.'); }
  }
  function formatTime(ms) {
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    return m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  function makeRecorder() {
    var Recorder = window.MediaRecorder;
    var settings = videoSettings(stream.getVideoTracks()[0]);
    var width = settings.width || raw.videoWidth, height = settings.height || raw.videoHeight;
    var shorter = width && height ? Math.min(width,height) : requested.profile.h;
    var bps = shorter >= 2000 ? profiles['2160'].bps : shorter >= 1000 ? profiles['1080'].bps : profiles['720'].bps;
    for (var i = 0; i < mimeTypes.length; i += 1) {
      try {
        if (typeof Recorder.isTypeSupported === 'function' && Recorder.isTypeSupported(mimeTypes[i]))
          return new Recorder(stream,{mimeType:mimeTypes[i],videoBitsPerSecond:bps,audioBitsPerSecond:128000});
      } catch (_) {}
    }
    try { return new Recorder(stream,{videoBitsPerSecond:bps,audioBitsPerSecond:128000}); }
    catch (_) { return new Recorder(stream); }
  }
  function record() {
    if (!mode || !stream || recorder || finishing) return false;
    var current;
    chunks = []; bytes = 0; stopMessage = '';
    try {
      current = makeRecorder();
      current.ondataavailable = function (e) {
        if (recorder !== current || !e.data || !e.data.size) return;
        chunks.push(e.data); bytes += e.data.size;
        if (bytes >= maxBytes) stop('Достигнут лимит размера одного дубля.');
      };
      current.onstop = function () { if (recorder === current) done(current); };
      current.onerror = function () { if (recorder === current) stop('Браузер прервал запись.'); };
      recorder = current;
      current.start(1000);
    } catch (_) {
      recorder = null; releaseCamera(); take.disabled = false; takeLabel(false); lockSettings(false); options.hidden = false;
      message('Запись не запустилась. Попробуйте заново или продолжите без записи.',true); return false;
    }
    started = Date.now(); time.textContent = '0:00'; time.hidden = false;
    stopButton.hidden = false; take.hidden = true;
    message('Идёт запись');
    clock = setInterval(function () {
      var elapsed = Date.now() - started;
      time.textContent = formatTime(elapsed);
      if (elapsed >= maxTime) stop('Один дубль ограничен семью минутами.');
    },250);
    return true;
  }
  function stop(reason) {
    if (!recorder || finishing) return;
    finishing = true; stopMessage = typeof reason === 'string' ? reason : '';
    stopButton.hidden = true; message('Завершаю запись…',true);
    if (clock) clearInterval(clock);
    clock = 0; hooks.pause();
    try { if (recorder.state !== 'inactive') recorder.stop(); else done(recorder); }
    catch (_) { done(recorder); }
  }
  function done(current) {
    if (!current) return;
    var endReason = stopMessage, tracksType = (chunks[0] && chunks[0].type) || current.mimeType || '';
    recorder = null; finishing = false;
    if (clock) clearInterval(clock);
    clock = 0; stopButton.hidden = true; time.hidden = true;
    hooks.pause(); releaseCamera(); discard(); lockSettings(false); options.hidden = false;
    if (chunks.length) {
      var type = tracksType.split(';')[0] || 'video/mp4';
      var name = 'pupitr-tekst-' + hooks.slot() + '-' + new Date().toISOString().replace(/[:.]/g,'-') + (type === 'video/webm' ? '.webm' : '.mp4');
      var blob = new Blob(chunks,{type:type});
      url = window.URL.createObjectURL(blob);
      if (typeof window.File === 'function') { try { file = new window.File([blob],name,{type:type}); } catch (_) {} }
      review.src = url; download.href = url; download.download = name;
      share.hidden = true;
      if (file && navigator.share && navigator.canShare) {
        try { share.hidden = !navigator.canShare({files:[file]}); } catch (_) {}
      }
      result.hidden = false; toggleTakeLabel(true);
      message((endReason ? endReason + ' ' : '') + 'Дубль готов.',Boolean(endReason));
    } else message((endReason ? endReason + ' ' : '') + 'Видео не сохранилось. Запишите новый дубль.',true);
    chunks = []; bytes = 0; take.hidden = false; take.disabled = false; takeLabel(false);
  }
  function leave() {
    if (!mode) return true;
    if (recorder || finishing) { message('Сначала остановите запись.',true); return false; }
    if (url && !exported && !window.confirm('Выйти и удалить несохранённый дубль?')) return false;
    mode = false; opening = false; generation += 1; lockSettings(false); options.hidden = false;
    releaseCamera(); discard(); tray.hidden = true; el('cameraPanel').hidden = true; el('reading').classList.remove('camera-layout'); return true;
  }
  function closeForPage() {
    generation += 1; opening = false;
    if (recorder && !finishing) stop('Страница была закрыта.');
    releaseCamera();
  }
  function init(callbacks) {
    hooks = callbacks;
    function openPreview() {
      if (recorder || finishing || opening) return;
      releaseCamera(); take.disabled = true; message('Включаю камеру…');
      openCamera(function () {
        take.disabled = false; takeLabel(true);
        message('Проверьте кадр, затем нажмите «Начать запись».');
      }, function (error) {
        take.disabled = false; takeLabel(false); message(error,true);
      });
    }
    facing.onchange = quality.onchange = openPreview;
    raw.addEventListener('loadedmetadata',refreshFormat);
    raw.addEventListener('resize',refreshFormat);
    review.addEventListener('loadedmetadata',function () {
      var size = dimensions(review.videoWidth, review.videoHeight);
      if (size && url) { savedFormat.textContent = 'Размер кадра в файле: ' + size + '.'; savedFormat.hidden = false; }
    });
    take.onclick = function () {
      if (recorder || finishing || opening || take.disabled) return;
      if (!stream) { openPreview(); return; }
      if (url && !exported && !window.confirm('Удалить несохранённый дубль и начать новый?')) return;
      discard(); hooks.start();
    };
    stopButton.onclick = function () { stop(); };
    previewToggle.onclick = function () {
      if (!stream) return;
      preview.hidden = !preview.hidden;
      previewToggle.textContent = preview.hidden ? 'Показать камеру' : 'Скрыть камеру';
    };
    el('deleteTake').onclick = function () {
      if (!url || recorder || finishing) return;
      var question = exported
        ? 'Удалить дубль из суфлёра? Сохранённые копии останутся на устройстве.'
        : 'Удалить несохранённый дубль? Восстановить его не получится.';
      if (!window.confirm(question)) return;
      discard(); setNotice(''); message('Дубль удалён из суфлёра.');
      if (!take.disabled) take.focus();
    };
    download.onclick = function () { if (url) exported = true; };
    share.onclick = function () {
      var shared = file;
      if (shared && navigator.share) navigator.share({files:[shared]}).then(function () { if (file === shared) exported = true; }).catch(function () {});
    };
    document.addEventListener('visibilitychange',function () {
      if (document.hidden && recorder) stop('Запись остановлена при сворачивании приложения.');
    });
    window.addEventListener('pagehide',closeForPage);
    window.addEventListener('beforeunload',function (e) {
      if (recorder || finishing || url && !exported) { e.preventDefault(); e.returnValue = ''; }
    });
  }
  window.PupitrRecorder = { supported:supported, init:init, prepare:prepare, record:record, leave:leave,
    countdownStarted:countdownStarted, countdownCancelled:countdownCancelled };
}());
