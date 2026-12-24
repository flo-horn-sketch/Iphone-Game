// Racing together over the internet. Every phone runs the whole original race itself; only the pressed buttons travel.
// A step of 20 ms is calculated once the buttons of all drivers for it are known, so everyone sees exactly the same race.
"use strict";
const Net = (() => {
const VER = 1, STEP = 20, ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const rid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return [...a].map(x => (x % 36).toString(36)).join(""); };
const newCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ", a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => A[x % 24]).join(""); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const hash = b => { let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h >>> 0; };

/* the room: a small relay on the web introduces the phones to each other; when a direct connection works, the buttons use that */
class Room {
  constructor(url, on) { this.url = url; this.on = on; this.id = rid(); this.peers = new Map(); this.closed = false; this.code = ""; this.box = new Map(); }
  open(code, make) { this.code = code; return new Promise((ok, no) => { let w; try { w = new WebSocket(`${this.url}?r=${code}&id=${this.id}${make ? "&new=1" : ""}`); } catch (e) { return no(e); } w.binaryType = "arraybuffer"; let up = false; const t = setTimeout(() => { if (!up) { w.close(); no(new Error("Der Server antwortet nicht. Bitte gleich noch einmal versuchen.")); } }, 15000);
    w.onmessage = e => { if (typeof e.data !== "string") { if (this.ws === w) this.on.data(new Uint8Array(e.data)); return; } const m = JSON.parse(e.data);
      if (m.t === "hi") { up = true; clearTimeout(t); const old = this.ws; this.ws = w; if (old && old !== w) { old.onclose = null; old.close(); } this.born = Date.now(); this.inst = m.inst; for (const p of m.peers) this.meet(p); ok(m.peers); }
      else if (m.t === "taken" || m.t === "full") { clearTimeout(t); up = true; no(Object.assign(new Error(m.t === "full" ? "Dieses Rennen ist schon voll." : "vergeben"), { why: m.t })); }
      else if (m.t === "in") this.meet(m.id); else if (m.t === "out") { const p = this.peers.get(m.id); if (p) p.off = Date.now(); this.on.out(m.id); } else if (m.t === "sig") this.signal(m); else this.on.msg(m); };
    w.onclose = () => { clearTimeout(t); if (!up) no(new Error("Der Server ist nicht erreichbar.")); else if (this.ws === w && !this.closed) { this.ws = null; this.again(); } }; w.onerror = () => {}; }); }
  // the relay ends every connection after five minutes at the latest: a new one is ready before that, without a gap
  async again() { if (this.busy || this.closed) return; this.busy = true; for (let i = 0; !this.closed; i++) { try { const others = [...this.peers.values()].filter(p => !p.off).length, seen = await this.open(this.code, false); if (seen.length || !others || i > 5) break; } catch (e) {} await wait(Math.min(4000, 300 * (i + 1))); } this.busy = false; if (!this.closed && this.ws) this.on.back(); }
  tend() { if (this.ws && Date.now() - this.born > 235000) { this.born = Date.now(); this.again(); } }
  say(m, to) { if (to) m.to = to; if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  // buttons: directly where possible, over the relay for the others
  send(b, all) { let relay = false; for (const p of this.peers.values()) { if (p.off && !(p.dc && p.dc.readyState === "open")) continue; if (p.dc && p.dc.readyState === "open" && Date.now() - p.heard < 1500) { try { p.dc.send(b); } catch (e) { relay = true; } } else relay = true; } if ((relay || all) && this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(b); return relay; }
  meet(id) { let p = this.peers.get(id); if (p) { p.off = 0; if (p.dc && p.dc.readyState === "open") return; } else this.peers.set(id, p = { id, heard: 0, off: 0, q: [] }); this.on.in(id); if (typeof RTCPeerConnection === "undefined" || Room.noDirect) return; if (this.id < id) this.dial(p); }
  dial(p) { this.link(p); const dc = p.pc.createDataChannel("t", { ordered: false, maxRetransmits: 0 }); this.wire(p, dc); p.pc.createOffer().then(o => p.pc.setLocalDescription(o)).then(() => this.say({ t: "sig", d: p.pc.localDescription }, p.id)).catch(() => {}); }
  link(p) { if (p.pc) try { p.pc.close(); } catch (e) {} const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); p.q = []; pc.onicecandidate = e => { if (e.candidate) this.say({ t: "sig", c: e.candidate }, p.id); }; pc.ondatachannel = e => this.wire(p, e.channel); }
  wire(p, dc) { p.dc = dc; dc.binaryType = "arraybuffer"; dc.onopen = () => { p.heard = Date.now(); }; dc.onmessage = e => { p.heard = Date.now(); this.on.data(new Uint8Array(e.data)); }; }
  async signal(m) { const p = this.peers.get(m.from); if (!p || typeof RTCPeerConnection === "undefined" || Room.noDirect) return; try { if (m.d) { if (m.d.type === "offer") this.link(p); await p.pc.setRemoteDescription(m.d); for (const c of p.q.splice(0)) await p.pc.addIceCandidate(c); if (m.d.type === "offer") { await p.pc.setLocalDescription(await p.pc.createAnswer()); this.say({ t: "sig", d: p.pc.localDescription }, p.id); } } else if (m.c && p.pc) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(m.c); else p.q.push(m.c); } } catch (e) {} }
  direct(id) { const p = this.peers.get(id); return !!(p && p.dc && p.dc.readyState === "open"); }
  close() { this.closed = true; if (this.ws) this.ws.close(); for (const p of this.peers.values()) if (p.pc) try { p.pc.close(); } catch (e) {} this.peers.clear(); }
}

/* the race: buttons of all drivers, step by step. ids: one per place, in the same order on every phone */
class Race {
  constructor(room, ids, on) { this.room = room; this.ids = ids; this.on = on; this.n = ids.length; this.me = ids.indexOf(room.id); this.in = ids.map(() => new Uint8Array(65536)); this.got = ids.map(() => 0); this.ack = ids.map(() => 0); this.cut = ids.map(() => -1); this.heard = ids.map(() => Date.now()); this.gap = ids.map(() => 0); this.lead = ids.map(() => 0); this.done = 0; this.t = 0; this.D = 4; this.low = 99; this.lowT = 0; this.stall = 0; this.sums = new Map(); this.bad = 0; this.over = false; this.asked = new Map();
    this.last = 0; this.pump = setInterval(() => { this.tend(); }, 60); for (let i = 0; i < this.D; i++) this.put(this.me, i, 0); }
  put(s, i, v) { if (i !== this.got[s]) return; if (i >= this.in[s].length) { const q = new Uint8Array(this.in[s].length * 2); q.set(this.in[s]); this.in[s] = q; } this.in[s][i] = v; this.got[s]++; }
  live(s) { return this.cut[s] < 0; }
  // time to play: how many steps may be calculated now
  clock(dt) { const lag = []; for (let s = 0; s < this.n; s++) if (s !== this.me && this.live(s)) lag.push(((this.got[s] - this.done) - this.lead[s]) / 2); const off = lag.length ? lag.reduce((a, b) => a + b) / lag.length : 0; // above zero: this phone is behind the others
    this.t += Math.min(dt, 100) * (1 + Math.max(-.08, Math.min(.5, Math.abs(off) < .6 ? 0 : off * .04))); if (this.t < (this.done - 1) * STEP) this.t = this.done * STEP; }
  ready(at = this.done) { for (let s = 0; s < this.n; s++) if (this.got[s] <= at && !(this.cut[s] >= 0 && at >= this.cut[s])) return false; return true; }
  // the buttons pressed now count from D steps later; the waiting time follows the quality of the connection
  mine(bits) { while (this.got[this.me] < this.done + this.D) this.put(this.me, this.got[this.me], bits); }
  bits(s) { return this.cut[s] >= 0 && this.done >= this.cut[s] ? 0 : this.in[s][this.done]; }
  took() { this.done++; }
  blame() { return this.ids.map((_, s) => s).filter(s => this.live(s) && s !== this.me && this.got[s] <= this.done); }
  flush(now) { // everything the others have not confirmed yet goes along again, so a lost packet does no harm
    let from = this.got[this.me]; for (let s = 0; s < this.n; s++) if (s !== this.me && this.live(s)) from = Math.min(from, this.ack[s]); const c = Math.min(250, this.got[this.me] - from), b = new Uint8Array(25 + this.n * 5 + c), v = new DataView(b.buffer); b[0] = 7; b[1] = this.me; b[2] = this.n; b[3] = c; v.setUint32(4, from); v.setUint32(8, this.done); const h = this.sum || [0, 0]; v.setUint32(12, h[0]); v.setUint32(16, h[1]); v.setUint32(20, this.tag); this.cut.forEach((x, i) => { if (x >= 0) b[24] |= 1 << i; });
    for (let s = 0; s < this.n; s++) { v.setUint32(25 + s * 5, this.got[s]); v.setInt8(29 + s * 5, Math.max(-100, Math.min(100, this.got[s] - this.done))); } b.set(this.in[this.me].subarray(from, from + c), 25 + this.n * 5); this.room.send(b); this.last = now; }
  data(b) { if (b[0] !== 7 || b.length < 25) return; const s = b[1], n = b[2], c = b[3], v = new DataView(b.buffer, b.byteOffset, b.length); if (s >= this.n || n !== this.n || s === this.me || v.getUint32(20) !== this.tag || b.length < 25 + n * 5 + c) return; if (b[24] >> this.me & 1) return this.on.lost(); this.heard[s] = Date.now(); const from = v.getUint32(4), o = 25 + n * 5; if (this.live(s)) for (let i = Math.max(0, this.got[s] - from); i < c; i++) this.put(s, from + i, b[o + i]);
    const a = v.getUint32(25 + this.me * 5), lead = v.getInt8(29 + this.me * 5); if (a > this.ack[s]) this.ack[s] = a; this.lead[s] = lead; if (lead < this.low) this.low = lead; const q = v.getUint32(12); if (q) this.check(q, v.getUint32(16), s); }
  adapt(now) { if (now - this.lowT < 1000) return; this.lowT = now; if (this.low < 99) { if (this.low <= 0 && this.D < 14) { this.D++; this.good = 0; } else if (this.low >= 3) { if ((this.good = (this.good || 0) + 1) >= 4 && this.D > 2) { this.D--; this.good = 0; } } else this.good = 0; } this.low = 99; }
  mark(step, h) { this.sum = [step, h]; this.sums.set(step, h); if (this.sums.size > 60) this.sums.delete(this.sums.keys().next().value); }
  check(step, h, s) { const m = this.sums.get(step); if (m !== undefined && m !== h && !this.bad) { this.bad = step; this.on.split(step, s); } }
  tend() { if (this.over && Date.now() > this.over) return this.end(); const now = Date.now(); if (now - (this.beat || now) > 2500) { this.heard.fill(now); this.asked.clear(); } this.beat = now; this.room.tend(); // after a sleep of this phone nobody is taken for lost at once
    if (now - this.last > 55) this.flush(now); this.adapt(now);
    // somebody is gone: the first driver still here asks everybody for his last buttons, then the computer takes his car from the same step on all phones
    const gone = s => this.live(s) && s !== this.me && now - this.heard[s] > (this.left && this.left.has(s) ? 400 : 9000); if (this.over) return; let boss = 0; while (boss < this.n && (!this.live(boss) || (boss !== this.me && gone(boss)))) boss++; if (boss !== this.me) return;
    for (let s = 0; s < this.n; s++) if (gone(s) && !this.asked.has(s)) { const q = { at: now, from: this.got[s], b: [], need: new Set(this.ids.filter((_, i) => i !== this.me && i !== s && this.live(i) && !gone(i))) }; this.asked.set(s, q); this.room.say({ t: "have", s, k: q.from, tag: this.tag }); }
    for (const [s, q] of this.asked) if (!q.sent && (!q.need.size || now - q.at > 2500)) { q.sent = true; q.b.forEach((x, i) => this.put(s, q.from + i, x)); const T = this.got[s], f = Math.max(0, T - 400); this.room.say({ t: "cut", s, T, f, b: [...this.in[s].subarray(f, T)], tag: this.tag }); this.gone(s, T); } }
  gone(s, T) { if (!this.live(s)) return; this.cut[s] = T; this.on.gone(s); }
  leave(id) { const s = this.ids.indexOf(id); if (s >= 0) (this.left = this.left || new Set()).add(s); }
  msg(m) { if (m.tag !== this.tag) return; const at = this.ids.indexOf(m.from); if (m.t === "bye") this.leave(m.from); else if (m.t === "have") this.room.say({ t: "had", s: m.s, k: m.k, b: [...this.in[m.s].subarray(m.k, Math.max(m.k, this.got[m.s]))], tag: this.tag }, m.from); else if (m.t === "had") { const q = this.asked.get(m.s); if (q && !q.sent) { if (m.b.length > q.b.length) q.b = m.b; q.need.delete(at); } } else if (m.t === "cut") { if (m.s === this.me) return this.on.lost(); m.b.forEach((x, i) => this.put(m.s, m.f + i, x)); if (this.got[m.s] >= m.T) this.gone(m.s, m.T); } }
  end() { clearInterval(this.pump); }
}
return { Room, Race, VER, STEP, newCode, hash, wait };
})();
if (typeof module !== "undefined") module.exports = Net;
