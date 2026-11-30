// Reproduzierbare HQ-Partie: node web/tests/hq-balance.js mittel 100 300 25
// Für eine kleine Vergleichsgruppe den letzten Parameter auf fünf Rivalen setzen.
const L = require("../airline/airline-logik");
const { partie } = require("./probepartie");
const [grad="mittel", seedText="100", tageText="300", rivalenText="25", kaufstrategie="aus"] = process.argv.slice(2);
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
if (!["an","aus"].includes(kaufstrategie)) throw Error("Kaufstrategie: an oder aus");
const uebernahmen=[];
const run=partie(grad,seed,tage,"europa",(st,t)=>{
  const p=st.airlines[L.SPIELER];
  // Ein wachsender Spieler bietet bei Geldbedarf Anteile an und hält mindestens die Hälfte.
  if(t%14===0 && p.abteilungen?.finanzen && p.geld<4e6 && L.anteil(st,p.id,p.id)>50)
    L.aktienVerkaufen(st,p.id,p.id,Math.min(5,L.anteil(st,p.id,p.id)-50));
  // Vergleichbare Spielerstrategie: freie Mittel in ein bezahlbares, profitables
  // Netz investieren, wenn sich der Kauf binnen 85 Spieltagen amortisieren kann.
  if (kaufstrategie==="an" && t%7===0 && p.abteilungen?.finanzen>=3) {
    let best=null;
    for (const ziel of Object.values(st.airlines)) {
      if (ziel===p || ziel.weg) continue;
      const fehlt=L.REGELN.mehrheit-L.anteil(st,p.id,ziel.id);
      if (fehlt<=0 || L.aktienKaufbar(st,p.id,ziel.id)<fehlt) continue;
      const v=L.uebernahmeVorschau(st,p.id,ziel.id,fehlt);
      if (!v || v.gesperrtBis || v.eigenerAnteil<40 || v.kosten>p.geld-Math.max(500000,p.geld*0.2)) continue;
      const woche=ziel.verlauf.slice(-7);
      const ertrag=woche.reduce((sum,x)=>sum+x.gewinn,0)/Math.max(1,woche.length);
      const rendite=ertrag*(1-v.verduennung/100)/Math.max(1,v.kosten);
      if (rendite>1/85 && (!best || rendite>best.rendite)) best={ziel,fehlt,rendite};
    }
    if (best) L.aktienKaufen(st,p.id,best.ziel.id,best.fehlt);
  }
  hqTage[p.hq] ??= t;
  const alle=Object.values(st.airlines), rivalen=alle.filter(a=>a.id!==p.id && !a.weg);
  if(rivalen.some(a=>L.anteil(st,a.id,p.id)>0)) erfolge.anlageInSpieler=true;
  for (const ziel of alle.filter(a=>a.weg?.grund==="uebernommen")) {
    if (ziel.weg.von!==p.id) erfolge.uebernahmeDurchRivalen=true;
    if (!uebernahmen.some(k=>k.ziel===ziel.id)) uebernahmen.push({tag:ziel.weg.tag,kaeufer:ziel.weg.von,ziel:ziel.id});
  }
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
  const aktiv=alle.filter(a=>!a.weg);
  const finanzierung={kredit:aktiv.filter(a=>a.kredit>1).length,
    fremdaktionaere:aktiv.filter(a=>L.anteil(st,a.id,a.id)<99.99).length,
    beides:aktiv.filter(a=>a.kredit>1 && L.anteil(st,a.id,a.id)<99.99).length};
  // Vergleich aus echten Bilanzen: Nettofinanzierung für einen oder drei A350.
  // Nur eine Vorschau; die Entscheidung verändert die Testpartie nicht.
  const kapitalvergleich=t>=150 ? aktiv.map(a=>{
    const projekte=[1,3].map(anzahl=>{
      const v=L.finanzierungsVergleich(st,a.id,anzahl*L.TYPEN.a350.preis);
      const w=v.empfehlung;
      return {bedarf:v.betrag,wahl:w?.art ?? null,kredit:w?.kredit,aktien:w?.aktien,
        kosten:w?.kosten,zinsTag:w?.zinsTag,varianten:v.varianten.filter(x=>x.art!=="mischung")};
    });
    return {aid:a.id,gewinnTag:a.verlauf.slice(-7).reduce((sum,x)=>sum+x.gewinn,0)/Math.max(1,Math.min(7,a.verlauf.length)),
      firmenwert:L.firmenwert(st,a.id),kasse:a.geld,schulden:a.kredit,eigen:L.anteil(st,a.id,a.id),projekte};
  }) : [];
  messungen.push({t,finanzierung,kapitalvergleich,platz:L.platz(st),flotte:p.flotte.length,spitze:Math.max(0,...rivalen.map(a=>a.flotte.length)),
    aktiv:rivalen.length,liquiditaet:p.geld,strecken,auslastung:sitzkm ? paxkm/sitzkm : 0});
});
console.log(JSON.stringify({fassung:6,kaufstrategie,grad,seed,rivalen,tage,hqTage,erfolge,uebernahmen,messungen,letzteWoche:wochenSitzKm && messungen.some(m=>m.t===tage) ? wochenPaxKm/wochenSitzKm : null,ende:run.ende}));
