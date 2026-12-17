// Lets the game run with no connection once it has been opened: every file is kept in the browser's cache.
// When online the newest files are always fetched, so an update shows up the next time the game is opened.
// The number goes up by one with every release, together with VERSION in src/main.js (the number shown on the title screen).
const CACHE = 'braxtonist-42';
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'pets/cat.jpg',
  'fonts/press-start-2p-latin-400-normal.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'vendor/three.module.min.js',
  'vendor/peerjs.min.js',
  'src/net.js',
  'src/beach.js',
  'src/city.js',
  'src/data.js',
  'src/factory.js',
  'src/heroes.js',
  'src/input.js',
  'src/kit.js',
  'src/main.js',
  'src/models.js',
  'src/music.js',
  'src/pets.js',
  'src/ring.js',
  'src/cpu.js',
  'src/robot.js',
  'src/seafront.js',
  'src/sewer.js',
  'src/sfx.js',
  'src/ship.js',
  'src/ui.js',
  'src/world.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
