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
      const erstes = s.airlines.p.flotte[0];
      for (let i = 1; i < 5; i++) {
        s.airlines.p.flotte.push({...erstes, id: "reserve" + i, linie: null});
      }
    }
    for (const id of s.reihenfolge.slice(1)) {
      s.airlines[id].ki ||= {};
      s.airlines[id].ki.zug = 99;
    }
    a.geld = 1e8;
    a.verlauf = Array.from({length:7}, () => ({gewinn:100000, kosten:25000}));
    L.kiTag(s, 7);
    return a.ausgeschuettet;
  }
  const ohne = auszahlung(false);
  assert.equal(ohne, 700000 * 0.75 * 0.75);
  assert.ok(Math.abs(auszahlung(true) - ohne * 45 / 75) < 1);
});

test("Weltliga: Zusätzliche Maschinen rabattieren die Technik nur beim gleichen Typ", () => {
  const s = spiel();
  const a = s.airlines.r5;
  const f = a.flotte.find(f => f.linie.b === "berlin");
  a.flotte = [f];
  function kosten() {
    L.geaendert(s);
    return L.rechnung(s).linien[f.id].kosten.technik;
  }
  const basis = kosten();
  assert.ok(basis > 0);
  const andererTyp = Object.keys(L.TYPEN).find(typ => typ !== f.typ);
  a.flotte.push({...f, id:"reserve0", typ:andererTyp, linie:null});
  assert.equal(kosten(), basis);
  for (let i = 2; i <= 8; i++) {
    a.flotte.push({...f, id:"reserve" + i, linie:null});
    const faktor = i >= 8 ? 0.85 : i >= 4 ? 0.9 : 0.95;
    assert.ok(Math.abs(kosten() - basis * faktor) < 1e-6);
  }
});

test("Beim Wechsel auf ein größeres Flugzeug stehen die zusätzlichen Sitze auch im Betrieb bereit", () => {
  const s = spiel();
  const a = s.airlines.r5;
  const f = a.flotte.find(f => f.linie.b === "berlin");
  a.geld = 1e8;
  const bisher = L.TYPEN[f.typ].sitze;
  f.linie.sitze = {eco:bisher, business:0, first:0};
  const typ = Object.keys(L.TYPEN).find(t => L.TYPEN[t].sitze > bisher && !L.tauschGrund(s,a.id,f.id,t));
  assert.ok(typ);
  const vorschau = L.tauschVorschau(s,a.id,f.id,typ);
  assert.equal(vorschau.sitze.gesamt,L.TYPEN[typ].sitze);
  assert.ok(L.flugzeugTauschen(s,a.id,f.id,typ).ok);
  assert.equal(L.sitzeVon(a,f).gesamt,vorschau.sitze.gesamt);
});
