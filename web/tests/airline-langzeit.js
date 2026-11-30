// Lange Simulationen von Airlines (rund vier Minuten). Laufen NICHT bei der Veröffentlichung.
// Von Hand starten: node --test web/tests/airline-langzeit.js
// Der Dateiname endet mit Absicht nicht auf .test.js, damit der Filter der Veröffentlichung ihn nicht erfasst.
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

test("Rivalen ohne Linie dort bieten mit, wenn sie eine lohnende Linie für das Gate haben, und eröffnen sie nach dem Sieg", () => {
  let fremdeSieger = 0, eroeffnet = 0;
  for (const seed of [3, 7]) {
    const st = neu({ seed });
    L.linieAnlegen(st, P, L.angebote(st, "europa")[0].plan);
    const vorher = {};
    for (let d = 0; d < 160; d++) {
      for (const x of st.ausschreibungen || []) if (!vorher[x.stadt]) { const b = L.belegung(st, x.stadt); vorher[x.stadt] = new Set(b.gate.concat(b.vorfeld).map((y) => y.aid)); }
      const bis = st.meldungen.length ? st.meldungen[st.meldungen.length - 1].id : 0;
      tage(st, 1);
      for (const m of st.meldungen) if (m.id > bis && m.art === "versteigerung" && vorher[m.stadt]) {
        if (!vorher[m.stadt].has(m.aid)) {
          fremdeSieger++;
          if (st.airlines[m.aid].flotte.some((f) => f.linie && f.linie.b === m.stadt && f.linie.pb === "gate")) eroeffnet++;
        }
        delete vorher[m.stadt];
      }
    }
  }
  assert.ok(fremdeSieger > 0, "kein Rivale ohne Linie dort hat je ein Gate ersteigert");
  assert.ok(eroeffnet >= fremdeSieger * 0.8, "Rivalen müssen ihr ersteigertes Gate gleich mit einer Linie nutzen");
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

test("Abwehr: Rivalen kaufen eigene Anteile zurück, aber nie so viele, dass eine Übernahme unmöglich wird", () => {
  const st = neu({ gegner: "schwer" });
  st.airlines[P].geld = 5e8;
  const ziel = "r1";
  L.aktienKaufen(st, P, ziel, 20);
  st.airlines[ziel].geld = 5e8;
  tage(st, 40);
  if (!st.airlines[ziel].weg) {
    assert.ok(L.anteil(st, ziel, ziel) <= 45.01, "Gründer halten " + L.anteil(st, ziel, ziel));
    assert.ok(L.anteil(st, P, ziel) + L.aktienKaufbar(st, P, ziel) >= L.REGELN.mehrheit);
  }
});

test("Drei Schwierigkeitsgrade: Auf Leicht wachsen die Rivalen langsamer als auf Schwer", () => {
  const summe = (stufe) => {
    const st = neu({ gegner: stufe, seed: 21 });
    tage(st, 120);
    return st.reihenfolge.filter((a) => a !== P).reduce((x, a) => x + L.firmenwert(st, a), 0);
  };
  const leicht = summe("leicht"), schwer = summe("schwer");
  assert.ok(schwer > leicht * 1.3, `leicht ${Math.round(leicht / 1e6)} Mio, schwer ${Math.round(schwer / 1e6)} Mio`);
  assert.ok(L.GEGNER.leicht.jagd === 0 && L.GEGNER.schwer.jagd === 1);
});

test("Spielstand bleibt klein: Rivalen merken sich nur 40 Tage, der Spieler 200", () => {
  const st = L.neuesSpiel({ seed: 5, gegner: "mittel" });
  L.linieAnlegen(st, L.SPIELER, L.angebote(st, "europa")[0].plan);
  for (let d = 0; d < 60; d++) { L.vorruecken(st, 1); while (st.auktion) { while (L.auktionKi(st)); L.auktionEnde(st); } }
  for (const aid of st.reihenfolge) assert.ok(st.airlines[aid].verlauf.length <= (aid === L.SPIELER ? 200 : 40));
  assert.ok(st.airlines[L.SPIELER].verlauf.length > 40);
  const neu = L.laden(JSON.stringify(st));
  assert.ok(neu && neu.version === 5);
});

test("Große Flugzeuge: Großraum nur an großen Flughäfen, A380 nur an Weltdrehkreuzen", () => {
  const st = neu();
  st.airlines[P].geld = 1e9;
  const k1 = L.ALLE.find((c) => c.k === 1).id, k2 = L.ALLE.find((c) => c.k === 2).id, k3 = L.ALLE.filter((c) => c.k === 3).map((c) => c.id);
  const plan = (typ, a, b) => ({ a, b, typ, pa: "gate", pb: "gate", stufe: "normal" });
  assert.equal(L.pruefen(st, P, plan("albatros", k1, k3[0])), "gross");
  assert.notEqual(L.pruefen(st, P, plan("albatros", k2, k3[0])), "gross");
  assert.equal(L.pruefen(st, P, plan("a380", k2, k3[0])), "welt");
  assert.ok(!["gross", "welt"].includes(L.pruefen(st, P, plan("a380", k3[0], k3[1]))));
  assert.equal(L.landeGrund("a320", k1), null);
  // Auch die Rivalen halten sich daran.
  for (let d = 0; d < 120; d++) { L.vorruecken(st, 1); if (st.auktion) L.auktionAuto(st); }
  for (const aid of st.reihenfolge) for (const f of st.airlines[aid].flotte) if (f.linie) assert.ok(L.kannStrecke(f.typ, f.linie.a, f.linie.b), aid + " " + f.typ + " " + f.linie.a + "-" + f.linie.b);
});

test("Chancen: leiser Hinweis erst nach drei Tagen ohne Handlung, nicht doppelt und nur in den ersten Wochen", () => {
  const { st } = mitLinie();
  st.airlines[P].geld = 5000000;
  assert.equal(L.chance(st), null, "direkt nach einer Handlung kommt kein Hinweis");
  tage(st, 4);
  const c = L.chance(st);
  assert.ok(c && c.text && ["preis", "platz", "drehkreuz", "linie"].includes(c.art), "nach vier ruhigen Tagen mit voller Kasse gibt es einen Hinweis");
  L.chanceGezeigt(st, c);
  assert.equal(L.chance(st), null, "nicht gleich der nächste Hinweis");
  tage(st, 4);
  const d = L.chance(st);
  assert.ok(!d || d.key !== c.key || d.sig !== c.sig, "derselbe Hinweis kommt bei gleicher Lage nicht noch einmal");
  // Eine Handlung des Spielers setzt die Wartezeit zurück.
  const f = st.airlines[P].flotte[0];
  assert.ok(L.preisStufe(st, P, f.id, f.linie.stufe === "normal" ? "abschoepfen" : "normal"));
  assert.equal(st.tatTag, L.tagVon(st));
  assert.equal(L.chance(st), null);
  tage(st, 30);
  assert.equal(L.chance(st), null, "nach Tag 30 kommen keine Hinweise mehr");
});

test("Revier: Ein Rivale kündigt an, auf einer Strecke des Spielers an seinem eigenen Flughafen einzusteigen", () => {
  const alt = { ...L.REGELN };
  try {
    L.REGELN.revier = 100;
    const { st } = mitLinie();
    st.airlines[P].geld = 50000000;
    tage(st, 31);
    let gefunden = null;
    for (const aid of st.reihenfolge) {
      const r = st.airlines[aid];
      if (aid === P || r.weg || !r.flotte.some((f) => f.linie && (f.linie.a === r.basis || f.linie.b === r.basis))) continue;
      if (r.ki && r.ki.einstieg) continue;
      // Der Spieler eröffnet eine lohnende Strecke ab der Basis dieses Rivalen, die der Rivale selbst nicht fliegt.
      const eigene = new Set(r.flotte.filter((f) => f.linie).map((f) => L.paar(f.linie.a, f.linie.b)));
      const ziel = L.ALLE.map((c) => c.id).filter((c) => c !== r.basis && !eigene.has(L.paar(r.basis, c)))
        .map((c) => ({ c, rat: L.rat(st, P, r.basis, c, null) })).filter((x) => x.rat && x.rat.v.gewinn > 20000 && !x.rat.plan.fid)[0];
      if (!ziel || !L.linieAnlegen(st, P, ziel.rat.plan).ok) continue;
      r.geld = Math.max(r.geld, 30000000);
      r.ki.revier = 0;
      assert.equal(L.kiRevier(st, aid, 5), false, "vor Tag 31 bleibt der Start, wie er ist");
      if (L.kiRevier(st, aid, L.tagVon(st))) { gefunden = { aid, r }; break; }
    }
    assert.ok(gefunden, "mindestens ein Rivale verteidigt sein Revier");
    const x = gefunden.r.ki.einstieg;
    assert.ok(x && x.revier, "der Einstieg ist angekündigt und nennt den Flughafen");
    assert.equal(x.ab, L.tagVon(st) + L.REGELN.einstiegVorlauf);
    assert.equal(L.kiRevier(st, gefunden.aid, L.tagVon(st)), false, "nicht zwei Ankündigungen zugleich");
  } finally { Object.assign(L.REGELN, alt); }
});
