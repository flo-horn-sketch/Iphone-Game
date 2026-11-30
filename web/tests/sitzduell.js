// Kontrollversuch: node web/tests/sitzduell.js
// Zwei identische Airlines ohne Zubringer. Der Rivale hält Service und Preis auf Stufe 1.
const L = require("../airline/airline-logik.js");
const tage = [4, 11, 18, 25];
const preise = ["angreifen", "normal", "abschoepfen"];

function duell() {
  const st = L.neuesSpiel({ seed: 100, gegner: "mittel" });
  const spieler = L.SPIELER;
  const rivale = st.reihenfolge.find(id => id !== spieler);
  st.reihenfolge = [spieler, rivale];
  st.airlines[rivale] = { ...structuredClone(st.airlines[spieler]), id: rivale };
  st.flughaefen = {};
  return st;
}

function einsetzen(st, typ, von, nach, kabine) {
  for (const id of st.reihenfolge) {
    const airline = st.airlines[id];
    for (const key of Object.keys(airline.dienst)) airline.dienst[key] = { sitz: 1, essen: 1 };
    airline.flotte = [{
      id: id + "1", typ, kabine,
      linie: { a: von, b: nach, pa: "gate", pb: "gate", stufe: "normal" },
    }];
  }
  L.geaendert(st);
}

function besteWahl(st, klassen) {
  const airline = st.airlines[L.SPIELER];
  const flugzeug = airline.flotte[0];
  let beste;
  for (const sitz of [0, 1, 2]) {
    for (const klasse of klassen) L.dienstSetzen(st, L.SPIELER, klasse, "sitz", sitz);
    for (const preis of preise) {
      flugzeug.linie.stufe = preis;
      let gewinn = 0;
      for (const tag of tage) {
        st.zeit = tag - 1;
        L.geaendert(st);
        gewinn += L.berechnen(st, tag).linien[flugzeug.id].gewinn / tage.length;
      }
      if (!beste || gewinn > beste.gewinn) beste = { sitz, preis, gewinn };
    }
  }
  return beste;
}

function erfassen(ergebnisse, gruppe, wahl) {
  const zeile = ergebnisse[gruppe] ||= { strecken: 0, profitabel: 0, sitz: [0,0,0], preis: [0,0,0] };
  zeile.strecken++;
  if (wahl.gewinn <= 0) return;
  zeile.profitabel++;
  zeile.sitz[wahl.sitz]++;
  zeile.preis[preise.indexOf(wahl.preis)]++;
}

const st = duell();
const ergebnisse = {};
for (const [i, von] of L.ALLE.entries()) {
  for (const nach of L.ALLE.slice(i+1)) {
    if (von.r !== "europa" && nach.r !== "europa") continue;
    const km = L.entfernung(von.id, nach.id);
    if (km < 300) continue;
    if (km <= 6000 && L.kannStrecke("a320", von.id, nach.id)) {
      einsetzen(st, "a320", von.id, nach.id, { business: 0, first: 0 });
      const gruppe = km < 1500 ? "A320 kurz" : km < 3000 ? "A320 mittel" : "A320 lang";
      erfassen(ergebnisse, gruppe, besteWahl(st, [km < 3000 ? "kurzEco" : "langEco"]));
    }
    if (km < 3000 || von.k < 2 || nach.k < 2 || von.w + nach.w < 0.9) continue;
    if (!L.kannStrecke("albatros", von.id, nach.id)) continue;
    for (const klassen of [["langBusiness"], ["first"], ["langBusiness", "first"]]) {
      einsetzen(st, "albatros", von.id, nach.id, { business: 0.25, first: 0.05 });
      erfassen(ergebnisse, "787 "+klassen.join("+"), besteWahl(st, klassen));
    }
  }
}
console.log(JSON.stringify(ergebnisse, null, 2));
