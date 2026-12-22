/* Страница приложения запоминается телефоном, чтобы открываться без связи.
   Порядок простой: сначала свежая версия из сети, и только если сети нет — сохранённая копия. Поэтому обновления приходят сразу. */
var CACHE = 'stroyka-shell';
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req.url, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req.url).then(function (hit) { return hit || caches.match(new URL('./', self.location.href).href).then(function (home) { return home || Response.error(); }); });
    })
  );
});
