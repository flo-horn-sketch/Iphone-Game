// Verlauf der Partien messen: Wie offen ist das Rennen, und wie viel Wettbewerb gibt es wirklich?
//
//   node web/tests/verlauf.js [tage=300] [partien=6] [stufen=leicht,mittel,schwer] [kontinent=europa] [start=100] [einzeln]
//
// Je Partie wird jeden Tag mitgeschrieben: Rang, Firmenwert, Tagesgewinn, Kasse und Schulden des Spielers, wer führt,
// welche Linien es gibt. Daraus:
//   - Rennen: Wann erreicht der Spieler die Top 5 und Platz 1, fällt er wieder heraus, wie oft wechselt die Führung?
//   - Einstiege: Eine Airline eröffnet eine Strecke, die schon eine andere fliegt. Besteht die Linie nach 10 und 30
//     Tagen noch, und macht sie dann Gewinn (so prüfen wir, ob sich der Einstieg gerechnet hat)?
//   - Linien über ihr ganzes Leben: wie viele eröffnet, wie viele wieder aufgegeben, wie viele je länger im Minus.
// Mit "einzeln" als letztem Argument gibt es zu jeder Partie eine Zeile mit dem Verlauf alle 30 Tage.
const L = require("../airline/airline-logik.js");
const { partie } = require("./probepartie.js");
const P = L.SPIELER;
if (process.env.STUFEN) for (const [k, v] of Object.entries(JSON.parse(process.env.STUFEN))) Object.assign(L.STUFEN[k], v);
const tage = +process.argv[2] || 300, partien = +process.argv[3] || 6, stufen = (process.argv[4] || "leicht,mittel,schwer").split(","), kontinent = process.argv[5] || "europa", start = +process.argv[6] || 100, einzeln = process.argv[7] === "einzeln";
const pz = (x, n) => (n ? Math.round(100 * x / n) + " % (" + x + " von " + n + ")" : "- (0)");
const med = (a) => { const s = a.filter((x) => x != null && !isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : "-"; };
const laenge = (km) => (km < 1500 ? "kurz" : km < 4000 ? "mittel" : "lang");

for (const stufe of stufen) {
  const t0 = Date.now();
  const R = { top5: 0, raus: 0, platz1: 0, platz1Ende: 0, wechsel: [], fuehrerAndere: 0, rueck: 0, erholt: 0 };
  const E = { sp: { n: 0, n10: 0, da10: 0, plus10: 0, n30: 0, da30: 0, plus30: 0 }, ri: { n: 0, n10: 0, da10: 0, plus10: 0, n30: 0, da30: 0, plus30: 0 } };
  const LI = {};                 // "wer|laenge" -> { neu, weg, minus }
  const li = (wer, k) => LI[wer + "|" + k] || (LI[wer + "|" + k] = { neu: 0, weg: 0, minus: 0 });
  const typ = {};                // Flugzeugtyp -> { n, gewinn, tage: [] } am letzten Tag
  let spLinien = 0, spMitKonk = 0, pleiten = 0, uebernahmen = 0, spUebernahmen = 0;
  const geld200 = [], geld300 = [], zeilen = [];
  for (let i = 0; i < partien; i++) {
    const seed = start + i * 7;
    const tagebuch = [];
    let gestern = new Map();           // "aid|paar" -> { km }
    const leben = new Map();           // "aid|fid|paar" -> { aid, km, tage, minus }
    const einstiege = [];
    const spPaare = new Map();         // paar -> { plus: war je im Plus, konk: später kam ein Rivale }
    let fuehrer = null, wechsel = 0, warTop5 = false, raus = false, warEins = false, hoch = Infinity, rueck = false, erholt = false, tief = 0;
    const r = partie(stufe, seed, tage, kontinent, (st, d) => {
      const rg = L.rechnung(st), rang = L.rangliste(st), p = st.airlines[P];
      const platz = (rang.find((x) => x.aid === P) || {}).platz || 99;
      tagebuch.push({ d, platz, wert: L.firmenwert(st, P), gewinn: p.verlauf.length ? p.verlauf[p.verlauf.length - 1].gewinn : 0, geld: p.geld, kredit: p.kredit });
      if (d === 200) geld200.push(p.geld / 1e6);
      // Rennen
      if (rang[0] && rang[0].aid !== fuehrer) { if (fuehrer) wechsel++; fuehrer = rang[0].aid; }
      if (platz <= 5) warTop5 = true; else if (warTop5) raus = true;
      if (platz === 1) warEins = true;
      // Rückschlag: mindestens drei Plätze schlechter als der beste bisher, nach Tag 30. Erholung: wieder so gut wie vorher.
      if (d > 30) {
        if (platz < hoch) { if (rueck && platz <= hoch) erholt = true; hoch = platz; }
        if (platz >= hoch + 3) { rueck = true; tief = Math.max(tief, platz); }
        else if (rueck && platz <= hoch) erholt = true;
      }
      // Linien heute
      const heute = new Map();
      for (const e of Object.values(rg.linien)) {
        const pr = L.paar(e.a, e.b), k = e.aid + "|" + pr;
        heute.set(k, { km: e.km, gewinn: (heute.get(k) || { gewinn: 0 }).gewinn + e.gewinn });
        const lk = e.aid + "|" + e.fid + "|" + pr;
        let l = leben.get(lk);
        if (!l) { leben.set(lk, l = { aid: e.aid, km: e.km, tage: 0, minus: 0, zuletzt: d }); li(e.aid === P ? "Spieler" : "Rivalen", laenge(e.km)).neu++; }
        l.tage++; l.zuletzt = d; if (e.gewinn < 0) l.minus++;
        if (e.aid === P) { const s = spPaare.get(pr) || { plus: false, konk: false }; if (e.gewinn > 0) s.plus = true; spPaare.set(pr, s); }
      }
      // Einstiege: neu auf einer Strecke, die gestern schon ein anderer flog.
      for (const [k, v] of heute) {
        if (gestern.has(k) || d === 1) continue;
        const [aid, pr] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)];
        const andere = [...gestern.keys()].filter((x) => x.endsWith("|" + pr) && !x.startsWith(aid + "|")).map((x) => x.slice(0, x.indexOf("|")));
        if (!andere.length) continue;
        einstiege.push({ d, aid, pr, gegenSpieler: andere.includes(P) });
        if (andere.includes(P) && spPaare.get(pr) && spPaare.get(pr).plus) spPaare.get(pr).konk = true;
      }
      for (const x of einstiege) for (const n of [10, 30]) {
        if (d !== x.d + n) continue;
        const h = heute.get(x.aid + "|" + x.pr);
        x["da" + n] = !!h; x["plus" + n] = !!h && h.gewinn > 0;
      }
      gestern = heute;
    });
    const st = r.st, ende = tagebuch[tagebuch.length - 1];
    geld300.push(st.airlines[P].geld / 1e6);
    R.wechsel.push(wechsel); if (warTop5) R.top5++; if (warTop5 && raus) R.raus++; if (warEins) R.platz1++; if (ende.platz === 1) R.platz1Ende++; if (fuehrer !== P) R.fuehrerAndere++;
    if (rueck) R.rueck++; if (rueck && erholt) R.erholt++;
    for (const x of einstiege) {
      const z = x.gegenSpieler ? E.sp : E.ri;
      z.n++;
      for (const n of [10, 30]) if (x["da" + n] !== undefined) { z["n" + n]++; if (x["da" + n]) z["da" + n]++; if (x["plus" + n]) z["plus" + n]++; }
    }
    for (const s of spPaare.values()) if (s.plus) { spLinien++; if (s.konk) spMitKonk++; }
    const letzter = ende.d;
    for (const l of leben.values()) {
      const z = li(l.aid === P ? "Spieler" : "Rivalen", laenge(l.km));
      if (l.zuletzt < letzter && !st.airlines[l.aid].weg) z.weg++;
      if (l.minus >= 5) z.minus++;
    }
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) { if (a.weg.grund === "pleite") pleiten++; else { uebernahmen++; if (a.weg.von === P) spUebernahmen++; } continue; }
      const rg = L.rechnung(st);
      for (const f of a.flotte) { const e = f.linie && rg.linien[f.id]; if (!e) continue; const t = typ[f.typ] || (typ[f.typ] = { n: 0, gewinn: [], tage: [] }); t.n++; t.gewinn.push(e.gewinn); t.tage.push(L.TYPEN[f.typ].preis / Math.max(1, e.gewinn)); }
    }
    if (einzeln) zeilen.push(`  Start ${seed}: ` + tagebuch.filter((x) => x.d % 30 === 0).map((x) => `T${x.d} P${x.platz} ${Math.round(x.wert / 1e6)}M`).join(" | ") + (rueck ? ` | Rückschlag bis Platz ${tief}${erholt ? ", erholt" : ""}` : ""));
  }
  console.log(`\n== ${stufe} (${partien} Partien ab Start ${start}, ${tage} Tage, ${Math.round((Date.now() - t0) / 1000)} s)`);
  console.log(`Rennen: Top 5 erreicht ${pz(R.top5, partien)}, danach wieder herausgefallen ${pz(R.raus, R.top5)}, Platz 1 erreicht ${pz(R.platz1, partien)}, am Ende Platz 1 ${pz(R.platz1Ende, partien)}`);
  console.log(`  Führungswechsel je Partie (Median) ${med(R.wechsel)}, am Ende führt ein Rivale ${pz(R.fuehrerAndere, partien)}, Rückschlag um 3 Plätze oder mehr ${pz(R.rueck, partien)}, davon erholt ${pz(R.erholt, R.rueck)}`);
  console.log(`Kasse des Spielers: Tag 200 ${med(geld200) === "-" ? "-" : Math.round(med(geld200))} Mio, Tag ${tage} ${Math.round(med(geld300))} Mio | Pleiten ${pleiten}, Übernahmen ${uebernahmen} (durch den Spieler ${spUebernahmen})`);
  console.log(`Konkurrenz: Auf ${pz(spMitKonk, spLinien)} der Strecken, auf denen der Spieler Gewinn machte, kam später ein Rivale dazu.`);
  for (const [n, z] of [["Einstiege gegen den Spieler", E.sp], ["Einstiege Rivale gegen Rivale", E.ri]])
    console.log(`  ${n}: ${z.n} | nach 10 Tagen noch da ${pz(z.da10, z.n10)}, im Plus ${pz(z.plus10, z.n10)} | nach 30 Tagen noch da ${pz(z.da30, z.n30)}, im Plus ${pz(z.plus30, z.n30)}`);
  console.log("Linien über ihr ganzes Leben (eröffnet / wieder aufgegeben / mindestens 5 Tage im Minus):");
  for (const wer of ["Spieler", "Rivalen"]) console.log("  " + wer + ": " + ["kurz", "mittel", "lang"].map((k) => { const z = li(wer, k); return `${k} ${z.neu} / ${pz(z.weg, z.neu)} / ${pz(z.minus, z.neu)}`; }).join(" | "));
  console.log("Flugzeugtypen am letzten Tag (Zahl, Gewinn am Tag, bezahlt nach Tagen; Median):");
  console.log("  " + Object.keys(L.TYPEN).filter((t) => typ[t]).map((t) => `${L.TYPEN[t].kurz} ${typ[t].n}, ${Math.round(med(typ[t].gewinn) / 1000)} Tsd, ${Math.round(med(typ[t].tage))} T`).join(" | "));
  for (const z of zeilen) console.log(z);
}
