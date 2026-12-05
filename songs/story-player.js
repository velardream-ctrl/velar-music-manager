(function () {
  'use strict';

  var player = document.getElementById('story-player');
  var topButton = document.getElementById('story-play-from-top');
  if (player && topButton) {
    var button = player.querySelector('[data-spotify-track]');
    var track = button.getAttribute('data-spotify-track');
    if (/^[A-Za-z0-9]{22}$/.test(track)) {
      var frame;
      var controls = document.getElementById('story-player-controls');
      player.hidden = topButton.hidden = false;
      document.body.classList.add('has-story-player');
      function openPlayer() {
        if (frame) { frame.focus(); return; }
        frame = document.createElement('iframe');
        frame.title = 'Плеер Spotify';
        frame.src = 'https://open.spotify.com/embed/track/' + track + '?theme=0';
        frame.setAttribute('allow', 'encrypted-media');
        player.classList.add('story-player-open');
        document.body.classList.add('has-story-player-open');
        controls.replaceChild(frame, button);
        topButton.textContent = 'К плееру';
        frame.focus();
      }
      topButton.onclick = button.onclick = openPlayer;
    }
  }

  function revealLyrics() {
    var lyrics = document.getElementById('lyrics');
    if (lyrics && window.location.hash === '#lyrics') {
      lyrics.open = true;
      lyrics.scrollIntoView();
    }
  }
  window.addEventListener('hashchange', revealLyrics);
  revealLyrics();

  var slot = document.getElementById('story-text-slot');
  var song = document.querySelector('[data-story-links]');
  if (!slot || !song || !window.fetch) return;
  var links = JSON.parse(song.getAttribute('data-story-links'));
  var endpoint = 'https://firestore.googleapis.com/v1/projects/velardream-records-studio/databases/(default)/documents/vmm_public_pages/landing';
  fetch(endpoint + '?mask.fieldPaths=content.hero.songStories.publicTexts', {cache:'no-store'}).then(function (response) {
    return response.ok ? response.json() : null;
  }).then(function (documentData) {
    if (!documentData || !documentData.fields || !documentData.fields.content) return;
    var hero = documentData.fields.content.mapValue.fields.hero.mapValue.fields;
    var stories = hero.songStories.mapValue.fields.publicTexts;
    if (!stories || !stories.arrayValue) return;
    var match = (stories.arrayValue.values || []).map(function (row) {
      return row.mapValue.fields;
    }).filter(function (row) {
      return row.approved && row.approved.booleanValue === true && row.url &&
        links.indexOf(row.url.stringValue) >= 0 && row.text && typeof row.text.stringValue === 'string';
    })[0];
    if (!match) return;
    var existing = document.getElementById('lyrics');
    var expanded = existing && existing.open;
    slot.textContent = '';
    if (!match.text.stringValue.trim()) return;
    var details = document.createElement('details');
    details.id = 'lyrics';
    details.className = 'story-lyrics';
    var summary = document.createElement('summary');
    summary.textContent = 'Показать текст песни';
    var body = document.createElement('div');
    body.textContent = match.text.stringValue;
    details.open = Boolean(expanded);
    details.appendChild(summary);
    details.appendChild(body);
    slot.appendChild(details);
    revealLyrics();
  }).catch(function () {});
}());
