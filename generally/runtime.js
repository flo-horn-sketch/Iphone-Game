// Small stand-in for the parts of Windows, the C++ runtime and SDL 1.2 that the game calls.
"use strict";
const Machine = (() => {
const X = typeof X86 !== "undefined" ? X86 : require("./x86.js");
const DM = typeof DMath !== "undefined" ? DMath : require("./dmath.js");
const FA = typeof Fahr !== "undefined" ? Fahr : require("./fahr.js");
const QU = typeof Quali !== "undefined" ? Quali : require("./quali.js");
const TEB = 0x10000, FRAMES = 0x20000, MAP = 0x40000, STACK = 0x3FF000, HEAP = 0x600000, PAGES = 1024; // 64 MB
const dec = new TextDecoder("windows-1252");
const enc = s => { const r = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) r[i] = s.charCodeAt(i); return r; };
const ROOT = "C:\\GR";

const REG = ["eax", "ecx", "edx", "ebx", "esp", "ebp", "esi", "edi"];
class Machine {
  constructor(files, host) {
    this.host = host; this.files = new Map(); this.dirs = new Set([ROOT.toLowerCase()]); this.dirNames = new Map();
    for (const [n, d] of files) this.addFile(ROOT + "\\" + n.replace(/\//g, "\\"), d);
    this.cwd = ROOT; this.events = []; this.pending = []; this.t0 = performance.now(); this.missing = new Set();
    this.handles = new Map(); this.nh = 0x7000; this.surfs = new Map(); this.free = new Map(); this.brk = HEAP; this.audio = null; this.flips = 0; this.mod = 0; this.steer = 0; this.vt = 0; this.idleFlips = 0; this.phys = null;
  }
  addFile(p, data) { const k = p.toLowerCase(); this.files.set(k, { name: p, data, len: data.length }); let d = p; while ((d = d.slice(0, d.lastIndexOf("\\"))).length > 2) { this.dirs.add(d.toLowerCase()); if (!this.dirNames.has(d.toLowerCase())) this.dirNames.set(d.toLowerCase(), d); } }
  path(p) { p = p.replace(/\//g, "\\"); if (!/^[a-z]:/i.test(p)) p = (p[0] === "\\" ? ROOT.slice(0, 2) : this.cwd + "\\") + p; const o = []; for (const q of p.split("\\")) { if (q === "" || q === ".") continue; if (q === "..") o.pop(); else o.push(q); } return o.join("\\"); }

  async load(exe) {
    // one memory and one translation are shared by all sessions, a new session just wipes what the last one used
    const C = Machine.cache || (Machine.cache = { mem: new WebAssembly.Memory({ initial: PAGES }), top: 0 }); if (C.user) C.user.dead = true; C.user = this;
    const mem = this.mem = C.mem; if (C.top) new Uint8Array(mem.buffer, 0, Math.min(C.top + 65536, mem.buffer.byteLength)).fill(0); this.C = C;
    const u8 = this.u8 = new Uint8Array(mem.buffer), dv = this.dv = new DataView(mem.buffer); this.i32 = new Int32Array(mem.buffer); this.u16 = new Uint16Array(mem.buffer); this.i16 = new Int16Array(mem.buffer); this.f32 = new Float32Array(mem.buffer);
    const ed = new DataView(exe.buffer, exe.byteOffset, exe.length);
    const pe = ed.getUint32(60, true), ns = ed.getUint16(pe + 6, true), os = ed.getUint16(pe + 20, true), oh = pe + 24;
    if (ed.getUint32(pe, true) !== 0x4550 || ed.getUint16(pe + 4, true) !== 0x14C) throw new Error("Keine 32-Bit-Windows-Datei");
    const base = ed.getUint32(oh + 28, true), entry = base + ed.getUint32(oh + 16, true); this.base = base;
    if (base !== 0x400000) throw new Error("Unerwartete Basisadresse");
    let lo = 0, hi = 0;
    for (let i = 0; i < ns; i++) { const s = oh + os + i * 40, va = ed.getUint32(s + 12, true), rs = ed.getUint32(s + 16, true), rp = ed.getUint32(s + 20, true), vs = ed.getUint32(s + 8, true); u8.set(exe.subarray(rp, rp + rs), base + va); if (ed.getUint32(s + 36, true) & 0x20) { lo = base + va; hi = lo + vs; } }
    const dir = i => [ed.getUint32(oh + 96 + i * 8, true), ed.getUint32(oh + 100 + i * 8, true)];
    const relocs = new Set(); { let [p, sz] = dir(5); p += base; const e = p + sz; while (p < e) { const pg = dv.getUint32(p, true), bs = dv.getUint32(p + 4, true); if (!bs) break; for (let q = p + 8; q < p + bs; q += 2) { const w = dv.getUint16(q, true); if (w >> 12 === 3) relocs.add(base + pg + (w & 4095)); } p += bs; } }
    // Painting the track, smoke and tyre marks takes a number per pixel from the same table of random numbers as tyres and drivers. Depending on
    // the screen the race would go differently, so these painters (and only they) count for themselves.
    for (const a of relocs) if (dv.getUint32(a, true) === 0x4A475C && ((a > 0x40EF10 && a < 0x40F7AF) || (a > 0x419840 && a < 0x41C41E) || (a > 0x4486C0 && a < 0x451000))) dv.setUint32(a, 0x1FF00, true);
    hi = Math.max(hi, 0x49AD80); // room for the detours below
    const hle = [], ids = new Map(), iat = new Map(), HA = hi + 16; this.hleAddr = i => HA + i * 4;
    const slotOf = nm => { if (!ids.has(nm)) { ids.set(nm, hle.length); hle.push(nm); } return ids.get(nm); }; this.fnptr = nm => this.hleAddr(slotOf(nm));
    const DATA = { "?_BADOFF@std@@3_JB": 0, "?id@?$codecvt@DDU_Mbstatet@@@std@@2V0locale@2@A": 1 };
    { let [p] = dir(1); p += base; for (; dv.getUint32(p + 12, true); p += 20) { let n = base + (dv.getUint32(p, true) || dv.getUint32(p + 16, true)), t = base + dv.getUint32(p + 16, true); for (; ; n += 4, t += 4) { const v = dv.getUint32(n, true); if (!v) break; const nm = this.str(base + v + 2);
      if (nm in DATA) { const a = this.malloc(16); u8.fill(0, a, a + 16); if (DATA[nm] === 0) { dv.setInt32(a, -1, true); dv.setInt32(a + 4, -1, true); } else dv.setInt32(a, 1, true); dv.setUint32(t, a, true); } else { const id = slotOf(nm); iat.set(t, id); } } } }
    // Detours for the modern picture. The painter of the track sends every triangle through one function, the painters of the cars theirs through
    // another, likewise round parts and shadows. Small pieces of code behind the program note them down first; when the page draws
    // cars and shadows itself (M.fig), the original leaves these out. Only painting is touched, never the race.
    { let at = 0x49AC10, cell = 0x1FE00; const sites = (fn, to, ...rg) => { for (let i = 0; i < rg.length; i += 2) for (let a = rg[i]; a < rg[i + 1]; a++) if (u8[a] === 0xE8 && a + 5 + dv.getInt32(a + 1, true) === fn) dv.setInt32(a + 1, to - (a + 5), true); };
      const stub = (nm, fn, skip) => { const s0 = at, put = (...b) => { u8.set(b, at); at += b.length; }; iat.set(cell, slotOf(nm)); if (skip === 1) { put(0xF3, 0x0F, 0x11, 0x1D, 0x40, 0xFE, 1, 0); put(0xF3, 0x0F, 0x11, 0x0D, 0x44, 0xFE, 1, 0); } put(0xFF, 0x15, cell & 255, cell >> 8 & 255, cell >> 16, 0); if (skip) put(0x85, 0xC0, skip === 2 ? 0x78 : 0x75, 0x01, 0xC3); put(0xE9, 0, 0, 0, 0); dv.setInt32(at - 4, fn - at, true); at = at + 15 & -16; cell += 4; return s0; };
      sites(0x4486C0, stub("$pic", 0x4486C0), 0x43BA10, 0x443000); sites(0x44E120, stub("$tri", 0x44E120), 0x4486C0, 0x46C000); const car = [0x40F7F0, 0x4180F0];
      sites(0x4180F0, stub("$car", 0x4180F0, 1), ...car); sites(0x419560, stub("$dot", 0x419560, 1), ...car, 0x419840, 0x41C41E); const none = nm => fn => sites(fn, stub(nm, fn, 1), ...car); for (const fn of [0x40EF10, 0x40F2F0]) sites(fn, stub("$mark", fn, 1), 0x401000, 0x410000); none("$shad")(0x418FD0); sites(0x484CF0, stub("$text", 0x484CF0, 1), 0x406000, 0x4486C0); none("$shad")(0x4196D0);
      // the driving mode "Modern" (fahr.js) looks at every car just before it is calculated, at every pair that may touch, and once at the end of a step
      sites(0x407CD0, stub("$step", 0x407CD0), 0x4061C0, 0x4076F0); sites(0x41F3C0, stub("$hit", 0x41F3C0, 3), 0x4061C0, 0x4076F0); sites(0x41C760, stub("$end", 0x41C760), 0x4061C0, 0x4076F0); sites(0x407C00, stub("$key", 0x407C00, 2), 0x408538, 0x40855A); }
    for (const nm of ["$draw", "$setw", "$ret0", "$ret0_4", "$zero"]) slotOf(nm);
    for (const [t, id] of iat) dv.setUint32(t, this.hleAddr(id), true);
    const short = this.names = hle.map(n => n), H = makeApi(this);
    const mathHle = new Map(), wasmHle = {}; hle.forEach((n, i) => { const m = /^_libm_sse2_(\w+?)_precise$/.exec(n); if (m) mathHle.set(i, m[1]); if (n === "memcpy" || n === "memmove") wasmHle[i] = "copy"; if (n === "memset") wasmHle[i] = "fill"; });
    const yieldHle = new Set(hle.map((n, i) => ["SDL_Delay", "SDL_Flip", "MessageBoxA"].includes(n) ? i : -1).filter(i => i >= 0));
    const t = performance.now();
    const R = this.tr = C.R || X.translate(null, { also: [0x4486C0, 0x44E120, 0x4180F0, 0x419560, 0x418FD0, 0x4196D0, 0x484CF0, 0x40EF10, 0x40F2F0, 0x407CD0, 0x41F3C0, 0x41C760, 0x407C00], mem: u8, base, textLo: lo, textHi: hi, relocs, iat, entry, FRAMES, TEB, MAP, hle, hleAddr: this.hleAddr, mathHle, wasmHle, yieldHle, pages: PAGES });
    this.tms = performance.now() - t; for (const [a, s] of R.slots) dv.setUint16(MAP + (a - lo) * 2, s, true);
    const table = hle.map(n => H[n] || (() => { throw new Error("Nicht unterstützt: " + n); }));
    hle.forEach(n => { if (!H[n] && !mathHle.has(ids.get(n)) && wasmHle[ids.get(n)] === undefined) this.missing.add(n); });
    if (!C.mod) { C.mod = await WebAssembly.compile(R.wasm); C.R = R; }
    const inst = { instance: await WebAssembly.instantiate(C.mod, { e: { mem, h: this.trace ? i => { this.last = hle[i]; this.trace(hle[i]); table[i](); } : i => table[i](), bad: a => { throw new Error("Haltepunkt bei " + (a >>> 0).toString(16)); }, sin: DM.sin, cos: DM.cos, log10: DM.log10, pow: DM.pow } }) };
    const g = this.g = inst.instance.exports; this.tab = g.tab; this.lo = lo;
    dv.setUint32(TEB, 0xFFFFFFFF, true); dv.setUint32(TEB + 0x18, TEB, true); dv.setUint32(TEB + 0x2C, TEB + 0x100, true); dv.setUint32(TEB + 0x100, TEB + 0x200, true);
    { const [tl] = dir(9); if (tl) dv.setUint32(dv.getUint32(base + tl + 8, true), 0, true); }
    g.esp.value = STACK - 64; this.push(0xDEAD0);
    this.pending = [[this.slot(entry), 0]];
  }
  slot(a) { const s = this.dv.getUint16(MAP + ((a >>> 0) - this.lo) * 2, true); if (!s) throw new Error("Kein Code bei " + (a >>> 0).toString(16)); return s; }
  push(v) { const e = this.g.esp.value - 4; this.g.esp.value = e; this.dv.setInt32(e, v, true); }
  // run guest code until it asks to wait; returns false once the program has ended
  run() {
    const g = this.g, tab = this.tab; g.unw.value = 0;
    while (this.pending.length) {
      const [s, b] = this.pending.shift(); g.nfr.value = 0; tab.get(s)(b);
      if (g.unw.value) { const n = g.nfr.value, f = []; for (let i = 0; i < n; i++) { const a = this.dv.getUint32(FRAMES + i * 4, true), r = this.tr.resume.get(a); if (!r) throw new Error("Kein Wiedereinstieg " + a.toString(16)); f.push(r); } this.pending = f.concat(this.pending); g.nfr.value = 0; g.unw.value = 0; return true; }
    }
    return false;
  }
  call(addr, ecx, ...args) { // reentrant guest call
    const g = this.g, sp = g.esp.value; const sv = [g.ecx.value, g.edx.value, g.ebx.value, g.ebp.value, g.esi.value, g.edi.value]; for (let i = args.length; i--;) this.push(args[i]); this.push(0xDEAD4); g.ecx.value = ecx | 0; this.tab.get(this.slot(addr))(0); if (g.unw.value) throw new Error("Warten im Rückruf"); g.esp.value = sp;
    [g.ecx.value, , g.ebx.value, g.ebp.value, g.esi.value, g.edi.value] = sv; return g.eax.value; }
  str(a) { const u = this.u8; let e = a; while (u[e]) e++; return dec.decode(u.subarray(a, e)); }
  wstr(a, s, max = 1e9) { const b = enc(s.slice(0, max - 1)); this.u8.set(b, a); this.u8[a + b.length] = 0; return b.length; }
  keepFree() { if (this.sv && !this.sv.free) { this.sv.free = new Map([...this.free].map(([k, l]) => [k, l.slice()])); this.sv.brk = this.brk; } }
  malloc(n) { if (this.ghost) this.keepFree(); n = Math.max(16, (n + 15) & ~15); if (n > 4096) n = (n + 4095) & ~4095; const l = this.free.get(n); let a; if (l && l.length) a = l.pop(); else { a = this.brk + 16; this.brk = a + n; if (this.C && this.brk > this.C.top) this.C.top = this.brk; if (this.brk > this.u8.length) throw new Error("Speicher voll"); } this.dv.setUint32(a - 16, n, true); this.u8.fill(0, a, a + n); return a; }
  mfree(a) { if (!a) return; if (this.ghost) this.keepFree(); const n = this.dv.getUint32(a - 16, true); let l = this.free.get(n); if (!l) this.free.set(n, l = []); l.push(a); }
  ticks() { if (this.net) return this.vt; this.vt += 0.02; return this.vt | 0; } // game clock; the host advances it, a polling loop nudges it
  event(e) { this.events.push(e); if (this.events.length > 200) this.events.shift(); }
  mouse(x, y) { const s = this.screen; if (!s) return; this.event({ t: 4, x, y, dx: x - (this.mx | 0), dy: y - (this.my | 0) }); this.mx = x; this.my = y; }
  button(b, down) { this.mb = down ? 1 << (b - 1) : 0; this.event({ t: down ? 5 : 6, b, x: this.mx | 0, y: this.my | 0 }); }
  key(sym, down, uni = 0) { if (this.keys) this.u8[this.keys + sym] = down ? 1 : 0; this.event({ t: down ? 2 : 3, sym, uni: down ? uni : 0 }); }
  TICK = 0.01;
  // places inside GeneRally 1.2d: cars start at 0x4A5210, 0x194 bytes each
  mine = 273; frac = 1; fixed = 0; net = false; noDraw = false; // online: key code of the own car, clock of the shared race
  me() { return this.carOf(this.mine); }
  carOf(k) { for (let i = 0; i < 6; i++) if (this.i32[(0x4A5258 + i * 0x194) >> 2] === k) return i; return -1; }
  step() { this.vt += 10; this.wait = null; return this.run(); } // 10 ms of an online race
  /* Looking ahead: the phone calculates the race on with the buttons known so far, shows that, and goes back to the certain state before
     it goes on. All that a race changes is copied: variables, stack, small memory blocks, map of the ground; not the pictures, not the sound. */
  ranges() { if (this.rgA === this.brk) return this.rg; const out = [[0x1F000, 0x21000], [0x3FB000, 0x400000], [0x4A4000, 0x4AC000]], keep = this.dv.getUint32(0x4A4764, true) - 16, au = this.audio ? this.audio.buf - 16 : 0; for (let p = HEAP; p < this.brk;) { const n = this.dv.getUint32(p, true), e = p + 16 + n; if ((n < 65536 || p === keep) && p !== au) { const l = out[out.length - 1]; if (l[1] === p) l[1] = e; else out.push([p, e]); } p = e; } this.rgA = this.brk; this.rg = out; this.cop = new Uint8Array(out.reduce((a, q) => a + q[1] - q[0], 0)); return out; }
  look() { const u = this.u8, g = this.g; let o = 0; for (const [a, b] of this.ranges()) { this.cop.set(u.subarray(a, b), o); if (a === 0x4A4000) this.aud = o + 0x7060; o += b - a; } this.sv = { r: REG.map(k => g[k].value), p: this.pending.slice(), vt: this.vt, ev: this.events.slice(), w: this.wait, fl: this.flips, idf: this.idleFlips }; this.ghost = true; }
  // the sound goes on by itself and must not be set back
  hush() { this.u8.set(this.cop.subarray(this.aud, this.aud + 0xD0), 0x4AB060); }
  unlook() { if (!this.sv) return; const u = this.u8, g = this.g, s = this.sv, au = u.slice(0x4AB060, 0x4AB130); let o = 0; for (const [a, b] of this.rg) { u.set(this.cop.subarray(o, o + b - a), a); o += b - a; } u.set(au, 0x4AB060); REG.forEach((k, i) => { g[k].value = s.r[i]; }); g.unw.value = 0; g.nfr.value = 0; this.pending = s.p; this.vt = s.vt; this.events = s.ev; this.wait = s.w; this.flips = s.fl; this.idleFlips = s.idf; if (s.free) { this.free = s.free; this.brk = s.brk; } this.sv = null; this.ghost = false; }
  off = []; // what a corrected car still lacks to its new place, shrinks to nothing within a moment
  // all phones begin the shared race with the same clock and the same random numbers
  sync(seed, mine) { this.hookDraw(); this.net = true; this.mine = mine; this.vt = 1e6; this.i32[0x4A47D8 >> 2] = 1e6; this.u8[0x4A475C] = 0; let q = seed | 0; const t = this.i32[0x4A47E4 >> 2] >> 2; for (let i = 0; i < 256; i++) { q = Math.imul(q, 1103515245) + 12345 | 0; this.f32[t + i] = (q >>> 8 & 0xFFFF) / 65536; } this.seed = seed | 0; }
  // fingerprint of everything that decides the race: phase, random numbers, all cars (4 to 7 and 0xE8 to 0x18F are only shadows and tyre marks)
  print() { let h = this.seed ^ this.state; const n = Math.min(6, this.i32[0x4A4DC0 >> 2]) * 0x194 >> 2, a = 0x4A5210 >> 2; for (let i = 0; i < n; i++) if (i % 101 !== 1 && i % 101 < 58 || i % 101 > 99) h = Math.imul(h ^ this.i32[a + i], 0x01000193) + (h >>> 15) | 0; return h >>> 0; }
  plugWheel() { const i = this.me(); if (i < 0) return; for (const [o, d] of [[0x30, 0x10000], [0x3C, 0]]) { const p = (0x4A5210 + i * 0x194 + o) >> 2; if (this.i32[p] !== 0 || this.i32[p + 2] !== d) { this.i32[p] = 0; this.i32[p + 1] = 0; this.i32[p + 2] = d; } } }
  get state() { return this.u8[0x4A47E3]; }
  carOnScreen(i) { const f = a => this.dv.getFloat32(a, true), p = 0x4A5268 + i * 0x194, x = f(p) - f(0x4AB010), y = f(p + 4) - f(0x4AB014), z = f(p + 8) - f(0x4AB018), w = x * f(0x4AB004) + y * f(0x4AB008) + z * f(0x4AB00C), s = f(0x4A4768); if (!(w > .01)) return null; return [((x * f(0x4AB01C) + y * f(0x4AB020) + z * f(0x4AB024)) / w + .5) * s, ((x * f(0x4AAFF8) + y * f(0x4AAFFC) + z * f(0x4AB000)) / w + f(0x4A4750) * .5) * s]; }
  hookDraw() { const p = 0x4A4D20 >> 2, h = this.fnptr("$draw"); if (this.i32[p] !== h) { this.drawFn = this.i32[p]; this.i32[p] = h; } this.smooth = true; }
  // pixels per unit of length in the middle of the picture, for a picture 480 high: how large the cars look on this track
  carScale(h) { const f = q => this.dv.getFloat32(q, true), i = Math.max(0, this.me()), d = f(0x4AB008), t = (f(0x4A526C + i * 0x194) - f(0x4AB014)) / d; return t > 1 && t < 1e5 ? f(0x4A4768) / t * 480 / h : 0; }
  // The same mixing as in the original (0x46F080), but its engine, tyre and crash sounds stay silent, because klang.js plays them;
  // they only move on, so that every channel is free again at the same time as before.
  mixOwn(out) { const a = this.audio; if (!a || a.paused || this.dead) return false; const u = this.i32, f = this.f32, s = this.i16, n = a.size >> 2, B = u[0x4AAFEC >> 2], N = u[0x4AAFF0 >> 2] - B >> 2, own = new Set(), of = h => { const k = u[h >> 2]; if (k > 0 && k <= N) { const o = u[B + (k - 1) * 4 >> 2]; if (o) own.add(u[o >> 2]); } }; for (let i = 0; i < 6; i++) of(0x4A4D24 + i * 4); of(0x4A4E04); of(0x4A4DBC);
    const L = out[0], R = out[1]; L.fill(0); R.fill(0); for (let c = 0; c < 16; c++) { const q = 0x4AB068 + c * 12 >> 2, o = u[q]; if (!o) continue; const p = u[o >> 2], r = f[o + 4 >> 2], v = u[o + 8 >> 2] / 4194304, d = u[p >> 2] >>> 1, m = u[p + 4 >> 2] / 2, loop = u[q + 2]; let x = f[q + 1];
      if (own.has(p)) { x += r * n; if (x >= m) { if (loop && m > 0) x %= m; else { x = 0; u[q] = 0; } } } else for (let i = 0; i < n; i++) { const j = d + (x | 0) * 2; L[i] += s[j] * v; R[i] += s[j + 1] * v; x += r; if (x >= m) { if (loop) x -= m; else { x = 0; u[q] = 0; break; } } } f[q + 1] = x; }
    for (let i = 0; i < n; i++) { L[i] /= 1 + Math.abs(L[i]); R[i] /= 1 + Math.abs(R[i]); } return true; }
  mixAudio(out) { const a = this.audio; if (!a || a.paused || this.dead) return false; const n = a.size, ea = this.g.eax.value, ed = this.g.edx.value; this.u8.fill(0, a.buf, a.buf + n); this.call(a.cb, 0, a.ud, a.buf, n); this.g.eax.value = ea; this.g.edx.value = ed; const s = this.i16, o = a.buf >> 1; for (let i = 0; i < n >> 2; i++) { out[0][i] = s[o + i * 2] / 32768; out[1][i] = s[o + i * 2 + 1] / 32768; } return true; }
}

function printf(M, f, ap) {
  const dv = M.dv; let o = ""; const re = /%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(hh|h|ll|l|I64|I32|L)?([diuxXcsfgeEGp%])/g; let last = 0, m;
  while ((m = re.exec(f))) { o += f.slice(last, m.index); last = re.lastIndex; let [, fl, w, p, sz, c] = m; if (c === "%") { o += "%"; continue; }
    if (w === "*") { w = dv.getInt32(ap, true); ap += 4; if (w < 0) { fl += "-"; w = -w; } } if (p === "*") { p = dv.getInt32(ap, true); ap += 4; } let s, num = true;
    if ("diuxXp".includes(c)) { let v; if (sz === "ll" || sz === "I64") { v = c === "d" || c === "i" ? dv.getBigInt64(ap, true) : dv.getBigUint64(ap, true); ap += 8; } else { v = c === "d" || c === "i" ? dv.getInt32(ap, true) : dv.getUint32(ap, true); ap += 4; if (sz === "h") v = c === "d" || c === "i" ? (v << 16) >> 16 : v & 65535; }
      s = "xXp".includes(c) ? v.toString(16) : v.toString(); if (c === "X" || c === "p") s = s.toUpperCase(); if (c === "p") s = s.padStart(8, "0"); if (p !== undefined) { const ng = s[0] === "-"; s = (ng ? "-" : "") + s.slice(ng ? 1 : 0).padStart(+p, "0"); } if ((c === "d" || c === "i") && fl.includes("+") && v >= 0) s = "+" + s; }
    else if ("fgGeE".includes(c)) { const v = dv.getFloat64(ap, true); ap += 8; const q = p === undefined ? 6 : +p; s = c === "f" ? v.toFixed(q) : c === "e" || c === "E" ? v.toExponential(q).replace(/e([+-])(\d)$/, "e$10$2") : fmtG(v, q); if (fl.includes("+") && v >= 0) s = "+" + s; }
    else if (c === "c") { s = String.fromCharCode(dv.getInt32(ap, true) & 255); ap += 4; num = false; } else { const q = dv.getUint32(ap, true); ap += 4; s = q ? M.str(q) : "(null)"; if (p !== undefined) s = s.slice(0, +p); num = false; }
    w = +w || 0; if (s.length < w) { if (fl.includes("-")) s = s.padEnd(w); else if (fl.includes("0") && num) { const g = /^[+-]/.test(s) ? s[0] : ""; s = g + s.slice(g.length).padStart(w - g.length, "0"); } else s = s.padStart(w); } o += s; }
  return o + f.slice(last);
}
function fmtG(v, p) { if (v === 0) return "0"; if (!p) p = 1; const e = Math.floor(Math.log10(Math.abs(v))); let s; if (e < -5 || e >= p) { s = v.toExponential(p - 1).replace(/\.?0+e/, "e").replace(/e([+-])(\d)$/, "e$10$2"); } else { s = v.toFixed(Math.max(0, p - 1 - e)); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); } return s; }

function makeApi(M) {
  const { u8, dv } = M; const g = () => M.g; const A = {};
  const arg = i => dv.getInt32(M.g.esp.value + 4 + i * 4, true), uarg = i => arg(i) >>> 0;
  const w32 = (a, v) => dv.setInt32(a, v, true), r32 = a => dv.getInt32(a, true), ru = a => dv.getUint32(a, true);
  // def(name, bytes popped by callee, function(this)); return value goes to eax
  const def = (n, clean, f) => { A[n] = () => { const G = M.g; const v = f(G.ecx.value); if (v !== undefined) G.eax.value = v === true ? 1 : v === false ? 0 : v | 0; G.esp.value += 4 + clean * 4; }; };
  const cd = (n, f) => def(n, 0, f), noop = (list, clean, v) => list.split(" ").forEach(n => def(n, clean, () => v));
  const f64 = f => { M.g.st0.value = f; };
  /* --- C runtime --- */
  cd("malloc", () => M.malloc(uarg(0))); cd("free", () => { M.mfree(uarg(0)); });
  noop("_set_app_type __setusermatherr _configure_narrow_argv _initialize_narrow_environment _initialize_onexit_table _register_onexit_function _crt_atexit _cexit _c_exit _register_thread_local_exe_atexit_callback _set_fmode _configthreadlocale _set_new_mode _controlfp_s __vcrt_InitializeCriticalSectionEx __telemetry_main_invoke_trigger __telemetry_main_return_trigger _callnewh _seh_filter_exe _lock_file _unlock_file setvbuf fflush _invalid_parameter_noinfo _except1", 0, 0);
  const stat = n => { let a; return () => a || (a = M.malloc(n), u8.fill(0, a, a + n), a); }; const sErr = stat(16), sCom = stat(16), sCmd = stat(64);
  cd("_errno", () => sErr()); cd("__p__commode", () => sCom()); cd("_get_narrow_winmain_command_line", () => { const a = sCmd(); u8[a] = 0; return a; });
  const sFull = stat(64); def("GetCommandLineA", 0, () => { const a = sFull(); M.wstr(a, '"' + ROOT + '\\GeneRally.exe"'); return a; });
  const init = ck => () => { for (let a = uarg(0), e = uarg(1); a < e; a += 4) { const f = ru(a); if (f) { const r = M.call(f, 0); if (ck && r) return r; } } return 0; }; cd("_initterm", init(false)); cd("_initterm_e", init(true));
  const die = n => cd(n, () => { M.exited = n; throw Object.assign(new Error("Programmende: " + n), { exit: n === "exit" || n === "_exit" }); }); ["exit", "_exit", "terminate", "_invalid_parameter_noinfo_noreturn", "__std_terminate"].forEach(die);
  cd("_time64", () => { const t = M.fixed ? M.fixed + Math.floor(M.vt / 1000) : Math.floor(Date.now() / 1000), p = uarg(0); if (p) { w32(p, t); w32(p + 4, 0); } M.g.edx.value = 0; return t; });
  M.seed = 1; cd("srand", () => { M.seed = arg(0); }); cd("rand", () => { M.seed = (Math.imul(M.seed, 214013) + 2531011) | 0; return (M.seed >>> 16) & 0x7FFF; });
  cd("atoi", () => parseInt(M.str(uarg(0)), 10) || 0); cd("atof", () => { f64(parseFloat(M.str(uarg(0))) || 0); }); cd("floor", () => { f64(Math.floor(dv.getFloat64(M.g.esp.value + 4, true))); });
  cd("tolower", () => { const c = arg(0); return c >= 65 && c <= 90 ? c + 32 : c; });
  const cmp = (a, b, n, ci) => { for (let i = 0; i < n; i++) { let x = u8[a + i], y = u8[b + i]; if (ci) { if (x >= 65 && x <= 90) x += 32; if (y >= 65 && y <= 90) y += 32; } if (x !== y) return x - y; if (!x) return 0; } return 0; };
  cd("_stricmp", () => cmp(uarg(0), uarg(1), 1e9, true)); cd("strncmp", () => cmp(uarg(0), uarg(1), uarg(2), false));
  cd("strncpy", () => { const d = uarg(0), s = uarg(1), n = uarg(2); let i = 0; for (; i < n && u8[s + i]; i++) u8[d + i] = u8[s + i]; for (; i < n; i++) u8[d + i] = 0; return d; });
  cd("strchr", () => { let a = uarg(0); const c = arg(1) & 255; for (;; a++) { if (u8[a] === c) return a; if (!u8[a]) return 0; } });
  cd("strrchr", () => { let a = uarg(0), r = 0; const c = arg(1) & 255; for (;; a++) { if (u8[a] === c) r = a; if (!u8[a]) return r; } });
  cd("memchr", () => { const a = uarg(0), c = arg(1) & 255, n = uarg(2); for (let i = 0; i < n; i++) if (u8[a + i] === c) return a + i; return 0; });
  cd("__stdio_common_vsprintf", () => { const s = printf(M, M.str(uarg(4)), uarg(6)), b = uarg(2), n = uarg(3); if (b && n) M.wstr(b, s, n); return s.length; });
  cd("__stdio_common_vsscanf", () => { const s = M.str(uarg(2)), f = M.str(uarg(4)); let ap = uarg(6), p = 0, n = 0; const re = /\s+|%(\*)?(\d+)?(l|h|ll|I64)?([dixufgesc]|\[[^\]]+\])|./g; let m; const ws = () => { while (/\s/.test(s[p] || "")) p++; };
    while ((m = re.exec(f))) { if (/^\s/.test(m[0])) { ws(); continue; } if (!m[4]) { if (s[p] !== m[0]) break; p++; continue; } const c = m[4]; if (c !== "c" && c[0] !== "[") ws(); let t = s.slice(p, m[2] ? p + +m[2] : undefined), q;
      if (c === "d" || c === "u") q = /^[+-]?\d+/.exec(t); else if (c === "i") q = /^[+-]?(0x[\da-f]+|\d+)/i.exec(t); else if (c === "x") q = /^(0x)?[\da-f]+/i.exec(t); else if ("fge".includes(c)) q = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(t); else if (c === "s") q = /^\S+/.exec(t); else if (c === "c") q = t ? [t.slice(0, +m[2] || 1)] : null; else q = new RegExp("^" + c.replace(/\\/g, "\\\\") + "+").exec(t);
      if (!q) { if (p >= s.length && !n) return -1; break; } p += q[0].length; if (m[1]) continue; const d = ru(ap); ap += 4; n++;
      if (c === "s" || c[0] === "[") M.wstr(d, q[0]); else if (c === "c") for (let i = 0; i < q[0].length; i++) u8[d + i] = q[0].charCodeAt(i); else if ("fge".includes(c)) m[3] === "l" ? dv.setFloat64(d, parseFloat(q[0]), true) : dv.setFloat32(d, parseFloat(q[0]), true); else { const v = parseInt(q[0], c === "x" ? 16 : /0x/i.test(q[0]) ? 16 : 10); m[3] === "h" ? dv.setInt16(d, v, true) : w32(d, v); } }
    return n; });
  cd("__std_exception_copy", () => { const s = uarg(0), d = uarg(1); w32(d, r32(s)); u8[d + 4] = 0; }); cd("__std_exception_destroy", () => {});
  cd("_CxxThrowException", () => { let w = ""; try { const o = uarg(0); w = M.str(ru(o + 4)); } catch (e) {} throw new Error("Ausnahme im Spiel: " + w); });
  for (const n of ["?_Xbad_alloc@std@@YAXXZ", "?_Xlength_error@std@@YAXPBD@Z", "?_Xout_of_range@std@@YAXPBD@Z"]) cd(n, () => { throw new Error("Ausnahme im Spiel: " + n); });
  /* --- files --- */
  const save = f => { if (M.host.fileChanged) M.host.fileChanged(f.name.slice(ROOT.length + 1), f); };
  const FO = a => M.handles.get(a);
  const grow = (f, n) => { if (n > f.data.length) { const d = new Uint8Array(Math.max(n, f.data.length * 2, 256)); d.set(f.data.subarray(0, f.len)); f.data = d; } if (n > f.len) f.len = n; };
  cd("?_Fiopen@std@@YAPAU_iobuf@@PBDHH@Z", () => { if (M.ghost) throw new Error("Vorausschau"); const p = M.path(M.str(uarg(0))), md = arg(1), k = p.toLowerCase(); let f = M.files.get(k); if (k.endsWith(".trk")) { M.trkFile = p.split("\\").pop().slice(0, -4); M.trk = M.trkFile.replace(/\++$/, ""); } const wr = md & (2 | 8 | 16);
    if (M.dirs.has(k)) return 0; if (!f) { if (md & 0x40 || !wr || ((md & 3) === 3 && !(md & 24))) { M.nofile = p; return 0; } const dn = p.slice(0, p.lastIndexOf("\\")).toLowerCase(); if (!M.dirs.has(dn)) return 0; f = { name: p, data: new Uint8Array(256), len: 0 }; M.files.set(k, f); }
    if (md & 16 || (md & 2 && !(md & 1) && !(md & 8))) f.len = 0; const h = M.malloc(32); M.handles.set(h, { f, pos: md & 4 ? f.len : 0, app: md & 8, text: !(md & 32), wr, un: -1 }); return h; });
  const rd = o => { if (o.un >= 0) { const c = o.un; o.un = -1; return c; } const f = o.f; if (o.pos >= f.len) return -1; let c = f.data[o.pos++]; if (o.text && c === 13 && f.data[o.pos] === 10 && o.pos < f.len) c = f.data[o.pos++]; else if (o.text && c === 26) { o.pos--; return -1; } return c; };
  const wrb = (o, c) => { if (o.app) o.pos = o.f.len; if (o.text && c === 10) { grow(o.f, o.pos + 1); o.f.data[o.pos++] = 13; } grow(o.f, o.pos + 1); o.f.data[o.pos++] = c; o.dirty = true; };
  cd("fgetc", () => rd(FO(uarg(0)))); cd("ungetc", () => { const o = FO(uarg(1)); o.un = arg(0) & 255; return o.un; }); cd("fputc", () => { wrb(FO(uarg(1)), arg(0) & 255); return arg(0) & 255; });
  cd("fwrite", () => { const a = uarg(0), n = uarg(1) * uarg(2), o = FO(uarg(3)); for (let i = 0; i < n; i++) wrb(o, u8[a + i]); return uarg(2); });
  cd("fclose", () => { const h = uarg(0), o = FO(h); if (o) { if (o.dirty) save(o.f); M.handles.delete(h); M.mfree(h); } return 0; });
  const tell = o => o.pos - (o.un >= 0 ? 1 : 0);
  cd("fgetpos", () => { const o = FO(uarg(0)); w32(uarg(1), tell(o)); w32(uarg(1) + 4, 0); return 0; }); cd("fsetpos", () => { const o = FO(uarg(0)); o.pos = r32(uarg(1)); o.un = -1; return 0; });
  cd("_fseeki64", () => { const o = FO(uarg(0)), w = arg(3), n = arg(1) + (w === 0 ? 0 : w === 1 ? tell(o) : o.f.len); if (n < 0) return -1; o.pos = n; o.un = -1; return 0; });
  cd("_get_stream_buffer_pointers", () => { const h = uarg(0); if (uarg(1)) w32(uarg(1), h + 8); if (uarg(2)) w32(uarg(2), h + 12); if (uarg(3)) w32(uarg(3), h + 16); w32(h + 8, 0); w32(h + 12, 0); w32(h + 16, 0); return 0; });
  cd("_chdir", () => { const p = M.path(M.str(uarg(0))); if (!M.dirs.has(p.toLowerCase())) return -1; M.cwd = p; return 0; });
  cd("_mkdir", () => { const p = M.path(M.str(uarg(0))), k = p.toLowerCase(); if (M.dirs.has(k)) return -1; M.dirs.add(k); M.dirNames.set(k, p); return 0; });
  const rm = p => { const k = p.toLowerCase(), f = M.files.get(k); if (!f) return false; M.files.delete(k); if (M.host.fileRemoved) M.host.fileRemoved(f.name.slice(ROOT.length + 1)); return true; };
  cd("_unlink", () => rm(M.path(M.str(uarg(0)))) ? 0 : -1);
  def("MoveFileA", 2, () => { const a = M.path(M.str(uarg(0))), b = M.path(M.str(uarg(1))), f = M.files.get(a.toLowerCase()); if (!f || M.files.has(b.toLowerCase())) return 0; const d = f.data.slice(0, f.len); rm(a); M.addFile(b, d); save(M.files.get(b.toLowerCase())); return 1; });
  def("SHFileOperationA", 1, () => { const s = uarg(0); if (r32(s + 4) !== 3) return 1; const p = M.path(M.str(ru(s + 8))), k = p.toLowerCase(); if (M.files.has(k)) rm(p); else for (const q of [...M.files.keys()]) if (q.startsWith(k + "\\")) rm(M.files.get(q).name); for (const d of [...M.dirs]) if (d === k || d.startsWith(k + "\\")) M.dirs.delete(d); return 0; });
  const fillFD = (a, e) => { u8.fill(0, a, a + 320); w32(a, e.dir ? 0x10 : 0x20); w32(a + 32, e.len || 0); M.wstr(a + 44, e.n, 260); };
  def("FindFirstFileA", 2, () => { const p = M.path(M.str(uarg(0))), i = p.lastIndexOf("\\"), d = p.slice(0, i).toLowerCase(), pat = p.slice(i + 1).toLowerCase(); const re = new RegExp("^" + (pat === "*.*" ? "*" : pat).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$"); const L = [];
    if (pat === "*" || pat === "*.*") L.push({ n: ".", dir: 1 }, { n: "..", dir: 1 });
    for (const q of M.dirs) { const j = q.lastIndexOf("\\"); if (q.slice(0, j) === d && re.test(q.slice(j + 1))) L.push({ n: (M.dirNames.get(q) || q).slice(j + 1), dir: 1 }); } for (const [q, f] of M.files) { const j = q.lastIndexOf("\\"); if (q.slice(0, j) === d && re.test(q.slice(j + 1))) L.push({ n: f.name.slice(j + 1), len: f.len }); }
    if (!L.length) return -1; const h = M.nh++; M.handles.set(h, { L, i: 1 }); fillFD(uarg(1), L[0]); return h; });
  def("FindNextFileA", 2, () => { const h = FO(uarg(0)); if (!h || h.i >= h.L.length) return 0; fillFD(uarg(1), h.L[h.i++]); return 1; }); def("FindClose", 1, () => { M.handles.delete(uarg(0)); return 1; });
  /* --- kernel --- */
  noop("GetCurrentProcess GetCurrentProcessId GetCurrentThreadId", 0, 1); noop("IsDebuggerPresent", 0, 0); noop("SetUnhandledExceptionFilter UnhandledExceptionFilter IsProcessorFeaturePresent InitializeSListHead EnterCriticalSection LeaveCriticalSection DeleteCriticalSection SetEvent ResetEvent CloseHandle GetStartupInfoW", 1, 0); noop("WaitForSingleObjectEx", 3, 0); noop("CreateEventW", 4, 0x99); noop("GetProcAddress", 2, 0);
  def("GetModuleHandleW", 1, () => uarg(0) ? 0x99 : M.base); def("TerminateProcess", 2, () => { throw new Error("TerminateProcess"); });
  def("GetSystemTimeAsFileTime", 1, () => { const t = BigInt(Date.now()) * 10000n + 116444736000000000n; dv.setBigInt64(uarg(0), t, true); }); def("QueryPerformanceCounter", 1, () => { dv.setBigInt64(uarg(0), BigInt(Math.floor(performance.now() * 1000)), true); return 1; });
  const sysTime = a => { const d = new Date(), v = [d.getFullYear(), d.getMonth() + 1, d.getDay(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()]; v.forEach((x, i) => dv.setUint16(a + i * 2, x, true)); }; def("GetSystemTime", 1, () => sysTime(uarg(0)));
  def("lstrlenA", 1, () => M.str(uarg(0)).length);
  def("GetDateFormatA", 6, () => { const p = uarg(2), v = i => dv.getUint16(p + i * 2, true); const s = `${String(v(3)).padStart(2, "0")}.${String(v(1)).padStart(2, "0")}.${v(0)}`; if (uarg(5)) M.wstr(uarg(4), s, uarg(5)); return s.length + 1; });
  def("CompareStringA", 6, () => { const S = (a, n) => n < 0 ? M.str(a) : dec.decode(u8.subarray(a, a + n)); const fl = arg(1); let a = S(uarg(2), arg(3)), b = S(uarg(4), arg(5)); if (fl & 1) { a = a.toLowerCase(); b = b.toLowerCase(); } const la = a.toLowerCase(), lb = b.toLowerCase(); return la < lb ? 1 : la > lb ? 3 : a < b ? 1 : a > b ? 3 : 2; });
  def("MessageBoxA", 4, () => { const t = M.str(uarg(1)); M.g.unw.value = 1; M.wait = { box: t, type: arg(3) }; return 1; });
  def("EnumDisplaySettingsA", 3, () => { const n = arg(1), a = uarg(2), m = M.host.modes[n]; if (!m) return 0; w32(a + 0x68, 32); w32(a + 0x6C, m[0]); w32(a + 0x70, m[1]); w32(a + 0x78, 60); return 1; });
  // The original moves in steps of 10 ms, the screen shows a picture every 16.7 ms. Just for drawing, every car is put back
  // by the part of a step that has not passed yet, so it glides instead of taking one or two steps per picture.
  { const G = M.g, F = M.f32, ret = (n, v) => { A[n] = () => { const g = M.g; g.eax.value = v(g.esp.value + 8 >> 2, g); g.esp.value += 4; }; };
    // what flies about, by the place in the original that draws it: 0 smoke, 1 sparks, 2 dark smoke, 3 dust, 4 grass, 5 mud, 6 snow, 7 splinters, 8 fire
    const PUFF = { 0x41A61F: 0, 0x41A2C9: 1, 0x419C46: 2, 0x41AF59: 3, 0x41A8D3: 4, 0x41AC13: 5, 0x41B2A8: 6, 0x41B5A9: 7, 0x419F90: 8 };
    A.$pic = () => { QU.reset(M); M.track = M.trk; M.scenes = (M.scenes || 0) + 1; if (M.host.pic) M.host.pic(); { const n = M.host.laps ? M.host.laps(M) : 0; if (n > 0 && !M.u8[0x4A4733]) M.i32[0x4A4760 >> 2] = n; } if (M.host.hd) { M.scene = { name: M.trk, at: [], c: [], k: [], v: [] }; M.fig = { t: [], d: [], p: [] }; if (M.host.text) M.txt = (...q) => M.host.text(M, ...q); M.hookDraw(); } M.g.esp.value += 4; };
    A.$tri = () => { const g = M.g, sp = g.esp.value >> 2, S = M.scene; if (S) { S.at.push(M.i32[sp + 1]); S.c.push(g.ecx.value & 255); S.k.push(M.i32[0x4A4738 >> 2]); const x = F[0x4AB010 >> 2], y = F[0x4AB014 >> 2], z = F[0x4AB018 >> 2]; for (let p = sp + 11; p < sp + 20; p += 3) S.v.push(F[p] + x, F[p + 1] + y, F[p + 2] + z); } g.esp.value += 4; };
    // three corners (x, y, distance) and how bright each of them is; colour
    ret("$car", (p, g) => { const f = M.fig; if (!f) return 1; const t = f.t; for (let i = 0; i < 9; i++) t.push(F[p + i]); const c = g.ecx.value & 255; t.push(F[0x1FE40 >> 2], F[p + 9], F[p + 10], c); if (c >= 192) f.car = c - 192 >> 3; return 0; });
    ret("$dot", (p, g) => { const f = M.fig; if (M.i32[p - 1] > 0x419000) { if (M.noDraw) return 0; if (!f) return 1;
      // fireworks at the ceremony come without a new picture of the cars: only those of this moment count, or they would pile up
      const k = PUFF[M.i32[p - 1]] ?? 14; if (k === 14) { if (f.n < 0) f.n = f.p.length; if (f.at !== M.vt) { f.at = M.vt; f.p.length = f.n; } }
      f.p.push(F[p], F[p + 1], F[p + 2], F[0x1FE44 >> 2], g.ecx.value & 255, k); return 0; } if (!f) return 1; f.d.push(F[p], F[p + 1], F[p + 2], F[0x1FE44 >> 2], g.ecx.value & 255, f.car | 0, [0x411E65, 0x415B84].includes(M.i32[p - 1]) ? 2 : 1); return 0; });
    // every line of text in a race: words, position, colour. With M.txt the page writes it itself
    ret("$mark", () => M.ghost || M.trial ? 0 : 1); // tyre marks stay on the ground: only from what really happened
    ret("$text", (p, g) => { if (M.ghost) return 0; if (!M.txt) return 1; const a = g.ecx.value >>> 0, n = r32(a + 16), q = r32(a + 20) > 15 ? ru(a) : a; M.txt(dec.decode(u8.slice(q, q + Math.min(n, 60))), g.edx.value | 0, M.i32[p], M.i32[p + 1] & 255, M.i32[p - 1] >>> 0); return 0; });
    ret("$shad", () => M.fig ? 0 : 1); }
  { const G = M.g, on = fn => () => { const g = M.g; if (M.phys) fn(g); g.esp.value += 4; };
    A.$step = on(g => { const p = M.phys; if (!QU.runs(M)) return FA.step(M, g.ecx.value); if (M.physQ !== p) { if (!M.physQ || M.physQ.of !== p) M.physQ = { ...p, on: p.on & ~FA.TOW, of: p }; } M.phys = M.physQ; FA.step(M, g.ecx.value); M.phys = p; }); A.$hit = () => { const g = M.g; g.eax.value = QU.runs(M) ? 0 : M.phys ? FA.hit(M, g.ecx.value, g.edx.value) : 1; g.esp.value += 4; }; A.$end = () => { if (M.phys) FA.end(M); QU.tick(M); M.g.esp.value += 4; };
    A.$key = () => { const g = M.g; g.eax.value = M.phys ? FA.key(M, M.i32[g.esp.value + 4 >> 2], g.edi.value) : -1; g.esp.value += 4; }; }
  const rot = [], tmp = new Float32Array(9);
  // remembers how the cars stand one step before the one that is drawn
  M.prime = () => { const F = M.f32, k = Math.round(M.vt / 10), n = Math.min(6, r32(0x4A4DC0)); for (let c = 0; c < n; c++) { const o = 0x4A5210 + c * 0x194 >> 2, q = rot[c] || (rot[c] = { k: -9, R: new Float32Array(9), D: new Float32Array(9), L: new Float32Array(42), E: new Float32Array(42) }); for (let i = 0; i < 9; i++) q.R[i] = F[o + 31 + i]; for (let w = 0; w < 42; w += 3) { const x = F[o + 58 + w] - F[o + 22], y = F[o + 59 + w] - F[o + 23], z = F[o + 60 + w] - F[o + 24]; for (let i = 0; i < 3; i++) q.L[w + i] = x * q.R[i * 3] + y * q.R[i * 3 + 1] + z * q.R[i * 3 + 2]; } q.k = k; } };
  cd("$draw", M.paint = () => { if (M.noDraw) return; const now = Math.round((M.net ? M.vt : (M.vt | 0) - r32(0x4A4788)) / 10), st = M.u8[0x4A47E3], n = M.smooth && st >= 1 && st <= 4 ? Math.min(6, ru(0x4A4DC0)) : 0, back = (1 - (M.net ? M.frac : Math.min(1, r32(0x4A4788) / 10))) * M.TICK, sv = [], F = M.f32; for (let c = 0; c < n; c++) { const o = 0x4A5210 + c * 0x194 >> 2, v = [F[o + 25] * back, F[o + 26] * back, F[o + 27] * back]; if (Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > 3) continue; for (let a = o + 22; a < o + 25; a++) sv.push([a, F[a]]); for (let a = o + 31; a < o + 40; a++) sv.push([a, F[a]]); for (let a = o + 58; a < o + 100; a++) sv.push([a, F[a]]);
      // the car also turns a little between two steps, otherwise it would jerk in curves: how far it turned in the last step tells how much to take back
      const q = rot[c] || (rot[c] = { k: -9, R: new Float32Array(9), D: new Float32Array(9), L: new Float32Array(42), E: new Float32Array(42) }), dk = now - q.k; if (dk) { for (let i = 0; i < 9; i++) { q.D[i] = dk > 0 && dk < 8 ? (F[o + 31 + i] - q.R[i]) / dk : 0; q.R[i] = F[o + 31 + i]; } q.k = now; }
      const b = back / M.TICK, N = tmp, O = M.off[c]; if (O) for (let k = 0; k < 3; k++) v[k] -= O[k]; for (let i = 0; i < 9; i += 3) { const x = q.R[i] - q.D[i] * b + (O ? O[3 + i] : 0), y = q.R[i + 1] - q.D[i + 1] * b + (O ? O[4 + i] : 0), z = q.R[i + 2] - q.D[i + 2] * b + (O ? O[5 + i] : 0), l = Math.sqrt(x * x + y * y + z * z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
      const px = F[o + 22], py = F[o + 23], pz = F[o + 24], R = q.R; for (let a = o + 58; a < o + 100; a += 3) { const x = F[a] - px, y = F[a + 1] - py, z = F[a + 2] - pz; if (Math.abs(x) + Math.abs(y) + Math.abs(z) > 9) { for (let k = 0; k < 3; k++) F[a + k] -= v[k]; continue; } const w = a - o - 58, G = [0, 3, 6].map(i => { const u = x * R[i] + y * R[i + 1] + z * R[i + 2], j = w + i / 3; if (dk) { q.E[j] = dk > 0 && dk < 8 ? (u - q.L[j]) / dk : 0; q.L[j] = u; } return u - q.E[j] * b; }), [e, f, g] = G; for (let k = 0; k < 3; k++) F[a + k] = F[o + 22 + k] - v[k] + e * N[k] + f * N[3 + k] + g * N[6 + k]; }
      for (let k = 0; k < 3; k++) F[o + 22 + k] -= v[k]; for (let i = 0; i < 9; i++) F[o + 31 + i] = N[i]; } const bare = M.bare && !st; if (bare || QU.runs(M)) for (let c = 0; c < Math.min(6, ru(0x4A4DC0)); c++) if (bare || QU.hidden(M, c)) { const o = 0x4A5210 + c * 0x194 >> 2; for (let a = o + 22; a < o + 100; a += a === o + 22 ? 36 : 3) { sv.push([a, F[a]]); F[a] += 1e5; } } M.shown = M.carOnScreen(Math.max(0, M.me())); if (M.fig) { M.fig.t.length = M.fig.d.length = M.fig.p.length = 0; M.fig.n = -1; const m = M.fig.m || (M.fig.m = new Float32Array(72)); for (let c = 0; c < 6; c++) { const o = 0x4A5210 + c * 0x194 >> 2; for (let k = 0; k < 3; k++) m[c * 12 + k] = F[o + 22 + k]; for (let k = 0; k < 9; k++) m[c * 12 + 3 + k] = F[o + 31 + k]; } } M.call(M.drawFn, 0); for (const [a, x] of sv) F[a] = x; });
  noop("$ret0 $zero", 0, 0); noop("$ret0_4", 1, 0);
  cd("$setw", () => { w32(uarg(0) + 0x20, arg(1)); w32(uarg(0) + 0x24, 0); return arg(0); });
  /* --- C++ streams (VS2015 layout) --- */
  const T = "$basic_", tr = "@DU?$char_traits@D@std@@@std@@", sb = "basic_streambuf" + tr, ios = "basic_ios" + tr, os = "basic_ostream" + tr, is = "basic_istream" + tr, io = "basic_iostream" + tr;
  const vt = (o, k, ...a) => M.call(ru(ru(o) + k * 4), o, ...a); const iosOf = t => t + r32(ru(t) + 4), bufOf = t => ru(iosOf(t) + 0x38);
  const setst = (i, s) => { w32(i + 0xC, r32(i + 0xC) | s); };
  const sbinit = t => { for (const [p, q] of [[0xC, 4], [0x10, 8], [0x1C, 0x14], [0x20, 0x18], [0x2C, 0x24], [0x30, 0x28]]) { w32(t + p, t + q); w32(t + q, 0); } };
  let loc = 0; const locale = () => { if (loc) return loc; const vtb = M.malloc(32), z = M.fnptr("$zero"); for (let i = 0; i < 8; i++) w32(vtb + i * 4, z); const fac = M.malloc(32), vec = M.malloc(16), im = M.malloc(48); u8.fill(0, im, im + 48); w32(fac, vtb); w32(vec, 0); w32(vec + 4, fac); w32(im, vtb); w32(im + 8, vec); w32(im + 0xC, 2); return loc = im; };
  def("??0?$" + sb + "IAE@XZ", 0, t => { sbinit(t); const l = M.malloc(16); w32(l, 0); w32(l + 4, locale()); w32(t + 0x34, l); return t; });
  def("??1?$" + sb + "UAE@XZ", 0, t => { M.mfree(ru(t + 0x34)); }); def("?_Init@?$" + sb + "IAEXXZ", 0, t => { sbinit(t); });
  def("?getloc@?$" + sb + "QBE?AVlocale@2@XZ", 1, () => { const r = uarg(0); w32(r, 0); w32(r + 4, locale()); return r; });
  def("??1?$" + ios + "UAE@XZ", 0, () => {}); def("??1?$" + io + "UAE@XZ", 0, () => {}); def("??0?$" + ios + "IAE@XZ", 0, t => t);
  def("??0?$" + io + "QAE@PAV?$" + "basic_streambuf@DU?$char_traits@D@std@@@1@@Z", 2, t => { w32(t + 8, 0); w32(t + 12, 0); const i = iosOf(t); u8.fill(0, i + 4, i + 0x44); w32(i + 0xC, uarg(0) ? 0 : 4); w32(i + 0x14, 0x201); w32(i + 0x18, 6); w32(i + 0x38, arg(0)); u8[i + 0x40] = 32; return t; });
  def("?setstate@?$" + ios + "QAEXH_N@Z", 2, t => { setst(t, arg(0) | (r32(t + 0x38) ? 0 : 4)); }); def("?clear@?$" + ios + "QAEXH_N@Z", 2, t => { w32(t + 0xC, arg(0) | (r32(t + 0x38) ? 0 : 4)); });
  const putc = (s, c) => { const n = ru(ru(s + 0x30)); if (r32(s + 0x20) && n && r32(ru(s + 0x30)) > 0) { const pp = ru(s + 0x20), p = ru(pp); u8[p] = c; w32(pp, p + 1); w32(ru(s + 0x30), n - 1); return c; } return vt(s, 3, c); };
  const puts = (t, str) => { const s = bufOf(t), i = iosOf(t); let w = r32(i + 0x20); const left = (r32(i + 0x14) & 0x1C0) === 0x40, f = u8[i + 0x40], pad = Math.max(0, w - str.length); if (!left) for (let k = 0; k < pad; k++) putc(s, f); for (let k = 0; k < str.length; k++) putc(s, str.charCodeAt(k)); if (left) for (let k = 0; k < pad; k++) putc(s, f); w32(i + 0x20, 0); };
  const num = (t, v) => { const fl = r32(iosOf(t) + 0x14); return fl & 0x800 ? (v >>> 0).toString(16) : String(v); };
  def("??6?$" + os + "QAEAAV01@H@Z", 1, t => { puts(t, num(t, arg(0))); return t; }); def("??6?$" + os + "QAEAAV01@I@Z", 1, t => { puts(t, num(t, uarg(0))); return t; });
  def("??6?$" + os + "QAEAAV01@M@Z", 1, t => { const v = dv.getFloat32(M.g.esp.value + 4, true), i = iosOf(t), p = r32(i + 0x18), fl = r32(i + 0x14); puts(t, fl & 0x2000 ? v.toFixed(p) : fl & 0x1000 ? v.toExponential(p) : fmtG(v, p)); return t; });
  def("??6?$" + os + "QAEAAV01@P6AAAVios_base@1@AAV21@@Z@Z", 1, t => { M.call(uarg(0), 0, iosOf(t)); return t; });
  cd("?setw@std@@YA?AU?$_Smanip@_J@1@_J@Z", () => { const r = uarg(0); w32(r, M.fnptr("$setw")); w32(r + 8, arg(1)); w32(r + 12, arg(2)); return r; });
  def("?_Osfx@?$" + os + "QAEXXZ", 0, () => {}); cd("?uncaught_exception@std@@YA_NXZ", () => 0); def("?flush@?$" + os + "QAEAAV12@XZ", 0, t => { const s = bufOf(t); if (s) vt(s, 13); return t; });
  def("?sputc@?$" + sb + "QAEHD@Z", 1, t => putc(t, arg(0) & 255));
  const xsputn = (s, a, n) => { for (let i = 0; i < n; i++) if (putc(s, u8[a + i]) === -1) return i; return n; };
  const xsgetn = (s, a, n) => { for (let i = 0; i < n; i++) { const gp = ru(s + 0x1C), cp = ru(s + 0x2C), c = r32(cp); if (gp && ru(gp) && c > 0) { const p = ru(gp); u8[a + i] = u8[p]; w32(gp, p + 1); w32(cp, c - 1); } else { const v = vt(s, 7); if (v === -1) return i; u8[a + i] = v; } } return n; };
  def("?sputn@?$" + sb + "QAE_JPBD_J@Z", 3, t => { const r = vt(t, 9, arg(0), arg(1), arg(2)); return r; });
  def("?xsputn@?$" + sb + "MAE_JPBD_J@Z", 3, t => { const r = xsputn(t, uarg(0), arg(1)); M.g.edx.value = 0; return r; }); def("?xsgetn@?$" + sb + "MAE_JPAD_J@Z", 3, t => { const r = xsgetn(t, uarg(0), arg(1)); M.g.edx.value = 0; return r; });
  def("?uflow@?$" + sb + "MAEHXZ", 0, t => { const c = vt(t, 6); if (c === -1) return -1; const gp = ru(t + 0x1C); const p = ru(gp); w32(gp, p + 1); w32(ru(t + 0x2C), r32(ru(t + 0x2C)) - 1); return u8[p]; });
  def("?showmanyc@?$" + sb + "MAE_JXZ", 0, () => { M.g.edx.value = 0; return 0; }); def("?setbuf@?$" + sb + "MAEPAV12@PAD_J@Z", 3, t => t); def("?sync@?$" + sb + "MAEHXZ", 0, () => 0); def("?imbue@?$" + sb + "MAEXABVlocale@2@@Z", 1, () => {}); def("?_Lock@?$" + sb + "UAEXXZ", 0, () => {}); def("?_Unlock@?$" + sb + "UAEXXZ", 0, () => {});
  def("?read@?$" + is + "QAEAAV12@PAD_J@Z", 3, t => { const i = iosOf(t), n = arg(1); w32(t + 8, 0); w32(t + 12, 0); if (r32(i + 0xC)) { setst(i, 2); return t; } const r = vt(bufOf(t), 8, arg(0), n, arg(2)); w32(t + 8, r); if (r !== n) setst(i, 3); return t; });
  def("?write@?$" + os + "QAEAAV12@PBD_J@Z", 3, t => { const i = iosOf(t); if (r32(i + 0xC)) return t; const n = arg(1); if (vt(bufOf(t), 9, arg(0), n, arg(2)) !== n) setst(i, 4); return t; });
  let fp; const FP = () => fp || (fp = M.malloc(32)), bad = a => r32(a) + r32(a + 8) === -1 && r32(a + 8) === 0;
  const seekoff = (t, lo, hi, way, wh) => { const r = FP(); vt(bufOf(t), 10, r, lo, hi, way, wh); return r; };
  const seek = (cl, wh) => t => { const i = iosOf(t); if (wh === 1) w32(i + 0xC, r32(i + 0xC) & ~1); if (!(r32(i + 0xC) & 6)) { if (bad(seekoff(t, arg(0), arg(1), arg(2), wh))) setst(i, 2); } return t; };
  def("?seekg@?$" + is + "QAEAAV12@_JH@Z", 3, seek(3, 1)); def("?seekp@?$" + os + "QAEAAV12@_JH@Z", 3, seek(3, 2));
  const seekpos = wh => t => { const i = iosOf(t); if (wh === 1) w32(i + 0xC, r32(i + 0xC) & ~1); if (!(r32(i + 0xC) & 6)) { const r = FP(); vt(bufOf(t), 11, r, arg(0), arg(1), arg(2), arg(3), arg(4), arg(5), wh); if (bad(r)) setst(i, 2); } return t; };
  def("?seekg@?$" + is + "QAEAAV12@V?$fpos@U_Mbstatet@@@2@@Z", 6, seekpos(1)); def("?seekp@?$" + os + "QAEAAV12@V?$fpos@U_Mbstatet@@@2@@Z", 6, seekpos(2));
  const tellf = wh => t => { const r = uarg(0); if (r32(iosOf(t) + 0xC) & 6) { u8.fill(0, r, r + 24); w32(r, -1); w32(r + 4, -1); } else { const q = seekoff(t, 0, 0, 1, wh); u8.copyWithin(r, q, q + 24); } return r; };
  def("?tellg@?$" + is + "QAE?AV?$fpos@U_Mbstatet@@@2@XZ", 1, tellf(1)); def("?tellp@?$" + os + "QAE?AV?$fpos@U_Mbstatet@@@2@XZ", 1, tellf(2));
  def("??0_Lockit@std@@QAE@H@Z", 1, t => t); def("??1_Lockit@std@@QAE@XZ", 0, () => {}); def("??Bid@locale@std@@QAEIXZ", 0, () => 1); cd("?_Getgloballocale@locale@std@@CAPAV_Locimp@12@XZ", () => locale()); def("?always_noconv@codecvt_base@std@@QBE_NXZ", 0, () => 1);
  /* --- SDL 1.2 --- */
  noop("SDL_Init SDL_PumpEvents SDL_WM_SetCaption SDL_JoystickOpened SDL_JoystickNumButtons SDL_JoystickGetHat SDL_JoystickNumHats SDL_JoystickGetButton SDL_LockSurface SDL_UnlockSurface SDL_SaveBMP_RW", 0, 0); noop("SDL_NumJoysticks SDL_JoystickOpen", 0, 1); noop("SDL_JoystickNumAxes", 0, 2); cd("SDL_JoystickGetAxis", () => arg(1) === 0 ? Math.round(Math.max(-1, Math.min(1, M.steer)) * 32767) : 0); // axis 0 is the finger on the glass
  cd("SDL_Quit", () => {});
  let cur = 1; cd("SDL_ShowCursor", () => { const o = cur, v = arg(0); if (v >= 0) { cur = v; M.cursor = v; } return o; });
  cd("SDL_GetTicks", () => M.ticks()); cd("SDL_Delay", () => { M.idleFlips = 0; M.wait = { ms: uarg(0) }; M.g.unw.value = 1; });
  cd("SDL_GetKeyState", () => { if (!M.keys) { M.keys = M.malloc(512); u8.fill(0, M.keys, M.keys + 512); } if (uarg(0)) w32(uarg(0), 323); return M.keys; });
  cd("SDL_PollEvent", () => { const e = M.events.shift(); if (!e) return 0; const p = uarg(0); if (!p) { M.events.unshift(e); return 1; } if (e.raw) { u8.set(e.raw, p); return 1; } u8.fill(0, p, p + 20); u8[p] = e.t;
    if (e.t === 2 || e.t === 3) { u8[p + 2] = e.t === 2 ? 1 : 0; w32(p + 8, e.sym); w32(p + 12, e.mod || 0); dv.setUint16(p + 16, e.uni || 0, true); } else if (e.t === 4) { u8[p + 2] = M.mb || 0; dv.setUint16(p + 4, e.x, true); dv.setUint16(p + 6, e.y, true); dv.setInt16(p + 8, e.dx, true); dv.setInt16(p + 10, e.dy, true); } else if (e.t === 5 || e.t === 6) { u8[p + 2] = e.b; u8[p + 3] = e.t === 5 ? 1 : 0; dv.setUint16(p + 4, e.x, true); dv.setUint16(p + 6, e.y, true); } return 1; });
  cd("SDL_PushEvent", () => { M.events.push({ raw: u8.slice(uarg(0), uarg(0) + 20) }); return 0; });
  const lossOf = m => { if (!m) return [8, 0]; let s = 0; while (!(m >>> s & 1)) s++; let n = 0; while (s + n < 32 && m >>> (s + n) & 1) n++; return [8 - n, s]; };
  const mkfmt = (bpp, m) => { const f = M.malloc(40); u8.fill(0, f, f + 40); u8[f + 4] = bpp; u8[f + 5] = bpp >> 3; m.forEach((x, i) => { const [l, s] = lossOf(x >>> 0); u8[f + 6 + i] = l; u8[f + 10 + i] = s; w32(f + 16 + i * 4, x); }); u8[f + 36] = 255; if (bpp === 8) { const p = M.malloc(8), c = M.malloc(1024); u8.fill(0, c, c + 1024); w32(p, 256); w32(p + 4, c); w32(f, p); } return f; };
  const surf = (fl, w, h, bpp, m) => { const s = M.malloc(64), pitch = (w * (bpp >> 3) + 3) & ~3; u8.fill(0, s, s + 64); const px = M.malloc(pitch * h + 16); u8.fill(0, px, px + pitch * h); w32(s, fl); w32(s + 4, mkfmt(bpp, m)); w32(s + 8, w); w32(s + 12, h); dv.setUint16(s + 16, pitch, true); w32(s + 20, px); dv.setUint16(s + 36, w, true); dv.setUint16(s + 38, h, true); w32(s + 56, 1); return s; };
  const S = s => ({ s, w: r32(s + 8), h: r32(s + 12), p: dv.getUint16(s + 16, true), px: ru(s + 20), f: ru(s + 4), b: u8[ru(s + 4) + 5] }); M.surfInfo = S;
  const pal = f => ru(ru(f) + 4); M.palOf = s => pal(ru(s + 4));
  cd("SDL_SetVideoMode", () => { let w = arg(0), h = arg(1), fl = arg(3); if (!w && M.screen) { w = r32(M.screen + 8); h = r32(M.screen + 12); } if (M.screen && r32(M.screen + 8) === w && r32(M.screen + 12) === h) { w32(M.screen, fl); return M.screen; } const o = M.screen; M.screen = surf(fl, w, h, 8, [0, 0, 0, 0]); if (o) { const P = M.palOf(o); u8.copyWithin(M.palOf(M.screen), P, P + 1024); M.mfree(ru(o + 20)); } M.host.mode(w, h); return M.screen; });
  cd("SDL_GetVideoSurface", () => M.screen | 0); cd("SDL_CreateRGBSurface", () => { const b = arg(3), m = [arg(4), arg(5), arg(6), arg(7)]; return surf(arg(0), arg(1), arg(2), b, b === 32 && !m[0] ? [0xFF0000, 0xFF00, 0xFF, 0] : m); });
  cd("SDL_FreeSurface", () => { const s = uarg(0); if (!s || s === M.screen) return; M.mfree(ru(s + 20)); const f = ru(s + 4); if (ru(f)) { M.mfree(pal(f)); M.mfree(ru(f)); } M.mfree(f); M.mfree(s); });
  cd("SDL_SetPalette", () => { const s = uarg(0), c = uarg(2), f = arg(3), n = arg(4), p = pal(ru(s + 4)); u8.copyWithin(p + f * 4, c, c + n * 4); M.palDirty = true; return 1; });
  cd("SDL_FillRect", () => { const d = S(uarg(0)), r = uarg(1), c = arg(2); let x = 0, y = 0, w = d.w, h = d.h; if (r) { x = dv.getInt16(r, true); y = dv.getInt16(r + 2, true); w = dv.getUint16(r + 4, true); h = dv.getUint16(r + 6, true); if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; } w = Math.min(w, d.w - x); h = Math.min(h, d.h - y); } if (w <= 0 || h <= 0) return 0; for (let q = 0; q < h; q++) { const a = d.px + (y + q) * d.p + x * d.b; if (d.b === 1) u8.fill(c, a, a + w); else M.i32.fill(c, a >> 2, (a >> 2) + w); } return 0; });
  const near = (p, r, gg, b) => { let bi = 0, bd = 1e9; for (let i = 0; i < 256; i++) { const q = p + i * 4, a = u8[q] - r, c = u8[q + 1] - gg, e = u8[q + 2] - b, z = a * a + c * c + e * e; if (z < bd) { bd = z; bi = i; if (!z) break; } } return bi; };
  const comp = (v, f, i) => (v >>> u8[f + 10 + i] & 255 >> u8[f + 6 + i]) << u8[f + 6 + i];
  cd("SDL_UpperBlit", () => { if (M.noDraw) return 0; const s = S(uarg(0)), sr = uarg(1), d = S(uarg(2)), dr = uarg(3); let x = 0, y = 0, w = s.w, h = s.h, X0 = 0, Y0 = 0; if (sr) { x = dv.getInt16(sr, true); y = dv.getInt16(sr + 2, true); w = dv.getUint16(sr + 4, true); h = dv.getUint16(sr + 6, true); } if (dr) { X0 = dv.getInt16(dr, true); Y0 = dv.getInt16(dr + 2, true); }
    if (x < 0) { w += x; X0 -= x; x = 0; } if (y < 0) { h += y; Y0 -= y; y = 0; } w = Math.min(w, s.w - x); h = Math.min(h, s.h - y); if (X0 < 0) { w += X0; x -= X0; X0 = 0; } if (Y0 < 0) { h += Y0; y -= Y0; Y0 = 0; } w = Math.min(w, d.w - X0); h = Math.min(h, d.h - Y0); if (w <= 0 || h <= 0) return 0;
    if (s.b === d.b && !(s.b === 4 && r32(s.s) & 0x10000)) { for (let q = 0; q < h; q++) { const a = s.px + (y + q) * s.p + x * s.b; u8.copyWithin(d.px + (Y0 + q) * d.p + X0 * d.b, a, a + w * s.b); } return 0; }
    const P = d.b === 1 ? pal(d.f) : 0, Q = s.b === 1 ? pal(s.f) : 0, al = u8[s.f + 36] / 255, ca = new Map();
    for (let q = 0; q < h; q++) for (let k = 0; k < w; k++) { const sa = s.px + (y + q) * s.p + (x + k) * s.b, da = d.px + (Y0 + q) * d.p + (X0 + k) * d.b; let r, gg, b, a = 255; if (Q) { const c = Q + u8[sa] * 4; r = u8[c]; gg = u8[c + 1]; b = u8[c + 2]; } else { const v = r32(sa); r = comp(v, s.f, 0); gg = comp(v, s.f, 1); b = comp(v, s.f, 2); if (r32(s.f + 28)) a = comp(v, s.f, 3); } if (r32(s.s) & 0x10000) { a = a * (r32(s.f + 28) ? 1 : al); if (a < 128 && P) continue; }
      if (P) { const key = r << 16 | gg << 8 | b; let i = ca.get(key); if (i === undefined) ca.set(key, i = near(P, r, gg, b)); u8[da] = i; } else w32(da, r << u8[d.f + 10] | gg << u8[d.f + 11] | b << u8[d.f + 12] | (r32(d.f + 28) ? a << u8[d.f + 13] : 0)); } return 0; });
  const conv = (src, bpp, m, p) => { const s = S(src), n = surf(0, s.w, s.h, bpp, m), a = M.g.esp.value; if (bpp === 8) u8.copyWithin(M.palOf(n), p || M.palOf(src), (p || M.palOf(src)) + 1024); M.g.esp.value = a - 32; w32(a - 28, src); w32(a - 24, 0); w32(a - 20, n); w32(a - 16, 0); A.SDL_UpperBlit(); M.g.esp.value = a; return n; };
  const RGBA = [0xFF0000, 0xFF00, 0xFF, 0xFF000000 | 0]; cd("SDL_DisplayFormatAlpha", () => { const n = conv(uarg(0), 32, RGBA); w32(n, 0x10000); return n; }); cd("SDL_DisplayFormat", () => conv(uarg(0), 8, [0, 0, 0, 0], M.palOf(M.screen)));
  cd("SDL_ConvertSurface", () => { const f = uarg(1), b = u8[f + 4]; return conv(uarg(0), b, [r32(f + 16), r32(f + 20), r32(f + 24), r32(f + 28)], b === 8 ? pal(f) : 0); });
  cd("SDL_SetAlpha", () => { const s = uarg(0); w32(s, r32(s) & ~0x10000 | arg(1) & 0x10000); u8[ru(s + 4) + 36] = arg(2); return 0; });
  cd("SDL_GetRGBA", () => { const v = arg(0), f = uarg(1), o = [2, 3, 4, 5].map(uarg); if (u8[f + 4] === 8) { const c = pal(f) + (v & 255) * 4; for (let i = 0; i < 3; i++) u8[o[i]] = u8[c + i]; u8[o[3]] = 255; } else { for (let i = 0; i < 3; i++) u8[o[i]] = comp(v, f, i); u8[o[3]] = r32(f + 28) ? comp(v, f, 3) : 255; } });
  cd("SDL_Flip", () => { M.flips++; M.host.present(M); if (++M.idleFlips > 3) { M.idleFlips = 0; M.wait = { ms: 16 }; M.g.unw.value = 1; } // dialogs redraw without ever sleeping
 return 0; });
  cd("SDL_RWFromFile", () => { const p = M.path(M.str(uarg(0))), f = M.files.get(p.toLowerCase()); if (!f && !/w/.test(M.str(uarg(1)))) return 0; const h = M.nh++; M.handles.set(h, { rw: f }); return h; });
  cd("SDL_LoadWAV_RW", () => { const h = FO(uarg(0)); if (!h || !h.rw) return 0; const d = h.rw.data, v = new DataView(d.buffer, d.byteOffset, h.rw.len); let p = 12, fmt, da; while (p + 8 <= h.rw.len) { const id = v.getUint32(p, false), n = v.getUint32(p + 4, true); if (id === 0x666D7420) fmt = { tag: v.getUint16(p + 8, true), ch: v.getUint16(p + 10, true), hz: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) }; if (id === 0x64617461) da = d.subarray(p + 8, Math.min(p + 8 + n, h.rw.len)); p += 8 + n + (n & 1); }
    if (!fmt || !da || fmt.tag !== 1) return 0; const b = M.malloc(da.length + 16), sp = uarg(2); u8.set(da, b); u8.fill(0, sp, sp + 24); w32(sp, fmt.hz); dv.setUint16(sp + 4, fmt.bits === 8 ? 8 : 0x8010, true); u8[sp + 6] = fmt.ch; w32(sp + 12, da.length); w32(uarg(3), b); w32(uarg(4), da.length); return sp; });
  cd("SDL_FreeWAV", () => { M.mfree(uarg(0)); });
  const cv = new Map(); cd("SDL_BuildAudioCVT", () => { const c = uarg(0), sf = arg(1) & 65535, sc = arg(2) & 255, sh = arg(3), df = arg(4) & 65535, dc = arg(5) & 255, dh = arg(6); u8.fill(0, c, c + 84); const rt = dh / sh * dc / sc * ((df & 255) / (sf & 255)); w32(c, 1); w32(c + 28, Math.ceil(rt) + 1); dv.setFloat64(c + 32, rt, true); cv.set(c, { sf, sc, sh, dc, dh }); return 1; });
  cd("SDL_ConvertAudio", () => { const c = uarg(0), o = cv.get(c), b = ru(c + 16), n = r32(c + 20), by = (o.sf & 255) >> 3, fr = Math.floor(n / by / o.sc), src = u8.slice(b, b + n), v = new DataView(src.buffer), at = (i, k) => { i = Math.min(i, fr - 1); const p = (i * o.sc + Math.min(k, o.sc - 1)) * by; return by === 1 ? (o.sf & 0x8000 ? v.getInt8(p) : src[p] - 128) * 256 : v.getInt16(p, true); }, nf = Math.floor(fr * o.dh / o.sh); for (let i = 0; i < nf; i++) { const q = i * o.sh / o.dh, j = Math.floor(q), t = q - j; for (let k = 0; k < o.dc; k++) dv.setInt16(b + (i * o.dc + k) * 2, at(j, k) * (1 - t) + at(j + 1, k) * t, true); } w32(c + 24, nf * o.dc * 2); return 0; });
  cd("SDL_OpenAudio", () => { const d = uarg(0), o = uarg(1); const n = dv.getUint16(d + 8, true) * 2 * u8[d + 6]; w32(d + 12, n); if (o) u8.copyWithin(o, d, d + 24); M.audio = { hz: r32(d), size: n, cb: ru(d + 16), ud: r32(d + 20), buf: M.malloc(n), paused: true }; return 0; });
  cd("SDL_PauseAudio", () => { if (M.audio) M.audio.paused = !!arg(0); }); cd("SDL_CloseAudio", () => { M.audio = null; });
  return A;
}
return Machine;
})();
if (typeof module !== "undefined") module.exports = Machine;
