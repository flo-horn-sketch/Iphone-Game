// Ein kompletter, reproduzierbarer Lauf: node web/tests/wettbewerb.js Mischer 503 90
const L = require("../airline/airline-logik");
const { partie } = require("./probepartie");
const [profil = "Mischer", start = "503", laenge = "90"] = process.argv.slice(2);
const aktiv = new Map();
const reaktionen = { preisKI: 0, gateKI: 0, preisSpieler: 0, gateSpieler: 0 };
const beendet = [];
let duelle = 0, beideKI = 0, spielerAus = 0, kiAus = 0, beideAus = 0, letzterTag = 0;

function messen(st, tag) {
  letzterTag = tag;
  const markt = new Map(), heute = new Set();
  for (const id of st.reihenfolge) {
    const airline = st.airlines[id];
    if (airline.weg) continue;
    for (const f of airline.flotte) {
      if (!f.linie) continue;
      const strecke = L.paar(f.linie.a, f.linie.b);
      if (!markt.has(strecke)) markt.set(strecke, new Set());
      markt.get(strecke).add(id);
    }
  }
  for (const [strecke, anbieter] of markt) {
    const ids = [...anbieter].sort();
    for (const [i, a] of ids.entries()) {
      for (const b of ids.slice(i + 1)) {
        const id = [strecke, a, b].join(":");
        heute.add(id);
        if (aktiv.has(id)) continue;
        aktiv.set(id, { strecke, a, b, seit: tag });
        if (tag > 1) {
          duelle++;
          if (a !== L.SPIELER && b !== L.SPIELER) beideKI++;
        }
      }
    }
  }
  for (const [id, x] of aktiv) {
    if (heute.has(id)) continue;
    aktiv.delete(id);
    if (x.seit === 1) continue; // Die Anfangsdauer bereits bestehender Duelle ist unbekannt.
    beendet.push(tag - x.seit);
    const raus = [x.a, x.b].filter(a => !markt.get(x.strecke)?.has(a));
    if (raus.length === 2) beideAus++;
    else if (raus[0] === L.SPIELER) spielerAus++;
    else kiAus++;
  }
}

const { st } = partie("mittel", Number(start), Number(laenge), "europa", messen, profil, (art, ausloeser) => {
  reaktionen[art + (ausloeser === L.SPIELER ? "Spieler" : "KI")]++;
});
console.log(JSON.stringify({ profil, seed: Number(start), letzt: letzterTag, duelle, beideKI, ende: beendet,
  spielerAus, kiAus, beideAus, wert: Math.round(L.firmenwert(st, L.SPIELER)), platz: st.platz, reaktionen }));
