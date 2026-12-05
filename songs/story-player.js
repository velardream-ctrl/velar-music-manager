(function () {
  'use strict';

  var player = document.getElementById('story-player');
  if (player) {
    var button = player.querySelector('[data-spotify-track]');
    var track = button.getAttribute('data-spotify-track');
    if (/^[A-Za-z0-9]{22}$/.test(track)) {
      player.hidden = false;
      button.onclick = function () {
        var frame = document.createElement('iframe');
        frame.title = 'Плеер Spotify';
        frame.src = 'https://open.spotify.com/embed/track/' + track + '?theme=0';
        frame.setAttribute('allow', 'encrypted-media');
        player.replaceChild(frame, button);
        frame.focus();
      };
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
