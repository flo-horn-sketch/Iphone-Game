/* Driving mode "Modern" (beta). The original calculates every car 100 times a second in one function (0x407CD0): grip of each tyre on its
   ground, engine, sliding, turning. Here a few of the numbers it works with are changed just before, and put back right after; without M.phys
   nothing at all happens. Everything a race remembers lies in the game's own memory (from 0x1F000), so looking ahead online, going back and
   coming back into a race work as before. Only + - * / and square roots are used, they give the same result on every phone. */
"use strict";
const Fahr = (() => {
const STEER = 1, TOW = 2, DRIFT = 4, KIND = 8, SOFT = 16, PULL = 32, TEMP = 64, LINE = 128, TYRES = 256, ALL = 511;
const CARS = 0x4A5210, SZ = 0x194, PAR = 0x4A9050, PZ = 0x540, ST = 0x1F000, SW = 32, GL = 0x1F300, N = 0x4A4DC0, CLOCK = 0x4A47F8;
/* What a car is good at: asphalt, everything loose (grass, gravel, sand, snow), power, steering, pressing down at speed */
const KINDS = { "General": [1.02, 1.03, 1.02, 1.02, 1], "Formula": [1.06, .86, 1.03, 1.02, 1.3], "Go-Kart": [1.05, .88, 1.08, 1.08, 1], "Mini": [1.05, 1.02, 1.08, 1.08, 1], "Truck": [.98, 1.12, 1.05, 1, 1],
  "McTurbo": [1.03, .90, 1.06, .97, 1.15], "Triangle": [1.05, .90, 1.05, 1.03, 1.2], "Yankee": [.98, 1.02, 1.1, .97, 1], "Onewheeler": [1.06, 1.06, 1.1, 1, 1], "MonsterTruck": [.95, 1.18, 1.05, 1, 1], "Sidamob": [1.04, 1.05, 1.08, 1.03, 1], "Rallycar": [1, 1.16, 1.03, 1.05, 1] };
const cl = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const pv = new Float32Array(48), v0 = new Float64Array(6), hv = new Float64Array(12); let cur = -1, dm0 = 0, wr0 = 0, pair = null, kindOf = null, kindM = null;
const count = M => Math.min(6, M.i32[N >> 2]);
/* the weather: G+0 how wet the ground is, G+1 how hard it rains, G+2 the clock of the race, G+3 set up */
const W = GL >> 2;
const LAPS = 0x4A4760, RULE = 0x4A4D48, POINTS = 0x4A47E0, timed = M => M.u8[0x4A4733], laps = M => M.i32[LAPS >> 2];
// about how long the race takes, in steps of 10 ms; the same on every phone
const long = M => cl(timed(M) ? M.u16[RULE >> 1] * 6000 + 2500 : laps(M) * M.u16[POINTS >> 1] * 18, 3000, 9e4);
/* Changing weather is a fixed row of times out of the seed, stretched to the length of the race. no: which race it is (a season has
   several). The forecast knows the times only roughly, and sometimes it is wrong altogether: then "ghost" is a change that never comes. */
let book = null; function sched(M, no) { const P = M.phys, D = long(M), id = P.seed + "/" + no + "/" + D; if (book && book.id === id) return book; let q = P.seed + Math.imul(no, 7919) | 0 || 1; const x = () => { q = Math.imul(q, 1103515245) + 12345 | 0; return (q >>> 10 & 65535) / 65536; }; x(); x(); const r0 = x() < .45 ? 1 : 0, odd = x() < .16, list = [], err = []; let ghost = 0;
  if (odd) ghost = Math.floor(D * (.28 + .4 * x())); else { let at = Math.floor(D * (.14 + .5 * x())); while (at < D * 1.3 && list.length < 12) { list.push(at); err.push((x() - .5) * .2 * D); at += Math.max(1800, Math.floor(D * (.24 + .45 * x()))); } } return book = { id, D, r0, list, err, ghost }; }
function sky(M, t, no = M.f32[W + 4]) { const P = M.phys; if (P.wet !== 3) return P.wet === 2 ? 1 : 0; const b = sched(M, no); let r = b.r0; for (const at of b.list) if (t >= at) r = 1 - r; return r; }
// what is known before the start: rain now or not, then each change with its time (steps) and how far off it may be
function forecast(M) { const P = M.phys; if (!P) return null; if (P.wet !== 3) return { rain: P.wet === 2 ? 1 : 0, wet: P.wet === 1 ? .55 : P.wet === 2 ? 1 : 0, D: long(M), list: [] }; const b = sched(M, M.state < 2 ? M.f32[W + 4] + 1 : M.f32[W + 4]), L = b.ghost ? [b.ghost] : b.list.map((t, i) => Math.floor(t + b.err[i])); return { rain: b.r0, wet: b.r0, D: b.D, list: L.filter(t => t < b.D * .97).slice(0, 3).map(t => ({ t: Math.max(300, t), off: b.D * .08 })) }; }
function begin(M) { const f = M.f32; for (let i = ST >> 2; i < GL >> 2; i++) f[i] = 0; f[W + 4]++; const [w, r] = dawn(M, f[W + 4]); f[W] = w; f[W + 1] = r; f[W + 3] = 1; for (let c = 0; c < 6; c++) { const o = CARS + c * SZ, s = ST + c * SW * 4 >> 2, k = M.i32[o + 0x48 >> 2], n = k ? f[W + 8 + slot(k)] || first(w) : pick(M, c, true); f[s + 2] = .45; f[s + 8] = M.u16[o + 0xDE >> 1]; f[s + 12] = f[s + 13] = n; } for (let i = 0; i < 7; i++) f[W + 8 + i] = 0; pair = null; cur = -1; }
// the weather when race number no begins: how wet, how much rain
const dawn = (M, no) => { const r = sky(M, 0, no); return [M.phys.wet === 1 ? .55 : r, r]; };
/* The three kinds of tyres: 1 soft (grips best, wears off fastest), 2 hard (a little less grip, lasts), 3 rain. f[s+12] is what a car
   stands on, f[s+13] what the crew mounts at its next stop. What people choose before the start waits at W+8 (six online, one alone). */
const slot = k => k >= 161 && k < 185 ? k - 161 >> 2 : 6, first = w => w > .3 ? 3 : 1, boxes = M => M.u8[0x4A475E];
// k: kind of tyre, w: how wet. [on asphalt, on loose ground, how much hotter it runs, how fast it wears]; without the water itself
const grip = (k, w) => k === 1 ? [1.06 - .05 * w, 1.045 - .03 * w, .05, 1.35] : k === 2 ? [.98 - .05 * w, .985 - .02 * w, -.05, .6] : k === 3 ? [(.90 - .02 * w) / (1 - .31 * w), .97 + .12 * w, .26 * (1 - w) + .1 * w, 2.4 - 1.5 * w] : [1, 1, 0, 1], water = w => [1 - .31 * w, 1 - .15 * w];
/* How a computer driver plans: how many stops tyres and fuel ask for, every driver a little differently; f[s+19] is the lap at whose end he
   comes in (0: not at all). Then the tyres: rain by the weather, soft for a short stretch, hard for a long one. */
function pick(M, c, start) { const f = M.f32, s = ST + c * SW * 4 >> 2, n = M.u16[POINTS >> 1], own = c * 3 % 4, w = start ? dawn(M, f[W + 4])[0] : f[W], r = start ? w : f[W + 1], done = M.u16[CARS + c * SZ + 0xD4 >> 1], L = timed(M) ? Math.max(1, Math.ceil(long(M) / (n * 15)) - done) : Math.max(1, laps(M) - done), tl = M.u8[0x4A4D51] / 30 * n * .0015, fl = M.u8[0x4A4D52] / 30 * n * .0023;
  const R = tl * L + (own - 1.5) * .28, K = Math.max(0, Math.ceil(fl * L - .03) - 1, R < 1.2 ? 0 : R < 2.8 ? 1 : 2), len = K ? cl(Math.ceil(L / (K + 1)) + (L > 6 ? own - 1 : 0), 1, L) : L; f[s + 19] = K ? done + len : 0; if (w > .45 && r > .4 || w > .7 || M.phys.wet === 1) return 3; return tl * len < .40 + .09 * own ? 1 : 2; }
// one kind further, for the driver with key code k; before the start it is mounted at once
function next(M, k) { const f = M.f32, c = M.carOf(k); if (!M.phys || !(M.phys.on & TYRES)) return; if (M.state < 2) { const a = W + 8 + slot(k); f[a] = (f[a] || first(dawn(M, f[W + 4] + 1)[0])) % 3 + 1; } else if (c >= 0) { const s = ST + c * SW * 4 >> 2; f[s + 13] = f[s + 13] % 3 + 1; } }
/* Tyres are new or they are the old ones: the original adds a quarter for every wheel; here nothing counts before all four are on. f[s+21]: 1 + what the tyres were like on arrival */
function whole(M) { const f = M.f32, b = M.i32[0x4A4780 >> 2] >>> 0, n = boxes(M), N_ = count(M); if (!b || n > 32) return; let in_ = 0; for (let i = 0; i < n; i++) { const a = b + i * 0x188, c = M.u8[a]; if (c >= N_) continue; in_ |= 1 << c; const s = ST + c * SW * 4 >> 2, q = CARS + c * SZ + 0xDE >> 1; if (!f[s + 21]) f[s + 21] = 1 + M.u16[q]; if (!(M.u8[a + 3] === 255 && M.u8[a + 4] === 255 && M.u8[a + 5] === 255 && M.u8[a + 6] === 255) && M.u16[q] > f[s + 21] - 1) M.u16[q] = f[s + 8] = f[s + 21] - 1; } for (let c = 0; c < N_; c++) if (!(in_ >> c & 1)) f[(ST + c * SW * 4 >> 2) + 21] = 0; }
/* the pit stop: if another kind is wanted, the crew changes the wheels even when they are still good; once all four are done the car stands on it */
function stops(M) { const f = M.f32, b = M.i32[0x4A4780 >> 2] >>> 0, n = boxes(M), N_ = count(M); if (!b || n > 32) return; for (let c = 0; c < N_; c++) f[(ST + c * SW * 4 >> 2) + 16] = 0;
  for (let i = 0; i < n; i++) { const a = b + i * 0x188, c = M.u8[a]; if (c >= N_) continue; const s = ST + c * SW * 4 >> 2, at = CARS + c * SZ; f[s + 16] = 1; if (!f[s + 14]) { f[s + 14] = 1; if (!M.i32[at + 0x48 >> 2]) f[s + 13] = pick(M, c); }
    const fit = M.u8[a + 3] === 255 && M.u8[a + 4] === 255 && M.u8[a + 5] === 255 && M.u8[a + 6] === 255; if (f[s + 15]) { if (fit) { f[s + 12] = f[s + 15]; f[s + 20]++; f[s + 15] = 0; M.u16[at + 0xDE >> 1] = 65535; f[s + 8] = 65535; f[s + 2] = .45; } } else if (f[s + 13] !== f[s + 12] && M.f32[(at >> 2) + 40] < 3 && M.f32[(at >> 2) + 40] > -3) { f[s + 15] = f[s + 13]; for (let k = 1; k < 7; k++) M.u8[a + k] = 0; } }
  for (let c = 0; c < N_; c++) { const s = ST + c * SW * 4 >> 2; if (!f[s + 16]) f[s + 14] = f[s + 15] = 0; } }
// a computer driver on the wrong tyres comes in if that still pays off until the end
function call(M, c) { const f = M.f32, b = CARS + c * SZ, o = b >> 2, s = ST + c * SW * 4 >> 2; if (M.i32[o + 18]) return; const w = f[W], r = f[W + 1], k = f[s + 12], wrong = k !== 3 && w > .48 + .03 * c && r > .5 || k === 3 && w < .28 - .03 * c && r < .4, left = M.u8[0x4A4733] ? 5 : laps(M) - M.u16[b + 0xD4 >> 1], T = M.i32[o + 5] > 100 ? M.i32[o + 5] : M.u16[0x4A47E0 >> 1] * 18;
  const due = f[s + 19] && M.u16[b + 0xD4 >> 1] >= f[s + 19] - 1 && left > 1;
  if ((wrong && left * T * .13 > 700 || due) && !M.u8[b + 1] && left > 1) { if (!M.u8[b + 2]) { M.u8[b + 2] = 1; f[s + 17] = 1; } } else if (f[s + 17] && !wrong && !due) { if (M.u8[b + 2] === 1) M.u8[b + 2] = 0; f[s + 17] = 0; } }
function names(M) { if (kindM === M) return kindOf; kindM = M; return kindOf = []; }
function kind(M, c) { const K = names(M), a = PAR + c * PZ; let s = ""; for (let i = 0; i < 16 && M.u8[a + i]; i++) s += String.fromCharCode(M.u8[a + i]); const o = K[c]; if (o && o.s === s) return o.k; K[c] = { s, k: KINDS[s] || KINDS.General }; return K[c].k; }
// how well tyres hold at their temperature: cold a little less, too hot a little less
const warm = t => t < .8 ? .93 + .07 * cl((t - .35) / .45, 0, 1) : t > 1.15 ? 1 - .32 * Math.min(.3, t - 1.15) : 1;

/* before the original calculates car c */
function step(M, c) {
  if (cur >= 0) after(M); const f = M.f32, F = M.phys.on, clock = M.i32[CLOCK >> 2]; if (!c && (!f[W + 3] || clock < f[W + 2] || clock <= 1)) begin(M); if (!c) f[W + 2] = clock;
  const o = CARS + c * SZ >> 2, p = PAR + c * PZ >> 2, s = ST + c * SW * 4 >> 2, X = o + 31, Y = o + 34, Z = o + 37, V = o + 25, O = o + 28; for (let i = 0; i < 48; i++) pv[i] = f[p + i]; cur = c;
  for (let i = 0; i < 6; i++) v0[i] = f[V + i]; dm0 = M.u16[(o << 1) + 0x71]; wr0 = M.u16[(o << 1) + 0x6F];
  const vf = f[V] * f[Z] + f[V + 1] * f[Z + 1] + f[V + 2] * f[Z + 2], vl = f[V] * f[X] + f[V + 1] * f[X + 1] + f[V + 2] * f[X + 2], wy = f[O] * f[Y] + f[O + 1] * f[Y + 1] + f[O + 2] * f[Y + 2], sp = Math.sqrt(vf * vf + vl * vl), load = f[o + 41] + f[o + 42] + f[o + 43] + f[o + 44], turn = a => { f[O] += f[Y] * a; f[O + 1] += f[Y + 1] * a; f[O + 2] += f[Y + 2] * a; };
  let hard = 1, soft = 1, lo = 1, hi = 1, oil = 1, all = 1; const w = f[W];
  // 20: every car has its strong and weak sides
  if (F & KIND) { const k = kind(M, c); hard *= k[0]; soft *= k[1]; f[p + 0x29] *= k[2]; f[p + 0x2D] *= k[3]; f[p + 0x28] *= k[4]; }
  // 24: the driven line holds better, beside it lies dust; in the wet it is the other way round
  if (F & LINE) { lo *= .955 + .045 * w; hi *= 1.05 - .11 * w; oil *= .92; }
  // 3: water on the road
  if (w > 0) { const g = water(w); hard *= g[0]; soft *= g[1]; oil *= 1 - .1 * w; }
  // the kind of tyre
  let heat = 0; if (F & TYRES && boxes(M)) { const g = grip(f[s + 12], w); hard *= g[0]; soft *= g[1]; heat = g[2]; }
  // 23: tyres
  if (F & TEMP) { const wear = M.u16[(o << 1) + 0x6F]; if (wear > f[s + 8] + 2000) f[s + 2] = .45; f[s + 8] = wear; const sl = f[o + 47] + f[o + 48], eq = .62 + .28 * Math.min(1, sp / 22) + .62 * sl / (sl + 8) - .2 * w + heat; f[s + 2] += (eq - f[s + 2]) * (eq > f[s + 2] ? .0011 : .0009); all *= warm(f[s + 2]); }
  hard *= all; soft *= all; oil *= all;
  f[p + 0xC] *= hard * lo; f[p + 0xD] *= hard * hi; f[p + 0x16] *= hard * lo; f[p + 0x17] *= hard * hi; f[p + 0x18] *= oil; f[p + 0xB] *= soft; for (let i = 0xE; i < 0x16; i++) f[p + i] *= soft;
  // 18: slipstream
  if (F & TOW) { let best = 0; if (vf > 9) for (let i = 0, n = count(M); i < n; i++) { if (i === c) continue; const q = CARS + i * SZ >> 2, dx = f[q + 22] - f[o + 22], dy = f[q + 23] - f[o + 23], dz = f[q + 24] - f[o + 24], al = dx * f[Z] + dy * f[Z + 1] + dz * f[Z + 2], sd = dx * f[X] + dy * f[X + 1] + dz * f[X + 2], same = f[Z] * f[q + 37] + f[Z + 1] * f[q + 38] + f[Z + 2] * f[q + 39], vq = f[q + 25] * f[Z] + f[q + 26] * f[Z + 1] + f[q + 27] * f[Z + 2];
      if (al < 3 || al > 26 || same < .8 || vq < 8 || dy * dy > 9) continue; const b = 1.3 + al * .09, g = (1 - ss(b * .6, b * 1.5, Math.abs(sd))) * (1 - ss(12, 26, al)) * ss(9, 18, vq); if (g > best) best = g; }
    f[s + 7] += (best - f[s + 7]) * (best > f[s + 7] ? .05 : .025); const t = f[s + 7]; if (t > .01) { f[p + 0x27] *= 1 - .5 * t; f[p + 0x2A] *= 1 + .06 * t; f[p + 0x29] *= 1 + .1 * t; if (load > .01 && f[o + 40] > vf * .9) { const a = t * TOWA * (M.i32[o + 18] ? 1 : .6); f[V] += f[Z] * a; f[V + 1] += f[Z + 1] * a; f[V + 2] += f[Z + 2] * a; } } }
  // 19: the tail comes round more gently, can be held, and is easier to catch (for people: the computer drivers reckon with the original)
  if (F & DRIFT && M.i32[o + 18] && load > .01 && sp > 4) { const be = vl / (Math.abs(vf) + 2), h = ss(.12, .7, Math.abs(be)); if (h > 0) { if (wy * vl > 0) turn(-wy * .05 * h); else if (Math.abs(be) < .35) turn(-wy * .03 * h); if (vf > 0 && f[o + 40] > vf * .8) { const a = h * Math.min(12, Math.abs(vl)) * .006; f[V] += f[Z] * a; f[V + 1] += f[Z + 1] * a; f[V + 2] += f[Z + 2] * a; } } f[s + 9] = be; } else f[s + 9] = 0;
  // 22: a bent car pulls to the side where it was hit
  if (F & PULL && load > .01 && vf > 2) turn(f[s + 1] * PULLA * Math.min(1, vf / 12));
  // 17: the wheel follows the thumb instead of jumping
  if (F & STEER && M.i32[o + 18]) { const k = M.i32[o + 20], r = M.i32[o + 21], on = q => q > 0 && q < 323 && M.u8[M.keys + q] & 1 ? 1 : 0, t = on(k) - on(r); let x = f[s]; const fast = cl(sp / 40, 0, 1), up = UP * (1 - .35 * fast); if (!t) x = Math.abs(x) <= BACK ? 0 : x - Math.sign(x) * BACK; else { if (x * t < FIRST) x = t * FIRST; x += t * up * (vl * t < 0 && Math.abs(vl) > 2 ? 2 : 1); } f[s] = cl(x, -1, 1); if (!t && load > .01 && wy * vl >= -1) turn(-wy * STILL); }
}
// 22: remembers on which side a car was hit; c, change of speed, how much the damage grew
function bend(M, c, dx, dy, dz, d) { const f = M.f32, o = CARS + c * SZ >> 2, s = ST + c * SW * 4 >> 2, l = Math.sqrt(dx * dx + dy * dy + dz * dz) + .001, side = (dx * f[o + 31] + dy * f[o + 32] + dz * f[o + 33]) / l; f[s + 1] = cl(f[s + 1] + cl(side * 1.6, -1, 1) * d / 65535, -1, 1); }
/* right after: the numbers of the car go back to what they were */
function after(M) { const c = cur, f = M.f32, p = PAR + c * PZ >> 2, o = CARS + c * SZ >> 2, s = ST + c * SW * 4 >> 2; cur = -1; for (let i = 0; i < 48; i++) f[p + i] = pv[i]; const d = M.u16[(o << 1) + 0x71];
  // how fast the kind of tyre wears off
  if (M.phys.on & TYRES && boxes(M)) { const k = f[s + 12], q = (o << 1) + 0x6F, a = wr0 - M.u16[q]; if (a > 0 && k) { const x = a * grip(k, f[W])[3] + f[s + 18], y = Math.floor(x); f[s + 18] = x - y; M.u16[q] = Math.max(0, wr0 - y); f[s + 8] = M.u16[q]; } }
  if (d > dm0) bend(M, c, f[o + 25] - v0[0], f[o + 26] - v0[1], f[o + 27] - v0[2], d - dm0); }
let alone = false; // while strategies are tried out the cars drive through each other
/* 21: two cars touch. Light touches shove, they no longer throw a car round */
function hit(M, a, b) { if (alone) return 0; if (cur >= 0) after(M); if (pair) hitEnd(M); pair = [a, b]; const f = M.f32; [a, b].forEach((c, j) => { const o = CARS + c * SZ >> 2; for (let i = 0; i < 6; i++) hv[j * 6 + i] = f[o + 25 + i]; pair.push(M.u16[(o << 1) + 0x71]); }); return 1; }
function hitEnd(M) { const f = M.f32, q = pair; pair = null; for (let j = 0; j < 2; j++) { const c = q[j], o = CARS + c * SZ >> 2, h = j * 6, dx = f[o + 25] - hv[h], dy = f[o + 26] - hv[h + 1], dz = f[o + 27] - hv[h + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l < 1e-6) continue; const k = (o << 1) + 0x71; let d = M.u16[k] - q[2 + j];
    if (M.phys.on & SOFT) { const g = ss(3, 13, l), a = .55 + .4 * g, b = .22 + .55 * g; for (let i = 0; i < 3; i++) { f[o + 25 + i] = hv[h + i] + (f[o + 25 + i] - hv[h + i]) * a; f[o + 28 + i] = hv[h + 3 + i] + (f[o + 28 + i] - hv[h + 3 + i]) * b; } if (d > 0) { d = Math.floor(d * (.5 + .5 * g)); M.u16[k] = q[2 + j] + d; } }
    if (d > 0) bend(M, c, dx, dy, dz, d); } }
/* A computer driver that got behind a barrier would stand there for the rest of the race: after 9 seconds without getting on it is put back on the line */
function free(M, c) { const u = M.i32, f = M.f32, b = CARS + c * SZ, o = b >> 2, s = ST + c * SW * 4 >> 2, n = M.u16[0x4A47E0 >> 1], at = u[o + 20]; if (u[o + 18] || M.u8[b + 1] || !M.u16[(o << 1) + 0x70] || n < 12 || M.state !== 2) { f[s + 10] = 0; f[s + 11] = at; return; }
  const was = f[s + 11]; if ((at - was + n) % n >= 3 && (was - at + n) % n >= 3) { f[s + 10] = 0; f[s + 11] = at; return; } if (++f[s + 10] < 900) return; f[s + 10] = 0; const L = u[0x4A473C >> 2] >>> 0, P = k => L + (k % n + n) % n * 12 >> 2;
  for (let q = 1; q < 12; q++) { const k = at - q, a = P(k), e = P(k + 1), x = f[a], y = f[a + 1], z = f[a + 2]; let ok = true; for (let i = 0, m = count(M); i < m; i++) if (i !== c) { const g = CARS + i * SZ >> 2, dx = f[g + 22] - x, dz = f[g + 24] - z; if (dx * dx + dz * dz < 80) ok = false; } if (!ok) continue;
    let X = f[e] - x, Y = f[e + 1] - y, Z = f[e + 2] - z; const l = Math.sqrt(X * X + Y * Y + Z * Z) || 1; X /= l; Y /= l; Z /= l; const h = Math.sqrt(X * X + Z * Z) || 1, rx = Z / h, rz = -X / h, w = [x, y + .6, z, 0, 0, 0, 0, 0, 0, rx, 0, rz, Y * rz, Z * rx - X * rz, -Y * rx, X, Y, Z]; for (let i = 0; i < 18; i++) f[o + 22 + i] = w[i];
    u[o + 20] = ((k + 2) % n + n) % n; u[o + 3] = 0; f[s + 11] = u[o + 20]; return; } }
/* once per step, after all cars: the weather, and repaired cars run straight again */
function end(M) { if (cur >= 0) after(M); if (pair) hitEnd(M); const f = M.f32, P = M.phys, n = count(M); for (let c = 0; c < n; c++) { const s = ST + c * SW * 4 >> 2, d = M.u16[CARS + c * SZ + 0xE2 >> 1] / 65535; if (f[s + 1] > d) f[s + 1] = d; else if (f[s + 1] < -d) f[s + 1] = -d; free(M, c); if (M.phys.on & TYRES && boxes(M) && M.i32[CLOCK >> 2] % 25 === c) call(M, c); }
  whole(M); if (P.on & TYRES && boxes(M)) stops(M);
  if (P.wet > 1) { const r = sky(M, M.i32[CLOCK >> 2]); f[W + 1] += (r - f[W + 1]) * .004; f[W] += (r - f[W]) * (r > f[W] ? .0011 : .0006); } }
/* the original asks for the two steering keys; -1: it shall look itself */
function key(M, at, car) { if (!(M.phys.on & STEER)) return -1; const c = (car - CARS) / SZ; if (c !== Math.floor(c) || c < 0 || c > 5) return -1; const x = M.f32[ST + c * SW * 4 >> 2]; return at === 0x40855A ? Math.max(0, Math.round(x * 100)) : at === 0x40853F ? Math.max(0, Math.round(-x * 100)) : -1; }
// for the page: what a car is doing
const see = (M, c) => { const f = M.f32, s = ST + c * SW * 4 >> 2; return { steer: f[s], pull: f[s + 1], temp: f[s + 2], tow: f[s + 7], drift: f[s + 9] }; },
  sky_ = M => { if (!M.phys) return { wet: 0, rain: 0 }; if (M.state < 2) { const [w, r] = dawn(M, M.f32[W + 4] + 1); return { wet: w, rain: r }; } return { wet: M.f32[W], rain: M.f32[W + 1] }; },
  // tyres as they count: while the crew is still at the wheels, the old ones
  worn = (M, c) => { const v = M.u16[CARS + c * SZ + 0xDE >> 1], q = M.phys ? M.f32[(ST + c * SW * 4 >> 2) + 21] : 0; if (!q || v <= q - 1) return v; const b = M.i32[0x4A4780 >> 2] >>> 0; for (let i = 0; i < boxes(M) && i < 32; i++) { const a = b + i * 0x188; if (M.u8[a] === c) return M.u8[a + 3] === 255 && M.u8[a + 4] === 255 && M.u8[a + 5] === 255 && M.u8[a + 6] === 255 ? v : q - 1; } return v; },
  // what car c stands on and what comes next; null where there is nothing to choose
  tyre = (M, c) => { if (!M.phys || !(M.phys.on & TYRES) || !boxes(M) || c < 0) return null; const f = M.f32, s = ST + c * SW * 4 >> 2; if (M.state < 2) { const k = M.i32[CARS + c * SZ + 0x48 >> 2], n = k ? f[W + 8 + slot(k)] || first(dawn(M, f[W + 4] + 1)[0]) : 0; return { now: n, next: n }; } const k = M.i32[CARS + c * SZ + 0x48 >> 2], n = M.i32[CLOCK >> 2] < 2 && k && (f[W + 8 + slot(k)] || !f[s + 12] && first(f[W])); return n ? { now: n, next: n } : { now: f[s + 12], next: f[s + 13] }; };
let TOWA = .035, PULLA = .03, UP = .05, BACK = .5, FIRST = .6, STILL = .1;
return { step, hit, end, key, see, worn, weather: sky_, tyre, next, forecast, grip, water, boxes, laps, timed, long, stopsOf: (M, c) => M.f32[(ST + c * SW * 4 >> 2) + 20], set alone(v) { alone = v; cur = -1; pair = null; }, put(M, c, k) { const s = ST + c * SW * 4 >> 2; M.f32[s + 12] = M.f32[s + 13] = k; M.f32[s + 19] = 0; }, wish(M, c, k) { M.f32[(ST + c * SW * 4 >> 2) + 13] = k; }, ALL, STEER, TOW, DRIFT, KIND, SOFT, PULL, TEMP, LINE, TYRES, tune(o) { ({ TOWA = TOWA, PULLA = PULLA, UP = UP, BACK = BACK, FIRST = FIRST, STILL = STILL } = o); } };
})();
if (typeof module !== "undefined") module.exports = Fahr;
