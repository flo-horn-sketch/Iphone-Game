// Prepares files for the original program and walks through its start menu, so that a race begins directly.
"use strict";
const Launch = (() => {
const VM = typeof Machine !== "undefined" ? Machine : require("./runtime.js");
const OPT = "4a0000000500090604020100011e1e1e32000180020000e001000000010100010001505050456e676c6973680000000000000000000000000000000044656661756c740000000000000000000000000000000044656661756c740000000000000000000000000000000000";
const hexed = h => Uint8Array.from(h.match(/../g), q => parseInt(q, 16));
const rgb = c => [parseInt(c.slice(5, 7), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(1, 3), 16), 0];
// 144 bytes: 0x44 car, 0x48/0x4C colours, 0x50.. key codes for a person, or 0 and the skill for a computer driver
function driver(d) { const b = new Uint8Array(144), v = new DataView(b.buffer); b[0] = 0x5C; v.setUint32(0x44, d.car, true); b.set(rgb(d.c1), 0x48); b.set(rgb(d.c2), 0x4C); if (d.skill === undefined) [273, 274, 276, 275].forEach((k, i) => v.setUint32(0x50 + i * 4, k, true)); else v.setUint32(0x54, d.skill, true); return b; }
function options(o) { const b = hexed(OPT), v = new DataView(b.buffer); v.setUint16(4, o.laps, true); b[13] = o.wear; b[14] = o.fuel; v.setUint16(16, o.mass, true); b[15] = o.damage; v.setUint32(19, o.w, true); v.setUint32(23, o.h, true); if (o.sound) { b.fill(0, 61, 84); [...o.sound].forEach((c, i) => { b[61 + i] = c.charCodeAt(0); }); } return b; }
// base: files without tracks and drivers; tracks: [name, data]; drivers: first one starts at the front
async function race(base, tracks, drivers, opt, host) {
  host.modes = [[opt.w, opt.h], [640, 480]];
  const files = base.concat(tracks.map(([n, d]) => ["tracks/[Default Tracks]/" + n + ".trk", d.slice()]), drivers.map((d, i) => ["drivers/" + d.name + ".drv", driver(d)]), [["options.set", options(opt)]]);
  const M = new VM(files, host); await M.load(base.find(f => f[0] === "GeneRally.exe")[1]);
  const st = n => { for (let i = 0; i < n; i++) { M.wait = null; if (!M.run()) throw new Error("Das Spiel wurde beendet"); const w = M.wait; if (w && w.box) throw new Error(w.box); M.vt += w && w.ms || 1; M.last = w && w.ms; } };
  st(12); const s = M.surfInfo(M.screen), k = Math.max(1, Math.min(Math.floor(s.w / 640), Math.floor(s.h / 480))), ox = (s.w - 640 * k) / 2 | 0, oy = (s.h - 480 * k) / 2 | 0;
  const click = (x, y) => { M.mouse(ox + x * k, oy + y * k); st(1); M.button(1, true); st(1); M.button(1, false); st(2); };
  const px = (x, y) => M.u8[s.px + (oy + y * k) * s.p + ox + x * k];
  // remembers how the title of the main menu looks, to notice later that the season is over
  const ttl = () => { let h = 0; for (let y = 8; y < 24; y++) for (let x = 28; x < 110; x++) h = (h * 31 + px(x, y)) | 0; return h; }, t1 = ttl(); M.atMenu = () => ttl() === t1;
  // the drivers list is sorted by name and shrinks with every pick
  const left = drivers.map(d => d.name).sort((a, b) => a.toLowerCase() < b.toLowerCase() ? -1 : 1); for (const d of drivers) { const i = left.indexOf(d.name); click(430, 96 + i * 16); left.splice(i, 1); }
  const bg = px(40, 300), n = tracks.length; let hit = 0;
  for (let page = 0; page < 40 && hit < n; page++) { for (let r = 0; r < 8 && hit < n; r++) for (let x = 91; x < 530 && hit < n; x += 24) { const y = 288 + r * 16; if (px(x, y - 7) !== bg) continue; const b4 = snap(); click(x + 4, y); if (px(x, y - 7) !== bg) hit++; else if (snap() !== b4) break; } if (hit < n) for (let i = 0; i < 8; i++) click(544, 400); }
  function snap() { let h = 0; for (let y = 280; y < 400; y += 5) for (let x = 90; x < 530; x += 7) h = (h * 31 + px(x, y)) | 0; return h; }
  if (!hit) throw new Error("Strecke nicht gefunden"); M.hit = hit;
  if (opt.trace) opt.trace(M);
  click(560, 464); for (let i = 0; i < 400 && M.last !== 1; i++) st(1); if (M.last !== 1) throw new Error("Rennen startet nicht"); st(5); return M;
}
return { race, driver, options };
})();
if (typeof module !== "undefined") module.exports = Launch;
