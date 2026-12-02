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
if (!['Regional', 'Premium'].includes(strategie) || !Number.isSafeInteger(Number(seed))) {
  throw Error('Strategie Regional oder Premium und ganzzahliger Seed erforderlich.');
}
const s = L.neuesSpiel({seed:Number(seed), kernnetz:true, gegner:'mittel', startort:'bruessel',airline:{name:'Taunus Air'}});
const p=s.airlines.p, merk={};
const erster=L.angebote(s,'europa')[0];
if(!erster || !L.linieAnlegen(s,'p',erster.plan).ok) throw Error('Startlinie');
let zwanzig=null, sieg=null;
for(let tag=1;tag<=360 && !s.ende;tag++){
  if(tag%2===0){
    const n=L.lizenzStand(p).naechste;
    if(n && p.geld>n.preis+750000) L.lizenzKaufen(s,'p',p.lizenz+1);
    if(!p.basis && p.lizenz===3) for(const c of L.ALLE) if(L.homebaseSetzen(s,'p',c.id)) break;
    kauf(L,s,p);
    botZug(s,{merk,strategie});
    for(const f of p.flotte.filter(f=>f.linie && (tag-f.seit)%6<2)){
      const l=f.linie, grund=L.ticket(L.entfernung(l.a,l.b));
      const faktoren=strategie==='Premium'?[1.1,1.2,1.35]:[0.95,1.05,1.15];
      const plan={...l,typ:f.typ,fid:f.id};
      const preise=faktoren.map(k=>Math.round(grund*k));
      const beste=preise.map(ticketpreis=>({ticketpreis,g:L.wirkung(s,'p',{...plan,ticketpreis}).delta})).sort((a,b)=>b.g-a.g)[0];
      if(beste.g>0) L.linienPreisSetzen(s,'p',f.id,beste.ticketpreis);
    }
  }
  const o=L.marktauftrag(s);
  if(o)L.marktstudieAbgeben(s,'p',o.termin,o.optionen.reduce((a,b)=>a.reisende>=b.reisende?a:b).ziel);
  L.vorruecken(s,1);if(s.auktion)L.auktionAuto(s);
  if(zwanzig===null && p.flotte.length>=20)zwanzig=tag;
  if(L.platz(s)===1)sieg=tag;
  if(tag%10===0||sieg||s.ende)console.log(JSON.stringify({tag,strategie,seed,zwanzig,sieg,rang:L.platz(s),flotte:p.flotte.length}));
  if(sieg)break;
}
