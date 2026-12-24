// Vermittlung für GeneRally online: Wer denselben Raumcode nennt, bekommt alles, was die anderen im Raum senden.
// Der Server kennt das Spiel nicht und speichert nichts.
const http = require("http"), { WebSocketServer } = require("ws");
const ok = o => !o || /^https:\/\/flo-horn-sketch\.github\.io$/.test(o) || (!process.env.VERCEL && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
const rooms = new Map(), inst = Math.random().toString(36).slice(2, 8);
const server = http.createServer((q, r) => { r.setHeader("content-type", "text/plain"); r.setHeader("access-control-allow-origin", "*"); r.setHeader("cache-control", "no-store"); r.end("GeneRally-Vermittlung bereit"); });
const wss = new WebSocketServer({ server, maxPayload: 70000, perMessageDeflate: false, verifyClient: i => ok(i.origin) });
wss.on("connection", (ws, q) => {
  const p = new URL(q.url, "http://x").searchParams, code = p.get("r") || "", id = p.get("id") || "", make = p.get("new") === "1", say = (w, o) => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
  if (!/^[A-Z0-9]{4,8}$/.test(code) || !/^[a-z0-9]{6,16}$/.test(id)) return ws.close(4000, "Ungültig");
  let R = rooms.get(code); if (make && R && [...R.keys()].some(k => k !== id)) { say(ws, { t: "taken" }); return ws.close(4001); }
  if (!R) { if (rooms.size > 500) return ws.close(4002, "Voll"); rooms.set(code, R = new Map()); }
  if (R.size >= 6 && !R.has(id)) { say(ws, { t: "full" }); return ws.close(4003); }
  const old = R.get(id); R.set(id, ws); if (old) old.close(4004); // a phone that connects again takes its old place
  say(ws, { t: "hi", inst, peers: [...R.keys()].filter(k => k !== id) }); if (!old) for (const [k, w] of R) if (k !== id) say(w, { t: "in", id });
  let n = 0, since = Date.now(), alive = true; ws.on("pong", () => { alive = true; });
  const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 15000);
  ws.on("message", (d, bin) => {
    const now = Date.now(); if (now - since > 1000) { since = now; n = 0; } if (++n > 400) return ws.close(4005, "Zu viel");
    if (bin) { for (const [k, w] of R) if (k !== id && w.readyState === 1 && w.bufferedAmount < 2e6) w.send(d, { binary: true }); return; }
    let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== "object") return; m.from = id; const s = JSON.stringify(m);
    if (m.to) { const w = R.get(m.to); if (w && w.readyState === 1) w.send(s); } else for (const [k, w] of R) if (k !== id && w.readyState === 1) w.send(s);
  });
  ws.on("error", () => {});
  ws.on("close", () => { clearInterval(beat); if (R.get(id) === ws) { R.delete(id); for (const w of R.values()) say(w, { t: "out", id }); if (!R.size && rooms.get(code) === R) rooms.delete(code); } });
});
module.exports = server;
if (require.main === module) server.listen(+process.env.PORT || 8790, "127.0.0.1", () => console.log("bereit"));
