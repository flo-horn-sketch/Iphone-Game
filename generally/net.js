// Racing together over the internet. Every phone runs the whole original race itself; only the pressed buttons travel.
// A step of 20 ms is calculated once the buttons of all drivers for it are known, so everyone sees exactly the same race.
"use strict";
const Net = (() => {
const VER = 10, WAIT = 20000, STEP = 20, AHEAD = 30, ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const rid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return [...a].map(x => (x % 36).toString(36)).join(""); };
const newCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ", a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => A[x % 24]).join(""); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const hash = b => { let h = 2166136261; for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return h >>> 0; };

/* the room: a small relay on the web introduces the phones to each other; when a direct connection works, the buttons use that */
class Room {
  constructor(url, on) { this.url = url; this.on = on; this.id = rid(); this.peers = new Map(); this.closed = false; this.code = ""; this.box = new Map(); this.echoAt = 0; this.askedAt = 0; }
  echo() { const now = Date.now(); if (now - this.askedAt < 1200) return; this.askedAt = now; this.say({ t: "echo" }, this.id); }
  open(code, make) { this.code = code; return new Promise((ok, no) => { let w; try { w = new WebSocket(`${this.url}?r=${code}&id=${this.id}${make ? "&new=1" : ""}`); } catch (e) { return no(e); } w.binaryType = "arraybuffer"; let up = false; const t = setTimeout(() => { if (!up) { w.close(); no(new Error("Der Server antwortet nicht. Bitte gleich noch einmal versuchen.")); } }, 15000);
    w.onmessage = e => { if (typeof e.data !== "string") { if (this.ws === w) { const b = new Uint8Array(e.data); if (b[0] === 8) { if (this.voice) this.voice.packet(b); } else this.on.data(b); } return; } const m = JSON.parse(e.data);
      if (m.t === "hi") { up = true; clearTimeout(t); const old = this.ws; this.ws = w; if (old && old !== w) { old.onclose = null; old.close(); } this.born = Date.now(); this.inst = m.inst; for (const p of m.peers) this.meet(p); ok(m.peers); }
      else if (m.t === "taken" || m.t === "full") { clearTimeout(t); up = true; no(Object.assign(new Error(m.t === "full" ? "Dieses Rennen ist schon voll." : "vergeben"), { why: m.t })); }
      else if (m.t === "echo") { if (m.from === this.id) this.echoAt = Date.now(); } else if (m.t === "in") this.meet(m.id); else if (m.t === "out") { const p = this.peers.get(m.id); if (p) p.off = Date.now(); this.on.out(m.id); } else if (m.t === "sig") this.signal(m); else this.on.msg(m); };
    w.onclose = () => { clearTimeout(t); if (!up) no(new Error("Der Server ist nicht erreichbar.")); else if (this.ws === w && !this.closed) { this.ws = null; this.again(); } }; w.onerror = () => {}; }); }
  // the relay ends every connection after five minutes at the latest: a new one is ready before that, without a gap
  async again() { if (this.busy || this.closed) return; this.busy = true; for (let i = 0; !this.closed; i++) { try { const others = [...this.peers.values()].filter(p => !p.off).length, seen = await this.open(this.code, false); if (seen.length || !others || i > 5) break; } catch (e) {} await wait(Math.min(4000, 300 * (i + 1))); } this.busy = false; if (!this.closed && this.ws) this.on.back(); }
  tend() { if (this.ws && Date.now() - this.born > 235000) { this.born = Date.now(); this.again(); } }
  say(m, to) { if (to) m.to = to; if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  // buttons: directly where possible, over the relay for the others
  send(b, all) { let relay = false; for (const p of this.peers.values()) { if (p.off && !(p.dc && p.dc.readyState === "open")) continue; if (p.dc && p.dc.readyState === "open" && Date.now() - p.heard < 1500) { try { p.dc.send(b); } catch (e) { relay = true; } } else relay = true; } if ((relay || all) && this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(b); return relay; }
  meet(id) { let p = this.peers.get(id); if (p) { p.off = 0; if (p.dc && p.dc.readyState === "open") return; } else this.peers.set(id, p = { id, heard: 0, off: 0, q: [] }); this.on.in(id); if (typeof RTCPeerConnection === "undefined" || Room.noDirect) return; if (this.id < id) this.dial(p); }
  dial(p) { this.link(p); this.audio(p, p.pc.addTransceiver("audio", { direction: "sendrecv" })); const dc = p.pc.createDataChannel("t", { ordered: false, maxRetransmits: 0 }); this.wire(p, dc); p.pc.createOffer().then(o => p.pc.setLocalDescription(o)).then(() => this.say({ t: "sig", d: p.pc.localDescription }, p.id)).catch(() => {}); }
  link(p) { if (p.pc) try { p.pc.close(); } catch (e) {} const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); p.q = []; pc.onicecandidate = e => { if (e.candidate) this.say({ t: "sig", c: e.candidate }, p.id); }; pc.ondatachannel = e => this.wire(p, e.channel); pc.ontrack = e => { p.sound = new MediaStream([e.track]); if (this.voice) this.voice.play(p); }; }
  // a place for the voice is agreed upon from the start, so that switching the microphone on and off needs no new connection
  audio(p, x) { p.tx = x || null; if (x && this.voice) this.voice.feed(p); }
  wire(p, dc) { p.dc = dc; dc.binaryType = "arraybuffer"; dc.onopen = () => { p.heard = Date.now(); }; dc.onmessage = e => { p.heard = Date.now(); this.on.data(new Uint8Array(e.data)); }; }
  async signal(m) { const p = this.peers.get(m.from); if (!p || typeof RTCPeerConnection === "undefined" || Room.noDirect) return; try { if (m.d) { if (m.d.type === "offer") this.link(p); await p.pc.setRemoteDescription(m.d); if (m.d.type === "offer") { const x = p.pc.getTransceivers().find(t => t.receiver.track.kind === "audio"); if (x) x.direction = "sendrecv"; this.audio(p, x); } for (const c of p.q.splice(0)) await p.pc.addIceCandidate(c); if (m.d.type === "offer") { await p.pc.setLocalDescription(await p.pc.createAnswer()); this.say({ t: "sig", d: p.pc.localDescription }, p.id); } } else if (m.c && p.pc) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(m.c); else p.q.push(m.c); } } catch (e) {} }
  direct(id) { const p = this.peers.get(id); return !!(p && p.dc && p.dc.readyState === "open"); }
  close() { if (this.voice) this.voice.stop(); this.closed = true; if (this.ws) this.ws.close(); for (const p of this.peers.values()) if (p.pc) try { p.pc.close(); } catch (e) {} this.peers.clear(); }
}

/* talking to each other: straight from phone to phone where that is possible, otherwise in small packets over the relay */
const MU = (() => { const d = new Float32Array(256); for (let i = 0; i < 256; i++) { const u = ~i & 255, e = u >> 4 & 7, v = ((u & 15) * 8 + 132 << e) - 132; d[i] = (u & 128 ? -v : v) / 32768; } return d; })();
const mu = x => { let v = Math.max(-1, Math.min(1, x)) * 32635 | 0, s = 0; if (v < 0) { v = -v; s = 128; } v += 132; let e = 7; for (let m = 0x4000; e > 0 && !(v & m); m >>= 1) e--; return ~(s | e << 4 | v >> e + 3 & 15) & 255; };
class Voice {
  constructor(room) { this.room = room; this.el = new Map(); this.at = new Map(); this.nd = new Map(); this.quiet = 99; this.v = 1; this.hot = -9999; }
  async start() {
    if (navigator.audioSession) navigator.audioSession.type = "play-and-record"; const AC = window.AudioContext || webkitAudioContext, ac = this.ac = new AC(); ac.resume().catch(() => {});
    try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { this.stop(); throw e; }
    if (this.off) { this.stop(); return; } this.track = this.mic.getAudioTracks()[0]; this.track.onended = () => { if (!this.off && this.ended) this.ended(); }; this.room.voice = this; for (const p of this.room.peers.values()) { this.feed(p); this.play(p); }
    // 16000 values a second in packets of 40 ms, for friends without a direct connection
    try { const code = `registerProcessor("mic",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(640);this.n=0;this.p=0;this.s=0;this.c=0}process(i){const x=i[0][0];if(!x)return true;const k=16000/sampleRate;for(const v of x){this.s+=v;this.c++;this.p+=k;if(this.p>=1){this.p-=1;this.b[this.n++]=this.s/this.c;this.s=0;this.c=0;if(this.n===640){this.port.postMessage(this.b.slice());this.n=0}}}return true}})`, u = URL.createObjectURL(new Blob([code], { type: "text/javascript" })); await ac.audioWorklet.addModule(u); URL.revokeObjectURL(u); if (this.off) return; const n = new AudioWorkletNode(ac, "mic", { numberOfOutputs: 1 }), z = ac.createGain(); z.gain.value = 0; ac.createMediaStreamSource(this.mic).connect(n); n.connect(z).connect(ac.destination); n.port.onmessage = e => this.frame(e.data); } catch (e) { console.warn(e); }
  }
  direct(p) { return !!(p.tx && p.sound && this.room.direct(p.id)); }
  feed(p) { if (p.tx && this.track) p.tx.sender.replaceTrack(this.track).catch(() => {}); }
  play(p) { if (!p.sound || this.off) return; let a = this.el.get(p.id); if (!a) { a = new Audio(); a.autoplay = true; a.playsInline = true; this.el.set(p.id, a); } if (a.srcObject !== p.sound) { a.srcObject = p.sound; this.unwire(p.id); } this.level(p, a); a.play().catch(() => {}); }
  unwire(id) { const n = this.nd.get(id); if (n) { n.s.disconnect(); n.g.disconnect(); this.nd.delete(id); } }
  // 1 = as it comes. iPhones do not let a page change the volume of a call, and nothing can be louder than it is: then the voice takes the way through a mixer
  level(p, a) { const own = Voice.own === undefined ? (Voice.own = (() => { const t = new Audio(); t.volume = .5; return t.volume === .5; })()) : Voice.own, v = this.v; if (v === 1 || v < 1 && own) { this.unwire(p.id); a.muted = false; if (own) a.volume = v; return; }
    try { let n = this.nd.get(p.id); if (!n) { n = { s: this.ac.createMediaStreamSource(p.sound), g: this.ac.createGain() }; n.s.connect(n.g).connect(this.ac.destination); this.nd.set(p.id, n); } n.g.gain.value = v; a.muted = true; } catch (e) { console.warn(e); a.muted = false; } }
  volume(v) { this.v = v; if (this.pg) this.pg.gain.value = v; for (const p of this.room.peers.values()) { const a = this.el.get(p.id); if (a && p.sound) this.level(p, a); } }
  // is a friend speaking right now?
  loud() { const now = performance.now(); if (now - (this.asked || 0) > 90) { this.asked = now; for (const p of this.room.peers.values()) try { const q = !p.off && p.tx && p.tx.receiver && p.tx.receiver.getSynchronizationSources ? p.tx.receiver.getSynchronizationSources() : []; for (const x of q) if (x.audioLevel > .015) this.hot = now; } catch (e) {} } return now - this.hot < 700; }
  frame(f) { let s = 0; for (const v of f) s += v * v; this.quiet = Math.sqrt(s / f.length) > .008 ? 0 : this.quiet + 1; const w = this.room.ws; if (this.off || this.quiet > 12 || !w || w.readyState !== 1 || w.bufferedAmount > 20000 || ![...this.room.peers.values()].some(p => !p.off && !this.direct(p))) return; const b = new Uint8Array(1 + 8 + f.length); b[0] = 8; for (let i = 0; i < 8; i++) b[1 + i] = this.room.id.charCodeAt(i); for (let i = 0; i < f.length; i++) b[9 + i] = mu(f[i]); w.send(b); }
  packet(b) { const id = String.fromCharCode(...b.subarray(1, 9)), p = this.room.peers.get(id), ac = this.ac; if (!p || this.off || this.direct(p) || b.length < 100 || b.length > 2000) return; const n = b.length - 9, q = ac.createBuffer(1, n, 16000), d = q.getChannelData(0); let e = 0; for (let i = 0; i < n; i++) { d[i] = MU[b[9 + i]]; e += d[i] * d[i]; } if (Math.sqrt(e / n) > .012) this.hot = performance.now(); if (!this.pg) { this.pg = ac.createGain(); this.pg.gain.value = this.v; this.pg.connect(ac.destination); } const now = ac.currentTime; let t = this.at.get(id) || 0; if (t < now + .02) t = now + .12; if (t > now + .6) return; const s = ac.createBufferSource(); s.buffer = q; s.connect(this.pg); s.start(t); this.at.set(id, t + n / 16000); this.got = (this.got || 0) + 1; }
  stop() { this.off = true; if (this.room.voice === this) this.room.voice = null; for (const p of this.room.peers.values()) if (p.tx) p.tx.sender.replaceTrack(null).catch(() => {}); if (this.mic) this.mic.getTracks().forEach(t => t.stop()); for (const a of this.el.values()) { a.pause(); a.srcObject = null; } this.el.clear(); for (const id of [...this.nd.keys()]) this.unwire(id); if (this.ac && this.ac.state !== "closed") this.ac.close().catch(() => {}); if (navigator.audioSession) navigator.audioSession.type = "playback"; }
}

/* buttons hardly change from step to step: value and how often it repeats */
const pack = a => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i] && j - i < 65535) j++; o.push(a[i], j - i >> 8, j - i & 255); i = j; } let t = ""; for (let i = 0; i < o.length; i += 8192) t += String.fromCharCode(...o.slice(i, i + 8192)); return btoa(t); };
const unpack = t => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)); let n = 0; for (let i = 0; i < b.length; i += 3) n += b[i + 1] << 8 | b[i + 2]; const a = new Uint8Array(n); let k = 0; for (let i = 0; i < b.length; i += 3) { const l = b[i + 1] << 8 | b[i + 2]; a.fill(b[i], k, k + l); k += l; } return a; };
/* the race: buttons of all drivers, step by step. ids: one per place, in the same order on every phone */
class Race {
  constructor(room, ids, on, st) { this.room = room; this.ids = ids; this.on = on; this.n = ids.length; this.me = ids.indexOf(room.id); this.in = ids.map(() => new Uint8Array(65536)); this.got = ids.map(() => 0); this.ack = ids.map(() => 0); this.out = ids.map(() => []); this.acc = ids.map(() => [0, 0]); this.join = new Set(); this.cmd = []; this.car = ids.map(() => -1); this.away = 0; this.far = 0; this.heard = ids.map(() => Date.now()); this.gap = ids.map(() => 0); this.lead = ids.map(() => 0); this.seen = ids.map(() => false); this.done = 0; this.t = 0; this.D = 1; this.stall = 0; this.sums = new Map(); this.bad = 0; this.over = false; this.asked = new Map(); this.st = 0; this.peer = ids.map(() => 0); this.expect = new Map(); this.left = new Map(); this.rush = new Set(); this.haltAt = this.goAt = this.heldAt = this.dial = 0; this.go = []; this.wait0 = this.see = 0; this.racing = false;
    this.last = 0; this.pump = setInterval(() => { this.tend(); }, 60); if (st) { this.away = Date.now(); this.far = st.done; st.log.forEach((x, s) => { const a = unpack(x); if (a.length > this.in[s].length) this.in[s] = new Uint8Array(a.length * 2); this.in[s].set(a); this.got[s] = a.length; }); this.out = st.out; this.ack.fill(this.got[this.me]); } else for (let i = 0; i < this.D; i++) this.put(this.me, i, 0); }
  // Somebody who was away for too long: the computer drives his car from step T on, until all phones give it back at step U. A list of [T, U] for every driver.
  gap_(s) { const l = this.out[s]; return l.length && l[l.length - 1][1] === undefined ? l[l.length - 1] : null; }
  auto(s, i) { for (const [T, U] of this.out[s]) if (i >= T && (U === undefined || i < U)) return true; return false; }
  // everything that has happened so far, for a phone that comes back
  story() { return { done: this.done, out: this.out, log: this.in.map((x, s) => pack(x.subarray(0, this.got[s]))) }; }
  chief() { const now = Date.now(); for (let s = 0; s < this.n; s++) if (this.live(s) && (s === this.me || now - this.heard[s] < 3000)) return s; return this.me; }
  kicked() { if (this.away || this.over) return; this.away = Date.now(); this.on.away(); }
  // the car goes back to its driver, on every phone at the same step
  home(s, U) { const g = s < this.n && this.gap_(s); if (!g || g[0] > this.done) return; g[1] = U; while (this.got[s] < U) this.put(s, this.got[s], 0); this.join.delete(s); this.heard[s] = Date.now() + 5000; this.seen[s] = false; this.left.delete(s); this.rush.delete(s); this.expect.delete(s); this.asked.delete(s); if (s === this.me) { this.away = 0; this.backAt = Date.now() + 6000; this.off = undefined; this.ack = this.ack.map(a => Math.max(a, U)); } this.on.back(s); }
  put(s, i, v) { if (i !== this.got[s]) return; if (i >= this.in[s].length) { const q = new Uint8Array(this.in[s].length * 2); q.set(this.in[s]); this.in[s] = q; } this.in[s][i] = v; this.got[s]++; }
  live(s) { return !this.gap_(s); }
  // The clock of the race runs on every phone by itself. What the others have not sent yet is assumed, and corrected once it is there;
  // only a longer gap makes the race wait. Clocks that drift apart find together again.
  get now() { return Math.floor(this.t / STEP); }
  clock(dt) { dt = this.st ? 0 : Math.min(dt, 100); const at = Math.floor((this.t + dt) / STEP), lag = []; for (let s = 0; s < this.n; s++) if (s !== this.me && this.live(s) && this.seen[s]) lag.push(((this.got[s] - at) - this.lead[s]) / 2); const off = lag.length ? lag.reduce((a, b) => a + b) / lag.length : 0; // above zero: this phone is behind the others
    this.off = this.off === undefined ? off : this.off + (off - this.off) * .08; const o = this.off; this.t += dt * (1 + Math.max(-.12, Math.min(.5, Math.abs(o) < .7 ? 0 : (o - Math.sign(o) * .5) * .05))); if (this.t < this.done * STEP) this.t = this.done * STEP; const top = (this.done + AHEAD) * STEP; this.held = this.t > top; if (this.held) { this.t = top; if (!this.heldAt) this.heldAt = Date.now(); } else this.heldAt = 0; }
  ready(at = this.done) { for (let s = 0; s < this.n; s++) if (this.got[s] <= at && !this.auto(s, at)) return false; return true; }
  // the buttons pressed now count from D steps later; the waiting time follows the quality of the connection
  mine(bits) { if (this.away) return; while (this.got[this.me] <= this.now + this.D) this.put(this.me, this.got[this.me], this.cmd.length ? bits | 64 | this.cmd.shift() << 7 : this.dial > 0 ? (this.dial--, bits | 128) : bits); }
  // did driver s ask for the next kind of tyres in this step?
  turn(s) { return (this.bits(s) & 192) === 128; }
  // for looking ahead: the button bits of a step, or the last ones known
  guess(s, i) { if (this.auto(s, i)) return 0; const g = this.got[s]; return (i < g ? this.in[s][i] : g ? this.in[s][g - 1] : 0) & 15; }
  bits(s) { return this.auto(s, this.done) ? 0 : this.in[s][this.done]; }
  // The word that somebody is back travels among the buttons of one driver, a bit per step. So every phone hears it at the same step of the race.
  took() { for (let s = 0; s < this.n; s++) { const a = this.acc[s], v = this.auto(s, this.done) ? -1 : this.in[s][this.done]; if (v < 0) a[0] = a[1] = 0; else if (v & 64) { a[0] = a[0] * 2 + (v >> 7); if (++a[1] === 3) { const who = a[0]; a[0] = a[1] = 0; this.home(who, this.done + 30); } } } this.done++; }
  blame() { return this.ids.map((_, s) => s).filter(s => this.live(s) && s !== this.me && this.got[s] <= this.done); }
  flush(now) { // everything the others have not confirmed yet goes along again, so a lost packet does no harm
    let from = this.got[this.me]; for (let s = 0; s < this.n; s++) if (s !== this.me && (this.live(s) || this.join.has(s))) from = Math.min(from, this.ack[s]); const c = Math.min(250, this.got[this.me] - from), b = new Uint8Array(25 + this.n * 5 + c), v = new DataView(b.buffer); b[0] = 7; b[1] = this.me; b[2] = this.n; b[3] = c; v.setUint32(4, from); v.setUint32(8, this.done); const h = this.sum || [0, 0]; v.setUint32(12, h[0]); v.setUint32(16, h[1]); v.setUint32(20, this.tag); this.out.forEach((_, i) => { if (!this.live(i)) b[24] |= 1 << i; }); b[24] |= this.st << 6;
    for (let s = 0; s < this.n; s++) { v.setUint32(25 + s * 5, this.got[s]); v.setInt8(29 + s * 5, Math.max(-100, Math.min(100, this.got[s] - this.now))); } b.set(this.in[this.me].subarray(from, from + c), 25 + this.n * 5); this.room.send(b); this.last = now; }
  data(b) { if (b[0] !== 7 || b.length < 25) return; const s = b[1], n = b[2], c = b[3], v = new DataView(b.buffer, b.byteOffset, b.length); if (s >= this.n || n !== this.n || s === this.me || v.getUint32(20) !== this.tag || b.length < 25 + n * 5 + c) return; if (b[24] >> this.me & 1 && Date.now() > (this.backAt || 0)) this.kicked(); this.heard[s] = Math.max(this.heard[s], Date.now()); this.far = Math.max(this.far, v.getUint32(8)); const from = v.getUint32(4), o = 25 + n * 5; if (this.live(s)) for (let i = Math.max(0, this.got[s] - from); i < c; i++) this.put(s, from + i, b[o + i]);
    const a = v.getUint32(25 + this.me * 5), lead = v.getInt8(29 + this.me * 5); if (a > this.ack[s] || this.join.has(s)) this.ack[s] = a; this.lead[s] = lead; this.seen[s] = true; this.peer[s] = b[24] >> 6; const q = v.getUint32(12); if (q && this.live(s) && !this.away) this.check(q, v.getUint32(16), s); }
  mark(step, h) { this.sum = [step, h]; this.sums.set(step, h); if (this.sums.size > 60) this.sums.delete(this.sums.keys().next().value); }
  check(step, h, s) { const m = this.sums.get(step); if (m !== undefined && m !== h && !this.bad) { this.bad = step; this.on.split(step, s); } }
  /* When somebody is missing, the race stands still for everybody: 0 running, 1 waiting, 2 counting 3, 2, 1. Every phone tells the others its
     own state with each packet; waiting is catching, and the counting starts once all are there and all of them have stopped. Whoever does not
     come back within 20 seconds is driven by the computer. expect: somebody who is just loading the race again. */
  lost(now = Date.now()) { return this.ids.map((_, s) => s).filter(s => s !== this.me && (this.expect.has(s) || this.live(s) && (this.left.has(s) || now - this.heard[s] > 1500))); }
  rule(on) { const now = Date.now(); this.racing = on; const near = v => this.ids.some((_, s) => s !== this.me && this.live(s) && this.peer[s] === v && now - this.heard[s] < 1000), stop = () => { if (!this.haltAt) this.haltAt = now; this.st = 1; };
    // whoever is just coming back sees the counting of the others
    this.see = this.away && near(2) ? this.see || now + 2900 : 0; if (!on || this.away || this.over) { this.st = 0; this.haltAt = 0; return; }
    if (this.haltAt && now - this.haltAt > WAIT + 500) this.expect.clear(); const L = this.lost(now); if (this.st === 0) { if (this.heldAt && now - this.heldAt > 1500 || this.expect.size || [...this.left.keys()].some(s => this.live(s)) || near(1)) stop(); }
    else if (this.st === 1) { if (!L.length && !near(0)) { this.st = 2; this.goAt = now + 3000; } } else if (L.length) stop(); else if (now >= this.goAt) { if (near(1)) stop(); else { this.st = 0; this.haltAt = 0; this.heldAt = 0; } } }
  // nobody wants to wait any longer
  skip(tell) { for (const s of this.lost()) if (this.live(s)) this.rush.add(s); this.expect.clear(); if (tell) this.room.say({ t: "skip", tag: this.tag }); }
  tend() { if (this.over && Date.now() > this.over) return this.end(); const now = Date.now(); if (now - (this.beat || now) > 2500) { this.heard = this.heard.map(h => Math.max(h, now)); this.asked.clear(); } this.beat = now; this.room.tend(); // after a sleep of this phone nobody is taken for lost at once
    if (now - this.last > 45) this.flush(now); if (this.away) { if (this.near && now - (this.rang || 0) > 700) { this.rang = now; this.room.say({ t: "home", tag: this.tag }); } return; }
    // silence can also mean that this very phone has lost its connection: then nobody else is taken for lost
    if (this.heard.some((h, s) => s !== this.me && this.live(s) && now - h > 3000)) this.room.echo(); const sure = now - this.room.echoAt < 5000; this.cutOff = !sure && this.heard.some((h, s) => s !== this.me && this.live(s) && now - h > 5000);
    // somebody is gone: the first driver still here asks everybody for his last buttons, then the computer takes his car from the same step on all phones
    const gone = s => this.live(s) && s !== this.me && (this.rush.has(s) || this.left.has(s) && !this.racing ? now - this.heard[s] > 400 : this.left.has(s) ? now - this.left.get(s) > WAIT : sure && now - this.heard[s] > WAIT); if (this.over) return; let boss = 0; while (boss < this.n && (!this.live(boss) || (boss !== this.me && gone(boss)))) boss++; if (boss !== this.me) return;
    for (let s = 0; s < this.n; s++) if (gone(s) && !this.asked.has(s)) { const q = { at: now, from: this.got[s], b: [], need: new Set(this.ids.filter((_, i) => i !== this.me && i !== s && this.live(i) && !gone(i))) }; this.asked.set(s, q); this.room.say({ t: "have", s, k: q.from, tag: this.tag }); }
    for (const [s, q] of this.asked) if (!q.sent && (!q.need.size || now - q.at > 2500)) { q.sent = true; q.b.forEach((x, i) => this.put(s, q.from + i, x)); const T = this.got[s], f = Math.max(0, T - 400); this.room.say({ t: "cut", s, T, f, b: [...this.in[s].subarray(f, T)], tag: this.tag }); this.gone(s, T); } }
  gone(s, T) { if (!this.live(s)) return; this.out[s].push([T]); this.on.gone(s); }
  // painting a track can keep a phone busy for a moment: the others are told, so that nobody is taken for lost
  hold() { this.room.say({ t: "hold", tag: this.tag }); }
  leave(id) { const s = this.ids.indexOf(id); if (s >= 0 && !this.left.has(s)) this.left.set(s, Date.now()); }
  msg(m) { if (m.tag !== this.tag) return; const at = this.ids.indexOf(m.from); if (m.t === "hold" && at >= 0) this.heard[at] = Date.now() + 25000; else if (m.t === "again" && at >= 0) { if (this.live(at)) { this.heard[at] = Math.min(this.heard[at], Date.now() - 500); this.leave(m.from); this.rush.add(at); if (this.racing) this.expect.set(at, Date.now()); return; } this.join.add(at); this.ack[at] = this.got[this.me]; if (this.chief() === this.me) this.on.tell(m.from); }
    else if (m.t === "skip") this.skip(); else if (m.t === "home" && at >= 0) { this.expect.delete(at); if (!this.live(at) && this.chief() === this.me && Date.now() - (this.cmdAt || 0) > 2500) { this.cmdAt = Date.now(); this.cmd = [at >> 2 & 1, at >> 1 & 1, at & 1]; } }
    else if (m.t === "bye") this.leave(m.from); else if (m.t === "have") this.room.say({ t: "had", s: m.s, k: m.k, b: [...this.in[m.s].subarray(m.k, Math.max(m.k, this.got[m.s]))], tag: this.tag }, m.from); else if (m.t === "had") { const q = this.asked.get(m.s); if (q && !q.sent) { if (m.b.length > q.b.length) q.b = m.b; q.need.delete(at); } } else if (m.t === "cut") { if (m.s === this.me) return this.kicked(); m.b.forEach((x, i) => this.put(m.s, m.f + i, x)); if (this.got[m.s] >= m.T) this.gone(m.s, m.T); } }
  end() { clearInterval(this.pump); }
}
return { Room, Race, Voice, mu, MU, VER, STEP, WAIT, newCode, hash, wait };
})();
if (typeof module !== "undefined") module.exports = Net;
