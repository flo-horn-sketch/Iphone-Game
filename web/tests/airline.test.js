// Kurze Regeltests von Airlines. Laufen bei jeder Veröffentlichung: node --test web/tests/*.test.js
// Die langen Simulationen liegen in airline-langzeit.js und laufen nur von Hand.
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../airline/airline-logik.js");
const K = require("../airline/airline-karte.js");
const P = L.SPIELER;
// Die meisten Tests prüfen die Regeln mit den echten Zahlen. Wie ungenau der Spieler neue Strecken schätzt, hat eigene Tests.
const SCHAETZ = { ...L.REGELN.schaetzFehler };
L.REGELN.schaetzFehler = { 0: 0, 1: 0, 2: 0, 3: 0 };
// Ebenso die Börse: Die Aktien-Tests brauchen kein Drehkreuz, die Regel "erst ab Drehkreuz" hat einen eigenen Test.
L.REGELN.boerseAbDrehkreuz = false;

const neu = (opt) => L.neuesSpiel(Object.assign({ seed: 7, gegner: "mittel", airline: 2 }, opt));
function mitLinie(opt) {
  const st = neu(opt);
  const o = L.angebote(st, "europa")[0];
  const r = L.linieAnlegen(st, P, o.plan);
  assert.ok(r.ok);
  return { st, fid: r.fid, plan: o.plan };
}
// Drei eigene Linien an einem Flughafen anlegen (so viele braucht ein Drehkreuz).
function dreiLinien(st, ort) {
  let n = 0;
  for (const c of L.ALLE) {
    if (n === 3) break;
    const plan = { a: c.id, b: ort, typ: "libelle", pa: "vorfeld", pb: L.frei(st, ort, "vorfeld", P) ? "vorfeld" : "gate", stufe: "normal" };
    if (c.id === ort || L.pruefen(st, P, plan)) continue;
    assert.ok(L.linieAnlegen(st, P, plan).ok);
    n++;
  }
  assert.equal(n, 3);
}
const tage = (st, n) => { for (let d = 0; d < n && !st.ende; d++) { L.vorruecken(st, 1); if (st.auktion) L.auktionAuto(st); } };

test("Start: wenig Geld, kein Flugzeug, 25 Rivalen, jede Airline ist eine Aktiengesellschaft", () => {
  const st = neu();
  const p = st.airlines[P];
  assert.equal(p.geld, L.REGELN.startGeld);
  assert.equal(p.flotte.length, 0);
  assert.equal(st.reihenfolge.length, 26);
  assert.equal(L.anteil(st, P, P), 100);
  for (const aid of st.reihenfolge) {
    const summe = Object.values(st.aktien[aid].halter).reduce((x, y) => x + y, 0);
    assert.ok(Math.abs(summe - 100) < 0.01, aid + " hat " + summe + " %");
    assert.ok(L.kurs(st, aid) > 0);
  }
});

test("Rund 160 Flughäfen, alle auf der Karte, 17 Airlines wählbar", () => {
  assert.ok(L.ALLE.length >= 155 && L.ALLE.length <= 175);
  for (const c of L.ALLE) {
    const [x, y] = K.projektion(c.lon, c.lat);
    assert.ok(x >= 0 && x <= K.B && y >= 0 && y <= K.H, c.id);
    assert.ok(L.KONTINENTE[c.r], c.id + " ohne Kontinent");
  }
  assert.equal(L.AIRLINES.length, 17);
  assert.equal(new Set(L.ALLE.map((c) => c.id)).size, L.ALLE.length);
});

test("Jeder Kontinent bietet drei kleine Startlinien, die man sich leisten kann", () => {
  const st = neu();
  for (const k of Object.keys(L.KONTINENTE)) {
    const ang = L.angebote(st, k);
    assert.equal(ang.length, 3, k);
    for (const o of ang) {
      assert.ok(L.STADT[o.plan.a].k <= 2 && L.STADT[o.plan.b].k <= 2);
      assert.ok(["libelle", "dash8"].includes(o.plan.typ));
      // Das Angebot zeigt, was die Linie wirklich bringt: ordentlich, aber nicht die beste.
      assert.ok(L.streckenTage(o.gewinn, o.plan.typ) >= L.REGELN.startTage[0] - 1, k + " zu gut");
      assert.equal(L.pruefen(st, P, o.plan), null);
      assert.ok(o.gewinn > 0, k + " " + o.plan.a + "-" + o.plan.b);
    }
  }
});

test("Eine Linie belegt an beiden Enden einen Platz und gibt ihn beim Einstellen frei, ohne Geld zurück", () => {
  const st = neu();
  const o = L.angebote(st, "europa")[0];
  const vorA = L.frei(st, o.plan.a, o.plan.pa, P), vorB = L.frei(st, o.plan.b, o.plan.pb, P);
  const r = L.linieAnlegen(st, P, o.plan);
  assert.equal(L.frei(st, o.plan.a, o.plan.pa, P), vorA - 1);
  assert.equal(L.frei(st, o.plan.b, o.plan.pb, P), vorB - 1);
  assert.equal(st.airlines[P].geld, L.REGELN.startGeld - L.flugzeugPreis(o.plan.typ));
  const geld = st.airlines[P].geld;
  L.linieEinstellen(st, P, r.fid);
  assert.equal(L.frei(st, o.plan.a, o.plan.pa, P), vorA);
  assert.equal(st.airlines[P].geld, geld);
  assert.equal(L.freieFlugzeuge(st.airlines[P]).length, 1);
});

test("Plätze: klein 2+4, groß 4+6, Weltdrehkreuz 6+8; große Flughäfen sind viel teurer", () => {
  const st = neu();
  for (const [k, g, v] of [[1, 2, 4], [2, 4, 6], [3, 6, 8]]) {
    const c = L.ALLE.find((x) => x.k === k);
    assert.equal(L.plaetzeGesamt(st, c.id, "gate"), g);
    assert.equal(L.plaetzeGesamt(st, c.id, "vorfeld"), v);
  }
  assert.ok(L.miete(st, "london", "gate") > L.miete(st, "bilbao", "gate") * 3);
  assert.ok(L.miete(st, "london", "gate") > L.miete(st, "london", "vorfeld"));
});

test("Ein voller Flughafen nimmt keine Linie mehr an", () => {
  const st = neu();
  const ort = "bilbao";
  const n = L.frei(st, ort, "gate", "r1");
  L.flughafen(st, ort).reserviert.push(...Array.from({ length: n }, () => ({ aid: "r1", art: "gate", bis: 99 })));
  assert.equal(L.frei(st, ort, "gate", P), 0);
  assert.equal(L.pruefen(st, P, { a: ort, b: "porto", typ: "libelle", pa: "gate", pb: "vorfeld" }), "voll");
});

test("Kurzstrecke pendelt öfter als Langstrecke; das Gate bringt mehr Einnahmen", () => {
  const st = neu();
  const p = st.airlines[P];
  assert.ok(L.takt(p, "libelle", 500).fluege > L.takt(p, "albatros", 6000).fluege * 2);
  assert.ok(L.takt(p, "libelle", 200).rt <= L.REGELN.maxUmlaeufe);
  const o = L.angebote(st, "europa")[0].plan;
  if (L.frei(st, o.a, "gate", P) && L.frei(st, o.a, "vorfeld", P)) {
    const g = L.vorschau(st, P, { ...o, pa: "gate" }), v = L.vorschau(st, P, { ...o, pa: "vorfeld" });
    assert.ok(g.einnahmen > v.einnahmen);
    assert.ok(g.kosten > v.kosten);
  }
});

test("Platz wechseln geht nur, wenn frei ist", () => {
  const { st, fid, plan } = mitLinie();
  const anders = plan.pa === "gate" ? "vorfeld" : "gate";
  const geht = L.frei(st, plan.a, anders, P) > 0;
  assert.equal(L.platzWechseln(st, P, fid, plan.a, anders), geht);
});

test("Drehkreuz: nur an großen Flughäfen, eins pro Flughafen, feste Plätze, weniger Miete, das zweite kostet doppelt", () => {
  const st = neu();
  st.airlines[P].geld = 80e6;
  assert.equal(L.drehkreuzMoeglich(st, P, "bilbao"), "klein");
  const ort = L.ALLE.find((c) => c.k === 2 && !L.flughafen(st, c.id).drehkreuz).id;
  // Erst mit drei eigenen Linien am Flughafen (Florian, 2026-11-29).
  assert.equal(L.drehkreuzMoeglich(st, P, ort), "linien");
  dreiLinien(st, ort);
  assert.equal(L.drehkreuzMoeglich(st, P, ort), null);
  const vor = L.frei(st, ort, "gate", P), miete = L.miete(st, ort, "gate", P), preis = L.drehkreuzPreis(st, P, ort);
  assert.ok(L.drehkreuzKaufen(st, P, ort).ok);
  assert.equal(L.frei(st, ort, "gate", P), vor + L.REGELN.drehkreuzPlaetze.gate);
  assert.ok(L.miete(st, ort, "gate", P) < miete);
  assert.equal(L.drehkreuzMoeglich(st, "r1", ort), "vergeben");
  const zweiter = L.ALLE.find((c) => c.k === 2 && !L.flughafen(st, c.id).drehkreuz).id;
  assert.equal(L.drehkreuzPreis(st, P, zweiter), 4000000);
  // Ab dem dritten nur ein kleiner Aufschlag, nicht mehr jedes Mal doppelt (Florian, 2026-11-30).
  L.flughafen(st, zweiter).drehkreuz = P;
  const dritter = L.ALLE.find((c) => c.k === 2 && !L.flughafen(st, c.id).drehkreuz).id;
  assert.equal(L.drehkreuzPreis(st, P, dritter), 4000000 * (1 + L.REGELN.drehkreuzAufschlag));
  L.flughafen(st, zweiter).drehkreuz = null;
  // Das erste Drehkreuz kostet überall 2 Mio, auch an einem Weltdrehkreuz. Das zweite kostet dort deutlich mehr.
  const st2 = neu();
  for (const c of L.ALLE.filter((x) => x.k >= 2)) assert.equal(L.drehkreuzPreis(st2, P, c.id), 2000000, c.id);
  assert.equal(preis, 2000000);
  assert.ok(L.drehkreuzPreis(st, P, L.ALLE.find((c) => c.k === 3 && !L.flughafen(st, c.id).drehkreuz).id) > 6000000);
});

test("Aktien: Menge frei wählbar, große Käufe sind teurer, ab 51 % gehört die Airline dem Käufer", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = 5e9;
  const ziel = st.reihenfolge.find((aid) => aid !== P && st.airlines[aid].flotte.length >= 2);
  assert.ok(L.kaufPreis(st, ziel, 10) > 10 * L.kaufPreis(st, ziel, 1) * 1.02);
  assert.ok(L.aktienKaufen(st, P, ziel, 0.25).ok);
  assert.equal(L.anteil(st, P, ziel), 0.25);
  const v = L.aktienVerkaufen(st, P, ziel, 0.25);
  assert.ok(v.ok && v.erloes > 0);
  assert.equal(L.anteil(st, P, ziel), 0);
  const flotte = st.airlines[ziel].flotte.length;
  st.aktien[ziel].halter = { [ziel]: 40, boerse: 60 };
  for (const n of [20, 20, 11]) L.aktienKaufen(st, P, ziel, n);
  assert.ok(st.airlines[ziel].weg, "übernommen");
  assert.equal(p.flotte.length, flotte);
  assert.equal(p.uebernahmen, 1);
});

test("Eigene Anteile: Verkauf bringt Geld, Rückkauf von Rivalen kostet Aufschlag, bei 51 % in fremder Hand ist das Spiel verloren", () => {
  const { st } = mitLinie();
  const p = st.airlines[P];
  const geld = p.geld;
  assert.ok(L.aktienVerkaufen(st, P, P, 20).ok);
  assert.ok(p.geld > geld);
  assert.equal(L.anteil(st, P, P), 80);
  st.airlines.r1.geld = 1e9;
  assert.ok(L.aktienKaufen(st, "r1", P, 20).ok);
  assert.equal(L.aktienKaufbar(st, P, P), 20);
  const k = L.kurs(st, P);
  p.geld = 1e9;
  const r = L.aktienKaufen(st, P, P, 5);
  assert.ok(r.ok && r.kosten > k * 5 * 1.2, "mit Aufschlag");
  st.aktien[P].halter = { [P]: 49, r1: 40, boerse: 11 };
  L.aktienKaufen(st, "r1", P, 11);
  assert.equal(st.ende.grund, "uebernommen");
});

test("Dividende: jede Woche ein Teil des Gewinns an die anderen Anteilseigner, bei Verlust nichts", () => {
  const { st } = mitLinie();
  st.aktien[P].halter = { [P]: 80, boerse: 20 };
  tage(st, 7);
  const p = st.airlines[P];
  const woche = p.verlauf.reduce((x, y) => x + y.gewinn, 0);
  assert.ok(woche > 0);
  assert.ok(Math.abs(p.letzteDividende - woche * L.REGELN.dividende * 0.2) < 50);
  const b = st.berichte[st.berichte.length - 1];
  assert.equal(b.woche, 1);
});

test("Ausbau: ein voller Flughafen bekommt 1 Gate und 2 Stellplätze, höchstens zweimal; die Draufsicht zeigt sie", () => {
  const st = neu();
  let ort = null;
  for (let d = 0; d < 250 && !ort; d++) { tage(st, 1); ort = Object.keys(st.flughaefen).find((s) => st.flughaefen[s].ausbau > 0); }
  assert.ok(ort, "in 250 Tagen wurde kein Flughafen ausgebaut");
  const k = L.STADT[ort].k, n = st.flughaefen[ort].ausbau;
  assert.equal(L.plaetzeGesamt(st, ort, "gate"), L.REGELN.plaetze[k].gate + n);
  assert.equal(L.plaetzeGesamt(st, ort, "vorfeld"), L.REGELN.plaetze[k].vorfeld + 2 * n);
  assert.ok(n <= L.REGELN.ausbauMax);
  assert.ok(L.platzListe(st, ort).gate.length >= L.REGELN.plaetze[k].gate + n);
});

test("Versteigerung: die Uhr steht, der Spieler bietet gegen Rivalen, der Sieger bekommt das Gate reserviert", () => {
  const { st } = mitLinie();
  const s = "frankfurt", k = 3;
  st.airlines[P].geld = 50e6; st.airlines.r1.geld = 50e6;
  L.flughafen(st, s).reserviert.push({ aid: "__auktion", art: "gate", bis: L.tagVon(st) + 2 });
  st.auktion = { stadt: s, art: "gate", stand: L.REGELN.auktionStart[k], fuehrer: null, schritt: L.REGELN.auktionSchritt[k], max: { r1: 2000000 }, teilnehmer: [P, "r1"], spieler: true, phase: "bereit", tag: L.tagVon(st) };
  const zeit = st.zeit;
  L.vorruecken(st, 1);
  assert.equal(st.zeit, zeit);
  assert.ok(L.auktionBieten(st));
  for (let n = 0; n < 50 && L.auktionKi(st); n++) assert.ok(L.auktionBieten(st));
  const geld = st.airlines[P].geld;
  const r = L.auktionEnde(st);
  assert.equal(r.sieger, P);
  assert.ok(r.preis >= 2000000);
  assert.equal(st.airlines[P].geld, geld - r.preis);
  assert.ok(L.flughafen(st, s).reserviert.some((x) => x.aid === P && x.art === "gate"));
  assert.equal(st.auktion, null);
});

// Florian, 2026-11-30: Mitbieten auch an Flughäfen, an denen man noch keine Linie hat.
function offeneVersteigerung() {
  const { st } = mitLinie();
  let x = null;
  for (let d = 0; d < 250 && !x; d++) { tage(st, 1); x = (st.ausschreibungen || [])[0]; }
  assert.ok(x, "in 250 Tagen keine Versteigerung an einem fremden Flughafen");
  return { st, x };
}
test("Versteigerung an einem fremden Flughafen: steht offen, die Uhr läuft weiter, man kann mitbieten und gewinnen", () => {
  const { st, x } = offeneVersteigerung();
  const s = x.stadt;
  assert.ok(!st.airlines[P].flotte.some((f) => f.linie && (f.linie.a === s || f.linie.b === s)));
  assert.equal(st.auktion, null);
  assert.ok(L.flughafen(st, s).reserviert.some((r) => r.aid === "__auktion"));
  const zeit = st.zeit;
  L.vorruecken(st, 0.25);
  assert.ok(st.zeit > zeit, "die Uhr darf nicht stehen");
  st.airlines[P].geld = 80e6;
  assert.ok(L.mitbieten(st, s));
  assert.equal(L.ausschreibung(st, s), null);
  assert.ok(st.auktion && st.auktion.spieler && st.auktion.teilnehmer.includes(P));
  const z2 = st.zeit;
  L.vorruecken(st, 1);
  assert.equal(st.zeit, z2, "während des Bietens steht die Uhr");
  assert.ok(L.auktionBieten(st));
  for (let n = 0; n < 200 && L.auktionKi(st); n++) assert.ok(L.auktionBieten(st));
  const r = L.auktionEnde(st);
  assert.equal(r.sieger, P);
  assert.ok(L.flughafen(st, s).reserviert.some((y) => y.aid === P && y.art === "gate"));
  assert.ok(!L.flughafen(st, s).reserviert.some((y) => y.aid === "__auktion"));
  assert.ok(L.frei(st, s, "gate", P) >= 1, "das gewonnene Gate ist für den Spieler frei");
});
test("Versteigerung an einem fremden Flughafen: ohne den Spieler entscheiden die Rivalen nach der Frist", () => {
  const { st, x } = offeneVersteigerung();
  tage(st, L.REGELN.auktionFrist + 1);
  assert.equal(L.ausschreibung(st, x.stadt), null);
  assert.ok(!L.flughafen(st, x.stadt).reserviert.some((r) => r.aid === "__auktion"));
  assert.ok(st.meldungen.some((m) => m.art === "versteigerung" && m.stadt === x.stadt) || L.frei(st, x.stadt, "gate") >= 0);
});

test("Ziele kommen nacheinander und bringen Belohnungen", () => {
  const st = neu();
  assert.equal(L.zielStand(st).id, "linie");
  L.linieAnlegen(st, P, L.angebote(st, "europa")[0].plan);
  const geld = st.airlines[P].geld;
  assert.equal(L.zielPruefen(st).id, "linie");
  assert.equal(st.airlines[P].geld, geld + L.REGELN.zielBelohnung.linie);
  assert.equal(L.zielStand(st).id, "zwei");
  // Ein Stand von vor den neuen Zielen: Das dritte alte Ziel (Drehkreuz) bleibt das nächste.
  const alt = L.klonen(st);
  delete alt.zielFassung; alt.ziel = 2;
  assert.equal(L.zielStand(L.laden(alt)).id, "drehkreuz");
});

test("Rangliste nach Firmenwert, auch je Kontinent", () => {
  const { st } = mitLinie();
  const r = L.rangliste(st);
  assert.equal(r.length, 26);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].wert >= r[i].wert);
  assert.ok(L.platz(st) > 5, "am Anfang ist man klein");
  assert.ok(L.rangliste(st, "europa").length < r.length);
});

test("Pleite in Stufen: Mahnung, letzte Chance, Ende. Ein Kredit hilft", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = -100000;
  tage(st, 1);
  assert.equal(st.pleite.stufe, 1);
  assert.ok(L.kreditAufnehmen(st, P, 500000));
  tage(st, 1);
  assert.equal(st.pleite.stufe, 0);
  for (let i = 0; i < 12 && !st.ende; i++) { p.geld = -5e6; tage(st, 1); }
  assert.equal(st.ende.grund, "pleite");
});


test("Speichern und Laden; alte Spielstände mit Slots werden nicht übernommen", () => {
  const { st } = mitLinie();
  tage(st, 3);
  const kopie = L.laden(JSON.stringify(st));
  assert.equal(kopie.airlines[P].geld, st.airlines[P].geld);
  tage(kopie, 2);
  assert.equal(L.laden(JSON.stringify({ version: 3, airlines: {} })), null);
  assert.equal(L.istAlterStand({ version: 3 }), true);
});

// ---------- Balance und Rivalen (2026-11-29) ----------
test("Langsamer Start: Das Startgeld reicht für genau ein kleines Flugzeug, und das zahlt sich erst nach Wochen zurück", () => {
  const st = neu();
  assert.ok(L.REGELN.startGeld >= L.TYPEN.libelle.preis && L.REGELN.startGeld < 2 * L.TYPEN.libelle.preis);
  for (const o of L.angebote(st, "europa")) {
    const tageBisBezahlt = L.TYPEN[o.plan.typ].preis / o.gewinn;
    assert.ok(tageBisBezahlt > 30 && tageBisBezahlt < 120, "bezahlt nach " + Math.round(tageBisBezahlt) + " Tagen");
  }
});

test("Am Anfang ist das Vorfeld besser: Mit kleinem Flugzeug lohnt sich das Gate nicht, mit großem und Business schon", () => {
  const st = neu();
  st.airlines[P].geld = 5e7;
  const o = L.angebote(st, "europa")[0].plan;
  const klein = (pa, pb) => L.vorschau(st, P, { ...o, pa, pb }).gewinn;
  assert.ok(klein("vorfeld", "vorfeld") > klein("gate", "gate"), "ATR: Vorfeld schlägt Gate");
  // Das gilt für fast alle Startangebote, auch mit dem Preis "Teurer". Ausnahme: Wo schon ein Rivale fliegt, holt das
  // Gate ihm Gäste weg.
  let alle = 0, vorfeld = 0;
  for (const k of Object.keys(L.KONTINENTE)) for (const x of L.angebote(st, k)) {
    const g = (pa, pb) => L.vorschau(st, P, { ...x.plan, pa, pb }).gewinn;
    alle++; if (g("vorfeld", "vorfeld") > g("gate", "gate")) vorfeld++;
  }
  assert.ok(vorfeld >= alle - 2, vorfeld + " von " + alle);
  const gross = (pa, pb) => L.vorschau(st, P, { a: "london", b: "singapur", typ: "b777", pa, pb, stufe: "abschoepfen" }).gewinn;
  assert.ok(gross("gate", "gate") > gross("vorfeld", "vorfeld"), "777: Gate schlägt Vorfeld");
});

test("Der Preis wirkt: teurer kostet Gäste, billiger bringt welche", () => {
  const st = neu();
  st.airlines[P].geld = 5e7;
  // Eine Strecke mit mehr Plätzen als Nachfrage, damit man die Wirkung sieht.
  const plan = { a: "nizza", b: "palma", typ: "a320", pa: "vorfeld", pb: "vorfeld" };
  const g = (stufe) => L.vorschau(st, P, { ...plan, stufe }).gaeste;
  assert.ok(g("angreifen") > g("normal") * 1.1);
  assert.ok(g("abschoepfen") < g("normal") * 0.9);
});

test("Keine Verwaltungskosten: eine große Flotte kostet am Tag nicht mehr als ihre Flugzeuge (Florian, 2026-11-30)", () => {
  const { st } = mitLinie();
  const a = st.airlines[P];
  const vorher = L.fixkosten(st, a);
  for (let i = 0; i < 40; i++) a.flotte.push({ id: "x" + i, typ: "libelle", linie: null });
  assert.equal(L.fixkosten(st, a), vorher);
  assert.equal(L.verwaltung, undefined);
});

test("Abwägen: die schnelle Rechnung der Rivalen stimmt mit der Vorschau überein und zählt eigene Verluste mit", () => {
  const { st, plan } = mitLinie();
  st.airlines[P].geld = 5e7;
  const neuPlan = { a: "mailand", b: "paris", typ: "a320", pa: "vorfeld", pb: "vorfeld", stufe: "normal" };
  assert.ok(Math.abs(L.wirkung(st, P, neuPlan).delta - L.vorschau(st, P, neuPlan).gewinn) < 1);
  // Ein zweites Flugzeug auf der eigenen Strecke bringt der Airline weniger, als seine Linie für sich zeigt.
  const zweit = { ...plan, typ: "falke" };
  assert.ok(L.wirkung(st, P, zweit).delta < L.vorschau(st, P, zweit).gewinn);
});

test("Rivalen: gleiches Startgeld auf allen Stufen, jeder hat einen Charakter, die Gründer halten nur eine Minderheit", () => {
  const leicht = neu({ gegner: "leicht" }), schwer = neu({ gegner: "schwer" });
  for (const R of L.RIVALEN) {
    assert.equal(leicht.airlines[R.id].geld, schwer.airlines[R.id].geld);
    assert.ok(L.CHARAKTER[R.art], R.name);
    assert.equal(L.charakter(leicht.airlines[R.id]), L.CHARAKTER[R.art]);
    const eigen = L.anteil(leicht, R.id, R.id);
    assert.ok(eigen >= 28 && eigen <= 42);
    assert.ok(L.kiPlanText(leicht, R.id).length > 5);
  }
  for (const art of Object.keys(L.CHARAKTER)) assert.ok(L.RIVALEN.some((r) => r.art === art), art + " kommt vor");
});

test("Rivalen merken sich, wenn du auf ihrer Strecke fliegst, und antworten auf Schwer", () => {
  const st = neu({ gegner: "schwer", seed: 11 });
  st.airlines[P].geld = 5e7;
  // Eine Strecke eines Rivalen suchen, der über den Preis kämpft.
  let ziel = null;
  for (const R of L.RIVALEN) {
    if (L.CHARAKTER[R.art].gross) continue;
    const f = st.airlines[R.id].flotte.find((x) => x.linie && L.frei(st, x.linie.a, "vorfeld", P) && L.frei(st, x.linie.b, "vorfeld", P));
    if (f) { ziel = { R, f }; break; }
  }
  assert.ok(ziel);
  const l = ziel.f.linie;
  assert.ok(L.linieAnlegen(st, P, { a: l.a, b: l.b, typ: "a320", pa: "vorfeld", pb: "vorfeld", stufe: "angreifen" }).ok);
  assert.equal(st.airlines[ziel.R.id].ki.aerger.length, 1);
  tage(st, 3);
  assert.ok(st.airlines[ziel.R.id].ki.aerger.length <= 1);
});




test("Börse: Kaufen und Verkaufen in kleinen Schritten bringt kein Geld", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = 5e8;
  const ziel = st.reihenfolge.find((aid) => aid !== P && st.airlines[aid].flotte.length >= 2);
  const vor = p.geld;
  for (let i = 0; i < 40; i++) assert.ok(L.aktienKaufen(st, P, ziel, 0.25).ok);
  for (let i = 0; i < 40; i++) assert.ok(L.aktienVerkaufen(st, P, ziel, 0.25).ok);
  const klein = p.geld - vor;
  assert.ok(klein < 0, "Schleife bringt " + klein);
  // Und in einem Stück kostet es dasselbe.
  const st2 = neu();
  st2.airlines[P].geld = 5e8;
  L.aktienKaufen(st2, P, ziel, 10); L.aktienVerkaufen(st2, P, ziel, 10);
  assert.ok(Math.abs((st2.airlines[P].geld - 5e8) - klein) < 5);
});

test("Rivalen gehen pleite, auch wenn der Spieler gut dasteht", () => {
  const st = neu();
  st.airlines[P].geld = 5e7;
  const r = st.airlines.r5;
  r.geld = -5e7; r.kredit = 0;
  tage(st, 12);
  assert.ok(!st.airlines.r5 || st.airlines.r5.weg, "r5 lebt noch");
});

test("Der Rat für ein Flugzeug wird mit mehr Geld nicht schlechter", () => {
  let vor = -Infinity;
  for (const geld of [2.2e6, 4e6, 9e6, 3e7]) {
    const st = neu();
    st.airlines[P].geld = geld;
    const r = L.rat(st, P, "frankfurt", "madrid");
    assert.ok(r, "kein Rat bei " + geld);
    assert.ok(r.v.gewinn >= vor - 1, geld + ": " + r.v.gewinn + " < " + vor);
    vor = r.v.gewinn;
  }
});

test("Sitze: Enge Bestuhlung geht nie über die Höchstzahl des Flugzeugs", () => {
  const st = neu();
  const a = st.airlines[P];
  L.grundsatzSetzen(st, P, "sitz", "eng");
  for (const typ of Object.keys(L.TYPEN)) {
    const k = L.kabineStandard(typ, a);
    assert.ok(L.sitzeVon(a, { typ, kabine: { first: 0, business: 0 } }).gesamt <= L.TYPEN[typ].max, typ);
    assert.ok(L.sitzeVon(a, { typ, kabine: k }).gesamt <= L.TYPEN[typ].max, typ);
  }
});


test("Bodenzeit: Große Flugzeuge stehen länger, und zwischen 2.500 und 4.000 km gibt es keinen Sprung", () => {
  const st = neu();
  const a = st.airlines[P];
  assert.ok(L.bodenzeit(a, "libelle") < L.bodenzeit(a, "a320"));
  assert.ok(L.bodenzeit(a, "a320") < L.bodenzeit(a, "albatros"));
  assert.ok(L.bodenzeit(a, "albatros") < L.bodenzeit(a, "a380"));
  assert.ok(L.takt(a, "a320", 800).rt > L.takt(a, "albatros", 800).rt);
  for (let km = 2400; km < 4100; km += 50) {
    const x = L.takt(a, "kranich", km).rt, y = L.takt(a, "kranich", km + 50).rt;
    assert.ok(y <= x * 1.02, km + " km: " + x + " -> " + y);
  }
});

test("Kontinent-Ziel: Der Heimatkontinent steht nach der ersten Linie fest", () => {
  const { st } = mitLinie();
  assert.equal(L.kontinentVonSpieler(st), "europa");
  st.airlines[P].geld = 1e9;
  let n = 0;
  for (const c of L.ALLE.filter((x) => x.r === "asien" && x.k === 1)) for (const d of L.ALLE.filter((x) => x.r === "asien" && x.k === 1)) {
    const plan = { a: c.id, b: d.id, typ: "libelle", pa: "vorfeld", pb: "vorfeld", stufe: "normal" };
    if (n < 4 && c.id < d.id && !L.pruefen(st, P, plan)) { L.linieAnlegen(st, P, plan); n++; }
  }
  assert.ok(n >= 3);
  assert.equal(L.kontinentVonSpieler(st), "europa");
});

test("Geld kommt bei jeder Landung, und der Tag bringt in Summe genau den Tagesgewinn", () => {
  const { st } = mitLinie();
  const p = st.airlines[P];
  const start = p.geld;
  const r = L.vorruecken(st, 0.5);
  assert.ok(r.landungen.length > 0, "keine Landung am halben Tag");
  assert.ok(p.geld > start, "Geld steigt schon vor dem Tagesende");
  // Kosten gehen sofort mit ab: je Flug bei der Landung (jede Landung bringt weniger als die Einnahmen eines Flugs),
  // feste Kosten (Miete, Gehälter, Zinsen) gleichmäßig über den Tag.
  const f = p.flotte[0], e = L.rechnung(st).linien[f.id];
  // (Landen zwei Flüge im selben Augenblick, kommen sie als ein Betrag.)
  const jeFlug = (e.gewinn + e.kosten.miete) / e.takt.fluege;
  for (const l of r.landungen) { const k = Math.round(l.betrag / jeFlug); assert.ok(k >= 1 && l.betrag < k * e.einnahmen / e.takt.fluege - 1 && Math.abs(l.betrag - k * jeFlug) < 1); }
  const fest = (L.fixkosten(st, p) + e.kosten.miete) * 0.5;
  assert.ok(fest > 0);
  assert.ok(Math.abs(p.geld - start - r.landungen.reduce((x, l) => x + l.betrag, 0) + fest) < 1);
  // Am Tagesende bleibt nur ein kleiner Rest auszugleichen, kein großer Abzug mehr.
  L.vorruecken(st, 0.4999);
  const kurzVor = p.geld;
  const ab = L.vorruecken(st, 0.0001);
  assert.equal(ab.length, 1);
  const rest = p.geld - kurzVor - (ab[0].ziel ? ab[0].ziel.belohnung : 0);
  assert.ok(Math.abs(rest) < 0.35 * e.einnahmen / e.takt.fluege + 1, "Rest am Tagesende: " + Math.round(rest));
  const belohnung = ab[0].ziel ? ab[0].ziel.belohnung : 0;
  assert.ok(Math.abs(p.geld - start - belohnung - ab[0].spieler.gewinn) < 1, "Tag in Summe: " + (p.geld - start) + " statt " + ab[0].spieler.gewinn);
  // Für Rivalen genauso.
  const riv = st.reihenfolge.find((aid) => aid !== P && st.airlines[aid].flotte.some((f) => f.linie));
  const g0 = st.airlines[riv].geld;
  L.vorruecken(st, 0.5);
  assert.ok(st.airlines[riv].geld > g0);
});

test("Farben der Strecken: Am Start ist in Europa nur ein Teil grün", () => {
  const st = neu();
  const n = { gruen: 0, gelb: 0, rot: 0 };
  let m = 0;
  for (const c of L.ALLE.filter((x) => x.r === "europa")) {
    const r = L.rat(st, P, "stuttgart", c.id);
    if (!r) continue;
    n[L.streckenFarbe(r.v.gewinn, r.plan.typ)]++; m++;
  }
  assert.ok(n.gruen / m < 0.5 && n.gruen > 0, JSON.stringify(n));
  assert.ok(n.gelb / m > 0.2 && n.rot > 0, JSON.stringify(n));
});

test("ATR und Dash 8: Die ATR gewinnt auf kurzen, dünnen Strecken, die Dash 8 auf längeren, keins ist überall das beste", () => {
  const st = neu();
  st.airlines[P].geld = 5e6;
  const tage = (a, b, typ) => Math.min(...Object.keys(L.STUFEN).map((stufe) => L.streckenTage(L.wirkung(st, P, { a, b, typ, pa: "vorfeld", pb: "vorfeld", stufe }).delta, typ)));
  const orte = L.ALLE.filter((c) => c.r === "europa");
  const n = { kurz: [0, 0], lang: [0, 0] };
  for (const x of orte) for (const y of orte) {
    const km = L.entfernung(x.id, y.id);
    if (x.id >= y.id || km < 250 || km > 1450) continue;
    const A = tage(x.id, y.id, "libelle"), D = tage(x.id, y.id, "dash8");
    if (!isFinite(A) && !isFinite(D)) continue;
    const nachfrage = L.grundNachfrage(st, x.id, y.id, L.tagVon(st));
    const gruppe = km < 800 && L.summe(nachfrage) < 228 ? "kurz" : km > 1000 && L.summe(nachfrage) > 228 ? "lang" : null;
    if (gruppe) n[gruppe][D < A ? 1 : 0]++;
  }
  assert.ok(n.kurz[0] > 3 * n.kurz[1], "kurz und dünn: ATR " + n.kurz);
  // Seit der Neuabstimmung der Preise (2026-11-30) liegen beide auf langen, vollen Strecken etwa gleichauf.
  assert.ok(n.lang[1] > 0.6 * n.lang[0], "lang und voll: Dash " + n.lang);
});

test("Kreis auf der Karte hat dieselbe Farbe wie das Linien-Fenster danach", () => {
  for (const [von, geld] of [["frankfurt", 0], ["rom", 2e7]]) {
    const st = neu({ seed: 7 });
    if (geld) st.airlines[P].geld = geld;
    let n = 0, gleich = 0;
    for (const c of L.ALLE) {
      if (c.id === von) continue;
      const z = L.zielBewertung(st, P, von, c.id, null);
      if (z.farbe === "grau") continue;
      const r = L.rat(st, P, von, c.id, null);
      n++; if (r && L.streckenFarbe(r.v.gewinn, r.plan.typ) === z.farbe) gleich++;
    }
    assert.ok(n > 20 && gleich / n > 0.95, `${von}: ${gleich} von ${n} gleich`);
  }
  // London ab Frankfurt war früher rot (gerechnet mit der ATR 72), obwohl die Linie mit dem empfohlenen Flugzeug lohnt.
  // Mit Geld für ein Mittelstreckenflugzeug ist sie nicht rot. Mit dem Startgeld reicht es nur für eine Dash 8, die dort
  // kaum etwas abwirft (zwei Weltdrehkreuze, hohe Gebühren): Dann ist Rot richtig.
  const st = neu({ seed: 7 });
  st.airlines[P].geld = 4e6;
  assert.notEqual(L.zielBewertung(st, P, "frankfurt", "london", null).farbe, "rot");
  // Zu wenig Geld für jedes passende Flugzeug: grau mit Grund.
  st.airlines[P].geld = 100000;
  assert.deepEqual([L.zielBewertung(st, P, "frankfurt", "london", null).farbe, L.zielBewertung(st, P, "frankfurt", "london", null).grund], ["grau", "geld"]);
});

test("Gründe: höchstens drei, passend zur Farbe, kurze Strecke nennt den Zug", () => {
  const st = neu({ seed: 7 });
  const plan = (b, typ) => ({ a: "frankfurt", b, typ, fid: null, pa: "vorfeld", pb: "vorfeld", stufe: "normal" });
  const kurz = L.gruende(st, P, plan("stuttgart", "libelle"));
  assert.ok(kurz.length >= 1 && kurz.length <= 3);
  assert.ok(kurz.some((g) => g.art === "zug" && !g.gut));
  assert.ok(!kurz[0].gut, "Verlustlinie: zuerst ein schlechter Grund");
  const r = L.ALLE.map((c) => c.id !== "frankfurt" && L.rat(st, P, "frankfurt", c.id, null)).find((x) => x && L.streckenFarbe(x.v.gewinn, x.plan.typ) === "gruen");
  const gut = L.gruende(st, P, r.plan, r.v);
  assert.ok(gut[0].gut, "lohnende Linie: zuerst ein guter Grund");
  for (const g of [...kurz, ...gut]) assert.ok(g.text.length <= 15 && g.warum.length > 20, g.text);
});

test("Gate oder Vorfeld: Das Gate bringt kaum mehr Gäste, große Flugzeuge stehen am Vorfeld länger", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = 1e9;
  const v = (a, b, typ, platz) => L.vorschau(st, P, { a, b, typ, pa: platz, pb: platz, stufe: "normal" });
  // Propeller: am Vorfeld keine Zeit verloren, gleich viele Flüge, fast gleich viele Gäste.
  const o = L.angebote(st, "europa")[0].plan;
  const kv = v(o.a, o.b, "libelle", "vorfeld"), kg = v(o.a, o.b, "libelle", "gate");
  assert.equal(L.vorfeldZeit("libelle"), 0);
  assert.equal(kv.fluege, kg.fluege);
  assert.ok(kg.gaeste <= kv.gaeste * 1.05, "ATR: " + kv.gaeste + " -> " + kg.gaeste);
  assert.ok(kv.gewinn > kg.gewinn);
  // Mittelstrecke: am Vorfeld weniger Flüge (Bus), am Gate nie mehr als etwa ein Sechstel mehr Gäste.
  const mv = v("frankfurt", "madrid", "a320", "vorfeld"), mg = v("frankfurt", "madrid", "a320", "gate");
  assert.ok(mg.fluege > mv.fluege && mg.fluege < mv.fluege * 1.16);
  assert.ok(mg.gaeste < mv.gaeste * 1.16, "A320: " + mv.gaeste + " -> " + mg.gaeste);
  // Je größer das Flugzeug, desto länger dauert der Bus.
  assert.ok(L.vorfeldZeit("falke") < L.vorfeldZeit("a320") && L.vorfeldZeit("a320") < L.vorfeldZeit("albatros") && L.vorfeldZeit("albatros") < L.vorfeldZeit("a380"));
  assert.ok(L.bodenzeit(p, "a320", 2) > L.bodenzeit(p, "a320", 0));
});

test("Umsteiger: Am eigenen Drehkreuz füllen Zubringer die Langstrecke, ohne Drehkreuz nicht", () => {
  const plan = { a: "frankfurt", b: "bangalore", typ: "a350", pa: "gate", pb: "gate", stufe: "normal" };
  const bau = (hub, zubringer) => {
    const st = neu();
    st.airlines[P].geld = 1e9;
    if (hub) L.flughafen(st, "frankfurt").drehkreuz = P;
    L.flughafen(st, "frankfurt").ausbau = 6;
    for (const b of zubringer) assert.ok(L.linieAnlegen(st, P, { a: "frankfurt", b, typ: "falke", pa: "vorfeld", pb: "vorfeld", stufe: "normal" }).ok, b);
    st.airlines[P].geld = 1e9;
    return st;
  };
  const ziele = ["madrid", "rom", "stockholm", "lissabon", "athen", "wien", "warschau", "dublin"];
  const ohne = L.vorschau(bau(false, ziele), P, plan);
  const leer = L.vorschau(bau(true, []), P, plan);
  const wenig = L.vorschau(bau(true, ziele.slice(0, 3)), P, plan);
  const viel = L.vorschau(bau(true, ziele), P, plan);
  // Ohne Drehkreuz und ohne Zubringer gibt es keine Umsteiger.
  assert.equal(ohne.umsteiger, 0);
  assert.equal(leer.umsteiger, 0);
  // Jeder Zubringer bringt mehr Umsteiger und mehr Gewinn.
  assert.ok(wenig.umsteiger > 0 && viel.umsteiger > wenig.umsteiger, wenig.umsteiger + " -> " + viel.umsteiger);
  assert.ok(viel.gewinn > wenig.gewinn && wenig.gewinn > leer.gewinn);
  assert.ok(viel.umsteiger <= viel.gaeste);
  // Die Vorschau sagt, woher sie kommen.
  assert.ok(Object.keys(viel.umVon).length >= 3);
  const st = bau(true, ziele);
  // Der Grund steht im Linien-Fenster.
  assert.ok(L.gruende(st, P, plan).some((g) => g.art === "umsteiger" && g.gut));
});

test("Umsteiger: brauchen Platz auf beiden Flügen, zählen nicht doppelt, ein Direktflug nimmt sie weg", () => {
  const bau = (typ, direkt) => {
    const st = neu();
    st.airlines[P].geld = 1e9;
    L.flughafen(st, "frankfurt").drehkreuz = P;
    L.flughafen(st, "frankfurt").ausbau = 6;
    assert.ok(L.linieAnlegen(st, P, { a: "frankfurt", b: "dublin", typ, pa: "vorfeld", pb: "vorfeld", stufe: "normal" }).ok);
    assert.ok(L.linieAnlegen(st, P, { a: "frankfurt", b: "bangalore", typ: "a350", pa: "gate", pb: "gate", stufe: "normal" }).ok);
    if (direkt) { st.airlines[P].geld = 1e9; assert.ok(L.linieAnlegen(st, P, { a: "dublin", b: "bangalore", typ: "a350", pa: "gate", pb: "gate", stufe: "normal" }).ok); }
    const rg = L.rechnung(st), es = Object.values(rg.linien).filter((e) => e.aid === P);
    return { kurz: es.find((e) => e.b === "dublin" || e.a === "dublin" && e.km < 3000), lang: es.find((e) => (e.a === "frankfurt" || e.b === "frankfurt") && e.km > 5000) };
  };
  const gross = bau("a320");
  // Wer in Dublin einsteigt und nach Bangalore will, sitzt in beiden Flugzeugen: gleich viele Umsteiger auf beiden.
  assert.ok(gross.kurz.umsteiger > 20, "Umsteiger " + gross.kurz.umsteiger);
  assert.ok(Math.abs(gross.kurz.umsteiger - gross.lang.umsteiger) < 1);
  assert.ok(gross.kurz.umVon.bangalore > 0 && gross.lang.umVon.dublin > 0);
  assert.ok(gross.kurz.gaeste <= 2 * gross.kurz.kap + 1e-6 && gross.lang.gaeste <= 2 * gross.lang.kap + 1e-6);
  // Ist der Zubringer klein und voll, kommen auch auf der Langstrecke weniger Umsteiger an.
  const klein = bau("libelle");
  assert.ok(klein.lang.umsteiger < gross.lang.umsteiger * 0.7, klein.lang.umsteiger + " gegen " + gross.lang.umsteiger);
  // Mit einem Direktflug Dublin–Bangalore steigen viel weniger um.
  const direkt = bau("a320", true);
  assert.ok(direkt.lang.umsteiger < gross.lang.umsteiger * 0.5, direkt.lang.umsteiger + " gegen " + gross.lang.umsteiger);
});

test("Umsteiger: Zwei Drehkreuze teilen sich dieselben Reisenden", () => {
  const st = neu();
  const R = Object.keys(st.airlines).find((x) => x !== P);
  const bau = (aid, hub) => {
    st.airlines[aid].geld = 1e9;
    L.flughafen(st, hub).drehkreuz = aid; L.flughafen(st, hub).ausbau = 6;
    for (const b of ["lissabon", "bangalore"]) { st.airlines[aid].geld = 1e9; assert.ok(L.linieAnlegen(st, aid, { a: hub, b, typ: "a350", pa: "gate", pb: "gate", stufe: "normal" }).ok, hub + " " + b); }
  };
  bau(P, "frankfurt");
  const allein = Object.values(L.rechnung(st).linien).find((e) => e.aid === P && e.km > 5000).umVon.lissabon;
  bau(R, "muenchen");
  const geteilt = Object.values(L.rechnung(st).linien).find((e) => e.aid === P && e.km > 5000).umVon.lissabon;
  assert.ok(allein > 5 && geteilt < allein * 0.75, allein + " -> " + geteilt);
});

test("Flugzeug tauschen: Das alte wird angerechnet, Linie und Plätze bleiben", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = 1e9;
  const r = L.linieAnlegen(st, P, { a: "frankfurt", b: "madrid", typ: "falke", pa: "vorfeld", pb: "gate", stufe: "abschoepfen" });
  assert.ok(r.ok);
  const f = L.flugzeugVon(p, r.fid);
  // Zu weit oder zu groß geht nicht, derselbe Typ auch nicht.
  assert.equal(L.tauschGrund(st, P, f.id, "falke"), "gleich");
  assert.equal(L.tauschGrund(st, P, f.id, "libelle"), null);
  const weit = L.linieAnlegen(st, P, { a: "frankfurt", b: "newyork", typ: "albatros", pa: "gate", pb: "gate", stufe: "normal" });
  assert.equal(L.tauschGrund(st, P, weit.fid, "libelle"), "reichweite");
  // Zu wenig Geld: Es zählt der Preis abzüglich des alten Flugzeugs.
  const preis = L.tauschPreis(f, "a320");
  assert.equal(preis, L.TYPEN.a320.preis - L.verkaufWert(f));
  p.geld = preis - 1;
  assert.equal(L.tauschGrund(st, P, f.id, "a320"), "geld");
  assert.equal(L.flugzeugTauschen(st, P, f.id, "a320").ok, false);
  // Mit genug Geld: Typ gewechselt, Geld abgezogen, Linie unverändert, Vorschau stimmt mit dem Ergebnis überein.
  p.geld = preis + 1000;
  const v = L.tauschVorschau(st, P, f.id, "a320");
  assert.equal(v.grund, null);
  const n = p.flotte.length;
  assert.ok(L.flugzeugTauschen(st, P, f.id, "a320").ok);
  assert.equal(p.geld, 1000);
  assert.equal(p.flotte.length, n);
  assert.equal(f.typ, "a320");
  assert.deepEqual([f.linie.a, f.linie.b, f.linie.pa, f.linie.pb, f.linie.stufe], ["frankfurt", "madrid", "vorfeld", "gate", "abschoepfen"]);
  assert.ok(Math.abs(L.rechnung(st).linien[f.id].gewinn - v.gewinn) < 1, "Vorschau " + v.gewinn + ", danach " + L.rechnung(st).linien[f.id].gewinn);
  // Kleiner tauschen bringt Geld zurück.
  assert.ok(L.tauschPreis(f, "libelle") < 0);
});

test("Angebot an Aktionäre: Ist die Börse leer, geben andere mit Aufschlag ab, dem Spieler nimmt niemand etwas", () => {
  const st = neu();
  const p = st.airlines[P];
  const [z, r] = st.reihenfolge.filter((x) => x !== P);
  // Die Airline z gehört zu 40 % sich selbst, zu 40 % dem Rivalen r, 20 % liegen an der Börse.
  st.aktien[z].halter = { [z]: 40, [r]: 40, boerse: 20 };
  st.airlines[r].anteile = { [z]: 40 };
  p.geld = 1e9;
  assert.equal(L.aktienKaufbar(st, P, z), 100);
  const k = L.kurs(st, z);
  // Erst die Börse, dann der günstigste Aktionär. Die Airline selbst verlangt 50 %, wer viel hält 60 %.
  const kk = L.kaufKosten(st, P, z, 30);
  assert.equal(kk.vonBoerse, 20);
  assert.deepEqual(kk.teile.map((t) => [t.wer, t.pct, t.aufschlag]), [[z, 10, L.REGELN.angebotEigen]]);
  assert.ok(Math.abs(kk.kosten - (L.kaufPreis(st, z, 20) + k * 10 * 1.5)) < 1);
  assert.equal(L.aktienQuellen(st, P, z).find((q) => q.wer === r).aufschlag, L.REGELN.angebotGross);
  // Der Kauf zahlt die Aktionäre aus.
  const geldZ = st.airlines[z].geld;
  const kauf = L.aktienKaufen(st, P, z, 30);
  assert.ok(kauf.ok);
  assert.equal(L.anteil(st, P, z), 30);
  assert.equal(L.anteil(st, z, z), 30);
  assert.ok(Math.abs(st.airlines[z].geld - geldZ - k * 10 * 1.5) < 1);
  // Mit 51 % gehört die Airline dem Spieler, auch wenn die Börse leer war.
  assert.ok(L.aktienKaufen(st, P, z, 21).ok);
  assert.ok(st.airlines[z].weg);
  // Anteile des Spielers gibt niemand für ihn ab, und an seiner Airline kaufen Rivalen nur über die Börse.
  const z2 = st.reihenfolge.find((x) => x !== P && !st.airlines[x].weg && x !== r);
  st.aktien[z2].halter = { [z2]: 50, [P]: 50 };
  assert.equal(L.aktienKaufbar(st, r, z2), 50);
  assert.ok(!L.aktienQuellen(st, r, z2).some((q) => q.wer === P));
  st.aktien[P].halter = { [P]: 60, [z2]: 30, boerse: 10 };
  assert.equal(L.aktienKaufbar(st, r, P), 10);
});

// ---------- Schritt 1 (2026-11-30): Gäste, Preise, Rivalen folgen dem Geld ----------
test("Vier Arten von Gästen: jede Strecke hat ihre Mischung, Ferienziele haben mehr Familien", () => {
  const st = neu();
  const stadt = L.grundNachfrage(st, "frankfurt", "zuerich", 1), sonne = L.grundNachfrage(st, "hamburg", "palma", 1);
  for (const n of [stadt, sonne]) for (const g of L.GAESTE) assert.ok(n[g] > 0, g);
  const anteil = (n, g) => n[g] / L.summe(n);
  assert.ok(anteil(stadt, "geschaeft") > anteil(sonne, "geschaeft") + 0.1);
  assert.ok(anteil(sonne, "familie") > anteil(stadt, "familie") + 0.1);
  // Die Stadt bestimmt, wer reist (Florian): nach Palma fast nur Urlauber, zwischen London und Frankfurt viel Geschäft.
  const palma = L.grundNachfrage(st, "london", "palma", 1), lf = L.grundNachfrage(st, "london", "frankfurt", 1);
  assert.ok(anteil(palma, "geschaeft") < 0.15 && anteil(palma, "spar") + anteil(palma, "familie") > 0.75);
  assert.ok(anteil(lf, "geschaeft") > 0.42);
  assert.equal(L.stadtArt("palma"), "Urlaubsziel");
  assert.equal(L.stadtArt("frankfurt"), "Geschäftsstadt");
});

test("Volles Flugzeug: Alle Gruppen bekommen im selben Verhältnis weniger Plätze, niemand hat Vorrang", () => {
  const st = neu();
  st.airlines[P].geld = 1e8;
  for (const aid of st.reihenfolge) if (aid !== P) st.airlines[aid].flotte = [];
  L.geaendert(st);
  // Ein kleines Flugzeug auf einer dicken Strecke: viel mehr Reisende als Sitze.
  const klein = L.vorschau(st, P, { a: "london", b: "madrid", typ: "falke", pa: "vorfeld", pb: "vorfeld", stufe: "normal" });
  const gross = L.vorschau(st, P, { a: "london", b: "madrid", typ: "b777", pa: "vorfeld", pb: "vorfeld", stufe: "normal" });
  assert.ok(klein.auslastung > 0.97 && gross.auslastung < 0.95);
  const r1 = L.linieAnlegen(st, P, { a: "london", b: "madrid", typ: "falke", pa: "vorfeld", pb: "vorfeld", stufe: "normal" });
  const e = L.rechnung(st).linien[r1.fid], n = L.grundNachfrage(st, "london", "madrid", L.tagVon(st));
  const quote = L.GAESTE.map((g) => e.pax[g] / n[g]);
  assert.ok(Math.max(...quote) / Math.min(...quote) < 1.35, "Quoten " + quote.map((x) => x.toFixed(2)));
  assert.ok(Math.abs(L.summe(e.pax) - e.klassen.eco - e.klassen.business - e.klassen.first) < e.kap * 0.05);
});

test("Preisstufe wirkt je Gruppe: Teurer vertreibt Sparfüchse, Genießer bleiben; auf halb leeren Linien lohnt Teurer nicht", () => {
  const st = neu();
  st.airlines[P].geld = 1e8;
  for (const aid of st.reihenfolge) if (aid !== P) st.airlines[aid].flotte = [];
  L.geaendert(st);
  const mit = (stufe, typ, a, b) => { const k = L.klonen(st); const r = L.linieAnlegen(k, P, { a, b, typ, pa: "vorfeld", pb: "vorfeld", stufe }); return L.rechnung(k).linien[r.fid]; };
  const n = mit("normal", "b777", "london", "madrid"), t = mit("abschoepfen", "b777", "london", "madrid");
  assert.ok(t.pax.spar < n.pax.spar * 0.3 && t.pax.geniesser > n.pax.geniesser * 0.85);
  assert.ok(t.gewinn < n.gewinn, "halb leer: Teurer bringt weniger");
  // Kleines Flugzeug, viel mehr Reisende als Sitze: Dort bringt Teurer mehr.
  assert.ok(mit("abschoepfen", "libelle", "london", "rom").gewinn > mit("normal", "libelle", "london", "rom").gewinn);
});

test("Rivalen folgen dem Geld: Einstieg wird drei Tage vorher angekündigt, Plätze sind vorgemerkt, und er kann abgesagt werden", () => {
  const st = neu({ gegner: "schwer" });
  st.airlines[P].geld = 1e8;
  for (const aid of st.reihenfolge) if (aid !== P) st.airlines[aid].flotte = [];
  L.geaendert(st);
  const r = L.linieAnlegen(st, P, { a: "london", b: "rom", typ: "libelle", pa: "vorfeld", pb: "vorfeld", stufe: "abschoepfen" });
  assert.ok(r.ok);
  const aid = st.reihenfolge.find((x) => x !== P), a = st.airlines[aid];
  a.geld = 2e7;
  const chancen = L.kiChancen(st, aid, a.geld);
  assert.ok(chancen.length > 0, "volle, teure Strecke ist eine Chance");
  const c = chancen[0];
  assert.equal(L.paar(c.plan.a, c.plan.b), L.paar("london", "rom"));
  assert.ok(c.delta >= L.REGELN.einstiegGewinn && c.preis / c.delta <= L.REGELN.einstiegTage);
  const tag = L.tagVon(st), freiVorher = L.frei(st, c.plan.a, c.plan.pa, P);
  L.kiEinstiegPlanen(st, aid, c.plan, tag);
  assert.equal(L.einstiegeAuf(st, "rom", "london").length, 1);
  assert.equal(L.einstiegeAuf(st, "rom", "london")[0].ab, tag + L.REGELN.einstiegVorlauf);
  assert.equal(L.frei(st, c.plan.a, c.plan.pa, P), freiVorher - 1, "Platz ist vorgemerkt");
  assert.ok(st.meldungen.some((m) => m.art === "einstieg" && m.aid === aid));
  assert.equal(a.flotte.length, 0, "noch kein Flugzeug gekauft");
  // Vor dem Tag passiert nichts.
  L.kiEinstiegAusfuehren(st, aid, tag + 1);
  assert.equal(a.flotte.length, 0);
  // Variante 1: Niemand reagiert, der Rivale kommt.
  const k1 = L.klonen(st);
  assert.equal(L.kiEinstiegAusfuehren(k1, aid, tag + L.REGELN.einstiegVorlauf), true);
  assert.equal(k1.airlines[aid].flotte.length, 1);
  assert.equal(L.frei(k1, c.plan.a, c.plan.pa, P), freiVorher - 1, "Vormerkung ist jetzt der belegte Platz");
  // Variante 2: Der Spieler stellt viele Plätze dazu und senkt den Preis. Dann lohnt es sich nicht mehr.
  const k2 = L.klonen(st);
  L.preisStufe(k2, P, r.fid, "angreifen");
  for (const art of ["vorfeld", "gate", "gate"]) assert.ok(L.linieAnlegen(k2, P, { a: "london", b: "rom", typ: "kranich", pa: art, pb: art, stufe: "angreifen" }).ok);
  assert.equal(L.kiEinstiegAusfuehren(k2, aid, tag + L.REGELN.einstiegVorlauf), false);
  assert.equal(k2.airlines[aid].flotte.length, 0);
  assert.equal(L.einstiegeAuf(k2, "london", "rom").length, 0);
  assert.ok(k2.meldungen.some((m) => m.art === "einstieg" && /doch nicht/.test(m.text)));
});

test("Überschuss der Rivalen geht an alle Anteilseigner nach ihrem Anteil, nichts verschwindet in einer Rücklage", () => {
  const st = neu();
  const aid = st.reihenfolge.find((x) => x !== P), a = st.airlines[aid], p = st.airlines[P];
  p.geld = 5e7;
  assert.ok(L.aktienKaufen(st, P, aid, 10).ok);
  const mein = L.anteil(st, P, aid), vorher = p.geld, kasse = a.geld;
  L.sonderDividende(st, aid, 1000000);
  assert.ok(Math.abs(p.geld - vorher - 1000000 * mein / 100) < 1);
  assert.ok(Math.abs(a.geld - kasse + 1000000) < 1);
  assert.equal(a.ruecklage, undefined);
});

test("First in Schritten von einem Prozentpunkt", () => {
  const { st } = mitLinie();
  const p = st.airlines[P];
  p.geld = 1e8;
  const r = L.linieAnlegen(st, P, { a: "london", b: "newyork", typ: "albatros", pa: "vorfeld", pb: "vorfeld", stufe: "normal" });
  assert.ok(r.ok);
  assert.ok(L.kabineSetzen(st, P, r.fid, 0.2, 0.03));
  const s = L.sitzeVon(p, L.flugzeugVon(p, r.fid));
  assert.ok(Math.abs(L.flugzeugVon(p, r.fid).kabine.first - 0.03) < 1e-9);
  assert.equal(s.first,L.TYPEN.albatros.sitze * 0.03 / L.KABINENDIENST.first.flaeche[p.dienst.first.sitz]);
});

test("Schätzung: Neue Strecken kennt man nur ungefähr, ein Analyst schätzt genauer, die echte Zahl liegt in der Spanne", () => {
  L.REGELN.schaetzFehler = SCHAETZ;
  try {
    const st = neu();
    const p = st.airlines[P];
    p.geld = 1e8;
    const plaene = L.ALLE.filter((c) => c.id !== "frankfurt" && L.kannStrecke("falke", "frankfurt", c.id)).slice(0, 25)
      .map((c) => ({ a: "frankfurt", b: c.id, typ: "falke", pa: "vorfeld", pb: "vorfeld", stufe: "normal" })).filter((pl) => !L.pruefen(st, P, pl));
    const echt = plaene.map((pl) => L.wirkung(st, P, pl).delta);       // wirkung rechnet ohne Schätzfehler
    const fehler = (sterne) => {
      p.assistenten = { analyst: sterne }; L.geaendert(st);
      let summe = 0;
      plaene.forEach((pl, i) => {
        const v = L.vorschau(st, P, pl, true);
        assert.ok(v.geschaetzt);
        assert.ok(v.spanne[0] <= echt[i] + 1 && echt[i] - 1 <= v.spanne[1], pl.b + ": " + v.spanne + " echt " + echt[i]);
        assert.ok(v.spanne[0] <= v.gewinn && v.gewinn <= v.spanne[1]);
        // Zweimal nachsehen ändert nichts.
        assert.equal(L.vorschau(st, P, pl).gewinn, v.gewinn);
        summe += Math.abs(v.gewinn - echt[i]);
      });
      return summe / plaene.length;
    };
    const ohne = fehler(0), eins = fehler(1), drei = fehler(3);
    assert.ok(ohne > 500, "ohne Analyst liegt die Schätzung daneben: " + ohne);
    assert.ok(eins < ohne && drei < eins * 0.5, ohne + " > " + eins + " > " + drei);
    // Fliegt man die Strecke, gibt es nichts mehr zu schätzen.
    p.assistenten = {};
    const r = L.linieAnlegen(st, P, plaene[0]);
    assert.ok(r.ok);
    assert.equal(L.sichtFuer(st, P, plaene[0].a, plaene[0].b), null);
    // Rivalen betrifft das nicht.
    assert.equal(L.sichtFuer(st, st.reihenfolge.find((x) => x !== P), "frankfurt", "rom"), null);
  } finally { L.REGELN.schaetzFehler = { 0: 0, 1: 0, 2: 0, 3: 0 }; }
});

test("Analyst schlägt die Sitzklassen vor, ohne Analyst bleibt es beim Standard", () => {
  const st = neu();
  const p = st.airlines[P];
  p.geld = 1e9;
  const ohne = L.rat(st, P, "london", "newyork", { typ: "a350" });
  assert.equal(ohne.plan.kabine, undefined);
  p.assistenten = { analyst: 2 }; L.geaendert(st);
  const mit = L.rat(st, P, "london", "newyork", { typ: "a350" });
  assert.ok(mit.plan.kabine, "Vorschlag für London–New York");
  const g = L.kabineGrenzen("a350");
  assert.ok(mit.plan.kabine.business <= g.business + 1e-9 && mit.plan.kabine.first <= g.first + 1e-9);
  assert.ok(mit.v.gewinn > L.vorschau(st, P, { ...mit.plan, kabine: undefined }).gewinn);
});

test("Börse: Aktien gibt es erst mit dem ersten Drehkreuz, für Spieler und Rivalen", () => {
  L.REGELN.boerseAbDrehkreuz = true;
  try {
    const st = neu();
    const r = st.reihenfolge.find((x) => x !== P), z = st.reihenfolge.find((x) => x !== P && x !== r);
    st.airlines[P].geld = 1e9; st.airlines[r].geld = 1e9;
    // Ohne Drehkreuz: nichts zu kaufen, auch nicht die eigenen Anteile.
    assert.equal(L.boerseOffen(st, P), false);
    assert.equal(L.aktienKaufbar(st, P, z), 0);
    assert.deepEqual([L.aktienKaufen(st, P, z, 5).ok, L.aktienKaufen(st, P, z, 5).grund], [false, "drehkreuz"]);
    assert.equal(L.aktienKaufen(st, P, P, 5).ok, false);
    assert.equal(L.aktienKaufen(st, r, z, 5).ok, false);
    // Ein Rivale mit Drehkreuz darf kaufen, aber nicht beim Spieler, solange der sich nicht wehren kann.
    L.flughafen(st, "paris").drehkreuz = r;
    assert.ok(L.aktienKaufen(st, r, z, 5).ok);
    assert.deepEqual([L.aktienKaufen(st, r, P, 5).ok, L.aktienKaufen(st, r, P, 5).grund], [false, "drehkreuz"]);
    // Mit dem eigenen Drehkreuz öffnet die Börse in beide Richtungen.
    L.flughafen(st, "frankfurt").drehkreuz = P;
    assert.equal(L.boerseOffen(st, P), true);
    assert.ok(L.aktienKaufen(st, P, z, 5).ok);
    assert.ok(L.aktienVerkaufen(st, P, P, 20).ok);
    assert.ok(L.aktienKaufen(st, r, P, 5).ok);
    // Alter Spielstand: Hält schon ein Rivale Anteile am Spieler, darf der Spieler auch ohne Drehkreuz zurückkaufen.
    const alt = neu();
    alt.airlines[P].geld = 1e9;
    alt.aktien[P].halter = { [P]: 70, boerse: 10, r1: 20 };
    assert.equal(L.boerseOffen(alt, P), true);
    assert.ok(L.aktienKaufen(alt, P, P, 5).ok);
  } finally { L.REGELN.boerseAbDrehkreuz = false; }
});


test("Gäste nach Streckenlänge: kurz vor allem Geschäftsreisende, lang mehr Genießer, Ferienziele über die Masse", () => {
  const st = neu();
  const anteil = (a, b) => { const n = L.grundNachfrage(st, a, b, 30), s = L.summe(n); return { n, s, spar: n.spar / s, familie: n.familie / s, geschaeft: n.geschaeft / s, geniesser: n.geniesser / s }; };
  const kurz = anteil("frankfurt", "amsterdam"), mittel = anteil("frankfurt", "istanbul"), lang = anteil("frankfurt", "newyork"), palma = anteil("frankfurt", "palma");
  assert.ok(kurz.geschaeft > 0.55, "kurze Strecke zwischen Geschäftsstädten: über die Hälfte Geschäftsreisende");
  assert.ok(kurz.geschaeft > mittel.geschaeft + 0.15 && kurz.spar + kurz.familie < 0.3);
  assert.ok(lang.geniesser > mittel.geniesser + 0.05 && lang.spar < mittel.spar && lang.familie < mittel.familie, "lang: mehr Genießer, weniger Sparfüchse und Familien");
  assert.ok(palma.spar + palma.familie > 0.75 && palma.geschaeft < 0.15, "Ferienziel: fast nur Urlauber");
  // Die Masse: Ohne den Zuschlag flögen deutlich weniger nach Palma.
  const M = L.REGELN.mischung, alt = M.urlaubMasse;
  M.urlaubMasse = 1;
  const ohne = L.summe(L.grundNachfrage(st, "frankfurt", "palma", 30));
  M.urlaubMasse = alt;
  assert.ok(palma.s > ohne * 1.3);
  // Familien fliegen weit nur zu Fernreisezielen.
  assert.ok(anteil("frankfurt", "bangkok").familie > 2 * lang.familie);
  // Die Anzeige "wer reist hier" am Flughafen bleibt die reine Stadt-Mischung.
  assert.ok(Math.abs(L.summe(L.stadtMischung("frankfurt")) - 1) < 0.2);
});

test("Reiseziele: alle Ziele eines Flughafens, die meisten Reisenden zuerst, mit Grund, wenn es nicht geht", () => {
  const { st, plan } = mitLinie();
  const liste = L.reiseziele(st, P, plan.a);
  assert.equal(liste.length, L.ALLE.length - 1);
  for (let i = 1; i < liste.length; i++) assert.ok(liste[i - 1].summe >= liste[i].summe);
  // Die eigene Linie steht mit ihren Sitzen drin, und ihre Zahlen sind echt.
  const eigene = liste.find((r) => r.id === plan.b);
  assert.equal(eigene.geschaetzt, false);
  assert.equal(eigene.flieger[0].aid, P);
  assert.ok(eigene.flieger[0].sitze > 0);
  assert.equal(Math.round(eigene.summe), Math.round(L.summe(L.grundNachfrage(st, plan.a, plan.b, L.tagVon(st)))));
  // Was nicht geht, hat einen Grund: zu nah, zu teuer.
  st.airlines[P].geld = 0;
  const arm = L.reiseziele(st, P, "frankfurt");
  assert.equal(arm.find((r) => r.id === "london").grund, "geld");
  assert.deepEqual(L.zielMoeglich(st, P, "frankfurt", "london", null).grund, "geld");
  st.airlines[P].geld = 5e7;
  assert.equal(L.zielMoeglich(st, P, "frankfurt", "london", null), null);
  const nah = L.ALLE.find((c) => c.id !== "muenchen" && L.entfernung("muenchen", c.id) < 150);
  if (nah) assert.equal(L.zielMoeglich(st, P, "muenchen", nah.id, null).grund, "nah");
});

test("Reiseziele: Ohne Analyst sind fremde Strecken geschätzt, mit gutem Analyst fast genau", () => {
  L.REGELN.schaetzFehler = { ...SCHAETZ };
  try {
    const st = neu();
    const echt = (id) => L.summe(L.grundNachfrage(st, "frankfurt", id, L.tagVon(st)));
    const fehler = () => { const l = L.reiseziele(st, P, "frankfurt"); return Math.max(...l.map((r) => Math.abs(r.summe / echt(r.id) - 1))); };
    const ohne = fehler();
    assert.ok(ohne > 0.1 && ohne <= SCHAETZ[0] + 1e-9);
    assert.ok(L.reiseziele(st, P, "frankfurt").every((r) => r.geschaetzt));
    st.airlines[P].assistenten = { ...(st.airlines[P].assistenten || {}), analyst: 3 };
    assert.ok(fehler() <= SCHAETZ[3] + 1e-9);
  } finally { L.REGELN.schaetzFehler = { 0: 0, 1: 0, 2: 0, 3: 0 }; }
});


test("Kabinendienst trennt Kurz- und Langstrecke und weist First nur auf Langstrecken aus", () => {
  const st = L.neuesSpiel({seed:42}), a = st.airlines[P];
  const kabine = {business:0.3,first:0.1};
  const flug = b => L.sitzeVon(a,{typ:"a350",kabine,linie:{a:"frankfurt",b}});
  const kurz = flug("paris"), lang = flug("tokio");
  assert.equal(kurz.first,0);
  assert.ok(lang.first>0);
  assert.ok(L.dienstSetzen(st,P,"langBusiness","sitz",2));
  assert.ok(flug("tokio").business < lang.business);
  assert.deepEqual(flug("paris"),kurz);
  assert.equal(L.dienstSetzen(st,P,"first","essen",9),false);
});

test("Sterne werden nach 28 Tagen verliehen", () => {
  const st=L.neuesSpiel({seed:12});
  for(let i=0;i<27;i++){L.vorruecken(st,1);if(st.auktion)L.auktionAuto(st);}
  assert.ok(!st.verleihung);
  L.vorruecken(st,1);
  assert.equal(st.verleihung.tag,28);
  assert.ok(st.verleihung.preise.Gesamt);
});

test("Ein Startflugzeug allein bekommt keinen Flottenrabatt", () => {
  const st=L.neuesSpiel({seed:17}),a=st.airlines[P];
  L.linieAnlegen(st,P,L.angebote(st,"europa")[0].plan);
  assert.equal(L.strategie(st,a).standardisierung,0);
});

test("Flottenvorteil wächst auch vor dem sechsten gleichen Flugzeug und ist gedeckelt", () => {
  const st=neu(), a=st.airlines[P];
  const flugzeuge = (n) => {
    a.flotte=Array.from({length:n},(_,i)=>({id:"p"+i,typ:"libelle",linie:null}));
    L.geaendert(st);
    return L.strategie(st,a).standardisierung;
  };
  assert.equal(flugzeuge(1),0);
  assert.equal(flugzeuge(3),0.4);
  assert.equal(flugzeuge(6),1);
  assert.equal(flugzeuge(7),1);
});

test("Ein eng bestuhlter Menüflug braucht mehr Bodenzeit als ein Snackflug", () => {
  const st = neu(), a = st.airlines[P];
  L.dienstSetzen(st, P, "kurzEco", "sitz", 1);
  L.dienstSetzen(st, P, "kurzEco", "essen", 1);
  const vorher = L.takt(a, "a320", 950);
  L.dienstSetzen(st, P, "kurzEco", "sitz", 0);
  L.dienstSetzen(st, P, "kurzEco", "essen", 2);
  const nachher = L.takt(a, "a320", 950);
  assert.equal(Math.round((nachher.boden - vorher.boden) * 60), 11);
  assert.ok(nachher.rt < vorher.rt);
});

test("Ein einzelner Großraumjet erhält keinen Rabatt aus der Regionalflotte", () => {
  const st = neu(), a = st.airlines[P];
  a.flotte = ["libelle", "libelle", "libelle", "libelle", "libelle", "libelle", "albatros"]
    .map((typ, i) => ({ id: "p" + i, typ, linie: null }));
  L.geaendert(st);
  const vorteil = L.strategie(st, a);
  assert.equal(vorteil.jeTyp.libelle, 1);
  assert.equal(vorteil.jeTyp.albatros, 0);
  assert.equal(vorteil.standardisierung, 6 / 7);
});

test("Ein bequemer Economy-Sitz erzielt den Aufpreis bei den passenden Gästen", () => {
  const st = neu(), a = st.airlines[P];
  a.grundsaetze = { ...L.VORLAGEN.standard };
  const spar = { spar: 100, familie: 0, geschaeft: 0, geniesser: 0 };
  const dienstreise = { ...spar, spar: 0, geschaeft: 100 };
  L.dienstSetzen(st, P, "kurzEco", "sitz", 1);
  assert.equal(L.economyPreis(a, 1000, dienstreise, 200), 200);
  L.dienstSetzen(st, P, "kurzEco", "sitz", 2);
  assert.equal(L.economyPreis(a, 1000, spar, 200), 200);
  assert.ok(L.economyPreis(a, 1000, dienstreise, 200) > 200);
  a.grundsaetze = { ...L.VORLAGEN.billig };
  assert.equal(L.economyPreis(a, 1000, spar, 200), 193);
});

test("Rivalen haben eindeutige Marken bei Spielerwahl, Umbenennung und Laden", () => {
  const st = neu({ name: "EMIRATES" });
  const namen = L.RIVALEN.flatMap(r => [r.name, r.ersatz]);
  assert.equal(new Set(namen).size, 50);
  assert.equal(st.airlines.r17.name, "Etihad Airways");
  assert.equal(st.airlines.r18.name, "Qatar Airways");
  L.umbenennen(st, P, "  etihad  airways  ");
  assert.equal(st.airlines.r17.name, "Emirates");
  for (const r of L.RIVALEN) st.airlines[r.id].name = r.alterName;
  const geladen = L.laden(JSON.stringify(st));
  const alle = Object.values(geladen.airlines).map(a => a.name.toLowerCase());
  assert.equal(new Set(alle).size, 26);
  assert.equal(geladen.airlines.r25.name, "Jetstar");
  assert.deepEqual(geladen.airlines.r25.flotte, st.airlines.r25.flotte);
});

test("Planung zeigt auch bei voller Kabine und bei Verlust eine echte Spanne", () => {
  for (const gewinn of [-17000, 0, 5000, 100000]) {
    for (const stufe of [0, 1, 2, 3]) {
      const [von, bis] = L.planungsSpanne({ gewinn, spanne: [gewinn, gewinn] }, stufe);
      assert.ok(von <= gewinn && gewinn <= bis && bis > von);
    }
  }
});

test("Preisrat nutzt abgeschlossene Buchungstage und beginnt nach Tarifwechsel neu", () => {
  const { st, fid } = mitLinie(), a = st.airlines[P], f = L.flugzeugVon(a, fid);
  assert.equal(L.preisbericht(st, P, f), null);
  a.assistenten.analyst = 1;
  assert.deepEqual(L.preisbericht(st, P, f), { offen: 2 });
  L.vorruecken(st, 1);
  assert.deepEqual(L.preisbericht(st, P, f), { offen: 1 });
  a.assistenten.analyst = 2;
  assert.ok(L.STUFEN[L.preisbericht(st, P, f).empfohlen]);
  a.assistenten.analyst = 1;
  L.vorruecken(st, 1);
  const bericht = L.preisbericht(st, P, f);
  assert.ok(bericht.quote > 0 && bericht.quote <= 1 && L.STUFEN[bericht.empfohlen]);
  const geladen = L.laden(JSON.stringify(st));
  assert.deepEqual(L.preisbericht(geladen, P, L.flugzeugVon(geladen.airlines[P], fid)), bericht);
  L.preisStufe(st, P, fid, f.linie.stufe === "angreifen" ? "normal" : "angreifen");
  assert.deepEqual(L.preisbericht(st, P, f), { offen: 2 });
});

test("Auf Mittel bemerkt der bisherige Betreiber einen KI-Einstieg und der Analyst vergleicht abgeschlossene Tage", () => {
  const st = neu(), plan = { a: "london", b: "rom", typ: "libelle", pa: "vorfeld", pb: "vorfeld", stufe: "normal" };
  const [alt, neuAmOrt] = st.reihenfolge.filter(id => id !== P);
  for (const id of st.reihenfolge) {
    const a = st.airlines[id];
    a.flotte = [];
    a.geld = 2e7;
    if (a.ki) a.ki.zug = 1000;
  }
  L.geaendert(st);
  const spieler = L.linieAnlegen(st, P, plan);
  assert.ok(spieler.ok && L.linieAnlegen(st, alt, plan).ok);
  const f = L.flugzeugVon(st.airlines[P], spieler.fid);
  L.vorruecken(st, 1);
  assert.ok(L.linieAnlegen(st, neuAmOrt, plan).ok);
  assert.ok(st.airlines[alt].ki.aerger.some(x => x.ausloeser === neuAmOrt));
  assert.ok(!st.airlines[neuAmOrt].ki.aerger.some(x => x.ausloeser === neuAmOrt));
  st.airlines[P].assistenten.analyst = 1;
  assert.equal(L.wettbewerbsbericht(st, f), null);
  L.vorruecken(st, 1);
  const bericht = L.wettbewerbsbericht(st, f);
  assert.equal(bericht.aid, neuAmOrt);
  assert.equal(bericht.vorherTag, 1);
  assert.equal(bericht.tag, 2);
  assert.equal(bericht.vorher.gewinn, f.verlauf.at(-2));
  assert.equal(bericht.nachher.gewinn, f.verlauf.at(-1));
  assert.ok(bericht.nachher.quote >= 0 && bericht.nachher.quote <= 1);
  st.airlines[P].assistenten.analyst = 0;
  assert.equal(L.wettbewerbsbericht(st, f), null);
});

test("Gründe je Gästeart: Urteil, Gründe und der Schritt, der hilft", () => {
  const { st, fid } = mitLinie();
  const a = st.airlines[P], f = L.flugzeugVon(a, fid);
  const lang = L.entfernung(f.linie.a, f.linie.b) >= 3000, eco = lang ? "langEco" : "kurzEco";
  // Teurer schreckt Sparfüchse ab, der Schritt ist ein billigerer Preis.
  f.linie.stufe = "abschoepfen";
  let b = L.gastGruende(st, P, f.linie, L.sitzeVon(a, f));
  assert.equal(b.spar.stufe, "nein");
  assert.ok(b.spar.gruende.some((x) => x.art === "minus" && /zu teuer/.test(x.text)));
  assert.equal(b.spar.schritt.aktion.art, "preis");
  assert.equal(b.spar.schritt.aktion.stufe, "normal");
  // Zu wenig Essen in der Economy: Genießer nennen genau das und der Schritt hebt es an.
  f.linie.stufe = "normal";
  L.dienstSetzen(st, P, eco, "essen", 0);
  b = L.gastGruende(st, P, f.linie, L.sitzeVon(a, f));
  assert.ok(b.geniesser.gruende.some((x) => x.art === "minus" && /Essen/.test(x.text)));
  assert.notEqual(b.geniesser.stufe, "ja");
  assert.ok(b.geniesser.schritt && b.geniesser.schritt.wert > b.geniesser.wert);
  // Koffergebühr: Familien nennen sie, der Schritt schafft sie ab.
  L.dienstSetzen(st, P, eco, "essen", 1);
  L.grundsatzSetzen(st, P, "koffer", "gebuehr");
  b = L.gastGruende(st, P, f.linie, L.sitzeVon(a, f));
  assert.ok(b.familie.gruende.some((x) => /Koffer/.test(x.text)));
  assert.match(b.familie.schritt.text, /Koffer/);
  // Wer schon gern fliegt, bekommt keinen Schritt.
  for (const g of L.GAESTE) if (b[g].stufe === "ja") assert.equal(b[g].schritt, null);
});

test("Neustart am Drehkreuz gibt allen dasselbe Kapital und eigene Gates", () => {
  const st = neu({ drehkreuz: "frankfurt" });
  for (const a of Object.values(st.airlines)) {
    assert.equal(a.geld, L.REGELN.startGeld);
    assert.equal(a.flotte.length, 0);
    assert.equal(L.anteil(st, a.id, a.id), 100);
    assert.equal(L.flugsteig(st, a.id).gates, 2);
    assert.equal(L.flottenGrenze(st, a.id).max, 10);
  }
  const vorher = L.frei(st, "frankfurt", "gate", null);
  const plan = L.angebote(st, "europa")[0].plan;
  assert.ok([plan.a, plan.b].includes("frankfurt"));
  assert.ok(L.linieAnlegen(st, P, plan).ok);
  assert.equal(L.frei(st, "frankfurt", "gate", P), 1);
  assert.equal(L.frei(st, "frankfurt", "gate", null), vorher);
  assert.equal(L.frei(st, "frankfurt", "vorfeld", P), 0);
  assert.equal(L.drehkreuzKaufen(st, P, "paris").ok, false);
  assert.equal(L.laden(JSON.stringify(st)).airlines[P].basis, "frankfurt");
});

test("HQ und Flugsteig berechnen Kauf und laufende Kosten genau einmal", () => {
  const st = neu({ drehkreuz: "frankfurt" }), a = st.airlines[P];
  a.geld = 0;
  assert.equal(L.gateAnbauen(st, P).grund, "geld");
  assert.equal(L.hqAusbauen(st, P).grund, "geld");
  a.geld = 5000000;
  for (const [id, kauf] of [["gate", L.gateAnbauen], ["hq", L.hqAusbauen]]) {
    const geld = a.geld, kosten = L.fixkosten(st, a), v = L.ausbauVorschau(st, P, id);
    assert.equal(a.geld, geld);
    assert.ok(kauf(st, P).ok);
    assert.equal(a.geld, geld - v.preis);
    assert.equal(L.fixkosten(st, a), kosten + v.unterhalt);
  }
  assert.equal(L.flottenGrenze(st, P).max, 20);
  assert.equal(L.flugsteig(st, P).gates, 3);
});

test("Sitze und Preis bleiben getrennt editierbar, Analyst braucht zwei Tage", () => {
  const st = neu({ drehkreuz: "frankfurt" }), a = st.airlines[P];
  a.geld = 20000000;
  const plan = { a: "frankfurt", b: "london", typ: "a320", pa: "gate", pb: "gate", ticketpreis: 123 };
  const { fid } = L.linieAnlegen(st, P, plan);
  assert.ok(fid);
  assert.equal(L.rechnung(st).linien[fid].preis, 123);
  assert.equal(L.sitzaufteilungSetzen(st,P,fid,{eco:100,business:4,first:0}), false);
  assert.ok(L.hqAusbauen(st,P).ok);
  assert.ok(L.abteilungKaufen(st,P,"business").ok);
  assert.ok(L.sitzaufteilungSetzen(st,P,fid,{eco:100,business:4,first:0}));
  assert.equal(L.sitzaufteilungSetzen(st,P,fid,{eco:10000,business:4,first:0}),false);
  assert.ok(L.abteilungKaufen(st,P,"analyse").ok);
  const id = L.analyseStarten(st,P,{...plan,fid});
  assert.ok(id);
  assert.equal(a.analysen[id].empfehlungspreis,L.ticketpreisEmpfehlung(st,P,{...plan,fid}));
  assert.notEqual(a.analysen[id].empfehlungspreis,123);
  assert.equal(L.analyseErgebnis(st,P,id),null);
  st.zeit += 2;
  const rat = L.analyseErgebnis(st,P,id);
  assert.deepEqual(Object.keys(rat),["sitze"]);
  assert.equal(rat.sitze.first,0);
  assert.equal(a.flotte[0].linie.ticketpreis,123);
  assert.ok(L.sitzaufteilungSetzen(st,P,fid,rat.sitze));
  assert.equal(a.flotte[0].linie.ticketpreis,123);
  assert.ok(L.linienPreisSetzen(st,P,fid,177));
  assert.deepEqual(a.flotte[0].linie.sitze,rat.sitze);
  assert.deepEqual(L.analyseErgebnis(st,P,id),rat);
  assert.equal(L.rechnung(st).linien[fid].preis,177);
  const vor = L.rechnung(st).linien[fid].gaeste;
  assert.ok(L.linienPreisSetzen(st,P,fid,Number.MAX_SAFE_INTEGER));
  assert.ok(L.rechnung(st).linien[fid].gaeste < vor);
  assert.ok(Number.isFinite(L.rechnung(st).linien[fid].gewinn));
});

test("Wartung senkt die verfügbaren Flüge und die Karte meldet den Ausfall", () => {
  const st = neu({ drehkreuz:"frankfurt" });
  const plan = L.angebote(st,"europa")[0].plan, {fid} = L.linieAnlegen(st,P,plan);
  const normal = L.rechnung(st).linien[fid].fluege;
  st.zeit = 3;
  assert.ok(L.wartung(st,P,fid).inWartungBis > st.zeit);
  assert.ok(L.position(st,P,st.airlines[P].flotte[0]).inWartung);
  assert.ok(L.rechnung(st).linien[fid].fluege < normal);
});

test("Mehrheitskauf tauscht die Minderheit wertgleich in Käuferanteile", () => {
  const st = neu({drehkreuz:"frankfurt"}), z = "r1", k = st.airlines[P];
  k.geld = 50000000;
  st.aktien[z].halter = { [z]: 39, boerse: 60, r2: 1 };
  st.airlines.r2.anteile[z] = 1;
  k.abteilungen = {finanzen:2};
  assert.equal(L.aktienKaufen(st,P,z,51).grund,"finanzen");
  k.abteilungen.finanzen = 3;
  const v = L.uebernahmeVorschau(st,P,z,51), geld = st.airlines[z].geld;
  const vorher = k.geld, kauf = L.aktienKaufen(st,P,z,51);
  assert.ok(kauf.ok);
  assert.equal(st.airlines[z].weg.von,P);
  assert.equal(k.geld,vorher-kauf.kosten+geld);
  assert.equal(k.geld > 0,true);
  assert.ok(Math.abs(L.anteil(st,P,P)-v.eigenerAnteil)<1e-8);
  assert.ok(Math.abs(Object.values(st.aktien[P].halter).reduce((a,b)=>a+b,0)-100)<1e-8);
  assert.ok(st.aktien[P].halter["gruender-r1"] > 0);
  assert.equal(st.airlines.r2.anteile[P],v.halter.r2);
  assert.equal(st.airlines.r2.anteile[z],undefined);
});

test("Preisvorschau verändert keinen Spielstand und fremde Linie behält ihre Eingaben", () => {
  const st = neu({drehkreuz:"frankfurt"}), a = st.airlines[P];
  a.geld = 15000000;
  const [eins,zwei] = L.angebote(st,"europa");
  const {fid} = L.linieAnlegen(st,P,eins.plan);
  const andere = L.linieAnlegen(st,P,zwei.plan).fid;
  const vorher = JSON.stringify(st);
  L.vorschau(st,P,{...eins.plan,fid,ticketpreis:99},true);
  assert.equal(JSON.stringify(st),vorher);
  L.abteilungKaufen(st,P,"analyse");
  const id = L.analyseStarten(st,P,{...eins.plan,fid});
  st.zeit += 2;
  delete a.analysen[id].empfehlungspreis;
  a.analysen[id].ergebnis={ticketpreis:999,sitze:{eco:0,business:0,first:0}};
  const preis=a.flotte.find(f=>f.id===fid).linie.ticketpreis;
  assert.equal(L.empfehlungUebernehmen(st,P,id,andere,"sitze"),false);
  assert.equal(L.empfehlungUebernehmen(st,P,id,fid,"preis"),false);
  assert.ok(L.empfehlungUebernehmen(st,P,id,fid,"sitze"));
  assert.deepEqual(Object.keys(L.analyseErgebnis(st,P,id)),["sitze"]);
  assert.equal(a.flotte.find(f=>f.id===fid).linie.ticketpreis,preis);
});

function frankfurtRom(preis, stufe, eco = 160, umgekehrt = false) {
  const st = neu({drehkreuz:"frankfurt"});
  const fids = [];
  for (const [aid,tarif,qualitaet,plaetze] of [[P,100,1,160],["r1",preis,stufe,eco]]) {
    const a=st.airlines[aid];
    a.geld=3e7;
    a.hq=4;
    a.abteilungen={eco:qualitaet,business:3,kueche:qualitaet-1};
    const plan={a:"frankfurt",b:"rom",typ:"a320",pa:"gate",pb:"gate",
      ticketpreis:tarif,sitze:{eco:plaetze,business:8,first:0}};
    if (umgekehrt && aid==="r1") [plan.a,plan.b]=[plan.b,plan.a];
    const r=L.linieAnlegen(st,aid,plan);
    assert.ok(r.ok);
    fids.push(r.fid);
  }
  return fids.map(fid=>L.rechnung(st).linien[fid]);
}

test("Frankfurt–Rom: gleiche Angebote teilen sich die Nachfrage, höhere Qualität gewinnt", () => {
  const [a,b]=frankfurtRom(100,1);
  assert.deepEqual(a.direktBuchungen,b.direktBuchungen);
  const [einfach,besser]=frankfurtRom(100,2);
  assert.ok(besser.direktBuchungen[0].familie > einfach.direktBuchungen[0].familie);
  assert.ok(besser.direktBuchungen[0].spar > einfach.direktBuchungen[0].spar);
});
test("Hin- und Rückreisen ergänzen sich täglich und gleichen sich über sieben Tage aus", () => {
  for (const gast of L.GAESTE) {
    const woche=Array.from({length:7},(_,tag)=>L.richtungsAnteil("frankfurt","rom",tag,gast));
    assert.ok(Math.max(...woche)>0.7 && Math.min(...woche)<0.3);
    assert.ok(Math.abs(woche.reduce((a,b)=>a+b)/7-0.5)<1e-10);
    for (const [tag,hin] of woche.entries())
      assert.ok(Math.abs(hin+L.richtungsAnteil("rom","frankfurt",tag,gast)-1)<1e-10);
  }
});
test("Gegenläufig angelegte Pendellinien teilen sich denselben Richtungsmarkt", () => {
  const normal=frankfurtRom(100,1);
  const gedreht=frankfurtRom(100,1,160,true);
  for (const [i,e] of gedreht.entries()) {
    for (const gast of L.GAESTE)
      assert.ok(Math.abs(e.pax[gast]-normal[i].pax[gast])<1e-8);
  }
});
test("Frankfurt–Rom: Qualitätsaufschlag trennt Familien und Sparfüchse", () => {
  const [billig,komfort]=frankfurtRom(110,2);
  assert.ok(billig.direktBuchungen[0].spar > komfort.direktBuchungen[0].spar);
  assert.ok(komfort.direktBuchungen[0].familie > billig.direktBuchungen[0].familie);
  for (const e of [billig,komfort]) assert.equal(e.direktBuchungen[1].spar,0);
  const familienBusiness = billig.direktBuchungen[1].familie + komfort.direktBuchungen[1].familie;
  assert.ok(familienBusiness < 0.1*(billig.pax.familie+komfort.pax.familie));
});
test("Bei voller Economy bucht die nächste Airline, unerschwingliche Sitze bleiben frei", () => {
  const [ausweich,klein]=frankfurtRom(100,2,6);
  assert.ok(Math.abs(L.summe(klein.direktBuchungen[0])-klein.tarife[0].kap)<1e-8);
  assert.ok(ausweich.direktBuchungen[0].spar > klein.direktBuchungen[0].spar);
  const [guenstig,teuer]=frankfurtRom(1000000,5);
  assert.ok(guenstig.gaeste>0);
  assert.equal(teuer.gaeste,0);
});
test("Premiumplätze ohne Economy nehmen keine sparsamen Umsteiger auf", () => {
  const st=neu({drehkreuz:"frankfurt"}), air=st.airlines[P];
  Object.assign(air,{geld:1e8,hq:5,abteilungen:{eco:1,business:3,first:2}});
  const a=L.linieAnlegen(st,P,{a:"frankfurt",b:"newyork",typ:"a380",pa:"gate",pb:"gate",
    ticketpreis:650,sitze:{eco:0,business:65,first:20}});
  const b=L.linieAnlegen(st,P,{a:"frankfurt",b:"hamburg",typ:"a320",pa:"gate",pb:"gate",ticketpreis:125});
  assert.ok(a.ok && b.ok);
  const ergebnis=L.rechnung(st), fern=ergebnis.linien[a.fid], kurz=ergebnis.linien[b.fid];
  assert.ok(fern.umsteiger>0);
  assert.ok(Math.abs(fern.umsteiger-kurz.umsteiger)<1e-8);
  assert.equal(fern.umRoh.spar,0);
  assert.equal(kurz.umRoh.spar,0);
  for (let i=0;i<3;i++) assert.ok(L.summe(fern.direktBuchungen[i])+L.summe(fern.umBuchungen[i]) <= fern.tarife[i].kap+1e-8);
});

function standortNetz(st, aid) {
  const a = st.airlines[aid];
  a.geld = 1e8;
  a.gates = 12;
  a.flotte = [];
  for (const ziel of ["rom","london","paris","berlin","wien","madrid","athen"].filter(id=>id!==a.basis).slice(0,6)) {
    const kauf=L.linieAnlegen(st,aid,{a:a.basis,b:ziel,typ:"a320",pa:"gate",pb:"vorfeld"});
    assert.ok(kauf.ok,JSON.stringify(kauf));
  }
  L.geaendert(st);
}
test("Fünf Verbindungen und ein Rückflug schalten den Standort noch nicht frei", () => {
  const st=neu({drehkreuz:"frankfurt"}), a=st.airlines[P];
  standortNetz(st,P);
  const letzte=a.flotte.pop(), erste=a.flotte[0].linie;
  a.flotte.push({...letzte,linie:{...erste,a:erste.b,b:erste.a}});
  assert.equal(L.standortVereinbaren(st,P,"rom"),false);
  a.flotte.pop(); a.flotte.push(letzte);
  assert.ok(L.standortVereinbaren(st,P,"rom"));
});

test("Standortvertrag honoriert Abflüge und lässt die Linie bei Unterschreitung bestehen", () => {
  const st = neu({drehkreuz:"frankfurt"}), a = st.airlines[P];
  a.geld = 1e8;
  standortNetz(st,P);
  assert.equal(L.standortVereinbaren(st,P,a.basis),false);
  assert.ok(L.standortVereinbaren(st,P,"rom"));
  assert.equal(L.standortVereinbaren(st,P,"rom"),false);
  const plan = {a:"frankfurt",b:"rom",pa:"gate",pb:"gate",typ:"a320"};
  const fid = L.linieAnlegen(st,P,plan).fid;
  const vorher = L.rechnung(st).linien[fid].kosten.gebuehr;
  const v = a.standorte.rom;
  v.abfluege = L.STANDORT.abfluege;
  st.zeit = 1;
  L.tagesAbschluss(st);
  assert.equal(v.aktiv,true);
  assert.ok(L.rechnung(st).linien[fid].kosten.gebuehr < vorher);
  for (let t=2; t<=4; t++) { st.zeit=t; L.tagesAbschluss(st); }
  assert.equal(v.aktiv,false);
  assert.ok(L.flugzeugVon(a,fid).linie);
  assert.deepEqual(L.laden(JSON.stringify(st)).airlines[P].standorte,a.standorte);
});

test("Gate-Vorrecht gilt für zurückgegebene Gates genau einen Spieltag", () => {
  const st = neu({drehkreuz:"frankfurt"}), a=st.airlines[P];
  a.geld=1e8;
  const stadt=L.ALLE.find(c => c.id!==a.basis && c.id!==st.airlines.r1.basis).id;
  standortNetz(st,"r1");
  L.standortVereinbaren(st,"r1",stadt);
  st.airlines.r1.standorte[stadt].aktiv=true;
  const fid=L.linieAnlegen(st,P,{a:a.basis,b:stadt,pa:"gate",pb:"gate",typ:"libelle"}).fid;
  assert.ok(fid);
  L.linieEinstellen(st,P,fid);
  assert.equal(L.frei(st,stadt,"gate","r1"),L.frei(st,stadt,"gate",P)+1);
  st.zeit+=1;
  assert.equal(L.frei(st,stadt,"gate","r1"),L.frei(st,stadt,"gate",P));
});

test("Zwei passende Linien vermitteln Anschlüsse außerhalb der Heimatbasis", () => {
  const st=neu({drehkreuz:"frankfurt"}), a=st.airlines[P];
  a.geld=1e8;
  const fids=["frankfurt","athen"].map(s=>L.linieAnlegen(st,P,{
    a:s,b:"rom",typ:"a320",pa:"gate",pb:"gate",ticketpreis:220
  }).fid);
  assert.ok(fids.every(Boolean));
  const [x,y]=fids.map(id=>L.rechnung(st).linien[id]);
  assert.ok(x.umsteiger>0);
  assert.ok(Math.abs(x.umsteiger-y.umsteiger)<1e-8);
});

test("Standortvertrag besteht auch nach Tag 28 und übernimmt alte Verträge unbefristet", () => {
  const st=neu({drehkreuz:"frankfurt"});
  standortNetz(st,P);
  L.standortVereinbaren(st,P,"rom");
  const v=st.airlines[P].standorte.rom;
  assert.equal(v.bis,undefined);
  v.bis=28;
  const geladen=L.laden(JSON.stringify(st));
  geladen.zeit=29;
  L.tagesAbschluss(geladen);
  assert.ok(geladen.airlines[P].standorte.rom);
  assert.equal(geladen.airlines[P].standorte.rom.bis,undefined);
});

test("Frankfurt nach Athen: Familien und Sparfüchse nehmen den günstigeren Anschluss über zwei Airlines", () => {
  const st=neu({drehkreuz:"frankfurt"});
  const ids=[
    [P,"frankfurt","rom",65],["r1","athen","rom",65],["r2","frankfurt","athen",180],
  ].map(([aid,a,b,ticketpreis])=>{
    st.airlines[aid].geld=3e8;
    const r=L.linieAnlegen(st,aid,{a,b,ticketpreis,typ:"a320",pa:"gate",pb:"gate"});
    assert.ok(r.ok);
    return r.fid;
  });
  const [hin,weiter,direkt]=ids.map(fid=>L.rechnung(st).linien[fid]);
  assert.deepEqual(hin.umRoh,weiter.umRoh);
  for (const gast of ["spar","familie"]) assert.ok(hin.umRoh[gast]>0);
  for (const gast of ["geschaeft","geniesser"]) assert.ok(direkt.pax[gast]>hin.umRoh[gast]);
  L.linienPreisSetzen(st,"r2",ids[2],120);
  assert.equal(L.rechnung(st).linien[ids[0]].umsteiger,0);
});

test("Rivale entscheidet selbst über Minderheitsanlage und Mehrheitskauf, auch beim Spieler", () => {
  for (const [ziel,pct] of [[P,15],["r2",60],[P,60]]) {
    const st=neu({drehkreuz:"frankfurt",gegner:"schwer"}), kaeufer="r1";
    const a=st.airlines[kaeufer], z=st.airlines[ziel];
    a.geld=3e7;
    const plan=L.angebote(st,a.r,kaeufer)[0].plan;
    assert.ok(L.linieAnlegen(st,kaeufer,plan).ok);
    a.abteilungen={finanzen:3};
    a.hq=4;
    a.ki.zug=0;
    for (const id of st.reihenfolge) if (id!==kaeufer && id!==P) st.airlines[id].ki.zug=1000;
    z.abteilungen={finanzen:1};
    z.geld=1e7;
    z.verlauf=[{tag:1,gewinn:500000}];
    assert.ok(L.aktienVerkaufen(st,ziel,ziel,pct).ok);
    for(let i=1;i<=12 && !L.anteil(st,kaeufer,ziel) && !z.weg;i++) {a.ki.zug=0; L.kiTag(st,i);}
    if (pct<51) {assert.ok(L.anteil(st,kaeufer,ziel)>0);assert.ok(!z.weg);}
    else assert.equal(z.weg?.von,kaeufer);
  }
});

test("HQ-Zielprämien sind einmalig und für jede Airline gleich hoch", () => {
  const st=neu({drehkreuz:"frankfurt"});
  for(const aid of [P,"r1"]) {
    assert.ok(L.linieAnlegen(st,aid,L.angebote(st,st.airlines[aid].r,aid)[0].plan).ok);
    const a=st.airlines[aid], geld=a.geld;
    assert.equal(L.zielPruefen(st,aid).belohnung,15000);
    assert.equal(a.geld,geld+15000);
    assert.equal(L.zielPruefen(st,aid),null);
    a.verlauf=[{gewinn:100},{gewinn:100},{gewinn:-10}];
    assert.equal(L.zielPruefen(st,aid),null);
    a.verlauf.push({gewinn:500},{gewinn:500},{gewinn:500});
    assert.equal(L.zielPruefen(st,aid).belohnung,100000);
    assert.equal(a.geld,geld+115000);
  }
  const alt=L.klonen(st);alt.zielFassung=2;
  const geladen=L.laden(alt);
  assert.equal(geladen.ziel,2);
  assert.equal(L.zielStand(geladen).id,"netz");
  assert.equal(L.zielPruefen(geladen),null);
  assert.equal(L.zielPruefen(geladen,"r1"),null);
  assert.equal(L.zielStand(L.laden(JSON.stringify(geladen))).id,"netz");
});

test("Assistenz bündelt Konkurrenz und ändert den Preis nur nach bestätigter Wahl",()=>{
  const st=neu({drehkreuz:"frankfurt",gegner:"leicht"});
  const plan={a:"frankfurt",b:"rom",typ:"a320",pa:"gate",pb:"gate"};
  for (const [aid,ticketpreis] of [[P,150],["r1",110],["r2",115]]) {
    st.airlines[aid].geld=1e8;
    assert.ok(L.linieAnlegen(st,aid,{...plan,ticketpreis}).ok);
  }
  assert.equal(L.assistenzHinweis(st),null);
  st.zeit=1;
  const h=L.assistenzHinweis(st);
  assert.equal(h.art,"wettbewerb");
  assert.ok(h.optionen.length<=3);
  assert.ok(L.assistenzHinweisGezeigt(st,h));
  assert.equal(st.airlines[P].flotte[0].linie.ticketpreis,150);
  const geladen=L.laden(JSON.stringify(st));
  assert.ok(L.assistenzAntwort(geladen,h,"preis"));
  assert.equal(geladen.airlines[P].flotte[0].linie.ticketpreis,h.optionen.find(o=>o.id==="preis").preis);
  assert.equal(geladen.assistenzVerlauf.length,1);
  assert.equal(L.assistenzAntwort(geladen,h,"preis"),false);
  assert.equal(L.assistenzHinweis(geladen),null);
});

test("Flottenassistenz vergleicht Größe, Kosten und Genauigkeit bei gleicher Strecke",()=>{
  for(const [typ,last,groesser] of [["libelle",1,true],["a380",0.4,false]]) {
    const st=neu({drehkreuz:"frankfurt"}), a=st.airlines[P];
    a.geld=1e8;a.gates=5;
    const {fid}=L.linieAnlegen(st,P,{a:"frankfurt",b:"london",pa:"gate",pb:"gate",typ,ticketpreis:groesser ? 170 : 260});
    st.zeit=4;
    const f=L.flugzeugVon(a,fid);
    f.buchungen=[3,4].map(tag=>({tag,gaeste:100*last,plaetze:100}));
    const h=L.assistenzHinweis(st);
    const o=h.optionen.find(x=>x.id==="tausch");
    assert.equal(L.TYPEN[o.typ].sitze>L.TYPEN[typ].sitze,groesser);
    a.abteilungen={analyse:3};L.geaendert(st);
    const besser=L.assistenzHinweis(st), w=besser.optionen.find(x=>x.id==="tausch");
    assert.ok((w.bis-w.von)/(w.bis+w.von)<(o.bis-o.von)/(o.bis+o.von));
    assert.equal(f.typ,typ);
    assert.ok(L.assistenzHinweisGezeigt(st,besser));
    const geld=a.geld;
    assert.ok(L.assistenzAntwort(st,besser,"tausch"));
    assert.equal(a.geld,geld-w.kosten);
    assert.equal(f.typ,w.typ);
    assert.equal(L.assistenzHinweis(st),null);
  }
});

test("Zusatzflugzeug wartet auf Zustimmung, verfügbare Gates und ausreichend Geld",()=>{
  const st=neu({drehkreuz:"frankfurt"}), a=st.airlines[P];
  a.geld=2e8;a.gates=5;a.abteilungen={analyse:3};
  const plan={a:"frankfurt",b:"barcelona",pa:"gate",pb:"gate",typ:"libelle",ticketpreis:260};
  const {fid}=L.linieAnlegen(st,P,plan);
  st.zeit=4;
  L.flugzeugVon(a,fid).buchungen=[3,4].map(tag=>({tag,gaeste:99,plaetze:100}));
  const h=L.assistenzHinweis(st), opt=h.optionen.find(o=>o.id==="zusatz");
  assert.equal(a.flotte.length,1);
  const vorher=a.geld;
  assert.ok(L.assistenzAntwort(st,h,"zusatz"));
  assert.equal(a.flotte.length,2);
  assert.equal(a.geld,vorher-opt.kosten);
  assert.equal(L.linienAm(st,P,"barcelona"),2);
  assert.equal(L.assistenzAntwort(st,h,"zusatz"),false);
});

test("Freiwilliger Mehrheitsverkauf: gleicher Preis, Integrationskosten und Eigentum für Spieler und Rivalen", () => {
  for (const [kaeufer,ziel] of [[P,"r1"],["r1",P]]) {
    const st=neu({drehkreuz:"frankfurt"}), k=st.airlines[kaeufer], z=st.airlines[ziel];
    k.geld=3e7;
    k.abteilungen={finanzen:3};
    z.geld=3e7;
    assert.ok(L.linieAnlegen(st,ziel,L.angebote(st,z.r,ziel)[0].plan).ok);
    z.abteilungen={finanzen:1};
    assert.ok(L.aktienVerkaufen(st,ziel,ziel,10).ok);
    assert.equal(L.aktienKaufbar(st,kaeufer,ziel),10);
    assert.ok(L.verkaufsbereitschaftSetzen(st,ziel,true));
    assert.equal(L.aktienKaufbar(st,kaeufer,ziel),51);
    const vor=JSON.stringify(st);
    assert.equal(L.aktienKaufen(st,kaeufer,ziel,20).grund,"mehrheitspaket");
    assert.equal(JSON.stringify(st),vor);
    const v=L.uebernahmeVorschau(st,kaeufer,ziel,51), quote=L.kaufKosten(st,kaeufer,ziel,51);
    assert.equal(quote.gruender,41);
    assert.ok(quote.integration>0);
    assert.equal(quote.kosten,v.kosten);
    k.geld=quote.kosten-1;
    assert.equal(L.aktienKaufen(st,kaeufer,ziel,51).grund,"geld");
    assert.ok(!z.weg);
    const kasse=z.geld, kredit=z.kredit;
    k.geld=quote.kosten+100;
    const gekauft=L.aktienKaufen(st,kaeufer,ziel,51);
    assert.ok(gekauft.ok);
    assert.equal(z.weg.von,kaeufer);
    assert.ok(Math.abs(k.geld-kasse-100)<1e-6);
    assert.equal(k.kredit,kredit);
    assert.ok(Math.abs(L.anteil(st,kaeufer,kaeufer)-v.eigenerAnteil)<1e-8);
    assert.ok(Math.abs(Object.values(st.aktien[kaeufer].halter).reduce((a,b)=>a+b,0)-100)<1e-8);
  }
});
test("Verkaufsbereitschaft lässt sich bis zum Kauf widerrufen und ersetzt keinen Finanzausbau",()=>{
  const st=neu({drehkreuz:"frankfurt"});
  L.verkaufsbereitschaftSetzen(st,"r1",true);
  st.airlines[P].abteilungen={finanzen:2};
  assert.equal(L.aktienKaufbar(st,P,"r1"),0);
  st.airlines[P].abteilungen.finanzen=3;
  assert.equal(L.aktienKaufbar(st,P,"r1"),51);
  L.verkaufsbereitschaftSetzen(st,"r1",false);
  assert.equal(L.aktienKaufbar(st,P,"r1"),0);
});
test("KI nutzt ein bezahlbares Gründerangebot und lässt eine überteuerte Mehrheit liegen",()=>{
  for (const teuer of [false,true]) {
    const st=neu({seed:3,drehkreuz:"frankfurt",gegner:"schwer"}), aid="r1", ziel="r2";
    const k=st.airlines[aid], z=st.airlines[ziel];
    k.geld=3e7;
    assert.ok(L.linieAnlegen(st,aid,L.angebote(st,k.r,aid)[0].plan).ok);
    k.hq=4;
    k.abteilungen={finanzen:3};
    z.geld=2e6;
    z.verlauf=Array.from({length:7},(_,tag)=>({tag,gewinn:180000}));
    st.aktien[aid].kurs=L.firmenwert(st,aid)/100;
    st.aktien[ziel].kurs=teuer ? 1e7 : L.firmenwert(st,ziel)/100;
    L.verkaufsbereitschaftSetzen(st,ziel,true);
    for (const id of st.reihenfolge) if (id!==aid && id!==P) st.airlines[id].ki.zug=1000;
    for (let tag=1;tag<=12 && !z.weg;tag++) {k.ki.zug=0; L.kiTag(st,tag);}
    if (teuer) {assert.ok(!z.weg); assert.equal(L.anteil(st,aid,ziel),0);}
    else assert.equal(z.weg?.von,aid);
  }
});
test("Eine Million Kapitalbedarf: Kredit, Aktien und Mischfinanzierung passen zu unterschiedlichen Bilanzen",()=>{
  for (const [schuld,gewinn,art] of [[0,35000,"kredit"],[2400000,5000,"anteile"],[0,5000,"mischung"]]) {
    const st=neu({drehkreuz:"frankfurt"}),a=st.airlines[P];
    Object.assign(a,{geld:1e7+schuld,kredit:schuld,abteilungen:{finanzen:2},verlauf:[{gewinn}]});
    st.aktien[P].kurs=100000;
    const vorher=JSON.stringify(st), angebot=L.finanzierungsVergleich(st,P,1e6,56);
    assert.equal(JSON.stringify(st),vorher);
    assert.equal(angebot.empfehlung.art,art);
    for(const v of angebot.varianten) {
      const probe=L.klonen(st), p=probe.airlines[P], alt=p.geld, zins=L.kreditKostenTag(probe,P);
      if(v.kredit) assert.ok(L.kreditAufnehmen(probe,P,v.kredit));
      if(v.aktien) assert.ok(L.aktienVerkaufen(probe,P,P,v.aktien).ok);
      assert.ok(p.geld-alt>=1e6-0.01 && p.geld-alt<1001000);
      assert.equal(p.kredit,v.restschuld);
      assert.ok(Math.abs((L.kreditKostenTag(probe,P)-zins)-v.zinsTag)<1e-8);
      assert.ok(Math.abs(L.anteil(probe,P,P)-v.eigenDanach)<1e-8);
      assert.ok(Math.abs(v.dividenden-v.anteilGewinn*L.REGELN.dividende)<1e-8);
    }
  }
});
test("Finanzierung wahrt die Mehrheit, zeigt ungedeckten Bedarf und berücksichtigt den Händler bei der Gebühr",()=>{
  const st=neu({drehkreuz:"frankfurt"}),p=st.airlines[P],r=st.airlines.r1;
  p.abteilungen={finanzen:2};r.abteilungen={finanzen:1};
  p.geld=1e7;st.aktien[P].kurs=1e5;st.aktien[P].halter={[P]:52,boerse:48};
  const v=L.finanzierungsVergleich(st,P,1e6,56);
  assert.ok(v.varianten.some(x=>x.mehrheitVerloren));
  assert.equal(v.empfehlung.mehrheitVerloren,false);
  assert.equal(L.finanzierungsVergleich(st,P,1e10).empfehlung,null);
  assert.equal(L.finanzierungsVergleich(st,P,NaN),null);
  const preis=L.kaufKosten(st,"r1",P,1).kosten;
  assert.ok(L.kaufKosten(st,P,P,1).kosten<preis);
  r.abteilungen.finanzen=2;
  assert.equal(L.kaufKosten(st,"r1",P,1).kosten,L.kaufKosten(st,P,P,1).kosten);
});
test("Die Eingliederung blockiert den nächsten Kontrollkauf für Spieler und KI bis zum angekündigten Tag",()=>{
  for (const aid of [P,"r3"]) {
    const st=neu({drehkreuz:"frankfurt"}),k=st.airlines[aid];
    k.geld=1e8;k.abteilungen={finanzen:3};
    for (const id of ["r1","r2"]) {
      st.airlines[id].abteilungen={finanzen:1};
      assert.ok(L.aktienVerkaufen(st,id,id,60).ok);
    }
    const v=L.uebernahmeVorschau(st,aid,"r1",51);
    assert.ok(L.aktienKaufen(st,aid,"r1",51).ok);
    assert.equal(k.integrationBis,L.tagVon(st)+v.integrationTage);
    assert.ok(L.aktienKaufen(st,aid,"r2",10).ok);
    st.zeit=k.integrationBis-2;
    const vorher=JSON.stringify(st);
    assert.equal(L.aktienKaufen(st,aid,"r2",41).grund,"integration");
    assert.equal(JSON.stringify(st),vorher);
    st.zeit+=1;
    assert.ok(L.aktienKaufen(st,aid,"r2",41).ok);
    assert.equal(st.airlines.r2.weg.von,aid);
  }
});

test("Preisempfehlung richtet sich nach dem Streckengewinn und bleibt beim Verstellen stabil", () => {
  const st = neu({ drehkreuz: "frankfurt" });
  const plan = { a: "frankfurt", b: "rom", typ: "libelle", pa: "gate", pb: "vorfeld" };
  const norm = Math.round(L.ticket(L.entfernung(plan.a, plan.b)));
  const preise = L.ticketpreisWerte(norm);
  const gewinne = preise.map(ticketpreis => L.vorschau(st, P, { ...plan, ticketpreis }).gewinn);
  const optimum = preise[gewinne.indexOf(Math.max(...gewinne))];
  assert.equal(L.ticketpreisEmpfehlung(st, P, plan), optimum);
  const ohneFehler = L.REGELN.schaetzFehler;
  try {
    L.REGELN.schaetzFehler = SCHAETZ;
    const preis = L.ticketpreisEmpfehlung(st, P, plan);
    assert.ok(Math.abs(preis - optimum) <= optimum * 0.3);
    const { fid } = L.linieAnlegen(st, P, plan);
    for (const ticketpreis of [preise[0], preise.at(-1)]) {
      assert.ok(L.linienPreisSetzen(st, P, fid, ticketpreis));
      const vorher = JSON.stringify(st);
      assert.equal(L.ticketpreisEmpfehlung(st, P, { ...plan, fid, ticketpreis }), preis);
      assert.equal(JSON.stringify(st), vorher);
    }
    let fehler = Math.abs(preis - optimum);
    for (const stufe of [1, 2, 3]) {
      (st.airlines[P].abteilungen ||= {}).analyse = stufe;
      const abstand = Math.abs(L.ticketpreisEmpfehlung(st, P, { ...plan, fid }) - optimum);
      assert.ok(abstand <= fehler && abstand <= optimum * SCHAETZ[stufe]);
      fehler = abstand;
    }
  } finally {
    L.REGELN.schaetzFehler = ohneFehler;
  }
});

// Je Flughafen nur eine Homebase (Florian, 2026-12-01).
test("Homebase: jeder Flughafen hat höchstens eine Airline", () => {
  for (let i = 0; i < L.AIRLINES.length; i++) {
    const w = L.drehkreuzWahl(i);
    assert.ok(!w.vergeben[w.vorauswahl], "echte Heimat bleibt frei: " + L.AIRLINES[i].name);
    assert.ok(w.orte.filter((id) => !w.vergeben[id]).length >= 40);
    const st = L.neuesSpiel({ airline: i, drehkreuz: w.vorauswahl, seed: 5 });
    const basen = Object.values(st.airlines).map((a) => a.basis);
    assert.equal(new Set(basen).size, basen.length);
    for (const R of L.RIVALEN) assert.equal(w.vergeben[st.airlines[R.id].basis], st.airlines[R.id].name);
  }
  // Wer trotzdem einen vergebenen Ort angibt, verdrängt den Rivalen.
  const st = L.neuesSpiel({ airline: 2, drehkreuz: "london", seed: 5 });
  const basen = Object.values(st.airlines).map((a) => a.basis);
  assert.equal(new Set(basen).size, basen.length);
});
test("Homebase: alte Spielstände mit doppelter Homebase werden entflochten", () => {
  const st = L.neuesSpiel({ airline: 2, drehkreuz: "frankfurt", seed: 5 });
  st.airlines.r5.basis = "frankfurt";
  st.airlines.r19.basis = st.airlines.r22.basis;
  const neu = L.laden(JSON.stringify(st));
  const basen = Object.values(neu.airlines).map((a) => a.basis);
  assert.equal(new Set(basen).size, basen.length);
  assert.equal(neu.airlines[P].basis, "frankfurt");
  assert.equal(neu.airlines.r19.basis, st.airlines.r22.basis);   // wer zuerst in der Reihenfolge steht, bleibt
  assert.equal(L.STADT[neu.airlines.r5.basis].r, "europa");
});

test("Distanz bestimmt den Basistarif, freie Sitze bestimmen den Konkurrenzdruck", () => {
  const tarif = ziel => L.ticket(L.entfernung("frankfurt", ziel));
  assert.ok(tarif("rom") > tarif("london"));
  for (const typ of ["libelle", "a320"]) {
    const st = neu({ drehkreuz: "frankfurt", gegner: "leicht" });
    const plan = { a: "frankfurt", b: "rom", typ, pa: "gate", pb: "gate" };
    for (const [aid, ticketpreis] of [[P, 100], ["r1", 80]]) {
      st.airlines[aid].geld = 1e8;
      assert.ok(L.linieAnlegen(st, aid, { ...plan, ticketpreis }).ok);
    }
    st.zeit = 1;
    const markt = L.rechnung(st).angebote["frankfurt|rom"];
    if (typ === "libelle") {
      assert.ok(markt.every(e => e.auslastung > 0.999));
      assert.notEqual(L.assistenzHinweis(st)?.art, "wettbewerb");
    } else {
      assert.ok(markt.find(e => e.aid === P).auslastung < 0.9);
      assert.equal(L.assistenzHinweis(st)?.art, "wettbewerb");
    }
  }
});

test("Feriennachfrage, Flughafengröße und Saisonhinweis passen zur Strecke", () => {
  const st = neu({ drehkreuz: "frankfurt" });
  const n = (a, b, tag) => L.grundNachfrage(st, a, b, tag);
  const sommer = n("frankfurt", "palma", 8), winter = n("frankfurt", "palma", 22);
  assert.deepEqual(sommer, n("palma", "frankfurt", 8));
  assert.deepEqual(sommer,{spar:461,familie:390,geschaeft:147,geniesser:100});
  assert.ok(sommer.familie > 2 * winter.familie);
  assert.deepEqual(winter,{spar:71,familie:60,geschaeft:73,geniesser:16});
  assert.ok(L.summe(n("frankfurt", "london", 8)) > L.summe(n("innsbruck", "split", 8)));
  const palma = L.flughafenNachfrage(st, "palma", 8);
  assert.equal(palma.hochsaison, "Sommer");
  assert.equal(palma.saisonlage, "Hochsaison");
  assert.ok(palma.mix.familie > L.flughafenNachfrage(st, "palma", 22).mix.familie);
  assert.equal(L.flughafenNachfrage(st, "innsbruck", 22).hochsaison, "Winter");
  assert.equal(L.flughafenNachfrage(st, "frankfurt", 8).hochsaison, null);
});

test("Palmas Sommernachfrage konzentriert sich auf die Herkunftsmärkte", () => {
  const st = neu({ drehkreuz: "frankfurt" });
  const ziel = ort => L.flughafenNachfrage(st, ort, 8).topZiel;
  assert.equal(ziel("frankfurt"), "london");
  for (const ort of ["istanbul", "moskau", "rom", "paris"]) assert.notEqual(ziel(ort), "palma");
  const europa = L.ALLE.filter(c => c.r === "europa");
  assert.ok(europa.filter(c => ziel(c.id) === "palma").length < europa.length / 2);
});

test("Saisonpreise und Umsteiger auf Frankfurt–Palma tragen eine feste A320-Flotte", () => {
  function markt(anzahl, mitZubringer, tarif) {
    const st = neu({ drehkreuz: "frankfurt" }), ids = [];
    for (const a of Object.values(st.airlines)) a.flotte = [];
    Object.assign(st.airlines[P], { geld: 2e8, gates: 15, hq: 5 });
    function linie(ziel, typ, ticketpreis) {
      const r = L.linieAnlegen(st, P, { a: "frankfurt", b: ziel, pa: "gate", pb: "gate", typ, ticketpreis });
      assert.ok(r.ok);
      return r.fid;
    }
    for (let i = 0; i < anzahl; i++) ids.push(linie("palma", "a320", tarif));
    if (mitZubringer) for (const [ziel, preis] of [["hamburg", 65], ["berlin", 75], ["stockholm", 110]])
      linie(ziel, "a220", preis);
    return { st, ids };
  }
  function woche({ st, ids }, start) {
    let pax = 0, sitze = 0, umsteiger = 0, beste = 0;
    for (let i = start; i < start + 7; i++) {
      st.zeit = i;
      L.geaendert(st);
      const fluege = ids.map(id => L.rechnung(st).linien[id]);
      beste = Math.max(beste, Math.min(...fluege.map(e => e.auslastung)));
      for (const e of fluege) { sitze += 2 * e.kap; pax += e.gaeste; umsteiger += e.umsteiger; }
    }
    return { last: pax / sitze, beste, umsteiger };
  }
  const direkt = woche(markt(2, false, 251), 7), netz = woche(markt(2, true, 251), 7);
  assert.equal(direkt.umsteiger, 0);
  assert.ok(netz.umsteiger > 0 && netz.last > direkt.last && netz.beste > 0.999);
  assert.ok(woche(markt(1, true, 251), 21).last > 0.9);
  for (const [zeit, tarif, steigt] of [[7, 188, true], [21, 350, false]]) {
    const { st, ids } = markt(2, true, tarif);
    st.zeit = zeit;
    L.geaendert(st);
    const h = L.assistenzHinweis(st);
    assert.equal(h.art, "saison");
    const neu = h.optionen.find(o => o.id === "preis").preis;
    assert.equal(neu > tarif, steigt);
    assert.ok(L.assistenzHinweisGezeigt(st, h));
    const geladen = L.laden(JSON.stringify(st));
    assert.equal(L.flugzeugVon(geladen.airlines[P], ids[0]).linie.ticketpreis, tarif);
    assert.ok(L.assistenzAntwort(geladen, h, "preis"));
    assert.equal(L.flugzeugVon(geladen.airlines[P], ids[0]).linie.ticketpreis, neu);
    assert.equal(L.assistenzHinweis(geladen), null);
  }
  const {st} = markt(1, false, 251);
  assert.ok(L.summe(L.grundNachfrage(st, "frankfurt", "london", 8)) >
    L.summe(L.grundNachfrage(st, "frankfurt", "moskau", 8)));
});

test("Preissteuerung ist optional, respektiert Marktentscheidungen und schützt vor wiederholtem Unterbieten", () => {
  const st = neu({ drehkreuz: "frankfurt", gegner: "leicht" }), a = st.airlines[P];
  Object.assign(a, { hq: 3, gates: 10, geld: 1e8 });
  for (const x of Object.values(st.airlines)) x.flotte = [];
  const plan = { a: "frankfurt", b: "palma", typ: "a320", ticketpreis: 150, pa: "gate", pb: "gate" };
  const markt = L.paar(plan.a, plan.b);
  const { fid } = L.linieAnlegen(st, P, plan), f = L.flugzeugVon(a, fid);
  const r = st.airlines.r1;
  Object.assign(r, { hq: 3, gates: 10, geld: 1e8 });
  assert.ok(L.linieAnlegen(st, r.id, { ...plan, ticketpreis: 130 }).ok);
  for (const air of [a, r]) {
    while (air.flotte.length < 34) air.flotte.push({ ...air.flotte[0], id: air.id + air.flotte.length, linie: null });
    assert.equal(L.preissteuerungSetzen(st, air.id, true), false);
    air.flotte.push({ ...air.flotte[0], id: air.id + "35", linie: null });
  }
  assert.ok(L.preissteuerungSetzen(st, P, true));
  st.zeit = 7; L.geaendert(st); L.autopreiseTag(st);
  assert.equal(f.linie.ticketpreis, 150);
  assert.deepEqual(a.preissteuerung.offen, [markt]);
  assert.ok(r.preissteuerung.aktiv);
  assert.ok(L.preisregelSetzen(st, P, markt, "halten"));
  st.zeit++; L.geaendert(st); L.autopreiseTag(st);
  assert.equal(f.linie.ticketpreis, 150);
  assert.ok(L.preisregelSetzen(st, P, markt, "ertrag"));
  st.zeit++; L.geaendert(st); L.autopreiseTag(st);
  assert.ok(f.linie.ticketpreis > 150 && f.linie.ticketpreis <= 165);
  assert.equal(st.assistenzVerlauf.at(-1).tag, L.tagVon(st));
  assert.match(st.assistenzVerlauf.at(-1).text, /150 → 165 €/);
  const nachher = f.linie.ticketpreis;
  for (let i=0; i<6; i++) { st.zeit++; L.geaendert(st); L.autopreiseTag(st); }
  assert.equal(f.linie.ticketpreis, nachher);
  assert.ok(L.preissteuerungSetzen(st, P, false));
  const geladen = L.laden(JSON.stringify(st));
  assert.equal(geladen.airlines[P].preissteuerung.aktiv, false);
  assert.equal(geladen.airlines[P].preissteuerung.regeln[markt], "ertrag");
});

test("Alle Flughäfen haben einen Herkunftsmarkt und symmetrische Nachfrage in jeder Saison", () => {
  const st = neu({ drehkreuz: "frankfurt" });
  for (const ort of L.ALLE) {
    assert.match(ort.land, /^[a-z]{2}$/);
    for (const tag of [1, 8, 15, 22]) {
      const profil = L.flughafenNachfrage(st, ort.id, tag);
      assert.ok(L.STADT[profil.topZiel] && profil.topZiel !== ort.id);
      for (const gast of L.GAESTE) assert.ok(profil.mix[gast] > 0);
      for (const ziel of L.ALLE) {
        if (ort.id >= ziel.id) continue;
        const hin = L.grundNachfrage(st, ort.id, ziel.id, tag);
        const her = L.grundNachfrage(st, ziel.id, ort.id, tag);
        for (const gast of L.GAESTE) {
          assert.ok(Number.isFinite(hin[gast]) && hin[gast] >= 0);
          assert.ok(Math.abs(hin[gast] - her[gast]) < 1e-8);
        }
      }
    }
  }
});

test("Finanzabteilung und Börse erst ab 20 Flugzeugen, wer sie schon hat, behält sie", () => {
  const st = neu({ drehkreuz: "frankfurt" }), a = st.airlines[P];
  a.geld = 100000000;
  assert.equal(L.REGELN.finanzenAbFlotte, 20);
  assert.equal(L.abteilungSperre(a, "finanzen"), "flotte");
  assert.equal(L.abteilungKaufen(st, P, "finanzen").grund, "flotte");
  assert.equal(L.boerseOffen(st, P), false);
  assert.equal(L.aktienKaufen(st, P, st.reihenfolge.find((x) => x !== P), 1).ok, false);
  // Andere Abteilungen sperrt die Regel nicht.
  assert.equal(L.abteilungSperre(a, "analyse"), null);
  a.flotte = Array.from({ length: 19 }, (_, i) => ({ id: "t" + i, typ: "atr72" }));
  assert.equal(L.abteilungKaufen(st, P, "finanzen").grund, "flotte");
  a.flotte.push({ id: "t19", typ: "atr72" });
  assert.ok(L.abteilungKaufen(st, P, "finanzen").ok);
  assert.equal(L.boerseOffen(st, P), true);
  // Schrumpft die Flotte, bleibt die Abteilung, und die nächste Stufe hängt wie bisher nur am Hauptquartier.
  a.flotte = [];
  assert.equal(L.boerseOffen(st, P), true);
  assert.equal(L.abteilungSperre(a, "finanzen"), "hq");
  // Alter Spielstand mit Finanzen bei kleiner Flotte: nichts geht verloren.
  const alt = neu({ drehkreuz: "frankfurt" });
  alt.airlines[P].abteilungen = { eco: 1, finanzen: 1 };
  assert.equal(L.boerseOffen(alt, P), true);
});

test("Rivalen bauen die Finanzabteilung erst ab 20 Flugzeugen", () => {
  const st = neu({ drehkreuz: "frankfurt" }), gesehen = new Set();
  for (let d = 0; d < 60; d++) {
    tage(st, 1);
    for (const aid of st.reihenfolge) {
      const r = st.airlines[aid];
      if (aid === P || r.weg || !r.abteilungen?.finanzen || gesehen.has(aid)) continue;
      gesehen.add(aid);
      assert.ok(r.flotte.length >= L.REGELN.finanzenAbFlotte, r.name + " hat Finanzen mit " + r.flotte.length + " Flugzeugen");
    }
  }
});

test("Marktaufträge bleiben in Wartephasen bezahlbar, abrufbar und nur einmal abrechenbar", () => {
  const st = neu({ drehkreuz: "frankfurt" }), p = st.airlines[P];
  p.geld = -10000;
  st.tatTag = 120;
  st.zeit = 120;
  assert.equal(L.marktauftrag(st), null);
  st.zeit++;
  const o = L.marktauftrag(st);
  assert.equal(o.termin, 122);
  st.zeit += 9;
  assert.deepEqual(L.marktauftrag(st), o);
  assert.equal(L.marktstudieAbgeben(st, P, o.termin, o.von), null);
  const ziel = o.optionen.reduce((a,b) => a.reisende >= b.reisende ? a : b);
  assert.equal(L.marktstudieAbgeben(st, P, o.termin, ziel.ziel).praemie, 25000);
  assert.equal(p.geld, 15000);
  const geladen = L.laden(JSON.stringify(st));
  assert.equal(L.marktstudieAbgeben(geladen, P, o.termin, ziel.ziel), null);
  geladen.zeit += 2;
  assert.ok(L.marktauftrag(geladen));
});

test("Betriebsausbau wirkt auf die eigenen Kosten und ist bei kleinem Netz keine Pflicht", () => {
  const st = neu({ drehkreuz: "frankfurt" }), a = st.airlines[P];
  a.geld = 2e6;
  const r = L.linieAnlegen(st, P, { a: "frankfurt", b: "rom", typ: "libelle", pa: "gate", pb: "vorfeld" });
  assert.ok(r.ok);
  assert.equal(L.betriebsAusbau(st, P), null);
  const vorher = L.rechnung(st).linien[r.fid].kosten;
  const fix = L.fixkosten(st, a);
  const geld = a.geld;
  const tank = L.ausbauVorschau(st, P, "tanklager");
  assert.equal(tank.preis, 300000);
  assert.ok(L.abteilungKaufen(st, P, "tanklager").ok);
  assert.equal(geld - a.geld, tank.preis);
  assert.equal(L.fixkosten(st, a) - fix, 3000);
  const nachher = L.rechnung(st).linien[r.fid].kosten;
  assert.ok(Math.abs(nachher.kerosin / vorher.kerosin - 0.87) < 1e-8);
  assert.equal(nachher.gebuehr, vorher.gebuehr);
  assert.equal(L.abteilungKaufen(st, P, "tanklager").grund, "hq");
  assert.ok(L.abteilungKaufen(st, P, "wartung").ok);
  assert.equal(L.wartung(st, P, r.fid).intervall, 5);
});

// Routenplanung auf der Karte (2026-12-01): die Schätzung für die Streckenkarte.
test("Planung: Spanne der Gäste passt zur Vorschau, ohne Flugzeug nur die Einschätzung", () => {
  const st = neu();
  const o = L.angebote(st, "europa")[0];
  const ohne = L.planSchaetzung(st, P, { a: o.plan.a, b: o.plan.b });
  assert.ok(ohne.reisende[0] > 0 && ohne.reisende[1] >= ohne.reisende[0]);
  assert.equal(ohne.sitze, undefined);
  assert.ok(["hoch", "mittel", "niedrig"].includes(ohne.gebuehren));
  const s = L.planSchaetzung(st, P, o.plan), v = L.vorschau(st, P, o.plan);
  assert.ok(s.gaeste[0] <= s.gaeste[1] && s.gaeste[1] <= s.sitze);
  // Mit exakter Schätzung (Tests) ist die Spanne genau die belegten Sitze der Vorschau.
  assert.equal(s.gaeste[0], Math.round(v.auslastung * v.sitze.gesamt));
  for (const g of L.GAESTE) assert.ok(["du", "gleich", "rivale"].includes(s.tendenz[g].stufe));
});
test("Planung: unter Schätzfehler liegt die echte Zahl in der Spanne", () => {
  const alt = { ...L.REGELN.schaetzFehler };
  L.REGELN.schaetzFehler = { ...SCHAETZ };
  try {
    const st = neu();
    const o = L.angebote(st, "europa")[0];
    const s = L.planSchaetzung(st, P, o.plan);
    L.REGELN.schaetzFehler = alt;
    const echt = Math.round(L.vorschau(st, P, o.plan).auslastung * s.sitze);
    assert.ok(s.gaeste[0] <= echt + 1 && echt - 1 <= s.gaeste[1], s.gaeste + " / " + echt);
  } finally { L.REGELN.schaetzFehler = alt; }
});

test("Flughafenprofil zählt Fluggäste an beiden Enden und trennt sie vom Jahresverkehr", () => {
  const { st } = mitLinie({ drehkreuz: "frankfurt" });
  const frankfurt = L.flughafenVerkehr(st, "frankfurt");
  assert.equal(frankfurt.jahr, 61475563);
  assert.equal(frankfurt.tagesschnitt, Math.round(frankfurt.jahr / 366));
  assert.equal(frankfurt.ab + frankfurt.an, 0);
  L.vorruecken(st, 0.9);
  const alle = L.ALLE.map(ort => L.flughafenVerkehr(st, ort.id));
  const summe = feld => alle.reduce((wert, ort) => wert + ort[feld], 0);
  assert.ok(alle.every(ort => ort.jahr > 0 && ort.quelle));
  assert.ok(summe("ab") > 0);
  assert.ok(Math.abs(summe("ab") - summe("an")) < 0.00001);
  assert.equal(L.flughafenVerkehr(st, "frankfurt").jahr, frankfurt.jahr);
});

test("Regionalbetrieb, dauerhafte Lizenzen und geteilte Weltdrehkreuze", () => {
  const st=L.neuesSpiel({seed:7, startort:"hamburg", airline:2, gegner:"mittel"});
  const p=st.airlines[P];
  assert.equal(p.basis,null);
  assert.equal(p.gates,0);
  assert.equal(p.lizenz,1);
  assert.ok(st.reihenfolge.filter(id=>st.airlines[id].flotte.length).length >= 15);
  assert.ok(L.regionalstarts(st).length >= 2);
  assert.equal(L.zielMoeglich(st,P,"frankfurt","hamburg").grund,"lizenz");
  assert.equal(L.gateAnbauen(st,P).ok,false);
  const partner=st.reihenfolge.find(id=>st.airlines[id].basis && st.airlines[id].flotte.length);
  const hub=st.airlines[partner].basis;
  const gatesVorher=st.airlines[partner].gates;
  p.geld=1e8;
  const plan=(a,b)=>({a,b,typ:"libelle",pa:"vorfeld",pb:"vorfeld"});
  const ziele=L.ALLE.filter(c=>c.k===1 && c.id!=="hamburg").slice(0,15);
  // Ein zweites Flugzeug auf derselben Verbindung zählt auch in Gegenrichtung nur einmal.
  p.flotte=ziele.slice(0,6).map((c,i)=>({id:"test"+i,typ:"libelle",linie:plan("hamburg",c.id)}));
  p.flotte.push({id:"retour",typ:"libelle",linie:plan(ziele[0].id,"hamburg")});
  assert.equal(L.lizenzKaufen(st,P,2),false);
  p.flotte.push({id:"sieben",typ:"libelle",linie:plan(ziele[6].id,"hamburg")});
  const geld=p.geld;
  assert.ok(L.lizenzKaufen(st,P,2));
  assert.equal(p.geld,geld-600000);
  assert.equal(L.lizenzKaufen(st,P,2),false);
  assert.equal(L.homebaseSetzen(st,P,hub),false);
  assert.equal(L.lizenzKaufen(st,P,3),false);
  for(const c of ziele.slice(7)) p.flotte.push({id:c.id,typ:"libelle",linie:plan("hamburg",c.id)});
  assert.ok(L.lizenzKaufen(st,P,3));
  assert.equal(p.geld,geld-2600000);
  assert.equal(L.homebaseSetzen(st,P,hub),false);
  p.flotte[0].linie=plan(hub,"hamburg");
  L.geaendert(st);
  assert.equal(L.homebaseSetzen(st,P,"hamburg"),false);
  assert.ok(L.homebaseSetzen(st,P,hub));
  assert.equal(L.homebaseSetzen(st,P,hub),false);
  assert.ok(L.gateAnbauen(st,P).ok);
  assert.equal(st.airlines[partner].gates,gatesVorher);
  const geladen=L.laden(JSON.stringify(st));
  assert.equal(geladen.airlines[partner].basis,hub);
  assert.equal(geladen.airlines[P].basis,hub);
});
