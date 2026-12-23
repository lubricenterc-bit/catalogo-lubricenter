const CACHE_NAME = 'lubricenter-v2';
const urlsToCache = [
  './',
  './index.html',
  './logo.png',
  './icon-192.png',
  './icon-512.png',
  './datos.json'
];

// Recursos estáticos locales servidos cache-first
const STATIC_ASSETS = ['logo.png', 'icon-192.png', 'icon-512.png'];

// Instalar el Service Worker
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .then(() => self.skipWaiting())
  );
});

// Eliminar cachés de versiones anteriores
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function fileName(url) {
  return url.pathname.split('/').pop();
}

function isHtmlRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers.get('accept') || '';
  return accept.includes('text/html') || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
}

// Network-first: con conexión entrega lo fresco y actualiza la caché;
// sin conexión responde con la copia cacheada (ignorando la query ?v=).
function networkFirst(request, cacheKey) {
  return fetch(request)
    .then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME)
          .then(cache => cache.put(cacheKey, copy))
          .catch(() => {});
      }
      return response;
    })
    .catch(() =>
      caches.match(cacheKey, { ignoreSearch: true })
        .then(cached => cached || caches.match(request, { ignoreSearch: true }))
        .then(cached => cached || (request.mode === 'navigate'
          ? caches.match('./index.html')
          : undefined))
        .then(cached => cached || new Response('Sin conexión', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        }))
    );
}

// Cache-first para recursos estáticos locales
function cacheFirst(request) {
  return caches.match(request).then(cached => {
    if (cached) return cached;
    return fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME)
          .then(cache => cache.put(request, copy))
          .catch(() => {});
      }
      return response;
    });
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const name = fileName(url);

  if (name === 'datos.json') {
    // Guardar sin query string para que ?v=${ts} no genere entradas nuevas
    const cacheKey = new Request(url.origin + url.pathname);
    event.respondWith(networkFirst(request, cacheKey));
    return;
  }

  if (isHtmlRequest(request, url)) {
    const cacheKey = new Request(url.origin + url.pathname);
    event.respondWith(networkFirst(request, cacheKey));
    return;
  }

  if (STATIC_ASSETS.includes(name)) {
    event.respondWith(cacheFirst(request));
  }
  // El resto de peticiones pasan directo a la red
});
