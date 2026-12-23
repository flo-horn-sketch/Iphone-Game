// keeps the game playable without a connection; pages and scripts are refreshed whenever there is one
const C = "rennen-1", F = ["./", "index.html", "x86.js", "runtime.js", "launch.js", "manifest.json", "icon.png", "GeneRally_12d.zip"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("rennen-") && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => { if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return; if (e.request.url.endsWith(".zip")) return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
