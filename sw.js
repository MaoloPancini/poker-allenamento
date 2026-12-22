// Tiene l'app sul telefono: si apre sempre dalla copia salvata (subito, anche senza internet)
// e intanto, se c'è rete, scarica la versione nuova per la prossima apertura.
// Quando si pubblica una nuova versione, cambiare VERSIONE.
const VERSIONE = "poker-0.2.1";
const FILE = ["./", "index.html", "style.css", "engine.js", "app.js", "manifest.webmanifest",
  "icone/apple-touch-icon.png", "icone/icona-192.png", "icone/icona-512.png"];

self.addEventListener("install", e => {
  // cache: "reload" evita di salvare copie vecchie prese dalla memoria del browser.
  e.waitUntil(caches.open(VERSIONE)
    .then(c => c.addAll(FILE.map(f => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSIONE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** Scarica dalla rete e aggiorna la copia salvata. Le risposte con reindirizzamenti non si salvano (Safari le rifiuta). */
function aggiorna(req) {
  return fetch(req).then(r => {
    if (r.ok && !r.redirected && r.type === "basic") {
      const copy = r.clone();
      caches.open(VERSIONE).then(c => c.put(req, copy));
    }
    return r;
  });
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const pagina = req.mode === "navigate";
  e.respondWith(caches.open(VERSIONE).then(async c => {
    // Le pagine aperte dall'icona puntano sempre alla stessa app: si usa la copia di index.html.
    const salvata = pagina
      ? (await c.match("./")) || (await c.match("index.html"))
      : await c.match(req, { ignoreSearch: true });
    const rete = aggiorna(pagina ? new Request("./", { cache: "no-cache" }) : req);
    if (salvata) {
      rete.catch(() => {}); // senza rete va bene così
      return salvata;
    }
    return rete.catch(() => new Response(
      "<!DOCTYPE html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
      + "<body style='background:#0E2A20;color:#fff;font:17px -apple-system,sans-serif;padding:40px 24px'>"
      + "<h2>Poker Allenamento</h2><p>Serve internet per la prima apertura. Riprova quando sei connesso.</p>",
      { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  }));
});
