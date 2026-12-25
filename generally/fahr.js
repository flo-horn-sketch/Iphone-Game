/* Driving mode "Modern" (beta). The original calculates every car 100 times a second in one function (0x407CD0): grip of each tyre on its
   ground, engine, sliding, turning. Here a few of the numbers it works with are changed just before, and put back right after; without M.phys
   nothing at all happens. Everything a race remembers lies in the game's own memory (from 0x1F000), so looking ahead online, going back and
   coming back into a race work as before. Only + - * / and square roots are used, they give the same result on every phone. */
"use strict";
const Fahr = (() => {
const STEER = 1, TOW = 2, DRIFT = 4, KIND = 8, SOFT = 16, PULL = 32, TEMP = 64, LINE = 128, ALL = 255;
const CARS = 0x4A5210, SZ = 0x194, PAR = 0x4A9050, PZ = 0x540, ST = 0x1F000, SW = 32, GL = 0x1F300, N = 0x4A4DC0, CLOCK = 0x4A47F8;
/* What a car is good at: asphalt, everything loose (grass, gravel, sand, snow), power, steering, pressing down at speed */
const KINDS = { "General": [1.02, 1.03, 1.02, 1.02, 1], "Formula": [1.06, .86, 1.03, 1.02, 1.3], "Go-Kart": [1.05, .88, 1.08, 1.08, 1], "Mini": [1.05, 1.02, 1.08, 1.08, 1], "Truck": [.98, 1.12, 1.05, 1, 1],
  "McTurbo": [1.03, .90, 1.06, .97, 1.15], "Triangle": [1.05, .90, 1.05, 1.03, 1.2], "Yankee": [.98, 1.02, 1.1, .97, 1], "Onewheeler": [1.06, 1.06, 1.1, 1, 1], "MonsterTruck": [.95, 1.18, 1.05, 1, 1], "Sidamob": [1.04, 1.05, 1.08, 1.03, 1], "Rallycar": [1, 1.16, 1.03, 1.05, 1] };
const cl = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const pv = new Float32Array(48), v0 = new Float64Array(6), hv = new Float64Array(12); let cur = -1, dm0 = 0, pair = null, kindOf = null, kindM = null;
const count = M => Math.min(6, M.i32[N >> 2]);
/* the weather: G+0 how wet the ground is, G+1 how hard it rains, G+2 the clock of the race, G+3 set up */
const W = GL >> 2;
// a fixed row of dry and wet stretches out of the seed: when it changes next, and to what
function sky(M, t) { const P = M.phys; if (P.wet !== 3) return P.wet === 2 ? 1 : 0; let q = P.seed | 0 || 1, at = 0, r = q >>> 7 & 1; for (let i = 0; i < 400; i++) { q = Math.imul(q, 1103515245) + 12345 | 0; at += 2200 + (q >>> 12 & 4095) * 1.1 - (i ? 0 : 900); if (t < at) return r; r = 1 - r; } return r; }
function begin(M) { const f = M.f32, P = M.phys; for (let i = ST >> 2; i < GL >> 2; i++) f[i] = 0; const r = sky(M, 0); f[W] = P.wet === 1 ? .55 : r; f[W + 1] = r; f[W + 3] = 1; for (let c = 0; c < 6; c++) { const s = ST + c * SW * 4 >> 2; f[s + 2] = .45; f[s + 8] = M.u16[CARS + c * SZ + 0xDE >> 1]; } pair = null; cur = -1; }
function names(M) { if (kindM === M) return kindOf; kindM = M; return kindOf = []; }
function kind(M, c) { const K = names(M), a = PAR + c * PZ; let s = ""; for (let i = 0; i < 16 && M.u8[a + i]; i++) s += String.fromCharCode(M.u8[a + i]); const o = K[c]; if (o && o.s === s) return o.k; K[c] = { s, k: KINDS[s] || KINDS.General }; return K[c].k; }
// how well tyres hold at their temperature: cold a little less, too hot a little less
const warm = t => t < .8 ? .93 + .07 * cl((t - .35) / .45, 0, 1) : t > 1.15 ? 1 - .32 * Math.min(.3, t - 1.15) : 1;

/* before the original calculates car c */
function step(M, c) {
  if (cur >= 0) after(M); const f = M.f32, F = M.phys.on, clock = M.i32[CLOCK >> 2]; if (!c && (!f[W + 3] || clock < f[W + 2] || clock <= 1)) begin(M); if (!c) f[W + 2] = clock;
  const o = CARS + c * SZ >> 2, p = PAR + c * PZ >> 2, s = ST + c * SW * 4 >> 2, X = o + 31, Y = o + 34, Z = o + 37, V = o + 25, O = o + 28; for (let i = 0; i < 48; i++) pv[i] = f[p + i]; cur = c;
  for (let i = 0; i < 6; i++) v0[i] = f[V + i]; dm0 = M.u16[(o << 1) + 0x71];
  const vf = f[V] * f[Z] + f[V + 1] * f[Z + 1] + f[V + 2] * f[Z + 2], vl = f[V] * f[X] + f[V + 1] * f[X + 1] + f[V + 2] * f[X + 2], wy = f[O] * f[Y] + f[O + 1] * f[Y + 1] + f[O + 2] * f[Y + 2], sp = Math.sqrt(vf * vf + vl * vl), load = f[o + 41] + f[o + 42] + f[o + 43] + f[o + 44], turn = a => { f[O] += f[Y] * a; f[O + 1] += f[Y + 1] * a; f[O + 2] += f[Y + 2] * a; };
  let hard = 1, soft = 1, lo = 1, hi = 1, oil = 1, all = 1; const w = f[W];
  // 20: every car has its strong and weak sides
  if (F & KIND) { const k = kind(M, c); hard *= k[0]; soft *= k[1]; f[p + 0x29] *= k[2]; f[p + 0x2D] *= k[3]; f[p + 0x28] *= k[4]; }
  // 24: the driven line holds better, beside it lies dust; in the wet it is the other way round
  if (F & LINE) { lo *= .955 + .045 * w; hi *= 1.05 - .11 * w; oil *= .92; }
  // 3: water on the road
  if (w > 0) { hard *= 1 - .31 * w; soft *= 1 - .15 * w; oil *= 1 - .1 * w; }
  // 23: tyres
  if (F & TEMP) { const wear = M.u16[(o << 1) + 0x6F]; if (wear > f[s + 8] + 2000) f[s + 2] = .45; f[s + 8] = wear; const sl = f[o + 47] + f[o + 48], eq = .62 + .28 * Math.min(1, sp / 22) + .62 * sl / (sl + 8) - .2 * w; f[s + 2] += (eq - f[s + 2]) * (eq > f[s + 2] ? .0011 : .0009); all *= warm(f[s + 2]); }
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
  if (d > dm0) bend(M, c, f[o + 25] - v0[0], f[o + 26] - v0[1], f[o + 27] - v0[2], d - dm0); }
/* 21: two cars touch. Light touches shove, they no longer throw a car round */
function hit(M, a, b) { if (cur >= 0) after(M); if (pair) hitEnd(M); pair = [a, b]; const f = M.f32; [a, b].forEach((c, j) => { const o = CARS + c * SZ >> 2; for (let i = 0; i < 6; i++) hv[j * 6 + i] = f[o + 25 + i]; pair.push(M.u16[(o << 1) + 0x71]); }); }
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
function end(M) { if (cur >= 0) after(M); if (pair) hitEnd(M); const f = M.f32, P = M.phys, n = count(M); for (let c = 0; c < n; c++) { const s = ST + c * SW * 4 >> 2, d = M.u16[CARS + c * SZ + 0xE2 >> 1] / 65535; if (f[s + 1] > d) f[s + 1] = d; else if (f[s + 1] < -d) f[s + 1] = -d; free(M, c); }
  if (P.wet > 1) { const r = sky(M, M.i32[CLOCK >> 2]); f[W + 1] += (r - f[W + 1]) * .004; f[W] += (r - f[W]) * (r > f[W] ? .0011 : .0006); } }
/* the original asks for the two steering keys; -1: it shall look itself */
function key(M, at, car) { if (!(M.phys.on & STEER)) return -1; const c = (car - CARS) / SZ; if (c !== Math.floor(c) || c < 0 || c > 5) return -1; const x = M.f32[ST + c * SW * 4 >> 2]; return at === 0x40855A ? Math.max(0, Math.round(x * 100)) : at === 0x40853F ? Math.max(0, Math.round(-x * 100)) : -1; }
// for the page: what a car is doing
const see = (M, c) => { const f = M.f32, s = ST + c * SW * 4 >> 2; return { steer: f[s], pull: f[s + 1], temp: f[s + 2], tow: f[s + 7], drift: f[s + 9] }; }, sky_ = M => M.phys ? { wet: M.f32[W], rain: M.f32[W + 1] } : { wet: 0, rain: 0 };
let TOWA = .035, PULLA = .03, UP = .05, BACK = .5, FIRST = .6, STILL = .1;
return { step, hit, end, key, see, weather: sky_, ALL, STEER, TOW, DRIFT, KIND, SOFT, PULL, TEMP, LINE, tune(o) { ({ TOWA = TOWA, PULLA = PULLA, UP = UP, BACK = BACK, FIRST = FIRST, STILL = STILL } = o); } };
})();
if (typeof module !== "undefined") module.exports = Fahr;
