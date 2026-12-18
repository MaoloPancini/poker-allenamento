// Tiene l'app sul telefono: dopo la prima apertura funziona anche senza internet.
// Quando si pubblica una nuova versione, cambiare VERSIONE.
const VERSIONE = "poker-0.2.0";
const FILE = ["./", "index.html", "style.css", "engine.js", "app.js", "manifest.webmanifest",
  "icone/apple-touch-icon.png", "icone/icona-192.png", "icone/icona-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSIONE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Prima prova la rete (così arrivano gli aggiornamenti), senza rete usa la copia salvata.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && new URL(e.request.url).origin === location.origin) {
      const copy = r.clone();
      caches.open(VERSIONE).then(c => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
