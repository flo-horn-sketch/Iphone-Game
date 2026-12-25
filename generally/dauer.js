/* "Minuten": how many laps make a race of about so many minutes? The time of a free lap was measured on every track with every car (the
   original's own computer driver, alone, dry). In a real race everything together takes longer: traffic, damage and above all the pit
   stops; the factor for that comes from races over five minutes on all tracks (standard rules: 1.19, everything off: 1.03). */
"use strict";
const Dauer = (() => {
// name:length in m:tenths of a second per lap for the twelve cars, two digits each, base 36
const TAB = new Map("Agari:308:2g292q2s2l2b2i2k2t2r2l2r Algeria:1328:a69mc1c2b39pafapcebob6ba Australia:451:3q3k4c4g463o3t3z4l4b4342 Belgium:369:2t2p3b3d312r2x2z3f363233 Brazil:298:2i2c2u2x2o2e2k2l312u2o30 Bytes:339:2t2l373a312q2w2y3c353035 Canada:442:38333u3s3j343c3c3v3q3i3k Egypt:330:2i2c2v302s2e2j2p2y2v2s2u Estio:279:2p2i33332u2n2s2s3a2z2z33 Finland:421:3l414i413o453z3r413s3s44 France:431:322w3m3m3c3734383o3h3b3c Germany:520:3c39473t3l2u3g363u3r3l3h Gilwan:241:1y1t2929231w1z212d272428 Gurveln:673:5k586g6m635e5r5x6v6f6466 Indonesia:616:4s4j5m5q574p4x555w5i5a5f Italy:563:4m4c5a5g514i4q4v5l595156 Japan:362:352y3m3p3g33393c3u3m3g3j Kutford:309:25212l2l2d2128282n2i2c2d Mondega:432:3q3g484c403m3s3z4i484046 Nyrporl:474:3w3n4f4i493p3z434k4d484b Ohful:217:1g1e1p1p1l1d1j1j1o1o1l1n Pargy:266:2d282o2t2l2b2e2i2v2p2l2k Plot:183:1z1u272c252120252e28272a Rahli:472:595p6f5t595l5m585p5a5e5g Sewring:305:2i2f2x2z2q2h2m2n322v2q2u Snoogy:257:2h2w332o2d2y2w2l2g2d2i2m Surkit:351:2h2b2v2v2p2c2k2l2w2u2p2s Sweden:687:635s717a6o606a6i7j706q6t Switzerland:496:4b434y534q4a4g4m5d504p50 Tachren:505:3m3i4c4a3y3i3s3s4f473z41 Tantele:442:322y3r3m3a2s38323p3i3c3a Tusaye:415:3s3u4h4b3y3z403x4e434148 USA:388:29282y2i2e1w2e262l2k2e2f Wendan:292:2p2i3232302q2o2u36302x32 Wigeno:620:4e4659574s494i4o5a524r4w Xupong:283:2l2m312w2q2p2p2o302r2q2y".split(" ").map(q => { const [n, l, t] = q.split(":"); return [n.toLowerCase(), [+l, t.match(/../g).map(x => parseInt(x, 36) / 10)]]; }));
const V = [34.5, 35.7, 29.3, 29.5, 32.0, 35.1, 33.2, 32.9, 28.9, 30.6, 31.8, 31.0]; // m/s on average, for tracks that are not in the list
const lap = (name, len, car) => { const q = TAB.get(name.toLowerCase().replace(/\++$/, "")); return q && q[0] === len && q[1][car] || Math.max(3, len / (V[car] || 24)); };
// o: the rules (neu, wet, wear, fuel, damage)
const more = o => { const x = Math.max(o.wear || 0, .75 * (o.fuel || 0)); return (1.03 + .0009 * (o.damage || 0) + (x ? .015 + .0042 * x : 0)) * (o.neu ? [1, 1.06, 1.06, 1.025][o.wet] || 1 : 1.02); };
const laps = (min, name, len, cars, o) => { const t = (cars.length ? cars : [11]).map(c => lap(name, len, c)); return Math.max(1, Math.min(999, Math.round(min * 60 / (t.reduce((a, b) => a + b, 0) / t.length * more(o))))); };
/* How strong is a person, on the scale of the computer drivers (0 to 200)? SK: how much longer a lap takes at which strength, measured on 14
   tracks. In a race everybody's average lap, pit stops and all, is compared with that of the computer drivers beside him, so track, weather
   and rules cancel out. Traffic stretches the differences (the faster car soon drives alone), hence .6: with it, a computer driver in the
   place of the person was given back his own strength over ten tracks. L: { car, skill (undefined for the person), t: seconds per lap } */
const SK = [[0, 1.25], [25, 1.19], [40, 1.155], [55, 1.115], [70, 1.065], [85, 1.028], [100, 1], [115, .973], [130, .952], [150, .94], [200, .93]];
const slow = s => { for (let i = 1; i < SK.length; i++) if (s <= SK[i][0]) { const [a, b] = SK[i - 1], [c, d] = SK[i]; return b + (d - b) * (s - a) / (c - a); } return SK[SK.length - 1][1]; };
const back = r => { if (r >= SK[0][1]) return 0; for (let i = 1; i < SK.length; i++) if (r >= SK[i][1]) { const [a, b] = SK[i - 1], [c, d] = SK[i]; return a + (c - a) * (b - r) / (b - d); } return 200; };
const median = L => { const q = L.slice().sort((a, b) => a - b), n = q.length; return n % 2 ? q[n >> 1] : (q[n / 2 - 1] + q[n / 2]) / 2; };
function strength(L, name, len) { const ai = L.filter(q => q.skill !== undefined), me = L.find(q => q.skill === undefined); if (!me || !ai.length) return NaN; const free = q => q.t / lap(name, len, q.car), f = median(ai.map(q => free(q) / slow(q.skill))), mid = ai.reduce((a, q) => a + Math.min(200, q.skill), 0) / ai.length; return Math.max(0, Math.min(200, mid + .6 * (back(free(me) / f) - mid))); }
return { laps, lap, more, strength, median };
})();
if (typeof module !== "undefined") module.exports = Dauer;
