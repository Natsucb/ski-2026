// Garde une copie du site pour l'ouvrir même sans réseau au chalet.
// Réseau d'abord (toujours la dernière version), copie en secours.
const CACHE = "ski-v2";
const SHELL = ["./", "index.html", "app.js?v=2", "souvenirs.js?v=1", "album-ui.js?v=1", "trips.js?v=1", "album.css?v=1", "album.html", "manifest.webmanifest", "icon-192.png", "apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const mine = u.origin === location.origin;
  const lib = /www\.gstatic\.com|fonts\.(googleapis|gstatic)\.com/.test(u.host);
  if (!mine && !lib) return;
  e.respondWith(fetch(e.request, mine ? { cache: "no-cache" } : {}).then(r => {
    if (r.ok || r.type === "opaque") { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("./"))));
});
