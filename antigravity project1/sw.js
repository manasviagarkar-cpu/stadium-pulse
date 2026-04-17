// ============================================
// THE STADIUM PULSE — Service Worker
// ============================================

const CACHE_NAME = 'stadium-pulse-v1';
const ASSETS = [
    './',
    './index.html',
    './styles/main.css',
    './js/app.js',
    './js/stadium3d.js',
    './js/pathfinder.js',
    './js/heatmap.js',
    './js/ui.js',
    './js/firebase-integration.js',
    './js/offline.js',
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then(names =>
            Promise.all(names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    /* let CDN requests (Three.js) go network-first with cache fallback */
    if (url.hostname.includes('cdn.jsdelivr.net') || url.hostname.includes('fonts.g')) {
        e.respondWith(
            fetch(e.request).then(res => {
                const clone = res.clone();
                caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
                return res;
            }).catch(() => caches.match(e.request))
        );
        return;
    }
    /* local assets: cache-first */
    e.respondWith(
        caches.match(e.request).then(cached => cached || fetch(e.request))
    );
});
