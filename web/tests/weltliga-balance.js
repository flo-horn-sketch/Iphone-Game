const L = require('../airline/airline-logik');
const { botZug } = require('./probepartie');
// Gleiche Übernahmestrategie für beide Spielweisen aus der archivierten Weltliga-Probepartie.
function kauf(L, st, p) {
  if (p.weg || p.flotte.length < 20) return;
  const gewinn = p.verlauf.slice(-7).reduce((sum, tag) => sum + tag.gewinn, 0) / 7;
  if (gewinn <= 0) return;
  const finanzen = p.abteilungen?.finanzen || 0;
  if (finanzen < 3) {
    const ausbau = L.ABTEILUNGEN.finanzen.stufen[finanzen];
    if (ausbau.abHq > p.hq) {
      if (p.geld > L.HQ_STUFEN[p.hq].preis + 750000) L.hqAusbauen(st, "p");
    } else if (p.geld > ausbau.preis + 300000) {
      L.abteilungKaufen(st, "p", "finanzen");
    }
    return;
  }
  const kandidaten = [];
  for (const id of st.reihenfolge) {
    const ziel = st.airlines[id];
    if (id === "p" || ziel.weg) continue;
    const pct = 51 - L.anteil(st, "p", id);
    if (pct <= 0 || L.aktienKaufbar(st, "p", id) < pct) continue;
    const kosten = L.kaufKosten(st, "p", id, pct).kosten;
    const ertrag = ziel.verlauf.slice(-7).reduce((sum, tag) => sum + tag.gewinn, 0) / 7;
    if (ertrag > 0 && kosten / ertrag < 90 && kosten <= p.geld - 300000) {
      kandidaten.push({id, pct, tage: kosten / ertrag});
    }
  }
  kandidaten.sort((a,b) => a.tage - b.tage);
  if (kandidaten.length) L.aktienKaufen(st, "p", kandidaten[0].id, kandidaten[0].pct);
}
// Aufruf: node web/tests/weltliga-balance.js Regional 31
const [strategie = 'Regional', seed = '31'] = process.argv.slice(2);
if (!['Regional', 'Premium', 'Organisch'].includes(strategie) || !Number.isSafeInteger(Number(seed))) {
  throw Error('Strategie Regional, Premium oder Organisch und ganzzahliger Seed erforderlich.');
}
const st = L.neuesSpiel({
  seed: Number(seed), kernnetz: true, gegner: "mittel", startort: "bruessel",
  airline: {name: "Taunus Air"},
});
const spieler = st.airlines.p;
const merk = {};
const erster = L.angebote(st, "europa")[0];
if (!erster || !L.linieAnlegen(st, "p", erster.plan).ok) throw Error("Keine Startlinie");

let zwanzig = null;
let sieg = null;
for (let tag = 1; tag <= 360 && !st.ende; tag++) {
  if (tag % 2 === 0) {
    const lizenz = L.lizenzStand(spieler).naechste;
    if (lizenz && spieler.geld > lizenz.preis + 750000) {
      L.lizenzKaufen(st, "p", spieler.lizenz + 1);
    }
    if (!spieler.basis && spieler.lizenz === 3) {
      for (const ort of L.ALLE) {
        if (L.homebaseSetzen(st, "p", ort.id)) break;
      }
    }
    if (strategie !== "Organisch") kauf(L, st, spieler);
    botZug(st, {merk, strategie});
    const faktoren = strategie === "Premium" ? [1.1, 1.2, 1.35] : [0.95, 1.05, 1.15];
    for (const f of spieler.flotte) {
      if (!f.linie || (tag - f.seit) % 6 >= 2) continue;
      const grund = L.ticket(L.entfernung(f.linie.a, f.linie.b));
      const plan = {...f.linie, typ: f.typ, fid: f.id};
      const preise = faktoren.map(faktor => Math.round(grund * faktor));
      const ergebnisse = preise.map(ticketpreis => ({
        ticketpreis, gewinn: L.wirkung(st, "p", {...plan, ticketpreis}).delta,
      }));
      ergebnisse.sort((a,b) => b.gewinn - a.gewinn);
      if (ergebnisse[0].gewinn > 0) L.linienPreisSetzen(st, "p", f.id, ergebnisse[0].ticketpreis);
    }
  }
  const auftrag = L.marktauftrag(st);
  if (auftrag) {
    const beste = auftrag.optionen.reduce((a,b) => a.reisende >= b.reisende ? a : b);
    L.marktstudieAbgeben(st, "p", auftrag.termin, beste.ziel);
  }
  L.vorruecken(st, 1);
  if (st.auktion) L.auktionAuto(st);
  if (zwanzig === null && spieler.flotte.length >= 20) zwanzig = tag;
  const rang = L.platz(st);
  if (rang === 1) sieg = tag;
  if (tag % 10 === 0 || sieg || st.ende) {
    console.log(JSON.stringify({tag, strategie, seed, zwanzig, sieg, rang, flotte: spieler.flotte.length}));
  }
  if (sieg) break;
}
