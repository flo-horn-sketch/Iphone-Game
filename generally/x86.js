// x86-32 -> WebAssembly translator. Runs in the browser at load time on the user's own executable.
"use strict";
const X86 = (() => {
const R = ["eax","ecx","edx","ebx","esp","ebp","esi","edi"];
const CC = ["o","no","b","ae","e","ne","be","a","s","ns","p","np","l","ge","le","g"];

/* ---------- decoder ---------- */
function decode(b, base, a) {
  const start = a;
  let p = a - base, seg = 0, o16 = false, rep = 0;
  const dv = decode.dv;
  const u8 = () => b[p++], s8 = () => (b[p++] << 24) >> 24;
  const s32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
  const s16 = () => { const v = dv.getInt16(p, true); p += 2; return v; };
  let op;
  for (;;) {
    op = u8();
    if (op === 0x66) o16 = true; else if (op === 0xF2 || op === 0xF3) rep = op;
    else if (op === 0x64) seg = 1; else if (op === 0x2E || op === 0x3E || op === 0x26 || op === 0x36 || op === 0xF0) ;
    else break;
  }
  const osz = o16 ? 2 : 4;
  const I = { a: start, op: "", s: osz, len: 0 };
  let mod, reg, rm, mem;
  const modrm = () => {
    const m = u8(); mod = m >> 6; reg = (m >> 3) & 7; rm = m & 7;
    if (mod !== 3) {
      mem = { t: "m", b: -1, i: -1, k: 0, d: 0, seg };
      if (rm === 4) { const s = u8(), i = (s >> 3) & 7; mem.b = s & 7; if (i !== 4) { mem.i = i; mem.k = s >> 6; }
        if (mem.b === 5 && mod === 0) { mem.b = -1; mem.dp = p; mem.d = s32(); } }
      else if (rm === 5 && mod === 0) { mem.dp = p; mem.d = s32(); }
      else mem.b = rm;
      if (mod === 1) mem.d = s8(); else if (mod === 2) { mem.dp = p; mem.d = s32(); }
    }
  };
  const rg = (n, s) => ({ t: "r", n, s });
  const E = s => mod === 3 ? rg(rm, s) : Object.assign(mem, { s });
  const X = n => ({ t: "x", n });
  const EX = s => mod === 3 ? X(rm) : Object.assign(mem, { s });
  const imm = v => ({ t: "i", v });
  const immz = () => o16 ? imm(s16()) : (I.ip = p, imm(s32()));
  const set = (o, ...args) => { I.op = o; I.o = args; };
  const AL = ["add","or","adc","sbb","and","sub","xor","cmp"], SH = ["rol","ror","rcl","rcr","shl","shr","shl","sar"];
  if (op < 0x40 && (op & 7) < 6) {
    const o = AL[op >> 3], k = op & 7;
    if (k < 4) { modrm(); const s = k & 1 ? osz : 1; I.s = s; k < 2 ? set(o, E(s), rg(reg, s)) : set(o, rg(reg, s), E(s)); }
    else if (k === 4) { I.s = 1; set(o, rg(0, 1), imm(s8())); } else set(o, rg(0, osz), immz());
  } else if (op >= 0x40 && op < 0x48) set("inc", rg(op & 7, osz));
  else if (op < 0x50 && op >= 0x48) set("dec", rg(op & 7, osz));
  else if (op >= 0x50 && op < 0x58) set("push", rg(op & 7, 4));
  else if (op >= 0x58 && op < 0x60) set("pop", rg(op & 7, 4));
  else if (op === 0x68) set("push", immz()); else if (op === 0x6A) set("push", imm(s8()));
  else if (op === 0x69) { modrm(); const e = E(osz); set("imul3", rg(reg, osz), e, immz()); }
  else if (op === 0x6B) { modrm(); const e = E(osz); set("imul3", rg(reg, osz), e, imm(s8())); }
  else if (op >= 0x70 && op < 0x80) { I.cc = op & 15; const d = s8(); I.to = base + p + d; set("jcc"); }
  else if (op === 0x80 || op === 0x81 || op === 0x83) { modrm(); const s = op === 0x80 ? 1 : osz, e = E(s); I.s = s; set(AL[reg], e, op === 0x81 ? immz() : imm(s8())); }
  else if (op === 0x84 || op === 0x85) { modrm(); const s = op & 1 ? osz : 1; I.s = s; set("test", E(s), rg(reg, s)); }
  else if (op === 0x86 || op === 0x87) { modrm(); const s = op & 1 ? osz : 1; I.s = s; set("xchg", E(s), rg(reg, s)); }
  else if (op >= 0x88 && op <= 0x8B) { modrm(); const s = op & 1 ? osz : 1; I.s = s; op & 2 ? set("mov", rg(reg, s), E(s)) : set("mov", E(s), rg(reg, s)); }
  else if (op === 0x8D) { modrm(); set("lea", rg(reg, osz), mem); }
  else if (op === 0x8F) { modrm(); set("pop", E(4)); }
  else if (op === 0x90) set("nop"); else if (op > 0x90 && op < 0x98) set("xchg", rg(0, 4), rg(op & 7, 4));
  else if (op === 0x98) set("cwde"); else if (op === 0x99) set("cdq"); else if (op === 0x9B) set("nop");
  else if (op === 0x9C) set("pushfd"); else if (op === 0x9D) set("popfd"); else if (op === 0x9F) set("lahf");
  else if (op >= 0xA0 && op <= 0xA3) { const s = op & 1 ? osz : 1; const dp = p; const m = { t: "m", b: -1, i: -1, k: 0, d: s32(), seg, s, dp }; I.s = s; op & 2 ? set("mov", m, rg(0, s)) : set("mov", rg(0, s), m); }
  else if (op === 0xA4 || op === 0xA5) { I.s = op & 1 ? osz : 1; I.rep = rep; set("movs"); }
  else if (op === 0xAA || op === 0xAB) { I.s = op & 1 ? osz : 1; I.rep = rep; set("stos"); }
  else if (op === 0xA8) { I.s = 1; set("test", rg(0, 1), imm(s8())); } else if (op === 0xA9) set("test", rg(0, osz), immz());
  else if (op >= 0xB0 && op < 0xB8) { I.s = 1; set("mov", rg(op & 7, 1), imm(u8())); }
  else if (op >= 0xB8 && op < 0xC0) set("mov", rg(op & 7, osz), immz());
  else if (op === 0xC0 || op === 0xC1 || (op >= 0xD0 && op <= 0xD3)) { modrm(); const s = op & 1 ? osz : 1, e = E(s); I.s = s; set(SH[reg], e, op < 0xD0 ? imm(u8() & 31) : op < 0xD2 ? imm(1) : rg(1, 1)); }
  else if (op === 0xC2) { I.n = dv.getUint16(p, true); p += 2; set("ret"); } else if (op === 0xC3) { I.n = 0; set("ret"); }
  else if (op === 0xC6 || op === 0xC7) { modrm(); const s = op & 1 ? osz : 1, e = E(s); I.s = s; set("mov", e, s === 1 ? imm(u8()) : immz()); }
  else if (op === 0xC9) set("leave"); else if (op === 0xCC) set("int3"); else if (op === 0xCD) { u8(); set("bad"); I.end = true; }
  else if (op === 0xE8) { const d = s32(); I.to = base + p + d; set("call"); }
  else if (op === 0xE9) { const d = s32(); I.to = base + p + d; set("jmp"); } else if (op === 0xEB) { const d = s8(); I.to = base + p + d; set("jmp"); }
  else if (op === 0xF6 || op === 0xF7) { modrm(); const s = op & 1 ? osz : 1, e = E(s); I.s = s;
    if (reg < 2) set("test", e, s === 1 ? imm(s8()) : immz()); else set(["", "", "not", "neg", "mul", "imul1", "div", "idiv"][reg], e); }
  else if (op === 0xFE || op === 0xFF) { modrm(); const s = op & 1 ? osz : 1; I.s = s; const e = E(s);
    if (reg === 0) set("inc", e); else if (reg === 1) set("dec", e); else if (reg === 2 && s > 1) set("calli", e); else if (reg === 4 && s > 1) set("jmpi", e); else if (reg === 6) set("push", e); else set("bad"); }
  else if (op >= 0xD8 && op <= 0xDF) {
    modrm(); const k = (op & 7) * 8 + reg;
    if (mod === 3) { set(op === 0xDB && (reg === 4) ? "nop" : op === 0xDD && reg === 3 && rm === 0 ? "fpop" : "bad"); }
    else if (k === 8) set("fld", E(4)); else if (k === 40) set("fld", E(8)); else if (k === 11 || k === 43) set("fstp", E(k === 11 ? 4 : 8)); else if (k === 10 || k === 42) set("fst", E(k === 10 ? 4 : 8));
    else if (k === 24) set("fild", E(4)); else if (k === 13) set("nop"); else if (k === 15) set("fnstcw", E(2)); else set("bad");
  } else if (op === 0x0F) {
    const o = u8(); const pf = o16 ? 1 : rep === 0xF3 ? 2 : rep === 0xF2 ? 3 : 0; // none 66 F3 F2
    if (o === 0x0B) { set("bad"); I.end = true; }
    else if (o >= 0x80 && o < 0x90) { I.cc = o & 15; const d = s32(); I.to = base + p + d; set("jcc"); }
    else if (o >= 0x90 && o < 0xA0) { modrm(); I.cc = o & 15; set("setcc", E(1)); }
    else if (o >= 0x40 && o < 0x50) { modrm(); I.cc = o & 15; set("cmov", rg(reg, osz), E(osz)); }
    else if (o === 0xAF) { modrm(); set("imul3", rg(reg, osz), rg(reg, osz), E(osz)); }
    else if (o === 0xB6 || o === 0xB7) { modrm(); set("movzx", rg(reg, osz), E(o & 1 ? 2 : 1)); }
    else if (o === 0xBE || o === 0xBF) { modrm(); set("movsx", rg(reg, osz), E(o & 1 ? 2 : 1)); }
    else if (o === 0xB0 || o === 0xB1) { modrm(); const s = o & 1 ? osz : 1; I.s = s; set("cmpxchg", E(s), rg(reg, s)); }
    else if (o === 0xC0 || o === 0xC1) { modrm(); const s = o & 1 ? osz : 1; I.s = s; set("xadd", E(s), rg(reg, s)); }
    else if (o === 0xA4 || o === 0xAC) { modrm(); const e = E(4); set(o === 0xA4 ? "shld" : "shrd", e, rg(reg, 4), imm(u8() & 31)); }
    else if (o === 0xA5 || o === 0xAD) { modrm(); set(o === 0xA5 ? "shld" : "shrd", E(4), rg(reg, 4), rg(1, 1)); }
    else if (o === 0x1F || o === 0x18 || o === 0x0D) { modrm(); set("nop"); } else if (o === 0xA2) set("cpuid"); else if (o === 0x01) { u8(); set("xgetbv"); }
    else if (o === 0xAE) { modrm(); if (reg === 3 && mod !== 3) set("stmxcsr", E(4)); else set("nop"); }
    else {
      const S = [16, 16, 4, 8][pf], sc = ["ps", "pd", "ss", "sd"][pf];
      const ar = { 0x51: "sqrt", 0x58: "add", 0x59: "mul", 0x5C: "sub", 0x5D: "min", 0x5E: "div", 0x5F: "max" }[o];
      modrm();
      if (ar) { set("arith", X(reg), EX(S)); I.f = ar; I.sc = sc; }
      else if (o === 0x10) set(pf < 2 ? "movx" : "movs" + sc[1], X(reg), EX(S)); else if (o === 0x11) set(pf < 2 ? "movx" : "movs" + sc[1], EX(S), X(reg));
      else if (o === 0x28) set("movx", X(reg), EX(16)); else if (o === 0x29 || o === 0x2B) set("movx", EX(16), X(reg));
      else if (o === 0x6F && pf) set("movx", X(reg), EX(16)); else if (o === 0x7F && pf) set("movx", EX(16), X(reg));
      else if (o === 0x6E && pf === 1) set("movd", X(reg), E(4)); else if (o === 0x7E && pf === 1) set("movd", E(4), X(reg));
      else if (o === 0x7E && pf === 2) set("movq", X(reg), EX(8)); else if (o === 0xD6 && pf === 1) set("movq", EX(8), X(reg));
      else if (o === 0x12 && pf < 2) set(mod === 3 ? "movhl" : "movl", X(reg), EX(8)); else if (o === 0x13) set("movl", EX(8), X(reg));
      else if (o === 0x16 && pf < 2) set(mod === 3 ? "movlh" : "movh", X(reg), EX(8)); else if (o === 0x17) set("movh", EX(8), X(reg));
      else if (o === 0x2E || o === 0x2F) { set("comi", X(reg), EX(pf ? 8 : 4)); I.f = pf ? 8 : 4; }
      else if (o === 0x2C || o === 0x2D) { set(o & 1 ? "cvts2i" : "cvtt2i", rg(reg, 4), EX(S)); I.f = S; }
      else if (o === 0x2A) { set("cvti2s", X(reg), E(4)); I.f = S; }
      else if (o === 0x5A) { set("cvtf", X(reg), EX([8, 16, 4, 8][pf])); I.f = pf; }
      else if (o === 0x5B && pf === 0) { set("v1", X(reg), EX(16)); I.v = 0xFA; } else if (o === 0xE6 && pf === 2) { set("v1", X(reg), EX(8)); I.v = 0xFE; }
      else if (o === 0x5B && pf === 2) { set("v1", X(reg), EX(16)); I.v = 0xF8; }
      else if (o === 0xC6) { const e = EX(16); set("shuf", X(reg), e, imm(u8())); I.pf = pf; }
      else if (o === 0x70 && pf === 1) { const e = EX(16); set("pshufd", X(reg), e, imm(u8())); }
      else if (o === 0xC2) { const e = EX(S); set("cmpf", X(reg), e, imm(u8())); I.sc = sc; }
      else if (o === 0x73) { set("vsh", X(rm), imm(u8())); I.k = reg; } else if (o === 0x72) { set("vsh", X(rm), imm(u8())); I.k = reg + 8; }
      else {
        const sh = { 0x14: pf ? "0,1,2,3,4,5,6,7,16,17,18,19,20,21,22,23" : "0,1,2,3,16,17,18,19,4,5,6,7,20,21,22,23", 0x15: pf ? "8,9,10,11,12,13,14,15,24,25,26,27,28,29,30,31" : "8,9,10,11,24,25,26,27,12,13,14,15,28,29,30,31",
          0x62: "0,1,2,3,16,17,18,19,4,5,6,7,20,21,22,23", 0x6A: "8,9,10,11,24,25,26,27,12,13,14,15,28,29,30,31", 0x6C: "0,1,2,3,4,5,6,7,16,17,18,19,20,21,22,23", 0x6D: "8,9,10,11,12,13,14,15,24,25,26,27,28,29,30,31",
          0x60: "0,16,1,17,2,18,3,19,4,20,5,21,6,22,7,23", 0x61: "0,1,16,17,2,3,18,19,4,5,20,21,6,7,22,23" }[o];
        const v2 = { 0x54: 78, 0x56: 80, 0x57: 81, 0xDB: 78, 0xEB: 80, 0xEF: 81, 0xFE: 0xAE, 0xFA: 0xB1, 0xFB: 0xD1, 0xD4: 0xCE, 0x66: 0x3B, 0x76: 0x37, 0xFC: 0x6E, 0xF8: 0x71, 0xFD: 0x8E, 0xF9: 0x91 }[o];
        if (sh) { set("shufk", X(reg), EX(16)); I.v = sh.split(",").map(Number); }
        else if (o === 0xF3 || o === 0xD3) { set("vshx", X(reg), EX(16)); I.k = o === 0xF3 ? 0xCB : 0xCD; }
        else if (v2) { set("v2", X(reg), EX(16)); I.v = v2; }
        else if (o === 0x55 || o === 0xDF) set("andn", X(reg), EX(16));
        else set("bad");
      }
    }
  } else set("bad");
  I.len = base + p - start;
  return I;
}

/* ---------- wasm byte emission ---------- */
function leb(v, o) { v >>>= 0; do { let c = v & 127; v >>>= 7; if (v) c |= 128; o.push(c); } while (v); }
function sleb(v, o) { v |= 0; for (;;) { const c = v & 127; v >>= 7; if ((v === 0 && !(c & 64)) || (v === -1 && (c & 64))) { o.push(c); return; } o.push(c | 128); } }
// locals
const L = { G: 1, fa: 9, fb: 10, fr: 11, gr: 12, fo: 13, cf: 14, st: 15, t0: 16, t1: 17, t2: 18, t3: 19, fx: 20, fy: 21, q: 22, X: 23, tx: 31 };
// wasm globals: 0..7 gpr, 8 unw, 9 frame count, 10,11 x87, 12..19 xmm
const GU = 8, GF = 9, GS = 10, GX = 12;

function translate(img, cfg) {
  const { mem, base, textLo, textHi, relocs, iat, entry, FRAMES, TEB, MAP } = cfg; // mem: Uint8Array holding the mapped image
  decode.dv = new DataView(mem.buffer, mem.byteOffset + base);
  const code = mem.subarray(base), dv = decode.dv;
  const inText = v => v >= textLo && v < textHi;
  const rd32 = a => dv.getInt32(a - base, true) >>> 0;
  const log = cfg.log || (() => {});
  const funcs = new Map(), queue = [], stats = { bad: new Map() };
  const addFn = a => { if (!funcs.has(a)) { funcs.set(a, null); queue.push(a); } };
  addFn(entry); for (const a of cfg.also || []) addFn(a);
  for (const r of relocs) if (!inText(r)) { const v = rd32(r); if (inText(v)) addFn(v); }
  const icache = new Map();
  const dec = a => { let i = icache.get(a); if (!i) { i = decode(code, base, a); icache.set(a, i);
    for (const o of i.o || []) if (o.t === "i" && i.ip !== undefined && relocs.has(base + i.ip) && inText(o.v >>> 0)) addFn(o.v >>> 0); } return i; };
  const isIat = o => o.t === "m" && o.b < 0 && o.i < 0 && !o.seg && iat.has(o.d >>> 0);

  function discover(f) {
    const leaders = new Set([f]), seen = new Set(), work = [f], calls = []; let ind = false;
    while (work.length) {
      let a = work.pop();
      for (;;) {
        if (seen.has(a)) break;
        if (!inText(a)) break;
        seen.add(a);
        const i = dec(a), nx = a + i.len;
        if (i.op === "call") { addFn(i.to); calls.push(i.to); }
        else if (i.op === "calli") { if (isIat(i.o[0])) calls.push(-1 - iat.get(i.o[0].d >>> 0)); else ind = true; }
        if (i.op === "jcc") { leaders.add(i.to); work.push(i.to); }
        else if (i.op === "jmp") { if (i.to !== f && funcs.has(i.to) && cfg.tail !== false && i.tail !== false) { i.tail = true; calls.push(i.to); break; } leaders.add(i.to); work.push(i.to); break; }
        else if (i.op === "jmpi") {
          const m = i.o[0];
          if (m.t === "m" && isIat(m)) calls.push(-1 - iat.get(m.d >>> 0));
          else if (m.t === "m" && m.i >= 0 && m.k === 2 && m.b < 0 && inText(m.d >>> 0)) {
            const T = []; for (let q = m.d >>> 0; relocs.has(q) && inText(rd32(q)); q += 4) T.push(rd32(q));
            i.table = T; for (const t of T) { leaders.add(t); work.push(t); }
          } else ind = true;
          break;
        } else if (i.op === "ret" || i.op === "int3" || i.end || i.op === "bad") break;
        a = nx;
      }
    }
    return { a: f, leaders, seen, calls, ind };
  }
  while (queue.length) { const a = queue.pop(); funcs.set(a, discover(a)); }
  // which functions can suspend?
  const callers = new Map(), yields = new Set();
  for (const f of funcs.values()) for (const q of f.seen) { const i = icache.get(q); if (i.op === "jmp" && i.tail) f.calls.push(i.to); }
  for (const f of funcs.values()) { if (f.ind) yields.add(f.a); for (const c of f.calls) { if (c < 0) { if (cfg.yieldHle.has(-1 - c)) yields.add(f.a); } else { if (!callers.has(c)) callers.set(c, []); callers.get(c).push(f.a); } } }
  const wk = [...yields]; while (wk.length) for (const c of callers.get(wk.pop()) || []) if (!yields.has(c)) { yields.add(c); wk.push(c); }

  const list = [...funcs.values()], NH = cfg.hle.length, IMP = 6;
  const HB = IMP, FB = IMP + NH, fidx = new Map(); list.forEach((f, i) => { fidx.set(f.a, FB + i); });
  const resume = new Map();

  /* ---------- per function ---------- */
  function emit(f) {
    let o = [];
    const B = (...x) => { for (const v of x) o.push(v); };
    const get = l => { o.push(0x20); leb(l, o); }, lset = l => { o.push(0x21); leb(l, o); }, tee = l => { o.push(0x22); leb(l, o); };
    const ci = v => { o.push(0x41); sleb(v, o); };
    const mo = (op, al, off) => { o.push(op); leb(al, o); leb(off, o); };
    const V = (op) => { o.push(0xFD); leb(op, o); };
    const Vm = (op, al, off, lane) => { V(op); leb(al, o); leb(off, o); if (lane !== undefined) o.push(lane); };
    // suspension points become leaders
    const rs = new Set();
    for (const a of f.seen) { const i = icache.get(a);
      const y = i.op === "call" ? yields.has(i.to) : i.op === "calli" ? (isIat(i.o[0]) ? cfg.yieldHle.has(iat.get(i.o[0].d >>> 0)) : true) : false;
      if (y) { i.y = true; if (f.seen.has(a + i.len)) { f.leaders.add(a + i.len); rs.add(a + i.len); } } }
    const heads = [...f.leaders].filter(a => f.seen.has(a)).sort((x, y) => x - y);
    const bi = new Map(heads.map((a, i) => [a, i]));
    for (const a of rs) resume.set(a, [fidx.get(f.a), bi.get(a)]);
    const blocks = heads.map(h => { const ins = []; let a = h, succ = [], fall = -1;
      for (;;) { const i = icache.get(a); ins.push(i); const nx = a + i.len;
        if (i.op === "jcc") succ.push(i.to);
        else if (i.op === "jmp") { if (!i.tail) succ.push(i.to); break; }
        else if (i.op === "jmpi") { if (i.table) succ.push(...i.table); break; }
        else if (i.op === "ret" || i.op === "int3" || i.end || i.op === "bad") break;
        if (bi.has(nx)) { fall = nx; succ.push(nx); break; }
        if (!f.seen.has(nx)) { fall = -2; break; }
        a = nx; }
      return { h, ins, succ, fall }; });
    // registers used
    let ug = 1 << 4, ux = 0, mg = 1 << 4, mx = 0;
    const FULL = new Set(["add","sub","and","or","xor","cmp","test","neg","comi","adc","sbb","shl","shr","sar","mul","imul1","imul3","shld","shrd","xadd","cmpxchg"]);
    const wr0 = i => !["cmp","test","push","comi","calli","jmpi","fld","fild","mul","imul1","div","idiv"].includes(i.op);
    for (const b of blocks) for (const i of b.ins) {
      (i.o || []).forEach((x, k) => { if (x.t === "r") { const n = x.s === 1 ? x.n & 3 : x.n; ug |= 1 << n; if ((k === 0 && wr0(i)) || i.op === "xchg" || i.op === "xadd") mg |= 1 << n; }
        else if (x.t === "x") { ux |= 1 << x.n; if (k === 0 && i.op !== "comi") mx |= 1 << x.n; }
        else if (x.t === "m") { if (x.b >= 0) ug |= 1 << x.b; if (x.i >= 0) ug |= 1 << x.i; } });
      const ex = { cdq: 5, cwde: 1, mul: 5, imul1: 5, div: 5, idiv: 5, movs: 0xC2, stos: 0x83, leave: 0x30, lahf: 1, cpuid: 15, xgetbv: 5, cmpxchg: 1 }[i.op]; if (ex) { ug |= ex; mg |= ex; }
      if (i.m) { ux |= 1; mx |= 1; }
    }
    // direct math thunks work on xmm0/xmm1
    for (const b of blocks) for (const i of b.ins) if (i.op === "jmpi" && i.o[0].t === "m" && isIat(i.o[0]) && cfg.mathHle.has(iat.get(i.o[0].d >>> 0))) { ux |= 3; mx |= 1; }
    const spill = () => { for (let r = 0; r < 8; r++) { if (mg >> r & 1) { get(L.G + r); B(0x24, r); } } for (let r = 0; r < 8; r++) if (mx >> r & 1) { get(L.X + r); B(0x24, GX + r); } };
    const reload = () => { for (let r = 0; r < 8; r++) { if (ug >> r & 1) { B(0x23, r); lset(L.G + r); } } for (let r = 0; r < 8; r++) if (ux >> r & 1) { B(0x23, GX + r); lset(L.X + r); } };

    /* flags analysis */
    const uses = i => i.op === "jcc" || i.op === "setcc" || i.op === "cmov" || i.op === "adc" || i.op === "sbb" || i.op === "lahf" || i.op === "pushfd";
    const sets = i => FULL.has(i.op), kills = i => sets(i) || i.op === "call" || i.op === "calli";
    for (const b of blocks) { b.live = undefined; for (const i of b.ins) { if (uses(i)) { b.live = true; break; } if (kills(i)) { b.live = false; break; } } }
    for (let ch = true; ch;) { ch = false; for (const b of blocks) if (b.live === undefined && b.succ.some(s => blocks[bi.get(s)] && blocks[bi.get(s)].live)) { b.live = true; ch = true; } }
    const liveOut = b => b.succ.some(s => bi.has(s) && blocks[bi.get(s)].live);
    const kindOf = (i, k) => { switch (i.op) {
      case "sub": case "cmp": case "neg": case "cmpxchg": return { z: "sub", c: "sub", s: i.s }; case "add": case "xadd": return { z: "add", c: "add", s: i.s };
      case "and": case "or": case "xor": case "test": return { z: "log", c: "0", s: i.s }; case "inc": case "dec": return { z: i.op, c: k.c, s: i.s };
      case "adc": case "sbb": case "mul": case "imul1": case "imul3": return { z: "exp", c: "cf", s: i.s }; case "shl": case "shr": case "sar": case "shld": case "shrd": return { z: "exp", c: "cf", s: i.s };
      case "comi": return { z: "com", c: "com", s: 4 }; } return k; };
    { const w = [0]; blocks.forEach((b, i) => { b.kin = null; }); blocks[0].kin = { z: "?", c: "?", s: 4 }; for (const a of rs) { const b = blocks[bi.get(a)]; b.kin = { z: "?", c: "?", s: 4 }; w.push(bi.get(a)); }
      while (w.length) { const b = blocks[w.pop()]; let k = b.kin; const push = s => { const t = blocks[bi.get(s)]; if (!t) return; if (!t.kin) { t.kin = k; w.push(bi.get(s)); } else if (t.live && !t.mix && (t.kin.z !== k.z || t.kin.c !== k.c || t.kin.s !== k.s) && t.kin.z !== "?") { t.mix = true; t.kin = { z: "exp", c: "cf", s: 4 }; w.push(bi.get(s)); } };
        for (const i of b.ins) { if (i.op === "jcc") push(i.to); k = kindOf(i, k); if (i.op === "call" || i.op === "calli") k = { z: "?", c: "?", s: 4 }; }
        for (const s of b.succ) push(s); } }
    let K, bIdx, nest = 0; const n = blocks.length;

    /* operands */
    const ea = m => { // pushes address, returns offset
      let d = m.d | 0; if (m.seg) d = (d + TEB) | 0;
      if (m.b < 0 && m.i < 0) { ci(0); return d >>> 0; }
      let off = 0; if (d >= 0 && d < 0x8000000) { off = d; d = 0; }
      if (m.b >= 0) get(L.G + m.b);
      if (m.i >= 0) { get(L.G + m.i); if (m.k) { ci(m.k); B(0x74); } if (m.b >= 0) B(0x6A); }
      if (d) { ci(d); B(0x6A); }
      return off; };
    const eaFull = m => { const s = m.seg; const off = ea(m); if (off) { ci(off | 0); B(0x6A); } };
    const LD = { 1: 0x2D, 2: 0x2F, 4: 0x28 }, ST = { 1: 0x3A, 2: 0x3B, 4: 0x36 };
    const ldr = (n, s) => { if (s === 4) get(L.G + n); else if (s === 2) { get(L.G + n); ci(0xFFFF); B(0x71); } else if (n < 4) { get(L.G + n); ci(255); B(0x71); } else { get(L.G + n - 4); ci(8); B(0x76); ci(255); B(0x71); } };
    const str = (n, s) => { // value on stack
      if (s === 4) { lset(L.G + n); return; }
      if (s === 2) { ci(0xFFFF); B(0x71); get(L.G + n); ci(-65536); B(0x71, 0x72); lset(L.G + n); }
      else if (n < 4) { ci(255); B(0x71); get(L.G + n); ci(-256); B(0x71, 0x72); lset(L.G + n); }
      else { ci(255); B(0x71); ci(8); B(0x74); get(L.G + n - 4); ci(~0xFF00); B(0x71, 0x72); lset(L.G + n - 4); } };
    const ld = (x, s) => { if (x.t === "r") ldr(x.n, s); else if (x.t === "i") ci(s === 4 ? x.v : s === 2 ? x.v & 0xFFFF : x.v & 255); else { const off = ea(x); mo(LD[s], 0, off); } };
    // read-modify-write: gen() leaves the new value on the stack
    const st = (x, s, gen) => { if (x.t === "r") { gen(); str(x.n, s); } else { const off = ea(x); gen(); mo(ST[s], 0, off); } };
    const stT = (x, s, l) => st(x, s, () => get(l));
    const up = (l, s) => { get(l); if (s < 4) { ci(s === 1 ? 24 : 16); B(0x74); } };
    const xg = n => get(L.X + n), xs = n => lset(L.X + n);
    const fl = (x, w) => { if (x.t === "x") { xg(x.n); V(w === 8 ? 0x21 : 0x1F); B(0); } else { const off = ea(x); mo(w === 8 ? 0x2B : 0x2A, 0, off); } };
    const xl = (x, w) => { if (x.t === "x") xg(x.n); else { const off = ea(x); Vm(w === 8 ? 93 : w === 4 ? 92 : 0, 0, off); } };
    const shufk = v => { V(13); B(...v); };

    /* conditions: push i32 truth value */
    const CF = () => { switch (K.c) { case "sub": get(L.fa); get(L.fb); B(0x49); break; case "add": get(L.fr); get(L.fa); B(0x49); break; case "0": ci(0); break; case "cf": get(L.cf); break; case "com": get(L.fx); get(L.fy); B(0x66, 0x45); break; default: throw "CF " + K.c; } };
    const ZF = () => { switch (K.z) { case "sub": get(L.fa); get(L.fb); B(0x46); break; case "add": case "log": get(L.fr); B(0x45); break; case "inc": case "dec": case "exp": get(L.gr); B(0x45); break; case "com": get(L.fx); get(L.fy); B(0x63); get(L.fx); get(L.fy); B(0x64, 0x72, 0x45); break; default: throw "ZF " + K.z; } };
    const sfv = () => { switch (K.z) { case "sub": get(L.fa); get(L.fb); B(0x6B); break; case "add": case "log": get(L.fr); break; case "com": ci(0); break; case "inc": case "dec": case "exp": get(L.gr); break; default: throw "SF " + K.z; } };
    const SF = () => { sfv(); ci(0); B(0x48); };
    const OF = () => { switch (K.z) { case "sub": get(L.fa); get(L.fb); B(0x73); get(L.fa); get(L.fa); get(L.fb); B(0x6B, 0x73, 0x71); ci(0); B(0x48); break; case "add": get(L.fa); get(L.fr); B(0x73); get(L.fb); get(L.fr); B(0x73, 0x71); ci(0); B(0x48); break;
      case "log": case "com": ci(0); break; case "inc": get(L.gr); ci(0x80000000 | 0); B(0x46); break; case "dec": get(L.gr); ci(K.s === 4 ? 0x7FFFFFFF : K.s === 2 ? 0x7FFF0000 : 0x7F000000); B(0x46); break; case "exp": get(L.fo); break; default: throw "OF " + K.z; } };
    const PF = () => { if (K.z === "com") { get(L.fx); get(L.fx); B(0x62); get(L.fy); get(L.fy); B(0x62, 0x72); return; } sfv(); if (K.s < 4) { ci(K.s === 1 ? 24 : 16); B(0x76); } ci(255); B(0x71, 0x69); ci(1); B(0x71, 0x45); };
    const cond = cc => { const sub = K.z === "sub" && K.c === "sub", neg = cc & 1;
      if (sub) { const q = { 2: 0x49, 3: 0x4F, 4: 0x46, 5: 0x47, 6: 0x4D, 7: 0x4B, 12: 0x48, 13: 0x4E, 14: 0x4C, 15: 0x4A }[cc]; if (q) { get(L.fa); get(L.fb); B(q); return; } }
      if (K.z === "com") { if (cc === 7) { get(L.fx); get(L.fy); B(0x64); return; } if (cc === 3) { get(L.fx); get(L.fy); B(0x66); return; } }
      if (K.z === "log") { const q = { 12: 0x48, 13: 0x4E, 14: 0x4C, 15: 0x4A, 5: 0x47 }[cc]; if (q) { get(L.fr); ci(0); B(q); return; } }
      switch (cc >> 1) { case 0: OF(); break; case 1: CF(); break; case 2: ZF(); break; case 3: CF(); ZF(); B(0x72); break; case 4: SF(); break; case 5: PF(); break; case 6: SF(); OF(); B(0x47); break; case 7: SF(); OF(); B(0x47); ZF(); B(0x72); break; }
      if (neg) B(0x45); };

    const go = to => { const j = bi.get(to); if (j === undefined) { B(0); return; }
      if (j > bIdx) { B(0x0C); leb(j - bIdx - 1 + nest, o); } else { ci(j); lset(L.st); B(0x0C); leb(n - 1 - bIdx + nest, o); } };
    const canon = to => { const j = bi.get(to); if (j === undefined || !blocks[j].mix || K.z === "?") return; if (K.c !== "?") CF(); else ci(0); OF(); ci(0); SF(); ci(1); B(0x74); ci(1); B(0x6B, 0x41, 0x7F, 0x6C); ZF(); B(0x1B); lset(L.gr); lset(L.fo); lset(L.cf); };
    const push = gen => { gen(); lset(L.t3); get(L.G + 4); ci(4); B(0x6B); tee(L.G + 4); get(L.t3); mo(0x36, 0, 0); };
    const pushc = v => { get(L.G + 4); ci(4); B(0x6B); tee(L.G + 4); ci(v); mo(0x36, 0, 0); };
    const after = (i, y) => { const ra = i.a + i.len;
      if (y) { B(0x23, GU, 0x04, 0x40); B(0x23, GF); ci(2); B(0x74); ci(ra | 0); mo(0x36, 0, FRAMES); B(0x23, GF); ci(1); B(0x6A, 0x24, GF); B(0x0F, 0x0B); }
      reload(); };
    const hle = id => { if (cfg.wasmHle[id] !== undefined) { ci(0); B(0x10); leb(HB + id, o); } else { ci(id); B(0x10, 0); } };
    const indirect = () => { /* address in t0 */ ci(0); get(L.t0); ci(textLo); B(0x6B); ci(1); B(0x74); mo(0x2F, 0, MAP); B(0x11); leb(1, o); B(0); };
    const mathOp = id => { const m = cfg.mathHle.get(id); if (m === "sqrt") { xg(0); xg(0); V(0x21); B(0, 0x9F); V(0x22); B(0); xs(0); return; }
      xg(0); xg(0); V(0x21); B(0); if (m === "pow") { xg(1); V(0x21); B(0); } B(0x10); leb({ sin: 2, cos: 3, log10: 4, pow: 5 }[m], o); V(0x22); B(0); xs(0); };
    const setF = (i, live) => live;

    function one(i, b, k) {
      const [x, y, z] = i.o || [], s = i.s;
      let live = false; if (sets(i) || i.op === "inc" || i.op === "dec") { live = undefined; for (let q = k + 1; q < b.ins.length; q++) { const j = b.ins[q]; if (uses(j)) { live = true; break; } if (kills(j)) { live = false; break; } } if (live === undefined) live = liveOut(b); }
      switch (i.op) {
        case "nop": break;
        case "mov": st(x, s, () => ld(y, s)); break;
        case "movzx": st(x, s, () => ld(y, y.s)); break;
        case "movsx": st(x, s, () => { ld(y, y.s); B(y.s === 1 ? 0xC0 : 0xC1); }); break;
        case "lea": st(x, s, () => { const sg = y.seg; y.seg = 0; eaFull(y); y.seg = sg; }); break;
        case "push": if (y === undefined && x.t === "i") pushc(x.v); else push(() => ld(x, 4)); break;
        case "pop": get(L.G + 4); mo(0x28, 0, 0); lset(L.t3); get(L.G + 4); ci(4); B(0x6A); lset(L.G + 4); stT(x, 4, L.t3); break;
        case "xchg": ld(x, s); lset(L.t0); ld(y, s); lset(L.t1); if (x.t === "m") { stT(x, s, L.t1); stT(y, s, L.t0); } else { stT(x, s, L.t1); stT(y, s, L.t0); } break;
        case "leave": get(L.G + 5); lset(L.G + 4); get(L.G + 4); mo(0x28, 0, 0); lset(L.G + 5); get(L.G + 4); ci(4); B(0x6A); lset(L.G + 4); break;
        case "cdq": get(L.G); ci(31); B(0x75); lset(L.G + 2); break; case "cwde": get(L.G); B(0xC1); lset(L.G); break;
        case "add": case "sub": case "and": case "or": case "xor": { const w = { add: 0x6A, sub: 0x6B, and: 0x71, or: 0x72, xor: 0x73 }[i.op];
          if (x.t === "r" && y.t === "r" && x.n === y.n && (i.op === "xor" || i.op === "sub")) { ci(0); str(x.n, s); if (live) { ci(0); tee(L.fr); tee(L.fa); lset(L.fb); } break; }
          if (!live) { st(x, s, () => { ld(x, s); ld(y, s); B(w); }); break; }
          ld(x, s); lset(L.t0); ld(y, s); lset(L.t1); get(L.t0); get(L.t1); B(w); lset(L.t2);
          if (i.op === "add" || i.op === "sub") { up(L.t0, s); lset(L.fa); up(L.t1, s); lset(L.fb); } up(L.t2, s); lset(L.fr); stT(x, s, L.t2); break; }
        case "cmp": if (live) { ld(x, s); lset(L.t0); up(L.t0, s); lset(L.fa); if (y.t === "i") ci(s === 4 ? y.v : s === 2 ? y.v << 16 : y.v << 24); else { ld(y, s); lset(L.t0); up(L.t0, s); } lset(L.fb); } break;
        case "test": if (live) { ld(x, s); if (!(x.t === "r" && y.t === "r" && x.n === y.n)) { ld(y, s); B(0x71); } lset(L.t0); up(L.t0, s); lset(L.fr); } break;
        case "inc": case "dec": st(x, s, () => { ld(x, s); ci(1); B(i.op === "inc" ? 0x6A : 0x6B); tee(L.t2); }); if (live) { up(L.t2, s); lset(L.gr); } break;
        case "neg": ld(x, s); lset(L.t0); if (live) { ci(0); lset(L.fa); up(L.t0, s); lset(L.fb); } st(x, s, () => { ci(0); get(L.t0); B(0x6B); }); break;
        case "not": st(x, s, () => { ld(x, s); ci(-1); B(0x73); }); break;
        case "adc": case "sbb": { CF(); lset(L.t3); ld(x, s); lset(L.t0); ld(y, s); lset(L.t1); const ad = i.op === "adc";
          up(L.t0, s); lset(L.t0); up(L.t1, s); lset(L.t1); get(L.t3); if (s < 4) { ci(s === 1 ? 24 : 16); B(0x74); } lset(L.fr); // everything in the high bits
          get(L.t0); get(L.t1); B(ad ? 0x6A : 0x6B); get(L.fr); B(ad ? 0x6A : 0x6B); lset(L.t2);
          if (live) { // carry via 64 bit
            get(L.t0); B(0xAD); get(L.t1); B(0xAD, ad ? 0x7C : 0x7D); get(L.fr); B(0xAD, ad ? 0x7C : 0x7D); o.push(0x42, 32); B(0x88, 0xA7); ci(1); B(0x71); lset(L.cf);
            get(L.t0); get(L.t2); B(0x73); if (ad) { get(L.t1); get(L.t2); B(0x73); } else { get(L.t0); get(L.t1); B(0x73); } B(0x71); ci(31); B(0x76); lset(L.fo); get(L.t2); lset(L.gr); }
          if (s < 4) { get(L.t2); ci(s === 1 ? 24 : 16); B(0x76); lset(L.t2); } stT(x, s, L.t2); break; }
        case "shl": case "shr": case "sar": { const w = { shl: 0x74, shr: 0x76, sar: 0x75 }[i.op];
          ld(x, s); if (i.op === "sar" && s < 4) B(s === 1 ? 0xC0 : 0xC1); lset(L.t0); ld(y, 1); if (y.t !== "i") { ci(31); B(0x71); } lset(L.t1);
          if (y.t !== "i" && live) { get(L.t1); B(0x04, 0x40); nest++; }
          if (s < 4 && i.op !== "sar") { get(L.t0); get(L.t1); B(w); } else { get(L.t0); get(L.t1); B(w); } lset(L.t2);
          if (live) { if (i.op === "shl") { get(L.t0); ci(s * 8); get(L.t1); B(0x6B, 0x76); ci(1); B(0x71); } else { get(L.t0); get(L.t1); ci(1); B(0x6B, 0x75); ci(1); B(0x71); } lset(L.cf); up(L.t2, s); lset(L.gr);
            if (i.op === "shl") { get(L.gr); ci(31); B(0x76); get(L.cf); B(0x73); } else if (i.op === "shr") { get(L.t0); ci(s * 8 - 1); B(0x76); ci(1); B(0x71); } else ci(0); lset(L.fo); }
          stT(x, s, L.t2); if (y.t !== "i" && live) { B(0x05); if (K.z !== "?") { /* flags unchanged for a zero count: rebuild explicit form */ up(L.t0, s); lset(L.gr); } B(0x0B); nest--; } break; }
        case "rol": case "ror": if (s === 4) st(x, 4, () => { ld(x, 4); ld(y, 1); B(i.op === "rol" ? 0x77 : 0x78); }); else { const w = s * 8; st(x, s, () => { ld(x, s); lset(L.t0); ld(y, 1); ci(w - 1); B(0x71); lset(L.t1); const lf = i.op === "rol"; get(L.t0); get(L.t1); B(lf ? 0x74 : 0x76); get(L.t0); ci(w); get(L.t1); B(0x6B); B(lf ? 0x76 : 0x74, 0x72); }); } break;
        case "shld": case "shrd": { const lf = i.op === "shld"; ld(x, 4); lset(L.t0); ld(y, 4); lset(L.t1); ld(z, 1); ci(31); B(0x71); lset(L.t2);
          (lf ? () => { get(L.t0); B(0xAD); o.push(0x42, 32); B(0x86); get(L.t1); B(0xAD, 0x84); get(L.t2); B(0xAD, 0x86); o.push(0x42, 32); B(0x88, 0xA7); } : () => { get(L.t1); B(0xAD); o.push(0x42, 32); B(0x86); get(L.t0); B(0xAD, 0x84); get(L.t2); B(0xAD, 0x88, 0xA7); })(); lset(L.t3);
          if (live) { get(L.t3); lset(L.gr); ci(0); tee(L.cf); lset(L.fo); } stT(x, 4, L.t3); break; }
        case "imul3": { if (s === 2) { st(x, 2, () => { ld(y, 2); ld(z, 2); B(0x6C); }); break; }
          if (!live) { st(x, 4, () => { ld(y, 4); ld(z, 4); B(0x6C); }); break; }
          ld(y, 4); B(0xAC); ld(z, 4); B(0xAC, 0x7E); lset(L.q); get(L.q); B(0xA7); lset(L.t2); get(L.q); get(L.t2); B(0xAC, 0x52); tee(L.cf); lset(L.fo); get(L.t2); lset(L.gr); stT(x, 4, L.t2); break; }
        case "mul": case "imul1": { const sg = i.op === "imul1";
          if (s === 4) { get(L.G); B(sg ? 0xAC : 0xAD); ld(x, 4); B(sg ? 0xAC : 0xAD, 0x7E); lset(L.q); get(L.q); B(0xA7); lset(L.G); get(L.q); o.push(0x42, 32); B(0x88, 0xA7); lset(L.G + 2); if (live) { if (sg) { get(L.G + 2); get(L.G); ci(31); B(0x75, 0x47); } else { get(L.G + 2); ci(0); B(0x47); } tee(L.cf); lset(L.fo); get(L.G); lset(L.gr); } }
          else { ldr(0, s); if (sg) B(s === 1 ? 0xC0 : 0xC1); ld(x, s); if (sg) B(s === 1 ? 0xC0 : 0xC1); B(0x6C); lset(L.t0); get(L.t0); str(0, 2); if (s === 2) { get(L.t0); ci(16); B(0x76); str(2, 2); } if (live) { ci(0); tee(L.cf); lset(L.fo); get(L.t0); lset(L.gr); } } break; }
        case "div": case "idiv": { const sg = i.op === "idiv";
          if (s === 4) { ld(x, 4); lset(L.t0); get(L.G + 2); B(0xAD); o.push(0x42, 32); B(0x86); get(L.G); B(0xAD, 0x84); lset(L.q); get(L.q); get(L.t0); B(sg ? 0xAC : 0xAD, sg ? 0x7F : 0x80, 0xA7); lset(L.G); get(L.q); get(L.t0); B(sg ? 0xAC : 0xAD, sg ? 0x81 : 0x82, 0xA7); lset(L.G + 2); }
          else if (s === 1) { ld(x, 1); if (sg) B(0xC0); lset(L.t0); ldr(0, 2); if (sg) B(0xC1); lset(L.t1); get(L.t1); get(L.t0); B(sg ? 0x6D : 0x6E); ci(255); B(0x71); get(L.t1); get(L.t0); B(sg ? 0x6F : 0x70); ci(255); B(0x71); ci(8); B(0x74, 0x72); str(0, 2); }
          else { ld(x, 2); if (sg) B(0xC1); lset(L.t0); ldr(2, 2); ci(16); B(0x74); ldr(0, 2); B(0x72); lset(L.t1); get(L.t1); get(L.t0); B(sg ? 0x6D : 0x6E); str(0, 2); get(L.t1); get(L.t0); B(sg ? 0x6F : 0x70); str(2, 2); } break; }
        case "setcc": st(x, 1, () => cond(i.cc)); break;
        case "cmov": st(x, s, () => { ld(y, s); ld(x, s); cond(i.cc); B(0x1B); }); break;
        case "lahf": SF(); ci(7); B(0x74); ZF(); ci(6); B(0x74, 0x72); PF(); ci(2); B(0x74, 0x72); CF(); B(0x72); ci(2); B(0x72); str(4, 1); break;
        case "pushfd": pushc(0x202); break; case "popfd": get(L.G + 4); ci(4); B(0x6A); lset(L.G + 4); break;
        case "cpuid": case "xgetbv": for (const r of [0, 1, 2, 3]) { if (i.op === "xgetbv" && (r === 1 || r === 3)) continue; ci(0); lset(L.G + r); } break;
        case "cmpxchg": ld(x, s); lset(L.t0); ldr(0, s); lset(L.t1); up(L.t1, s); lset(L.fa); up(L.t0, s); lset(L.fb); get(L.t0); get(L.t1); B(0x46, 0x04, 0x40); st(x, s, () => ld(y, s)); B(0x05); get(L.t0); str(0, s); B(0x0B); break;
        case "xadd": ld(x, s); lset(L.t0); ld(y, s); lset(L.t1); get(L.t0); get(L.t1); B(0x6A); lset(L.t2); up(L.t0, s); lset(L.fa); up(L.t1, s); lset(L.fb); up(L.t2, s); lset(L.fr); stT(y, s, L.t0); stT(x, s, L.t2); break;
        case "movs": if (i.rep) { get(L.G + 7); get(L.G + 6); get(L.G + 1); if (s > 1) { ci(s >> 1); B(0x74); } B(0xFC, 10, 0, 0); for (const r of [6, 7]) { get(L.G + r); get(L.G + 1); if (s > 1) { ci(s >> 1); B(0x74); } B(0x6A); lset(L.G + r); } ci(0); lset(L.G + 1); }
          else { get(L.G + 7); get(L.G + 6); mo(LD[s], 0, 0); mo(ST[s], 0, 0); for (const r of [6, 7]) { get(L.G + r); ci(s); B(0x6A); lset(L.G + r); } } break;
        case "stos": if (i.rep) { B(0x02, 0x40, 0x03, 0x40); get(L.G + 1); B(0x45, 0x0D, 1); get(L.G + 7); ldr(0, s); mo(ST[s], 0, 0); get(L.G + 7); ci(s); B(0x6A); lset(L.G + 7); get(L.G + 1); ci(1); B(0x6B); lset(L.G + 1); B(0x0C, 0, 0x0B, 0x0B); }
          else { get(L.G + 7); ldr(0, s); mo(ST[s], 0, 0); get(L.G + 7); ci(s); B(0x6A); lset(L.G + 7); } break;
        /* control flow */
        case "jcc": cond(i.cc); { const j = bi.get(i.to); if (j !== undefined && j > bIdx && !blocks[j].mix) { B(0x0D); leb(j - bIdx - 1 + nest, o); } else { B(0x04, 0x40); nest++; canon(i.to); go(i.to); nest--; B(0x0B); } } break;
        case "jmp": if (i.tail) { spill(); ci(0); B(0x10); leb(fidx.get(i.to), o); B(0x0F); } else { canon(i.to); go(i.to); } break;
        case "jmpi":
          if (i.table) { ld({ t: "r", n: x.i }, 4); lset(L.t0); i.table.forEach((t, q) => { }); // dispatch through the block table
            const tg = i.table.map(t => bi.get(t)); // map to state
            B(0x02, 0x40); nest++; for (let q = 0; q < tg.length; q++) B(0x02, 0x40); get(L.t0); B(0x0E); leb(tg.length, o); for (let q = 0; q <= tg.length; q++) leb(q, o); // default = tg.length -> outer
            for (let q = 0; q < tg.length; q++) { B(0x0B); nest += tg.length - 1 - q; go(i.table[q]); nest -= tg.length - 1 - q; } B(0x0B); nest--; B(0x00); }
          else if (x.t === "m" && isIat(x)) { const id = iat.get(x.d >>> 0);
            if (cfg.mathHle.has(id)) { mathOp(id); get(L.G + 4); ci(4); B(0x6A); lset(L.G + 4); spill(); } else { spill(); hle(id); } B(0x0F); }
          else { ld(x, 4); lset(L.t0); spill(); indirect(); B(0x0F); } break;
        case "call": pushc(i.a + i.len); spill(); ci(0); B(0x10); leb(fidx.get(i.to), o); after(i, i.y); break;
        case "calli": if (isIat(x)) { const id = iat.get(x.d >>> 0); if (cfg.mathHle.has(id)) { mathOp(id); break; } pushc(i.a + i.len); spill(); hle(id); after(i, i.y); }
          else { ld(x, 4); lset(L.t0); pushc(i.a + i.len); spill(); indirect(); after(i, true); } break;
        case "ret": get(L.G + 4); ci(4 + i.n); B(0x6A); lset(L.G + 4); spill(); B(0x0F); break;
        case "int3": case "bad": ci(i.a | 0); B(0x10, 1); B(0x00); if (i.op === "bad") stats.bad.set(i.a, f.a); break;
        /* x87 remnants */
        case "fld": case "fild": B(0x23, GS, 0x24, GS + 1); { const off = ea(x); if (i.op === "fild") { mo(0x28, 0, off); B(0xB7); } else if (x.s === 4) { mo(0x2A, 0, off); B(0xBB); } else mo(0x2B, 0, off); } B(0x24, GS); break;
        case "fst": case "fstp": { const off = ea(x); B(0x23, GS); if (x.s === 4) { B(0xB6); mo(0x38, 0, off); } else mo(0x39, 0, off); } if (i.op === "fstp") B(0x23, GS + 1, 0x24, GS); break;
        case "fpop": B(0x23, GS + 1, 0x24, GS); break; case "fnstcw": st(x, 2, () => ci(0x27F)); break; case "stmxcsr": st(x, 4, () => ci(0x1F80)); break;
        /* SSE */
        case "movx": if (x.t === "x") { xl(y, 16); xs(x.n); } else { const off = ea(x); xg(y.n); Vm(11, 0, off); } break;
        case "movss": case "movsd": { const w = i.op === "movsd" ? 8 : 4; if (x.t === "x" && y.t === "x") { xg(x.n); fl(y, w); V(w === 8 ? 0x22 : 0x20); B(0); xs(x.n); } else if (x.t === "x") { xl(y, w); xs(x.n); } else { const off = ea(x); xg(y.n); Vm(w === 8 ? 91 : 90, 0, off, 0); } break; }
        case "movd": if (x.t === "x") { V(12); B(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); ld(y, 4); V(0x1C); B(0); xs(x.n); } else st(x, 4, () => { xg(y.n); V(0x1B); B(0); }); break;
        case "movq": if (x.t === "x") { if (y.t === "x") { V(12); B(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); xg(y.n); V(0x1D); B(0); V(0x1E); B(0); } else xl(y, 8); xs(x.n); } else { const off = ea(x); xg(y.n); Vm(91, 0, off, 0); } break;
        case "movl": case "movh": { const ln = i.op === "movh" ? 1 : 0; if (x.t === "x") { const off = ea(y); xg(x.n); Vm(87, 0, off, ln); xs(x.n); } else { const off = ea(x); xg(y.n); Vm(91, 0, off, ln); } break; }
        case "movhl": xg(x.n); xg(y.n); shufk([24,25,26,27,28,29,30,31,8,9,10,11,12,13,14,15]); xs(x.n); break;
        case "movlh": xg(x.n); xg(y.n); shufk([0,1,2,3,4,5,6,7,16,17,18,19,20,21,22,23]); xs(x.n); break;
        case "arith": { const d = i.sc[1] === "d", vq = { add: 0, sub: 1, mul: 2, div: 3, min: 4, max: 5 }[i.f];
          if (i.sc[0] === "p") { if (i.f === "sqrt") { xl(y, 16); V(d ? 0xEF : 0xE3); } else { xg(x.n); xl(y, 16); V((d ? 0xF0 : 0xE4) + vq); } xs(x.n); break; }
          const w = d ? 8 : 4; xg(x.n);
          if (i.f === "sqrt") { fl(y, w); B(d ? 0x9F : 0x91); }
          else if (i.f === "min" || i.f === "max") { fl(x, w); fl(y, w); fl(x, w); fl(y, w); B(i.f === "min" ? (d ? 0x63 : 0x5D) : (d ? 0x64 : 0x5E), 0x1B); }
          else { fl(x, w); fl(y, w); B((d ? 0xA0 : 0x92) + vq); }
          V(d ? 0x22 : 0x20); B(0); xs(x.n); break; }
        case "comi": if (live) { fl(x, i.f); if (i.f === 4) B(0xBB); lset(L.fx); fl(y, i.f); if (i.f === 4) B(0xBB); lset(L.fy); } break;
        case "cvtt2i": case "cvts2i": fl(y, i.f); if (i.f === 4) B(0xBB); if (i.op === "cvts2i") B(0x9E); lset(L.fx); st(x, 4, () => { get(L.fx); B(0xFC, 2); ci(0x80000000 | 0); get(L.fx); B(0x44, 0, 0, 0, 0, 0, 0, 0xE0, 0x41, 0x63); get(L.fx); B(0x44, 0, 0, 0x20, 0, 0, 0, 0xE0, 0xC1, 0x64, 0x71, 0x1B); }); break;
        case "cvti2s": xg(x.n); ld(y, 4); B(i.f === 8 ? 0xB7 : 0xB2); V(i.f === 8 ? 0x22 : 0x20); B(0); xs(x.n); break;
        case "cvtf": if (i.f === 0) { xl(y, 8); V(0x5F); xs(x.n); } else if (i.f === 1) { xl(y, 16); V(0x5E); xs(x.n); } else if (i.f === 2) { xg(x.n); fl(y, 4); B(0xBB); V(0x22); B(0); xs(x.n); } else { xg(x.n); fl(y, 8); B(0xB6); V(0x20); B(0); xs(x.n); } break;
        case "v1": xl(y, y.s || 16); V(i.v); xs(x.n); break;
        case "v2": xg(x.n); xl(y, 16); V(i.v); xs(x.n); break;
        case "andn": xl(y, 16); xg(x.n); V(79); xs(x.n); break;
        case "shufk": xg(x.n); xl(y, 16); shufk(i.v); xs(x.n); break;
        case "shuf": { const m = z.v, v = []; if (i.pf === 1) { for (const q of [m & 1, 2 + (m >> 1 & 1)]) for (let c = 0; c < 8; c++) v.push(q * 8 + c); } else for (const q of [m & 3, m >> 2 & 3, 4 + (m >> 4 & 3), 4 + (m >> 6 & 3)]) for (let c = 0; c < 4; c++) v.push(q * 4 + c); xg(x.n); xl(y, 16); shufk(v); xs(x.n); break; }
        case "pshufd": { const m = z.v, v = []; for (const q of [m & 3, m >> 2 & 3, m >> 4 & 3, m >> 6 & 3]) for (let c = 0; c < 4; c++) v.push(q * 4 + c); xl(y, 16); tee(L.tx); get(L.tx); shufk(v); xs(x.n); break; }
        case "cmpf": { const d = i.sc[1] === "d", q = z.v & 7; const vop = (d ? 0x47 : 0x41) + [0, 2, 4, 0, 1, 2, 4, 0][q]; if (q === 3 || q === 7) throw "cmpf ord";
          xg(x.n); xl(y, y.s || 16); V(vop); if (q === 5 || q === 6) V(77); if (i.sc[0] === "s") { lset(L.tx); xg(x.n); get(L.tx); V(d ? 0x1D : 0x1B); B(0); V(d ? 0x1E : 0x1C); B(0); } xs(x.n); break; }
        case "vsh": { const c = y.v; if (i.k === 3 || i.k === 7) { const v = []; for (let q = 0; q < 16; q++) { const t = i.k === 3 ? q + c : q - c; v.push(t >= 0 && t < 16 ? t : 16); } xg(x.n); V(12); B(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); shufk(v); }
          else { xg(x.n); ci(c); V({ 2: 0xCD, 6: 0xCB, 10: 0xAD, 14: 0xAB, 12: 0xAC }[i.k]); } xs(x.n); break; }
        case "vshx": xg(x.n); xl(y, 16); V(0x1D); B(0, 0xA7); V(i.k); V(12); B(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); xl(y, 16); V(0x1D); B(0, 0x42, 0xC0, 0, 0x54, 0x1B); xs(x.n); break; // counts over 63 clear the register
        default: throw "emit " + i.op;
      }
    }
    // body
    reload();
    if (n > 1) { get(0); lset(L.st); B(0x03, 0x40); for (let q = 0; q < n; q++) B(0x02, 0x40); get(L.st); B(0x0E); leb(n - 1, o); for (let q = 0; q < n; q++) leb(q, o); }
    blocks.forEach((b, bn) => { bIdx = bn; nest = 0; if (n > 1) B(0x0B); K = b.kin || { z: "?", c: "?", s: 4 }; if (b.mix) stats.mix = (stats.mix || []).concat([[f.a.toString(16), b.h.toString(16)]]);
      for (let k = 0; k < b.ins.length; k++) { const i = b.ins[k]; one(i, b, k); K = kindOf(i, K); if (i.op === "call" || i.op === "calli") K = { z: "?", c: "?", s: 4 }; }
      if (b.fall === -2) B(0x00); else if (b.fall !== -1) canon(b.fall); });
    if (n > 1) B(0x0B, 0x00);
    B(0x0B);
    const hd = [4, 19, 0x7F, 2, 0x7C, 1, 0x7E, 9, 0x7B], bytes = []; leb(o.length + hd.length, bytes); return [bytes, hd, o];
  }

  /* ---------- module ---------- */
  const out = []; let total = 0;
  const put = a => { out.push(a instanceof Uint8Array ? a : Uint8Array.from(a)); total += a.length; };
  const sec = (id, parts) => { let ln = 0; for (const q of parts) ln += q.length; const h = [id]; leb(ln, h); put(h); parts.forEach(put); };
  const str = s => { const b = [...new TextEncoder().encode(s)]; const r = []; leb(b.length, r); return r.concat(b); };
  put([0, 0x61, 0x73, 0x6D, 1, 0, 0, 0]);
  sec(1, [[4, 0x60, 0, 0, 0x60, 1, 0x7F, 0, 0x60, 1, 0x7C, 1, 0x7C, 0x60, 2, 0x7C, 0x7C, 1, 0x7C]]);
  const im = []; im.push(7); for (const [nm, t] of [["h", 1], ["bad", 1], ["sin", 2], ["cos", 2], ["log10", 2], ["pow", 3]]) im.push(...str("e"), ...str(nm), 0, t); im.push(...str("e"), ...str("mem"), 2, 0); leb(cfg.pages, im); sec(2, [im]);
  const NF = NH + list.length, fn = []; leb(NF, fn); for (let i = 0; i < NF; i++) fn.push(1); sec(3, [fn]);
  const tl = [1, 0x70, 0]; leb(NF + 1, tl); sec(4, [tl]);
  const gl = [20]; for (let i = 0; i < 10; i++) gl.push(0x7F, 1, 0x41, 0, 0x0B); for (let i = 0; i < 2; i++) gl.push(0x7C, 1, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0x0B); for (let i = 0; i < 8; i++) gl.push(0x7B, 1, 0xFD, 12, ...new Array(16).fill(0), 0x0B); sec(6, [gl]);
  const ex = [12]; [...R, "unw", "nfr", "st0"].forEach((nm, i) => { ex.push(...str(nm), 3, i); }); ex.push(...str("tab"), 1, 0); sec(7, [ex]);
  const el = [1, 0, 0x41, 1, 0x0B]; leb(NF, el); for (let i = 0; i < NF; i++) leb(IMP + i, el); sec(9, [el]);
  const bodies = [], cnt = []; leb(NF, cnt); bodies.push(cnt);
  for (let i = 0; i < NH; i++) { let b;
    const w = cfg.wasmHle[i], arg = k => [0x23, 4, 0x28, 0, 4 + k * 4], fin = [...arg(0), 0x24, 0, 0x23, 4, 0x41, 4, 0x6A, 0x24, 4, 0x0B];
    if (w === "copy") b = [0, ...arg(0), ...arg(1), ...arg(2), 0xFC, 10, 0, 0, ...fin]; else if (w === "fill") b = [0, ...arg(0), ...arg(1), ...arg(2), 0xFC, 11, 0, ...fin];
    else { b = [0, 0x41]; sleb(i, b); b.push(0x10, 0, 0x0B); }
    const h = []; leb(b.length, h); bodies.push(h, b); }
  for (const f of list) { try { bodies.push(...emit(f)); } catch (e) { stats.err = (stats.err || []).concat([[f.a.toString(16), String(e.stack || e).slice(0, 200)]]); bodies.push([5, 0, 0x41, 1, 0x00, 0x0B]); } }
  const flat = bodies.map(b => Uint8Array.from(b)); sec(10, flat);
  const wasm = new Uint8Array(total); let q = 0; for (const c of out) { wasm.set(c, q); q += c.length; }
  // address -> table slot map (table slot 0 stays empty = trap)
  const slots = new Map(); list.forEach((f, i) => slots.set(f.a, 1 + NH + i)); for (let i = 0; i < NH; i++) slots.set(cfg.hleAddr(i), 1 + i);
  const res = new Map(); for (const [a, [fi, b]] of resume) res.set(a, [fi - IMP + 1, b]);
  return { wasm, slots, resume: res, stats, nf: list.length, yields: yields.size };
}
return { translate, decode };
})();
if (typeof module !== "undefined") module.exports = X86;
