/* VELAR public shell only. NEVER cache authenticated API responses or personal lyrics here. ES5 compatible. */
'use strict';
var CACHE_PREFIX = 'velar-public-shell-';
var CACHE_NAME = CACHE_PREFIX + 'v107' + '-shared-skins-groups2-owner-skin-song-amethyst-stories-coverage1-moods1' + '-smart201-clips' + '-progress184' + '-analytics186' + '-velar188' + '-tab189' + '-tab189' + '-bubble190-typing191-ai196-gateway199-live202-lab203-usage204-forum-run205-classic-playlist-run206-shared-resonance-run207-responsive-album210-order211-navigation212-order-mood-review1-mp3Statistics1-homeAnchors1-storyPages1-publicLyrics1-showcase-promo1-school1-catalogStats2-converter222-center1-songPage1-songDetails1-closed1-migrationGroup2-scopedPublic1-pianoNav1-hello20270102';
/* Only private studio SOURCE FILES are cached. Never cache Firestore, Drive files,
   authenticated responses, user lyrics or audio through this Service Worker. */
var STUDIO_PREFIX='velar-studio-shell-';
var STUDIO_CACHE=STUDIO_PREFIX+'v72' + '-groups2-owner-skin-song-amethyst-stories-batch1-coverage1-moods1' + '-smart201-refresh-clips'+'-progress184-run185'+'-analytics186' + '-velar188' + '-reports191-ai192-run193-catalog194-fallback195-budget198-run205-classic-playlist-album210-order211-admin-converter1-suno-clean1-studio-nav20-a4-balanced1-binding-left1-pdf-name1-author-credit1-binding25mm-order-mood-review1-playerContrast1-seekSpacing1-offlineBytes1-batchConverter218-searchStatistics1-publicLyrics1-showcase-promo1-school1-catalogStats2-converter222-center1-songDetails1-glm20270102';
var STUDIO_ASSETS=[
  './studio/','./studio/index.html','./studio/studio.css?v=32','./studio/artist-choices.js?v=1','./studio/artist-track-links.js?v=1','./studio/artist-image-editor.js?v=1','./studio/title-language.js?v=2', './studio/landing-merge.js?v=1',
  './studio/song-distribution.js?v=3','./studio/story-batch.js?v=3&songDetails=1','./studio/song-detail-editor.js?v=3','./song-details-store.js?v=1','./song-details-store.js?v=2','./studio/existing-links-reconcile.js?v=1','./ai-fallback.js?v=1','./studio/ai-public-catalog.js?v=1','./studio/ai-lab.js?v=5&layout=203&usage=204&glm=20270102', './catalog-stats.js?v=2', './landing-schema.js?v=40&clips=1&carousel=201&heroSong=194&orderMood=1&publicLyrics=1&catalogStats=1&scopedMode=1&songDetails=1', './studio/album-auto-match.js?v=2', './studio/landing-editor.js?v=55&fix=185&analytics=189&reports=191&ai=192&carousel=201&clips=1&heroSong=194&albumCode=209&albumMatch=210&albumOrder=211&orderMood=1&statistics=1&publicLyrics=1&catalogStats=1&scopedMode=1&songDetails=1',
  './studio/recordings.css?v=14','./studio/offline-admin.js?v=1','./studio/offline-lyrics-sync.js?v=1','./studio/studio.js?v=23&statistics=1&catalogStats=1','./studio/showcase-editor.js?v=2','./studio/showcase-editor.css?v=1','./studio/analytics-report.js?v=2','./studio/search-statistics.js','./studio/statistics.css',
  './studio/import.js?v=1','./studio/workflows.js?v=15',
  './studio/lyrics-tools.js?v=7','./studio/print-export.js?v=6',
  './studio/offline-repertoire.js?v=4','./studio/offline-cloud-sync.js?v=1','./studio/recordings.js?v=15',
  './studio/firebase-config.js'
];
var SDK_ASSETS=[
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-firestore.js'
];
function allowStudioStatic(url){
  return STUDIO_ASSETS.some(function(path){
    return new URL(path,self.registration.scope).href===url;
  });
}
function allowFirebaseSdk(url){return SDK_ASSETS.indexOf(url)!==-1;}
function studioNavigation(url){
  var base=new URL('./studio/',self.registration.scope);
  return url.origin===base.origin&&(url.pathname===base.pathname||url.pathname===base.pathname+'index.html');
}
var ASSETS = [
  './radio/', './radio/index.html', './radio/station.js', './radio/station.css', './radio/manifest.webmanifest',
  './', './index.html', './assets/school-nav.js?v=1', './artist.html', './artist-detail.css?v=3', './artist-detail.js?v=5&songPage=1&songDetails=1', './app/', './app/index.html',
  './home-skin.js?v=3','./song-details-store.js?v=1','./song-details-store.js?v=2','./songs/story-pages.js?v=2','./song-stories.js?v=3&songPage=1&songDetails=1&closed=1','./amethyst.css?v=3','./home-skin.css?cms=205','./assets/spotify-3u4nP80fuKrYdfpM7AipMK.jpg',
  './style.css', './style.css?v=89&consent=190&clips=1&songPage=1&songDetails=1', './style.css?v=89&consent=190&clips=1&cms=205&songPage=1&songDetails=1&hello=20270102', './main.js', './catalog-stats.js?v=2', './landing-schema.js?v=40&clips=1&heroSong=194&orderMood=1&publicLyrics=1&catalogStats=1&songDetails=1', './image-loading.js?v=1', './public-offline.js?v=1', './playlist-resonance.js?v=2', './youtube-compat.js?v=2', './analytics-public.js?v=1&privacy=191&statistics=1', './landing-public.js?v=68&clips=1&orderMood=1&statistics=1&anchors=1&catalogStats=1&songPage=1&songDetails=1&closed=1', './landing-public.js?v=67&clips=1&orderMood=1&songPage=1&songDetails=1&closed=1', './universe.js?v=7&closed=1', './smart-navigation.js?v=1', './public-song-ui.js?v=26&clips=1&songPage=1&songDetails=1', './albums-public.js?v=4&tracklist=210&order=211&closed=1', './languages-public.js?v=3', './topics-public.js?v=4&closed=1', './genres-public.js?v=2', './velar-faq-engine.js?v=3', './site-navigation-catalog.js?v=1', './ai-fallback.js?v=1', './velar-assistant.js?v=16&consent=190&typing=191&ai=196&hint=197&gateway=199&usage=204&hello=20270102', './living-art.js?v=8', './manifest.webmanifest',
  './assets/velar-radio-icon-gold-bold.png', './assets/velar-radio-icon-gold-bold.webp', './assets/velar-radio-icon-gold.webp', './assets/velar-radio-icon.webp', './favicon.svg', './favicon.svg?v=2', './assets/velardream-crystal.png', './assets/velardream-symbol.svg', './assets/velardream-app-icon-192.png', './assets/velardream-app-icon-512.png','./assets/dj-velar-expressions.jpg'
];
function isPublicAsset(url) {
  var allowed = false;
  ASSETS.forEach(function (path) {
    if (new URL(path, self.registration.scope).href === url) allowed = true;
  });
  return allowed;
}
self.addEventListener('install', function (event) {
  event.waitUntil(Promise.all([
    caches.open(CACHE_NAME).then(function(cache){return cache.addAll(ASSETS.map(function(asset){return new Request(asset,{cache:"reload"});}));}),
    caches.open(STUDIO_CACHE).then(function(cache){
      return Promise.all(STUDIO_ASSETS.concat(SDK_ASSETS).map(function(asset){
        return cache.add(STUDIO_ASSETS.indexOf(asset)>=0?new Request(asset,{cache:"reload"}):asset).catch(function(){return null;});
      }));
    })
  ]).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (key) {
      if ((key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) ||
          (key.indexOf(STUDIO_PREFIX) === 0 && key !== STUDIO_CACHE)) {
        return caches.delete(key);
      }
    }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (allowStudioStatic(url.href) || allowFirebaseSdk(url.href) || studioNavigation(url)) {
    // Only exact allowlisted source URLs. Never cache Google Drive/Firestore
    // responses, authenticated APIs, dynamic data or uploaded audio.
    event.respondWith(caches.open(STUDIO_CACHE).then(function(cache){
      if(req.mode==='navigate'){
        return fetch(req,{cache:'no-cache'}).then(function(response){
          if(response&&response.ok){var copy=response.clone();event.waitUntil(cache.put(req,copy));}
          return response;
        }).catch(function(){return cache.match(req).then(function(found){
          return found||cache.match(new URL('./studio/',self.registration.scope).href);
        });});
      }
      return cache.match(req).then(function(found){
        return found||fetch(req).then(function(response){
          if(response&&response.ok){var copy=response.clone();event.waitUntil(cache.put(req,copy));}
          return response;
        });
      });
    }));
    return;
  }
  var artistShell=new URL('./artist.html',self.registration.scope);
  var artistPage=url.origin===artistShell.origin && url.pathname===artistShell.pathname && req.mode==='navigate';
  if (url.origin !== self.location.origin || (!isPublicAsset(url.href) && !artistPage)) return;
  if(artistPage){
    // Query URLs share a single approved public shell. No Firestore response is cached.
    event.respondWith(fetch(req).catch(function(){return caches.match(artistShell.href);}));
    return;
  }
  if (req.mode === 'navigate' || url.pathname.slice(-10) === '/style.css') {
    // Network-first for public HTML and stylesheets; cached fallback when disconnected.
    event.respondWith(fetch(req,{cache:'no-cache'}).then(function (response) {
      if (response && response.ok && response.type === 'basic') {
        var copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
          return cache.put(req, copy);
        }));
      }
      return response;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  event.respondWith(caches.match(req).then(function (cached) {
    return cached || fetch(req).then(function (response) {
      if (response && response.ok && response.type === 'basic') {
        var copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
          return cache.put(req, copy);
        }));
      }
      return response;
    });
  }));
});
