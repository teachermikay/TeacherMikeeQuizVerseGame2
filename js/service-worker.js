const CACHE_NAME = 'quizverse-premium-v2';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './css/responsive.css',
  './css/animations.css',
  './ASSETS/crown-gold.svg',
  './ASSETS/crystal-cyan.svg',
  './ASSETS/mascot-dragon.svg',
  './ASSETS/mascot-phoenix.svg',
  './ASSETS/mascot-unicorn.svg',
  './js/supabase-config.js',
  './js/app.js',
  './js/quiz-editor.js',
  './js/lobby.js',
  './js/game-engine.js',
  './js/team-powerups.js',
  './js/results.js',
  './js/audio-fx.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
