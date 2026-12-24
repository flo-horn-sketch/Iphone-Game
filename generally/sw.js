// Everything needed to play lives on the device and is served from there first. A new release brings a new
// version line, loads its complete set of files in the background and takes over once all of them are here.
const C = "rennen-49a5b8b5a4", F = ["./", "index.html", "x86.js", "dmath.js", "runtime.js", "launch.js", "net.js", "hd.js", "bilder.bin", "manifest.json", "icon.png", "icon-192.png", "icon-mask.png", "GeneRally_12d.zip"];
self.addEventListener("install", e => e.waitUntil(caches.open(C).then(c => Promise.all(F.map(u => fetch(new Request(u, { cache: "reload" })).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("rennen-") && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(C).then(c => c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
