/* Qualifying: before the race everybody drives one timed lap. All people start at once a little behind the start line and drive through
   each other; the computer drivers wait unseen and drive their lap afterwards within a moment, by the original's own driver. Then the
   game goes back to where it was before (as M.unlook does), and only the places on the grid are changed. What it has to know lies in the
   game's memory, so that looking ahead online covers it: Q phase (0 not yet, 1 driving, 2 all are through, 3 done), Q+1 step at which
   phase 2 ends, Q+8+c step at the line, Q+16+c time in 1/100 s. */
"use strict";
const Quali = (() => {
const Q = 0x1F400 >> 2, CARS = 0x4A5210, SZ = 0x194, PAR = 0x4A9050, PZ = 0x540, CLOCK = 0x4A47F8 >> 2, STATE = 0x4A47E3, REG = ["eax", "ecx", "edx", "ebx", "esp", "ebp", "esi", "edi"], FA = typeof Fahr !== "undefined" ? Fahr : require("./fahr.js");
const count = M => Math.min(6, M.i32[0x4A4DC0 >> 2]), phase = M => M.i32[Q], human = (M, c) => M.i32[CARS + c * SZ + 0x48 >> 2] !== 0, runs = M => phase(M) === 1 || phase(M) === 2, all = M => [...Array(count(M)).keys()];
const wanted = M => !!M.quali && count(M) > 1 && M.u8[0x4A4731] > 1 && M.u16[0x4A47E0 >> 1] > 11 && all(M).some(c => human(M, c));
// the start line is the last of the lines across the track that a car has to pass: x, z, direction, width
const line = M => { const p = (M.i32[0x4A477C >> 2] >>> 0) + (M.u8[0x4A4731] - 1) * 20 >> 2, f = M.f32; return [f[p], f[p + 1], f[p + 2], f[p + 3], f[p + 4]]; };
function start(M) { const [x, z, a, b, w] = line(M), f = M.f32, n = M.u16[0x4A47E0 >> 1], L = M.i32[0x4A473C >> 2] >> 2, X = x + a * w / 2, Z = z + b * w / 2; let k = 0, d = 1e9; for (let i = 0; i < n; i++) { const u = f[L + i * 3] - X, v = f[L + i * 3 + 2] - Z, e = u * u + v * v; if (e < d) { d = e; k = i; } }
  let s = 0; for (let g = 0; g < n / 3 && s < 32; g++) { const j = (k - 1 + n) % n; const u = f[L + j * 3] - f[L + k * 3], v = f[L + j * 3 + 2] - f[L + k * 3 + 2]; s += Math.sqrt(u * u + v * v); k = j; } return k; }
// puts car c on the line at point k, side steps to the right, standing, looking along it
function put(M, c, k, side) { const u = M.i32, f = M.f32, b = CARS + c * SZ, o = b >> 2, n = M.u16[0x4A47E0 >> 1], L = u[0x4A473C >> 2] >>> 0, P = q => L + (q % n + n) % n * 12 >> 2, a = P(k), e = P(k + 1), X0 = f[e] - f[a], Y0 = f[e + 1] - f[a + 1], Z0 = f[e + 2] - f[a + 2], l = Math.sqrt(X0 * X0 + Y0 * Y0 + Z0 * Z0) || 1, X = X0 / l, Y = Y0 / l, Z = Z0 / l, h = Math.sqrt(X * X + Z * Z) || 1, rx = Z / h, rz = -X / h, w = [f[a] + rx * side, f[a + 1] + .6, f[a + 2] + rz * side, 0, 0, 0, 0, 0, 0, rx, 0, rz, Y * rz, Z * rx - X * rz, -Y * rx, X, Y, Z];
  for (let i = 0; i < 18; i++) f[o + 22 + i] = w[i]; f[o + 40] = 0; if (!human(M, c)) { u[o + 20] = (k + 2) % n; u[o + 21] = 100; } u[o + 3] = 0; M.u8[b + 1] = 0; M.u16[b + 0xD4 >> 1] = 0; M.u16[b + 0xD6 >> 1] = 0; M.u8[b + 0xDA] = 255; }
function tyres(M, c) { if (M.phys && M.phys.on & FA.TYRES) FA.put(M, c, FA.weather(M).wet > .3 ? 3 : 1); }
// everything as it is now, and back to it
function save(M) { const s = M.surfInfo && M.screen ? M.surfInfo(M.screen) : null, rg = M.ranges().map(q => q.slice()); return { rg, d: rg.map(([a, b]) => M.u8.slice(a, b)), r: REG.map(k => M.g[k].value), p: M.pending.slice(), vt: M.vt, ev: M.events.slice(), w: M.wait, fl: M.idleFlips, free: [...M.free].map(([k, l]) => [k, l.slice()]), brk: M.brk, px: s && [s.px, M.u8.slice(s.px, s.px + s.p * s.h)] }; }
function load(M, s) { const u = M.u8, au = u.slice(0x4AB060, 0x4AB130); s.rg.forEach(([a], i) => u.set(s.d[i], a)); u.set(au, 0x4AB060); REG.forEach((k, i) => { M.g[k].value = s.r[i]; }); M.g.unw.value = 0; M.g.nfr.value = 0; M.pending = s.p; M.vt = s.vt; M.events = s.ev; M.wait = s.w; M.idleFlips = s.fl; M.free = new Map(s.free); M.brk = s.brk; if (s.px) u.set(s.px[1], s.px[0]); }
const quick = (M, f) => { const was = M.noDraw; M.noDraw = true; M.trial = true; try { f(); } finally { M.noDraw = was; M.trial = false; } };
function begin(M) { M.bare = false; M.qs = save(M); quick(M, () => { M.u8[STATE] = 2; M.u8[0x4A47E2] = 0; M.i32[0x4A4760 >> 2] = 999; M.u8[0x4A4733] = 0; for (let i = 0; i < 40 && M.i32[CLOCK] < 3; i++) M.step(); });
  const k = start(M), H = all(M).filter(c => human(M, c)), w = Math.min(2.6, 8 / H.length); for (let i = 0; i < 64; i++) M.i32[Q + i] = 0; for (const c of all(M)) { const i = H.indexOf(c); tyres(M, c); if (i >= 0) put(M, c, k, (i - (H.length - 1) / 2) * w); } M.i32[Q] = 1; }
const limit = M => M.u16[0x4A47E0 >> 1] * 40 + 2000;
// a car at the line: the clock of its lap starts
function watch(M, c) { const t = M.i32[CLOCK], b = CARS + c * SZ, o = b >> 2, f = M.f32; if (M.i32[Q + 16 + c]) return; if (!M.i32[Q + 8 + c]) { const [x, z, a, e, w] = line(M), X = f[o + 22] - x, Z = f[o + 24] - z, s = a * X + e * Z, q = X * e - a * Z; if (s > 0 && s < w && q > -1 && q < 1) { M.i32[Q + 8 + c] = t; M.i32[b + 0x10 >> 2] = t; M.u16[b + 0xD6 >> 1] = 0; } else { M.u16[b + 0xD6 >> 1] = 0; } } else if (M.u16[b + 0xD4 >> 1] > 0) M.i32[Q + 16 + c] = Math.max(1, t - M.i32[Q + 8 + c]); }
// once per step, after all cars
function tick(M) { if (!runs(M)) return; const t = M.i32[CLOCK]; if (M.trial) { for (const c of all(M)) watch(M, c); return; }
  let open = 0; for (const c of all(M)) { const b = CARS + c * SZ; if (human(M, c)) { watch(M, c); if (!M.i32[Q + 16 + c]) open++; } else { const o = b >> 2; for (let i = 25; i < 31; i++) M.f32[o + i] = 0; M.f32[o + 40] = 0; M.u16[b + 0xE0 >> 1] = 0; M.i32[o + 3] = 0; } }
  if (M.i32[Q] === 1 && (!open || t > limit(M))) { M.i32[Q] = 2; M.i32[Q + 1] = t + 120; } }
const due = M => M.i32[Q] === 2 && M.i32[CLOCK] >= M.i32[Q + 1];
// the computer drivers' laps, then back, then the new places
function finish(M) { const n = count(M), A = all(M), had = A.map(c => M.i32[Q + 16 + c]), H = A.map(c => human(M, c)), T = had.slice(), todo = A.filter(c => !H[c]);
  if (todo.length) quick(M, () => { M.i32[0x4A47FC >> 2] = 0; const k = start(M), order = [...todo, ...A.filter(c => H[c])], t0 = M.i32[CLOCK], at = c => t0 + 5 + order.indexOf(c) * 220; for (const c of A) { const b = CARS + c * SZ; for (let i = 0; i < 4; i++) M.i32[(b + 0x48 >> 2) + i] = 0; M.i32[(b + 0x48 >> 2) + 1] = H[c] ? 100 : skill(M, c); M.i32[Q + 8 + c] = M.i32[Q + 16 + c] = 0; M.u16[b + 0xE0 >> 1] = M.u16[b + 0xDE >> 1] = 65535; M.u16[b + 0xE2 >> 1] = 0; tyres(M, c); }
    for (let i = 0, m = limit(M) + 1500; i < m && todo.some(c => !M.i32[Q + 16 + c]); i++) { for (const c of A) if (M.i32[CLOCK] < at(c)) put(M, c, k, 0); M.step(); } });
  for (const c of todo) T[c] = M.i32[Q + 16 + c]; load(M, M.qs); M.qs = null;
  const old = c => M.u8[CARS + c * SZ], L = A.slice().sort((a, b) => (T[a] || 1e9) - (T[b] || 1e9) || old(a) - old(b)); grid(M, L); for (let i = 0; i < 64; i++) M.i32[Q + i] = 0; M.i32[Q] = 3; for (const c of A) M.i32[Q + 16 + c] = T[c];
  // the picture of the grid as it stands now
  if (M.fig && M.paint && M.drawFn && !M.noDraw) M.paint(); }
// a driver whose car the computer took over drives like the others
const skill = (M, c) => M.i32[(CARS + c * SZ + 0x48 >> 2) + 1] || 100;
// L: the cars from the first place to the last; every car gets the spot of the car that stood there
function grid(M, L) { const f = M.f32, n = L.length, spot = [], loc = []; for (let c = 0; c < n; c++) { const o = CARS + c * SZ >> 2, len = f[PAR + c * PZ + 0x14 >> 2], ax = [...f.slice(o + 31, o + 40)], P = [f[o + 22], f[o + 23], f[o + 24]]; spot[M.u8[CARS + c * SZ]] = { b: P.map((v, i) => v - ax[6 + i] * len), ax }; loc[c] = { len, w: [...Array(14).keys()].map(q => { const d = [0, 1, 2].map(i => f[o + 58 + q * 3 + i] - P[i]); return [0, 1, 2].map(r => d[0] * ax[r * 3] + d[1] * ax[r * 3 + 1] + d[2] * ax[r * 3 + 2]); }) }; }
  L.forEach((c, p) => { const o = CARS + c * SZ >> 2, { b, ax } = spot[p], P = b.map((v, i) => v + ax[6 + i] * loc[c].len); for (let i = 0; i < 9; i++) f[o + 31 + i] = ax[i]; for (let i = 0; i < 3; i++) f[o + 22 + i] = P[i]; loc[c].w.forEach((w, q) => { for (let i = 0; i < 3; i++) f[o + 58 + q * 3 + i] = P[i] + w[0] * ax[i] + w[1] * ax[3 + i] + w[2] * ax[6 + i]; }); M.u8[CARS + c * SZ] = p; M.i32[(0x4A47C0 >> 2) + p] = c; }); }
// for the page
const time = (M, c) => M.i32[Q + 16 + c], since = (M, c) => M.i32[Q + 8 + c] ? M.i32[CLOCK] - M.i32[Q + 8 + c] : -1, order = M => all(M).sort((a, b) => M.u8[CARS + a * SZ] - M.u8[CARS + b * SZ]);
// paints the picture anew without leaving a trace in the race: painting also moves things in the memory of the game
const paint = M => { if (!M.paint || !M.drawFn || M.noDraw) return; const s = save(M); s.px = null; try { M.paint(); } finally { load(M, s); } };
return { paint, wanted, phase, runs, begin, tick, due, finish, time, since, order, hidden: (M, c) => runs(M) && !human(M, c), pending: M => M.state === 0 && phase(M) === 0 && wanted(M), reset(M) { for (let i = 0; i < 64; i++) M.i32[Q + i] = 0; } };
})();
if (typeof module !== "undefined") module.exports = Quali;
