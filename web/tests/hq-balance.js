// Reproduzierbare HQ-Partie: node web/tests/hq-balance.js mittel 100 300 25
// Für eine kleine Vergleichsgruppe den letzten Parameter auf fünf Rivalen setzen.
const L = require("../airline/airline-logik");
const { partie } = require("./probepartie");
const [grad="mittel", seedText="100", tageText="300", rivalenText="25"] = process.argv.slice(2);
const seed = Number(seedText), tage = Number(tageText), rivalen = Number(rivalenText);
if (!L.GEGNER[grad] || !Number.isInteger(seed) || !Number.isInteger(tage) || tage<1 ||
    !Number.isInteger(rivalen) || rivalen<1 || rivalen>L.RIVALEN.length) throw Error("Ungültige Testparameter");
process.env.HQ_START = "1";
if (rivalen < L.RIVALEN.length) {
  const feld=L.RIVALEN.slice();
  L.RIVALEN.splice(0,feld.length,...Array.from({length:rivalen},(_,i)=>feld[(seed+i)%feld.length]));
}
const messungen=[], hqTage={}, erfolge={anlageInSpieler:false,uebernahmeDurchRivalen:false};
let wochenPaxKm=0, wochenSitzKm=0;
const run=partie(grad,seed,tage,"europa",(st,t)=>{
  const p=st.airlines[L.SPIELER];
  // Ein wachsender Spieler bietet bei Geldbedarf Anteile an und hält mindestens die Hälfte.
  if(t%14===0 && p.abteilungen?.finanzen && p.geld<4e6 && L.anteil(st,p.id,p.id)>50)
    L.aktienVerkaufen(st,p.id,p.id,Math.min(5,L.anteil(st,p.id,p.id)-50));
  hqTage[p.hq] ??= t;
  const alle=Object.values(st.airlines), rivalen=alle.filter(a=>a.id!==p.id && !a.weg);
  if(rivalen.some(a=>L.anteil(st,a.id,p.id)>0)) erfolge.anlageInSpieler=true;
  if(alle.some(a=>a.weg?.grund==="uebernommen" && a.weg.von!==p.id)) erfolge.uebernahmeDurchRivalen=true;
  const stichtag=[50,150,tage].includes(t);
  if (!stichtag && t<tage-6) return;
  const fl=Object.values(L.rechnung(st).linien), sitzkm=fl.reduce((s,e)=>s+2*e.kap*e.km,0);
  const paxkm=fl.reduce((s,e)=>s+e.gaeste*e.km,0);
  if (t>=tage-6) { wochenPaxKm+=paxkm; wochenSitzKm+=sitzkm; }
  if (!stichtag) return;
  const strecken=[[0,1500],[1500,4000],[4000,Infinity]].map(([ab,bis])=>{
    const gruppe=fl.filter(e=>e.km>=ab && e.km<bis);
    return {linien:gruppe.length,pax:gruppe.reduce((s,e)=>s+e.gaeste,0),umsatz:gruppe.reduce((s,e)=>s+e.einnahmen,0),gewinn:gruppe.reduce((s,e)=>s+e.gewinn,0)};
  });
  messungen.push({t,platz:L.platz(st),flotte:p.flotte.length,spitze:Math.max(0,...rivalen.map(a=>a.flotte.length)),
    aktiv:rivalen.length,liquiditaet:p.geld,strecken,auslastung:sitzkm ? paxkm/sitzkm : 0});
});
console.log(JSON.stringify({fassung:6,grad,seed,rivalen,tage,hqTage,erfolge,messungen,letzteWoche:wochenSitzKm && messungen.some(m=>m.t===tage) ? wochenPaxKm/wochenSitzKm : null,ende:run.ende}));
