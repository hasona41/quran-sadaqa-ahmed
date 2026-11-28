const CACHE = 'quranmemorial-v1';
const MEDIA = 'quranmemorial-media-v1';
const SHELL = ['./', 'index.html', 'styles.css?v=1', 'app.js?v=1', 'data.js?v=1', 'photo.js?v=1', 'icon.svg', 'manifest.webmanifest'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== MEDIA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
/* Serve a byte range out of a fully cached surah so offline streaming works */
async function rangedFrom(hit, request) {
  const range = request.headers.get('range');
  if (!range) return hit;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const blob = await hit.blob();
  const size = blob.size;
  let start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
  let end = m && m[2] !== '' ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
  if (m && m[1] === '' && m[2] !== '') { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
  if (isNaN(start) || isNaN(end) || start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
      'Content-Length': String(end - start + 1)
    }
  });
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin === location.origin && /\/amb\//.test(url.pathname)) {
    /* scene recordings: cache-first so they play instantly and work offline */
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
      if (hit) return rangedFrom(hit, e.request);
      return fetch(e.request).then(res => {
        if (res.ok) { const copy = res.clone(); c.put(e.request, copy).catch(() => {}); }
        return res;
      });
    })));
    return;
  }
  if (url.origin === location.origin) {
    /* network-first: fresh copy when online, cache as offline fallback */
    e.respondWith(fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html'))));
    return;
  }
  if (FONT_HOSTS.indexOf(url.hostname) >= 0) {
    /* fonts: cache-first so the UI keeps its look offline */
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    })));
    return;
  }
  if (/\.mp3(\?|$)/i.test(url.pathname)) {
    /* surah audio: play from the saved copy when there is one, else stream */
    e.respondWith(caches.open(MEDIA).then(c => c.match(e.request.url)).then(hit => {
      if (hit) return rangedFrom(hit, e.request);
      return fetch(e.request);
    }));
    return;
  }
});
