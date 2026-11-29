// Regeln von Airlines (Gates und Stellplätze): node --test web/tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../airline/airline-logik.js");
const K = require("../airline/airline-karte.js");
const P = L.SPIELER;

const neu = (opt) => L.neuesSpiel(Object.assign({ seed: 7, gegner: "mittel", airline: 2 }, opt));
function mitLinie(opt) {
  const st = neu(opt);
  const o = L.angebote(st, "europa")[0];
  const r = L.linieAnlegen(st, P, o.plan);
  assert.ok(r.ok);
  return { st, fid: r.fid, plan: o.plan };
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
      assert.equal(L.STADT[o.plan.a].k, 1);
      assert.ok(L.STADT[o.plan.b].k <= 2);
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
  const vor = L.frei(st, ort, "gate", P), miete = L.miete(st, ort, "gate", P), preis = L.drehkreuzPreis(st, P, ort);
  assert.ok(L.drehkreuzKaufen(st, P, ort).ok);
  assert.equal(L.frei(st, ort, "gate", P), vor + L.REGELN.drehkreuzPlaetze.gate);
  assert.ok(L.miete(st, ort, "gate", P) < miete);
  assert.equal(L.drehkreuzMoeglich(st, "r1", ort), "vergeben");
  const zweiter = L.ALLE.find((c) => c.k === 2 && !L.flughafen(st, c.id).drehkreuz).id;
  assert.equal(L.drehkreuzPreis(st, P, zweiter), preis * L.REGELN.drehkreuzTeurer);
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

test("Ziele kommen nacheinander und bringen Belohnungen", () => {
  const st = neu();
  assert.equal(L.zielStand(st).id, "linie");
  L.linieAnlegen(st, P, L.angebote(st, "europa")[0].plan);
  const geld = st.airlines[P].geld;
  assert.equal(L.zielPruefen(st).id, "linie");
  assert.equal(st.airlines[P].geld, geld + L.REGELN.zielBelohnung[0]);
  assert.equal(L.zielStand(st).id, "gross");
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

test("Rivalen spielen mit: 150 Tage ohne Fehler, sie wachsen, kein Flughafen ist überbelegt, Anteile ergeben 100 %", () => {
  for (const gegner of ["leicht", "schwer"]) {
    const { st } = mitLinie({ gegner, seed: 11 });
    const vorher = st.reihenfolge.reduce((n, aid) => n + st.airlines[aid].flotte.length, 0);
    tage(st, 150);
    const aktiv = st.reihenfolge.filter((aid) => !st.airlines[aid].weg);
    assert.ok(aktiv.reduce((n, aid) => n + st.airlines[aid].flotte.length, 0) > vorher, gegner);
    assert.ok(aktiv.length >= 10, gegner);
    for (const c of L.ALLE) for (const art of L.ARTEN) {
      const b = L.belegung(st, c.id)[art].length, max = L.plaetzeGesamt(st, c.id, art) + (L.flughafen(st, c.id).drehkreuz ? L.REGELN.drehkreuzPlaetze[art] : 0);
      assert.ok(b <= max, `${c.id} ${art}: ${b} von ${max}`);
    }
    for (const aid of aktiv) {
      const summe = Object.values(st.aktien[aid].halter).reduce((x, y) => x + y, 0);
      assert.ok(Math.abs(summe - 100) < 0.05, aid + " Anteile " + summe);
      assert.ok(Number.isFinite(st.airlines[aid].geld));
    }
    assert.ok(st.aktien[P].verlauf.length > 30, "jede Aktie hat eine Kurve");
  }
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
