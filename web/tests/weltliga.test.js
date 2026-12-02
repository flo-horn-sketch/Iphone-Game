const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../airline/airline-logik");
const spiel = () => L.neuesSpiel({seed:31, kernnetz:true, startort:"bruessel", airline:{name:"Taunus Air"}});
test("Kernnetze und feste Angebote überstehen das Laden", () => {
  const s=L.laden(JSON.stringify(spiel()));
  assert.equal(s.airlines.p.flotte.length,0);
  for (const id of s.reihenfolge.slice(1)) {
    const a=s.airlines[id];
    const netz=new Set(a.flotte.map(f=>L.paar(f.linie.a,f.linie.b)));
    assert.ok(netz.size>0);
    assert.equal(a.streckenLimit,netz.size+Math.max(1,Math.round(netz.size/4)));
    assert.equal(L.anteil(s,"boerse",id),75);
    for(const feld of ["eco","business","first","schulung","kueche"]) assert.equal(L.abteilungKaufen(s,id,feld).ok,false);
    assert.equal(L.gateAnbauen(s,id).ok,false);
  }
  assert.equal(L.abteilungKaufen(s,"p","kueche").ok,true);
});
test("Doppelte Frequenz, Austausch und Überschreitung nach Übernahme", () => {
  const s=spiel(),a=s.airlines.r1,f=a.flotte[0];
  const aktuell=new Set(a.flotte.map(f=>L.paar(f.linie.a,f.linie.b))).size;
  a.streckenLimit=aktuell;
  const neu={a:"porto",b:"madrid",typ:"falke",pa:"gate",pb:"gate"};
  assert.equal(L.linieAnlegen(s,a.id,neu).grund,"kernnetz");
  assert.notEqual(L.pruefen(s,a.id,{...f.linie,typ:f.typ}),"kernnetz");
  assert.notEqual(L.pruefen(s,a.id,{...neu,fid:f.id}),"kernnetz");
  a.streckenLimit--;
  assert.equal(L.pruefen(s,a.id,{...neu,fid:f.id}),"kernnetz");
  assert.notEqual(L.pruefen(s,a.id,{...f.linie,typ:f.typ,fid:f.id}),"kernnetz");
});
test("Ausschüttung wird anteilig auf Aktionäre und Streubesitz verteilt", () => {
  const s=spiel(),a=s.airlines.r1,p=s.airlines.p;
  s.aktien.r1.halter={r1:25,p:10,boerse:65};
  const vorher=p.geld,kasse=a.geld;
  assert.equal(L.sonderDividende(s,"r1",1000000),750000);
  assert.equal(p.geld-vorher,100000);
  assert.equal(kasse-a.geld,750000);
});
test("Qualitätsausbau verschiebt Buchungen auf Frankfurt–Berlin bei konstantem Preis", () => {
  const s=spiel(), p=s.airlines.p, lh=s.airlines.r5;
  p.lizenz=3; p.hq=4; p.geld=3e7;
  p.abteilungen={...lh.abteilungen};
  const f=lh.flotte.find(f=>f.linie.b==="berlin");
  assert.ok(L.linieAnlegen(s,"p",{...f.linie,typ:f.typ,pa:"vorfeld",pb:"vorfeld"}).ok);
  const buchungen=id=>L.rechnung(s).angebote[L.paar("frankfurt","berlin")].find(e=>e.aid===id).gaeste;
  const vorher=[buchungen("p"),buchungen("r5")];
  for (const id of ["business","kueche","eco","schulung"]) assert.ok(L.abteilungKaufen(s,"p",id).ok);
  assert.ok(buchungen("p")>vorher[0]);
  assert.ok(buchungen("r5")<vorher[1]);
});

test("Weltliga: Der Tarifaufschlag beginnt erst oberhalb von 115 Prozent", () => {
  const s = spiel();
  const a = s.airlines.r5;
  const f = a.flotte.find(f => f.linie.b === "berlin");
  const grundtarif = L.ticket(L.entfernung(f.linie.a, f.linie.b));
  for (const faktor of [1.1, 1.15, 1.25]) {
    const preis = Math.floor(grundtarif * faktor);
    assert.ok(L.linienPreisSetzen(s, a.id, f.id, preis));
    const angebot = L.rechnung(s).linien[f.id];
    assert.equal(angebot.preisaufschlag, Math.max(0, preis - 1.15 * grundtarif));
  }
});

test("Weltliga: Direkte Konkurrenz senkt die Sonderdividende von 75 auf 45 Prozent", () => {
  function auszahlung(konkurrenz) {
    const s = spiel();
    const a = s.airlines.r5;
    const f = a.flotte.find(f => f.linie.b === "berlin");
    if (konkurrenz) {
      s.airlines.p.lizenz = 3;
      s.airlines.p.geld = 3e7;
      assert.ok(L.linieAnlegen(s, "p", {...f.linie, typ:f.typ, pa:"vorfeld", pb:"vorfeld"}).ok);
    }
    for (const id of s.reihenfolge.slice(1)) {
      s.airlines[id].ki ||= {};
      s.airlines[id].ki.zug = 99;
    }
    a.geld = 1e8;
    L.kiTag(s, 7);
    return a.ausgeschuettet;
  }
  const ohne = auszahlung(false);
  assert.ok(ohne > 0);
  assert.ok(Math.abs(auszahlung(true) - ohne * 45 / 75) < 1);
});
