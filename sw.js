// Mon fer : fonctionne hors ligne (réseau d'abord pour la page, cache sinon)
const C = 'mon-fer-v4';
const CORE = ['./', 'index.html', 'app.js', 'data.js', 'emb.json','ciqual.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  // le modèle d'IA (environ 150 Mo) est déjà mis en cache par la bibliothèque elle-même
  if (/huggingface\.co|hf\.co|xethub/.test(new URL(r.url).hostname)) return;
  e.respondWith(fetch(r).then(res => {
    if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
