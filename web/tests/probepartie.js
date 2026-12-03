// Probepartien: Ein Spieler-Bot spielt wie ein ordentlicher Mensch, und wir messen, an welchem Tag er die sechs Ziele
// erreicht und wie groß die Rivalen werden. So werden Balance und Schwierigkeitsgrade eingestellt.
//
//   node web/tests/probepartie.js [tage=300] [partien=4] [stufen=leicht,mittel,schwer] [kontinent=europa]
//
// Kein Test (läuft nicht in "node --test"), nur ein Messwerkzeug.
const L = require("../airline/airline-logik.js");
const P = L.SPIELER;
// Zum Ausprobieren: REGELN='{"startGeld":1600000}' node web/tests/probepartie.js …
if (process.env.REGELN) Object.assign(L.REGELN, JSON.parse(process.env.REGELN));
// Preisstufen probeweise ändern: STUFEN='{"angreifen":{"preis":0.86}}' node web/tests/balance.js …
if (process.env.STUFEN) for (const [k, v] of Object.entries(JSON.parse(process.env.STUFEN))) Object.assign(L.STUFEN[k], v);
// Der Bot würfelt mit festem Startwert: Dieselbe Partie läuft immer gleich ab, so lassen sich Änderungen sauber vergleichen.
let wuerfel = 1;
const zufall = () => { wuerfel = (wuerfel * 1664525 + 1013904223) >>> 0; return wuerfel / 4294967296; };

// Der Bot schaut alle zwei Tage hin. Er rechnet nicht alles durch, sondern prüft ein paar Strecken wie ein Mensch am Handy.
function botZug(st, opt) {
  const p = st.airlines[P];
  const tag = L.tagVon(st);
  if (p.hq && p.flotte.length >= L.flottenGrenze(st, P).max) L.hqAusbauen(st, P);
  if (p.basis && p.hq && !L.frei(st, p.basis, "gate", P) && p.geld > 1500000) L.gateAnbauen(st, P);
  const betrieb = L.betriebsAusbau(st, P);
  if (!betrieb && p.hq && p.geld > 1500000) {
    for (const id of ["analyse","finanzen","business","eco","kueche","schulung","first"]) {
      const stufe = p.abteilungen?.[id] ?? (id === "eco" ? 1 : 0), neu = L.ABTEILUNGEN[id].stufen[stufe];
      if (neu && !L.abteilungSperre(p, id) && neu.preis < 0.12*p.geld) { L.abteilungKaufen(st,P,id); break; }
    }
  }
  if (p.geld < 0) L.kreditAufnehmen(st, P, -p.geld + 300000);
  const gewinn = p.verlauf.length ? p.verlauf.slice(-3).reduce((x, y) => x + y.gewinn, 0) / Math.min(3, p.verlauf.length) : 0;
  // Verlustlinien: erst billiger oder teurer versuchen, dann einstellen.
  const rg = L.rechnung(st);
  for (const f of p.flotte.slice()) {
    const e = f.linie && rg.linien[f.id];
    if (!e || tag - (f.seit || 0) < 4) continue;
    if (e.gewinn < 0) {
      const r = L.rat(st, P, f.linie.a, f.linie.b, { fid: f.id, typ: f.typ, pa: f.linie.pa, pb: f.linie.pb });
      if (r && r.v.gewinn > 0 && r.plan.stufe !== f.linie.stufe) L.preisStufe(st, P, f.id, r.plan.stufe);
      else if ((f.verlust || 0) >= 5) L.linieEinstellen(st, P, f.id);
    }
    // Ein Rivale auf derselben Strecke oder viele leere Plätze: Ein Mensch sieht nach, ob ein anderer Preis mehr bringt.
    // Dazu bei jedem Blick ein paar andere Linien der Reihe nach (so kommt jede alle paar Wochen dran).
    else if (e.auslastung < 0.8 || rg.angebote[L.paar(e.a, e.b)].length > 1 || (p.flotte.indexOf(f) + tag / 2) % 6 < 1) {
      let best = null;
      for (const stufe of Object.keys(L.STUFEN)) {
        const d = stufe === f.linie.stufe ? 0 : L.wirkung(st, P, { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id, pa: f.linie.pa, pb: f.linie.pb, stufe }).delta;
        if (!best || d > best.d) best = { stufe, d };
      }
      if (best.d > 1500) L.preisStufe(st, P, f.id, best.stufe);
    }
  }
  const eigene = [...new Set(p.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]))];
  const kont = L.kontinentVonSpieler(st);
  // Ziele nach Namen (die Reihenfolge kann sich ändern).
  const ziele = L.zieleFuer(st), zid = ziele[st.ziel]?.id;
  const hinter = id => ziele.some((z,i) => z.id===id && st.ziel>i);
  // Ziel 3: aufs Drehkreuz sparen, sobald es in Reichweite ist.
  let sparen = 0, hubZiel = null;
  if (!p.hq && zid === "drehkreuz") {
    // Ein Drehkreuz gibt es erst mit drei eigenen Linien am Flughafen: Der Bot sammelt seine Linien an einem großen Flughafen.
    const gross = eigene.filter((s) => L.STADT[s].k >= 2 && !L.flughafen(st, s).drehkreuz).sort((x, y) => L.linienAm(st, P, y) - L.linienAm(st, P, x) || L.drehkreuzPreis(st, P, x) - L.drehkreuzPreis(st, P, y));
    hubZiel = gross[0] || null;
    const kand = gross.filter((s) => L.linienAm(st, P, s) >= L.REGELN.drehkreuzLinien);
    if (kand.length) {
      const preis = L.drehkreuzPreis(st, P, kand[0]);
      if (p.geld >= preis) { L.drehkreuzKaufen(st, P, kand[0]); }
      else if (gewinn > 0 && (preis - p.geld) / gewinn < 12) sparen = preis;
    }
  }
  // Später: ein weiteres Drehkreuz als Investition, wenn es sich in etwa 100 Tagen bezahlt (so rechnen auch die Rivalen).
  if (hinter("drehkreuz") && L.REGELN.botZweitesDrehkreuz !== false) {
    for (const s of eigene) {
      if (L.drehkreuzMoeglich(st, P, s)) continue;
      const preis = L.drehkreuzPreis(st, P, s);
      if (preis <= p.geld - 500000 && L.kiDrehkreuzNutzen(st, P, s) * 100 >= preis) { L.drehkreuzKaufen(st, P, s); break; }
    }
  }
  // Ziel 4: Anteile an der kleinsten Airline kaufen, bei der die Mehrheit zu haben ist.
  if (opt.strategie !== "Organisch" && (zid === "uebernahme" || (hinter("uebernahme") && p.geld > 6000000 && zufall() < 0.5)) && !sparen) {
    const ziele = st.reihenfolge.filter((x) => x !== P && !st.airlines[x].weg && L.anteil(st, P, x) + L.aktienKaufbar(st, P, x) >= L.REGELN.mehrheit);
    ziele.sort((x, y) => (L.anteil(st, P, y) > 0) - (L.anteil(st, P, x) > 0) || L.kurs(st, x) - L.kurs(st, y));
    const z = ziele[0];
    if (z) {
      const fehlt = L.REGELN.mehrheit - L.anteil(st, P, z);
      const alles = L.kaufKosten(st, P, z, fehlt).kosten;
      opt.merk.ziel4 = { z, alles: Math.round(alles) };
      // Ein Mensch kauft in Stücken, wenn Geld übrig ist, und spart, wenn das Ziel nah ist.
      if (gewinn > 0 && alles / Math.max(1, gewinn) < 60) {
        let pct = Math.min(fehlt, 10);
        while (pct > 0.25 && L.kaufKosten(st, P, z, pct).kosten > p.geld - 100000) pct = Math.round(pct * 50) / 100;
        if (pct > 0.25) L.aktienKaufen(st, P, z, pct);
        if (zid === "uebernahme") sparen = Infinity;
      }
    } else opt.merk.ziel4 = null;
  }
  // Freie Flugzeuge wieder einsetzen, sonst verkaufen.
  const suche = (fid, typFest) => {
    const kandidaten = [];
    for (let i = 0; i < 16; i++) {
      // Meist von den eigenen Flughäfen aus, manchmal ganz woanders (vor allem, wenn dort alles voll ist).
      const heim = L.ALLE.filter((c) => c.r === kont);
      // Wer ein Drehkreuz hat, baut gern von dort aus: Jede Linie mehr bringt den anderen Umsteiger.
      const meineHubs = eigene.filter((c) => L.flughafen(st, c).drehkreuz === P);
      const von = hubZiel && L.linienAm(st, P, hubZiel) < L.REGELN.drehkreuzLinien && zufall() < 0.7 ? hubZiel
        : meineHubs.length && zufall() < 0.5 ? meineHubs[Math.floor(zufall() * meineHubs.length)]
        : zufall() < 0.3 ? heim[Math.floor(zufall() * heim.length)].id : eigene[Math.floor(zufall() * eigene.length)];
      let pool = zufall() < (hinter("kontinent") ? 0.4 : ["fern","expansion"].includes(zid) ? 0.3 : 0.85) ? L.ALLE.filter((c) => c.r === kont) : L.ALLE;
      if (zid === "gross" && zufall() < 0.6) pool = pool.filter((c) => c.k >= 2);       // Ziel 2: ein großer Flughafen
      const nach = pool[Math.floor(zufall() * pool.length)].id;
      if (!von || nach === von) continue;
      const km = L.entfernung(von, nach);
      if (km < 250) continue;
      const platz = (s) => (L.frei(st, s, "vorfeld", P) ? "vorfeld" : L.frei(st, s, "gate", P) ? "gate" : null);
      const pa = platz(von), pb = platz(nach);
      if (!pa || !pb) continue;
      // Auch ansehen, was noch zu teuer ist: Vielleicht lohnt es sich, darauf zu sparen.
      const typen = typFest ? [typFest] : Object.keys(L.TYPEN).filter((t) => L.TYPEN[t].preis <= Math.max(p.geld, 0) * 2.5 + 1500000);
      for (const typ of typen) {
        if (!L.kannStrecke(typ, von, nach)) continue;
        const w = L.schnell(st, P, von, nach, typ, pa, pb);
        let gewicht=1;
        if(opt.strategie==="Billig" && p.flotte.some(f=>f.typ===typ)) gewicht=1.5;
        if(opt.strategie==="Regional" && (L.STADT[von].k===1 || L.STADT[nach].k===1)) gewicht=1.7;
        if(opt.strategie==="Urlaub" && (L.STADT[von].t || L.STADT[nach].t)) gewicht=1.7;
        if(opt.strategie==="Premium" && L.STADT[nach].w>0.5 && L.kabineGrenzen(typ).business) gewicht=1.7;
        kandidaten.push({ von, nach, typ, w, rang: gewicht*(fid ? w : w / L.TYPEN[typ].preis) });
      }
    }
    kandidaten.sort((x, y) => y.rang - x.rang);
    // Die drei besten genauer ansehen (so wie ein Mensch die Vorschau und den Rat des Analysten liest).
    let best = null;
    for (const k of kandidaten.slice(0, 3)) {
      const r = L.rat(st, P, k.von, k.nach, { typ: k.typ, fid });
      if (!r) continue;
      // Was die Linie der ganzen Airline bringt (mit Umsteigern und verlorenen Gästen auf eigenen Linien).
      const netto = L.REGELN.netzBewertung ? r.netz : r.v.gewinn;
      const rendite = fid ? netto : netto / L.TYPEN[k.typ].preis;
      // Für Ziel 2 (großer Flughafen, 500 Tsd Belohnung) reicht eine Linie, die nichts kostet.
      const fuersZiel = (zid === "gross" && netto > 0 && (L.STADT[k.von].k >= 2 || L.STADT[k.nach].k >= 2))
        // Fürs Drehkreuz fehlen noch Linien am großen Flughafen: Dann reicht eine, die nichts kostet.
        || (["fern","expansion"].includes(zid) && netto > 0 && L.STADT[k.von].r !== L.STADT[k.nach].r)
        || (zid === "drehkreuz" && hubZiel && netto > 0 && (k.von === hubZiel || k.nach === hubZiel) && L.linienAm(st, P, hubZiel) < L.REGELN.drehkreuzLinien);
      if (fuersZiel && L.TYPEN[k.typ].preis <= p.geld - 50000) return { ...r, rendite: 1, typ: k.typ };
      if (netto > 2000 && (fid || rendite > 1 / 110) && (!best || rendite > best.rendite)) best = { ...r, rendite, typ: k.typ };
    }
    // Das Beste ist zu teuer: sparen, außer es gibt etwas Bezahlbares, das fast so gut ist.
    if (best && !fid && L.TYPEN[best.typ].preis > p.geld - 50000) {
      let klein = null;
      for (const k of kandidaten.filter((x) => L.TYPEN[x.typ].preis <= p.geld - 50000).slice(0, 2)) {
        const r = L.rat(st, P, k.von, k.nach, { typ: k.typ });
        if (!r) continue;
        const netto = L.REGELN.netzBewertung ? r.netz : r.v.gewinn;
        const rendite = netto / L.TYPEN[k.typ].preis;
        if (netto > 2000 && rendite > best.rendite * 0.7 && (!klein || rendite > klein.rendite)) klein = { ...r, rendite, typ: k.typ };
      }
      return klein;
    }
    return best;
  };
  for (const f of L.freieFlugzeuge(p)) {
    const r = eigene.length ? suche(f.id, f.typ) : null;
    if (r) L.linieAnlegen(st, P, r.plan); else if (tag - (f.frei || (f.frei = tag)) > 6) L.flugzeugVerkaufen(st, P, f.id);
  }
  // Betriebsausbau und nächstes bezahlbares Flugzeug konkurrieren um dieselbe Kasse.
  let ersteSuche;
  if (betrieb && !sparen) {
    const flugzeug = p.geld >= L.TYPEN.libelle.preis + 50000 && eigene.length ? suche(null, null) : null;
    if (!flugzeug || 1 / betrieb.tage >= flugzeug.rendite) L.abteilungKaufen(st, P, betrieb.id);
    else ersteSuche = flugzeug;
  }
  // Wachsen: ein neues Flugzeug, wenn Geld da ist.
  if (!sparen && eigene.length) {
    for (let k = 0; k < 2; k++) {
      if (p.geld < L.TYPEN.libelle.preis + 50000) break;
      const r = k === 0 && ersteSuche ? ersteSuche : suche(null, null);
      if (!r) break;
      L.linieAnlegen(st, P, r.plan);
    }
  }
  // Kredit zum Wachsen: ein Mensch nimmt ihn, wenn das Geschäft läuft.
  if (!sparen && gewinn > 5000 && p.kredit < L.kreditRahmen(st, P) * 0.8 && p.geld < L.TYPEN.libelle.preis) L.kreditAufnehmen(st, P, L.kreditRahmen(st, P) * 0.8 - p.kredit);
  if (p.kredit > 0 && p.geld > 4000000) L.tilgen(st, P, p.geld - 3000000);
}

// Der Bot folgt den leisen Hinweisen der ersten Wochen (L.chance), so wie ein Mensch, der sie antippt.
function botChance(st) {
  const c = L.chance(st);
  if (!c) return;
  L.chanceGezeigt(st, c);
  if (c.art === "preis") L.preisStufe(st, P, c.fid, c.stufe);
  else if (c.art === "platz") L.platzWechseln(st, P, c.fid, c.stadt, c.platz);
  else if (c.art === "drehkreuz") L.drehkreuzKaufen(st, P, c.stadt);
  else if (c.art === "linie") { const r = L.rat(st, P, c.a, c.b, null); if (r && !r.plan.fid) L.linieAnlegen(st, P, r.plan); }
}

// jederTag(st, d): wird vor dem Zug des Bots an jedem Tag aufgerufen (für Messungen).
// Die beste Linie von einem eigenen Flughafen zum Gate in stadt, wenn sie sich in gut 100 Tagen bezahlt macht.
function botGateLinie(st, stadt) {
  const p = st.airlines[P];
  const eigene = [...new Set(p.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]))];
  let best = null;
  for (const von of eigene) {
    if (von === stadt || L.entfernung(von, stadt) < 250 || L.STADT[von].r !== L.STADT[stadt].r) continue;
    const pa = L.frei(st, von, "vorfeld", P) ? "vorfeld" : L.frei(st, von, "gate", P) ? "gate" : null;
    if (!pa) continue;
    for (const typ of Object.keys(L.TYPEN)) {
      if (!L.kannStrecke(typ, von, stadt) || L.TYPEN[typ].preis > p.geld * 0.6) continue;
      const w = L.schnell(st, P, von, stadt, typ, pa, "gate");
      if (w * 110 > L.TYPEN[typ].preis && (!best || w > best.w)) best = { w, plan: { a: von, b: stadt, typ, pa, pb: "gate", stufe: "normal" } };
    }
  }
  return best && best.plan;
}

function partie(stufe, seed, tage, kontinent, jederTag, strategie, beiReaktion) {
  wuerfel = (seed * 2654435761) >>> 0;
  const airline = seed % 17;
  const st = L.neuesSpiel({ seed, gegner: stufe, airline, drehkreuz: process.env.HQ_START ? L.drehkreuzWahl(airline).vorauswahl : undefined });
  if (beiReaktion) st.beiStreckenreaktion = beiReaktion;
  if (strategie) {
    const a=st.airlines[P];
    const vorlage=["Billig","Regional"].includes(strategie)?"billig":strategie==="Premium"?"premium":"standard";
    a.grundsaetze={...L.VORLAGEN[vorlage]};
    for (const key of Object.keys(L.KABINENDIENST)) {
      const n=vorlage==="billig"?0:vorlage==="premium"?2:1;
      L.dienstSetzen(st,P,key,"sitz",strategie==="Mischer" && key==="kurzEco"?0:n);
      L.dienstSetzen(st,P,key,"essen",strategie==="Mischer"?2:n);
    }
  }
  const an = L.angebote(st, kontinent);
  L.linieAnlegen(st, P, an[0].plan);
  const zielTag = [];
  const merk = {};
  const verlauf = {};
  let letztesZiel = 0;
  for (let d = 1; d <= tage && !st.ende; d++) {
    L.vorruecken(st, 1);
    // Offene Versteigerungen anderswo (seit 2026-11-30): Wie ein Mensch schaut der Bot ab und zu hin, wenn genug Geld
    // da ist und er von einem seiner Flughäfen eine gute Linie dorthin hätte.
    if (L.REGELN.botFremdBieten !== false && !st.auktion) for (const x of (st.ausschreibungen || []).slice()) {
      if (st.airlines[P].geld < 6e6 || zufall() > 0.4 || !botGateLinie(st, x.stadt)) continue;
      if (L.mitbieten(st, x.stadt)) break;
    }
    while (st.auktion) {
      // Der Bot bietet mit, solange es weniger als ein Zehntel seiner Kasse kostet.
      const A = st.auktion;
      if (A.spieler) { let n = 0; while (n++ < 50) { const k = L.auktionKi(st); if (A.stand + A.schritt < st.airlines[P].geld * 0.15) { if (!L.auktionBieten(st) && !k) break; } else if (!k) break; } }
      else { let n = 0; while (L.auktionKi(st) && n++ < 200); }
      const r = L.auktionEnde(st);
      // Gewonnen, aber dort noch keine Linie: gleich eine aufs Gate stellen.
      if (r && r.sieger === P && !st.airlines[P].flotte.some((f) => f.linie && (f.linie.a === r.stadt || f.linie.b === r.stadt))) {
        const plan = botGateLinie(st, r.stadt);
        if (plan) L.linieAnlegen(st, P, plan);
      }
    }
    while (letztesZiel < st.ziel) zielTag[letztesZiel++] = d;
    if (jederTag) jederTag(st, d);
    if (d <= L.REGELN.chancenBis) botChance(st);
    if (d % 2 === 0) botZug(st, { merk, strategie });
    if (d === 10 || d === 20 || d === 30 || d === 60 || d === 120 || d === 200 || d === tage) {
      const p = st.airlines[P];
      const rang = L.rangliste(st);
      const lebend = rang.filter((x) => x.aid !== P);
      verlauf[d] = {
        wert: Math.round(L.firmenwert(st, P) / 1e5) / 10, flz: p.flotte.length, tagesgewinn: p.verlauf.length ? Math.round(p.verlauf[p.verlauf.length - 1].gewinn / 1000) : 0,
        platz: L.platz(st), platzKont: L.platz(st, L.kontinentVonSpieler(st)),
        top: Math.round((lebend[0]?.wert || 0) / 1e5) / 10, topFlz: lebend[0]?.flugzeuge || 0, median: Math.round((lebend[Math.floor(lebend.length / 2)]?.wert || 0) / 1e5) / 10,
        rivalen: lebend.length, fremd: Math.round(100 - L.anteil(st, P, P)),
      };
    }
  }
  return { zielTag, verlauf, ende: st.ende, st };
}

if (require.main === module) {
  const tage = +process.argv[2] || 300, partien = +process.argv[3] || 4;
  const stufen = (process.argv[4] || "leicht,mittel,schwer").split(",");
  const kontinent = process.argv[5] || "europa";
  const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : "–"; };
  for (const stufe of stufen) {
    const t0 = Date.now();
    const erg = [];
    for (let i = 0; i < partien; i++) erg.push(partie(stufe, 100 + i * 7, tage, kontinent));
    console.log(`\n== ${stufe} (${partien} Partien, ${tage} Tage, ${kontinent}, ${Math.round((Date.now() - t0) / 1000)} s)`);
    console.log("Ziel erreicht an Tag (Median | einzeln):");
    L.ZIELE.forEach((z, i) => console.log(`  ${i + 1} ${z.id.padEnd(11)} ${String(med(erg.map((e) => e.zielTag[i]))).padStart(4)} | ${erg.map((e) => e.zielTag[i] ?? "–").join(" ")}`));
    for (const d of Object.keys(erg[0].verlauf)) {
      const v = erg.map((e) => e.verlauf[d]).filter(Boolean);
      if (!v.length) continue;
      const m = (k) => med(v.map((x) => x[k]));
      console.log(`  Tag ${String(d).padStart(3)}: Spieler ${m("wert")} Mio, ${m("flz")} Flz, ${m("tagesgewinn")} Tsd/Tag, Platz ${m("platz")} (Kontinent ${m("platzKont")}), fremde Anteile ${m("fremd")} % | Rivalen: größter ${m("top")} Mio mit ${m("topFlz")} Flz, mittlerer ${m("median")} Mio, noch ${m("rivalen")}`);
    }
    const enden = erg.filter((e) => e.ende).map((e) => `${e.ende.grund}@${e.ende.tag}`);
    if (enden.length) console.log("  Vorzeitig zu Ende:", enden.join(", "));
  }
}
module.exports = { partie, botZug };
