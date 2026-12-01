// Wartezeiten messen: Wie lange hat der Spieler nichts Sinnvolles zu tun?
//
//   node web/tests/wartezeit.js [tage=300] [partien=6] [stufen=leicht,mittel,schwer] [kontinent=europa] [start=100]
//
// Der Test-Spieler aus probepartie.js spielt. Gemessen wird zweierlei:
//   getan:   Abstand zwischen zwei Tagen, an denen er wirklich etwas getan hat (Linie, Flugzeug, Preis, Platz, Drehkreuz).
//   möglich: Abstand von so einem Tag bis zum nächsten Tag, an dem es eine bezahlbare, wirtschaftlich sinnvolle
//            Möglichkeit gab (aus der Kasse, und getrennt davon mit dem Kredit, den die Oberfläche anbietet).
// Eine Wartephase zählt zu dem Zeitraum, in dem sie beginnt. Mehrere Handlungen am selben Tag sind ein Zeitpunkt.
// Aktienkäufe und Kredite zählen nicht als Handlung. Ein Spieltag dauert 20 Sekunden.
// Regeln probeweise ändern: REGELN='{"netzBewertung":false}' node web/tests/wartezeit.js …
const L = require("../airline/airline-logik.js");
const { partie } = require("./probepartie.js");
const P = L.SPIELER;
const tage = +process.argv[2] || 300, partien = +process.argv[3] || 6, stufen = (process.argv[4] || "leicht,mittel,schwer").split(","), kontinent = process.argv[5] || "europa", start = +process.argv[6] || 100;
process.env.HQ_START ??= "1";
const SEK = 20;
const PHASEN = [[1, 10], [11, 30], [31, 60], [61, 300]];

// Handlungen des Spielers mitschreiben.
let heute = null;
for (const name of ["linieAnlegen", "preisStufe", "drehkreuzKaufen", "flugzeugVerkaufen", "linieEinstellen", "flugzeugTauschen", "platzWechseln", "kabineSetzen"]) {
  const echt = L[name];
  L[name] = function (st, aid) { const r = echt.apply(this, arguments); if (aid === P && heute && (r === true || (r && r.ok !== false))) heute.push(name); return r; };
}

// Gibt es heute eine sinnvolle Möglichkeit? budget: so viel Geld darf sie kosten. Liefert eine kurze Beschreibung oder null.
function moeglichkeit(st, budget) {
  const p = st.airlines[P], rg = L.rechnung(st);
  // 1. Ein anderer Preis auf einer eigenen Linie, der spürbar mehr bringt.
  for (const f of p.flotte) {
    if (!f.linie || !rg.linien[f.id]) continue;
    if (p.hq) {
      const preis = f.linie.ticketpreis ?? Math.round(L.ticket(L.entfernung(f.linie.a, f.linie.b)));
      for (const faktor of [0.85, 1.15]) {
        if (L.wirkung(st, P, { ...f.linie, fid: f.id, typ: f.typ, ticketpreis: Math.round(preis*faktor) }).delta > 2500)
          return "Ticketpreis " + f.linie.a + "-" + f.linie.b;
      }
    } else for (const stufe of Object.keys(L.STUFEN)) {
      if (stufe === (f.linie.stufe || "normal")) continue;
      if (L.wirkung(st, P, { ...f.linie, fid: f.id, typ: f.typ, stufe }).delta > 2500) return "Preis " + f.linie.a + "-" + f.linie.b;
    }
  }
  // Auch Entscheidungen am vorhandenen Flugzeug zählen. Derselbe Schritt wie im Linienfenster.
  for (const f of p.flotte) {
    if (!f.linie) continue;
    const plan = { ...f.linie, typ: f.typ, fid: f.id, kabine: f.kabine };
    for (const [seite, ort] of [["pa", plan.a], ["pb", plan.b]]) {
      const art = plan[seite] === "gate" ? "vorfeld" : "gate";
      if (L.frei(st, ort, art, P) > 0 && L.wirkung(st, P, { ...plan, [seite]: art }).delta > 2000) return "Standplatz " + ort;
    }
    if (p.hq) continue; // Alte Prozentkabine gibt es nur in Version 5.
    const grenze = L.kabineGrenzen(f.typ);
    for (const [klasse, schritt] of [["business", 0.05], ["first", 0.01]]) {
      if (klasse === "first" && L.entfernung(plan.a, plan.b) < 3000) continue;
      for (const richtung of [-1, 1]) {
        const anteil = Math.round((f.kabine[klasse] + richtung * schritt) * 100) / 100;
        if (anteil < 0 || anteil > grenze[klasse]) continue;
        const kabine = { ...f.kabine, [klasse]: anteil };
        if (L.wirkung(st, P, { ...plan, kabine }).delta > 2000) return "Sitzklassen " + plan.a + "-" + plan.b;
      }
    }
  }
  // 2. Ein Drehkreuz, das sich in etwa 100 Tagen bezahlt.
  const eigene = [...new Set(p.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]))];
  for (const s of p.hq ? [] : eigene) {
    const g = L.drehkreuzMoeglich(st, P, s);
    if (g && g !== "geld") continue;
    const preis = L.drehkreuzPreis(st, P, s);
    if (preis <= budget && ((L.ZIELE[st.ziel] || {}).id === "drehkreuz" || L.kiDrehkreuzNutzen(st, P, s) * 100 >= preis)) return "Drehkreuz " + s;
  }
  // 3. Eine neue Linie mit einem neuen Flugzeug: erst grob alle Ziele ab den eigenen Flughäfen, dann die besten genau.
  const typen = Object.keys(L.TYPEN).filter((t) => L.TYPEN[t].preis <= budget);
  if (!typen.length) return null;
  const kand = [];
  for (const von of eigene) {
    const pa = L.frei(st, von, "vorfeld", P) ? "vorfeld" : L.frei(st, von, "gate", P) ? "gate" : null;
    if (!pa) continue;
    for (const c of L.ALLE) {
      const nach = c.id;
      if (nach === von || L.entfernung(von, nach) < 250) continue;
      const pb = L.frei(st, nach, "vorfeld", P) ? "vorfeld" : L.frei(st, nach, "gate", P) ? "gate" : null;
      if (!pb) continue;
      for (const typ of typen) {
        if (!L.kannStrecke(typ, von, nach)) continue;
        const w = L.schnell(st, P, von, nach, typ, pa, pb);
        if (w > 0) kand.push({ von, nach, typ, rang: w / L.TYPEN[typ].preis });
      }
    }
  }
  kand.sort((x, y) => y.rang - x.rang);
  const gesehen = new Set();
  let n = 0;
  for (const k of kand) {
    const key = L.paar(k.von, k.nach);
    if (gesehen.has(key)) continue;
    gesehen.add(key);
    if (++n > 6) break;
    const r = L.rat(st, P, k.von, k.nach, null);
    if (!r || r.plan.fid || L.TYPEN[r.plan.typ].preis > budget) continue;
    const netto = L.REGELN.netzBewertung ? r.netz : r.v.gewinn;
    if (netto > 2000 && netto / L.TYPEN[r.plan.typ].preis > 1 / 110) return "Linie " + k.von + "-" + k.nach + " " + r.plan.typ;
  }
  return null;
}
// Dasselbe mit dem Kredit, den die Oberfläche anbietet: Die Zinsen zählen gegen den Nutzen (grob über das Budget).
function mitKredit(st) {
  const p = st.airlines[P], rahmen = Math.max(0, L.kreditRahmen(st, P) - p.kredit);
  if (rahmen <= 0) return null;
  const vorher = p.geld;
  p.geld += rahmen; L.geaendert(st);
  let m;
  try { m = moeglichkeit(st, p.geld - 50000); } finally { p.geld = vorher; L.geaendert(st); }
  return m;
}

const stat = (a) => { if (!a.length) return { n: 0, schnitt: 0, p90: 0, max: 0 }; const s = a.slice().sort((x, y) => x - y); return { n: s.length, schnitt: s.reduce((x, y) => x + y, 0) / s.length, p90: s[Math.min(s.length - 1, Math.floor(s.length * 0.9))], max: s[s.length - 1] }; };
const min = (t) => { const s = Math.round(t * SEK); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const zeile = (name, a) => { const s = stat(a); return `${name.padEnd(26)} n ${String(s.n).padStart(4)} | Schnitt ${s.schnitt.toFixed(1).padStart(5)} Tage (${min(s.schnitt)}) | 90 % ${String(s.p90).padStart(3)} Tage (${min(s.p90)}) | längste ${String(s.max).padStart(3)} Tage (${min(s.max)})`; };

for (const stufe of stufen) {
  const t0 = Date.now();
  const getan = PHASEN.map(() => []), kasse = PHASEN.map(() => []), kredit = PHASEN.map(() => []);
  const frueh = [], kauf = { b2: [], k2: [], b3: [], k3: [] };
  let schlecht = null;
  for (let i = 0; i < partien; i++) {
    const seed = start + i * 7;
    const log = [];        // je Tag: { d, tat: [...], kasse, kredit }
    let offen = null, flz = 0;
    const b = {};
    partie(stufe, seed, tage, kontinent, (st, d) => {
      // Der Tag davor ist abgeschlossen.
      if (offen) log.push(offen);
      const p = st.airlines[P];
      // Zweites und drittes Flugzeug: ab wann bezahlbar, wann gekauft.
      for (const nr of [2, 3]) {
        if (!b["b" + nr] && p.flotte.length >= nr - 1 && p.geld >= L.TYPEN.libelle.preis) b["b" + nr] = d;
        if (!b["k" + nr] && p.flotte.length >= nr) b["k" + nr] = d;
      }
      const auftrag = L.marktauftrag(st);
      if (auftrag) {
        const ziel = auftrag.optionen.reduce((a,b) => a.reisende >= b.reisende ? a : b);
        L.marktstudieAbgeben(st, P, auftrag.termin, ziel.ziel);
      }
      const k = auftrag ? "Marktauftrag" : moeglichkeit(st, p.geld - 50000);
      offen = { d, tat: auftrag ? ["marktstudie"] : [], kasse: k, kredit: k || mitKredit(st), geld: Math.round(p.geld / 1000), flz: p.flotte.length };
      heute = offen.tat;
    });
    if (offen) log.push(offen);
    heute = null;
    for (const key of Object.keys(kauf)) kauf[key].push(b[key] ?? null);
    // Wartephasen: von jedem Tag mit Handlung bis zur nächsten Handlung und bis zur nächsten Möglichkeit.
    const taten = [0, ...log.filter((x) => x.tat.length).map((x) => x.d)];
    let laengsteKasse = 0, laengsteKredit = 0, verlauf = "";
    for (let t = 0; t < taten.length; t++) {
      const d = taten[t], ph = PHASEN.findIndex(([a, z]) => Math.max(1, d) >= a && d <= z);
      if (ph < 0) continue;
      const naechste = taten[t + 1];
      if (naechste != null) getan[ph].push(naechste - d);
      const k1 = log.find((x) => x.d > d && (x.kasse || x.tat.length)), k2 = log.find((x) => x.d > d && (x.kredit || x.tat.length));
      const ende = log[log.length - 1].d;
      const wk = (k1 ? k1.d : ende) - d, wr = (k2 ? k2.d : ende) - d;
      if (k1 || d <= 30) kasse[ph].push(wk);
      if (k2 || d <= 30) kredit[ph].push(wr);
      if (d <= 30) {
        if (wk > laengsteKasse) { laengsteKasse = wk; verlauf = `Start ${seed}: nach Tag ${d} (${(log.find((x) => x.d === d)?.tat || ["Eröffnung"]).join(", ")}) erst an Tag ${k1 ? k1.d : "?"} wieder: ${k1 ? k1.kasse : "nichts"}; Kasse an Tag ${d + 1}: ${(log.find((x) => x.d === d + 1) || {}).geld} Tsd, ${(log.find((x) => x.d === d + 1) || {}).flz} Flugzeuge`; }
        laengsteKredit = Math.max(laengsteKredit, wr);
      }
    }
    frueh.push({ seed, kasse: laengsteKasse, kredit: laengsteKredit });
    if (!schlecht || laengsteKasse > schlecht.kasse) schlecht = { kasse: laengsteKasse, verlauf };
  }
  console.log(`\n== ${stufe} (${partien} Partien ab Start ${start}, ${tage} Tage, ${Math.round((Date.now() - t0) / 1000)} s)`);
  PHASEN.forEach(([a, z], i) => {
    if (a > tage) return;
    console.log(`Tag ${a}-${Math.min(z, tage)}`);
    console.log("  " + zeile("getan", getan[i]));
    console.log("  " + zeile("möglich aus der Kasse", kasse[i]));
    console.log("  " + zeile("möglich mit Kredit", kredit[i]));
  });
  const ueber = (k) => Math.round(100 * frueh.filter((x) => x[k] * SEK > 120).length / frueh.length);
  console.log(`Erste 30 Tage: längste Lücke aus der Kasse ${Math.max(...frueh.map((x) => x.kasse))} Tage (${min(Math.max(...frueh.map((x) => x.kasse)))}), mit Kredit ${Math.max(...frueh.map((x) => x.kredit))} Tage (${min(Math.max(...frueh.map((x) => x.kredit)))})`);
  console.log(`  Partien mit mehr als 1 Minute Warten: aus der Kasse ${ueber("kasse")} %, mit Kredit ${ueber("kredit")} %`);
  console.log("  Schlechtester Start: " + (schlecht ? schlecht.verlauf : "-"));
  const m = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] + " (spätestens " + s[s.length - 1] + ")" : "-"; };
  console.log(`  2. Flugzeug: bezahlbar an Tag ${m(kauf.b2)}, gekauft an Tag ${m(kauf.k2)} | 3. Flugzeug: bezahlbar an Tag ${m(kauf.b3)}, gekauft an Tag ${m(kauf.k3)}`);
}
