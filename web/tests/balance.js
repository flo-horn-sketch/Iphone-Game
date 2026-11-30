// Balance messen: spielt Probepartien und druckt die Kennzahlen am letzten Tag.
//
//   node web/tests/balance.js [tage=300] [partien=6] [stufen=leicht,mittel,schwer] [kontinent=europa]
//
// Die Partien laufen mit festem Würfel: Derselbe Aufruf liefert dieselben Zahlen, Änderungen lassen sich sauber
// vergleichen. Regeln probeweise ändern: REGELN='{"nachfrage":28}' node web/tests/balance.js …
// Kein Test (läuft nicht in "node --test"), nur ein Messwerkzeug. Siehe BALANCE-AUFTRAG.md.
const L = require("../airline/airline-logik.js");
const { partie } = require("./probepartie.js");
const tage = +process.argv[2] || 300, partien = +process.argv[3] || 6, stufen = (process.argv[4] || "leicht,mittel,schwer").split(","), kontinent = process.argv[5] || "europa";
const med = (a) => { const s = a.filter((x) => x != null && !isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : "-"; };
const pc = (x, n) => (n ? Math.round(1000 * x / n) / 10 : 0);
for (const stufe of stufen) {
  const Z = { sp: { n: 0, teuer: 0, billig: 0, konk: 0, voll: 0, last: 0 }, ri: { n: 0, teuer: 0, billig: 0, konk: 0, voll: 0, last: 0 } };
  const kl = { kurz: [], mittel: [], lang: [] }, ziel = [[], [], [], [], [], []], div = [], geld = [], wert = [], rang = [], rivalen = [], ende = [];
  const t0 = Date.now();
  for (let i = 0; i < partien; i++) {
    const r = partie(stufe, 100 + i * 7, tage, kontinent), st = r.st, rg = L.rechnung(st);
    r.zielTag.forEach((t, k) => ziel[k].push(t));
    if (r.ende) ende.push(r.ende.grund + "@" + r.ende.tag);
    div.push((st.airlines[L.SPIELER].dividenden || 0) / 1e6); geld.push(st.airlines[L.SPIELER].geld / 1e6); wert.push(L.firmenwert(st, L.SPIELER) / 1e6); rang.push(L.platz(st));
    rivalen.push(st.reihenfolge.filter((x) => x !== L.SPIELER && !st.airlines[x].weg).length);
        for (const aid of st.reihenfolge) {
      const a = st.airlines[aid]; if (a.weg) continue;
      const z = aid === L.SPIELER ? Z.sp : Z.ri;
      for (const f of a.flotte) {
        const e = f.linie && rg.linien[f.id]; if (!e) continue;
        Z.typ = Z.typ || {}; const gr = L.TYPEN[f.typ].gruppe + (L.TYPEN[f.typ].stufe >= 4 ? "A380" : ""); Z.typ[gr] = (Z.typ[gr] || 0) + 1;
        z.n++; z.last += e.auslastung; if (e.auslastung > 0.95) z.voll++;
        if (f.linie.stufe === "abschoepfen") z.teuer++; if (f.linie.stufe === "angreifen") z.billig++;
        if (rg.angebote[L.paar(e.a, e.b)].some((x) => x.aid !== aid)) z.konk++;
        (e.km < 1500 ? kl.kurz : e.km < 4000 ? kl.mittel : kl.lang).push({ g: e.gewinn, u: e.einnahmen, t: L.TYPEN[f.typ].preis / Math.max(1, e.gewinn), pos: e.gewinn > 0 });
      }
    }
  }
  console.log(`\n== ${stufe} (${partien} Partien, ${tage} Tage, ${Math.round((Date.now() - t0) / 1000)} s)`);
  console.log("Ziele (Median):", ziel.map((z) => med(z)).join(" / "), "| Ende:", ende.join(",") || "-");
  console.log(`Spieler: Geld ${med(geld).toFixed(0)} Mio, Wert ${med(wert).toFixed(0)} Mio, Platz ${med(rang)} | Rivalen übrig ${med(rivalen)}, erhaltene Dividenden ${med(div).toFixed(0)} Mio`);
  for (const [n, z] of [["Spieler", Z.sp], ["Rivalen", Z.ri]]) console.log(`${n}: ${z.n} Linien, Teurer ${pc(z.teuer, z.n)} %, Billiger ${pc(z.billig, z.n)} %, mit Konkurrenz ${pc(z.konk, z.n)} %, über 95 % voll ${pc(z.voll, z.n)} %, Auslastung ${pc(z.last, z.n)} %`);
  console.log("Flotte aller Airlines nach Größe:", JSON.stringify(Z.typ || {}));
  for (const k of Object.keys(kl)) { const v = kl[k]; console.log(`${k}: ${v.length} Linien, Umsatz/Tag ${Math.round(med(v.map((x) => x.u)) / 1000)} Tsd, Gewinn/Tag ${Math.round(med(v.map((x) => x.g)) / 1000)} Tsd, bezahlt nach ${Math.round(med(v.map((x) => x.t)))} Tagen, im Plus ${pc(v.filter((x) => x.pos).length, v.length)} %`); }
}
