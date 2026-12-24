// Prepares files for the original program and walks through its start menu, so that a race begins directly.
"use strict";
const Launch = (() => {
const VM = typeof Machine !== "undefined" ? Machine : require("./runtime.js");
const OPT = "4a0000000500090604020100011e1e1e32000180020000e001000000010100010001505050456e676c6973680000000000000000000000000000000044656661756c740000000000000000000000000000000044656661756c740000000000000000000000000000000000";
const hexed = h => Uint8Array.from(h.match(/../g), q => parseInt(q, 16));
const rgb = c => [parseInt(c.slice(5, 7), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(1, 3), 16), 0];
// 144 bytes: 0x44 car, 0x48/0x4C colours, 0x50.. key codes for a person, or 0 and the skill for a computer driver
function driver(d) { const b = new Uint8Array(144), v = new DataView(b.buffer); b[0] = 0x5C; v.setUint32(0x44, d.car, true); b.set(rgb(d.c1), 0x48); b.set(rgb(d.c2), 0x4C); if (d.skill === undefined) [273, 274, 276, 275].forEach((k, i) => v.setUint32(0x50 + i * 4, k, true)); else v.setUint32(0x54, d.skill, true); return b; }
// options.set, 107 bytes: 4 race length, 6-11 points, 12 fastest lap, 13 tyres, 14 fuel, 15 damage, 16 fuel mass, 17 unit of the
// length, 18 starting order, 19/23 size, 28 shadows, 29 ghost, 30 goofy reverse, 32 effects (256 = 100 %), 34-36 volumes, 37 language, 60 sounds, 83 palette
function options(o) { const b = hexed(OPT), v = new DataView(b.buffer), put = (a, x) => { if (x !== undefined) b[a] = +x; }, str = (a, t) => { if (t) { b.fill(0, a, a + 23); [...t].slice(0, 22).forEach((c, i) => { b[a + i] = c.charCodeAt(0); }); } };
  v.setUint16(4, o.laps, true); if (o.p) b.set(o.p, 6); put(12, o.fl); put(13, o.wear); put(14, o.fuel); put(15, o.damage); put(16, o.mass); put(17, o.unit); put(18, o.order); v.setUint32(19, o.w, true); v.setUint32(23, o.h, true); put(28, o.shadows); put(29, o.ghost); put(30, o.goofy);
  if (o.fx !== undefined) v.setUint16(32, Math.round(o.fx * 2.56), true); put(34, o.eng); put(35, o.skid); put(36, o.vol); str(37, o.lang); str(60, o.set); str(83, o.pal); return b; }
function parse(b) { const v = new DataView(b.buffer, b.byteOffset), s = a => { let t = ""; for (let i = a; b[i] && i < a + 23; i++) t += String.fromCharCode(b[i]); return t; }; return { laps: v.getUint16(4, true), p: [...b.subarray(6, 12)], fl: b[12], wear: b[13], fuel: b[14], damage: b[15], mass: b[16], unit: b[17], order: b[18], shadows: !!b[28], ghost: !!b[29], goofy: !!b[30], fx: Math.round(v.getUint16(32, true) / 2.56), eng: b[34], skid: b[35], vol: b[36], lang: s(37), set: s(60), pal: s(83) }; }
// remembers how the title of the main menu looks, to notice later that the season is over
function atMenu(M) { const s = M.surfInfo(M.screen), k = Math.max(1, Math.min(Math.floor(s.w / 640), Math.floor(s.h / 480))), ox = (s.w - 640 * k) / 2 | 0, oy = (s.h - 480 * k) / 2 | 0, ttl = () => { let h = 0; for (let y = 8; y < 24; y++) for (let x = 28; x < 110; x++) h = (h * 31 + M.u8[s.px + (oy + y * k) * s.p + ox + x * k]) | 0; return h; }, t1 = ttl(); M.atMenu = () => ttl() === t1; }
const drv = d => ["drivers/" + d.name + ".drv", d.data || driver(d)];
// drives the original's own windows: they are 640 x 480 in the middle of the picture, enlarged by whole numbers
function ui(M) { const st = n => { for (let i = 0; i < n; i++) { M.wait = null; if (!M.run()) throw new Error("Das Spiel wurde beendet"); const w = M.wait; if (w && w.box) throw new Error(w.box); M.vt += w && w.ms || 1; M.last = w && w.ms; } }; st(1); const s = M.surfInfo(M.screen), k = Math.max(1, Math.min(Math.floor(s.w / 640), Math.floor(s.h / 480))), ox = (s.w - 640 * k) / 2 | 0, oy = (s.h - 480 * k) / 2 | 0; return { st, click(x, y) { M.mouse(ox + x * k, oy + y * k); st(2); M.button(1, true); st(2); M.button(1, false); st(3); }, race() { for (let i = 0; i < 1500 && M.last !== 1; i++) st(1); if (M.last !== 1) throw new Error("Rennen startet nicht"); } }; }
function pause(M) { const u = ui(M); M.key(27, true, 27); for (let i = 0; i < 200 && M.last <= 1; i++) u.st(1); M.key(27, false); u.st(4); return u; }
function replay(M) { const u = pause(M); u.click(320, 204); u.race(); }
function skip(M) { const u = pause(M); u.click(320, 276); u.click(240, 288); u.race(); }
function save(M, name) { const u = pause(M); u.click(320, 252); for (const c of name) { const q = c.charCodeAt(0); M.key(q, true, q); u.st(2); M.key(q, false); u.st(2); } u.click(480, 384); u.st(3); u.click(320, 180); u.race(); }
// game: contents of a .gam file; it starts like options.set and carries the size of the picture
async function load(base, tracks, drivers, game, opt, host) { host.modes = [[opt.w, opt.h], [640, 480]]; const g = game.slice(), v = new DataView(g.buffer); v.setUint32(19, opt.w, true); v.setUint32(23, opt.h, true); g[28] = +opt.shadows; g[29] = +opt.ghost; g.set(options(opt).subarray(32, 106), 32);
  const M = new VM(base.concat(tracks.map(([n, d]) => [n, d.slice()]), drivers.map(drv), [["options.set", options(opt)], ["saves/Autosave.gam", g]]), host); M.fixed = opt.fixed || 0; await M.load(base.find(f => f[0] === "GeneRally.exe")[1]); M.last = 9; let u = ui(M); u.st(12); u = ui(M); atMenu(M, u);
  u.click(400, 464); u.click(300, 140); u.click(480, 384); for (let i = 0; i < 300 && M.atMenu(); i++) u.st(1); if (M.atMenu()) throw new Error("Spielstand passt nicht"); u.st(8); u = ui(M); if (M.last !== 1) u.click(320, 180); u.race(); u.st(5); return M; }
// base: files without tracks and drivers; tracks: [name, data]; drivers: first one starts at the front
async function race(base, tracks, drivers, opt, host) {
  host.modes = [[opt.w, opt.h], [640, 480]];
  const files = base.concat(tracks.map(([n, d]) => ["tracks/[Default Tracks]/" + n + ".trk", d.slice()]), drivers.map(drv), [["options.set", options(opt)]]);
  const M = new VM(files, host); M.fixed = opt.fixed || 0; await M.load(base.find(f => f[0] === "GeneRally.exe")[1]);
  const st = n => { for (let i = 0; i < n; i++) { M.wait = null; if (!M.run()) throw new Error("Das Spiel wurde beendet"); const w = M.wait; if (w && w.box) throw new Error(w.box); M.vt += w && w.ms || 1; M.last = w && w.ms; } };
  st(12); const s = M.surfInfo(M.screen), k = Math.max(1, Math.min(Math.floor(s.w / 640), Math.floor(s.h / 480))), ox = (s.w - 640 * k) / 2 | 0, oy = (s.h - 480 * k) / 2 | 0;
  const click = (x, y) => { M.mouse(ox + x * k, oy + y * k); st(1); M.button(1, true); st(1); M.button(1, false); st(2); };
  const px = (x, y) => M.u8[s.px + (oy + y * k) * s.p + ox + x * k];
  atMenu(M);
  // the drivers list is sorted by name and shrinks with every pick
  const left = drivers.map(d => d.name).sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1); for (const d of drivers) { const i = left.indexOf(d.name); click(430, 96 + i * 16); left.splice(i, 1); }
  const bg = px(40, 300), n = tracks.length; let hit = 0;
  for (let page = 0; page < 40 && hit < n; page++) { for (let r = 0; r < 8 && hit < n; r++) for (let x = 91; x < 530 && hit < n; x += 24) { const y = 288 + r * 16; if (px(x, y - 7) !== bg) continue; const b4 = snap(); click(x + 4, y); if (px(x, y - 7) !== bg) hit++; else if (snap() !== b4) break; } if (hit < n) for (let i = 0; i < 8; i++) click(544, 400); }
  function snap() { let h = 0; for (let y = 280; y < 400; y += 5) for (let x = 90; x < 530; x += 7) h = (h * 31 + px(x, y)) | 0; return h; }
  if (!hit) throw new Error("Strecke nicht gefunden"); M.hit = hit;
  if (opt.trace) opt.trace(M);
  click(560, 464); for (let i = 0; i < 400 && M.last !== 1; i++) st(1); if (M.last !== 1) throw new Error("Rennen startet nicht"); st(5); return M;
}
return { race, load, save, skip, replay, driver, options, parse };
})();
if (typeof module !== "undefined") module.exports = Launch;
