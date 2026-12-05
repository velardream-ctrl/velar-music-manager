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

  var lyrics = document.getElementById('lyrics');
  if (lyrics) {
    function revealLyrics() {
      if (window.location.hash === '#lyrics') {
        lyrics.open = true;
        lyrics.scrollIntoView();
      }
    }
    window.addEventListener('hashchange', revealLyrics);
    revealLyrics();
  }
}());
