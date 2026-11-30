// node web/tests/strategien.js [Tage] [Partien] [Strategie]
const L = require("../airline/airline-logik");
const { partie } = require("./probepartie");
const tage = Number(process.argv[2] || 300);
const anzahl = Number(process.argv[3] || 6);
const strategien = process.argv[4] ? [process.argv[4]] : ["Billig","Regional","Premium","Urlaub","Netzwerk","Mischer"];
for (const strategie of strategien) {
  const werte = [];
  for (let i=0; i<anzahl; i++) {
    const {st}=partie("mittel",100+7*i,tage,"europa",null,strategie);
    werte.push(Math.round(L.firmenwert(st,L.SPIELER)/100000)/10);
  }
  console.log(strategie, "Firmenwerte in Mio.", werte.join(" / "));
}
