// Spielregeln von "Airlines". Ohne Bildschirm, damit sie sich testen lassen.
//
// Seit 2026-11-29 (Florian): keine Uhrzeiten und Slots mehr. Jedes Flugzeug fliegt fest eine Linie und pendelt so oft,
// wie die Strecke es erlaubt. Jeder Flughafen hat Gates und Vorfeld-Stellplätze, die sich alle Airlines teilen.
// Jedes Flugzeug braucht an beiden Enden seiner Linie einen Platz. Rund 25 Rivalen, jede Airline ist eine Aktiengesellschaft.
(function (wurzel, fabrik) {
  if (typeof module === "object" && module.exports) module.exports = fabrik(require("./airline-maerkte.js"), require("./airline-flughaefen.js"));
  else wurzel.AirLogik = fabrik(wurzel.AirMaerkte, wurzel.AirFlughaefen);
})(typeof self !== "undefined" ? self : this, function (streckenmaerkte, flughafenstatistik) {
  "use strict";

  const SPIELER = "p";

  // Alle Stellschrauben an einem Ort. Feintuning folgt mit Florian in Probepartien.
  const REGELN = {
    finanzenAbFlotte: 20,            // Finanzabteilung (und damit die Börse) erst ab so vielen Flugzeugen (Florian, 2026-12-01)
    stunden: 17, stundenLang: 20,    // so viele Stunden am Tag ist ein Flugzeug unterwegs (Langstrecke ab 3.000 km)
    rollen: 0.5,                     // Rollen, Steigen, Landen: so viele Stunden kommen zu jedem Flug dazu
    maxUmlaeufe: 6,                  // höchstens so oft hin und zurück am Tag
    nachfrage: 22.5, nachfrageExp: 0.8,   // Fluggäste pro Richtung und Tag = nachfrage × (Größe A × Größe B)^exp
    grundpreis: 96, proKm: 0.124, langAb: 1500, proKmLang: 0.079,
    reisende: 160,                   // Reisende pro Tag an einem Flughafen = reisende × Größe^1,7
    buchungsBasis: 1.45,               // Gemeinsames Buchungsniveau nach Wegfall des alten Mitte-Bonus.
    zoegern: 0.6, preisGefuehl: 1, fuellen: 12,                           // je kleiner, desto mehr Gäste steigen bei wenig Angebot trotzdem ein
    plaetze: { 1: { gate: 2, vorfeld: 4 }, 2: { gate: 4, vorfeld: 6 }, 3: { gate: 6, vorfeld: 8 } },
    ausbau: { gate: 1, vorfeld: 2 }, ausbauMax: 2, ausbauTage: 7,
    auktionFrist: 2,                 // Tage, die eine Versteigerung offen steht, wenn du dort noch keine Linie hast (Florian, 2026-11-30)
    miete: { gate: { 1: 5500, 2: 9000, 3: 18000 }, vorfeld: { 1: 500, 2: 1500, 3: 3500 } },   // pro Tag
    vorfeldZeit: { propeller: 0, regional: 10 / 60, mittel: 20 / 60, lang: 30 / 60, riese: 45 / 60 },   // je Halt am Vorfeld, in Stunden
    gateEco: 0.035, gateVorne: 0.12,  // am Gate zahlt jeder Gast etwas mehr, in Business und First deutlich mehr (je Ende)
    gateAnziehung: 1.03,             // bei gleichem Preis nehmen Gäste etwas lieber das Gate (je Ende). Bewusst klein: Ein Gate
                                     // bringt nicht viel mehr Gäste (Florian, 2026-11-29).
    gateRuf: 15,                     // wer viel am Gate steht, hat einen besseren Ruf
    gebuehr: { 1: 1200, 2: 3600, 3: 8000 },  // pro Landung, mal Flugzeuggröße
    qualitaet: 0.05, 
    technik: 6500,                   // Wartung, Abschreibung, Bodendienst: pro Flugstunde mal Flugzeuggröße
    // Drehkreuz: Das erste kostet überall drehkreuzErstes. Jedes weitere kostet nach Größe des Flughafens (drehkreuzPreis)
    // und je schon vorhandenem weiteren Drehkreuz drehkreuzAufschlag mehr (Florian, 2026-11-30: ab dem dritten war es mit
    // "jedes Mal doppelt" viel zu teuer). Mehr Drehkreuze kosten also mehr Abstimmung, aber nicht ins Uferlose.
    drehkreuzPreis: { 1: 0, 2: 4000000, 3: 12000000 }, drehkreuzErstes: 2000000, drehkreuzAufschlag: 0.25, drehkreuzLinien: 3,
    kiDrehkreuze: 2,                 // so viele Drehkreuze hält ein Rivale höchstens
    kiTatenGeld: 3000000, kiTatenMax: 8, kiBlickeJe: 0.5,   // Rivalen mit viel freier Kasse planen mehr auf einmal und sehen sich mehr Strecken an (kiZug, kiMoeglichkeiten)
    drehkreuzPlaetze: { gate: 2, vorfeld: 2 }, drehkreuzRabatt: 0.4, drehkreuzGaeste: 0.15,
    // Umsteiger sind echte Reisende mit Start und Ziel (2026-11-30). Wer von X nach Y will, steigt am Drehkreuz einer
    // Airline um, wenn sie beide Städte von dort anfliegt: umsteigerAnteil der Reisenden zwischen X und Y, weniger bei
    // großem Umweg (ab umsteigerUmweg mehr Weg als direkt niemand), kaum noch, wenn es einen Direktflug gibt
    // (umsteigerDirekt). Sie brauchen auf beiden Flügen einen Platz und zahlen je Flug etwas weniger (umsteigerPreis). In
    // vollen Flugzeugen gehen direkte Gäste vor (umsteigerRang: so viel zählt ein Umsteiger beim Buchen).
    // Bieten mehrere Drehkreuze dieselbe Verbindung an, teilen sie sich diese Reisenden: Niemand wird doppelt gezählt.
    umsteigerAnteil: 0.5, umsteigerAbKm: 700, umsteigerUmweg: 0.6, umsteigerDirekt: 0.25, umsteigerPreis: 0.92, umsteigerRang: 0.3,
    startGeld: 1100000, startTage: [40, 70], gruenTage: 38, gelbTage: 80, rufStart: 50,
    verkaufAnteil: 0.6, gewinnWert: 25, mindestWert: 200000,
    kreditZins: 0.002, kreditAnteil: 0.3, kreditMin: 300000, kreditSchritt: 100000,
    mahnTage: 2, letzteChanceTage: 3, rivalenPleiteTage: 6,
    kursDruck: 0.012, boersenGebuehr: 0.005, rueckkaufAufschlag: 0.3, angebotEigen: 0.5, angebotGross: 0.6, angebotGrossAb: 25, mehrheit: 51, dividende: 0.25, kursTage: 60,
    // Vor dem ersten Flug kennt niemand die Reisenden einer Strecke genau. So weit kann die Schätzung danebenliegen, ohne
    // und mit Analyst (Sterne): 0.3 heißt, es können bis zu 30 % mehr oder weniger Reisende sein als gedacht.
    // Die Börse öffnet für eine Airline erst mit ihrem ersten Drehkreuz (Florian, 2026-11-30).
    boerseAbDrehkreuz: true,
    // Neue Linien werden danach bewertet, was sie der ganzen Airline am Tag bringen: mit verlorenen Gästen auf eigenen
    // Linien, Umsteigern und Mieten. Zum Vergleichen beim Messen abschaltbar.
    netzBewertung: true,
    // Chancen: leise Hinweise in den ersten Wochen. Bis zu diesem Tag, nach so vielen Tagen ohne eigene Handlung, und frühestens
    // so viele Tage nach dem letzten Hinweis.
    chancen: true, chancenBis: 30, chancenNach: 3,
    // Wer reist, hängt auch an der Streckenlänge (siehe mischung). kurz: unter kurzAb km fast nur Geschäftsreisende, ab kurzBis
    // wie die Städte. lang: ab langAb km wachsend bis langVoll. urlaubMasse: so viel mehr Urlauber fliegen zu Ferienzielen.
    mischung: { kurzAb: 300, kurzBis: 750, kurzGeschaeft: 0.6, langAb: 3000, langVoll: 6500, langGeschaeft: 0.15, langGenuss: 0.09, langSpar: 0.45, langFamilie: 0.6, urlaubMasse: 1.6 },
    schaetzFehler: { 0: 0.3, 1: 0.18, 2: 0.09, 3: 0.03 },
    auktionStart: { 1: 200000, 2: 600000, 3: 1500000 }, auktionSchritt: { 1: 50000, 2: 100000, 3: 250000 },
    auktionWert: { 1: 500000, 2: 1500000, 3: 4000000 },
    saisonTage: 7,
    // Rivalen folgen dem Geld: Sie prüfen Strecken, auf denen andere gut verdienen, und steigen ein, wenn es der ganzen
    // Airline mindestens einstiegGewinn am Tag bringt und sich das Flugzeug in einstiegTage bezahlt macht. Der Einstieg
    // wird einstiegVorlauf Tage vorher angekündigt: Wer dort schon fliegt, kann reagieren.
    // einstiegSpitze: Wer oben steht, wird angegriffen. Mit dieser Chance (mal reaktion der Stufe) gilt der erste Blick eines
    // Rivalen der einträglichsten Strecke einer der fünf wertvollsten Airlines, die einen seiner eigenen Flughäfen berührt.
    // Das trifft den Spieler genauso wie einen führenden Rivalen. Ob er wirklich einsteigt, entscheidet wie immer die Rechnung.
    // Revier verteidigen (Florian, 2026-11-30): Verdient ein anderer an einem Flughafen, der einem Rivalen wichtig ist
    // (Basis, Drehkreuz oder mindestens revierLinien eigene Linien), nimmt der Rivale die geteilte Strecke bewusst in Kauf,
    // auch wenn eine leere Strecke mehr brächte. Es reicht, dass er dabei nichts verliert (revierGewinn). revier: Chance je
    // Blick (mal reaktion der Stufe und Streitlust des Charakters), revierPause: Tage bis zum nächsten Mal, revierAbTag:
    // vorher bleibt der Start, wie er ist. Angekündigt wird wie jeder Einstieg (einstiegVorlauf), es gilt auch unter Rivalen.
    revier: 1, revierPause: 15, revierAbTag: 30, revierLinien: 3, revierGewinn: 1000,
    einstiegBlicke: 5, einstiegGewinn: 5000, einstiegTage: 120, einstiegVorlauf: 3, einstiegSpitze: 0,
    // einstiegDick: so stark zieht es Rivalen auf Strecken mit vielen Geschäftsreisenden und Genießern (0 = egal).
    // einstiegGedraenge: so viele Airlines fliegen höchstens dieselbe Strecke, bevor ein Rivale die Finger davon lässt.
    einstiegDick: 3, einstiegGedraenge: { leicht: 2, mittel: 3, schwer: 4 },
    // Florian, 2026-11-30: am Anfang weniger Startgeld, dafür mehr Ziele mit Prämien. zielGewinn: Tagesgewinn für das Ziel "gewinn".
    zielBelohnung: { linie: 500000, zwei: 400000, gewinn: 400000, gross: 600000, fuenf: 600000, drehkreuz: 900000, uebernahme: 2000000, fern: 2000000, kontinent: 5000000, welt: 10000000 },
    zielGewinn: 40000,
  };
  // ---------- Grundsätze der Airline ----------
  // Statt fester Service-Stufen legt man einzelne Grundsätze fest. Daraus ergibt sich, wen man anlockt.
  // komfort: mehr = Geschäftsleute zahlen mehr, weniger = Urlauber kommen wegen des Preises.
  const GRUNDSAETZE = {
    sitz: { name: "Sitzabstand", icon: "💺", optionen: {
      eng: { name: "Eng", text: "15 % mehr Sitze", fakt: "15 % mehr Sitze in jedem Flugzeug. Sparfüchsen ist das recht, Geschäftsreisende und Genießer bleiben weg.", komfort: -1, sitze: 1.15 },
      normal: { name: "Normal", text: "", fakt: "So viele Sitze, wie der Hersteller vorsieht.", komfort: 0, sitze: 1 },
      bequem: { name: "Bequem", text: "12 % weniger Sitze", fakt: "12 % weniger Sitze in jedem Flugzeug. Geschäftsreisende und Genießer kommen lieber und zahlen mehr.", komfort: 1, sitze: 0.88 } } },
    essen: { name: "Essen an Bord", icon: "🍽️", optionen: {
      keins: { name: "Keins", text: "spart Kosten", fakt: "Kostet dich nichts. Familien und Genießer mögen es nicht.", komfort: -1, kosten: 0 },
      snack: { name: "Snack", text: "", fakt: "Kostet dich 6 € pro Gast.", komfort: 0, kosten: 6 },
      menue: { name: "Menü", text: "", fakt: "Kostet dich 16 € pro Gast. Gäste sind zufriedener.", komfort: 0.8, kosten: 16 },
      gourmet: { name: "Gourmet", text: "teuer, beeindruckt", fakt: "Kostet dich 30 € pro Gast. Genießer und Geschäftsreisende lieben es, in enger Kabine aber nur halb.", komfort: 1.6, kosten: 30 } } },
    essenZahlen: { name: "Essen bezahlen", icon: "💶", optionen: {
      inklusive: { name: "Im Preis", text: "", fakt: "Du zahlst das Essen für alle Gäste.", komfort: 0 },
      aufpreis: { name: "Aufpreis", text: "Gäste zahlen selbst", fakt: "Nur wer will, kauft Essen: Du sparst 80 % der Essenskosten. Gäste mögen es weniger.", komfort: -0.5, essenAnteil: 0.2 } } },
    platzwahl: { name: "Sitzplatzwahl", icon: "🎟️", optionen: {
      kostenlos: { name: "Kostenlos", text: "", fakt: "Bringt kein Geld, kostet keine Gäste.", komfort: 0 },
      gebuehr: { name: "Gebühr", text: "+5 € pro Gast", fakt: "Bringt dir 5 € pro Gast. Familien wollen zusammensitzen und buchen dann seltener.", komfort: -0.5, extra: 5 } } },
    koffer: { name: "Koffer", icon: "🧳", optionen: {
      inklusive: { name: "Inklusive", text: "", fakt: "Bringt kein Geld, kostet keine Gäste.", komfort: 0 },
      gebuehr: { name: "Gebühr", text: "+9 € pro Gast", fakt: "Bringt dir 9 € pro Gast. Familien reisen mit viel Gepäck und buchen dann seltener.", komfort: -0.7, extra: 9 } } },
    boarding: { name: "Boarding", icon: "⏱️", optionen: {
      schnell: { name: "Schnell", text: "kurz am Boden", fakt: "Flugzeuge stehen so kurz wie möglich am Boden: Es passen mehr Flüge in den Tag. Gäste fühlen sich gehetzt.", komfort: -0.3, wende: 0 },
      gruendlich: { name: "Gründlich", text: "15 Min länger am Boden", fakt: "Flugzeuge stehen 15 Minuten länger am Boden. Gäste steigen in Ruhe ein.", komfort: 0, wende: 0.25 } } },
  };
  const VORLAGEN = {
    billig: { sitz: "eng", essen: "keins", essenZahlen: "aufpreis", platzwahl: "gebuehr", koffer: "gebuehr", boarding: "schnell" },
    standard: { sitz: "normal", essen: "snack", essenZahlen: "inklusive", platzwahl: "kostenlos", koffer: "inklusive", boarding: "gruendlich" },
    premium: { sitz: "bequem", essen: "gourmet", essenZahlen: "inklusive", platzwahl: "kostenlos", koffer: "inklusive", boarding: "gruendlich" },
  };
  // Aus den Grundsätzen das Profil, mit dem gerechnet wird.
  const KABINENDIENST = {
    kurzEco: { name: "Kurz · Economy", sitz: ["Eng", "Normal", "Bequem"], essen: ["Zum Kauf", "Snack", "Menü"], flaeche: [1/1.15, 1, 1/0.88], kosten: [1,4,10], soll: [[0,0],[1,0],[1,1],[1,1]] },
    kurzBusiness: { name: "Kurz · Business", sitz: ["Freier Nachbarsitz","Breiter Sitz","Liegesitz"], essen: ["Snack","Menü","Gourmet"], flaeche: [1.5,1.8,2.2], kosten: [8,20,35], soll: [null,null,[0,1],[1,2]] },
    langEco: { name: "Lang · Economy", sitz: ["Eng","Normal","Bequem"], essen: ["Einfaches Menü","Menü","Gutes Menü"], flaeche: [1/1.15,1,1/0.88], kosten: [12,18,28], soll: [[0,0],[1,1],[1,1],[1,2]] },
    langBusiness: { name: "Lang · Business", sitz: ["Liegesitz","Flachbett","Direkter Gangzugang"], essen: ["Menü","Gourmet","Sterneküche"], flaeche: [2.5,3.5,4.5], kosten: [45,80,130], soll: [null,null,[1,0],[1,1]] },
    first: { name: "Lang · First", sitz: ["Flachbett","Suite","Suite mit Tür"], essen: ["Gourmet","Sterneküche","À la carte"], flaeche: [5,6.5,8], kosten: [150,250,400], soll: [null,null,[0,0],[1,1]] },
  };
  function kabinenDienst(stil) {
    const niveau = stil === "premium" ? 2 : stil === "billig" ? 0 : 1;
    return Object.fromEntries(Object.keys(KABINENDIENST).map(k => [k,{sitz:niveau, essen:niveau}]));
  }
  function dienstSetzen(st, aid, klasse, art, niveau) {
    if (st.airlines[aid].hq) return false;
    if (!KABINENDIENST[klasse] || !["sitz","essen"].includes(art) || ![0,1,2].includes(niveau)) return false;
    const a = st.airlines[aid];
    a.dienst[klasse] = {...a.dienst[klasse], [art]:niveau};
    geaendert(st);
    return true;
  }
  function urteil(a, klasse, gast, km) {
    const soll = KABINENDIENST[klasse].soll[GAESTE.indexOf(gast)];
    if (!soll) return 1;
    if (a.hq) {
      const id = klasse === "first" ? "first" : klasse.endsWith("Eco") ? "eco" : "business";
      return Math.exp(0.10 * (niveau(a, id) - (1 + soll[0])) + 0.045 * (niveau(a, "kueche") - (1 + soll[1])) + 0.03 * niveau(a, "schulung"));
    }
    const w = a.dienst[klasse], sitzGewicht = Math.min(0.82, 0.55 + km / 20000);
    // Essen und Sitz erfüllen unterschiedliche Erwartungen. Ein Menü ersetzt keine Beinfreiheit.
    const bewertung = differenz => Math.pow(differenz < 0 ? 1.5 : 1.08, differenz);
    return Math.pow(bewertung(w.sitz - soll[0]), sitzGewicht)
      * Math.pow(bewertung(w.essen - soll[1]), 1 - sitzGewicht);
  }
  function dienstFaktor(a, km, sitze, gast) {
    const lang = km >= 3000, eco = urteil(a, lang ? "langEco":"kurzEco", gast, km);
    if (gast === "spar" || gast === "familie") return eco;
    const vorne = sitze.business > 0 ? (lang ? 0.32 : 0.15) : 0;
    const first = lang && sitze.first > 0 ? 0.06 : 0;
    return (1-vorne-first)*eco + vorne*urteil(a,lang?"langBusiness":"kurzBusiness",gast,km) + first*urteil(a,"first",gast,km);
  }
  const profilCache = new Map();
  const profilSchnell = new WeakMap();      // Grundsätze werden nie verändert, nur ersetzt: das Objekt selbst ist der Schlüssel.
  function profil(a) {
    const g = a.grundsaetze || VORLAGEN[a.service] || VORLAGEN.standard;
    const schnell = profilSchnell.get(g);
    if (schnell) return schnell;
    const key = Object.keys(GRUNDSAETZE).map((k) => g[k]).join("|");
    if (profilCache.has(key)) { profilSchnell.set(g, profilCache.get(key)); return profilCache.get(key); }
    const o = {};
    for (const k of Object.keys(GRUNDSAETZE)) o[k] = GRUNDSAETZE[k].optionen[g[k]] || Object.values(GRUNDSAETZE[k].optionen)[0];
    const K = o.boarding.komfort + o.koffer.komfort + o.platzwahl.komfort;
    const essenKosten = 0;
    const pr = {
      komfort: K,
      sitze: 1,
      preis: Math.max(0.7, Math.min(1.3, 1 + (K < 0 ? 0.08 : 0.05) * K)),
      kosten: 2 + essenKosten,
      extra: (o.platzwahl.extra || 0) + (o.koffer.extra || 0),
      wende: o.boarding.wende,
      betrieb: K < 0 ? 1 + 0.043 * K : 1 + 0.017 * K,
      // Die Mitte zieht beide Gästegruppen etwas an ("gut für alle").
      // Vier Arten von Gästen (Florian, 2026-11-30). Sparfüchse mögen es einfach und billig, Familien stören sich vor allem
      // an Gebühren für Koffer und Sitzplatz, Geschäftsreisende und Genießer wollen Komfort und gutes Essen.
      gast: {
        spar: Math.exp(-0.3 * K),
        familie: Math.exp(-0.06 * K) * (o.koffer.extra ? 0.8 : 1) * (o.platzwahl.extra ? 0.85 : 1),
        geschaeft: Math.exp((K < 0 ? 0.23 : 0.135) * K),
        geniesser: Math.exp((K < 0 ? 0.35 : 0.2) * K),
      },
      umsteiger: Math.max(0.8, 1.5 - 0.2 * Math.abs(K)),
      treu: K >= 2.5,
      klassen: o.sitz.sitze > 1 ? "billig" : o.sitz.sitze < 1 ? "premium" : "standard",
    };
    pr.art = K <= -2 ? "billig" : K >= 2 ? "premium" : "standard";
    pr.sterne = Math.max(1, Math.min(5, Math.round(3 + K / 1.4)));   // Qualität, die Gäste sehen
    pr.essenKosten = essenKosten;
    profilCache.set(key, pr);
    return pr;
  }
  // Für Bilder und Namen: grobe Einordnung.
  const SERVICE = {
    billig: { name: "Billigflieger", icon: "🪙", farbe: "#F2B33D", staerke: "Volle Flieger mit Sparfüchsen, Geld kommt über Gebühren." },
    standard: { name: "Klassische Airline", icon: "✈️", farbe: "#7FC4E8", staerke: "Gut für alle, die meisten Umsteiger an Drehkreuzen." },
    premium: { name: "Premium-Airline", icon: "🥂", farbe: "#C9A0F0", staerke: "Geschäftsreisende und Genießer zahlen viel und bleiben treu." },
  };

  // Sitzklassen. Business braucht doppelt so viel Platz wie Economy, First dreimal so viel.
  // anteil: welcher Teil der Geschäftsreisenden diese Klasse will (wie in echt: die meisten fliegen Economy).
  // First gibt es fast nur auf Langstrecken zwischen großen Städten (siehe klassenNachfrage).
  const KLASSEN = {
    eco: { name: "Economy", farbe: "#7FC4E8", platz: 1, preis: 1, service: 1, anteil: 0.67 },
    business: { name: "Business", farbe: "#F2C14E", platz: 2, preis: 2.6, service: 3, anteil: 0.25 },
    first: { name: "First", farbe: "#C9A0F0", platz: 3, preis: 4.4, service: 6, anteil: 0.03 },
  };
  const KLASSEN_START = { billig: { business: 0, first: 0 }, standard: { business: 0.2, first: 0 }, premium: { business: 0.3, first: 0 } };
  const KLASSEN_MAX = { business: 0.5, first: 0.2 };
  // Wie viele Gäste wollen welche Klasse? Business: knapp ein Drittel der Geschäftsleute und ein paar Urlauber,
  // auf kurzen Strecken weniger. First: nur ab etwa 2.500 km, richtig erst auf Langstrecke, und vor allem zwischen großen Städten.
  // Premium-Airlines ziehen mehr zahlende Gäste in die vorderen Klassen, Billigflieger weniger.
  function klassenNachfrage(e, sv) {
    const g = e.lokal.geschaeft, gen = e.lokal.geniesser, u = e.lokal.spar + e.lokal.familie;
    const vorne = Math.max(0.6, Math.min(1.5, 1 + 0.18 * (sv ? sv.komfort : 0)));
    const lang = Math.max(0, Math.min(1, (e.km - 2500) / 4500));
    const kMin = Math.min(STADT[e.a].k, STADT[e.b].k);
    const gross = kMin >= 3 ? 1 : kMin >= 2 ? 0.5 : 0.1;
    const kurz = Math.max(0.2, Math.min(1, (e.km - 400) / 3600));   // auf Kurzstrecke bucht kaum jemand Business
    // Genießer buchen am ehesten vorne, Geschäftsreisende zum Teil, Sparfüchse und Familien fast nie.
    const first = e.km < 3000 ? 0 : (g * 0.015 + gen * 0.07) * lang * gross * vorne;
    const business = (g * KLASSEN.business.anteil * kurz + gen * 0.25 * Math.max(0.4, kurz) + u * 0.01) * vorne;
    return { first, business, eco: u + g + gen - first - business };
  }

  // Die vier Arten von Gästen. Jede Strecke hat ihre eigene Mischung (grundNachfrage).
  const GAESTE = ["spar", "familie", "geschaeft", "geniesser"];
  const GAST = {
    spar: { name: "Sparfüchse", farbe: "#8FD694", text: "Schauen fast nur auf den Preis." },
    familie: { name: "Familien", farbe: "#F2B33D", text: "Schauen auf den Preis, auf Koffer, Sitzplatz und Essen." },
    geschaeft: { name: "Geschäftsreisende", farbe: "#7FC4E8", text: "Zahlen mehr, wollen kurze Wege und ein Gate. Viele nehmen Business." },
    geniesser: { name: "Genießer", farbe: "#C9A0F0", text: "Wollen Komfort und gutes Essen. Sie füllen Business und First." },
  };
  const jeGast = (fn) => { const o = {}; for (const g of GAESTE) o[g] = fn(g); return o; };
  const summe = (o) => o.spar + o.familie + o.geschaeft + o.geniesser;

  // Preis pro Route: angreifen, normal, abschöpfen.
  const STUFEN = {
    angreifen: { name: "Angreifen", kurz: "Billiger", icon: "⬇", preis: 0.86, spar: 1.75, familie: 1.4, geschaeft: 1.08, geniesser: 1.0 },
    normal: { name: "Normal", kurz: "Normal", icon: "●", preis: 1.0, spar: 1, familie: 1, geschaeft: 1, geniesser: 1 },
    abschoepfen: { name: "Abschöpfen", kurz: "Teurer", icon: "⬆", preis: 1.25, spar: 0.15, familie: 0.4, geschaeft: 0.85, geniesser: 0.95, geschaeftTreu: 0.92 },
  };

  // Erfundene Flugzeugtypen.
  // Echte Flugzeugtypen mit gerundeten echten Eckdaten (Sitze, Reichweite, Reisegeschwindigkeit).
  // Die kleinen Flugzeuge bilden eine Leiter (Florian, 2026-11-29): ATR für kurze, dünne Strecken, Dash 8 für etwas längere
  // oder vollere, CRJ900 für längere dünne, E195 für volle. Keins soll überall das beste sein.
  // Preise und Kosten sind fürs Spiel vereinfacht. Die internen Namen (libelle …) bleiben, damit Spielstände passen.
  const TYPEN = {
    libelle: { name: "ATR 72", kurz: "ATR 72", gruppe: "propeller", sitze: 70, max: 78, kmh: 510, reichweite: 1500, preis: 750000, verbrauch: 2.0, groesse: 0.5, crew: 2800, boden: 0.5, stufe: 1 },
    dash8: { name: "Dash 8-400", kurz: "Dash 8", gruppe: "propeller", sitze: 78, max: 90, kmh: 660, reichweite: 2000, preis: 1050000, verbrauch: 2.9, groesse: 0.58, crew: 3500, boden: 0.5, stufe: 1 },
    crj900: { name: "Bombardier CRJ900", kurz: "CRJ900", gruppe: "regional", sitze: 90, max: 90, kmh: 830, reichweite: 2900, preis: 1450000, verbrauch: 3.3, groesse: 0.7, crew: 4200, boden: 0.5, stufe: 1 },
    falke: { name: "Embraer E195", kurz: "E195", gruppe: "regional", sitze: 132, max: 146, kmh: 830, reichweite: 4800, preis: 2100000, verbrauch: 3.6, groesse: 1.0, crew: 5500, boden: 0.5, stufe: 1 },
    a220: { name: "Airbus A220-300", kurz: "A220", gruppe: "regional", sitze: 140, max: 160, kmh: 830, reichweite: 6300, preis: 2500000, verbrauch: 3.5, groesse: 1.05, crew: 5800, boden: 0.75, stufe: 2 },
    b737: { name: "Boeing 737 MAX 8", kurz: "737 MAX", gruppe: "mittel", sitze: 178, max: 210, kmh: 840, reichweite: 6500, preis: 3100000, verbrauch: 4.6, groesse: 1.25, crew: 7000, boden: 0.75, stufe: 2 },
    a320: { name: "Airbus A320neo", kurz: "A320", gruppe: "mittel", sitze: 180, max: 194, kmh: 840, reichweite: 6300, preis: 3200000, verbrauch: 4.5, groesse: 1.25, crew: 7000, boden: 0.75, stufe: 2 },
    kranich: { name: "Airbus A321neo", kurz: "A321", gruppe: "mittel", sitze: 200, max: 244, kmh: 840, reichweite: 7400, preis: 3600000, verbrauch: 5.0, groesse: 1.35, crew: 7500, boden: 0.75, stufe: 2 },
    albatros: { name: "Boeing 787-9", kurz: "787", gruppe: "lang", sitze: 290, max: 420, kmh: 900, reichweite: 14000, preis: 6200000, verbrauch: 7.6, groesse: 2.0, crew: 12000, boden: 1, stufe: 3 },
    a350: { name: "Airbus A350-900", kurz: "A350", gruppe: "lang", sitze: 315, max: 440, kmh: 910, reichweite: 15000, preis: 7000000, verbrauch: 8.0, groesse: 2.1, crew: 13000, boden: 1, stufe: 3 },
    b777: { name: "Boeing 777-300ER", kurz: "777", gruppe: "lang", sitze: 396, max: 550, kmh: 900, reichweite: 13600, preis: 8500000, verbrauch: 10.6, groesse: 2.6, crew: 15500, boden: 1, stufe: 3 },
    a380: { name: "Airbus A380", kurz: "A380", gruppe: "lang", sitze: 575, max: 853, kmh: 900, reichweite: 15000, preis: 13500000, verbrauch: 16.5, groesse: 3.6, crew: 22000, boden: 1.5, stufe: 4 },
  };
  const GRUPPEN = { propeller: "Propeller", regional: "Regionaljets", mittel: "Mittelstrecke", lang: "Langstrecke" };

  // Städte: g = Größe (Nachfrage), w = Anteil Geschäftsreisende, k = Flughafenklasse
  // (3 Weltdrehkreuz, 2 Großflughafen, 1 Regionalflughafen), t = sonne/schnee.
  const STAEDTE = [
    { id: "london", name: "London", land: "gb", lon: -0.45, lat: 51.47, g: 10, w: 0.5, k: 3 },
    { id: "paris", name: "Paris", land: "fr", lon: 2.55, lat: 49.01, g: 9.5, w: 0.45, k: 3 },
    { id: "frankfurt", name: "Frankfurt", land: "de", lon: 8.57, lat: 50.03, g: 8, w: 0.55, k: 3 },
    { id: "amsterdam", name: "Amsterdam", land: "nl", lon: 4.76, lat: 52.31, g: 8, w: 0.45, k: 3 },
    { id: "madrid", name: "Madrid", land: "es", lon: -3.57, lat: 40.49, g: 8, w: 0.4, k: 3 },
    { id: "istanbul", name: "Istanbul", land: "tr", lon: 28.75, lat: 41.27, g: 9, w: 0.35, k: 3 },
    { id: "muenchen", name: "München", land: "de", lon: 11.79, lat: 48.35, g: 6.5, w: 0.5, k: 2 },
    { id: "rom", name: "Rom", land: "it", lon: 12.25, lat: 41.8, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "barcelona", name: "Barcelona", land: "es", lon: 2.08, lat: 41.3, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "zuerich", name: "Zürich", land: "ch", lon: 8.55, lat: 47.46, g: 5, w: 0.6, k: 2, t: "schnee" },
    { id: "wien", name: "Wien", land: "at", lon: 16.57, lat: 48.11, g: 5.5, w: 0.45, k: 2 },
    { id: "kopenhagen", name: "Kopenhagen", land: "dk", lon: 12.65, lat: 55.62, g: 5.5, w: 0.45, k: 2 },
    { id: "dublin", name: "Dublin", land: "ie", lon: -6.27, lat: 53.43, g: 5, w: 0.4, k: 2 },
    { id: "lissabon", name: "Lissabon", land: "pt", lon: -9.13, lat: 38.77, g: 5.5, w: 0.3, k: 2, t: "sonne" },
    { id: "mailand", name: "Mailand", land: "it", lon: 8.72, lat: 45.63, g: 6.5, w: 0.5, k: 2 },
    { id: "bruessel", name: "Brüssel", land: "be", lon: 4.48, lat: 50.9, g: 5, w: 0.6, k: 1 },
    { id: "stockholm", name: "Stockholm", land: "se", lon: 17.92, lat: 59.65, g: 5, w: 0.45, k: 2 },
    { id: "athen", name: "Athen", land: "gr", lon: 23.94, lat: 37.94, g: 5.5, w: 0.25, k: 2, t: "sonne" },
    { id: "berlin", name: "Berlin", land: "de", lon: 13.5, lat: 52.37, g: 7, w: 0.4, k: 2 },
    { id: "warschau", name: "Warschau", land: "pl", lon: 20.97, lat: 52.17, g: 5, w: 0.4, k: 2 },
    { id: "oslo", name: "Oslo", land: "no", lon: 11.1, lat: 60.19, g: 4.5, w: 0.45, k: 1, t: "schnee" },
    { id: "hamburg", name: "Hamburg", land: "de", lon: 9.99, lat: 53.63, g: 4.5, w: 0.45, k: 1 },
    { id: "duesseldorf", name: "Düsseldorf", land: "de", lon: 6.77, lat: 51.29, g: 4, w: 0.5, k: 1 },
    { id: "stuttgart", name: "Stuttgart", land: "de", lon: 9.22, lat: 48.69, g: 3.5, w: 0.5, k: 1 },
    { id: "manchester", name: "Manchester", land: "gb", lon: -2.27, lat: 53.35, g: 4.5, w: 0.35, k: 1 },
    { id: "edinburgh", name: "Edinburgh", land: "gb", lon: -3.37, lat: 55.95, g: 3, w: 0.35, k: 1 },
    { id: "lyon", name: "Lyon", land: "fr", lon: 5.08, lat: 45.73, g: 3, w: 0.45, k: 1, t: "schnee" },
    { id: "nizza", name: "Nizza", land: "fr", lon: 7.21, lat: 43.66, g: 3.5, w: 0.25, k: 1, t: "sonne" },
    { id: "palma", name: "Palma", land: "es", lon: 2.73, lat: 39.55, g: 7, w: 0.1, k: 2, t: "sonne" },
    { id: "malaga", name: "Málaga", land: "es", lon: -4.49, lat: 36.67, g: 4, w: 0.1, k: 1, t: "sonne" },
    { id: "porto", name: "Porto", land: "pt", lon: -8.68, lat: 41.24, g: 3, w: 0.25, k: 1, t: "sonne" },
    { id: "neapel", name: "Neapel", land: "it", lon: 14.29, lat: 40.88, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "venedig", name: "Venedig", land: "it", lon: 12.35, lat: 45.5, g: 3.5, w: 0.2, k: 1 },
    { id: "prag", name: "Prag", land: "cz", lon: 14.26, lat: 50.1, g: 4, w: 0.35, k: 1 },
    { id: "budapest", name: "Budapest", land: "hu", lon: 19.26, lat: 47.44, g: 3.5, w: 0.35, k: 1 },
    { id: "krakau", name: "Krakau", land: "pl", lon: 19.78, lat: 50.08, g: 2.5, w: 0.3, k: 1 },
    { id: "salzburg", name: "Salzburg", land: "at", lon: 13.0, lat: 47.79, g: 2, w: 0.2, k: 1, t: "schnee" },
    { id: "innsbruck", name: "Innsbruck", land: "at", lon: 11.34, lat: 47.26, g: 2, w: 0.15, k: 1, t: "schnee" },
    { id: "genf", name: "Genf", land: "ch", lon: 6.11, lat: 46.24, g: 3, w: 0.5, k: 1, t: "schnee" },
    { id: "split", name: "Split", land: "hr", lon: 16.3, lat: 43.54, g: 2.5, w: 0.1, k: 1, t: "sonne" },
    { id: "kreta", name: "Kreta", land: "gr", lon: 25.18, lat: 35.34, g: 3, w: 0.05, k: 1, t: "sonne" },
    { id: "helsinki", name: "Helsinki", land: "fi", lon: 24.96, lat: 60.32, g: 3.5, w: 0.45, k: 1, t: "schnee" },
    { id: "moskau", name: "Moskau", land: "ru", lon: 37.41, lat: 55.97, g: 9, w: 0.45, k: 3 },
    { id: "stpetersburg", name: "St. Petersburg", land: "ru", lon: 30.26, lat: 59.8, g: 5, w: 0.4, k: 2 },
    { id: "bilbao", name: "Bilbao", land: "es", lon: -2.91, lat: 43.3, g: 2.5, w: 0.35, k: 1 },
    { id: "bordeaux", name: "Bordeaux", land: "fr", lon: -0.72, lat: 44.83, g: 2.5, w: 0.35, k: 1 },
    { id: "zagreb", name: "Zagreb", land: "hr", lon: 16.07, lat: 45.74, g: 2.5, w: 0.35, k: 1 },
    { id: "sevilla", name: "Sevilla", land: "es", lon: -5.89, lat: 37.42, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "bukarest", name: "Bukarest", land: "ro", lon: 26.08, lat: 44.57, g: 3.5, w: 0.35, k: 1 },
  ];
  // Der Rest der Welt. Für die langen Strecken braucht man große Flugzeuge.
  const WELT = [
    { id: "newyork", name: "New York", land: "us", lon: -73.78, lat: 40.64, g: 12, w: 0.5, k: 3 },
    { id: "losangeles", name: "Los Angeles", land: "us", lon: -118.41, lat: 33.94, g: 10, w: 0.4, k: 3, t: "sonne" },
    { id: "chicago", name: "Chicago", land: "us", lon: -87.9, lat: 41.98, g: 8, w: 0.5, k: 3 },
    { id: "atlanta", name: "Atlanta", land: "us", lon: -84.43, lat: 33.64, g: 7, w: 0.45, k: 2 },
    { id: "mexiko", name: "Mexiko-Stadt", land: "mx", lon: -99.07, lat: 19.44, g: 8, w: 0.35, k: 2 },
    { id: "toronto", name: "Toronto", land: "ca", lon: -79.63, lat: 43.68, g: 7, w: 0.45, k: 2 },
    { id: "miami", name: "Miami", land: "us", lon: -80.29, lat: 25.79, g: 6, w: 0.3, k: 2, t: "tropen" },
    { id: "sanfrancisco", name: "San Francisco", land: "us", lon: -122.38, lat: 37.62, g: 7, w: 0.55, k: 2 },
    { id: "washington", name: "Washington", land: "us", lon: -77.46, lat: 38.95, g: 6, w: 0.55, k: 2 },
    { id: "dallas", name: "Dallas", land: "us", lon: -97.04, lat: 32.9, g: 6, w: 0.45, k: 2 },
    { id: "boston", name: "Boston", land: "us", lon: -71.0, lat: 42.36, g: 5, w: 0.5, k: 2 },
    { id: "vancouver", name: "Vancouver", land: "ca", lon: -123.18, lat: 49.19, g: 4, w: 0.4, k: 2, t: "schnee" },
    { id: "seattle", name: "Seattle", land: "us", lon: -122.31, lat: 47.45, g: 4.5, w: 0.5, k: 1 },
    { id: "montreal", name: "Montreal", land: "ca", lon: -73.74, lat: 45.47, g: 4, w: 0.4, k: 1, t: "schnee" },
    { id: "denver", name: "Denver", land: "us", lon: -104.67, lat: 39.86, g: 4.5, w: 0.4, k: 1, t: "schnee" },
    { id: "lasvegas", name: "Las Vegas", land: "us", lon: -115.15, lat: 36.08, g: 4, w: 0.1, k: 1 },
    { id: "cancun", name: "Cancún", land: "mx", lon: -86.87, lat: 21.04, g: 3.5, w: 0.05, k: 1, t: "tropen" },
    { id: "houston", name: "Houston", land: "us", lon: -95.34, lat: 29.98, g: 6, w: 0.5, k: 2 },
    { id: "philadelphia", name: "Philadelphia", land: "us", lon: -75.24, lat: 39.87, g: 5, w: 0.45, k: 1 },
    { id: "phoenix", name: "Phoenix", land: "us", lon: -112.01, lat: 33.43, g: 4, w: 0.35, k: 1, t: "sonne" },
    { id: "detroit", name: "Detroit", land: "us", lon: -83.35, lat: 42.21, g: 3.5, w: 0.5, k: 1 },
    { id: "minneapolis", name: "Minneapolis", land: "us", lon: -93.22, lat: 44.88, g: 3.5, w: 0.45, k: 1, t: "schnee" },
    { id: "orlando", name: "Orlando", land: "us", lon: -81.31, lat: 28.43, g: 4.5, w: 0.1, k: 1, t: "tropen" },
    { id: "charlotte", name: "Charlotte", land: "us", lon: -80.94, lat: 35.21, g: 3.5, w: 0.45, k: 1 },
    { id: "sandiego", name: "San Diego", land: "us", lon: -117.19, lat: 32.73, g: 3.5, w: 0.35, k: 1, t: "sonne" },
    { id: "neworleans", name: "New Orleans", land: "us", lon: -90.26, lat: 29.99, g: 3, w: 0.2, k: 1 },
    { id: "calgary", name: "Calgary", land: "ca", lon: -114.02, lat: 51.13, g: 3, w: 0.4, k: 1, t: "schnee" },
    { id: "ottawa", name: "Ottawa", land: "ca", lon: -75.67, lat: 45.32, g: 2.5, w: 0.5, k: 1 },
    { id: "havanna", name: "Havanna", land: "cu", lon: -82.41, lat: 22.99, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "saopaulo", name: "São Paulo", land: "br", lon: -46.47, lat: -23.43, g: 9, w: 0.35, k: 3 },
    { id: "rio", name: "Rio de Janeiro", land: "br", lon: -43.25, lat: -22.81, g: 6, w: 0.2, k: 2, t: "sued" },
    { id: "buenosaires", name: "Buenos Aires", land: "ar", lon: -58.54, lat: -34.82, g: 7, w: 0.35, k: 2 },
    { id: "bogota", name: "Bogotá", land: "co", lon: -74.15, lat: 4.7, g: 5, w: 0.35, k: 2 },
    { id: "lima", name: "Lima", land: "pe", lon: -77.11, lat: -12.02, g: 4.5, w: 0.3, k: 2 },
    { id: "santiago", name: "Santiago", land: "cl", lon: -70.79, lat: -33.39, g: 4.5, w: 0.35, k: 1, t: "sued" },
    { id: "brasilia", name: "Brasília", land: "br", lon: -47.92, lat: -15.87, g: 3.5, w: 0.5, k: 1 },
    { id: "salvador", name: "Salvador", land: "br", lon: -38.33, lat: -12.91, g: 3, w: 0.1, k: 1, t: "tropen" },
    { id: "montevideo", name: "Montevideo", land: "uy", lon: -56.03, lat: -34.84, g: 2.5, w: 0.35, k: 1, t: "sued" },
    { id: "panama", name: "Panama-Stadt", land: "pa", lon: -79.38, lat: 9.07, g: 4, w: 0.45, k: 2, t: "tropen" },
    { id: "curitiba", name: "Curitiba", land: "br", lon: -49.18, lat: -25.53, g: 2.5, w: 0.4, k: 1 },
    { id: "kairo", name: "Kairo", land: "eg", lon: 31.4, lat: 30.12, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "johannesburg", name: "Johannesburg", land: "za", lon: 28.24, lat: -26.14, g: 6, w: 0.4, k: 2 },
    { id: "lagos", name: "Lagos", land: "ng", lon: 3.32, lat: 6.58, g: 6, w: 0.35, k: 2 },
    { id: "kapstadt", name: "Kapstadt", land: "za", lon: 18.6, lat: -33.97, g: 4, w: 0.15, k: 1, t: "sued" },
    { id: "nairobi", name: "Nairobi", land: "ke", lon: 36.93, lat: -1.32, g: 4.5, w: 0.3, k: 1 },
    { id: "casablanca", name: "Casablanca", land: "ma", lon: -7.59, lat: 33.37, g: 4, w: 0.25, k: 1 },
    { id: "marrakesch", name: "Marrakesch", land: "ma", lon: -8.04, lat: 31.6, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "addisabeba", name: "Addis Abeba", land: "et", lon: 38.8, lat: 8.98, g: 4.5, w: 0.35, k: 2 },
    { id: "tunis", name: "Tunis", land: "tn", lon: 10.23, lat: 36.85, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "algier", name: "Algier", land: "dz", lon: 3.22, lat: 36.69, g: 3, w: 0.3, k: 1 },
    { id: "accra", name: "Accra", land: "gh", lon: -0.17, lat: 5.61, g: 3, w: 0.3, k: 1 },
    { id: "dakar", name: "Dakar", land: "sn", lon: -17.07, lat: 14.67, g: 2.5, w: 0.3, k: 1 },
    { id: "daressalaam", name: "Daressalam", land: "tz", lon: 39.2, lat: -6.88, g: 2.5, w: 0.3, k: 1 },
    { id: "luanda", name: "Luanda", land: "ao", lon: 13.23, lat: -8.86, g: 2.5, w: 0.35, k: 1 },
    { id: "dubai", name: "Dubai", land: "ae", lon: 55.36, lat: 25.25, g: 11, w: 0.45, k: 3 },
    { id: "doha", name: "Doha", land: "qa", lon: 51.61, lat: 25.27, g: 6, w: 0.45, k: 2 },
    { id: "telaviv", name: "Tel Aviv", land: "il", lon: 34.89, lat: 32.01, g: 4.5, w: 0.45, k: 1 },
    { id: "riad", name: "Riad", land: "sa", lon: 46.7, lat: 24.96, g: 5, w: 0.45, k: 2 },
    { id: "abudhabi", name: "Abu Dhabi", land: "ae", lon: 54.65, lat: 24.43, g: 5, w: 0.45, k: 2 },
    { id: "dschidda", name: "Dschidda", land: "sa", lon: 39.16, lat: 21.68, g: 4, w: 0.3, k: 1 },
    { id: "amman", name: "Amman", land: "jo", lon: 35.99, lat: 31.72, g: 3, w: 0.35, k: 1 },
    { id: "maskat", name: "Maskat", land: "om", lon: 58.28, lat: 23.59, g: 2.5, w: 0.35, k: 1 },
    { id: "delhi", name: "Delhi", land: "in", lon: 77.1, lat: 28.56, g: 9, w: 0.35, k: 3 },
    { id: "mumbai", name: "Mumbai", land: "in", lon: 72.87, lat: 19.09, g: 9, w: 0.4, k: 2 },
    { id: "malediven", name: "Malediven", land: "mv", lon: 73.53, lat: 4.19, g: 2, w: 0.02, k: 1, t: "tropen" },
    { id: "bangkok", name: "Bangkok", land: "th", lon: 100.75, lat: 13.69, g: 8, w: 0.25, k: 2, t: "tropen" },
    { id: "singapur", name: "Singapur", land: "sg", lon: 103.99, lat: 1.36, g: 10, w: 0.5, k: 3 },
    { id: "kualalumpur", name: "Kuala Lumpur", land: "my", lon: 101.71, lat: 2.75, g: 5, w: 0.35, k: 2 },
    { id: "jakarta", name: "Jakarta", land: "id", lon: 106.66, lat: -6.13, g: 7, w: 0.3, k: 2 },
    { id: "bali", name: "Bali", land: "id", lon: 115.17, lat: -8.75, g: 4, w: 0.05, k: 1, t: "tropen" },
    { id: "hongkong", name: "Hongkong", land: "hk", lon: 113.91, lat: 22.31, g: 9, w: 0.55, k: 3 },
    { id: "peking", name: "Peking", land: "cn", lon: 116.58, lat: 40.08, g: 10, w: 0.45, k: 3 },
    { id: "shanghai", name: "Shanghai", land: "cn", lon: 121.81, lat: 31.14, g: 10, w: 0.5, k: 3 },
    { id: "tokio", name: "Tokio", land: "jp", lon: 139.78, lat: 35.55, g: 12, w: 0.55, k: 3 },
    { id: "seoul", name: "Seoul", land: "kr", lon: 126.44, lat: 37.46, g: 8, w: 0.5, k: 3 },
    { id: "osaka", name: "Osaka", land: "jp", lon: 135.24, lat: 34.43, g: 5, w: 0.45, k: 2 },
    { id: "taipeh", name: "Taipeh", land: "tw", lon: 121.23, lat: 25.08, g: 5, w: 0.45, k: 2 },
    { id: "manila", name: "Manila", land: "ph", lon: 121.02, lat: 14.51, g: 6, w: 0.3, k: 2 },
    { id: "guangzhou", name: "Guangzhou", land: "cn", lon: 113.3, lat: 23.39, g: 7, w: 0.4, k: 2 },
    { id: "chengdu", name: "Chengdu", land: "cn", lon: 103.95, lat: 30.58, g: 6, w: 0.35, k: 2 },
    { id: "hochiminh", name: "Ho-Chi-Minh-Stadt", land: "vn", lon: 106.66, lat: 10.82, g: 5, w: 0.35, k: 2 },
    { id: "hanoi", name: "Hanoi", land: "vn", lon: 105.81, lat: 21.22, g: 4, w: 0.35, k: 1 },
    { id: "phuket", name: "Phuket", land: "th", lon: 98.32, lat: 8.11, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "busan", name: "Busan", land: "kr", lon: 128.94, lat: 35.18, g: 3.5, w: 0.3, k: 1 },
    { id: "sapporo", name: "Sapporo", land: "jp", lon: 141.69, lat: 42.78, g: 3, w: 0.3, k: 1, t: "schnee" },
    { id: "kolkata", name: "Kolkata", land: "in", lon: 88.45, lat: 22.65, g: 5, w: 0.3, k: 2 },
    { id: "bangalore", name: "Bangalore", land: "in", lon: 77.71, lat: 13.2, g: 5, w: 0.5, k: 2 },
    { id: "karachi", name: "Karachi", land: "pk", lon: 67.16, lat: 24.9, g: 5, w: 0.35, k: 2 },
    { id: "colombo", name: "Colombo", land: "lk", lon: 79.88, lat: 7.18, g: 3, w: 0.2, k: 1, t: "tropen" },
    { id: "sydney", name: "Sydney", land: "au", lon: 151.18, lat: -33.95, g: 8, w: 0.4, k: 3, t: "sued" },
    { id: "melbourne", name: "Melbourne", land: "au", lon: 144.84, lat: -37.67, g: 6, w: 0.4, k: 2 },
    { id: "perth", name: "Perth", land: "au", lon: 115.97, lat: -31.94, g: 4, w: 0.4, k: 1, t: "sued" },
    { id: "auckland", name: "Auckland", land: "nz", lon: 174.79, lat: -37.01, g: 5, w: 0.35, k: 2, t: "sued" },
    { id: "brisbane", name: "Brisbane", land: "au", lon: 153.12, lat: -27.38, g: 5, w: 0.4, k: 2, t: "sued" },
    { id: "adelaide", name: "Adelaide", land: "au", lon: 138.53, lat: -34.95, g: 3.5, w: 0.35, k: 1, t: "sued" },
    { id: "cairns", name: "Cairns", land: "au", lon: 145.75, lat: -16.88, g: 2.5, w: 0.05, k: 1, t: "tropen" },
    { id: "wellington", name: "Wellington", land: "nz", lon: 174.81, lat: -41.33, g: 3, w: 0.45, k: 1, t: "sued" },
    { id: "christchurch", name: "Christchurch", land: "nz", lon: 172.53, lat: -43.49, g: 3, w: 0.3, k: 1, t: "sued" },
    { id: "sotschi", name: "Sotschi", land: "ru", lon: 39.95, lat: 43.45, g: 2.5, w: 0.1, k: 1, t: "sonne", r: "europa" },
    { id: "jekaterinburg", name: "Jekaterinburg", land: "ru", lon: 60.8, lat: 56.74, g: 3, w: 0.4, k: 1, r: "asien" },
    { id: "nowosibirsk", name: "Nowosibirsk", land: "ru", lon: 82.65, lat: 55.01, g: 3, w: 0.4, k: 1, t: "schnee", r: "asien" },
    { id: "wladiwostok", name: "Wladiwostok", land: "ru", lon: 132.15, lat: 43.4, g: 2, w: 0.3, k: 1, r: "asien" },
    { id: "abuja", name: "Abuja", land: "ng", lon: 7.26, lat: 9.0, g: 2.5, w: 0.4, k: 1 },
    { id: "mombasa", name: "Mombasa", land: "ke", lon: 39.6, lat: -4.03, g: 2, w: 0.1, k: 1, t: "tropen" },
    { id: "sansibar", name: "Sansibar", land: "tz", lon: 39.22, lat: -6.22, g: 1.5, w: 0.05, k: 1, t: "tropen" },
    { id: "durban", name: "Durban", land: "za", lon: 31.12, lat: -29.61, g: 3, w: 0.3, k: 1, t: "sued" },
    { id: "kinshasa", name: "Kinshasa", land: "cd", lon: 15.44, lat: -4.39, g: 3, w: 0.3, k: 1 },
    { id: "quito", name: "Quito", land: "ec", lon: -78.36, lat: -0.13, g: 2.5, w: 0.35, k: 1 },
    { id: "medellin", name: "Medellín", land: "co", lon: -75.43, lat: 6.16, g: 3, w: 0.35, k: 1 },
    { id: "caracas", name: "Caracas", land: "ve", lon: -66.99, lat: 10.6, g: 4, w: 0.35, k: 1 },
    { id: "recife", name: "Recife", land: "br", lon: -34.92, lat: -8.13, g: 3, w: 0.25, k: 1, t: "tropen" },
    { id: "asuncion", name: "Asunción", land: "py", lon: -57.52, lat: -25.24, g: 2, w: 0.35, k: 1 },
    { id: "cusco", name: "Cusco", land: "pe", lon: -71.94, lat: -13.54, g: 1.5, w: 0.05, k: 1 },
    { id: "cebu", name: "Cebu", land: "ph", lon: 123.98, lat: 10.31, g: 2.5, w: 0.15, k: 1, t: "tropen" },
    { id: "danang", name: "Da Nang", land: "vn", lon: 108.2, lat: 16.04, g: 2, w: 0.1, k: 1, t: "tropen" },
    { id: "hobart", name: "Hobart", land: "au", lon: 147.51, lat: -42.84, g: 2, w: 0.3, k: 1, t: "sued" },
    { id: "canberra", name: "Canberra", land: "au", lon: 149.19, lat: -35.31, g: 2, w: 0.6, k: 1, t: "sued" },
    { id: "goldcoast", name: "Gold Coast", land: "au", lon: 153.51, lat: -28.16, g: 2.5, w: 0.05, k: 1, t: "sued" },
    { id: "darwin", name: "Darwin", land: "au", lon: 130.88, lat: -12.41, g: 1.5, w: 0.3, k: 1, t: "tropen" },
    { id: "queenstown", name: "Queenstown", land: "nz", lon: 168.74, lat: -45.02, g: 2, w: 0.02, k: 1, t: "sued" },
    { id: "noumea", name: "Nouméa", land: "nc", lon: 166.21, lat: -22.01, g: 1.5, w: 0.1, k: 1, t: "tropen" },
    { id: "nadi", name: "Fidschi", land: "fj", lon: 177.44, lat: -17.76, g: 2.5, w: 0.02, k: 1, t: "tropen" },
  ];
  // Kontinent, grob nach Lage.
  function kontinentVon(c, europa) {
    if (europa) return "europa";
    if (c.lon < -30) return c.lat > 14 ? "nordamerika" : "suedamerika";
    if (c.lon > 110 && c.lat < -10) return "ozeanien";
    if (c.lon < 52 && c.lat < 37 && !(c.lon > 34 && c.lat > 29)) return c.lon > 34 && c.lat > 12 ? "nahost" : "afrika";
    if (c.lon < 60) return "nahost";
    return "asien";
  }
  // Sechs Kontinente: Nahost zählt zu Asien (Florian, 2026-11-29: Kontinente als leichter oder schwerer Start).
  for (const c of STAEDTE) c.r = c.r || kontinentVon(c, true);
  for (const c of WELT) { c.r = c.r || kontinentVon(c, false); if (c.r === "nahost") c.r = "asien"; }
  const KONTINENTE = { europa: "Europa", nordamerika: "Nordamerika", suedamerika: "Südamerika", afrika: "Afrika", asien: "Asien", ozeanien: "Ozeanien" };
  const ALLE = STAEDTE.concat(WELT);
  const STADT = Object.fromEntries(ALLE.map((s) => [s.id, s]));

  // Saisonfaktor für Urlauber.
  const SAISONEN = [
    { name: "Frühling", icon: "🌱", sonne: 1.0, schnee: 0.8, sued: 0.9, tropen: 1.0 },
    { name: "Sommer", icon: "☀️", sonne: 1.75, schnee: 0.7, sued: 0.7, tropen: 0.8 },
    { name: "Herbst", icon: "🍂", sonne: 0.9, schnee: 0.85, sued: 1.0, tropen: 1.0 },
    { name: "Winter", icon: "❄️", sonne: 0.6, schnee: 1.9, sued: 1.7, tropen: 1.6 },
  ];
  const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  // ---------- Manager ----------
  // Du bist der Manager deiner Airline: Name, Geschlecht und Aussehen legst du beim Start fest (später in "Meine Airline" änderbar).
  // Jedes Aussehen ist ein Porträt (mgr-*.png, malt ChatGPT, siehe BILDER-AUFTRAG.md 4c). "farbe" ist nur der Platzhalter, bis das Bild da ist.
  const GESCHLECHTER = { frau: { name: "Frau", anrede: "Frau" }, mann: { name: "Mann", anrede: "Herr" }, divers: { name: "Divers", anrede: "" } };
  const AUSSEHEN = [
    { id: "frau-1", geschlecht: "frau", farbe: "#C98B5E" }, { id: "frau-2", geschlecht: "frau", farbe: "#E8C39E" }, { id: "frau-3", geschlecht: "frau", farbe: "#8D5A3B" },
    { id: "frau-4", geschlecht: "frau", farbe: "#F0D2B6" }, { id: "frau-5", geschlecht: "frau", farbe: "#B07850" }, { id: "frau-6", geschlecht: "frau", farbe: "#D9A77C" },
    { id: "mann-1", geschlecht: "mann", farbe: "#D9A77C" }, { id: "mann-2", geschlecht: "mann", farbe: "#8D5A3B" }, { id: "mann-3", geschlecht: "mann", farbe: "#F0D2B6" },
    { id: "mann-4", geschlecht: "mann", farbe: "#B07850" }, { id: "mann-5", geschlecht: "mann", farbe: "#E8C39E" }, { id: "mann-6", geschlecht: "mann", farbe: "#C98B5E" },
  ];
  const aussehenFuer = (g) => AUSSEHEN.filter((a) => g === "divers" || a.geschlecht === g);
  // Prüft ein Profil und macht es sauber; ohne Namen gibt es kein Profil.
  function managerPruefen(m) {
    if (!m || typeof m !== "object") return null;
    const name = String(m.name || "").replace(/\s+/g, " ").trim().slice(0, 24);
    if (!name) return null;
    const geschlecht = GESCHLECHTER[m.geschlecht] ? m.geschlecht : "divers";
    const passend = aussehenFuer(geschlecht);
    const aussehen = passend.some((a) => a.id === m.aussehen) ? m.aussehen : passend[0].id;
    return { name, geschlecht, aussehen };
  }
  function managerSetzen(st, m) { const neu = managerPruefen(m); if (neu) st.manager = neu; return !!neu; }
  // So sprechen dich Assistenten und Rivalen an: "Frau Horn", "Herr Horn", bei Divers mit ganzem Namen.
  function anrede(m) {
    if (!m) return null;
    const g = GESCHLECHTER[m.geschlecht];
    const teile = m.name.split(" ");
    return g && g.anrede && teile.length > 1 ? g.anrede + " " + teile[teile.length - 1] : g && g.anrede ? g.anrede + " " + m.name : m.name;
  }
  // ---------- Zufall (mit Startwert, damit Partien nachspielbar sind) ----------
  function zufall(st) {
    st.rng = (st.rng + 0x6d2b79f5) | 0;
    let t = st.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const waehle = (st, liste) => liste[Math.floor(zufall(st) * liste.length)];


  // ---------- Die Airlines ----------
  // Am Start wählt man eine der 17 Airlines, nur wegen der Farben (Florian, 2026-11-29). Der Name ist änderbar.
  // kurz = Kürzel für die Flugzeugbilder in der Lackierung (grafiken/lack/air-flugzeug-<typ>-<kurz>.png).
  const AIRLINES = [
    { kurz: "ba", name: "British Airways", farbe: "#C8102E", farbe2: "#1B2A5C" },
    { kurz: "af", name: "Air France", farbe: "#2B5BD7", farbe2: "#E1262D" },
    { kurz: "lh", name: "Lufthansa", farbe: "#F7B500", farbe2: "#0A1D3D" },
    { kurz: "kl", name: "KLM", farbe: "#00A1DE", farbe2: "#003A70" },
    { kurz: "ib", name: "Iberia", farbe: "#D7192D", farbe2: "#F9B000" },
    { kurz: "tk", name: "Turkish Airlines", farbe: "#E81932", farbe2: "#C9D1D9" },
    { kurz: "en", name: "Air Dolomiti", farbe: "#1BB3A6", farbe2: "#E8F2F2" },
    { kurz: "az", name: "ITA Airways", farbe: "#2E7FE0", farbe2: "#2BB24C" },
    { kurz: "os", name: "Austrian", farbe: "#E4241B", farbe2: "#FFFFFF" },
    { kurz: "sk", name: "SAS", farbe: "#F28C28", farbe2: "#1B2F6B" },
    { kurz: "ei", name: "Aer Lingus", farbe: "#3FB98A", farbe2: "#0E6E5C" },
    { kurz: "tp", name: "TAP Air Portugal", farbe: "#2E9E5B", farbe2: "#E1262D" },
    { kurz: "a3", name: "Aegean", farbe: "#5FA8E8", farbe2: "#123A73" },
    { kurz: "u2", name: "easyJet", farbe: "#FF7A00", farbe2: "#FFFFFF" },
    { kurz: "lo", name: "LOT", farbe: "#6C8CF5", farbe2: "#14306B" },
    { kurz: "ew", name: "Eurowings", farbe: "#B0305C", farbe2: "#2BC4C4" },
    { kurz: "ay", name: "Finnair", farbe: "#9CC3E6", farbe2: "#0B1560" },
  ];

  // Reale Marken nach Region und Spielstil. Die KI-Charaktere gehören zum Spiel.
  // groesse: wie groß sie am Anfang sind (1 klein bis 5 Platzhirsch). heim: echte Homebase (nur Spiele mit Homebase).
  const RIVALEN = [
    { id: "r1", name: "British Airways", ersatz: "Virgin Atlantic", alterName: "Kontinentia", art: "vorsichtig", farbe: "#B48CF2", r: "europa", groesse: 5 },
    { id: "r2", name: "Air France", ersatz: "Corsair", alterName: "Rheinflug", art: "jaeger", farbe: "#E0607E", r: "europa", groesse: 4 },
    { id: "r3", name: "Turkish Airlines", ersatz: "SWISS", alterName: "Polarwind", art: "edel", farbe: "#5AB0FF", r: "europa", groesse: 3 },
    { id: "r4", name: "Pobeda", ersatz: "Ryanair", alterName: "Sonnair", art: "billig", farbe: "#E9A23B", r: "europa", groesse: 2, heim: "moskau" },
    { id: "r5", name: "Lufthansa", ersatz: "Condor", alterName: "Alpina", art: "ehrgeizig", farbe: "#8FD694", r: "europa", groesse: 1 },
    { id: "r6", name: "American Airlines", ersatz: "JetBlue", alterName: "Prärieair", art: "jaeger", farbe: "#6C8CF5", r: "nordamerika", groesse: 5, heim: "dallas" },
    { id: "r7", name: "Delta Air Lines", ersatz: "Alaska Airlines", alterName: "Küstenflug", art: "edel", farbe: "#F08A5D", r: "nordamerika", groesse: 3, heim: "atlanta" },
    { id: "r8", name: "United Airlines", ersatz: "Air Canada", alterName: "Seenland Air", art: "vorsichtig", farbe: "#4FC3C9", r: "nordamerika", groesse: 2, heim: "chicago" },
    { id: "r9", name: "Aeroméxico", ersatz: "Volaris", alterName: "Goldstaat", art: "ehrgeizig", farbe: "#E8C547", r: "nordamerika", groesse: 3, heim: "mexiko" },
    { id: "r10", name: "Southwest Airlines", ersatz: "Frontier Airlines", alterName: "Nordlicht", art: "billig", farbe: "#9AD1F5", r: "nordamerika", groesse: 1, heim: "houston" },
    { id: "r11", name: "LATAM Brasil", ersatz: "Azul", alterName: "Andenair", art: "ehrgeizig", farbe: "#7FD3C4", r: "suedamerika", groesse: 3, heim: "saopaulo" },
    { id: "r12", name: "Flybondi", ersatz: "JetSMART", alterName: "Condora", art: "billig", farbe: "#D97A3A", r: "suedamerika", groesse: 2, heim: "buenosaires" },
    { id: "r13", name: "GOL", ersatz: "Avianca", alterName: "Amazonia", art: "vorsichtig", farbe: "#5BBF6A", r: "suedamerika", groesse: 1, heim: "rio" },
    { id: "r14", name: "EgyptAir", ersatz: "Ethiopian Airlines", alterName: "Savannair", art: "ehrgeizig", farbe: "#C9785B", r: "afrika", groesse: 2, heim: "kairo" },
    { id: "r15", name: "FlySafair", ersatz: "Air Arabia Maroc", alterName: "Sahelflug", art: "billig", farbe: "#E3B05B", r: "afrika", groesse: 2, heim: "johannesburg" },
    { id: "r16", name: "Air Peace", ersatz: "Airlink", alterName: "Kapwind", art: "vorsichtig", farbe: "#6FA8DC", r: "afrika", groesse: 1, heim: "lagos" },
    { id: "r17", name: "Emirates", ersatz: "Etihad Airways", alterName: "Wüstenfalke", art: "edel", farbe: "#D4A373", r: "asien", groesse: 4, start: "dubai" },
    { id: "r18", name: "Qatar Airways", ersatz: "Oman Air", alterName: "Oasis Air", art: "jaeger", farbe: "#A3C4BC", r: "asien", groesse: 2, start: "doha" },
    { id: "r19", name: "ANA", ersatz: "EVA Air", alterName: "Pazifica", art: "jaeger", farbe: "#F0D35A", r: "asien", groesse: 5, heim: "osaka" },
    { id: "r20", name: "Singapore Airlines", ersatz: "Cathay Pacific", alterName: "Lotusair", art: "ehrgeizig", farbe: "#F49AC2", r: "asien", groesse: 3, heim: "singapur" },
    { id: "r21", name: "China United Airlines", ersatz: "Spring Airlines", alterName: "Monsun", art: "billig", farbe: "#7EA8BE", r: "asien", groesse: 2, heim: "peking" },
    { id: "r22", name: "Japan Airlines", ersatz: "STARLUX Airlines", alterName: "Kirschblüte", art: "edel", farbe: "#FFB3C6", r: "asien", groesse: 3, start: "tokio" },
    { id: "r23", name: "China Eastern Airlines", ersatz: "China Southern Airlines", alterName: "Seidenstraße", art: "vorsichtig", farbe: "#C7A27C", r: "asien", groesse: 1, heim: "shanghai" },
    { id: "r24", name: "Qantas", ersatz: "Air New Zealand", alterName: "Südkreuz", art: "ehrgeizig", farbe: "#64B6AC", r: "ozeanien", groesse: 3, heim: "sydney" },
    { id: "r25", name: "Jetstar", ersatz: "Virgin Australia", alterName: "Koralle", art: "billig", farbe: "#FF8C7A", r: "ozeanien", groesse: 1, heim: "melbourne" },
  ];

  // Wie leicht der Start auf einem Kontinent ist (Florian: Europa und Nordamerika leichter, Australien schwerer).
  const START_STUFE = { europa: "leicht", nordamerika: "leicht", asien: "mittel", suedamerika: "mittel", afrika: "schwer", ozeanien: "schwer" };

  // Fünf Charaktere. Jeder Rivale hat einen festen, damit man ihn mit der Zeit kennenlernt.
  // mut: wie viel er wagt · reserve: wie viel Geld er zurückhält · tempo: wie oft er hinschaut · geduld: Verlusttage, bis er
  // handelt · aktien: Lust auf Übernahmen · streit: wie gern er dem Spieler antwortet · abwehr: wie er seine Anteile schützt.
  const CHARAKTER = {
    vorsichtig: { name: "Vorsichtig", text: "Wächst langsam und hält viel Geld zurück.", mut: 0.4, reserve: 2.2, tempo: 0.8, geduld: 4, aktien: 0.02, streit: 0.3, abwehr: 1, gate: 0.3, neigung: { linie: 1, zweit: 1.1, drehkreuz: 0.9, aktien: 0.4, tilgen: 1 } },
    ehrgeizig: { name: "Ehrgeizig", text: "Will schnell groß werden und nimmt dafür Kredite.", mut: 1, reserve: 0.6, tempo: 1.25, geduld: 8, aktien: 0.08, streit: 0.7, abwehr: 0.6, gate: 0.4, neigung: { linie: 1.15, zweit: 1, drehkreuz: 1.3, aktien: 0.8, tilgen: 0.6 } },
    billig: { name: "Billigflieger", text: "Fliegt billig und kämpft über den Preis.", mut: 0.7, reserve: 1, tempo: 1, geduld: 6, aktien: 0.02, streit: 1, abwehr: 0.5, gate: 0.05, service: "billig", stufe: "angreifen", neigung: { linie: 1.1, zweit: 1, drehkreuz: 0.8, aktien: 0.4, tilgen: 1 } },
    edel: { name: "Edel", text: "Setzt auf Gates, große Flughäfen und teure Tickets.", mut: 0.6, reserve: 1.4, tempo: 0.9, geduld: 6, aktien: 0.05, streit: 0.5, abwehr: 0.9, gate: 0.9, service: "premium", stufe: "abschoepfen", gross: true, neigung: { linie: 1, zweit: 1.15, drehkreuz: 1.3, aktien: 0.6, tilgen: 1 } },
    jaeger: { name: "Aufkäufer", text: "Kauft Anteile an anderen Airlines und übernimmt sie.", mut: 0.8, reserve: 1, tempo: 0.9, geduld: 6, aktien: 0.2, streit: 0.5, abwehr: 0.8, gate: 0.4, neigung: { linie: 0.95, zweit: 0.95, drehkreuz: 1, aktien: 1.6, tilgen: 0.8 } },
  };

  // Drei Schwierigkeitsgrade. Alle Rivalen haben auf jeder Stufe dasselbe Startgeld und dieselben Regeln.
  // klug: wie genau sie rechnen · fehler: wie sehr sie sich verschätzen · takt: alle wie viele Tage sie hinschauen ·
  // reaktion: ob sie dem Spieler antworten · jagd: ob sie Anteile des Spielers kaufen · abwehr: ob sie sich gegen Übernahmen wehren.
  const GEGNER = {
    leicht: { name: "Leicht", text: "Rivalen lassen sich Zeit, verschätzen sich oft und lassen dich in Ruhe.", klug: 0.3, fehler: 1.1, takt: 7, reaktion: 0.15, jagd: 0, abwehr: 0.3, wachstum: 0.3 },
    mittel: { name: "Mittel", text: "Rivalen spielen ordentlich, antworten dir und wehren sich.", klug: 0.65, fehler: 0.55, takt: 4.5, reaktion: 0.6, jagd: 0.5, abwehr: 0.7, wachstum: 0.36 },
    schwer: { name: "Schwer", text: "Rivalen rechnen genau, greifen dich an und kaufen deine Anteile.", klug: 0.88, fehler: 0.2, takt: 3.5, reaktion: 1, jagd: 1, abwehr: 1, wachstum: 0.5 },
  };

  // ---------- Grundlagen ----------
  const cache = new WeakMap();
  function geaendert(st) { st.stand = (st.stand || 0) + 1; }
  const entfernungen = new Map();
  function entfernung(a, b) {
    let zeile = entfernungen.get(a);
    if (!zeile) entfernungen.set(a, (zeile = new Map()));
    const da = zeile.get(b);
    if (da !== undefined) return da;
    const A = STADT[a], B = STADT[b];
    const r = Math.PI / 180;
    const h = Math.sin(((B.lat - A.lat) * r) / 2) ** 2 + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin(((B.lon - A.lon) * r) / 2) ** 2;
    const km = Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
    zeile.set(b, km);
    return km;
  }
  const paar = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const tagVon = (st) => Math.floor(st.zeit) + 1;
  const saison = (tag) => SAISONEN[Math.floor((tag - 1) / REGELN.saisonTage) % 4];
  const ticket = (km) => REGELN.grundpreis + REGELN.proKm * Math.min(km, REGELN.langAb) + REGELN.proKmLang * Math.max(0, km - REGELN.langAb);
  const runde = (x, n) => Math.round(x / n) * n;
  function staedte() { return ALLE; }

  function entfernungsFaktor(km) {
    if (km < 250) return 0.3;               // da fährt man Zug
    if (km < 600) return 0.3 + 0.7 * (km - 250) / 350;
    if (km < 1500) return 1;
    return Math.max(0.45, 1 - (km - 1500) / 5000);
  }
  // Modellfaktoren für Freizeitverkehr. Nähe und Inlandsmarkt wirken auch ohne eigenen Zielzuschlag.
  function freizeitMarkt(A, B, km) {
    const nah = Math.max(0, 1 - km / 4500);
    const basis = A.land === B.land ? 1.15 : 1;
    const regional = (A.r === B.r ? 0.14 : 0.05) * nah;
    const ziel = ort => {
      const ferien = ort.t ? Math.max(0, 1 - 2 * ort.w) * (0.25 + 0.35 * nah) : 0;
      return basis + regional + ferien;
    };
    const markt = Math.max(ziel(A), ziel(B));
    if (A.id !== "palma" && B.id !== "palma") return markt;
    // Das Einzugsgebiet des Inselverkehrs ist kleiner als das eines internationalen Drehkreuzes.
    const quelle = A.id === "palma" ? B : A;
    const kernmarkt = { de: 1.8, es: 1.55, gb: 1.45 }[quelle.land];
    if (kernmarkt && !quelle.t) return kernmarkt;
    const naehe = Math.max(0, 1 - km / 2400);
    return (0.2 + 0.8 * naehe) * (quelle.t ? 0.8 : 1);
  }
  // Fluggäste pro Richtung und Tag, getrennt nach den vier Arten von Gästen.
  function grundNachfrage(st, a, b, tag) {
    if (st.version === 6) {
      const markt = streckenmaerkte[paar(a, b)];
      if (markt) {
        // Frühling entspricht Q2, Sommer Q3, Herbst Q4 und Winter Q1.
        const quartal = (Math.floor((tag - 1) / REGELN.saisonTage) + 1) % 4 + 1;
        const [spar, familie, geschaeft, geniesser] = markt[quartal] || markt[0];
        return { spar, familie, geschaeft, geniesser };
      }
    }
    const A = STADT[a], B = STADT[b];
    const km = entfernung(a, b);
    // Ohne belegtes Städtepaar bleibt ein kleiner modellierter Markt für neue Verbindungen.
    const basis = (st.version === 6 ? 0.062 : 1) * REGELN.nachfrage * Math.pow(A.g * B.g, REGELN.nachfrageExp) * entfernungsFaktor(km) / (A.r !== B.r ? 1.3 : 1);
    const sai = saison(tag);
    const sf = s => s.t ? sai[s.t] : 1;
    let ferien = Math.sqrt(sf(A) * sf(B));
    if (st.version === 6 && !!A.t !== !!B.t) {
      // Bei einem Ferienziel bestimmt dessen Saison die Urlaubsreisen.
      // Bei gemischten Wirtschaftsstandorten fällt die Spitze schwächer aus.
      const ziel = A.t ? A : B;
      const urlaubsgewicht = Math.max(0, 1 - 2 * ziel.w);
      const saisonSpitze = 0.65 * Math.max(0, sf(ziel) - 1);
      ferien += urlaubsgewicht * (sf(ziel) + saisonSpitze - ferien);
    }
    const markt = st.version === 6 ? freizeitMarkt(A, B, km) : 1;
    return mischung(basis, A, B, markt * Math.min(st.version === 6 ? 2.2 : 1.8, ferien), km);
  }
  // Wer reist zwischen zwei Städten? Jede Stadt hat ihren Charakter (Florian, 2026-11-30: "nach Palma wollen mehr Urlauber,
  // zwischen London und Frankfurt mehr Business"). Geschäftlich wird nur gereist, wenn beide Enden Geschäftsstädte sind:
  // Es zählt vor allem die schwächere der beiden. Urlauber sind Sparfüchse und Familien, zu Ferienzielen (Sonne, Schnee,
  // Tropen) reisen mehr Familien.
  // Dazu zählt die Entfernung (Florian, 2026-11-30: "bei sehr kurzen Flügen wollen hauptsächlich Business-Leute fliegen",
  // "an die Realität angleichen"):
  //  - kurz: Urlauber nehmen Zug oder Auto, im Flugzeug sitzen vor allem Geschäftsreisende.
  //  - mittel: die Urlaubsdistanz. Zu Ferienzielen fliegt die Masse, viele Sparfüchse und Familien, das ganze Jahr.
  //    Geld bringt dort die Menge, nicht das einzelne Ticket.
  //  - lang: teure Tickets, also weniger Sparfüchse; Familien nur zu Fernreisezielen. Dafür mehr Genießer und Geschäftsreisende.
  // Ohne km (Anzeige "wer reist hier" an einem Flughafen) gilt die reine Stadt-Mischung.
  function mischung(basis, A, B, ferien, km) {
    const M = REGELN.mischung, ferienziel = !!(A.t || B.t);
    let w = Math.min(0.75, 1.1 * (0.7 * Math.min(A.w, B.w) + 0.3 * Math.sqrt(A.w * B.w)));
    let spar = 1, fam = ferienziel ? 0.5 : 0.3, genuss = 0.08 + 0.1 * w, masse = 1;
    if (km !== undefined) {
      const kurz = Math.max(0, Math.min(1, (M.kurzBis - km) / (M.kurzBis - M.kurzAb)));
      const lang = Math.max(0, Math.min(1, (km - M.langAb) / (M.langVoll - M.langAb)));
      w = Math.min(0.85, w + (1 - w) * M.kurzGeschaeft * kurz * Math.min(1, w / 0.4));
      w = Math.min(0.85, w * (1 + M.langGeschaeft * lang));
      genuss = 0.08 + 0.1 * w + M.langGenuss * lang;
      spar = 1 - M.langSpar * lang;
      if (!ferienziel) fam *= 1 - M.langFamilie * lang;
      // Ferienziele: die Masse. Am stärksten auf der Urlaubsdistanz, auf sehr kurzen Strecken nicht (da fährt man hin).
      if (ferienziel) masse = 1 + (M.urlaubMasse - 1) * (1 - kurz) * (1 - 0.5 * lang) * (1 - Math.min(1, 2 * Math.min(A.w, B.w)));
    }
    const urlaub = basis * (1 - w) * 0.92 * ferien * masse;
    return { spar: urlaub * (1 - fam) * spar, familie: urlaub * fam, geschaeft: basis * w * 0.82, geniesser: basis * genuss };
  }
  // Der Charakter einer Stadt für die Anzeige am Flughafen: wer dort typischerweise reist, und ein Wort dafür.
  const stadtMischung = (stadt) => mischung(1, STADT[stadt], STADT[stadt], 1);
  const stadtArt = (stadt) => { const c = STADT[stadt]; return c.w >= 0.5 ? "Geschäftsstadt" : c.w <= 0.2 || (c.t && c.w <= 0.3) ? "Urlaubsziel" : "Gemischt"; };
  function flughafenVerkehr(st, id) {
    const [jahr, quelle] = flughafenstatistik[id];
    const tage = quelle.includes("2024") ? 366 : 365;
    const heute = st.flughafenverkehr?.tag === tagVon(st) && st.flughafenverkehr.orte[id];
    return { jahr, quelle, tagesschnitt: Math.round(jahr / tage), ab: heute?.ab || 0, an: heute?.an || 0 };
  }
  function flughafenNachfrage(st, id, tag) {
    const mix = jeGast(() => 0);
    let topZiel = null, topNachfrage = -1;
    for (const ziel of ALLE) {
      if (ziel.id === id) continue;
      const n = nachfrageVon(st, id, ziel.id, tag);
      const anzahl = summe(n);
      if (anzahl > topNachfrage) { topZiel = ziel.id; topNachfrage = anzahl; }
      for (const g of GAESTE) mix[g] += n[g];
    }
    const typ = STADT[id].t;
    if (!typ) return { mix, topZiel, hochsaison: null, saisonlage: null };
    const aktuell = saison(tag)[typ];
    const hoch = SAISONEN.reduce((best, s) => s[typ] > best[typ] ? s : best);
    return { mix, topZiel, hochsaison: hoch.name,
      saisonlage: aktuell === hoch[typ] ? "Hochsaison" : aktuell < 1 ? "geringere Feriennachfrage" : "normale Feriennachfrage" };
  }
  // So viele Reisende fliegen an einem Tag höchstens von einer Stadt ab. Alle Linien und Airlines teilen sich diese Menge.
  const reisende = (stadt) => Math.round(REGELN.reisende * Math.pow(STADT[stadt].g, 1.7));

  // ---------- Flughäfen: Gates und Vorfeld ----------
  const ARTEN = ["gate", "vorfeld"];
  function flughafen(st, stadt) {
    let f = st.flughaefen[stadt];
    if (!f) f = st.flughaefen[stadt] = { ausbau: 0, vollTage: 0, drehkreuz: null, reserviert: [] };
    return f;
  }
  // Wie viele Plätze es gibt (ohne die festen Plätze eines Drehkreuzes).
  function plaetzeGesamt(st, stadt, art) {
    const k = STADT[stadt].k, f = flughafen(st, stadt);
    return REGELN.plaetze[k][art] + f.ausbau * REGELN.ausbau[art] + (art === "gate" ? f.uebernommeneGates || 0 : 0);
  }
  // Wer steht wo? Liefert je Art eine Liste { aid, fid } in der Reihenfolge der Belegung.
  function belegung(st, stadt) {
    const c = cache.get(st);
    let b = c && c.belegungStand === st.stand ? c.belegung : null;
    if (!b) {
      b = {};
      for (const aid of st.reihenfolge) {
        const a = st.airlines[aid];
        if (a.weg) continue;
        for (const f of a.flotte) {
          if (!f.linie) continue;
          for (const [s, art] of [[f.linie.a, f.linie.pa], [f.linie.b, f.linie.pb]]) {
            const x = b[s] || (b[s] = { gate: [], vorfeld: [] });
            x[art].push({ aid, fid: f.id });
          }
        }
      }
      const alt = cache.get(st) || {};
      cache.set(st, Object.assign(alt, { belegungStand: st.stand, belegung: b }));
    }
    return b[stadt] || { gate: [], vorfeld: [] };
  }
  const STANDORT = { linien: 6, abfluege: 6, rabatt: 0.15, toleranz: 3 };
  function standortFrei(a) {
    if (a.flotte.length < STANDORT.linien) return false;
    const strecken = new Set();
    for (const {linie} of a.flotte) {
      if (linie) strecken.add(paar(linie.a, linie.b));
      if (strecken.size >= STANDORT.linien) return true;
    }
    return false;
  }
  function standortVereinbaren(st, aid, stadt) {
    const a = st.airlines[aid];
    if (st.version !== 6 || !a || a.weg || !STADT[stadt] || a.basis === stadt || !standortFrei(a)) return false;
    const vertraege = a.standorte ||= {};
    if (vertraege[stadt]) return false;
    const ab = tagVon(st) + (Number.isInteger(st.zeit) ? 0 : 1);
    vertraege[stadt] = { ab, aktiv: false, fehltage: 0, abfluege: 0 };
    geaendert(st);
    return true;
  }
  function standortTag(st, a, tag) {
    for (const v of Object.values(a.standorte || {})) {
      if (!standortFrei(a)) { v.aktiv = false; v.abfluege = 0; v.fehltage = 0; continue; }
      if (tag >= v.ab) {
        v.fehltage = v.abfluege >= STANDORT.abfluege ? 0 : v.fehltage + 1;
        if (!v.fehltage) v.aktiv = true;
        if (v.fehltage >= STANDORT.toleranz) v.aktiv = false;
      }
      v.abfluege = 0;
    }
  }
  function standortVorrecht(st, aid, stadt) {
    const a = st.airlines[aid];
    return !!a?.standorte?.[stadt]?.aktiv && standortFrei(a);
  }
  function gateFreigeben(st, aid, alt, neu) {
    if (st.version !== 6 || !alt) return;
    for (const [stadt, art] of [[alt.a, alt.pa], [alt.b, alt.pb]]) {
      if (art !== "gate" || eigenesDrehkreuz(st, stadt, aid)) continue;
      if (neu && ((neu.a === stadt && neu.pa === art) || (neu.b === stadt && neu.pb === art))) continue;
      if (st.reihenfolge.some(id => id !== aid && !st.airlines[id].weg && standortVorrecht(st,id,stadt))) {
        flughafen(st,stadt).reserviert.push({ aid: "__standort", art, von: aid, bisZeit: st.zeit + 1, bis: tagVon(st) + 1 });
      }
    }
  }
  function reservierungNutzbar(st, r, aid, stadt) {
    return r.aid === aid || (r.aid === "__standort" && r.bisZeit > st.zeit && r.von !== aid && standortVorrecht(st,aid,stadt));
  }
  function reservierungNutzen(st, stadt, aid, art) {
    const liste = flughafen(st,stadt).reserviert;
    let i = liste.findIndex(r => r.art === art && r.aid === aid);
    if (i < 0) i = liste.findIndex(r => r.art === art && reservierungNutzbar(st,r,aid,stadt));
    if (i >= 0) liste.splice(i,1);
  }
  // Freie Plätze für eine bestimmte Airline. Das Drehkreuz bringt dem Besitzer eigene, feste Plätze.
  function frei(st, stadt, art, aid) {
    const f = flughafen(st, stadt);
    const liste = belegung(st, stadt)[art];
    if (st.version === 6) {
      if (aid && eigenesDrehkreuz(st, stadt, aid)) return art === "gate" ? Math.max(0, st.airlines[aid].gates - liste.filter(x => x.aid === aid).length) : 0;
      const belegt = liste.filter(x => !eigenesDrehkreuz(st, stadt, x.aid)).length;
      return Math.max(0, plaetzeGesamt(st, stadt, art) - belegt - f.reserviert.filter(r => r.art === art && !(r.bisZeit <= st.zeit) && !reservierungNutzbar(st,r,aid,stadt)).length);
    }
    const fest = f.drehkreuz ? REGELN.drehkreuzPlaetze[art] : 0;
    let belegt = 0, eigen = 0;
    for (const x of liste) { if (x.aid === f.drehkreuz) eigen++; else belegt++; }
    belegt += Math.max(0, eigen - fest);
    const reserviert = f.reserviert.filter((r) => r.art === art && r.aid !== aid).length;
    let n = plaetzeGesamt(st, stadt, art) - belegt - reserviert;
    if (aid && aid === f.drehkreuz) n += Math.max(0, fest - eigen);
    return Math.max(0, n);
  }
  // Für die Draufsicht: jedes Gate und jeder Stellplatz mit Besitzer (oder frei).
  function platzListe(st, stadt) {
    const f = flughafen(st, stadt), b = belegung(st, stadt);
    const out = {};
    for (const art of ARTEN) {
      if (st.version === 6) {
        const liste = b[art].filter(x => !eigenesDrehkreuz(st, stadt, x.aid));
        for (const r of f.reserviert.filter(r => r.art === art && !(r.bisZeit <= st.zeit))) liste.push({ aid: r.aid, reserviert: true });
        while (liste.length < plaetzeGesamt(st, stadt, art)) liste.push({ aid: null });
        if (art === "gate") for (const a of Object.values(st.airlines).filter(a => !a.weg && a.basis === stadt)) {
          const eigene = b.gate.filter(x => x.aid === a.id);
          liste.push(...eigene);
          for (let i = eigene.length; i < a.gates; i++) liste.push({ aid: null, eigentuemer: a.id });
        }
        out[art] = liste;
        continue;
      }
      const fest = f.drehkreuz ? REGELN.drehkreuzPlaetze[art] : 0;
      const n = plaetzeGesamt(st, stadt, art) + fest;
      const liste = b[art].map((x) => ({ aid: x.aid, fid: x.fid }));
      for (const r of f.reserviert) if (r.art === art) liste.push({ aid: r.aid, reserviert: true });
      // Die festen Plätze des Drehkreuzes liegen ganz rechts. Die ersten Flugzeuge des Besitzers stehen dort.
      const eigen = [];
      for (let i = 0; i < liste.length && eigen.length < fest; i++) if (liste[i].aid === f.drehkreuz && !liste[i].reserviert) eigen.push(liste.splice(i--, 1)[0]);
      while (liste.length + fest < n) liste.push({ aid: null });
      while (eigen.length < fest) eigen.unshift({ aid: null });
      out[art] = liste.concat(eigen);
    }
    return out;
  }
  const istVoll = (st, stadt) => ARTEN.every((art) => frei(st, stadt, art, null) === 0);
  function miete(st, stadt, art, aid) {
    const k = STADT[stadt].k;
    if (st.version === 6 && aid && eigenesDrehkreuz(st, stadt, aid)) return 0;
    let m = REGELN.miete[art][k];
    if (aid && eigenesDrehkreuz(st, stadt, aid)) m *= 1 - REGELN.drehkreuzRabatt;
    return m;
  }

  // ---------- Flugzeuge und Linien ----------
  function kabineGrenzen(typ) {
    const sitze = TYPEN[typ].sitze;
    if (sitze < 100) return { business: 0, first: 0 };
    if (sitze < 250) return { business: 0.2, first: 0 };
    if (sitze < 500) return { business: 0.4, first: 0.1 };
    return { business: KLASSEN_MAX.business, first: KLASSEN_MAX.first };
  }
  function kabineStandard(typ, a) {
    const g = kabineGrenzen(typ), art = a ? profil(a).klassen : "standard";
    const b = art === "billig" ? 0 : art === "premium" ? g.business : Math.min(g.business, g.business >= 0.4 ? 0.2 : 0.1);
    return { business: b, first: art === "premium" ? Math.min(g.first, 0.1) : 0 };
  }
  // Sitze je Klasse: Business braucht doppelt so viel Platz, First dreimal so viel.
  // Enge Bestuhlung bringt mehr Sitze, aber nie mehr, als der Hersteller für den Typ zulässt.
  function sitzeVon(a, f) {
    const t = TYPEN[f.typ], lang = f.linie && entfernung(f.linie.a,f.linie.b) >= 3000;
    if (a.hq) {
      const mix = f.linie?.sitze || { eco: t.sitze, business: 0, first: 0 };
      return { ...mix, gesamt: mix.eco + mix.business + mix.first };
    }
    const ek = lang ? "langEco":"kurzEco", bk = lang ? "langBusiness":"kurzBusiness";
    const k = f.kabine || {business:0,first:0}, anteilFirst = lang ? k.first : 0;
    const first = t.sitze*anteilFirst/KABINENDIENST.first.flaeche[a.dienst.first.sitz];
    const business = t.sitze*k.business/KABINENDIENST[bk].flaeche[a.dienst[bk].sitz];
    const eco = Math.min(t.max || Infinity,t.sitze/KABINENDIENST[ek].flaeche[a.dienst[ek].sitz])*(1-k.business-anteilFirst);
    return { first, business, eco, gesamt: first + business + eco };
  }
  // Wie oft pendelt ein Flugzeug am Tag? Kurzstrecke oft, Langstrecke selten (Florian, 2026-11-29).
  // Am Boden: kleine Flugzeuge 30 Minuten, Mittelstrecke 45, Großraum 60, A380 90. "Gründlich" einsteigen kostet 15 Minuten mehr.
  // Am Vorfeld geht es bei großen Flugzeugen langsamer: Die Gäste kommen mit dem Bus und steigen über Treppen ein.
  // Propellerflugzeuge merken davon nichts, Regionaljets brauchen je Halt 10 Minuten länger, Mittelstrecke 20,
  // Großraum 30, der A380 45 (Florian, 2026-11-29: Das Gate soll sich lohnen, aber nicht durch viel mehr Gäste).
  const vorfeldZeit = (typ) => (TYPEN[typ].stufe >= 4 ? REGELN.vorfeldZeit.riese : REGELN.vorfeldZeit[TYPEN[typ].gruppe] || 0);
  const bodenzeit = (a, typ, vorfeld) => TYPEN[typ].boden + profil(a).wende + vorfeldZeit(typ) * (vorfeld || 0) / 2;
  const vorfeldEnden = (l) => (l ? (l.pa === "vorfeld") + (l.pb === "vorfeld") : 0);
  function takt(a, typ, km, vorfeld) {
    const t = TYPEN[typ];
    const flug = km / t.kmh + REGELN.rollen;
    // Mehr Sitzreihen und das Beladen warmer Economy-Menüs verlängern die Abfertigung.
    // Auf kurzen Umläufen fällt dieselbe zusätzliche Bodenzeit stärker ins Gewicht.
    const economy = a.dienst[km >= 3000 ? "langEco" : "kurzEco"];
    const zusatzMinuten = (economy.sitz === 0 ? 5 : 0) + (economy.essen === 2 ? 6 : 0);
    const boden = bodenzeit(a, typ, vorfeld) + zusatzMinuten / 60;
    const umlauf = 2 * (flug + boden);
    // Zwischen 2.500 und 4.000 km steigt die Zeit in der Luft gleichmäßig von 17 auf 20 Stunden (kein Sprung mehr bei 3.000 km).
    const stunden = REGELN.stunden + (REGELN.stundenLang - REGELN.stunden) * Math.max(0, Math.min(1, (km - 2500) / 1500));
    const rt = Math.min(REGELN.maxUmlaeufe, stunden / umlauf);
    return { flug, umlauf, rt, fluege: 2 * rt, boden };
  }
  const kannFliegen = (typ, km) => TYPEN[typ].reichweite >= km;
  // Große Flugzeuge brauchen große Flughäfen: Großraum (787, A350, 777) nur Großflughafen oder Weltdrehkreuz, der A380 nur
  // Weltdrehkreuz (Florian, 2026-11-29). Liefert null oder den Grund.
  const mindestKlasse = (typ) => (TYPEN[typ].stufe >= 4 ? 3 : TYPEN[typ].stufe >= 3 ? 2 : 1);
  const landeGrund = (typ, stadt) => (STADT[stadt].k >= mindestKlasse(typ) ? null : TYPEN[typ].stufe >= 4 ? "welt" : "gross");
  const kannStrecke = (typ, a, b) => kannFliegen(typ, entfernung(a, b)) && !landeGrund(typ, a) && !landeGrund(typ, b);
  const flugzeugPreis = (typ) => TYPEN[typ].preis;
  const verkaufWert = (f) => Math.round(TYPEN[f.typ].preis * REGELN.verkaufAnteil);

  // ---------- Anziehung und Tagesrechnung ----------
  function anziehung(st, a, l, gast) {
    const sv = profil(a), preis = tarifFaktor(a, l, gast);
    const gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
    let f = sv.gast[gast] * preis * (1 + 0.12*((a.sterne||3)-3)) * (1 + REGELN.qualitaet * sv.komfort) * Math.pow(REGELN.gateAnziehung, gates);
    for (const s of [l.a, l.b]) if (eigenesDrehkreuz(st, s, a.id)) f *= 1 + REGELN.drehkreuzGaeste;
    return f;
  }
  // So wirkt die Preisstufe auf eine Gruppe von Gästen (1 = normal).
  const preisWirkung = tarifFaktor;
  // Wie stark Preis und Stil die Gäste dieser Gruppe anziehen (1 = normal).
  function zugkraft(a, l, gast) {
    const sv = profil(a), preis = tarifFaktor(a, l, gast);
    return sv.gast[gast] * preis;
  }
  // ---------- Warum fliegt eine Gästeart (nicht) gern mit dir? (Florian, 2026-11-30) ----------
  // Je Gästeart: Urteil (ja / mittel / nein), die Gründe in einfachen Worten und der eine Schritt, der am meisten hilft.
  // Gerechnet wird nur mit dem, was die Gästeart von dir unterscheidet: Preisstufe, Gebühren und Boarding, Sitz und Essen
  // in ihrer Klasse, Gate. Sterne und Drehkreuz wirken auf alle gleich und stehen woanders. Den Vergleich mit Rivalen
  // auf derselben Strecke liefert nur ein Analyst.
  const GAST_KLASSE = { eco: "Economy", business: "Business", first: "First" };
  function gastWert(a, l, km, sitze, g) {
    const sv = profil(a), gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
    return preisWirkung(a, l, g) * sv.gast[g] * (1 + REGELN.qualitaet * sv.komfort) * dienstFaktor(a, km, sitze, g) * Math.pow(REGELN.gateAnziehung, gates);
  }
  const gastStufe = (w) => (w < 0.9 ? "nein" : w > 1.03 ? "ja" : "mittel");
  function gastGruende(st, aid, l, sitze) {
    const a = st.airlines[aid], km = entfernung(l.a, l.b), lang = km >= 3000;
    const g0 = a.grundsaetze || VORLAGEN[a.service] || VORLAGEN.standard;
    // Welche Klassen eine Gästeart nutzt (wie dienstFaktor): Sparfüchse und Familien nur Economy.
    const klassen = (g) => {
      const k = [["eco", lang ? "langEco" : "kurzEco"]];
      if (g === "geschaeft" || g === "geniesser") {
        if (sitze.business > 0) k.push(["business", lang ? "langBusiness" : "kurzBusiness"]);
        if (lang && sitze.first > 0) k.push(["first", "first"]);
      }
      return k;
    };
    const geltung = lang ? "für alle Langstrecken" : "für alle Kurzstrecken";
    const rg = (a.assistenten && a.assistenten.analyst) || 0;
    const rivalen = (rechnung(st).angebote[paar(l.a, l.b)] || []).filter((e) => e.aid !== aid);
    const ich = {};
    for (const g of GAESTE) ich[g] = anziehung(st, a, l, g) * dienstFaktor(a, km, sitze, g);
    const out = {};
    for (const g of GAESTE) {
      const wert = gastWert(a, l, km, sitze, g), stufe = gastStufe(wert);
      const gruende = [];
      const plus = (text) => gruende.push({ art: "plus", text }), minus = (text, kurz) => gruende.push({ art: "minus", text, kurz }), gleich = (text) => gruende.push({ art: "gleich", text });
      // Preis
      const pw = preisWirkung(a, l, g), sk = STUFEN[l.stufe || "normal"].kurz;
      if (pw < 0.9) minus("Preis „" + sk + "“ ist ihnen zu teuer.", "Ticket zu teuer");
      else if (pw < 0.97) minus("Preis „" + sk + "“ ist ihnen etwas zu teuer.", "etwas zu teuer");
      else if (pw > 1.02) plus("Preis „" + sk + "“ lockt sie.");
      else gleich("Preis „" + sk + "“ passt ihnen.");
      // Sitz und Essen je Klasse
      for (const [kl, key] of klassen(g)) {
        const soll = KABINENDIENST[key].soll[GAESTE.indexOf(g)];
        if (!soll) continue;
        const w = a.dienst[key], D = KABINENDIENST[key], wo = GAST_KLASSE[kl];
        const fehlt = [];
        if (w.sitz < soll[0]) fehlt.push(["Sitz", D.sitz[w.sitz], D.sitz[soll[0]]]);
        if (w.essen < soll[1]) fehlt.push(["Essen", D.essen[w.essen], D.essen[soll[1]]]);
        for (const [was, hat, will] of fehlt) minus(wo + ": " + was + " „" + hat + "“ ist ihnen zu wenig, sie erwarten „" + will + "“.", "wollen " + will + " in " + wo);
        if (!fehlt.length) {
          if (w.sitz > soll[0] || w.essen > soll[1]) plus(wo + ": " + D.sitz[w.sitz] + " und " + D.essen[w.essen] + ", mehr als erwartet. Dafür zahlen sie etwas mehr.");
          else gleich(wo + ": " + D.sitz[w.sitz] + " und " + D.essen[w.essen] + ", genau wie erwartet.");
        }
      }
      // Gebühren und Boarding (Grundsätze für alle)
      if (g === "familie") {
        if (g0.koffer === "gebuehr") minus("Koffer kosten extra. Familien reisen mit viel Gepäck.", "Koffer kosten extra");
        if (g0.platzwahl === "gebuehr") minus("Sitzplatz kostet extra. Familien wollen zusammensitzen.", "Sitzplatz kostet extra");
      } else if (g === "spar") {
        if (profil(a).komfort < 0) plus("Gebühren und schnelles Boarding stören sie nicht. Sie mögen es einfach.");
      } else {
        if (g0.boarding === "schnell") minus("Schnelles Boarding: Sie fühlen sich gehetzt.", "Boarding zu hektisch");
        if (g0.koffer === "gebuehr" || g0.platzwahl === "gebuehr") minus("Gebühren für Koffer oder Sitzplatz stören sie.", "Gebühren stören");
      }
      // Business an Bord? Wer vorne sitzen will, sitzt sonst in der Economy und zahlt weniger.
      if ((g === "geschaeft" || g === "geniesser") && !sitze.business && km >= 800)
        gleich("Keine Business an Bord. Wer vorne sitzen will, fliegt Economy und zahlt weniger.");
      // Gate: Geschäftsreisende mögen kurze Wege.
      if (g === "geschaeft") {
        const gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
        if (gates) plus("Gate an " + (gates === 2 ? "beiden Enden" : "einem Ende") + ": kurze Wege.");
        else gleich("Nur Vorfeld: Ein Gate mögen sie etwas lieber.");
      }
      // Rivalen auf derselben Strecke: nur mit Analyst.
      let rivale = null;
      if (rivalen.length) {
        if (!rg) gleich("Hier fliegen auch Rivalen. Ein Analyst vergleicht dich mit ihnen.");
        else {
          const best = rivalen.reduce((x, e) => (e.att[g] > x.att[g] ? e : x));
          const r = st.airlines[best.aid], rl = (r.flotte.find((f) => f.id === best.fid) || {}).linie;
          const name = r.name;
          if (rl && best.att[g] > ich[g] * 1.08) {
            const warum = [];
            if (preisWirkung(r, rl, g) > pw * 1.03) warum.push("billiger");
            if (dienstFaktor(r, km, best.sitze, g) > dienstFaktor(a, km, sitze, g) * 1.03) warum.push("besserer Service");
            if ((r.sterne || 3) > (a.sterne || 3)) warum.push("mehr Sterne");
            if (eigenesDrehkreuz(st, l.a, r.id) || eigenesDrehkreuz(st, l.b, r.id)) warum.push("Drehkreuz");
            rivale = name;
            minus(name + " lockt sie stärker" + (warum.length ? ": " + warum.join(", ") : "") + ".", name + " lockt mehr");
          } else if (rl && ich[g] > best.att[g] * 1.08) plus("Du lockst sie stärker als " + name + ".");
          else if (rl) gleich("Gleichauf mit " + name + ".");
        }
      }
      // Der Weg zu "gern": höchstens drei Schritte, jeder der beste vom vorigen Stand aus. Bei gleichem Urteil zuerst,
      // was den Grund behebt (Service, Gebühren), erst dann der Preis. Dazu eine Alternative der anderen Art.
      const kandidatenVon = (aX, lX) => {
        const gX = aX.grundsaetze || g0, liste = [];
        const versuch = (a2, l2, text, kosten, aktion) => liste.push({ a: a2, l: l2, text, kosten, aktion, wert: gastWert(a2, l2, km, sitze, g) });
        const grund = (k, o) => ({ ...aX, grundsaetze: { ...gX, [k]: o } });
        const dienst = (k, art, n) => ({ ...aX, dienst: { ...aX.dienst, [k]: { ...aX.dienst[k], [art]: n } } });
        const ecoKey = klassen(g)[0][1];
        if (g === "familie") {
          if (gX.koffer === "gebuehr") versuch(grund("koffer", "inklusive"), lX, "Koffer inklusive", "9 € weniger je Gast, für alle Linien", { art: "service", klasse: ecoKey });
          if (gX.platzwahl === "gebuehr") versuch(grund("platzwahl", "kostenlos"), lX, "Sitzplatzwahl kostenlos", "5 € weniger je Gast, für alle Linien", { art: "service", klasse: ecoKey });
        }
        if (g === "geschaeft" || g === "geniesser") {
          if (gX.boarding === "schnell") versuch(grund("boarding", "gruendlich"), lX, "Boarding „Gründlich“", "15 Min länger am Boden, für alle Linien", { art: "service", klasse: ecoKey });
        }
        for (const [kl, key] of klassen(g)) {
          const w = aX.dienst[key], D = KABINENDIENST[key];
          if (!KABINENDIENST[key].soll[GAESTE.indexOf(g)]) continue;
          if (w.essen < 2) versuch(dienst(key, "essen", w.essen + 1), lX, GAST_KLASSE[kl] + ": Essen „" + D.essen[w.essen + 1] + "“",
            "+" + (D.kosten[w.essen + 1] - D.kosten[w.essen]) + " € je Gast, " + geltung, { art: "service", klasse: key });
          if (w.sitz < 2) versuch(dienst(key, "sitz", w.sitz + 1), lX, GAST_KLASSE[kl] + ": Sitz „" + D.sitz[w.sitz + 1] + "“",
            (kl === "eco" ? "weniger Sitze" : "braucht mehr Platz") + ", " + geltung, { art: "service", klasse: key });
        }
        const billiger = lX.stufe === "abschoepfen" ? "normal" : lX.stufe === "angreifen" ? null : "angreifen";
        if (billiger) versuch(aX, { ...lX, stufe: billiger }, "Preis „" + STUFEN[billiger].kurz + "“", "weniger je Ticket, nur diese Linie", { art: "preis", stufe: billiger });
        return liste;
      };
      const rang = { nein: 0, mittel: 1, ja: 2 };
      const bessere = (wertVorher, liste) => liste.filter((k) => k.wert > wertVorher * 1.01).map((k) => ({ ...k, stufe: gastStufe(k.wert) }))
        .sort((x, y) => rang[y.stufe] - rang[x.stufe] || (x.aktion.art === "preis") - (y.aktion.art === "preis") || y.wert - x.wert);
      const weg = [];
      let jetzt = { a, l, wert };
      const erste = bessere(wert, kandidatenVon(a, l));
      while (weg.length < 3 && gastStufe(jetzt.wert) !== "ja") {
        const best = (weg.length ? bessere(jetzt.wert, kandidatenVon(jetzt.a, jetzt.l)) : erste)[0];
        if (!best) break;
        weg.push(best); jetzt = best;
      }
      const ohne = (k) => { const { a: _a, l: _l, ...rest } = k; return rest; };
      const schritte = weg.map(ohne);
      const schritt = schritte[0] || null;
      const alt = schritt ? erste.find((k) => (k.aktion.art === "preis") !== (schritt.aktion.art === "preis") && rang[k.stufe] > rang[stufe]) : null;
      const alternative = alt && !schritte.some((k) => k.text === alt.text) ? ohne(alt) : null;
      const reihe = { minus: 0, plus: 1, gleich: 2 };
      gruende.sort((x, y) => reihe[x.art] - reihe[y.art]);
      const haupt = gruende.find((x) => x.art === "minus");
      out[g] = { wert, stufe, gruende, schritt, schritte, alternative, rivale,
        kurz: haupt ? haupt.kurz : stufe === "ja" ? "bekommen mehr als erwartet" : stufe === "mittel" ? "genau wie erwartet" : "Preis und Service passen" };
    }
    return out;
  }
  // ---------- Schätzung neuer Strecken (2026-11-30) ----------
  // Wer eine Strecke noch nicht fliegt, kennt ihre Reisenden nur ungefähr. Der Fehler ist je Strecke fest (zweimal
  // nachsehen hilft nicht) und wird mit einem besseren Analysten kleiner. Vorschau, Kartenfarbe und Empfehlung rechnen
  // alle mit derselben geschätzten Zahl. Fliegt man die Strecke, sieht man die echten Zahlen. Rivalen verschätzen sich
  // auf ihre eigene Art (kiIrrtum).
  let sicht = null;      // { pr, f }: Solange gesetzt, rechnet verteilen auf dieser Strecke mit f × Reisenden.
  function sichtFuer(st, aid, a, b) {
    if (aid !== SPIELER) return null;
    const air = st.airlines[aid], pr = paar(a, b);
    if (air.flotte.some((f) => f.linie && paar(f.linie.a, f.linie.b) === pr)) return null;
    const breite = REGELN.schaetzFehler[air.hq ? niveau(air,"analyse") : air.assistenten?.analyst || 0];
    return { pr, f: 1 + (hash("schaetz" + (st.schaetz || 0) + pr) * 2 - 1) * breite, breite };
  }
  function mitSicht(s, f, tun) {
    const vorher = sicht;
    sicht = s ? { pr: s.pr, f } : null;
    try { return tun(); } finally { sicht = vorher; }
  }
  const reisendeAuf = (st, a, b, tag) => { const n = grundNachfrage(st, a, b, tag); return sicht && sicht.pr === paar(a, b) ? jeGast((g) => n[g] * sicht.f) : n; };
  function rechnung(st) {
    const c = cache.get(st) || {};
    const tag = tagVon(st);
    if (c.r && c.stand === st.stand && c.tag === tag) return c.r;
    const r = berechnen(st, tag);
    cache.set(st, Object.assign(c, { stand: st.stand, tag, r }));
    return r;
  }
  // Umsteiger am eigenen Drehkreuz. ziele: wie viele andere Städte die Airline von dort anfliegt.
  function andereZiele(a, hub, ohne) {
    const z = new Set();
    for (const f of a.flotte) if (f.linie && (f.linie.a === hub || f.linie.b === hub)) z.add(f.linie.a === hub ? f.linie.b : f.linie.a);
    z.delete(ohne);
    return z.size;
  }
  // An welchen Enden einer Linie das eigene Drehkreuz liegt, und wie viele andere Ziele es dort gibt. Der Anteil der
  // Umsteiger an der Nachfrage wird beim Abrechnen eingetragen (nur für die Anzeige).
  function umsteigerVon(st, a, l) {
    const hub = { a: eigenesDrehkreuz(st, l.a, a.id), b: eigenesDrehkreuz(st, l.b, a.id) };
    let ziele = 0;
    if (hub.a) ziele = Math.max(ziele, andereZiele(a, l.a, l.b));
    if (hub.b) ziele = Math.max(ziele, andereZiele(a, l.b, l.a));
    return { anteil: 0, hub, ziele };
  }
  // Reisende zwischen zwei Städten, je Spieltag gemerkt (wird für Umsteiger sehr oft gebraucht).
  const nMerk = { tag: -1, version: 0, m: new Map() };
  function nachfrageVon(st, a, b, tag) {
    if (nMerk.tag !== tag || nMerk.version !== st.version) { nMerk.version = st.version; nMerk.tag = tag; nMerk.m.clear(); }
    const k = paar(a, b);
    let n = nMerk.m.get(k);
    if (!n) nMerk.m.set(k, n = grundNachfrage(st, a, b, tag));
    return n;
  }
  // Wie gern steigt man für X nach Y an diesem Flughafen um? 1 = liegt genau auf dem Weg, 0 = zu großer Umweg oder so
  // nah, dass niemand umsteigt.
  function umwegLust(x, y, hub) {
    const d = entfernung(x, y);
    if (d < REGELN.umsteigerAbKm) return 0;
    return Math.max(0, 1 - ((entfernung(x, hub) + entfernung(hub, y)) / d - 1) / REGELN.umsteigerUmweg);
  }
  // Die Drehkreuz-Netze aus einer Liste von Angeboten: je Airline und Drehkreuz die Speichen (Ziel -> Flugzeuge dorthin).
  function drehkreuzNetze(st, liste) {
    const netze = {};
    for (const e of liste) for (const [hub, sp] of [[e.a, e.b], [e.b, e.a]]) {
      if (st.version !== 6 && !eigenesDrehkreuz(st, hub, e.aid)) continue;
      const N = netze[e.aid + "|" + hub] || (netze[e.aid + "|" + hub] = { aid: e.aid, hub, speichen: {} });
      (N.speichen[sp] = N.speichen[sp] || []).push(e);
    }
    return Object.values(netze).filter((N) => Object.keys(N.speichen).length >= 2);
  }
  // Ereignisse am Anschlussort aus demselben Pendeltakt wie die Flugabrechnung.
  function anschlussZeiten(st, e, hub, abflug) {
    const a = st.airlines[e.aid], tag = Math.floor(st.zeit);
    const f = flugzeugVon(a,e.fid) || { gekauft: tag + 1 };
    const t = e.takt, rt = t.basisRt ?? t.rt;
    const phase = abflug ? (hub === e.a ? 0 : 0.5) : (hub === e.b ? 0 : 0.5) + t.flug/t.umlauf;
    const zeiten = [];
    for (let d = tag; d <= tag + (abflug ? 1 : 0); d++) {
      const anfang = betriebsZeit(a,f,d)*rt + hash(e.fid);
      const ende = betriebsZeit(a,f,d+1)*rt + hash(e.fid);
      for (let n = Math.floor(anfang-phase)+1; n+phase <= ende; n++) {
        zeiten.push(d+1-(ende-n-phase)/rt);
      }
    }
    return zeiten;
  }
  function anschlussPasst(st, von, nach, hub) {
    const ab = anschlussZeiten(st,nach,hub,true);
    return anschlussZeiten(st,von,hub,false).some(an => ab.some(t => t-an >= 0.5/24 && t-an <= 4/24));
  }
  const freiePlaetze = (e) => Math.max(0, e.kap - summe(e.pax));
  // So viele Plätze werden besetzt, wenn "wunsch" Leute mitwollen (siehe verteilen).
  const besetzt = (e, wunsch) => { const x = wunsch / e.kap, k = REGELN.fuellen; return k ? e.kap * x / Math.pow(1 + Math.pow(x, k), 1 / k) : Math.min(e.kap, wunsch); };
  // Wollen U Umsteiger auf die Flugzeuge einer Speiche, bekommen sie zuerst die Plätze, die sonst leer blieben. Ist das
  // Flugzeug voll, gehen direkte Gäste vor (sie zahlen mehr): Umsteiger zählen dann nur zu einem Teil (umsteigerRang).
  // Liefert die Plätze je Flugzeug.
  function umPlaetze(es, U) {
    const kap = es.reduce((x, e) => x + e.kap, 0), R = REGELN.umsteigerRang;
    return es.map((e) => {
      const u = U * e.kap / kap, w = e.wunsch || 0;
      if (u <= 0) return 0;
      return Math.min(u, Math.max(besetzt(e, w + u) - summe(e.pax), besetzt(e, w + R * u) * R * u / (w + R * u)));
    });
  }
  // Umsteiger in ein Flugzeug setzen: dazu je Gästeart, wunsch = so viele wollten. Direkte Gäste rücken zusammen.
  function umSetzen(e, dazu, wunsch) {
    if (e.tarife) {
      anschlussBuchen([e],null,dazu,e.km);
      return;
    }
    e.wunsch = (e.wunsch || 0) + wunsch;
    for (const g of GAESTE) { e.pax[g] += dazu[g]; e.umRoh[g] += dazu[g]; }
    const voll = besetzt(e, e.wunsch), um = summe(e.umRoh), direkt = summe(e.pax) - um;
    if (direkt > 0 && um + direkt > voll) { const k = Math.max(0, voll - um) / direkt; for (const g of GAESTE) e.pax[g] = e.umRoh[g] + (e.pax[g] - e.umRoh[g]) * k; }
  }
  const mittel = (es, g) => es.reduce((x, e) => x + e.stufe[g], 0) / es.length;
  // Umsteiger für alle Drehkreuze. Läuft nach dem Verteilen der direkten Gäste: Umsteiger nehmen die Plätze, die dann
  // noch frei sind, und nur, wenn auf beiden Flügen Platz ist. Liefert die Ansprüche je Städtepaar (für wirkung).
  function umsteigen(st, linien, angebote, tag) {
    const netze = drehkreuzNetze(st, Object.values(linien));
    const anspruch = {};
    for (const N of netze) {
      N.S = Object.keys(N.speichen); N.opt = [];
      for (let i = 0; i < N.S.length; i++) for (let j = i + 1; j < N.S.length; j++) {
        const w = umwegLust(N.S[i], N.S[j], N.hub);
        if (!w) continue;
        const pr = paar(N.S[i], N.S[j]);
        let paare;
        if (st.version === 6 && !eigenesDrehkreuz(st,N.hub,N.aid)) {
          paare = [];
          for (const x of N.speichen[N.S[i]]) for (const y of N.speichen[N.S[j]]) {
            if (anschlussPasst(st,x,y,N.hub) && anschlussPasst(st,y,x,N.hub)) paare.push([x,y]);
          }
          if (!paare.length) continue;
        }
        anspruch[pr] = (anspruch[pr] || 0) + w;
        N.opt.push({ i, j, w, pr, paare });
      }
    }
    for (const N of netze) {
      const sv = profil(st.airlines[N.aid]), S = N.S;
      const stufe = S.map((c) => jeGast((g) => mittel(N.speichen[c], g)));
      for (const o of N.opt) {
        const n = nachfrageVon(st, S[o.i], S[o.j], tag);
        const k = REGELN.umsteigerAnteil * sv.umsteiger * (angebote[o.pr] ? REGELN.umsteigerDirekt : 1) * o.w * o.w / anspruch[o.pr];
        o.T = jeGast((g) => n[g] * k * Math.sqrt(stufe[o.i][g] * stufe[o.j][g]));
        o.t = summe(o.T);
      }
      if (st.version === 6) {
        for (const o of N.opt) {
          const von=S[o.i], nach=S[o.j];
          if (o.paare) {
            const anteil = jeGast(g => o.T[g]/o.paare.length);
            for (const [x,y] of o.paare) anschlussBuchen([x],[y],anteil,entfernung(von,nach),von,nach);
            continue;
          }
          anschlussBuchen(N.speichen[von],N.speichen[nach],o.T,entfernung(von,nach),von,nach);
        }
        continue;
      }
      // Wer am anderen Ende keinen Platz bekommt, belegt auch hier keinen: ein paar Runden, bis beide Enden zusammenpassen.
      const q = S.map(() => 1);
      let wunsch, platz, frei;
      for (let runde = 0; runde < 4; runde++) {
        wunsch = S.map(() => 0);
        for (const o of N.opt) { wunsch[o.i] += o.t * q[o.j]; wunsch[o.j] += o.t * q[o.i]; }
        platz = S.map((c, i) => umPlaetze(N.speichen[c], wunsch[i])); frei = platz.map((x) => x.reduce((y, z) => y + z, 0));
        S.forEach((c, i) => { q[i] = wunsch[i] > 0 ? Math.min(1, frei[i] / wunsch[i]) : 1; });
      }
      const dazu = S.map(() => jeGast(() => 0)), von = S.map(() => ({}));
      for (const o of N.opt) {
        const x = q[o.i] * q[o.j];
        if (x <= 0 || o.t <= 0) continue;
        for (const g of GAESTE) { dazu[o.i][g] += o.T[g] * x; dazu[o.j][g] += o.T[g] * x; }
        von[o.i][S[o.j]] = o.t * x; von[o.j][S[o.i]] = o.t * x;
      }
      // Auf die Flugzeuge der Speiche, nach ihren Plätzen.
      S.forEach((c, i) => {
        if (frei[i] <= 0) return;
        N.speichen[c].forEach((e, k) => {
          const teil = platz[i][k] / frei[i];
          umSetzen(e, jeGast((g) => dazu[i][g] * teil), wunsch[i] * teil);
          for (const [stadt, m] of Object.entries(von[i])) e.umVon[stadt] = (e.umVon[stadt] || 0) + m * teil;
        });
      });
    }
    for (const e of Object.values(linien)) e.roh = { ...e.pax };
    return anspruch;
  }
  // Die wichtigsten Städte, aus denen die Umsteiger einer Linie kommen, als Text ("Rom, Wien und Madrid").
  function umHerkunft(umVon, n) {
    const namen = Object.entries(umVon || {}).filter((x) => x[1] >= 1).sort((x, y) => y[1] - x[1]).slice(0, n || 3).map((x) => STADT[x[0]].name);
    return namen.length > 1 ? namen.slice(0, -1).join(", ") + " und " + namen[namen.length - 1] : namen[0] || "";
  }
  // Wie viele zwischen x und y über dieses Drehkreuz umsteigen wollen (ohne Preisstufe, ohne Platzgrenze). Für Vorschauen:
  // rg ist die laufende Tagesrechnung, neu = die Verbindung gibt es an diesem Drehkreuz noch nicht.
  function umMenge(st, sv, x, y, hub, tag, rg, neu) {
    const w = umwegLust(x, y, hub);
    if (!w) return null;
    const pr = paar(x, y), ans = (rg.anspruch[pr] || 0) + (neu || !rg.anspruch[pr] ? w : 0);
    const n = nachfrageVon(st, x, y, tag);
    const k = REGELN.umsteigerAnteil * sv.umsteiger * (rg.angebote[pr] ? REGELN.umsteigerDirekt : 1) * w * w / ans;
    return jeGast((g) => n[g] * k);
  }
  // So viele Gäste einer Linie zählen in einer Stadt zu deren Reisenden (Umsteiger am eigenen Drehkreuz nicht).
  const zaehltIn = (e, c) => summe(e.roh) - ((c === e.a ? e.um.hub.a : e.um.hub.b) ? summe(e.umRoh) : 0);

  // In der Homebase-Fassung sind die Landegebühren um 30 % niedriger.
  function landegebuehr(st, ort) {
    return REGELN.gebuehr[STADT[ort].k] * (st.version === 6 ? 0.70 : 1);
  }

  // Das Angebot eines Flugzeugs auf seiner Linie: Plätze, Anziehung, feste Kosten.
  function angebotVon(st, aid, f) {
    const a = st.airlines[aid], l = f.linie;
    const km = entfernung(l.a, l.b);
    const t = TYPEN[f.typ], sv = profil(a), tk = takt(a, f.typ, km, vorfeldEnden(l));
    if (a.hq) {
      const tag = Math.floor(st.zeit), original = flugzeugVon(a, f.id) || { gekauft: tag + 1 };
      tk.basisRt = tk.rt;
      tk.rt *= betriebsZeit(a, original, tag+1) - betriebsZeit(a, original, tag);
      tk.fluege = tk.rt * 2;
    }
    const s = sitzeVon(a, f);
    const e = {
      fid: f.id, aid, a: l.a, b: l.b, km, typ: f.typ, takt: tk, fluege: tk.fluege, sitze: s,
      kap: s.gesamt * tk.rt,       // Plätze pro Richtung und Tag
      att: jeGast((g) => anziehung(st, a, l, g) * dienstFaktor(a,km,s,g)), zug: jeGast((g) => zugkraft(a, l, g)), stufe: jeGast((g) => preisWirkung(a, l, g)),
      pax: jeGast(() => 0), um: umsteigerVon(st, a, l), umRoh: jeGast(() => 0), umVon: {},
    };
    if (a.hq) {
      e.tarife = klassenAngebot(a,e,l);
      e.preisaufschlag = st.kernnetz ? Math.max(0, e.tarife[0].preis - 1.15 * ticket(km)) : 0;
    }
    // Am eigenen Drehkreuz sind auch die Landegebühren billiger.
    const vorteil=strategie(st,a);
    const geb = ort => {
      const rabatt=eigenesDrehkreuz(st, ort, aid) ? REGELN.drehkreuzRabatt : standortVorrecht(st,aid,ort) ? STANDORT.rabatt : 0;
      const regional=0.25*Math.min(1,(vorteil.stationen[ort]||0)/12);
      return landegebuehr(st, ort)*(1-Math.max(rabatt,regional));
    };
    if (vorteil.typ==="Premium" && a.sterne>=4 && (eigenesDrehkreuz(st, l.a, aid) || eigenesDrehkreuz(st, l.b, aid))) {
      e.att.geschaeft*=1.06;
    }
    const flottenvorteil = vorteil.jeTyp[f.typ] || 0;
    e.kosten = {
      kerosin: tk.fluege * km * t.verbrauch * sv.betrieb * st.kerosin,
      gebuehr: tk.rt * (geb(l.a) + geb(l.b)) * t.groesse,
      crew: (1-0.10*flottenvorteil)*t.crew * Math.max(1, (tk.fluege * tk.flug) / 12),
      technik: (1-technikRabatt(st,a,f.typ,flottenvorteil))*tk.fluege * tk.flug * t.groesse * REGELN.technik,
      miete: miete(st, l.a, l.pa, aid) + miete(st, l.b, l.pb, aid),
    };
    return e;
  }
  const buchungsKlassen = ["eco", "business", "first"];
  // Anteile der Gäste mit einem Budget für höhere Klassen, für kurze und lange Flüge.
  // Innerhalb jeder Gruppe unterscheiden sich Komfortwunsch und Preisgrenze.
  const reiseProfile = {
    spar:      { business: [0,0], first: [0,0], zeitwert: 4, qualitaet: 0.012, budget: 1.18 },
    familie:   { business: [0.015,0.04], first: [0,0], zeitwert: 9, qualitaet: 0.05, budget: 1.30 },
    geschaeft: { business: [0.18,0.48], first: [0,0.025], zeitwert: 40, qualitaet: 0.10, budget: 1.55 },
    geniesser: { business: [0.28,0.52], first: [0,0.14], zeitwert: 30, qualitaet: 0.15, budget: 1.65 },
  };
  function klassenAngebot(a, e, l) {
    const basis = l.ticketpreis ?? ticket(e.km) * STUFEN[l.stufe || "normal"].preis;
    const { businessPreis, firstPreis } = klassenPreise(a.dienst, e.km);
    const preise = [basis, basis * businessPreis, basis * firstPreis];
    const kueche = niveau(a, "kueche"), crew = niveau(a, "schulung");
    return buchungsKlassen.map((id,i) => ({
      id, preis: preise[i], gesamtpreis: preise[i] + profil(a).extra,
      kap: e.sitze[id] * e.takt.rt,
      komfort: Math.max(0, niveau(a,id)-1) + kueche*0.55 + crew*0.35,
    }));
  }
  function reiseGruppen(menge, km) {
    const lang = Math.max(0, Math.min(1, (km-1500)/4500));
    const gruppen = [];
    for (const gast of GAESTE) {
      const p = reiseProfile[gast];
      const business = p.business[0] + lang*(p.business[1]-p.business[0]);
      const first = km < 3000 ? 0 : lang*p.first[1];
      for (const [klasse,anteil] of [1-business-first,business,first].entries()) {
        if (!anteil || !menge[gast]) continue;
        for (const faktor of [0.75,1,1.35]) gruppen.push({
          gast, klasse, faktor, rest: menge[gast]*anteil/3,
        });
      }
    }
    return gruppen;
  }
  function buchungsOptionen(es) {
    return es.flatMap(e => e.tarife.flatMap((t, i) => {
      const frei = t.kap - summe(e.direktBuchungen[i]) - summe(e.umBuchungen[i]);
      return frei > 1e-8 ? [{ e, t, i, frei }] : [];
    }));
  }
  function angeboteOrdnen(optionen, gruppe) {
    const p = reiseProfile[gruppe.gast], liste = [];
    for (const o of optionen) {
      if (o.i > gruppe.klasse) continue;
      const basis = ticket(o.e.km), lang = Math.min(1,o.e.km/6000);
      const klassenwert = [0,1.65+3.1*lang,5.0+4.0*lang][o.i];
      const qualitaetswert = p.qualitaet * o.t.komfort * [1,2.4,4.5][o.i];
      const wert = basis * gruppe.faktor * (klassenwert + qualitaetswert);
      // Oberhalb des Grundtarifs wirkt jeder weitere Euro ab 15 % Aufpreis doppelt.
      // Für Business und First skaliert der Effekt mit dem jeweiligen Klassentarif.
      const preiswirkung = o.e.preisaufschlag * o.t.preis / o.e.tarife[0].preis;
      const vergleichspreis = o.t.gesamtpreis + preiswirkung - wert;
      if (vergleichspreis <= basis*p.budget*gruppe.faktor) liste.push({ o, vergleichspreis });
    }
    return liste.sort((a,b) => a.vergleichspreis-b.vergleichspreis);
  }
  // Gleichzeitig buchen: Bei gleicher Attraktivität teilen sich die Flüge die Nachfrage
  // nach Frequenz. Ist eine Klasse voll, versucht jeder abgewiesene Gast seine nächste Wahl.
  function direktBuchen(es, nachfrage) {
    for (const e of es) {
      e.direktBuchungen = buchungsKlassen.map(() => jeGast(() => 0));
      e.umBuchungen = buchungsKlassen.map(() => jeGast(() => 0));
    }
    const optionen = buchungsOptionen(es);
    const gruppen = reiseGruppen(nachfrage,es[0].km).map(g => ({ ...g, liste: angeboteOrdnen(optionen,g) }));
    for (let runde=0; runde<=optionen.length; runde++) {
      const wuensche = new Map();
      for (const g of gruppen) {
        if (g.rest < 1e-8) continue;
        const erste = g.liste.find(x => x.o.frei > 1e-8);
        if (!erste) continue;
        const gleich = g.liste.filter(x => x.o.frei > 1e-8 && x.vergleichspreis < erste.vergleichspreis + 0.01);
        const takt = gleich.reduce((n,x) => n+x.o.e.takt.rt,0);
        for (const {o} of gleich) {
          if (!wuensche.has(o)) wuensche.set(o,[]);
          wuensche.get(o).push({ g, n: g.rest*o.e.takt.rt/takt });
        }
      }
      if (!wuensche.size) break;
      for (const [o, nachfragen] of wuensche) {
        const anzahl = nachfragen.reduce((n,x) => n+x.n,0);
        const quote = Math.min(1,o.frei/anzahl);
        for (const {g,n} of nachfragen) {
          o.e.direktBuchungen[o.i][g.gast] += n*quote;
          g.rest -= n*quote;
        }
        o.frei -= anzahl*quote;
      }
    }
    for (const e of es) {
      e.pax = jeGast(g => e.direktBuchungen.reduce((n,x) => n+x[g],0));
      e.wunsch = summe(e.pax);
      e.roh = { ...e.pax };
    }
  }
  function richtungsAnteil(a,b,tag,gast) {
    // Gleicher Wochenrhythmus unabhängig von der Reihenfolge der Fluggesellschaften.
    const [x,y]=a<b ? [a,b] : [b,a];
    const ziel=STADT[x].t && !STADT[y].t ? x : y;
    const phase=gast==="geschaeft" ? 0 : 3;
    const amplitude=gast==="geschaeft" || (gast==="familie" && STADT[ziel].t) ? 0.39 : 0.29;
    const welle=Math.cos(2*Math.PI*(tag+phase)/7);
    return 0.5+(b===ziel ? 1 : -1)*amplitude*welle;
  }
  // Direktflüge und Umsteigeverbindungen bedienen dieselbe Nachfrage pro Städtepaar.
  function reisewegeBuchen(st, linien, angebote, tag) {
    const maerkte = new Map(), stationen = new Map(), anspruch = {};
    function markt(a,b) {
      const key = paar(a,b);
      if (!maerkte.has(key)) maerkte.set(key,{a,b,key,wege:[]});
      return maerkte.get(key);
    }
    for (const e of Object.values(linien)) {
      e.direktBuchungen = buchungsKlassen.map(() => jeGast(() => 0));
      e.umBuchungen = buchungsKlassen.map(() => jeGast(() => 0));
      const sitze = buchungsOptionen([e]);
      // Die Rechnung arbeitet mit dem Mittel beider Richtungen. Jede Richtung
      // erhält deshalb hier die Hälfte und bei der Abrechnung wieder Faktor zwei.
      for (const o of sitze) o.richtung = [0,1].map(() => ({...o,frei:o.frei/2}));
      if (!sitze.length) continue;
      markt(e.a,e.b).wege.push({ sitze, von:e.a, dauer:e.takt.flug, takt:e.takt.rt });
      for (const [hub,ziel] of [[e.a,e.b],[e.b,e.a]]) {
        if (!stationen.has(hub)) stationen.set(hub,[]);
        stationen.get(hub).push({e,ziel,sitze,an:anschlussZeiten(st,e,hub,false),ab:anschlussZeiten(st,e,hub,true)});
      }
    }
    function wartezeit(an,ab) {
      let min = Infinity;
      for (const t of an) for (const u of ab) {
        const h = (u-t)*24;
        if (h >= 0.5 && h <= 4) min = Math.min(min,h);
      }
      return min;
    }
    for (const station of stationen.values()) {
      for (let i=0;i<station.length;i++) for (let j=i+1;j<station.length;j++) {
        const x=station[i], y=station[j];
        if (x.ziel===y.ziel) continue;
        const hub=x.e.a===x.ziel ? x.e.b : x.e.a;
        const umweg=umwegLust(x.ziel,y.ziel,hub);
        if (!umweg) continue;
        const warten=(wartezeit(x.an,y.ab)+wartezeit(y.an,x.ab))/2;
        if (!Number.isFinite(warten)) continue;
        const m=markt(x.ziel,y.ziel);
        m.wege.push({sitze:x.sitze,von:x.ziel,hub,weiter:y.sitze,ziele:[y.ziel,x.ziel],dauer:x.e.takt.flug+y.e.takt.flug+warten,
          takt:Math.min(x.e.takt.rt,y.e.takt.rt),umweg});
        anspruch[m.key]=(anspruch[m.key] || 0)+umweg;
      }
    }
    const gruppen=[];
    for (const m of maerkte.values()) {
      const km=entfernung(m.a,m.b), direkt=angebote[m.key];
      const angebot=(direkt || []).reduce((v,e)=>v+Math.min(1.25,0.55+0.12*e.fluege),0);
      const n=reisendeAuf(st,m.a,m.b,tag);
      const nachfrage=angebot ? REGELN.buchungsBasis*angebot/(angebot+REGELN.zoegern)
        : REGELN.umsteigerAnteil*Math.max(...m.wege.map(w=>w.umweg));
      for (const g of reiseGruppen(jeGast(id=>n[id]*nachfrage),km)) {
        const p=reiseProfile[g.gast], liste=[];
        for (const w of m.wege) {
          const links=angeboteOrdnen(w.sitze,g);
          const rechts=w.weiter ? angeboteOrdnen(w.weiter,g) : [null];
          for (const x of links) for (const y of rechts) {
            const preis=x.vergleichspreis+(y?.vergleichspreis || 0);
            if (preis>ticket(km)*p.budget*g.faktor) continue;
            const wert=preis+(w.dauer+(y ? 0.5 : 0))*p.zeitwert*g.faktor;
            liste.push({sitze:y ? [x.o,y.o] : [x.o],wert,weg:w});
          }
        }
        if (!liste.length) continue;
        liste.sort((x,y)=>x.wert-y.wert);
        // Anreise und Rückreise sind über die Woche versetzt. Auf einer
        // Ferienroute ist die Bündelung bei Familien stärker als bei flexiblen Gästen.
        const anteil = richtungsAnteil(m.a,m.b,tag,g.gast);
        for (const [von,quote] of [[m.a,anteil],[m.b,1-anteil]]) {
          const richtungen=liste.map(w=>{
            const vorwaerts=von===w.weg.von;
            const sitze=w.sitze.map((o,i)=>{
              const start=i===0 ? w.weg.von : w.weg.hub;
              const abflugort=vorwaerts ? start : (start===o.e.a ? o.e.b : o.e.a);
              return o.richtung[abflugort===o.e.a ? 0 : 1];
            });
            return {...w,sitze};
          });
          gruppen.push({...g,rest:g.rest*quote,liste:richtungen});
        }
      }
    }
    // Gleichzeitig auf beiden Teilflügen reservieren. Abgewiesene Gäste wählen erneut.
    for (;;) {
      const bedarf=new Map(), buchungen=[];
      for (const g of gruppen) {
        if (g.rest<1e-8) continue;
        const beste=[];
        for (const w of g.liste) {
          if (beste.length && w.wert>=beste[0].wert+0.01) break;
          if (w.sitze.every(s=>s.frei>1e-8)) beste.push(w);
        }
        const takt=beste.reduce((v,w)=>v+w.weg.takt,0);
        for (const w of beste) {
          const n=g.rest*w.weg.takt/takt;
          buchungen.push({g,w,n});
          for (const s of w.sitze) bedarf.set(s,(bedarf.get(s)||0)+n);
        }
      }
      if (!buchungen.length) break;
      const quoten=new Map(Array.from(bedarf,([s,n])=>[s,Math.min(1,s.frei/n)]));
      let fortschritt=0;
      for (const {g,w,n} of buchungen) {
        const anzahl=n*Math.min(...w.sitze.map(s=>quoten.get(s)));
        g.rest-=anzahl;
        fortschritt+=anzahl;
        w.sitze.forEach((s,i)=>{
          const e=s.e;
          s.frei-=anzahl;
          if (w.weg.weiter) {
            e.umBuchungen[s.i][g.gast]+=anzahl;
            e.umRoh[g.gast]+=anzahl;
            const ziel=w.weg.ziele[i];
            e.umVon[ziel]=(e.umVon[ziel]||0)+anzahl;
          } else e.direktBuchungen[s.i][g.gast]+=anzahl;
          e.pax[g.gast]+=anzahl;
        });
      }
      if (fortschritt<1e-8) break;
    }
    for (const e of Object.values(linien)) { e.roh={...e.pax}; e.wunsch=summe(e.pax); }
    return anspruch;
  }
  // Ein Anschluss benötigt auf beiden Teilflügen einen passenden freien Sitz.
  function anschlussBuchen(hin, weiter, menge, km, von, nach) {
    const links = buchungsOptionen(hin), rechts = weiter && buchungsOptionen(weiter);
    for (const g of reiseGruppen(menge,km)) {
      const l = angeboteOrdnen(links,g), r = rechts && angeboteOrdnen(rechts,g);
      let i=0, j=0;
      while (g.rest > 1e-8 && i<l.length && (!r || j<r.length)) {
        const x=l[i].o, y=r && r[j].o;
        const n=Math.min(g.rest,x.frei,y ? y.frei : Infinity);
        for (const [o,ziel] of [[x,nach],[y,von]]) {
          if (!o) continue;
          o.frei-=n;
          o.e.umBuchungen[o.i][g.gast]+=n;
          o.e.pax[g.gast]+=n;
          o.e.umRoh[g.gast]+=n;
          if (ziel) o.e.umVon[ziel]=(o.e.umVon[ziel]||0)+n;
        }
        g.rest-=n;
        if (x.frei<1e-8) i++;
        if (y && y.frei<1e-8) j++;
      }
    }
  }

  // Eine Strecke: Gäste wählen nach Anziehung. Mehr Angebot holt mehr Leute in die Luft, aber nicht unbegrenzt.
  function verteilen(st, liste, tag) {
    const n = reisendeAuf(st, liste[0].a, liste[0].b, tag);
    if (liste[0].tarife) {
      const angebot = liste.reduce((v,e) => v + Math.min(1.25,0.55+0.12*e.fluege),0);
      direktBuchen(liste,jeGast(g => n[g]*REGELN.buchungsBasis*angebot/(angebot+REGELN.zoegern)));
      return;
    }
    // Häufigkeit zählt: ein Flug am Tag zieht weniger als zehn.
    const gewicht = (e, gast) => e.att[gast] * Math.min(1.25, 0.55 + 0.12 * e.fluege);
    // Nicht jeder Flug wird voll: Reisende wollen an bestimmten Tagen fliegen. Wollen genau so viele mit, wie Plätze da
    // sind, bleiben ein paar Prozent leer. Ganz voll wird es erst, wenn deutlich mehr mitwollen (REGELN.fuellen: je größer,
    // desto schärfer die Grenze). e.wunsch: so viele wollten bisher mit. Daraus die Plätze, die wirklich besetzt werden.
    const frei = (e, dazu) => Math.max(0, besetzt(e, (e.wunsch || 0) + dazu) - summe(e.pax));
    // Wie viele überhaupt fliegen: Mehr und besseres Angebot holt mehr Leute in die Luft (S0). Dazu kommt der Preis:
    // Teure Tickets schrecken ab, billige locken an (Zug). So ist "teurer" nur gut, wenn das Flugzeug sowieso voll wird.
    const markt = {};
    for (const gast of GAESTE) {
      const ohne = (e) => gewicht(e, gast) / e.zug[gast];
      const S0 = liste.reduce((x, e) => x + ohne(e), 0);
      const zug = liste.reduce((x, e) => x + ohne(e) * e.zug[gast], 0) / S0;
      markt[gast] = n[gast] * REGELN.buchungsBasis * S0 / (S0 + REGELN.zoegern) * Math.pow(zug, REGELN.preisGefuehl);
    }
    // Alle Gäste buchen gleichzeitig. Wird ein Flugzeug voll, bekommen alle Gruppen im selben Verhältnis weniger
    // Plätze (früher füllten Urlauber zuerst, Geschäftsreisende bekamen nur den Rest). Wer keinen
    // Platz findet, versucht es zum Teil bei den anderen Flugzeugen der Strecke.
    let rest = liste.slice();
    for (let runde = 0; runde < 3 && summe(markt) > 0.5 && rest.length; runde++) {
      const s2 = jeGast((g) => rest.reduce((x, e) => x + gewicht(e, g), 0));
      const uebrig = jeGast(() => 0), neu = [];
      for (const e of rest) {
        const will = jeGast((g) => markt[g] * gewicht(e, g) / s2[g]);
        const alle = summe(will), k = alle > 0 ? Math.min(1, frei(e, alle) / alle) : 1;
        for (const gast of GAESTE) { e.pax[gast] += will[gast] * k; uebrig[gast] += will[gast] * (1 - k) * 0.7; }
        e.wunsch = (e.wunsch || 0) + alle;
        if (k >= 0.97) neu.push(e);
      }
      rest = neu; Object.assign(markt, uebrig);
    }
    for (const e of liste) e.roh = { ...e.pax };
  }
  function economyPreis(air, km, gaeste, basis) {
    const sv = profil(air), gesamt = summe(gaeste);
    // Ausgegliederte Leistungen haben einen Europreis. Ein Koffer verändert
    // deshalb den Grundtarif eines langen Flugs nicht um ein Vielfaches mehr.
    const ohneExtras = Math.max(0, basis - 0.5 * sv.extra);
    if (!gesamt) return ohneExtras;
    const klasse = km >= 3000 ? "langEco" : "kurzEco";
    const sitz = air.dienst[klasse].sitz;
    const komfortKunden = (gaeste.geschaeft + gaeste.geniesser + 0.5 * gaeste.familie) / gesamt;
    const komfortWert = 0.06 + 0.09 * Math.min(1, km / 4500);
    return ohneExtras * (1 + Math.max(0, sitz - 1) * komfortKunden * komfortWert);
  }
  function klassenPreise(dienst, km) {
    const lang = km >= 3000;
    const streckenanteil = Math.max(0, Math.min(1, (km - 3000) / 4500));
    const businessPreis = lang ? [4.2, 4.5 + 0.8 * streckenanteil, 4.7 + 1.75 * streckenanteil][dienst.langBusiness.sitz] : KLASSEN.business.preis;
    const firstPreis = [7.5, 8 + 1.2 * streckenanteil, 8.5 + 2 * streckenanteil][dienst.first.sitz];
    return { businessPreis, firstPreis };
  }
  // Klassen, Geld, Ergebnis eines Flugzeugs. fk: Anteil der Gäste, die die Städte hergeben (1 = alle).
  function abrechnen(st, e, l, fk, tag) {
    const sv = profil(st.airlines[e.aid]);
    // fk(stadt): Anteil der Gäste, den die Stadt hergibt. Umsteiger hängen nur am anderen Ende.
    const fA = fk(e.a), fB = fk(e.b), alle = Math.min(fA, fB), nurUm = Math.min(e.um.hub.a ? 1 : fA, e.um.hub.b ? 1 : fB);
    const mit = (g) => (e.roh[g] - e.umRoh[g]) * alle + e.umRoh[g] * nurUm;
    e.pax = jeGast(mit);
    const um = summe(e.umRoh) * nurUm;
    e.umsteiger = 2 * um;
    const S = { first: e.sitze.first * e.takt.rt, business: e.sitze.business * e.takt.rt, eco: e.sitze.eco * e.takt.rt };
    let first, business, eco;
    if (e.tarife) {
      [eco,business,first] = e.tarife.map((t,i) => summe(e.direktBuchungen[i])*alle + summe(e.umBuchungen[i])*nurUm);
    } else {
      const D = klassenNachfrage({ lokal: e.pax, km: e.km, a: e.a, b: e.b }, sv);
      // Bei hohem Tarif wechselt ein Teil der Gäste in die günstigere Klasse.
      // An großen Wirtschaftszentren tragen mehr Firmen den Aufpreis.
      if (e.km >= 3000 && (l.ticketpreis ? l.ticketpreis > ticket(e.km)*1.2 : l.stufe === "abschoepfen")) {
        const geschaeftsanteil = (STADT[e.a].w + STADT[e.b].w) / 2;
        const wechsel = 0.65 * (1 - geschaeftsanteil);
        const ausFirst = D.first * wechsel, ausBusiness = D.business * wechsel;
        D.first -= ausFirst;
        D.business += ausFirst - ausBusiness;
        D.eco += ausBusiness;
      }
      first = Math.min(D.first, S.first);
      D.business += (D.first - first) * 0.6;
      business = Math.min(D.business, S.business);
      D.eco += (D.business - business) * 0.5;
      eco = Math.min(D.eco, S.eco);
    }
    e.klassen = { first, business, eco };
    e.gaeste = 2 * (first + business + eco);        // beide Richtungen
    e.auslastung = e.kap > 0 ? (first + business + eco) / e.kap : 0;
    const gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
    const basis = l.ticketpreis ?? ticket(e.km) * STUFEN[l.stufe || "normal"].preis;
    const ecoPreis = l.ticketpreis ?? economyPreis(st.airlines[e.aid], e.km, e.pax, basis);
    e.preis = ecoPreis;
    // Der erzielbare Aufpreis steigt mit der Flugdauer. Auf kürzeren Flügen
    // kann sich die größere Zahl einfacher Sitze stärker auszahlen.
    const dienst = st.airlines[e.aid].dienst, lang = e.km >= 3000;
    const { businessPreis, firstPreis } = klassenPreise(dienst, e.km);
    if (e.tarife) {
      e.einnahmen = 2*e.tarife.reduce((n,t,i) => n + t.preis * (
        summe(e.direktBuchungen[i])*alle + summe(e.umBuchungen[i])*nurUm),0);
    } else {
      e.einnahmen = 2 * (eco * ecoPreis * KLASSEN.eco.preis * (1 + REGELN.gateEco * gates)
        + business * basis * businessPreis * (1 + REGELN.gateVorne * gates)
        + first * basis * firstPreis * (1 + REGELN.gateVorne * gates));
    }
    const strategieWert=strategie(st,st.airlines[e.aid]);
    const ferienzeit=saison(tag);
    if(strategieWert.ferien>0.5 && [e.a,e.b].some(ort=>ferienzeit[STADT[ort].t]>1)) {
      // Ein Veranstalter übernimmt ein festes Kontingent zum vereinbarten Basistarif.
      // Einzelverkauf ist nur aus dem übrigen Sitzbestand möglich.
      const kontingent=0.2*S.eco;
      const verdraengt=Math.max(0,eco-(S.eco-kontingent));
      e.einnahmen+=2*(kontingent*0.75*ticket(e.km)-verdraengt*ecoPreis*(1+REGELN.gateEco*gates));
    }
    // Umsteiger zahlen je Flug etwas weniger: Ihr Ticket für die ganze Reise ist billiger als zwei einzelne.
    if (!e.tarife && um > 0) e.einnahmen *= 1 - (1 - REGELN.umsteigerPreis) * Math.min(1, um / Math.max(1, first + business + eco));
    const ek = lang ? "langEco":"kurzEco", bk = lang ? "langBusiness":"kurzBusiness";
    const kauf = !lang && dienst[ek].essen === 0;
    const portionen = kauf ? eco*0.25 : eco;
    e.einnahmen += 2*((e.tarife ? first+business+eco : eco)*sv.extra + (kauf ? portionen*5 : 0));
    e.kosten.essen = 2*(portionen*KABINENDIENST[ek].kosten[dienst[ek].essen]
      + business*KABINENDIENST[bk].kosten[dienst[bk].essen] + first*KABINENDIENST.first.kosten[dienst.first.essen]);
    const air = st.airlines[e.aid];
    if (air.hq) {
      const menu = niveau(air, "kueche");
      e.kosten.essen = 2 * (eco + 1.7*business + 2.5*first) * [0.8,1.4,2.5,5,9,13][menu];
      e.kosten.kerosin *= 1 - betriebsRabatt.tanklager[niveau(air, "tanklager")];
      e.kosten.technik *= 1 - betriebsRabatt.wartung[niveau(air,"wartung")];
    }
    e.kostenSumme = e.kosten.kerosin + e.kosten.gebuehr + e.kosten.crew + e.kosten.technik + e.kosten.miete + e.kosten.essen;
    e.gewinn = e.einnahmen - e.kostenSumme;
    const n = reisendeAuf(st, e.a, e.b, tag);
    e.nachfrage = summe(n); e.mischung = n;
    e.um.anteil = e.nachfrage > 0 ? um / e.nachfrage : 0;
  }
  // Ein Durchlauf für alle Airlines. "dazu" ist ein gedachtes Flugzeug für Vorschauen: { aid, f }.
  function berechnen(st, tag, dazu) {
    const linien = {}, angebote = {};
    const eintragen = (aid, f) => {
      const e = angebotVon(st, aid, f);
      linien[f.id] = e;
      (angebote[paar(e.a, e.b)] = angebote[paar(e.a, e.b)] || []).push(e);
    };
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      for (const f of a.flotte) if (f.linie) eintragen(aid, f);
    }
    if (dazu) eintragen(dazu.aid, dazu.f);
    let anspruch;
    if (st.version === 6) anspruch = reisewegeBuchen(st,linien,angebote,tag);
    else {
      for (const liste of Object.values(angebote)) verteilen(st,liste,tag);
      anspruch = umsteigen(st,linien,angebote,tag);
    }
    // Jede Stadt hat nur so viele Reisende. Sind es mehr Plätze als Leute, teilen sich alle den Kuchen.
    const bedient = {};
    for (const e of Object.values(linien)) {
      bedient[e.a] = (bedient[e.a] || 0) + zaehltIn(e, e.a);
      bedient[e.b] = (bedient[e.b] || 0) + zaehltIn(e, e.b);
    }
    const faktor = {};
    for (const c of Object.keys(bedient)) faktor[c] = Math.min(1, reisende(c) / bedient[c]);
    const airlines = {};
    for (const e of Object.values(linien)) {
      const a = st.airlines[e.aid], l = e.aid === (dazu && dazu.aid) && e.fid === dazu.f.id ? dazu.f.linie : flugzeugVon(a, e.fid).linie;
      abrechnen(st, e, l, (c) => faktor[c], tag);
      const x = airlines[e.aid] || (airlines[e.aid] = { einnahmen: 0, kosten: 0, gewinn: 0, gaeste: 0 });
      x.einnahmen += e.einnahmen; x.kosten += e.kostenSumme; x.gewinn += e.gewinn; x.gaeste += e.gaeste;
    }
    return { tag, linien, airlines, angebote, bedient, faktor, anspruch };
  }
  // Was ändert ein Plan am Tagesgewinn der ganzen Airline? Rechnet nur die betroffenen Strecken neu (schnell genug, um
  // viele Möglichkeiten gegeneinander abzuwägen) und zählt mit, was die eigenen anderen Linien dadurch verlieren.
  // plan wie bei linieAnlegen; mit fid zieht ein vorhandenes Flugzeug um oder ändert Preis und Platz.
  // Die schnelle Rechnung schätzt Umsteiger etwas anders als die ganze Tagesrechnung. Damit das nichts verfälscht, zählt bei
  // einer bestehenden Linie nur der Unterschied zum heutigen Stand: Wer nichts ändert, bekommt genau 0.
  const basisMerk = new WeakMap();
  function wirkung(st, aid, plan) {
    const r = wirkungRoh(st, aid, plan);
    const alt = plan.fid ? flugzeugVon(st.airlines[aid], plan.fid) : null;
    if (alt && alt.linie) {
      const rg = rechnung(st);
      let m = basisMerk.get(rg);
      if (!m) basisMerk.set(rg, m = {});
      const k = aid + "|" + alt.id + (sicht ? "|" + sicht.pr + sicht.f : "");
      if (m[k] === undefined) m[k] = wirkungRoh(st, aid, { fid: alt.id, typ: alt.typ, kabine: alt.kabine, a: alt.linie.a, b: alt.linie.b, pa: alt.linie.pa, pb: alt.linie.pb, stufe: alt.linie.stufe || "normal" }).delta;
      r.delta -= m[k];
    }
    return r;
  }
  function wirkungRoh(st, aid, plan) {
    const rg = rechnung(st), a = st.airlines[aid], tag = tagVon(st), sv = profil(a);
    const alt = plan.fid ? flugzeugVon(a, plan.fid) : null;
    const f = { id: plan.fid || "__neu", typ: plan.typ, kabine: plan.kabine || (alt ? alt.kabine : kabineStandard(plan.typ, a)), linie: linienDaten(plan, alt?.linie) };
    if (a.hq && f.linie.ticketpreis === undefined) f.linie.ticketpreis = Math.round(ticket(entfernung(plan.a, plan.b))*STUFEN[f.linie.stufe].preis);
    const neu = angebotVon(st, aid, f);
    const kopie = (e) => ({ ...e, wunsch: 0, pax: jeGast(() => 0), umRoh: jeGast(() => 0), umVon: {}, um0: e.umRoh, um: { ...e.um }, kosten: { ...e.kosten } });
    const prNeu = paar(plan.a, plan.b), prAlt = alt && alt.linie ? paar(alt.linie.a, alt.linie.b) : null;
    const paare = [{ pr: prNeu, a: plan.a, b: plan.b, liste: (rg.angebote[prNeu] || []).filter((e) => !(alt && e.aid === aid && e.fid === alt.id)).map(kopie).concat([neu]) }];
    if (prAlt && prAlt !== prNeu) paare.push({ pr: prAlt, a: alt.linie.a, b: alt.linie.b, liste: (rg.angebote[prAlt] || []).filter((e) => !(e.aid === aid && e.fid === alt.id)).map(kopie) });
    const dB = {};
    const betroffen = new Set(paare.map((p) => p.pr));
    const jePax = (es) => { const g = es.reduce((x, e) => x + e.gaeste, 0); return g > 0 ? es.reduce((x, e) => x + e.einnahmen, 0) / g * REGELN.umsteigerPreis : 0; };
    let vorher = 0, rest = 0;
    // Umsteiger am eigenen Drehkreuz für die Flugzeuge einer betroffenen Strecke neu schätzen. Zählt auch mit, was die
    // anderen eigenen Linien am Drehkreuz dadurch gewinnen oder verlieren (Zubringer).
    const umNeu = (p) => {
      const eigene = p.liste.filter((e) => e.aid === aid);
      const war = (rg.angebote[p.pr] || []).some((e) => e.aid === aid);
      for (const [hub, ziel] of [[p.a, p.b], [p.b, p.a]]) {
        if (st.version !== 6 && !eigenesDrehkreuz(st, hub, aid)) continue;
        const speichen = {};
        for (const g of a.flotte) {
          const e = g !== alt && g.linie && rg.linien[g.id];
          if (!e || betroffen.has(paar(e.a, e.b)) || (e.a !== hub && e.b !== hub)) continue;
          const c = e.a === hub ? e.b : e.a;
          (speichen[c] = speichen[c] || []).push(e);
        }
        const opt = [];
        for (const [c, es] of Object.entries(speichen)) {
          const bisher = es.reduce((x, e) => x + (e.umVon[ziel] || 0), 0);
          let T = eigene.length ? umMenge(st, sv, ziel, c, hub, tag, rg, !war) : null;
          if (T && st.version === 6 && !eigenesDrehkreuz(st,hub,aid) &&
              !eigene.some(x => es.some(y => anschlussPasst(st,x,y,hub) && anschlussPasst(st,y,x,hub)))) T = null;
          if (T) T = jeGast((g) => T[g] * Math.sqrt(mittel(eigene, g) * mittel(es, g)));
          const t = T ? summe(T) : 0;
          const platz = umPlaetze(es, t).reduce((x, y) => x + y, 0), leer = es.reduce((x, e) => x + Math.max(0, e.kap - summe(e.roh)), 0);
          opt.push({ c, es, T, t, bisher, leer, q: t > 0 ? Math.min(1, platz / t) : 0 });
        }
        const will = opt.reduce((x, o) => x + o.t, 0);
        const platz = eigene.length ? umPlaetze(eigene, will) : [], frei = platz.reduce((x, y) => x + y, 0);
        const qZ = will > 0 ? Math.min(1, frei / will) : 0;
        const dazu = jeGast(() => 0), von = {};
        for (const o of opt) {
          const x = Math.min(qZ, o.q), strom = o.t * x;
          // Die andere Linie gewinnt nur, was auf bisher leere Plätze kommt (sonst tauschen Umsteiger nur mit Direkten).
          rest += 2 * Math.min(strom - o.bisher, o.leer) * jePax(o.es) * 0.3;
          if (strom > 0) { for (const g of GAESTE) dazu[g] += o.T[g] * x; von[o.c] = strom; }
        }
        if (frei > 0) eigene.forEach((e, k) => {
          const teil = platz[k] / frei;
          umSetzen(e, jeGast((g) => dazu[g] * teil), will * teil);
          for (const [c, m] of Object.entries(von)) e.umVon[c] = (e.umVon[c] || 0) + m * teil;
        });
      }
      for (const e of eigene) e.roh = { ...e.pax };
    };
    for (const p of paare) {
      for (const e of rg.angebote[p.pr] || []) {
        dB[e.a] = (dB[e.a] || 0) - zaehltIn(e, e.a); dB[e.b] = (dB[e.b] || 0) - zaehltIn(e, e.b);
        if (e.aid === aid) vorher += e.gewinn;
      }
      if (p.liste.length) verteilen(st, p.liste, tag);
      // Die Umsteiger der anderen bleiben, soweit noch Platz ist.
      for (const e of p.liste) if (e.aid !== aid) {
        const u = summe(e.um0), k = u > 0 ? Math.min(1, freiePlaetze(e) / u) : 0;
        if (k > 0) {
          if (e.tarife) anschlussBuchen([e],null,e.um0,e.km);
          else for (const g of GAESTE) { e.pax[g] += e.um0[g] * k; e.umRoh[g] = e.um0[g] * k; }
          e.roh = { ...e.pax };
        }
      }
      umNeu(p);
      for (const e of p.liste) {
        dB[e.a] = (dB[e.a] || 0) + zaehltIn(e, e.a); dB[e.b] = (dB[e.b] || 0) + zaehltIn(e, e.b);
      }
    }
    const fk = (c) => { const b = (rg.bedient[c] || 0) + (dB[c] || 0); return b > 0 ? Math.min(1, reisende(c) / b) : 1; };
    let nachher = 0;
    for (const p of paare) for (const e of p.liste) {
      if (e.aid !== aid) continue;
      abrechnen(st, e, e === neu ? f.linie : flugzeugVon(a, e.fid).linie, fk, tag);
      nachher += e.gewinn;
    }
    // Wird eine Stadt enger, verlieren auch die eigenen anderen Linien dort Gäste.
    for (const c of Object.keys(dB)) {
      const altFk = rg.faktor[c] === undefined ? 1 : rg.faktor[c], neuFk = fk(c);
      if (Math.abs(neuFk - altFk) < 0.002) continue;
      for (const g of a.flotte) {
        const e = g.linie && rg.linien[g.id];
        if (!e || betroffen.has(paar(e.a, e.b)) || (e.a !== c && e.b !== c)) continue;
        rest += e.einnahmen * (neuFk / altFk - 1) * 0.8;
      }
    }
    // Ein neuer Direktflug nimmt dem Umstieg zwischen denselben Städten die meisten Gäste weg.
    if (!rg.angebote[prNeu] && rg.anspruch[prNeu]) for (const g of a.flotte) {
      const e = g !== alt && g.linie && rg.linien[g.id];
      if (!e || betroffen.has(paar(e.a, e.b)) || !e.gaeste) continue;
      for (const [c, d] of [[plan.a, plan.b], [plan.b, plan.a]]) {
        if ((e.a === c || e.b === c) && e.umVon[d]) rest -= 2 * e.umVon[d] * (1 - REGELN.umsteigerDirekt) * jePax([e]) * 0.8;
      }
    }
    return { delta: nachher - vorher + rest, e: neu };
  }

  const flugzeugVon = (a, fid) => a.flotte.find((f) => f.id === fid) || null;
  const freieFlugzeuge = (a) => a.flotte.filter((f) => !f.linie);

  function technikRabatt(st, airline, typ, bisherigerVorteil) {
    if (!st.kernnetz) return 0.15 * bisherigerVorteil;
    const anzahl = airline.flotte.filter(f => f.typ === typ).length;
    return anzahl >= 8 ? 0.15 : anzahl >= 4 ? 0.10 : anzahl >= 2 ? 0.05 : 0;
  }
  // Fixkosten einer Airline am Tag (ohne Flugzeuge): Assistenten und Zinsen.
  function fixkosten(st, a) {
    let k = 0;
    if (!a.hq) for (const [rolle, sterne] of Object.entries(a.assistenten || {})) if (sterne) k += ASSISTENTEN[rolle].gehalt[sterne];
    if (a.hq) {
      k = HQ_STUFEN[a.hq - 1].unterhalt + a.gates * gateUnterhalt(a);
      for (const [id, stufe] of Object.entries(a.abteilungen || {})) k += ABTEILUNGEN[id].stufen[stufe-1].unterhalt;
    }
    if (a.kredit>0) k+=kreditKostenTag(st,a.id);
    return k;
  }

  // ---------- Vorschau: was bringt eine neue Linie? ----------
  // plan = { a, b, typ, fid (vorhandenes Flugzeug) oder nichts (neu kaufen), pa, pb, stufe, kabine }
  const LIZENZEN = {
    1: { name: "Kleine Flughäfen", linien: 0, preis: 0, sitze: 80 },
    2: { name: "Große Flughäfen", linien: 7, preis: 600000, sitze: 120 },
    3: { name: "Weltdrehkreuze", linien: 15, preis: 2000000, sitze: Infinity },
  };
  function lizenzStand(a) {
    const linien = new Set(a.flotte.filter(f => f.linie).map(f => paar(f.linie.a, f.linie.b))).size;
    return { linien, naechste: LIZENZEN[a.lizenz + 1] };
  }
  function regionalstarts(st, mindestens = st.gruendermarkt ? 1 : 2) {
    const klein = ALLE.filter(c => c.k === 1);
    const chancen = {};
    for (let i=0; i<klein.length; i++) for (const ziel of klein.slice(i+1)) {
      const a=klein[i].id, b=ziel.id, km=entfernung(a,b);
      if (km<250 || km>TYPEN.libelle.reichweite) continue;
      const platz = ort => frei(st,ort,"vorfeld",SPIELER) ? "vorfeld" : "gate";
      const plan={a,b,typ:"libelle",pa:platz(a),pb:platz(b),stufe:"normal"};
      if (pruefen(st,SPIELER,plan) || schnell(st,SPIELER,a,b,plan.typ,plan.pa,plan.pb)<=0) continue;
      if (wirkung(st,SPIELER,plan).delta <= fixkosten(st,st.airlines[SPIELER])) continue;
      chancen[a]=(chancen[a] || 0)+1;
      chancen[b]=(chancen[b] || 0)+1;
    }
    return klein.filter(c=>chancen[c.id]>=mindestens).map(c=>c.id);
  }
  function lizenzKaufen(st, aid, stufe) {
    const a = st.airlines[aid];
    if (!st.lizenzspiel || !a || a.weg || stufe !== a.lizenz + 1) return false;
    const { linien, naechste } = lizenzStand(a);
    if (!naechste || linien < naechste.linien || a.geld < naechste.preis) return false;
    a.geld -= naechste.preis;
    a.lizenz = stufe;
    geaendert(st);
    return true;
  }
  function homebaseSetzen(st, aid, ort) {
    const a = st.airlines[aid];
    if (!st.lizenzspiel || !a || a.weg || a.basis || a.lizenz !== 3 || STADT[ort]?.k !== 3 || !linienAm(st, aid, ort)) return false;
    // Bestehende Standplätze wechseln mit ihren Linien in den eigenen Flugsteig.
    a.gates = Math.max(2, linienAm(st, aid, ort));
    for (const f of a.flotte) {
      if (f.linie?.a === ort) f.linie.pa = "gate";
      if (f.linie?.b === ort) f.linie.pb = "gate";
    }
    a.basis = ort;
    geaendert(st);
    return true;
  }
  function lizenzErlaubt(a, von, nach, typ) {
    return !a.lizenz || (Math.max(STADT[von].k, STADT[nach].k) <= a.lizenz && TYPEN[typ].sitze <= LIZENZEN[a.lizenz].sitze);
  }
  function pruefen(st, aid, plan) {
    const a = st.airlines[aid];
    if (!plan.a || !plan.b || plan.a === plan.b) return "gleich";
    if (!TYPEN[plan.typ] || !STADT[plan.a] || !STADT[plan.b] || !ARTEN.includes(plan.pa) || !ARTEN.includes(plan.pb)) return "plan";
    if (netzGrenze(a,plan)) return "kernnetz";
    if (!lizenzErlaubt(a, plan.a, plan.b, plan.typ)) return "lizenz";
    const km = entfernung(plan.a, plan.b);
    if (!kannFliegen(plan.typ, km)) return "reichweite";
    const lg = landeGrund(plan.typ, plan.a) || landeGrund(plan.typ, plan.b);
    if (lg) return lg;
    const alt = plan.fid ? flugzeugVon(a, plan.fid) : null;
    for (const [s, art, altArt] of [[plan.a, plan.pa, alt && alt.linie && alt.linie.a === plan.a ? alt.linie.pa : alt && alt.linie && alt.linie.b === plan.a ? alt.linie.pb : null],
      [plan.b, plan.pb, alt && alt.linie && alt.linie.a === plan.b ? alt.linie.pa : alt && alt.linie && alt.linie.b === plan.b ? alt.linie.pb : null]]) {
      const zusatz = altArt === art ? 1 : 0;       // ein Flugzeug, das schon dort steht, gibt seinen Platz frei
      const doppelt = plan.a === plan.b ? 1 : 0;
      if (frei(st, s, art, aid) + zusatz - doppelt < 1) return "voll";
    }
    if (!alt && a.hq && a.flotte.length >= flottenGrenze(st, aid).max) return "hq";
    if (plan.ticketpreis !== undefined && !gueltigerPreis(plan.ticketpreis)) return "preis";
    if (plan.sitze && (!a.hq || !sitzeErlaubt(a, plan.typ, km, plan.sitze))) return "sitze";
    if (!plan.fid && a.geld < flugzeugPreis(plan.typ)) return "geld";
    return null;
  }
  // mitSpanne: auch ausrechnen, zwischen welchen Werten der Gewinn liegen kann (zwei weitere Rechnungen).
  function vorschau(st, aid, plan, mitSpanne) {
    if (st.version === 6) {
      const air = st.airlines[aid], flotte = air.flotte.map(f => f.id === plan.fid ? { ...f } : f);
      st = { ...st, flughaefen: { ...st.flughaefen }, airlines: { ...st.airlines, [aid]: { ...air, flotte } } };
    }
    const a = st.airlines[aid];
    const alt = plan.fid ? flugzeugVon(a, plan.fid) : null;
    const f = { id: plan.fid || "__neu", typ: plan.typ, kabine: plan.kabine || (alt ? alt.kabine : kabineStandard(plan.typ, a)), linie: linienDaten(plan, alt?.linie) };
    if (a.hq && f.linie.ticketpreis === undefined) f.linie.ticketpreis = Math.round(ticket(entfernung(plan.a, plan.b))*STUFEN[f.linie.stufe].preis);
    const s = sichtFuer(st, aid, plan.a, plan.b);
    // Ein vorhandenes Flugzeug fliegt dann nicht mehr seine alte Linie.
    let gemerkt = null;
    if (alt) { gemerkt = alt.linie; alt.linie = null; }
    geaendert(st);
    const lauf = (x) => mitSicht(s, x, () => berechnen(st, tagVon(st), { aid, f }));
    const r = lauf(s ? s.f : 1), e = r.linien[f.id];
    // Die echte Zahl liegt immer in der Spanne: einmal mit den wenigsten, einmal mit den meisten Reisenden gerechnet.
    let von = e.gewinn, bis = e.gewinn, ausVon = e.auslastung, ausBis = e.auslastung;
    if (s && mitSpanne) {
      const u = lauf(s.f - s.breite).linien[f.id], o = lauf(s.f + s.breite).linien[f.id];
      von = Math.min(von, u.gewinn, o.gewinn); bis = Math.max(bis, u.gewinn, o.gewinn);
      ausVon = Math.min(ausVon, u.auslastung, o.auslastung); ausBis = Math.max(ausBis, u.auslastung, o.auslastung);
    }
    if (alt) alt.linie = gemerkt;
    geaendert(st);
    return {
      fluege: e.fluege, gaeste: e.gaeste, auslastung: e.auslastung, gewinn: e.gewinn, einnahmen: e.einnahmen, kosten: e.kostenSumme,
      spanne: [von, bis], auslastungSpanne: [ausVon, ausBis], att: { ...e.att }, linie: f.linie, geschaetzt: !!s, mischung: e.mischung, preis: e.preis, km: e.km, takt: e.takt, fehler: pruefen(st, aid, plan),
      kaufpreis: plan.fid ? 0 : flugzeugPreis(plan.typ), klassen: e.klassen, sitze: e.sitze,
      umsteiger: e.umsteiger || 0, umAnteil: e.um.anteil, umVon: e.umVon, umHub: e.um.hub.a ? plan.a : e.um.hub.b ? plan.b : null, umZiele: e.um.ziele,
      posten: e.kosten, kap: e.kap, nachfrage: e.nachfrage, faktor: { a: r.faktor[plan.a] ?? 1, b: r.faktor[plan.b] ?? 1 },
      rivalen: (r.angebote[paar(plan.a, plan.b)] || []).filter((x) => x.aid !== aid),
    };
  }
  // Keine Scheingenauigkeit bei voller Kabine: Die Planung zeigt gerundete Größenordnungen.
  function planungsSpanne(v, sterne) {
    const breite = [10000, 5000, 2500, 1000][sterne || 0];
    const schritt = Math.max(breite, 10 ** Math.floor(Math.log10(Math.max(1, Math.abs(v.gewinn)))) / 2);
    const unten = Math.floor(v.spanne[0] / schritt) * schritt;
    return [unten, Math.max(unten + schritt, Math.ceil(v.spanne[1] / schritt) * schritt)];
  }

  // ---------- Routenplanung auf der Karte (Florian, 2026-12-01) ----------
  // Was man beim Durchtippen der Ziele sehen soll: wie viele Reisende es gibt, wer schon fliegt, wie teuer die Flughäfen
  // sind. Mit Flugzeug dazu: wie viele Sitze voraussichtlich belegt sind (als Spanne, so genau wie die Analyse), wie
  // viele davon umsteigen, bei wem welche Gästeart lieber fliegt und der eine wichtigste Unterschied zum Rivalen.
  // Bewusst keine Gewinnzahl.
  function planSchaetzung(st, aid, plan) {
    const a = st.airlines[aid], km = entfernung(plan.a, plan.b), tag = tagVon(st);
    const s = sichtFuer(st, aid, plan.a, plan.b);
    const f = s ? s.f : 1, breite = s ? s.breite : 0;
    const echt = grundNachfrage(st, plan.a, plan.b, tag);
    const mix = jeGast((g) => echt[g] * f);
    const reisende = summe(echt);
    const rg = rechnung(st);
    const fremd = (rg.angebote[paar(plan.a, plan.b)] || []).filter((e) => e.aid !== aid);
    const jeAirline = {};
    for (const e of fremd) {
      const x = jeAirline[e.aid] || (jeAirline[e.aid] = { aid: e.aid, name: st.airlines[e.aid].name, farbe: st.airlines[e.aid].farbe, fluege: 0, kap: 0 });
      x.fluege += e.takt.rt; x.kap += e.kap;
    }
    const rivalen = Object.values(jeAirline).sort((x, y) => y.kap - x.kap);
    const fremdKap = rivalen.reduce((x, r) => x + r.kap, 0);
    const k = Math.max(STADT[plan.a].k, STADT[plan.b].k);
    const out = {
      km, reisende: [reisende * Math.max(0.05, f - breite), reisende * (f + breite)], mix, rivalen,
      abgedeckt: reisende > 0 ? Math.min(1, fremdKap / (reisende * f)) : 0,
      gebuehren: k >= 3 ? "hoch" : k === 2 ? "mittel" : "niedrig", breite,
    };
    if (!plan.typ) return out;
    const v = vorschau(st, aid, plan, true);
    const sitze = v.sitze.gesamt;
    const lo = Math.round(Math.min(...v.auslastungSpanne) * sitze), hi = Math.max(lo, Math.round(Math.max(...v.auslastungSpanne) * sitze));
    const um = v.gaeste > 0 ? v.umsteiger / v.gaeste : 0;
    // Bei wem fliegt welche Gästeart lieber? Verglichen wird mit dem Rivalen, der diese Art am stärksten lockt.
    const tendenz = {};
    let unterschied = null;
    const l = v.linie;
    for (const g of GAESTE) {
      const best = fremd.length ? fremd.reduce((x, e) => (e.att[g] > x.att[g] ? e : x)) : null;
      if (!best) { tendenz[g] = { stufe: "du", verhaeltnis: 1 }; continue; }
      const q = v.att[g] / Math.max(1e-9, best.att[g]);
      tendenz[g] = { stufe: q > 1.08 ? "du" : q < 0.92 ? "rivale" : "gleich", aid: best.aid, name: st.airlines[best.aid].name, verhaeltnis: q };
    }
    // Der wichtigste Unterschied: bei der größten Gästeart, bei der einer klar vorne liegt, der Grund mit der größten Wirkung.
    const reihe = (fremd.length ? GAESTE.filter((g) => tendenz[g].stufe !== "gleich") : []).sort((x, y) => mix[y] - mix[x]);
    if (reihe.length) {
      const g = reihe[0], t = tendenz[g];
      const best = fremd.reduce((x, e) => (e.att[g] > x.att[g] ? e : x));
      const r = st.airlines[best.aid], rl = (r.flotte.find((x) => x.id === best.fid) || {}).linie;
      if (rl) {
        const ichVorne = t.stufe === "du";
        const gates = (x) => (x.pa === "gate" ? 1 : 0) + (x.pb === "gate" ? 1 : 0);
        const hub = (aid2) => eigenesDrehkreuz(st, plan.a, aid2) || eigenesDrehkreuz(st, plan.b, aid2);
        const vorneIch = v.sitze.business > 0, vorneEr = best.sitze.business > 0;
        const faktoren = {
          preis: preisWirkung(a, l, g) / preisWirkung(r, rl, g),
          business: (g === "geschaeft" || g === "geniesser") && vorneIch !== vorneEr ? (vorneIch ? 1.2 : 1 / 1.2) : 1,
          service: (dienstFaktor(a, km, v.sitze, g) * (1 + REGELN.qualitaet * profil(a).komfort)) / (dienstFaktor(r, km, best.sitze, g) * (1 + REGELN.qualitaet * profil(r).komfort)),
          sterne: (1 + 0.12 * ((a.sterne || 3) - 3)) / (1 + 0.12 * ((r.sterne || 3) - 3)),
          drehkreuz: (hub(aid) ? 1 + REGELN.drehkreuzGaeste : 1) / (hub(r.id) ? 1 + REGELN.drehkreuzGaeste : 1),
          gate: Math.pow(REGELN.gateAnziehung, gates(l) - gates(rl)),
        };
        // Business-Kabine und Service hängen zusammen: Fehlt einem die Business, ist das der Grund.
        if (faktoren.business !== 1) faktoren.service = 1;
        let bestKey = null, bestW = 0;
        for (const [key, w] of Object.entries(faktoren)) {
          const wucht = ichVorne ? Math.log(w) : -Math.log(w);
          if (wucht > bestW + 1e-9) { bestW = wucht; bestKey = key; }
        }
        if (bestKey) unterschied = { gast: g, wer: ichVorne ? "du" : "rivale", aid: best.aid, name: r.name, farbe: r.farbe, was: bestKey };
      }
    }
    return Object.assign(out, {
      sitze, gaeste: [lo, hi], umsteiger: [Math.round(lo * um), Math.round(hi * um)], umHub: v.umHub, umZiele: v.umZiele || 0,
      umTop: (Object.entries(v.umVon || {}).filter((x) => x[1] >= 0.5).sort((x, y) => y[1] - x[1])[0] || [null])[0],
      fluege: v.fluege, fehler: v.fehler, kaufpreis: v.kaufpreis, sitzMix: v.sitze, preis: v.preis, tendenz, unterschied,
      fuellung: sitze > 0 ? (lo + hi) / 2 / sitze : 0,
    });
  }

  function preisbericht(st, aid, f) {
    const sterne = st.airlines[aid].assistenten?.analyst || 0;
    if (!sterne) return null;
    const tage = sterne >= 2 ? 1 : 2;
    const proben = (f.buchungen || []).filter(x => x.tag < tagVon(st)).slice(-tage);
    if (proben.length < tage) return { offen: tage - proben.length };
    const plaetze = proben.reduce((sum, x) => sum + x.plaetze, 0);
    const gaeste = proben.reduce((sum, x) => sum + x.gaeste, 0);
    const quote = gaeste / Math.max(1, plaetze);
    const jetzt = f.linie.stufe || "normal";
    let empfohlen = jetzt, vorteil = 0;
    for (const stufe of Object.keys(STUFEN)) {
      if (stufe === jetzt || (quote < 0.8 && STUFEN[stufe].preis > STUFEN[jetzt].preis)) continue;
      const { delta } = wirkung(st, aid, { ...f.linie, fid: f.id, typ: f.typ, kabine: f.kabine, stufe });
      if (delta > vorteil + 0.01 && delta > 500) { empfohlen = stufe; vorteil = delta; }
    }
    return { empfohlen, quote, tage };
  }

  function wettbewerbsbericht(st, f) {
    const m = f.markteintritt;
    if (st.gegner !== "mittel" || !m?.vorher || !st.airlines[SPIELER].assistenten?.analyst || !f.linie ||
        tagVon(st) - m.tag > 7 || !fliegtDort(st, m.aid, f.linie.a, f.linie.b)) return null;
    const nachher = (f.buchungen || []).find(x => x.tag >= m.tag && x.tag < tagVon(st) && x.plaetze && Number.isFinite(x.gewinn));
    if (!nachher) return null;
    return { aid: m.aid, vorherTag: m.tag - 1, tag: nachher.tag, vorher: m.vorher, nachher: { quote: nachher.gaeste / nachher.plaetze, gewinn: nachher.gewinn } };
  }

  // Was bringt ein Plan der ganzen Airline am Tag? Der Gewinn der neuen Linie, dazu, was die eigenen anderen Linien
  // gewinnen (Umsteiger) oder verlieren (Gäste, die jetzt hier fliegen). Neue Strecken rechnet der Spieler mit seiner
  // Schätzung. (Verwaltungskosten gibt es seit 2026-11-30 nicht mehr, Florians Wunsch.)
  function netzWert(st, aid, plan) {
    const s = sichtFuer(st, aid, plan.a, plan.b);
    rechnung(st);       // die echte Tagesrechnung zuerst, damit sie nicht mit der Schätzung gemerkt wird
    return mitSicht(s, s ? s.f : 1, () => wirkung(st, aid, plan).delta);
  }
  // Rat des Analysten: bester Platz an jedem Ende, bestes Flugzeug, beste Preisstufe.
  function rat(st, aid, a, b, fest) {
    const air = st.airlines[aid];
    const km = entfernung(a, b);
    const typen = [];
    for (const f of freieFlugzeuge(air)) if (kannStrecke(f.typ, a, b)) typen.push({ typ: f.typ, fid: f.id });
    if (fest && fest.fid) { const f = flugzeugVon(air, fest.fid); if (f && !typen.some((x) => x.fid === f.id)) typen.push({ typ: f.typ, fid: f.id }); }
    // Alle bezahlbaren Typen ansehen (mit der schnellen Rechnung geht das), nicht nur die kleinsten und größten.
    for (const t of Object.keys(TYPEN)) if (kannStrecke(t, a, b) && TYPEN[t].preis <= air.geld) typen.push({ typ: t, fid: null });
    let best = null;
    const wert = (plan, fid) => netzWert(st, aid, plan) - (fid ? 0 : flugzeugPreis(plan.typ) / 120);
    const platzWahl = (s) => ARTEN.filter((art) => frei(st, s, art, aid) > 0 || (fest && fest.fid && (() => { const f = flugzeugVon(air, fest.fid); return f && f.linie && ((f.linie.a === s && f.linie.pa === art) || (f.linie.b === s && f.linie.pb === art)); })()));
    const pas = fest && fest.pa ? [fest.pa] : platzWahl(a), pbs = fest && fest.pb ? [fest.pb] : platzWahl(b);
    const typWahl = fest && fest.typ ? typen.filter((x) => x.typ === fest.typ && (fest.fid ? x.fid === fest.fid : true)) : typen;
    for (const t of typWahl) for (const pa of pas) for (const pb of pbs) for (const stufe of (fest && fest.stufe ? [fest.stufe] : Object.keys(STUFEN))) {
      const plan = { a, b, typ: t.typ, fid: t.fid, pa, pb, stufe };
      if (pruefen(st, aid, plan)) continue;
      // Ein neues Flugzeug muss sich lohnen: der Kaufpreis zählt mit (verteilt auf 120 Tage).
      const w = wert(plan, t.fid);
      if (!best || w > best.wert) best = { wert: w, plan };
    }
    // Ein Analyst schlägt für ein neues Flugzeug auch die Sitzklassen vor.
    if (best && !air.hq && !best.plan.fid && aid === SPIELER && air.assistenten && air.assistenten.analyst && !(fest && fest.kabine)) {
      const g = kabineGrenzen(best.plan.typ), std = kabineStandard(best.plan.typ, air);
      let kb = null;
      for (let b = 0; b <= g.business + 1e-9; b += 0.1) for (let f = 0; f <= g.first + 1e-9; f += 0.05) {
        const kabine = { business: Math.round(b * 100) / 100, first: Math.round(f * 100) / 100 };
        if (kabine.business === std.business && kabine.first === std.first) continue;
        const w = wert({ ...best.plan, kabine }, null);
        if (w > best.wert * 1.02 + 200 && (!kb || w > kb.wert)) kb = { wert: w, kabine };
      }
      if (kb) best = { wert: kb.wert, plan: { ...best.plan, kabine: kb.kabine } };
    }
    if (best && air.hq) {
      const job = fest?.analyseId && air.analysen?.[fest.analyseId];
      const passt = job && job.plan.a === a && job.plan.b === b && job.plan.typ === best.plan.typ && (job.plan.fid || null) === (best.plan.fid || null);
      const empfehlung = passt && analyseErgebnis(st, aid, fest.analyseId);
      if (empfehlung) { best.empfehlung = empfehlung; best.plan.sitze = empfehlung.sitze; }
      if (fest?.ticketpreis !== undefined) best.plan.ticketpreis = fest.ticketpreis;
      if (fest?.sitze) best.plan.sitze = { ...fest.sitze };
      best.wert = wert(best.plan, best.plan.fid);
    }
    if (best) { best.v = vorschau(st, aid, best.plan); best.netz = best.wert + (best.plan.fid ? 0 : flugzeugPreis(best.plan.typ) / 120); }
    return best;
  }

  // ---------- Warum eine Strecke lohnt (Florian, 2026-11-29: "nachvollziehen, warum Strecken besser sind") ----------
  // Farbe eines Ziels auf der Karte. Sie rechnet mit dem Flugzeug, das man dort wirklich nehmen würde: ein freies eigenes
  // oder das beste, das man sich leisten kann. Früher nahm sie immer das kleinste passende Flugzeug, deshalb waren
  // große Ziele wie London oft rot, obwohl die Linie im Fenster danach grün war.
  // Geht eine Linie von hier nach dort überhaupt? null = ja, sonst der Grund (voll, nah, klein, geld, reichweite).
  // Ohne Bewertung: Ob sich die Strecke lohnt, überlegt der Spieler selbst (Florian, 2026-11-30).
  function zielMoeglich(st, aid, von, nach, fid) {
    const air = st.airlines[aid], km = entfernung(von, nach);
    if (!lizenzErlaubt(air, von, nach, fid && flugzeugVon(air,fid)?.typ || "libelle")) return { grund: "lizenz" };
    const arten = (s) => ARTEN.some((art) => frei(st, s, art, aid) > 0);
    if (!arten(von) || !arten(nach)) return { grund: "voll", stadt: arten(von) ? nach : von };
    if (km < 150) return { grund: "nah" };
    const fest = fid ? flugzeugVon(air, fid) : null;
    if (fest) {
      if (kannFliegen(fest.typ, km) && landeGrund(fest.typ, von)) return { grund: "klein", stadt: von, typ: fest.typ };
      if (kannFliegen(fest.typ, km) && landeGrund(fest.typ, nach)) return { grund: "klein", stadt: nach, typ: fest.typ };
      return kannStrecke(fest.typ, von, nach) ? null : { grund: "reichweite" };
    }
    if (freieFlugzeuge(air).some((f) => lizenzErlaubt(air,von,nach,f.typ) && kannStrecke(f.typ, von, nach))) return null;
    let billigstes = null;
    for (const t of Object.keys(TYPEN)) if (lizenzErlaubt(air,von,nach,t) && kannStrecke(t, von, nach)) { if (TYPEN[t].preis <= air.geld) return null; if (!billigstes) billigstes = t; }
    // Grau heißt: geht gerade nicht. Auch, wenn das Geld für kein passendes Flugzeug reicht.
    return billigstes ? { grund: "geld", typ: billigstes } : { grund: "reichweite" };
  }
  // Die Reiseziele-Seite eines Flughafens (Florian, 2026-11-30): Wie viele Reisende welcher Art wollen von hier wohin
  // (und zurück, die Zahlen gelten je Richtung), und wer fliegt dort schon mit wie vielen Sitzen. Die meisten zuerst.
  // Für Strecken, die der Spieler nicht fliegt, sind die Zahlen geschätzt wie im Linien-Fenster (sichtFuer).
  function reiseziele(st, aid, stadt) {
    const tag = tagVon(st), rg = rechnung(st), out = [];
    for (const c of ALLE) {
      if (c.id === stadt) continue;
      const echt = grundNachfrage(st, stadt, c.id, tag), s = sichtFuer(st, aid, stadt, c.id);
      const gaeste = s ? jeGast((g) => echt[g] * s.f) : echt;
      const sitze = {};
      for (const e of rg.angebote[paar(stadt, c.id)] || []) sitze[e.aid] = (sitze[e.aid] || 0) + e.kap;
      const flieger = Object.entries(sitze).map(([x, n]) => ({ aid: x, sitze: Math.round(n) })).sort((x, y) => (y.aid === aid) - (x.aid === aid) || y.sitze - x.sitze);
      const m = zielMoeglich(st, aid, stadt, c.id, null);
      out.push({ id: c.id, km: entfernung(stadt, c.id), gaeste, summe: summe(gaeste), geschaetzt: !!s, grund: m ? m.grund : null, typ: m ? m.typ : null, grundStadt: m ? m.stadt : null, flieger });
    }
    return out.sort((x, y) => y.summe - x.summe);
  }
  function zielBewertung(st, aid, von, nach, fid) {
    const air = st.airlines[aid];
    const m = zielMoeglich(st, aid, von, nach, fid);
    if (m) return { farbe: "grau", ...m };
    const fest = fid ? flugzeugVon(air, fid) : null;
    // Genau die Rechnung des Rats im Linien-Fenster: Flugzeug, Platz und Preis wie dort empfohlen.
    const r = rat(st, aid, von, nach, fest ? { fid: fest.id, typ: fest.typ } : null);
    if (!r) return { farbe: "grau", grund: "voll" };
    const g = REGELN.netzBewertung ? r.netz : r.v.gewinn;
    return { farbe: streckenFarbe(g, r.plan.typ), typ: r.plan.typ, fid: r.plan.fid, gewinn: g, plan: r.plan };
  }

  // Die zwei oder drei wichtigsten Gründe für eine geplante Linie, wichtigste zuerst. Keine Formel, keine Zahlenflut:
  // jeder Grund ist ein Bild, zwei, drei Wörter und gut oder schlecht.
  //   art: reisende | konkurrenz | zug | flughafen | voll | kerosin
  function gruende(st, aid, plan, v) {
    v = v || vorschau(st, aid, plan);
    if (v.fehler === "reichweite" || v.fehler === "gleich") return [];
    const km = entfernung(plan.a, plan.b);
    const kand = [];
    const dazu = (art, gut, text, warum, wucht) => kand.push({ art, gut, text, warum, wucht });
    // 1. Reisende im Verhältnis zu den Sitzen des Flugzeugs (pro Richtung und Tag).
    const r = v.nachfrage * (1 + (v.umAnteil || 0)) / Math.max(1, v.kap);
    const fern = km >= 4000 && !v.umHub ? " Lange Strecken füllt am besten ein eigenes Drehkreuz mit vielen Linien: Dort steigen Gäste um." : "";
    if (r >= 1.3) dazu("reisende", true, "Viele Reisende", "Mehr Reisende als Sitze: Das Flugzeug wird voll, auch zu einem höheren Preis.", Math.min(1, 0.35 + Math.log(r) / 2));
    else if (r < 0.6) dazu("reisende", false, "Wenig Reisende", "Zu wenige Reisende für so viele Sitze: Viele Plätze bleiben leer. Ein kleineres Flugzeug passt besser." + fern, Math.min(1, 0.4 + (0.6 - r)));
    // 2. Rivalen auf derselben Strecke.
    const namen = [...new Set(v.rivalen.map((x) => x.aid))];
    const fremdKap = v.rivalen.reduce((x, e) => x + e.kap, 0);
    if (!namen.length) dazu("konkurrenz", true, "Keine Rivalen", "Niemand sonst fliegt diese Strecke: Alle Reisenden kommen zu dir.", 0.3);
    else if (v.auslastung >= 0.90) dazu("konkurrenz", true, "Kaum Preisdruck", "Auch mit Konkurrenz sind bei deinem Tarif fast alle Plätze belegt.", 0.25);
    else dazu("konkurrenz", false, namen.length === 1 ? "1 Rivale" : namen.length + " Rivalen", (namen.length === 1 ? "Ein Rivale fliegt" : namen.length + " Rivalen fliegen") + " diese Strecke schon: Ihr teilt euch die Reisenden.", Math.min(1, 0.3 + fremdKap / (fremdKap + v.kap)));
    // 2b. Umsteiger über das eigene Drehkreuz.
    if (v.umHub && v.gaeste > 0 && v.umsteiger / v.gaeste >= 0.1) dazu("umsteiger", true, "Umsteiger", "Über dein Drehkreuz " + STADT[v.umHub].name + " steigen etwa " + Math.round(v.umsteiger / 10) * 10
      + " Gäste am Tag um" + (umHerkunft(v.umVon) ? ", vor allem von und nach " + umHerkunft(v.umVon) : "") + ". Sie brauchen auf beiden Flügen einen Platz.", Math.min(1, 0.3 + v.umsteiger / v.gaeste));
    // 3. Zu kurz: Viele nehmen den Zug, und das Ticket ist billig.
    if (km < 600) dazu("zug", false, "Zu kurz", "Unter 600 km nehmen viele den Zug, und das Ticket bringt wenig.", 0.3 + 0.7 * (600 - km) / 350);
    // 4. Miete und Landegebühren gemessen an den Einnahmen.
    const ein = Math.max(1, v.einnahmen);
    const fh = (v.posten.miete + v.posten.gebuehr) / ein;
    if (fh > 0.3) dazu("flughafen", false, "Hohe Gebühren", "Landegebühren und Miete fressen viel von den Einnahmen. Große Flughäfen sind teuer, besonders für viele kurze Flüge.", Math.min(1, fh));
    else if (fh < 0.1 && v.gewinn > 0) dazu("flughafen", true, "Wenig Gebühren", "Landegebühren und Miete sind hier klein im Vergleich zu den Einnahmen.", 0.2);
    // 5. Die Städte sind schon voll bedient: Alle Linien teilen sich die Reisenden.
    const fk = Math.min(v.faktor.a, v.faktor.b);
    if (fk < 0.9) dazu("voll", false, "Viel Andrang", "In " + (v.faktor.a <= v.faktor.b ? STADT[plan.a].name : STADT[plan.b].name) + " fliegen schon so viele Linien ab, dass es nicht genug Reisende für alle gibt.", Math.min(1, 0.3 + (1 - fk)));
    // 6. Kerosin frisst die Einnahmen (lange Strecke mit kleinem oder durstigem Flugzeug).
    const ker = v.posten.kerosin / ein;
    if (ker > 0.5) dazu("kerosin", false, "Viel Kerosin", "Die Strecke ist lang und das Flugzeug durstig: Kerosin kostet einen großen Teil der Einnahmen.", Math.min(1, ker - 0.1));
    // Zur Farbe passende Gründe zuerst: Bei einer grünen Linie das Gute, bei einer roten das Schlechte.
    // 7. Wie schnell sich das Flugzeug bezahlt macht (danach richtet sich auch die Farbe).
    const farbe = streckenFarbe(v.gewinn, plan.typ), tage = streckenTage(v.gewinn, plan.typ);
    if (v.gewinn > 0 && farbe === "gruen") dazu("tage", true, "Schnell bezahlt", "Das Flugzeug hat sich nach etwa " + Math.round(tage) + " Tagen bezahlt gemacht.", 0.25);
    else if (v.gewinn > 0) dazu("tage", false, "Spät bezahlt", "Die Linie bringt Gewinn, aber das Flugzeug ist erst nach etwa " + Math.round(tage) + " Tagen bezahlt.", farbe === "rot" ? 0.9 : 0.5);
    const ton = farbe === "gruen" ? 1 : farbe === "rot" ? -1 : 0;
    const rang = (x) => x.wucht + (ton === 0 ? 0 : (x.gut === (ton > 0)) ? 1 : 0);
    return kand.sort((x, y) => rang(y) - rang(x)).slice(0, 3);
  }

  // ---------- Linie anlegen, ändern, einstellen ----------
  function linieAnlegen(st, aid, plan, startflotte = false) {
    const a = st.airlines[aid];
    if (a.hq && plan.fid && !flugzeugVon(a, plan.fid)) return { ok:false, grund:"flugzeug" };
    const fehler = pruefen(st, aid, plan);
    if (fehler) return { ok: false, grund: fehler };
    let f = plan.fid ? flugzeugVon(a, plan.fid) : null;
    const neuImMarkt = !startflotte && !fliegtDort(st, aid, plan.a, plan.b);
    if (!f) {
      a.geld -= flugzeugPreis(plan.typ);
      f = { id: aid + "f" + a.naechste++, typ: plan.typ, kabine: plan.kabine || kabineStandard(plan.typ, a), linie: null, gekauft: tagVon(st) };
      a.flotte.push(f);
    } else if (plan.kabine) f.kabine = plan.kabine;
    const alteLinie = f.linie;
    f.linie = linienDaten(plan, f.linie);
    gateFreigeben(st, aid, alteLinie, f.linie);
    if (a.hq && f.linie.ticketpreis === undefined) f.linie.ticketpreis = Math.round(ticket(entfernung(plan.a, plan.b))*STUFEN[f.linie.stufe].preis);
    delete f.buchungen;
    delete f.markteintritt;
    f.seit = tagVon(st);
    a.netzTatTag = tagVon(st);
    f.verlauf = [];
    // Eine reservierte Stelle (gewonnene Versteigerung) ist damit belegt.
    for (const s of [plan.a, plan.b]) {
      const art = s === plan.a ? plan.pa : plan.pb;
      if (!alteLinie || !((alteLinie.a === s && alteLinie.pa === art) || (alteLinie.b === s && alteLinie.pb === art))) {
        reservierungNutzen(st,s,aid,art);
      }
    }
    geaendert(st);
    if (aid === SPIELER && !st.heimat) st.heimat = STADT[plan.a].r;
    if (aid === SPIELER || (st.gegner === "mittel" && neuImMarkt)) kiAergern(st, plan.a, plan.b, aid);
    if (st.version===6 && aid!==SPIELER && neuImMarkt && fliegtDort(st,SPIELER,plan.a,plan.b)) {
      const markt=paar(plan.a,plan.b);
      const beobachtung=st.marktbeobachtung ||= {};
      if (!beobachtung[markt] || tagVon(st)-beobachtung[markt].tag>7) {
        const eigene=st.airlines[SPIELER].flotte.filter(f=>f.linie && paar(f.linie.a,f.linie.b)===markt);
        const vorher={};
        for (const f of eigene) {
          const probe=f.buchungen?.find(x=>x.tag===tagVon(st)-1 && x.plaetze>0);
          if (probe) vorher[f.id]=probe.gaeste/probe.plaetze;
        }
        beobachtung[markt]={tag:tagVon(st),vorher};
      }
      melden(st,{art:"marktbeobachtung",markt,text:`${a.name} fliegt jetzt ebenfalls ${streckenName(plan.a,plan.b)}.`});
    }
    if (aid !== SPIELER && st.gegner === "mittel" && neuImMarkt) {
      const tag = tagVon(st);
      for (const linie of st.airlines[SPIELER].flotte) {
        if (!linie.linie || paar(linie.linie.a, linie.linie.b) !== paar(plan.a, plan.b)) continue;
        const vorher = (linie.buchungen || []).find(x => x.tag === tag - 1 && x.plaetze && Number.isFinite(x.gewinn));
        linie.markteintritt = { aid, tag, vorher: vorher && { quote: vorher.gaeste / vorher.plaetze, gewinn: vorher.gewinn } };
      }
    }
    return { ok: true, fid: f.id };
  }
  // Das Flugzeug einer Linie gegen einen anderen Typ tauschen (Florian, 2026-11-29: "kleinere Flieger mit größeren
  // ersetzen"). Das alte wird zum Verkaufswert angerechnet, Linie, Plätze und Preis bleiben.
  const tauschPreis = (f, typ) => flugzeugPreis(typ) - verkaufWert(f);
  function tauschGrund(st, aid, fid, typ) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    if (!f || !f.linie || !TYPEN[typ] || f.typ === typ) return "gleich";
    if (!lizenzErlaubt(a, f.linie.a, f.linie.b, typ)) return "lizenz";
    if (!kannFliegen(typ, entfernung(f.linie.a, f.linie.b))) return "reichweite";
    const lg = landeGrund(typ, f.linie.a) || landeGrund(typ, f.linie.b);
    if (lg) return lg;
    if (a.geld < tauschPreis(f, typ)) return "geld";
    return null;
  }
  const tauschPlan = (a, f, typ) => {
    const l = f.linie, plan = { ...l, typ, fid: f.id, kabine: kabineStandard(typ, a) };
    if (l.sitze) {
      const km = entfernung(l.a, l.b);
      if (!sitzeErlaubt(a, typ, km, l.sitze)) plan.sitze = sitzPlan(typ, km);
      else if (TYPEN[typ].sitze > TYPEN[f.typ].sitze) {
        plan.sitze = {...l.sitze, eco: l.sitze.eco + TYPEN[typ].sitze - TYPEN[f.typ].sitze};
      }
    }
    return plan;
  };
  // So flöge die Linie mit dem anderen Typ (wie vorschau), dazu Preis und Grund.
  function tauschVorschau(st, aid, fid, typ) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    const grund = tauschGrund(st, aid, fid, typ);
    if (!f || !f.linie || grund === "gleich" || grund === "reichweite") return { grund, preis: f ? tauschPreis(f, typ) : 0 };
    return { ...vorschau(st, aid, tauschPlan(a, f, typ)), grund, preis: tauschPreis(f, typ) };
  }
  function flugzeugTauschen(st, aid, fid, typ) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    const grund = tauschGrund(st, aid, fid, typ);
    if (grund) return { ok: false, grund };
    a.geld -= tauschPreis(f, typ);
    delete f.buchungen;
    delete f.markteintritt;
    if (f.linie.sitze) f.linie.sitze = tauschPlan(a, f, typ).sitze;
    f.typ = typ; f.kabine = kabineStandard(typ, a); f.gekauft = tagVon(st); f.seit = tagVon(st); f.verlauf = []; f.verlust = 0;
    geaendert(st);
    return { ok: true };
  }
  // Platz an einem Ende wechseln (Gate oder Vorfeld), wenn frei.
  function platzWechseln(st, aid, fid, stadt, art) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    if (!f || !f.linie) return false;
    const seite = f.linie.a === stadt ? "pa" : f.linie.b === stadt ? "pb" : null;
    if (!seite || f.linie[seite] === art) return false;
    if (frei(st, stadt, art, aid) < 1) return false;
    gateFreigeben(st,aid,f.linie,{ ...f.linie, [seite]: art });
    reservierungNutzen(st,stadt,aid,art);
    f.linie[seite] = art;
    geaendert(st);
    return true;
  }
  function preisStufe(st, aid, fid, stufe) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f || !f.linie || !STUFEN[stufe]) return false;
    if (st.version === 6) return linienPreisSetzen(st, aid, fid, Math.round(ticket(entfernung(f.linie.a,f.linie.b))*STUFEN[stufe].preis));
    if (f.linie.stufe !== stufe) delete f.buchungen;
    f.linie.stufe = stufe;
    geaendert(st);
    if (aid === SPIELER && stufe === "angreifen") kiAergern(st, f.linie.a, f.linie.b);
    return true;
  }
  // Linie einstellen: Plätze sind sofort frei, kein Geld zurück (Florian, 2026-11-29). Das Flugzeug steht dann frei.
  function linieEinstellen(st, aid, fid) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f || !f.linie) return false;
    gateFreigeben(st,aid,f.linie,null);
    f.linie = null;
    geaendert(st);
    return true;
  }
  function flugzeugVerkaufen(st, aid, fid) {
    const a = st.airlines[aid];
    const i = a.flotte.findIndex((f) => f.id === fid);
    if (i < 0) return 0;
    const wert = verkaufWert(a.flotte[i]);
    gateFreigeben(st,aid,a.flotte[i].linie,null);
    a.flotte.splice(i, 1);
    a.geld += wert;
    geaendert(st);
    return wert;
  }
  function kabineSetzen(st, aid, fid, business, first) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f || st.airlines[aid].hq) return false;
    const g = kabineGrenzen(f.typ);
    f.kabine = { business: Math.max(0, Math.min(g.business, business)), first: Math.max(0, Math.min(g.first, first)) };
    geaendert(st);
    return true;
  }
  function grundsatzSetzen(st, aid, k, wert) {
    const a = st.airlines[aid];
    if (a.hq) return false;
    if (!GRUNDSAETZE[k] || !GRUNDSAETZE[k].optionen[wert]) return false;
    a.grundsaetze = { ...a.grundsaetze, [k]: wert };
    geaendert(st);
    return true;
  }
  function umbenennen(st, aid, name) {
    const n = String(name || "").replace(/\s+/g, " ").trim().slice(0, 28);
    if (!n) return false;
    st.airlines[aid].name = n;
    if (aid === SPIELER) rivalenBenennen(st);
    return true;
  }

  // ---------- Assistenten ----------
  // Analyst: schätzt neue Linien genauer und empfiehlt. Controller: Wochenbericht mit Hinweisen.
  const ASSISTENTEN = {
    analyst: { name: "Analyst", text: "Schätzt neue Linien und empfiehlt Flugzeug, Preis, Platz und Sitzklassen. Je mehr Sterne, desto genauer.", gehalt: { 1: 1500, 2: 3500, 3: 7000 } },
    controller: { name: "Controller", text: "Schreibt jede Woche einen Bericht und zeigt, welche Linien Hilfe brauchen.", gehalt: { 1: 2000, 2: 2000, 3: 2000 } },
  };
  function einstellen(st, aid, rolle, sterne) {
    const a = st.airlines[aid];
    if (a.hq || !ASSISTENTEN[rolle]) return false;
    a.assistenten = { ...a.assistenten, [rolle]: sterne || 0 };
    geaendert(st);
    return true;
  }

  const sitzTexte = {
    eco: ["Stoffsitz mit fester Kopfstütze.", "Kontursitz mit besserer Polsterung.", "Kopfstütze mit Seitenflügeln.", "Ergonomische Rückenlehne mit verstellbarer Neigung.", "Sitz mit einstellbarer Lordosenstütze."],
    business: ["Gepolsterter Sitz mit eigener Armlehne.", "Kontursitz mit verstellbarer Kopfstütze.", "Liegesitz mit ausfahrbarer Beinstütze.", "Auf Langstrecken lässt sich der Sitz zum Bett ausfahren.", "Individuell einstellbares Flachbett mit Sichtschutz."],
    first: ["Einzelsitz mit Flachbettfunktion.", "Flachbett mit einstellbaren Polsterzonen.", "Flachbett mit hoher seitlicher Abschirmung.", "Suite mit verschließbarer Tür.", "Suite mit einstellbarer Liegehärte und Leselicht."],
    kueche: ["Einfache Basisverpflegung.", "Größere Auswahl an Snacks.", "Warme Mahlzeiten an Bord.", "Gourmetmenüs für die Gäste.", "Verfeinerte Menüauswahl in allen Klassen."],
    analyse: ["Erste Empfehlungen zur Linie.", "Genauere Empfehlungen zu Preis und Sitzmix.", "Feinere Prognosen für das Streckennetz."],
    finanzen: ["Aktienhandel und Wochenbericht.", "Günstigere Finanzierung.", "Übernahmen durch Aktientausch."],
    tanklager: ["Größere Sammelbestellungen für Kerosin.", "Zusätzlicher Mengenrabatt.", "Günstigste Mengenstaffel."],
    wartung: ["Eigene Werkstatt verkürzt den Ausfall.", "Mehr Zeit zwischen Werkstattbesuchen.", "Kürzere Wartung und niedrigere Technikkosten."],
    schulung: ["Grundkurs für das Kabinenpersonal.", "Vertiefte Serviceschulung.", "Fortgeschrittenes Training für die Kabinencrew."],
  };
  const betriebsRabatt = { tanklager: [0, 0.13, 0.18, 0.22], wartung: [0, 0.05, 0.08, 0.11] };
  const abteilungsNamen = { eco: "Economy", business: "Business", first: "First", kueche: "Küche", analyse: "Analyse", finanzen: "Finanzen", tanklager: "Tanklager", wartung: "Wartung", schulung: "Schulung" };
  const ABTEILUNGEN = Object.fromEntries(Object.entries(sitzTexte).map(([id, texte]) => {
    const basis = { eco: 150000, business: 350000, first: 650000, analyse: 50000, finanzen: 150000, tanklager: 300000, wartung: 420000, schulung: 150000, kueche: 200000 }[id];
    return [id, { name: abteilungsNamen[id], stufen: texte.map((text, i) => ({
      text: betriebsRabatt[id] ? text + " " + Math.round(100 * betriebsRabatt[id][i+1]) + " % weniger " + (id === "tanklager" ? "Kerosinkosten." : "Technikkosten.") : text,
      preis: !i && id === "eco" ? 0 : basis * 2 ** i, unterhalt: !i && id === "eco" ? 0 : basis * (i + 1) / 100,
      abHq: Math.min(5, i + (id === "first" ? 3 : ["business", "schulung"].includes(id) ? 2 : 1)),
    })) }];
  }));
  function niveau(a, id) { return a.abteilungen?.[id] ?? (id === "eco" ? 1 : 0); }
  // Was dem nächsten Ausbau noch fehlt: "hq" (Hauptquartier zu klein), "flotte" (zu wenige Flugzeuge) oder null.
  // Die Finanzabteilung gibt es erst ab REGELN.finanzenAbFlotte Flugzeugen (Florian, 2026-12-01: "Aktienhandel erst ab
  // 20 Flugzeugen"). Wer sie schon hat, behält sie, auch wenn die Flotte später schrumpft.
  function abteilungSperre(a, id) {
    if (a.kernprofil && ["eco","business","first","kueche","schulung"].includes(id)) return "kernprofil";
    const neu = ABTEILUNGEN[id]?.stufen[niveau(a, id)];
    if (!neu) return null;
    if (!a.hq || a.hq < neu.abHq) return "hq";
    if (id === "finanzen" && !niveau(a, id) && a.flotte.length < REGELN.finanzenAbFlotte) return "flotte";
    return null;
  }
  function klassen(st, aid) {
    return Object.fromEntries(["eco", "business", "first"].map(id => {
      const stufe = niveau(st.airlines[aid], id);
      return [id, { stufe, text: sitzTexte[id][stufe - 1] || "Noch nicht gebaut.", preiswirkung: (id === "eco" ? 0.06 : 0.1) * Math.max(0, stufe - 1) }];
    }));
  }
  function abteilungKaufen(st, aid, id) {
    const a = st.airlines[aid], alt = niveau(a, id), neu = ABTEILUNGEN[id]?.stufen[alt];
    if (!neu || a.weg) return { ok: false, grund: "max" };
    const sperre = abteilungSperre(a, id);
    if (sperre) return { ok: false, grund: sperre };
    if (a.geld < neu.preis) return { ok: false, grund: "geld" };
    a.geld -= neu.preis;
    (a.abteilungen ||= { eco: 1 })[id] = alt + 1;
    if (id === "analyse") a.assistenten.analyst = alt + 1;
    if (id === "finanzen") a.assistenten.controller = 1;
    melden(st, { art: "ausbau", aid, text: a.name + " baut " + abteilungsNamen[id] + " auf Stufe " + (alt + 1) + " aus." });
    geaendert(st);
    return { ok: true };
  }
  function sitzPlan(typ, km, business = 0, first = 0) {
    const eco = Math.floor(TYPEN[typ].sitze - business * (km >= 3000 ? 4 : 2.5) - first * 6.5);
    return { eco, business, first };
  }
  function sitzeErlaubt(a, typ, km, mix) {
    const g = kabineGrenzen(typ);
    return mix && ["eco", "business", "first"].every(id => Number.isSafeInteger(mix[id]) && mix[id] >= 0)
      && mix.eco <= sitzPlan(typ, km, mix.business, mix.first).eco && mix.eco + mix.business + mix.first > 0
      && (!mix.business || (g.business > 0 && niveau(a, "business") > 0))
      && (!mix.first || (g.first > 0 && km >= 3000 && niveau(a, "first") > 0));
  }
  const gueltigerPreis = preis => Number.isSafeInteger(preis) && preis > 0;
  function linienDaten(plan, alt) {
    const basis = { a: plan.a, b: plan.b, pa: plan.pa, pb: plan.pb, stufe: Object.hasOwn(STUFEN, plan.stufe) ? plan.stufe : "normal" };
    const gleich = alt && paar(alt.a, alt.b) === paar(plan.a, plan.b);
    const preis = plan.ticketpreis ?? (gleich ? alt.ticketpreis : undefined);
    const sitze = plan.sitze ?? (gleich ? alt.sitze : undefined);
    if (preis !== undefined) basis.ticketpreis = preis;
    if (sitze) basis.sitze = { ...sitze };
    return basis;
  }
  function ticketpreisWerte(norm) {
    const schritt = norm < 150 ? 1 : norm < 500 ? 2 : 5;
    const werte = [];
    for (let preis = Math.max(schritt, Math.round(norm * 0.4 / schritt) * schritt); preis <= norm * 2.6; preis += schritt) werte.push(preis);
    return werte;
  }
  function ticketpreisEmpfehlung(st, aid, plan) {
    const km = entfernung(plan.a, plan.b);
    const norm = Math.round(ticket(km) * (1 + klassen(st, aid).eco.preiswirkung));
    const werte = ticketpreisWerte(norm);
    let besterPreis = werte[0], besterGewinn = -Infinity;
    for (const ticketpreis of werte) {
      const gewinn = wirkungRoh(st, aid, { ...plan, ticketpreis }).e.gewinn;
      if (gewinn > besterGewinn) {
        besterGewinn = gewinn;
        besterPreis = ticketpreis;
      }
    }
    const a = st.airlines[aid];
    const stufe = a.hq ? niveau(a, "analyse") : a.assistenten?.analyst || 0;
    const band = REGELN.schaetzFehler[stufe];
    const abweichung = 2 * hash([st.schaetz, aid, paar(plan.a, plan.b)].join("|")) - 1;
    const preis = Math.round(besterPreis * (1 + band * abweichung));
    return Math.max(werte[0], Math.ceil(besterPreis * (1 - band)),
      Math.min(werte.at(-1), Math.floor(besterPreis * (1 + band)), preis));
  }
  const PREISSTEUERUNG_AB = 35;
  const preissteuerungFrei = a => a?.hq >= 3 && (a.flotte.length >= PREISSTEUERUNG_AB || a.preissteuerung?.freigeschaltet);
  function preissteuerungSetzen(st, aid, aktiv) {
    const a = st.airlines[aid];
    if (!preissteuerungFrei(a) || typeof aktiv !== "boolean") return false;
    a.preissteuerung ||= { regeln: {} };
    Object.assign(a.preissteuerung, { freigeschaltet: true, aktiv });
    geaendert(st);
    return true;
  }
  function preisregelSetzen(st, aid, markt, regel) {
    const a = st.airlines[aid], ps = a?.preissteuerung;
    if (!ps?.aktiv || !["halten", "ertrag"].includes(regel)) return false;
    const es = rechnung(st).angebote[markt] || [];
    if (!es.some(e => e.aid === aid) || !es.some(e => e.aid !== aid)) return false;
    ps.regeln[markt] = regel;
    geaendert(st);
    return true;
  }
  function autopreiseTag(st) {
    const tag = tagVon(st), aenderungen = [];
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg || !preissteuerungFrei(a)) continue;
      if (aid !== SPIELER && !a.preissteuerung) preissteuerungSetzen(st, aid, true);
      const ps = a.preissteuerung;
      if (!ps?.aktiv || ps.tag === tag) continue;
      ps.tag = tag;
      const maerkte = rechnung(st).angebote;
      for (const markt of Object.keys(ps.regeln)) {
        const es = maerkte[markt] || [];
        if (!es.some(e => e.aid === aid) || !es.some(e => e.aid !== aid)) delete ps.regeln[markt];
      }
      const offen = [];
      const kandidaten = a.flotte.filter(f => {
        if (!f.linie) return false;
        const markt = paar(f.linie.a, f.linie.b);
        if (maerkte[markt]?.some(e => e.aid !== aid)) {
          if (!ps.regeln[markt]) {
            if (aid !== SPIELER) ps.regeln[markt] = "ertrag";
            else if (!offen.includes(markt)) offen.push(markt);
          }
          if (ps.regeln[markt] !== "ertrag") return false;
        }
        return tag - (f.tarifPruefung ?? -Infinity) >= 7;
      }).sort((f, g) => (f.tarifPruefung ?? 0) - (g.tarifPruefung ?? 0));
      if (aid === SPIELER && offen.some(m => !ps.offen?.includes(m)))
        assistenzNotieren(st, "Preissteuerung: Für " + offen.length + (offen.length === 1 ? " Strecke mit Konkurrenz" : " Strecken mit Konkurrenz") + " ist deine Entscheidung in der Flotte gefragt.");
      ps.offen = offen;
      // Eine Flotte verteilt die Prüfung über eine Spielwoche. Alle Airlines sehen dieselben Ausgangspreise.
      for (const f of kandidaten.slice(0, Math.ceil(a.flotte.length / 7))) {
        f.tarifPruefung = tag;
        const plan = { ...f.linie, fid: f.id, typ: f.typ };
        const alt = plan.ticketpreis ?? Math.round(ticket(entfernung(plan.a, plan.b)) * STUFEN[plan.stufe || "normal"].preis);
        const rat = ticketpreisEmpfehlung(st, aid, plan);
        const neu = Math.max(Math.ceil(alt * 0.9), Math.min(Math.floor(alt * 1.1), rat));
        if (Math.abs(neu - alt) < Math.max(2, alt * 0.04)) continue;
        const bisher = wirkungRoh(st, aid, { ...plan, ticketpreis: alt });
        const danach = wirkungRoh(st, aid, { ...plan, ticketpreis: neu });
        if (neu < alt && (bisher.e.auslastung >= 0.90 || danach.e.gewinn <= 0 || danach.e.gaeste <= bisher.e.gaeste)) continue;
        if (danach.delta - bisher.delta < Math.max(1000, Math.abs(bisher.e.gewinn) * 0.03)) continue;
        aenderungen.push({ aid, f, alt, neu });
      }
    }
    const eigene = [];
    for (const { aid, f, alt, neu } of aenderungen) {
      linienPreisSetzen(st, aid, f.id, neu);
      if (aid === SPIELER) eigene.push(streckenName(f.linie.a, f.linie.b) + ": " + alt + " → " + neu + " €");
    }
    if (eigene.length) {
      assistenzNotieren(st, "Preissteuerung · " + eigene.join(", "));
    }
  }
  function linienPreisSetzen(st, aid, fid, preis) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f?.linie || !gueltigerPreis(preis)) return false;
    f.linie.ticketpreis = preis;
    if (st.airlines[aid].preissteuerung?.aktiv) f.tarifPruefung = tagVon(st);
    geaendert(st);
    return true;
  }
  function sitzaufteilungSetzen(st, aid, fid, mix) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    if (!f?.linie || !a.hq || !sitzeErlaubt(a, f.typ, entfernung(f.linie.a, f.linie.b), mix)) return false;
    f.linie.sitze = { eco: mix.eco, business: mix.business, first: mix.first };
    geaendert(st);
    return true;
  }
  function tarifFaktor(a, l, gast) {
    if (!gueltigerPreis(l.ticketpreis)) {
      const sf = STUFEN[l.stufe || "normal"];
      return gast === "geschaeft" && profil(a).treu && sf.geschaeftTreu ? sf.geschaeftTreu : sf[gast];
    }
    const norm = ticket(entfernung(l.a, l.b)) * (1 + 0.06 * (niveau(a, "eco") - 1));
    const elastizitaet = { spar: 4.1, familie: 3.2, geschaeft: 1.65, geniesser: 1.45 }[gast];
    return Math.exp(Math.max(-300, Math.min(2, elastizitaet * (1 - l.ticketpreis / norm))));
  }
  function linienEmpfehlung(st, aid, plan, empfehlungspreis) {
    const a = st.airlines[aid], stufe = niveau(a, "analyse");
    if (!stufe || !TYPEN[plan.typ] || !STADT[plan.a] || !STADT[plan.b] || plan.a === plan.b) return null;
    const km = entfernung(plan.a, plan.b), n = TYPEN[plan.typ].sitze;
    const alt = plan.fid && flugzeugVon(a, plan.fid);
    const tage = (alt?.buchungen || []).filter(x => x.tag < tagVon(st) && x.plaetze > 0);
    const breite = REGELN.schaetzFehler[stufe] / (1 + 0.2 * tage.length);
    const faktor = 1 + (2 * hash(st.schaetz + paar(plan.a, plan.b)) - 1) * breite;
    const sicht = { pr: paar(plan.a, plan.b) };
    rechnung(st);
    const schritt = 0.12 / stufe;
    const tarifplan = { ...plan, ticketpreis: empfehlungspreis };
    let best = null, besterGewinn = -Infinity;
    function bewerten(sitze) {
      if (!sitzeErlaubt(a, plan.typ, km, sitze)) return;
      const gewinn = mitSicht(sicht, faktor, () => wirkung(st, aid, { ...tarifplan, sitze }).delta);
      if (gewinn > besterGewinn) {
        best = { sitze };
        besterGewinn = gewinn;
      }
    }
    for (let b = 0; b <= (niveau(a, "business") ? 0.6 : 0) + 1e-8; b += schritt) {
      for (let f = 0; f <= (niveau(a, "first") ? 0.25 : 0) + 1e-8; f += schritt) {
        const sitze = sitzPlan(plan.typ, km, Math.round(n*b/(km >= 3000 ? 4 : 2.5)), Math.round(n*f/6.5));
        bewerten(sitze);
      }
    }
    // Die höchste Stufe prüft rund um die beste Variante jeden einzelnen Premiumplatz.
    if (stufe === 3 && best) {
      const start = best, radius = Math.max(2, Math.ceil(n*schritt/2.5));
      for (let b = Math.max(0,start.sitze.business-radius); b <= start.sitze.business+radius; b++) {
        for (let f = Math.max(0,start.sitze.first-2); f <= start.sitze.first+2; f++) {
          const sitze = sitzPlan(plan.typ,km,b,f);
          bewerten(sitze);
        }
      }
    }
    return best;
  }
  function analyseStarten(st, aid, plan) {
    const a = st.airlines[aid];
    if (!niveau(a, "analyse") || !TYPEN[plan.typ] || !STADT[plan.a] || !STADT[plan.b] || pruefen(st, aid, plan)) return null;
    const id = (a.analyseNummer || 0) + 1;
    a.analyseNummer = id;
    (a.analysen ||= {})[id] = { plan: { ...plan }, empfehlungspreis: ticketpreisEmpfehlung(st, aid, plan), fertig: tagVon(st) + (niveau(a, "analyse") === 3 ? 1 : 2) };
    return id;
  }
  function assistenzNotieren(st, text) {
    (st.assistenzVerlauf ||= []).push({tag:tagVon(st),text});
    melden(st,{art:"assistenz",aid:SPIELER,text});
  }
  const assistenzCache=new WeakMap();
  const assistenzBand=stufe=>[0.35,0.25,0.15,0.07][stufe];
  function flottenHinweis(st, fest) {
    const a=st.airlines[SPIELER], tag=tagVon(st), stufe=niveau(a,"analyse");
    const band=assistenzBand(stufe);
    const kandidaten=[];
    for (const f of a.flotte) {
      if (!f.linie || (fest && f.id!==fest.fid) || tag-(f.assistenzZuletzt ?? -Infinity)<28) continue;
      const tage=(f.buchungen || []).filter(x=>x.tag<tag && x.tag>=tag-3 && x.plaetze>0);
      if (tage.length<2 || tage.at(-1).tag!==tag-1 || tage.at(-2).tag!==tag-2) continue;
      const voll=tage.every(x=>x.gaeste/x.plaetze>=0.93), leer=tage.every(x=>x.gaeste/x.plaetze<=0.55);
      if (voll || leer) kandidaten.push({f,voll,last:tage.reduce((n,x)=>n+x.gaeste,0)/tage.reduce((n,x)=>n+x.plaetze,0)});
    }
    kandidaten.sort((x,y)=>Math.abs(y.last-0.75)-Math.abs(x.last-0.75));
    for (const {f,voll,last} of kandidaten.slice(0,2+stufe)) {
      const l=f.linie, km=entfernung(l.a,l.b), markt=paar(l.a,l.b), preis=l.ticketpreis ?? Math.round(ticket(km));
      const sitze=sitzeVon(a,f), optionen=[];
      function vergleichen(id,plan,kosten) {
        const gewinn=wirkung(st,SPIELER,plan).delta;
        const fehler=2*hash(String(st.schaetz)+markt+plan.typ+id)-1;
        const schaetzung=gewinn*(1+band*fehler);
        const von=Math.round(schaetzung*(1-band)), bis=Math.round(schaetzung*(1+band));
        if (von<=Math.max(1000,kosten/120)) return;
        const typ=TYPEN[plan.typ].name;
        const text=id==="tausch" ? `Auf ${typ} wechseln` : plan.fid ? `Freie ${typ} zusätzlich einsetzen` : `Eine ${typ} zusätzlich kaufen und einsetzen`;
        const opt={id,typ:plan.typ,plan,kosten,von,bis,text,wert:von-Math.max(0,kosten)/120};
        const alt=optionen.findIndex(o=>o.id===id);
        if (alt<0) optionen.push(opt); else if (opt.wert>optionen[alt].wert) optionen[alt]=opt;
      }
      const typen=Object.keys(TYPEN).filter(t=>kannStrecke(t,l.a,l.b));
      const saisonal = STADT[l.a].t || STADT[l.b].t || (st.version === 6 && streckenmaerkte[paar(l.a,l.b)]?.length === 5);
      const jahr = saisonal ? SAISONEN.map((_, i) => summe(grundNachfrage(st, l.a, l.b, i * REGELN.saisonTage + 1))) : [];
      const normal = jahr.length ? jahr.reduce((x, y) => x + y, 0) / jahr.length : 1;
      const saisonFaktor = saisonal && normal > 0 ? summe(grundNachfrage(st, l.a, l.b, tag)) / normal : 1;
      // Eine vorübergehende Spitze oder Flaute rechtfertigt keinen Flugzeugtausch.
      const nurSaison = voll ? saisonFaktor > 1.15 : saisonFaktor < 0.85;
      for (const typ of typen) {
        const n=TYPEN[typ].sitze;
        if (nurSaison || typ===f.typ || tauschGrund(st,SPIELER,f.id,typ) || (voll ? n<=sitze.gesamt : n>=sitze.gesamt)) continue;
        const plan=tauschPlan(a,f,typ);
        const faktor=n/TYPEN[f.typ].sitze;
        const mix=sitzPlan(typ,km,Math.floor(sitze.business*faktor),Math.floor(sitze.first*faktor));
        if (!sitzeErlaubt(a,typ,km,mix)) continue;
        plan.sitze=mix;
        vergleichen("tausch",plan,tauschPreis(f,typ));
      }
      if (voll) {
        const art=(ort,alt)=>frei(st,ort,alt,SPIELER)>0 ? alt : ARTEN.find(x=>frei(st,ort,x,SPIELER)>0);
        for (const typ of typen) {
          const freiF=freieFlugzeuge(a).find(x=>x.typ===typ);
          const plan={a:l.a,b:l.b,pa:art(l.a,l.pa),pb:art(l.b,l.pb),typ,ticketpreis:preis};
          if (freiF) plan.fid=freiF.id;
          if (!pruefen(st,SPIELER,plan)) vergleichen("zusatz",plan,freiF ? 0 : flugzeugPreis(typ));
        }
      }
      if (optionen.length) return {art:"flotte",fid:f.id,typ:f.typ,markt,tag:fest?.tag ?? tag,last,preis,stufe,gezeigt:!!fest,
        optionen:[...optionen,{id:"halten",text:"Flotte beibehalten"}]};
    }
    return null;
  }
  function saisonPreisHinweis(st, tag) {
    const dauer = REGELN.saisonTage, start = tag - (tag - 1) % dauer;
    if (start === 1 || tag - start > 1 || st.saisonPreisErledigt === start) return null;
    const a = st.airlines[SPIELER];
    let kandidat = null;
    for (const f of a.flotte) {
      if (!f.linie || (f.seit ?? 0) >= start) continue;
      const { a: von, b: nach } = f.linie;
      if (!STADT[von].t && !STADT[nach].t && streckenmaerkte[paar(von,nach)]?.length !== 5) continue;
      const vorher = summe(grundNachfrage(st, von, nach, start - 1));
      const jetzt = summe(grundNachfrage(st, von, nach, tag));
      const faktor = Math.max(1, jetzt) / Math.max(1, vorher), staerke = Math.abs(Math.log(faktor));
      if (staerke >= Math.log(1.15) && (!kandidat || staerke > kandidat.staerke))
        kandidat = { f, faktor, staerke };
    }
    if (!kandidat) return null;
    const { f, faktor } = kandidat, l = f.linie, km = entfernung(l.a, l.b);
    const preis = l.ticketpreis ?? Math.round(ticket(km) * STUFEN[l.stufe || "normal"].preis);
    const probe = klonen(st), flugzeug = flugzeugVon(probe.airlines[SPIELER], f.id);
    // Gleicher Flugplan und gleiche Konkurrenz in jeder Variante. Die Netzrechnung
    // reserviert Umsteigern auf beiden Teilflügen Plätze und berücksichtigt den Erlös beider Flüge.
    function ertrag(tarif) {
      flugzeug.linie.ticketpreis = tarif;
      let gewinn = 0;
      for (const offset of [0, 3, 5]) {
        const probetag = start + offset;
        probe.zeit = probetag - 1;
        geaendert(probe);
        gewinn += rechnung(probe).airlines[SPIELER].gewinn;
      }
      return gewinn / 3;
    }
    const stufe = niveau(a, "analyse"), basis = ertrag(preis);
    let besterPreis = preis, best = basis;
    const richtung = Math.sign(faktor - 1);
    const schritte = [[0.15], [0.1, 0.2], [0.08, 0.16, 0.24], [0.06, 0.12, 0.18, 0.24]][stufe];
    for (const schritt of schritte) {
      const tarif = Math.max(1, Math.round(preis * (1 + richtung * schritt)));
      const gewinn = ertrag(tarif);
      if (gewinn > best) { best = gewinn; besterPreis = tarif; }
    }
    if (best - basis < 1500) return null;
    return { art: "saison", markt: paar(l.a, l.b), tag: start, fid: f.id, preis,
      saison: saison(tag).name, steigt: richtung > 0, gezeigt: false,
      optionen: [{ id: "halten", text: "Preis beibehalten" },
        { id: "preis", preis: besterPreis, text: "Preis auf " + besterPreis + " € " + (richtung > 0 ? "erhöhen" : "senken") }] };
  }
  // Unaufdringliche Karte für die Oberfläche. Nur die Anzeige quittiert den Abstand;
  // häufiges Lesen, Speichern oder ein geschlossener Hinweis erzeugen keine neuen Karten.
  function assistenzHinweis(st) {
    if (st.version!==6 || st.ende) return null;
    const tag=tagVon(st), a=st.airlines[SPIELER];
    if (a.preissteuerung?.aktiv) {
      if (st.flottenKarte && tag-st.flottenKarte.tag<=3) return flottenHinweis(st,st.flottenKarte);
      if (tag-(st.letzterAssistenzHinweis ?? -Infinity)<7) return null;
      const cache = assistenzCache.get(st);
      if (cache?.auto && cache.tag===tag && cache.stand===st.stand) return cache.hinweis;
      const hinweis = flottenHinweis(st,null);
      assistenzCache.set(st,{auto:true,tag,stand:st.stand,hinweis});
      return hinweis;
    }
    const fest=st.flottenKarte;
    if (fest && tag-fest.tag<=3) return flottenHinweis(st,fest);
    const saisonKarte = st.saisonPreisKarte;
    if (saisonKarte && tag < saisonKarte.tag + REGELN.saisonTage) {
      const f = flugzeugVon(a, saisonKarte.fid);
      if (f?.linie && paar(f.linie.a, f.linie.b) === saisonKarte.markt &&
          (f.linie.ticketpreis ?? Math.round(ticket(entfernung(f.linie.a, f.linie.b)) * STUFEN[f.linie.stufe || "normal"].preis)) === saisonKarte.preis)
        return saisonKarte;
    }
    let beste=null;
    for (const [markt,m] of Object.entries(st.marktbeobachtung || {})) {
      if (m.erledigt || tag-m.tag>7 || tag-m.tag<1) continue;
      if (!m.gezeigt && tag-(st.letzterAssistenzHinweis ?? -Infinity)<7) continue;
      const [von,nach]=markt.split("|");
      const fremde=Object.values(st.airlines).filter(x=>x.id!==SPIELER && !x.weg)
        .flatMap(x=>x.flotte.filter(f=>f.linie && paar(f.linie.a,f.linie.b)===markt));
      if (!fremde.length) continue;
      const fremdpreis=Math.min(...fremde.map(f=>f.linie.ticketpreis ?? Math.round(ticket(entfernung(von,nach)))));
      for (const f of a.flotte) {
        if (!f.linie || paar(f.linie.a,f.linie.b)!==markt) continue;
        const preis=f.linie.ticketpreis ?? Math.round(ticket(entfernung(von,nach)));
        const probe=f.buchungen?.find(x=>x.tag===tag-1 && x.plaetze>0 && x.tag>=m.tag);
        const rueckgang=probe && Number.isFinite(m.vorher[f.id]) ? m.vorher[f.id]-probe.gaeste/probe.plaetze : 0;
        const last = rechnung(st).linien[f.id]?.auslastung ?? 1;
        const druck = Math.min(1 - last, Math.max(1 - fremdpreis / preis, rueckgang));
        if (druck<0.10) continue;
        const stufe=niveau(a,"analyse"), band=assistenzBand(stufe);
        const optionen=[{id:"halten",text:"Preis halten und weiter beobachten"}];
        const schritte=[1,2,4,6][stufe];
        const untergrenze=Math.max(1,Math.min(preis-1,Math.max(fremdpreis,Math.round(preis*0.90))));
        let angebot;
        for (let i=1;i<=schritte;i++) {
          const ticketpreis=Math.round(preis+(untergrenze-preis)*i/schritte);
          if (ticketpreis>=preis) continue;
          const plan={...f.linie,fid:f.id,typ:f.typ,ticketpreis};
          const delta=wirkung(st,SPIELER,plan).delta;
          const faktor=1+band*(2*hash(String(st.schaetz)+markt+ticketpreis)-1);
          const gewinn=delta*faktor;
          if (!angebot || gewinn>angebot.gewinn) angebot={ticketpreis,gewinn};
        }
        if (angebot) {
          const {ticketpreis,gewinn}=angebot, spanne=Math.max(Math.abs(gewinn),5000)*band;
          optionen.push({id:"preis",preis:ticketpreis,von:Math.round(gewinn-spanne),bis:Math.round(gewinn+spanne),
            text:`Auf ${ticketpreis} senken. Das kann preisbewusste Gäste halten, der Erlös je Ticket sinkt.`});
        }
        if (niveau(a,"analyse")>0) optionen.push({id:"analyse",text:"Kabine untersuchen lassen"});
        const hinweis={art:"wettbewerb",stufe,markt,tag:m.tag,fid:f.id,preis,fremdpreis,druck,optionen,gezeigt:!!m.gezeigt};
        if (!beste || hinweis.gezeigt>beste.gezeigt || (hinweis.gezeigt===beste.gezeigt && druck>beste.druck)) beste=hinweis;
      }
    }
    if (beste || tag-(st.letzterAssistenzHinweis ?? -Infinity)<7) return beste;
    const cache=assistenzCache.get(st);
    if (cache && cache.tag===tag && cache.stand===st.stand) return cache.hinweis;
    const hinweis=saisonPreisHinweis(st,tag) || flottenHinweis(st,null);
    assistenzCache.set(st,{tag,stand:st.stand,hinweis});
    return hinweis;
  }
  function assistenzHinweisGezeigt(st, karte) {
    const h=assistenzHinweis(st);
    if (!karte || !h || h.markt!==karte.markt || h.tag!==karte.tag || h.fid!==karte.fid) return false;
    if (!h.gezeigt) {
      if (h.art==="flotte") st.flottenKarte={fid:h.fid,tag:h.tag};
      else if (h.art==="saison") st.saisonPreisKarte={...h,gezeigt:true};
      else st.marktbeobachtung[h.markt].gezeigt=true;
      st.letzterAssistenzHinweis=tagVon(st);
    }
    return true;
  }
  function assistenzAntwort(st, karte, antwort) {
    const h=assistenzHinweis(st);
    if (!h || !karte || h.markt!==karte.markt || h.tag!==karte.tag || h.fid!==karte.fid || h.preis!==karte.preis) return false;
    const opt=h.optionen.find(x=>x.id===antwort);
    if (!opt || (antwort==="preis" && opt.preis!==karte.optionen?.find(x=>x.id==="preis")?.preis)) return false;
    const f=flugzeugVon(st.airlines[SPIELER],h.fid), ort=streckenName(f.linie.a,f.linie.b);
    if (karte.art!==h.art) return false;
    if (h.art==="flotte") {
      const gezeigt=karte.optionen.find(x=>x.id===antwort);
      if (!gezeigt || karte.typ!==f.typ || JSON.stringify(gezeigt.plan)!==JSON.stringify(opt.plan) || gezeigt.kosten!==opt.kosten) return false;
      if (antwort==="tausch") {
        if (!flugzeugTauschen(st,SPIELER,f.id,opt.typ).ok) return false;
        sitzaufteilungSetzen(st,SPIELER,f.id,opt.plan.sitze);
      } else if (antwort==="zusatz" && !linieAnlegen(st,SPIELER,opt.plan).ok) return false;
      f.assistenzZuletzt=tagVon(st);
      delete st.flottenKarte;
      st.letzterAssistenzHinweis=tagVon(st);
      assistenzNotieren(st,`${ort}: ${opt.text}. ${opt.kosten==null ? "" : "Einmaliger Nettopreis "+opt.kosten+"."}`.trim());
      return true;
    }
    let text=`${ort}: Ticketpreis bei ${h.preis} belassen.`;
    if (antwort==="preis") {
      if (!linienPreisSetzen(st,SPIELER,f.id,opt.preis)) return false;
      text=`${ort}: Ticketpreis auf deine Entscheidung von ${h.preis} auf ${opt.preis} geändert.`;
    } else if (antwort==="analyse") {
      if (!analyseStarten(st,SPIELER,{...f.linie,typ:f.typ,fid:f.id})) return false;
      text=`${ort}: Kabinenanalyse beauftragt. Dein Ticketpreis bleibt bei ${h.preis}.`;
    }
    if (h.art==="saison") {
      st.saisonPreisErledigt=h.tag;
      delete st.saisonPreisKarte;
    } else st.marktbeobachtung[h.markt].erledigt=true;
    st.letzterAssistenzHinweis=tagVon(st);
    assistenzNotieren(st,text);
    return true;
  }
  function empfehlungUebernehmen(st, aid, id, fid, feld) {
    const a = st.airlines[aid], plan = a.analysen?.[id]?.plan, f = flugzeugVon(a, fid);
    if (!plan || !f?.linie || f.typ !== plan.typ || (plan.fid && plan.fid !== fid)
      || paar(f.linie.a, f.linie.b) !== paar(plan.a, plan.b)) return false;
    if (feld !== "sitze") return false;
    const rat = analyseErgebnis(st, aid, id);
    if (!rat) return false;
    const vorher = sitzeVon(a,f);
    const ok = sitzaufteilungSetzen(st,aid,fid,rat.sitze);
    if (ok && aid===SPIELER) {
      const mix=x=>`${x.eco} Economy, ${x.business} Business, ${x.first} First`;
      assistenzNotieren(st,`${streckenName(f.linie.a,f.linie.b)}: Sitzmix von ${mix(vorher)} auf ${mix(rat.sitze)} übernommen.`);
    }
    return ok;
  }
  function analyseErgebnis(st, aid, id) {
    const job = st.airlines[aid].analysen?.[id];
    if (!job || tagVon(st) < job.fertig) return null;
    if (job.empfehlungspreis == null) {
      job.empfehlungspreis = ticketpreisEmpfehlung(st, aid, job.plan);
      delete job.ergebnis;
    }
    return job.ergebnis ||= linienEmpfehlung(st, aid, job.plan, job.empfehlungspreis);
  }
  function betriebsZeit(a, f, zeit) {
    if (!a.hq) return zeit;
    const intervall = [3,5,8,12][niveau(a, "wartung")], dauer = [8,6,4,3][niveau(a, "wartung")]/24;
    const alter = Math.max(0, zeit - ((f.gekauft || 1) - 1)), anzahl = Math.floor(alter/intervall);
    return zeit - Math.max(0, anzahl-1)*dauer - (anzahl ? Math.min(dauer, alter % intervall) : 0);
  }
  function wartung(st, aid, fid) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    if (!f) return null;
    const stufe = niveau(a, "wartung"), intervall = [3,5,8,12][stufe], dauer = [8,6,4,3][stufe];
    const alter = Math.max(0, st.zeit - ((f.gekauft || 1) - 1)), phase = alter % intervall;
    const inWartungBis = alter >= intervall && phase < dauer / 24 ? st.zeit + dauer/24 - phase : null;
    return { intervall, dauer, faelligInTagen: intervall - phase, inWartungBis };
  }

  const HQ_STUFEN = [
    { id: 1, name: "Büro", flotteMax: 10, preis: 0, unterhalt: 2000 },
    { id: 2, name: "Bürohaus", flotteMax: 20, preis: 1000000, unterhalt: 8000 },
    { id: 3, name: "Zentrale", flotteMax: 50, preis: 5000000, unterhalt: 25000 },
    { id: 4, name: "Konzernzentrale", flotteMax: 100, preis: 15000000, unterhalt: 60000 },
    { id: 5, name: "Campus", flotteMax: Infinity, preis: 40000000, unterhalt: 120000 },
  ];
  const heimatOrte = { ba: "london", af: "paris", lh: "frankfurt", kl: "amsterdam", ib: "madrid", tk: "istanbul",
    en: "muenchen", az: "rom", os: "wien", sk: "kopenhagen", ei: "dublin", tp: "lissabon", a3: "athen",
    u2: "london", lo: "warschau", ew: "berlin", ay: "stockholm" };
  // Je Flughafen hat höchstens eine Airline ihre Homebase, also gibt es dort nur einen eigenen Flugsteig (Florian, 2026-12-01).
  // Zur Wahl stehen Großflughäfen und Weltdrehkreuze (72 Orte für 26 Airlines). Die Rivalen sitzen fest: wer eine echte Heimat
  // hat, sitzt dort, die übrigen am größten freien Flughafen ihrer Region. Die echte Heimat der gewählten Airline bleibt dem
  // Spieler immer frei. vergeben: { stadt: Name des Rivalen } für die Startseite.
  const homebaseOrte = () => ALLE.filter(c => c.k >= 2);
  const namensSchluessel = name => String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
  function rivalenBasen(airline, spielerName, spielerBasis) {
    const eigeneHeimat = heimatOrte[airline?.kurz] || null;
    const belegt = new Set([spielerBasis, eigeneHeimat].filter(Boolean));
    const echteHeimaten = new Set(Object.values(heimatOrte));
    const spieler = namensSchluessel(spielerName || airline?.name);
    const name = R => namensSchluessel(R.name) === spieler ? R.ersatz : R.name;
    const out = {};
    for (const R of RIVALEN) {     // erst die mit echter Heimat
      const wunsch = name(R) === R.name ? R.heim || R.start || heimatOrte[AIRLINES.find(x => x.name === R.name)?.kurz] : null;
      if (wunsch && !belegt.has(wunsch)) { out[R.id] = wunsch; belegt.add(wunsch); }
    }
    for (const R of RIVALEN) {
      if (out[R.id]) continue;
      const frei = homebaseOrte().filter(c => !belegt.has(c.id)).sort((x, y) => (x.r !== R.r) - (y.r !== R.r) || echteHeimaten.has(x.id) - echteHeimaten.has(y.id) || y.k - x.k || y.g - x.g);
      out[R.id] = frei[0].id; belegt.add(frei[0].id);
    }
    return { basen: out, name };
  }
  function drehkreuzWahl(airlineIndex, spielerName) {
    const airline = typeof airlineIndex === "object" ? airlineIndex : AIRLINES[airlineIndex];
    const r = rivalenBasen(airline, spielerName, null);
    const vergeben = {};
    for (const R of RIVALEN) vergeben[r.basen[R.id]] = r.name(R);
    return { orte: homebaseOrte().map(c => c.id), vergeben, vorauswahl: heimatOrte[airline?.kurz] || "frankfurt" };
  }
  function eigenesDrehkreuz(st, stadt, aid) {
    return st.version === 6 ? st.airlines[aid]?.basis === stadt : flughafen(st, stadt).drehkreuz === aid;
  }
  function flottenGrenze(st, aid) {
    const a = st.airlines[aid];
    return { jetzt: a.flotte.length, max: HQ_STUFEN[a.hq - 1]?.flotteMax ?? Infinity, naechsteStufe: HQ_STUFEN[a.hq]?.id ?? null };
  }
  function flugsteig(st, aid) {
    const a = st.airlines[aid];
    return { stadt: a.basis, gates: a.gates, belegt: belegung(st, a.basis).gate.filter(x => x.aid === aid).length };
  }
  const gateKosten = a => STADT[a.basis]?.k === 3 ? 300000 : 150000;
  const gateUnterhalt = a => a.basis ? REGELN.miete.gate[STADT[a.basis].k] * 0.30 : 0;
  // Konservative Kaufentscheidung: Nur direkt vermiedene Kosten zählen. Zusätzliche Flüge
  // durch kürzere Wartung können bei einem gut gebuchten Netz weiteren Ertrag bringen.
  function betriebsAusbau(st, aid) {
    const a = st.airlines[aid];
    if (!a.hq || a.geld < 650000) return null;
    const linien = rechnung(st).linien;
    let beste = null;
    for (const id of ["wartung", "tanklager"]) {
      const n = niveau(a, id), stufen = ABTEILUNGEN[id].stufen, neu = stufen[n];
      if (!neu || a.hq < neu.abHq || a.geld - neu.preis < Math.max(350000, 3 * fixkosten(st, a))) continue;
      const kostenart = id === "wartung" ? "technik" : "kerosin";
      const kosten = a.flotte.reduce((sum, f) => sum + (linien[f.id]?.kosten[kostenart] || 0), 0);
      const rabatt = betriebsRabatt[id];
      const netto = kosten * (rabatt[n+1] - rabatt[n]) / (1 - rabatt[n])
        - (neu.unterhalt - (stufen[n-1]?.unterhalt || 0));
      const tage = netto > 0 ? neu.preis / netto : Infinity;
      if (tage <= 35 && (!beste || tage < beste.tage)) beste = { id, tage };
    }
    return beste;
  }
  function ausbauVorschau(st, aid, id) {
    const a = st.airlines[aid], jetzt = HQ_STUFEN[a.hq - 1], neu = HQ_STUFEN[a.hq];
    if (jetzt && ABTEILUNGEN[id]) {
      const stufe = niveau(a, id), neu = ABTEILUNGEN[id].stufen[stufe];
      if (!neu) return null;
      const kopie = klonen(st), air = kopie.airlines[aid];
      air.geld = Math.max(air.geld, neu.preis);
      const gewinnVorher = (rechnung(st).airlines[aid]?.gewinn || 0) - fixkosten(st, a);
      if (!abteilungKaufen(kopie, aid, id).ok) return { ...neu, grund: "hq", wirkung: [], gewinnVorher, gewinnNachher: null, tageBisBezahlt: null };
      const gewinnNachher = (rechnung(kopie).airlines[aid]?.gewinn || 0) - fixkosten(kopie, air);
      return { preis: neu.preis, unterhalt: neu.unterhalt - (ABTEILUNGEN[id].stufen[stufe-1]?.unterhalt || 0),
        wirkung: [{ text: neu.text, vorher: stufe, nachher: stufe+1 }], gewinnVorher, gewinnNachher,
        tageBisBezahlt: gewinnNachher > gewinnVorher ? neu.preis/(gewinnNachher-gewinnVorher) : null };
    }
    if (!jetzt || (id !== "gate" && (id !== "hq" || !neu))) return null;
    const gate = id === "gate";
    const unterhalt = gate ? gateUnterhalt(a) : neu.unterhalt - jetzt.unterhalt;
    const gewinnVorher = (rechnung(st).airlines[aid]?.gewinn || 0) - fixkosten(st, a);
    return { preis: gate ? gateKosten(a) : neu.preis, unterhalt, gewinnVorher, gewinnNachher: gewinnVorher - unterhalt,
      tageBisBezahlt: null, wirkung: [{ text: gate ? "Eigene Gates" : "Flugzeuge höchstens",
        vorher: gate ? a.gates : jetzt.flotteMax, nachher: gate ? a.gates + 1 : neu.flotteMax }] };
  }
  function ausbauen(st, aid, gate) {
    const a = st.airlines[aid], neu = HQ_STUFEN[a.hq];
    if (gate && a.kernprofil) return {ok:false,grund:"kernprofil"};
    if (!a.hq || a.weg || (gate && !a.basis) || (!gate && !neu)) return { ok: false, grund: "max" };
    const preis = gate ? gateKosten(a) : neu.preis;
    if (a.geld < preis) return { ok: false, grund: "geld" };
    a.geld -= preis;
    if (gate) a.gates++; else a.hq++;
    geaendert(st);
    melden(st, { art: "ausbau", aid, text: a.name + (gate ? " baut ein weiteres Gate." : " baut das Hauptquartier aus.") });
    return { ok: true };
  }
  const hqAusbauen = (st, aid) => ausbauen(st, aid, false);
  const gateAnbauen = (st, aid) => ausbauen(st, aid, true);

  // ---------- Drehkreuz ----------
  function drehkreuzPreis(st, aid, stadt) {
    const k = STADT[stadt].k;
    const schon = Object.values(st.flughaefen).filter((f) => f.drehkreuz === aid).length;
    // Das erste Drehkreuz kostet immer 2 Mio, egal wie groß der Flughafen ist (Florian, 2026-11-29). Jedes weitere kostet
    // nach Größe des Flughafens, mit einem kleinen Aufschlag je weiterem (Florian, 2026-11-30, vorher jedes Mal doppelt).
    if (!schon) return REGELN.drehkreuzErstes;
    return Math.round(REGELN.drehkreuzPreis[k] * (1 + REGELN.drehkreuzAufschlag * (schon - 1)) / 100000) * 100000;
  }
  const linienAm = (st, aid, stadt) => st.airlines[aid].flotte.filter((f) => f.linie && (f.linie.a === stadt || f.linie.b === stadt)).length;
  function drehkreuzMoeglich(st, aid, stadt) {
    if (st.version === 6) return eigenesDrehkreuz(st, stadt, aid) ? "deins" : "vergeben";
    if (STADT[stadt].k < 2) return "klein";
    const f = flughafen(st, stadt);
    if (f.drehkreuz) return f.drehkreuz === aid ? "deins" : "vergeben";
    if (linienAm(st, aid, stadt) < REGELN.drehkreuzLinien) return "linien";
    if (st.airlines[aid].geld < drehkreuzPreis(st, aid, stadt)) return "geld";
    return null;
  }
  function drehkreuzKaufen(st, aid, stadt) {
    const g = drehkreuzMoeglich(st, aid, stadt);
    if (g) return { ok: false, grund: g };
    const a = st.airlines[aid];
    a.geld -= drehkreuzPreis(st, aid, stadt);
    flughafen(st, stadt).drehkreuz = aid;
    geaendert(st);
    melden(st, { art: "drehkreuz", aid, stadt, text: `${a.name} macht ${STADT[stadt].name} zum Drehkreuz.` });
    return { ok: true };
  }
  const drehkreuzeVon = (st, aid) => st.version === 6 ? (st.airlines[aid]?.basis && !st.airlines[aid].weg ? [st.airlines[aid].basis] : []) : Object.keys(st.flughaefen).filter((s) => st.flughaefen[s].drehkreuz === aid);

  // ---------- Chancen: leise Hinweise in den ersten Wochen ----------
  // Hat der Spieler drei Tage nichts an Linien, Flugzeugen, Preisen oder Plätzen getan und gibt es wirklich etwas Lohnendes,
  // das er aus der Kasse bezahlen kann, nennt das Spiel den Grund (nicht die fertige Lösung). Aktien und Kredite zählen
  // nicht als Handlung. Derselbe Hinweis kommt erst wieder, wenn sich die Lage geändert hat.
  const mitTat = (f) => function (st, aid) {
    const r = f.apply(this, arguments);
    if (aid === SPIELER && (r === true || (r && r.ok !== false))) st.tatTag = tagVon(st);
    return r;
  };
  function chance(st) {
    const R = REGELN, tag = tagVon(st), p = st.airlines[SPIELER];
    if (!R.chancen || tag > R.chancenBis || st.ende || p.geld < 0) return null;
    const linien = p.flotte.filter((f) => f.linie);
    if (!linien.length) return null;
    const c = st.chancen || (st.chancen = { tag: 0, alt: {} });
    if (tag - (st.tatTag || 1) < R.chancenNach || (c.tag && tag - c.tag < R.chancenNach)) return null;
    const rg = rechnung(st);
    const neu = (x) => (c.alt[x.key] === x.sig ? null : x);
    const sn = (s) => STADT[s].name;
    // 1. Ein anderer Preis, der spürbar mehr bringt.
    let best = null;
    for (const f of linien) {
      const e = rg.linien[f.id];
      if (!e || tag - (f.seit || 0) < 2) continue;
      const jetzt = f.linie.stufe || "normal";
      for (const stufe of Object.keys(STUFEN)) {
        if (stufe === jetzt) continue;
        const d = wirkung(st, SPIELER, { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id, kabine: f.kabine, pa: f.linie.pa, pb: f.linie.pb, stufe }).delta;
        if (d > 2500 && (!best || d > best.d)) best = { d, f, e, stufe, hoch: STUFEN[stufe].preis > STUFEN[jetzt].preis };
      }
    }
    if (best) {
      const s = sn(best.f.linie.a) + "–" + sn(best.f.linie.b);
      const text = best.hoch
        ? (best.e.auslastung > 0.9 ? "Deine Flüge " + s + " sind fast immer voll. Ein höherer Preis könnte sich dort lohnen." : "Auf " + s + " zahlen viele Gäste auch mehr. Ein höherer Preis könnte sich lohnen.")
        : "Auf " + s + " bleiben viele Plätze leer. Ein günstigerer Preis könnte sie füllen.";
      const x = neu({ art: "preis", key: "preis|" + best.f.id, sig: best.stufe, text, fid: best.f.id, stufe: best.stufe });
      if (x) return x;
    }
    // 2. Gate statt Vorfeld oder umgekehrt.
    best = null;
    for (const f of linien) {
      if (!rg.linien[f.id] || tag - (f.seit || 0) < 2) continue;
      for (const [seite, stadt] of [["pa", f.linie.a], ["pb", f.linie.b]]) {
        const art = f.linie[seite] === "gate" ? "vorfeld" : "gate";
        if (frei(st, stadt, art, SPIELER) < 1) continue;
        const plan = { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id, kabine: f.kabine, pa: f.linie.pa, pb: f.linie.pb, stufe: f.linie.stufe || "normal" };
        plan[seite] = art;
        const d = wirkung(st, SPIELER, plan).delta;
        if (d > 2000 && (!best || d > best.d)) best = { d, f, stadt, art };
      }
    }
    if (best) {
      const text = best.art === "gate"
        ? "In " + sn(best.stadt) + " steht dein Flugzeug auf dem Vorfeld lange am Boden. Am Gate ginge es schneller."
        : "In " + sn(best.stadt) + " zahlst du viel Miete für das Gate. Das Vorfeld ist dort billiger.";
      const x = neu({ art: "platz", key: "platz|" + best.f.id + "|" + best.stadt, sig: best.art, text, fid: best.f.id, stadt: best.stadt, platz: best.art });
      if (x) return x;
    }
    // 3. Ein Drehkreuz, das bezahlbar ist und sich in etwa 100 Tagen bezahlt.
    const eigene = [...new Set(linien.flatMap((f) => [f.linie.a, f.linie.b]))];
    for (const s of eigene) {
      if (drehkreuzMoeglich(st, SPIELER, s)) continue;
      const preis = drehkreuzPreis(st, SPIELER, s);
      if (preis > p.geld - 50000 || kiDrehkreuzNutzen(st, SPIELER, s) * 100 < preis) continue;
      const x = neu({ art: "drehkreuz", key: "drehkreuz", sig: s, stadt: s, text: "In " + sn(s) + " hast du schon " + linienAm(st, SPIELER, s) + " Linien. Als Drehkreuz könnten dort Gäste umsteigen." });
      if (x) return x;
    }
    // 4. Eine neue Linie mit einem Flugzeug, das die Kasse hergibt: erst grob alle Ziele, dann die besten genau.
    const budget = p.geld - 50000;
    const typen = Object.keys(TYPEN).filter((t) => TYPEN[t].preis <= budget);
    if (!typen.length || c.alt.linie === p.flotte.length) return null;
    const platz = (s) => (frei(st, s, "vorfeld", SPIELER) ? "vorfeld" : frei(st, s, "gate", SPIELER) ? "gate" : null);
    const kand = [];
    for (const von of eigene) {
      const pa = platz(von);
      if (!pa) continue;
      for (const z of ALLE) {
        const nach = z.id;
        if (nach === von || entfernung(von, nach) < 250) continue;
        const pb = platz(nach);
        if (!pb) continue;
        for (const typ of typen) {
          if (!kannStrecke(typ, von, nach)) continue;
          const w = schnell(st, SPIELER, von, nach, typ, pa, pb);
          if (w > 0) kand.push({ von, nach, rang: w / TYPEN[typ].preis });
        }
      }
    }
    kand.sort((x, y) => y.rang - x.rang);
    const gesehen = new Set();
    for (const k of kand) {
      const pr = paar(k.von, k.nach);
      if (gesehen.has(pr)) continue;
      gesehen.add(pr);
      if (gesehen.size > 5) break;
      const r = rat(st, SPIELER, k.von, k.nach, null);
      if (!r || r.plan.fid || TYPEN[r.plan.typ].preis > budget) continue;
      if (r.netz > 2000 && r.netz / TYPEN[r.plan.typ].preis > 1 / 110) {
        const leer = !(rg.angebote[pr] || []).length;
        return { art: "linie", key: "linie", sig: p.flotte.length, stadt: k.von, a: k.von, b: k.nach,
          text: "Dein Geld reicht für ein weiteres Flugzeug. Ab " + sn(k.von) + " gibt es Ziele mit vielen Reisenden" + (leer ? ", die noch niemand anfliegt." : ".") };
      }
    }
    return null;
  }
  function chanceGezeigt(st, c) {
    const m = st.chancen || (st.chancen = { tag: 0, alt: {} });
    m.tag = tagVon(st);
    m.alt[c.key] = c.sig;
  }


  // ---------- Firmenwert, Aktien, Übernahme ----------
  function firmenwert(st, aid, mindestwert=REGELN.mindestWert) {
    const a = st.airlines[aid];
    if (a.weg) return 0;
    let w = a.geld - a.kredit;
    if (a.hq) {
      w += HQ_STUFEN.slice(0,a.hq).reduce((summe,stufe) => summe + stufe.preis,0);
      w += a.gates * gateKosten(a);
      for (const [id,stufe] of Object.entries(a.abteilungen || {})) w += ABTEILUNGEN[id].stufen.slice(0,stufe).reduce((summe,stufe) => summe + stufe.preis,0);
    }
    for (const f of a.flotte) w += verkaufWert(f);
    if (!a.hq) for (const s of drehkreuzeVon(st, aid)) w += REGELN.drehkreuzPreis[STADT[s].k] * 0.25;
    const v = a.verlauf.slice(-7);
    const schnitt = v.length ? v.reduce((x, y) => x + y.gewinn, 0) / v.length : 0;
    w += REGELN.gewinnWert * Math.max(0, schnitt);
    for (const [ziel, pct] of Object.entries(a.anteile || {})) if (st.airlines[ziel] && !st.airlines[ziel].weg) w += kurs(st, ziel) * pct;
    return Math.max(mindestwert, w);
  }
  // Wem gehört eine Airline? halter: { aid oder "boerse": Prozent }. Jede Airline ist eine Aktiengesellschaft.
  const aktie = (st, aid) => st.aktien[aid];
  const kurs = (st, aid) => st.aktien[aid] ? st.aktien[aid].kurs : 0;        // Preis für 1 % der Anteile
  const anteil = (st, besitzer, ziel) => (st.aktien[ziel] && st.aktien[ziel].halter[besitzer]) || 0;
  const r2 = (x) => Math.round(x * 100) / 100;
  // Was kosten x % (große Käufe treiben den Preis)?
  // Jeder gekaufte Anteil hebt den Kurs ein wenig, jeder verkaufte senkt ihn genauso. Gerechnet wird stufenlos, damit es
  // egal ist, ob man in einem Stück oder in vielen kleinen kauft: Hin und zurück kostet immer nur die Gebühr, nie bringt es Geld.
  const kursNach = (pct) => Math.exp(pct * REGELN.kursDruck);
  const boersenGebuehr = (st,aid) => REGELN.boersenGebuehr*(st.version===6 && niveau(st.airlines[aid],"finanzen")>=2 ? 0.5 : 1);
  const kaufPreis = (st, ziel, pct, aid=SPIELER) => kurs(st, ziel) * (kursNach(pct) - 1) / REGELN.kursDruck * (1 + boersenGebuehr(st,aid));
  const verkaufErloes = (st, ziel, pct, aid=SPIELER) => kurs(st, ziel) * (1 - kursNach(-pct)) / REGELN.kursDruck * (1 - boersenGebuehr(st,aid));
  function halterSetzen(st, ziel, wer, delta) {
    const h = st.aktien[ziel].halter;
    h[wer] = r2((h[wer] || 0) + delta);
    if (h[wer] <= 0.001) delete h[wer];
    // Spiegel bei der Airline selbst (für den Firmenwert).
    if (wer !== "boerse" && wer !== ziel && st.airlines[wer]) {
      const a = st.airlines[wer];
      a.anteile = a.anteile || {};
      a.anteile[ziel] = r2((a.anteile[ziel] || 0) + delta);
      if (a.anteile[ziel] <= 0.001) delete a.anteile[ziel];
    }
  }
  // Kaufen: zuerst von der Börse. Ist sie leer, macht man den anderen Aktionären ein Angebot (Florian, 2026-11-29):
  // Sie geben ab, aber nur mit Aufschlag auf den Kurs. Wer viel hält, will die Airline selbst und verlangt mehr, die
  // Airline gibt eigene Anteile nur ungern her. Dem Spieler nimmt niemand Anteile ab, die er nicht selbst verkauft.
  function abgabeAufschlag(st, wer, ziel, kaeufer) {
    if (kaeufer === ziel) return REGELN.rueckkaufAufschlag;
    if (wer === ziel) return REGELN.angebotEigen;
    return anteil(st, wer, ziel) >= REGELN.angebotGrossAb ? REGELN.angebotGross : REGELN.rueckkaufAufschlag;
  }
  // Ein freiwilliges Gründerangebot gilt nur für den Erwerb der Kontrolle.
  // Der Erlös gehört den verkaufenden Gründern und fließt nicht als Kasse an den Käufer zurück.
  function verkaufsbereitschaftSetzen(st,aid,offen) {
    const a=st.airlines[aid];
    if (st.version!==6 || !a || a.weg || typeof offen!=="boolean") return false;
    a.verkaufsbereit=offen;
    geaendert(st);
    return true;
  }
  function integrationTage(kaeufer,ziel) {
    // Grundaufwand für die Zusammenführung, danach zählt die relative Flottengröße.
    return 21+Math.round(49*ziel.flotte.length/Math.max(1,kaeufer.flotte.length+ziel.flotte.length));
  }
  const inIntegration=(st,a)=>st.version===6 && tagVon(st)<(a.integrationBis || 0);
  function gruenderPaket(st,kaeufer,ziel) {
    if (st.version!==6 || kaeufer===ziel || !st.airlines[ziel].verkaufsbereit ||
        niveau(st.airlines[kaeufer],"finanzen")<3) return 0;
    const fehlt=r2(REGELN.mehrheit-anteil(st,kaeufer,ziel)-anteil(st,"boerse",ziel));
    return fehlt>0 && anteil(st,ziel,ziel)>=fehlt ? fehlt : 0;
  }
  // Wer außer der Börse abgibt: [{ wer, pct, aufschlag }], die Günstigsten zuerst.
  function aktienQuellen(st, kaeufer, ziel) {
    const h = st.aktien[ziel].halter;
    // An der Airline des Spielers kaufen Rivalen nur über die Börse: Sonst könnten sie sich seine Anteile gegenseitig zuschieben.
    if (st.version === 6) return [];
    if (ziel === SPIELER && kaeufer !== SPIELER) return [];
    return Object.entries(h).filter(([w]) => w !== "boerse" && w !== kaeufer && w !== SPIELER && st.airlines[w] && !st.airlines[w].weg)
      .map(([w, p]) => ({ wer: w, pct: p, aufschlag: abgabeAufschlag(st, w, ziel, kaeufer) })).sort((x, y) => x.aufschlag - y.aufschlag || y.pct - x.pct);
  }
  // Aktien kaufen darf nur, wer ein Drehkreuz hat. Das gilt für alle. Solange der Spieler keins hat und sich also nicht
  // wehren kann, kaufen Rivalen auch seine Anteile nicht.
  function boerseOffen(st, aid) {
    if (st.version === 6) return niveau(st.airlines[aid], "finanzen") > 0;
    if (!REGELN.boerseAbDrehkreuz) return true;
    for (const f of Object.values(st.flughaefen)) if (f.drehkreuz === aid) return true;
    // Alte Spielstände: Wer schon Anteile hält oder wessen Anteile schon ein anderer hält, bleibt an der Börse.
    if (Object.keys(st.aktien[aid].halter).some((w) => w !== aid && w !== "boerse" && st.aktien[aid].halter[w] > 0)) return true;
    return st.reihenfolge.some((z) => z !== aid && st.aktien[z] && (st.aktien[z].halter[aid] || 0) > 0);
  }
  const boerseZu = (st, kaeufer, ziel) => !boerseOffen(st, kaeufer) || (st.version !== 6 && ziel === SPIELER && kaeufer !== SPIELER && !boerseOffen(st, SPIELER));
  function aktienKaufbar(st, kaeufer, ziel) {
    if (boerseZu(st, kaeufer, ziel)) return 0;
    return r2((st.aktien[ziel].halter.boerse || 0) + gruenderPaket(st,kaeufer,ziel) + aktienQuellen(st, kaeufer, ziel).reduce((x, q) => x + q.pct, 0));
  }
  // Was kosten pct Prozent, und von wem kommen sie? { kosten, vonBoerse, teile: [{ wer, pct, aufschlag, preis }] }
  function kaufKosten(st, kaeufer, ziel, pct) {
    const vonBoerse = Math.max(0, Math.min(pct, st.aktien[ziel].halter.boerse || 0));
    let kosten = kaufPreis(st, ziel, vonBoerse, kaeufer), rest = r2(pct - vonBoerse);
    const teile = [];
    for (const q of aktienQuellen(st, kaeufer, ziel)) {
      if (rest <= 0) break;
      const n = Math.min(rest, q.pct), preis = kurs(st, ziel) * n * (1 + q.aufschlag);
      teile.push({ wer: q.wer, pct: n, aufschlag: q.aufschlag, preis });
      kosten += preis; rest = r2(rest - n);
    }
    let gruender=0;
    if (rest>0 && anteil(st,kaeufer,ziel)+pct>=REGELN.mehrheit) {
      gruender=Math.min(rest,gruenderPaket(st,kaeufer,ziel));
      if (gruender) {
        const jeProzent=Math.max(kurs(st,ziel)*kursNach(vonBoerse),firmenwert(st,ziel)/100);
        kosten+=gruender*jeProzent*1.35;
        rest=r2(rest-gruender);
      }
    }
    const integration=st.version===6 && kaeufer!==ziel && anteil(st,kaeufer,ziel)+pct-rest>=REGELN.mehrheit
      ? st.airlines[ziel].flotte.reduce((sum,f)=>sum+Math.round(verkaufWert(f)*0.05),0) : 0;
    kosten+=integration;
    return { kosten, vonBoerse, gruender, integration, teile, pct: r2(pct - Math.max(0, rest)) };
  }
  function aktienKaufen(st, kaeufer, ziel, pct) {
    if (boerseZu(st, kaeufer, ziel)) return { ok: false, grund: "drehkreuz" };
    pct = r2(Math.min(pct, aktienKaufbar(st, kaeufer, ziel)));
    if (kaeufer!==ziel && anteil(st,kaeufer,ziel)+pct>=REGELN.mehrheit && inIntegration(st,st.airlines[kaeufer]))
      return {ok:false,grund:"integration",bis:st.airlines[kaeufer].integrationBis};
    if (!Number.isFinite(pct)) return { ok:false, grund:"keine" };
    if (st.version === 6 && ziel !== kaeufer && anteil(st,kaeufer,ziel) + pct >= REGELN.mehrheit && niveau(st.airlines[kaeufer], "finanzen") < 3) return { ok:false, grund:"finanzen" };
    if (pct <= 0 || st.airlines[ziel].weg) return { ok: false, grund: "keine" };
    const k = st.airlines[kaeufer], r = kaufKosten(st, kaeufer, ziel, pct);
    if (r.pct<pct) return {ok:false,grund:"mehrheitspaket"};
    if (k.geld < r.kosten) return { ok: false, grund: "geld", kosten: r.kosten };
    k.geld -= r.kosten;
    if (r.gruender) halterSetzen(st,ziel,ziel,-r.gruender);
    if (r.vonBoerse > 0) halterSetzen(st, ziel, "boerse", -r.vonBoerse);
    for (const t of r.teile) { halterSetzen(st, ziel, t.wer, -t.pct); st.airlines[t.wer].geld += t.preis; }
    halterSetzen(st, ziel, kaeufer, r.pct);
    st.aktien[ziel].kurs *= kursNach(r.vonBoerse);
    geaendert(st);
    uebernahmePruefen(st, ziel);
    return { ok: true, kosten: r.kosten, pct: r.pct, teile: r.teile };
  }
  function aktienVerkaufen(st, verkaeufer, ziel, pct) {
    if (st.version === 6 && !boerseOffen(st, verkaeufer)) return { ok: false, grund: "finanzen" };
    pct = r2(Math.min(pct, anteil(st, verkaeufer, ziel)));
    if (!Number.isFinite(pct) || pct <= 0) return { ok: false };
    const erloes = verkaufErloes(st, ziel, pct, verkaeufer);
    st.airlines[verkaeufer].geld += erloes;
    halterSetzen(st, ziel, verkaeufer, -pct);
    halterSetzen(st, ziel, "boerse", pct);
    st.aktien[ziel].kurs *= kursNach(-pct);
    geaendert(st);
    return { ok: true, erloes, pct };
  }
  // Ab 51 % gehört einem die Airline: Flugzeuge, Linien, Plätze, Drehkreuze, Geld und Schulden.
  function uebernahmeVorschau(st, kaeufer, ziel, kauf = 0) {
    if (!st.aktien[kaeufer] || !st.aktien[ziel] || kaeufer === ziel || st.airlines[ziel].weg) return null;
    const anzahl = Math.max(0, Math.min(kauf, st.aktien[ziel].halter.boerse || 0));
    const paket=kauf>0 ? kaufKosten(st,kaeufer,ziel,kauf) : null;
    const gruender=paket?.gruender || 0;
    const nachKauf = anteil(st, kaeufer, ziel) + anzahl + gruender;
    if (nachKauf < REGELN.mehrheit) return null;
    const restwert = kurs(st, ziel) * kursNach(anzahl) * Math.max(0, 100 - nachKauf);
    const altwert = kurs(st, kaeufer) * 100;
    const neuAnteil = restwert / (altwert + restwert);
    const halter = {};
    for (const [wer, pct] of Object.entries(st.aktien[kaeufer].halter)) {
      // Vom Ziel gehaltene Käuferaktien gehen als eigene Aktien an den Käufer.
      const id = wer === ziel ? kaeufer : wer;
      halter[id] = (halter[id] || 0) + pct * (1 - neuAnteil);
    }
    for (const [wer, pct] of Object.entries(st.aktien[ziel].halter)) {
      if (wer === kaeufer) continue;
      const rest = pct - (wer === "boerse" ? anzahl : wer===ziel ? gruender : 0);
      if (rest <= 0) continue;
      const id = wer === ziel ? "gruender-" + ziel : wer;
      halter[id] = (halter[id] || 0) + 100 * neuAnteil * rest / (100 - nachKauf);
    }
    return { restwert, integrationTage:st.version===6 ? integrationTage(st.airlines[kaeufer],st.airlines[ziel]) : 0,
      gesperrtBis:inIntegration(st,st.airlines[kaeufer]) ? st.airlines[kaeufer].integrationBis : null, kosten:paket?.kosten || 0, integration:paket?.integration || 0, verduennung: 100 * neuAnteil, eigenerAnteil: halter[kaeufer] || 0, halter };
  }
  function aktienTauschen(st, kaeufer, ziel) {
    const v = uebernahmeVorschau(st, kaeufer, ziel);
    const k = st.airlines[kaeufer], z = st.airlines[ziel];
    st.aktien[kaeufer].halter = v.halter;
    for (const [wer, pct] of Object.entries(v.halter)) {
      if (wer !== kaeufer && st.airlines[wer]) st.airlines[wer].anteile[kaeufer] = pct;
    }
    for (const a of Object.values(st.airlines)) delete a.anteile[ziel];
    delete z.anteile[kaeufer];
    st.aktien[ziel].halter = {};
    k.geld += z.geld;
    k.kredit += z.kredit;
    z.geld = 0;
    z.kredit = 0;
  }
  function uebernahmePruefen(st, ziel) {
    const h = st.aktien[ziel].halter;
    for (const [wer, p] of Object.entries(h)) {
      if (wer === "boerse" || wer === ziel || p < REGELN.mehrheit) continue;
      if (st.version === 6 && (!st.airlines[wer] || st.airlines[wer].weg || inIntegration(st,st.airlines[wer]) || niveau(st.airlines[wer],"finanzen") < 3)) continue;
      if (ziel === SPIELER) { if (st.version === 6) uebernehmen(st, wer, ziel); st.ende = { grund: "uebernommen", von: wer, tag: tagVon(st) }; melden(st, { art: "ende", text: `${st.airlines[wer].name} hat die Mehrheit an deiner Airline.` }); return true; }
      uebernehmen(st, wer, ziel);
      return true;
    }
    return false;
  }
  function uebernehmen(st, kaeufer, ziel) {
    const k = st.airlines[kaeufer], z = st.airlines[ziel];
    if (st.version===6) k.integrationBis=tagVon(st)+integrationTage(k,z);
    if (st.lizenzspiel && k.basis && k.basis === z.basis) k.gates += belegung(st,k.basis).gate.filter(x => x.aid === ziel).length;
    if (k.hq && z.basis && k.basis !== z.basis) {
      const fh = flughafen(st,z.basis);
      const belegt = belegung(st,z.basis).gate.filter(x => x.aid === ziel).length;
      fh.uebernommeneGates = (fh.uebernommeneGates || 0) + belegt;
    }
    for (const f of z.flotte) {
      if (k.hq && f.linie?.sitze) {
        const km = entfernung(f.linie.a,f.linie.b);
        const mix = f.linie.sitze;
        if (!sitzeErlaubt(k,f.typ,km,mix)) f.linie.sitze = sitzPlan(f.typ,km,
          niveau(k,"business") ? mix.business : 0, niveau(k,"first") ? mix.first : 0);
      }
      if (st.lizenzspiel && f.linie && !lizenzErlaubt(k,f.linie.a,f.linie.b,f.typ)) f.linie = null;
      f.id = kaeufer + "f" + k.naechste++; k.flotte.push(f); }
    z.flotte = [];
    if (!k.hq) for (const s of drehkreuzeVon(st, ziel)) st.flughaefen[s].drehkreuz = drehkreuzeVon(st, kaeufer).includes(s) ? kaeufer : kaeufer;
    for (const fh of Object.values(st.flughaefen)) for (const r of fh.reserviert) if (r.aid === ziel) r.aid = kaeufer;
    // Die anderen Anteilseigner bekommen ihren Anteil aus der Kasse der übernommenen Airline (soweit sie reicht).
    // Die Kasse wird geteilt: Jeder Anteilseigner bekommt seinen Teil, der Käufer also nur seinen (Flugzeuge und Linien ganz).
    if (st.version === 6) aktienTauschen(st, kaeufer, ziel);
    else {
    const kasse = Math.max(0, z.geld - z.kredit);
    for (const [wer, p] of Object.entries(st.aktien[ziel].halter)) {
      if (wer === "boerse" || wer === ziel || !st.airlines[wer]) continue;
      st.airlines[wer].geld += kasse * p / 100;
      if (wer !== kaeufer && st.airlines[wer].anteile) delete st.airlines[wer].anteile[ziel];
    }
    k.kredit += Math.max(0, z.kredit - Math.max(0, z.geld));
    if (k.anteile) delete k.anteile[ziel];
    }
    // Anteile, die die übernommene Airline an anderen hielt, gehen mit.
    for (const [x, p] of Object.entries(z.anteile || {})) {
      if (!st.aktien[x]) continue;
      const hx = st.aktien[x].halter;
      delete hx[ziel];
      if (x === kaeufer) { hx[kaeufer] = r2((hx[kaeufer] || 0) + p); continue; }
      hx[kaeufer] = r2((hx[kaeufer] || 0) + p);
      k.anteile = k.anteile || {};
      k.anteile[x] = r2((k.anteile[x] || 0) + p);
    }
    z.anteile = {};
    z.weg = { grund: "uebernommen", von: kaeufer, tag: tagVon(st) };
    k.uebernahmen = (k.uebernahmen || 0) + 1;
    geaendert(st);
    melden(st, { art: "uebernahme", aid: kaeufer, ziel, text: `${k.name} übernimmt ${z.name}.` });
    if (k.anteile) for (const x of Object.keys(k.anteile)) if (st.aktien[x]) uebernahmePruefen(st, x);
  }
  // Dividende: jede Woche ein Teil vom Wochengewinn an alle Anteilseigner. Bei Verlust gibt es nichts.
  function dividende(st, aid, wochenGewinn) {
    if (wochenGewinn <= 0) return 0;
    const a = st.airlines[aid];
    const D = wochenGewinn * REGELN.dividende;
    let raus = 0;
    for (const [wer, p] of Object.entries(st.aktien[aid].halter)) {
      // Deine eigenen Anteile bleiben in deiner Airline. Bei Rivalen nehmen die Gründer ihre Dividende mit.
      if (wer === aid && (st.version === 6 || aid === SPIELER)) continue;
      const betrag = D * p / 100;
      raus += betrag;
      if (wer !== "boerse" && st.airlines[wer] && !st.airlines[wer].weg) { st.airlines[wer].geld += betrag; st.airlines[wer].dividenden = (st.airlines[wer].dividenden || 0) + betrag; }
    }
    a.geld -= raus;
    a.letzteDividende = raus;
    return raus;
  }
  // Rivalen mit übervoller Kasse schütten sie aus, und zwar wie jede Dividende an alle Anteilseigner nach ihrem Anteil.
  // Früher verschwand das Geld in einer Rücklage, von der kein Aktionär etwas hatte: Das galt nur für Rivalen und passte
  // nicht zum Firmenwert. (Alte Spielstände: a.ruecklage bleibt stehen, es ist schon ausgezahltes Geld der Gründer.)
  function sonderDividende(st, aid, betrag) {
    const a = st.airlines[aid];
    for (const [wer, p] of Object.entries(st.aktien[aid].halter)) {
      const teil = betrag * p / 100;
      if (wer !== aid && wer !== "boerse" && st.airlines[wer] && !st.airlines[wer].weg) { st.airlines[wer].geld += teil; st.airlines[wer].dividenden = (st.airlines[wer].dividenden || 0) + teil; }
    }
    if (st.version === 6) betrag *= 1 - anteil(st,aid,aid)/100;
    a.geld -= betrag;
    a.ausgeschuettet = Math.round((a.ausgeschuettet || 0) + betrag);
    return betrag;
  }
  function kurseTag(st) {
    for (const aid of st.reihenfolge) {
      const A = st.aktien[aid], a = st.airlines[aid];
      if (a.weg) { A.kurs = 0; A.verlauf.push(0); if (A.verlauf.length > REGELN.kursTage) A.verlauf.shift(); continue; }
      const fundamental = firmenwert(st, aid) / 100;
      const rauschen = 1 + (zufall(st) - 0.5) * 0.04;
      A.kurs = Math.max(500, (A.kurs * 0.88 + fundamental * 0.12) * rauschen);
      A.verlauf.push(Math.round(A.kurs));
      if (A.verlauf.length > REGELN.kursTage) A.verlauf.shift();
    }
  }
  // Kursänderung in Prozent über die letzten n Tage.
  function kursTrend(st, aid, n) {
    const v = st.aktien[aid].verlauf;
    if (v.length < 2) return 0;
    const alt = v[Math.max(0, v.length - 1 - (n || 30))];
    return alt > 0 ? (v[v.length - 1] - alt) / alt * 100 : 0;
  }

  // ---------- Kredit ----------
  const kreditRahmen = (st, aid) => Math.max(REGELN.kreditMin, runde(firmenwert(st, aid) * REGELN.kreditAnteil, REGELN.kreditSchritt));
  function kreditKostenTag(st,aid,schuld=st.airlines[aid].kredit,rahmen) {
    if (schuld<=0) return 0;
    const basis=REGELN.kreditZins*(niveau(st.airlines[aid],"finanzen")>=2 ? 0.75 : 1);
    if (st.version!==6) return schuld*basis;
    const auslastung=Math.min(1.5,schuld/(rahmen ?? kreditRahmen(st,aid)));
    return schuld*basis*(0.8+0.9*auslastung);
  }
  // Vergleich bei gleicher Nettoauszahlung. Zinsen und externe Dividenden
  // belasten die Kasse, einbehaltene Gewinne gehören anteilig den neuen Eigentümern.
  function finanzierungsVergleich(st,aid,betrag,tage=56,eigenMinimum=0) {
    const a=st.airlines[aid];
    if (st.version!==6 || !a || a.weg || !Number.isFinite(betrag) || betrag<=0 ||
        !Number.isInteger(tage) || tage<1 || !Number.isFinite(eigenMinimum) || eigenMinimum<0 || eigenMinimum>100) return null;
    const rahmen=kreditRahmen(st,aid), frei=Math.max(0,rahmen-a.kredit), wert=firmenwert(st,aid,-Infinity);
    const eigen=anteil(st,aid,aid), maxAktien=boerseOffen(st,aid) ? Math.max(0,eigen-eigenMinimum) : 0;
    const maxErloes=verkaufErloes(st,aid,maxAktien,aid), gewinn=wochenSchnitt(a);
    const kursNetto=kurs(st,aid)*(1-boersenGebuehr(st,aid)), vorher=kreditKostenTag(st,aid,a.kredit,rahmen);
    const varianten=[];
    for (const kredit of new Set([0,betrag/4,betrag/2,betrag*0.75,betrag,Math.min(frei,betrag),Math.max(0,betrag-maxErloes)])) {
      const rest=betrag-kredit;
      if (kredit>frei+1e-6 || rest>maxErloes+1e-6) continue;
      const pct=rest<=1e-6 ? 0 : Math.ceil(-Math.log1p(-rest*REGELN.kursDruck/kursNetto)/REGELN.kursDruck*100-1e-8)/100;
      if (pct>maxAktien+1e-8) continue;
      const erloes=verkaufErloes(st,aid,pct,aid);
      const rahmenNach=Math.max(REGELN.kreditMin,runde((wert+erloes)*REGELN.kreditAnteil,REGELN.kreditSchritt));
      const zinsGesamtTag=kreditKostenTag(st,aid,a.kredit+kredit,rahmenNach);
      const zinsTag=zinsGesamtTag-vorher;
      const anteilGewinn=Math.max(0,gewinn-zinsTag)*tage*pct/100;
      const dividenden=anteilGewinn*REGELN.dividende;
      const abschlag=pct*kurs(st,aid)-erloes;
      const kosten=zinsTag*tage+abschlag+anteilGewinn;
      varianten.push({art:pct && kredit>1e-6 ? "mischung" : pct ? "anteile" : "kredit",
        kredit,aktien:pct,erloes,zinsTag,dividenden,abschlag,anteilGewinn,kosten,eigenDanach:eigen-pct,
        restschuld:a.kredit+kredit,freierRahmen:Math.max(0,rahmenNach-a.kredit-kredit),
        zinsGesamtTag,zinsdeckung:zinsGesamtTag>0 ? (gewinn+vorher)/zinsGesamtTag : null,
        zahlungen:zinsTag*tage+dividenden,mehrheitVerloren:eigen>=51 && eigen-pct<51});
    }
    const sicher=v=>Number(v.mehrheitVerloren);
    const empfehlung=varianten.slice().sort((x,y)=>sicher(x)-sicher(y) || x.kosten-y.kosten)[0] || null;
    return {betrag,tage,gewinnTag:gewinn,varianten,empfehlung};
  }
  function kiFinanzieren(st,aid,bedarf,eigenMinimum) {
    const w=finanzierungsVergleich(st,aid,bedarf,56,eigenMinimum)?.empfehlung;
    if (!w) return false;
    if (w.kredit>0 && !kreditAufnehmen(st,aid,w.kredit)) return false;
    if (w.aktien>0) return aktienVerkaufen(st,aid,aid,w.aktien).ok;
    return true;
  }
  function kreditAufnehmen(st, aid, betrag) {
    const a = st.airlines[aid];
    const b = Math.min(betrag, kreditRahmen(st, aid) - a.kredit);
    if (!Number.isFinite(b) || b <= 0) return false;
    a.kredit += b; a.geld += b;
    geaendert(st);
    return true;
  }
  function tilgen(st, aid, betrag) {
    const a = st.airlines[aid];
    const b = Math.min(betrag, a.kredit, Math.max(0, a.geld));
    if (!Number.isFinite(b) || b <= 0) return false;
    a.kredit -= b; a.geld -= b;
    geaendert(st);
    return true;
  }

  // ---------- Meldungen ----------
  function melden(st, m) {
    st.meldungen.push({ ...m, tag: tagVon(st), id: st.naechsteMeldung = (st.naechsteMeldung || 0) + 1 });
    if (st.meldungen.length > 60) st.meldungen.shift();
  }

  // ---------- Neues Spiel ----------
  function neueAirline(id, d) {
    return {
      id, name: d.name, kurz: d.kurz || null, farbe: d.farbe, farbe2: d.farbe2 || d.farbe, r: d.r || null,
      dienst: kabinenDienst(d.service), grundsaetze: { ...VORLAGEN[d.service || "standard"] }, assistenten: {},
      sterne: 3, geld: d.geld, kredit: 0, flotte: [], naechste: 1, verlauf: [], woche: 0, anteile: {},
      uebernahmen: 0, pleiteTage: 0, weg: null,
    };
  }
  // opt: { airline: Index in AIRLINES oder { name, farbe, farbe2, kurz }, gegner, manager, seed }
  function neuesSpiel(opt) {
    opt = opt || {};
    const st = {
      version: !opt.startort && opt.drehkreuz === undefined ? 5 : 6, zeit: 0, rng: (opt.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0, schaetz: opt.seed != null ? (opt.seed * 7919 + 13) | 0 : Math.floor(Math.random() * 1e9), kerosin: 1,
      airlines: {}, reihenfolge: [SPIELER], flughaefen: {}, aktien: {}, auktion: null, ausschreibungen: [], meldungen: [], berichte: [],
      ziel: 0, zielFassung: !opt.startort && opt.drehkreuz === undefined ? 2 : 3, pleite: { stufe: 0, tage: 0 }, ende: null, stand: 0, platz: null,
      gegner: GEGNER[opt.gegner] ? opt.gegner : "mittel",
    };
    st.saat = st.rng;
    st.manager = managerPruefen(opt.manager);
    const wahl = typeof opt.airline === "object" && opt.airline ? opt.airline : AIRLINES[opt.airline || 0] || AIRLINES[0];
    const p = neueAirline(SPIELER, { name: opt.name || wahl.name, kurz: wahl.kurz, farbe: wahl.farbe, farbe2: wahl.farbe2, geld: REGELN.startGeld });
    st.airlines[SPIELER] = p;
    st.aktien[SPIELER] = { halter: { [SPIELER]: 100 }, kurs: 0, verlauf: [] };
    if (opt.startort) {
      if (STADT[opt.startort]?.k !== 1) throw new RangeError("Regionalstart braucht einen kleinen Flughafen");
      st.lizenzspiel = true;
      if (opt.kernnetz) st.kernnetz = true;
      else if (opt.gruendermarkt) st.gruendermarkt = true;
      Object.assign(p, { startort: opt.startort, basis: null, hq: 1, gates: 0, lizenz: 1 });
      st.heimat = STADT[p.startort].r;
      st.rivalenBasen = rivalenBasen(wahl, p.name, null).basen;
    } else if (st.version === 6) {
      const w = drehkreuzWahl(wahl, p.name);
      p.basis = w.orte.includes(opt.drehkreuz) ? opt.drehkreuz : w.vorauswahl;
      st.rivalenBasen = rivalenBasen(wahl, p.name, p.basis).basen;
      p.hq = 1; p.gates = 2; st.heimat = STADT[p.basis].r;
    }
    rivalenAufstellen(st);
    st.aktien[SPIELER].kurs = firmenwert(st, SPIELER) / 100;
    for (const aid of st.reihenfolge) st.aktien[aid].verlauf = [Math.round(st.aktien[aid].kurs)];
    geaendert(st);
    return st;
  }
  // Rivalen starten unterschiedlich groß, damit es von Anfang an Große und Kleine gibt.
  const RIVALEN_GELD = { 1: 1500000, 2: 3000000, 3: 5000000, 4: 8000000, 5: 12000000 };
  const START_TYP = { 1: 1400000, 2: 2200000, 3: 3300000, 4: 3700000, 5: 7500000 };     // teuerstes Flugzeug der Startflotte
  const RIVALEN_FLOTTE = { 1: 1, 2: 3, 3: 5, 4: 7, 5: 10 };
  function rivalenBenennen(st) {
    const spieler = st.airlines[SPIELER];
    const vergleich = name => name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
    const belegt = vergleich(spieler.name);
    for (const r of RIVALEN) {
      const airline = st.airlines[r.id];
      if (!airline) continue;
      if (airline.name === r.alterName || vergleich(airline.name) === belegt) {
        airline.name = vergleich(r.name) === belegt ? r.ersatz : r.name;
      }
    }
  }
  // Heimatflughafen und bevorzugte Ziele. Flugzeuge und Stellplätze werden regulär geprüft.
  const KERNNETZE = {
    r1: "london edinburgh amsterdam newyork genf barcelona nizza mailand paris berlin rom manchester dublin zuerich kopenhagen frankfurt bruessel muenchen venedig",
    r2: "paris nizza bordeaux genf lyon mailand barcelona rom amsterdam berlin london madrid frankfurt venedig duesseldorf newyork muenchen kopenhagen zuerich",
    r3: "istanbul telaviv london paris frankfurt duesseldorf newyork amsterdam berlin muenchen wien stuttgart bruessel mailand rom moskau dschidda athen barcelona",
    r4: "moskau sotschi jekaterinburg kazan",
    r5: "frankfurt berlin hamburg london muenchen mailand bruessel paris barcelona duesseldorf amsterdam zuerich wien rom budapest stuttgart venedig kopenhagen stockholm",
    r6: "dallas losangeles newyork miami washington chicago sanfrancisco phoenix lasvegas charlotte orlando denver houston sandiego philadelphia atlanta seattle neworleans boston",
    r7: "atlanta miami newyork washington chicago orlando losangeles dallas houston boston detroit minneapolis neworleans sanfrancisco philadelphia charlotte lasvegas denver seattle",
    r8: "chicago newyork washington sanfrancisco losangeles denver houston boston orlando miami philadelphia dallas minneapolis lasvegas phoenix sandiego seattle toronto london",
    r9: "mexiko newyork losangeles sanfrancisco miami madrid chicago orlando paris lasvegas seattle amsterdam london detroit denver barcelona houston boston philadelphia",
    r10: "houston dallas neworleans washington losangeles denver chicago atlanta lasvegas phoenix orlando sanfrancisco miami newyork sandiego cancun charlotte boston mexiko",
    r11: "saopaulo miami orlando paris frankfurt barcelona madrid mailand newyork london boston rom lasvegas asuncion abudhabi bogota brasilia curitiba rio",
    r12: "buenosaires rio cordoba mendoza santiago",
    r13: "rio asuncion brasilia saopaulo curitiba buenosaires montevideo recife santiago salvador quito",
    r14: "kairo istanbul london casablanca mailand paris rom athen madrid tunis algier amsterdam frankfurt muenchen newyork barcelona wien berlin bruessel",
    r15: "johannesburg kapstadt durban",
    r16: "lagos abuja accra nairobi",
    r17: "dubai london frankfurt mailand muenchen manchester amsterdam newyork istanbul rom bruessel paris barcelona moskau madrid wien zuerich duesseldorf hamburg",
    r18: "doha london istanbul mailand athen barcelona moskau hongkong rom kualalumpur manchester paris kopenhagen madrid prag helsinki muenchen bukarest zuerich",
    r19: "osaka tokio bangkok taipeh athen frankfurt",
    r20: "singapur london frankfurt sanfrancisco losangeles paris amsterdam muenchen zuerich newyork mailand kopenhagen manchester istanbul duesseldorf rom seattle",
    r21: "peking shanghai guangzhou",
    r22: "tokio osaka london newyork chicago helsinki paris frankfurt sanfrancisco dallas boston losangeles sandiego seattle barcelona lissabon madrid phoenix",
    r23: "shanghai newyork paris losangeles london frankfurt sanfrancisco rom chicago amsterdam madrid stockholm prag",
    r24: "sydney auckland hongkong christchurch losangeles sanfrancisco dallas osaka london vancouver melbourne",
    r25: "melbourne sydney auckland christchurch goldcoast adelaide hongkong osaka",
  };
  const kernflotte = R => ({r5:8,r8:7,r10:5,r13:4,r18:5,r23:5,r25:3}[R.id] || RIVALEN_FLOTTE[R.groesse]);
  function kernlinieStarten(st,a) {
    const [heim,...ziele] = KERNNETZE[a.id].split(" ");
    for (const ziel of ziele) {
      if (!STADT[ziel] || fliegtDort(st,a.id,heim,ziel)) continue;
      const km = entfernung(heim,ziel);
      const typen = km > 4700 ? ["albatros","b777"] : km > 1500 ? ["a320","falke"] : ["falke","dash8","libelle"];
      const platz = ort => frei(st,ort,"gate",a.id) ? "gate" : "vorfeld";
      for (const typ of typen) {
        if (linieAnlegen(st,a.id,{a:heim,b:ziel,typ,pa:platz(heim),pb:platz(ziel),stufe:"normal"},true).ok) return;
      }
    }
  }
  function netzGrenze(a,plan) {
    if (!a.streckenLimit) return false;
    const markt = paar(plan.a,plan.b);
    const belegt = new Set(a.flotte.filter(f=>f.linie).map(f=>paar(f.linie.a,f.linie.b)));
    if (belegt.has(markt) || belegt.size < a.streckenLimit) return false;
    const alt = plan.fid && flugzeugVon(a,plan.fid)?.linie;
    // Oberhalb des Limits bleiben übernommene Linien erhalten. Erst unter dem Limit wieder expandieren.
    return !(belegt.size === a.streckenLimit && alt &&
      a.flotte.filter(f=>f.linie && paar(f.linie.a,f.linie.b)===paar(alt.a,alt.b)).length===1);
  }
  function rivalenAufstellen(st) {
    const g = GEGNER[st.gegner];
    const vergeben = new Set();
    const startorte = st.gruendermarkt ? regionalstarts(st).map(id => STADT[id]) : [];
    const gruendungen = new Set();
    for (const R of RIVALEN) {
      const basis = R.start || ALLE.filter((c) => c.r === R.r && !vergeben.has(c.id)).sort((x, y) => y.k - x.k || y.g - x.g)[0].id;
      vergeben.add(basis);
      const a = neueAirline(R.id, { name: R.name, farbe: R.farbe, r: R.r, geld: RIVALEN_GELD[R.groesse], service: CHARAKTER[R.art].service || "standard" });
      if (st.version === 6) {
        a.basis = st.rivalenBasen[R.id];
        a.geld = REGELN.startGeld; a.hq = 1; a.gates = 2;
      } else a.basis = basis;
      if (st.kernnetz) {
        const premium = ["r17","r18","r19","r20","r22"].includes(R.id);
        const billig = R.art==="billig" || R.id==="r12";
        a.startort = a.basis = KERNNETZE[R.id].split(" ")[0];
        a.kernprofil = true;
        a.lizenz = 3;
        a.hq = premium ? 4 : 3;
        a.gates = 2 * kernflotte(R) + 1;
        a.geld = REGELN.startGeld + R.groesse * 150000;
        a.abteilungen = {eco:billig?1:2, kueche:billig?1:premium?3:2, schulung:billig?1:2};
        if (!billig) a.abteilungen.business = premium ? 3 : 2;
        if (premium) a.abteilungen.first = 2;
      } else if (st.gruendermarkt) {
        const heimat = R.heim || R.start || st.rivalenBasen[R.id];
        const regional = startorte.filter(c => c.r === R.r);
        const pool = regional.length ? regional : ALLE.filter(c => c.k === 1 && c.r === R.r);
        pool.sort((x,y) => (entfernung(heimat,x.id) + (gruendungen.has(x.id) ? 600 : 0))
          - (entfernung(heimat,y.id) + (gruendungen.has(y.id) ? 600 : 0)));
        a.startort = pool[0].id;
        gruendungen.add(a.startort);
        Object.assign(a, { basis: null, gates: 0, lizenz: 1 });
      } else if (st.lizenzspiel) {
        a.lizenz = R.groesse >= 4 ? 3 : R.groesse >= 2 ? 2 : 1;
        const heimat = a.basis;
        const orte = ALLE.filter(c => c.k === a.lizenz);
        a.startort = orte.sort((x,y) => entfernung(heimat,x.id) - entfernung(heimat,y.id))[0].id;
        a.basis = a.lizenz === 3 ? a.startort : null;
        a.gates = a.basis ? RIVALEN_FLOTTE[R.groesse] : 0;
        a.geld = RIVALEN_GELD[R.groesse];
      }
      if (a.hq) { a.dienst = kabinenDienst("standard"); a.grundsaetze = { ...VORLAGEN.standard }; }
      a.art = R.art;
      a.ki = { zug: 1 + Math.floor(zufall(st) * g.takt), plan: null, aerger: [], laune: "normal" };
      a.groesse = st.gruendermarkt ? 1 : R.groesse;
      st.airlines[R.id] = a;
      st.reihenfolge.push(R.id);
      // Die Gründer halten nur eine Minderheit, der Rest liegt an der Börse: So ist jede Airline zu haben, wenn man genug Geld hat.
      const eigen = st.kernnetz ? 25 : st.version === 6 ? 100 : 28 + Math.round(zufall(st) * 14);
      st.aktien[R.id] = { halter: { [R.id]: eigen, boerse: 100 - eigen }, kurs: 0, verlauf: [] };
    }
    rivalenBenennen(st);
    delete st.rivalenBasen;
    if (st.version === 6 && (!st.lizenzspiel || st.gruendermarkt)) {
      geaendert(st);
      for (const R of RIVALEN) st.aktien[R.id].kurs = firmenwert(st, R.id) / 100;
      return;
    }
    // Startflotten: abwechselnd, damit die Großen nicht alles zuerst belegen.
    for (let runde = 0; runde < 13; runde++) {
      for (const R of RIVALEN) {
        if (runde >= (st.kernnetz ? kernflotte(R) : RIVALEN_FLOTTE[R.groesse])) continue;
        const a = st.airlines[R.id];
        const vorher = a.geld;
        a.geld += 20000000;                       // die Startflotte ist schon bezahlt
        // Kleine Airlines fliegen kleine Flugzeuge: Die Startflotte passt zur Größe.
        if (st.kernnetz) kernlinieStarten(st,a);
        else kiNeueLinie(st, R.id, { start: true, budget: START_TYP[R.groesse] });
        a.geld = vorher;
      }
    }
    if (st.kernnetz) for (const R of RIVALEN) {
      const a = st.airlines[R.id];
      const n = new Set(a.flotte.map(f=>paar(f.linie.a,f.linie.b))).size;
      a.streckenLimit = n + Math.max(1,Math.round(n/4));
    }
    // Der Kurs soll von Anfang an zum Geschäft passen: Der erste Tagesgewinn zählt schon mit.
    geaendert(st);
    const rg = rechnung(st);
    for (const R of RIVALEN) {
      const x = rg.airlines[R.id];
      if (x) st.airlines[R.id].verlauf.push({ tag: 0, gewinn: Math.round(x.gewinn), einnahmen: Math.round(x.einnahmen), kosten: Math.round(x.kosten), geld: Math.round(st.airlines[R.id].geld), gaeste: Math.round(x.gaeste), wert: 0 });
      st.aktien[R.id].kurs = firmenwert(st, R.id) / 100;
    }
  }

  // Drei Startlinien auf einem Kontinent: zwei kleine Flughäfen, mit einem kleinen Flugzeug (Florian: klein anfangen).
  // Farbe einer Strecke auf der Karte, gemessen daran, nach wie vielen Tagen das Flugzeug bezahlt ist: Grün bis 38 Tage,
  // Gelb bis 80 Tage, Rot bei Verlust oder noch länger. So ist am Start nur etwa ein Drittel der Ziele in Europa grün
  // und die erste Linie eine echte Wahl (Florian, 2026-11-29).
  const streckenTage = (gewinn, typ) => (gewinn > 0 ? TYPEN[typ].preis / gewinn : Infinity);
  const streckenFarbe = (gewinn, typ) => { const t = streckenTage(gewinn, typ); return t <= REGELN.gruenTage ? "gruen" : t <= REGELN.gelbTage ? "gelb" : "rot"; };
  function angebote(st, kontinent, aid = SPIELER) {
    const basis = st.version === 6 && (st.airlines[aid].basis || st.airlines[aid].startort);
    const orte = ALLE.filter(c => basis ? (c.r === STADT[basis].r || entfernung(basis,c.id) <= TYPEN.libelle.reichweite) : c.r === kontinent && c.k <= 2);
    const geld = st.airlines[aid].geld;
    const typen = ["libelle", "dash8"].filter((t) => TYPEN[t].preis <= geld);
    // Alle kurzen Strecken genau durchrechnen (mit der schnellen Rechnung geht das): beide kleinen Flugzeuge, alle drei
    // Preise. So zeigt das Angebot dieselbe Zahl wie später das Linien-Fenster.
    const alle = [];
    for (let i = 0; i < orte.length; i++) for (let j = i + 1; j < orte.length; j++) {
      const a = orte[i].k <= orte[j].k ? orte[i].id : orte[j].id, b = a === orte[i].id ? orte[j].id : orte[i].id, km = entfernung(a, b);
      if (km < 250 || (basis && a !== basis && b !== basis)) continue;
      const pa = frei(st, a, "vorfeld", aid) ? "vorfeld" : "gate", pb = frei(st, b, "vorfeld", aid) ? "vorfeld" : "gate";
      let best = null;
      for (const typ of typen) for (const stufe of Object.keys(STUFEN)) {
        const plan = { a, b, typ, pa, pb, stufe };
        if (pruefen(st, aid, plan)) continue;
        const gewinn = wirkung(st, aid, plan).delta, tage = gewinn > 0 ? TYPEN[typ].preis / gewinn : Infinity;
        if (!best || tage < best.tage) best = { plan, gewinn, tage, gross: orte[i].k + orte[j].k > 2 };
      }
      if (best && best.gewinn > 0) alle.push(best);
    }
    alle.sort((x, y) => x.tage - y.tage);
    // Drei ordentliche Angebote: nicht die allerbesten (langsamer Start), aber keins, das kaum etwas abwirft. Gemessen wird,
    // nach wie vielen Tagen das Flugzeug bezahlt ist. Am liebsten zwei kleine Flughäfen und lauter verschiedene. Wo das
    // nicht reicht (Ozeanien), darf ein Ende ein großer Flughafen sein oder sich ein Flughafen wiederholen.
    const out = [], genutzt = new Set();
    const nimm = (x) => { const v = vorschau(st, aid, x.plan, true); out.push({ plan: x.plan, gewinn: v.gewinn, spanne: v.spanne }); genutzt.add(x.plan.a); genutzt.add(x.plan.b); };
    if (basis) {
      if (aid !== SPIELER) return alle.slice(0,3);
      alle.slice(0,3).forEach(nimm);
      return out;
    }
    const [schnellste, langsamste] = REGELN.startTage;
    for (const [gross, streng, grenze] of [[false, true, langsamste], [true, true, langsamste], [true, false, langsamste], [true, true, Infinity], [true, false, Infinity]]) {
      for (const x of alle) {
        if (out.length === 3) break;
        if (x.tage > grenze || x.tage < schnellste || (x.gross && !gross) || out.some((o) => o.plan === x.plan)) continue;
        if (streng && (genutzt.has(x.plan.a) || genutzt.has(x.plan.b))) continue;
        nimm(x);
      }
    }
    return out.sort((x, y) => y.gewinn - x.gewinn);
  }

  // ---------- Rivalen ----------
  // Die Rivalen sollen wie Menschen spielen und abwägen (Florian, 2026-11-29). Jeder hat einen Charakter, schaut nur alle
  // paar Tage hin und macht dann wenige Dinge. Vor jeder Entscheidung vergleicht er, was sie am Tag bringt und was sie kostet:
  // neue Linie, zweites Flugzeug, Drehkreuz, Anteile, Schulden tilgen. Er nimmt, was sich am schnellsten bezahlt macht,
  // spart auf Größeres, verschätzt sich je nach Können, ärgert sich über den Spieler und wehrt sich gegen Übernahmen.
  // Alle spielen nach denselben Regeln und mit demselben Startgeld. Die Stufe ändert nur Können, Tempo und Angriffslust.
  const charakter = (a) => CHARAKTER[a.art] || CHARAKTER[(RIVALEN.find((r) => r.id === a.id) || {}).art] || CHARAKTER.vorsichtig;
  const kiVon = (a) => a.ki || (a.ki = { zug: 0, plan: null, aerger: [], laune: "normal" });
  const kiReserve = (a) => charakter(a).reserve * (a.hq ? 140000 + 55000*a.flotte.length : 600000 + 100000*a.flotte.length);
  const wochenSchnitt = (a) => { const v = a.verlauf.slice(-7); return v.length ? v.reduce((x, y) => x + y.gewinn, 0) / v.length : 0; };

  // Schnelle Schätzung ohne ganze Tagesrechnung: ein erster Blick, welche Strecken sich lohnen könnten.
  function schnell(st, aid, a, b, typ, pa, pb) {
    const air = st.airlines[aid], sv = profil(air), t = TYPEN[typ];
    const km = entfernung(a, b), tk = takt(air, typ, km, (pa === "vorfeld") + (pb === "vorfeld"));
    const n = grundNachfrage(st, a, b, tagVon(st));
    const rg = rechnung(st);
    // Umsteiger: Liegt ein Ende am eigenen Drehkreuz, kommen Gäste von den anderen Linien dort dazu.
    let um = 0;
    for (const [hub, ziel] of [[a, b], [b, a]]) {
      if (!eigenesDrehkreuz(st, hub, aid)) continue;
      const andere = new Set();
      for (const f of air.flotte) if (f.linie && (f.linie.a === hub || f.linie.b === hub)) andere.add(f.linie.a === hub ? f.linie.b : f.linie.a);
      const war = andere.delete(ziel);
      for (const c of andere) { const T = umMenge(st, sv, ziel, c, hub, tagVon(st), rg, !war); if (T) um += summe(T); }
    }
    const D = GAESTE.reduce((x, g) => x + n[g] * sv.gast[g], 0) + um / 0.68;
    const bestehendeKap = (rg.angebote[paar(a, b)] || []).reduce((x, e) => x + e.kap, 0);
    const sitze = sitzeVon(air, { typ, linie: { a, b }, kabine: kabineStandard(typ, air) });
    const kap = sitze.gesamt * tk.rt;
    const pax = kap * Math.min(1, D * 0.68 / Math.max(1, kap + bestehendeKap))
      * Math.min(1, (rg.faktor[a] ?? 1) + 0.1, (rg.faktor[b] ?? 1) + 0.1);
    // Für die erste Streckenauswahl zählen die tatsächlich vorgesehenen Sitze und
    // nur so viele Premiumtickets, wie Reisende und Kabine hergeben.
    const klassen = klassenNachfrage({ lokal: n, km, a, b }, sv);
    const anteil = pax / Math.max(1, summe(n));
    const first = Math.min(sitze.first * tk.rt, klassen.first * anteil);
    const business = Math.min(sitze.business * tk.rt, klassen.business * anteil);
    const eco = Math.min(sitze.eco * tk.rt, Math.max(0, pax - business - first));
    const { businessPreis, firstPreis } = klassenPreise(air.dienst, km);
    const basis = ticket(km);
    const erloes = 2 * (eco * (economyPreis(air, km, n, basis) + sv.extra) + basis * (business * businessPreis + first * firstPreis));
    const flottenvorteil = strategie(st, air).jeTyp[typ] || 0;
    const kosten = tk.fluege * km * t.verbrauch * sv.betrieb * st.kerosin + tk.rt * (landegebuehr(st, a) + landegebuehr(st, b)) * t.groesse
      + (1 - 0.10 * flottenvorteil) * t.crew * Math.max(1, tk.fluege * tk.flug / 12) + (1 - technikRabatt(st,air,typ,flottenvorteil)) * tk.fluege * tk.flug * t.groesse * REGELN.technik + miete(st, a, pa, aid) + miete(st, b, pb, aid) + 2 * pax * sv.kosten;
    return erloes - kosten;
  }
  const KI_TYPEN = ["libelle", "dash8", "crj900", "falke", "a220", "b737", "a320", "kranich", "albatros", "a350", "b777", "a380"];
  // So genau schaut ein Rivale hin: Wer wenig kann, sieht die Zahlen nur ungefähr.
  const kiIrrtum = (st, aid, typ, staerke) => {
    const a=st.airlines[aid];
    const unsicherheit=a.hq ? 1-0.18*niveau(a,"analyse") : 1;
    return (zufall(st)-0.5)*2*staerke*unsicherheit*40000*TYPEN[typ].groesse;
  };
  // Für eine Strecke und ein Flugzeug: Gate oder Vorfeld an jedem Ende, welche Preisstufe? Alle Möglichkeiten werden
  // durchgerechnet, die beste gewinnt. Wer wenig kann, probiert nur den eigenen Stil aus.
  function kiBesteEinstellung(st, aid, grund, genau) {
    const a = st.airlines[aid], C = charakter(a);
    const alt = grund.fid ? flugzeugVon(a, grund.fid) : null;
    const sitztSchon = (s, art) => alt && alt.linie && ((alt.linie.a === s && alt.linie.pa === art) || (alt.linie.b === s && alt.linie.pb === art));
    const arten = (s) => ARTEN.filter((art) => sitztSchon(s, art) || frei(st, s, art, aid) > 0);
    let pas = arten(grund.a), pbs = arten(grund.b);
    if (!pas.length || !pbs.length) return null;
    let stufen = Object.keys(STUFEN);
    if (!genau) {
      // Der eigene Stil: Billigflieger stehen auf dem Vorfeld und gehen mit dem Preis runter, edle Airlines andersherum.
      const lieber = (liste) => (liste.length < 2 ? liste : [zufall(st) < C.gate ? "gate" : "vorfeld"]);
      pas = lieber(pas); pbs = lieber(pbs);
      stufen = [...new Set(["normal", C.stufe || "normal"])];
    }
    let best = null;
    for (const pa of pas) for (const pb of pbs) for (const stufe of stufen) {
      const plan = { ...grund, pa, pb, stufe };
      if (a.hq) {
        const km = entfernung(plan.a, plan.b), norm = ticket(km);
        plan.ticketpreis = Math.max(1, Math.round(norm * STUFEN[stufe].preis * (1 + 0.06*(niveau(a, "eco")-1)) * (0.96 + 0.08*hash(a.id+plan.b))));
        if (a.preissteuerung?.aktiv && alt?.linie && paar(plan.a,plan.b) === paar(alt.linie.a,alt.linie.b))
          plan.ticketpreis = alt.linie.ticketpreis ?? Math.round(norm * STUFEN[alt.linie.stufe || "normal"].preis);
        const n = TYPEN[grund.typ].sitze, g = kabineGrenzen(grund.typ);
        plan.sitze = sitzPlan(grund.typ, km, niveau(a,"business") && g.business ? Math.floor(n*0.06) : 0,
          niveau(a,"first") && g.first && km >= 3000 ? Math.floor(n*0.012) : 0);
      }
      const w = wirkung(st, aid, plan);
      if (!best || w.delta > best.delta) best = { plan, delta: w.delta, e: w.e };
    }
    return best;
  }
  // Ein Rivale sucht eine neue Linie (oder eine für ein vorhandenes Flugzeug: opt.fid). Er sieht sich ein paar Strecken
  // an, rechnet die besten genauer durch und liefert die mit dem größten Nutzen: { plan, delta (pro Tag), preis }.
  function kiLinieSuchen(st, aid, opt) {
    opt = opt || {};
    // Die Startflotten werden auf allen Stufen gleich sorgfältig ausgesucht: Die Stufe wirkt erst im Spiel.
    const a = st.airlines[aid], g = opt.start ? GEGNER.mittel : GEGNER[st.gegner], C = charakter(a);
    const eigeneOrte = [...new Set(a.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]))];
    const starts = [...new Set([a.basis || a.startort, ...drehkreuzeVon(st, aid), ...eigeneOrte])].filter((s) => frei(st, s, "vorfeld", aid) + frei(st, s, "gate", aid) > 0);
    if (!starts.length) return null;
    const heim = ALLE.filter((c) => c.r === a.r || (a.hq && entfernung(a.basis || a.startort,c.id) <= TYPEN.libelle.reichweite));
    const fehler = g.fehler;
    const budget = opt.budget ?? a.geld - 100000;
    const fest = opt.fid ? flugzeugVon(a, opt.fid).typ : null;
    const typen = fest ? [fest] : KI_TYPEN.filter(t => TYPEN[t].preis<=budget);
    if (!typen.length && a.hq) return null;
    const reichweite = Math.max(...typen.map(t=>TYPEN[t].reichweite));
    const kandidaten = [];
    const blicke = Math.round((4 + g.klug * 10) * (opt.weit || 1));
    for (let i = 0; i < blicke; i++) {
      // Vom Drehkreuz und von der Basis aus denkt man zuerst.
      const von = zufall(st) < 0.35 ? starts[0] : starts[Math.floor(zufall(st) * starts.length)];
      let pool = zufall(st) < 0.75 ? heim : ALLE;
      if (C.gross && zufall(st) < 0.6) pool = pool.filter((c) => c.k >= 2);
      if (a.hq) {
        pool=pool.filter(c=>(!a.lizenz || c.k<=a.lizenz) && c.id!==von && entfernung(von,c.id)<=reichweite);
        if (!pool.length) continue;
      }
      const nach = pool[Math.floor(zufall(st) * pool.length)].id;
      if (nach === von) continue;
      const km = entfernung(von, nach);
      if (km < 250) continue;
      if (a.flotte.some((f) => f.linie && f.id !== opt.fid && paar(f.linie.a, f.linie.b) === paar(von, nach))) continue;
      const platz = (s) => (frei(st, s, "vorfeld", aid) ? "vorfeld" : frei(st, s, "gate", aid) ? "gate" : null);
      const pa = platz(von), pb = platz(nach);
      if (!pa || !pb) continue;
      for (const typ of typen) {
        if (!lizenzErlaubt(a,von,nach,typ) || !kannStrecke(typ, von, nach) || (!fest && TYPEN[typ].preis > budget)) continue;
        const w = schnell(st, aid, von, nach, typ, pa, pb) + kiIrrtum(st, aid, typ, fehler);
        // Erster Blick: Was bringt es im Verhältnis zum Preis?
        kandidaten.push({ a: von, b: nach, typ, w, rang: fest ? w : w / TYPEN[typ].preis });
      }
    }
    if (!kandidaten.length) return null;
    kandidaten.sort((x, y) => y.rang - x.rang);
    // Die besten genauer durchrechnen. Wer mehr kann, prüft mehr Strecken und alle Einstellungen.
    const tiefe = Math.round((1 + g.klug * 2) * Math.min(2, opt.weit || 1));
    let best = null;
    const gesehen = new Set();
    for (const k of kandidaten) {
      const key = k.a + k.b + k.typ;
      if (gesehen.has(key)) continue;
      gesehen.add(key);
      if (gesehen.size > tiefe) break;
      const r = kiBesteEinstellung(st, aid, { a: k.a, b: k.b, typ: k.typ, fid: opt.fid }, zufall(st) < g.klug);
      if (!r || netzGrenze(a,r.plan) || pruefen(st, aid, r.plan) === "voll") continue;
      const delta = r.delta + kiIrrtum(st, aid, k.typ, fehler * 0.5);
      const preis = opt.fid ? 0 : TYPEN[k.typ].preis;
      const rendite = opt.fid ? delta : delta / preis;
      if (!best || rendite > best.rendite) best = { plan: r.plan, delta, preis, rendite };
    }
    return best;
  }
  // Dem Geld folgen: Strecken, auf denen andere gut verdienen (volle Flugzeuge, hoher Preis), sind eine Einladung.
  // Der Rivale sieht sich ein paar davon an (je klüger, desto mehr), rechnet mit allen drei Preisstufen, was es der
  // ganzen Airline bringt, und liefert, was die Hürde nimmt. Gesucht wird bei allen Airlines, nicht nur beim Spieler.
  function kiChancen(st, aid, budget) {
    const a = st.airlines[aid], g = GEGNER[st.gegner], rg = rechnung(st);
    const eigene = new Set(a.flotte.filter((f) => f.linie).map((f) => paar(f.linie.a, f.linie.b)));
    const orte = new Set(a.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]));
    const kann = (s) => frei(st, s, "vorfeld", aid) + frei(st, s, "gate", aid) > 0;
    const spitze = REGELN.einstiegSpitze ? new Set(rangliste(st).slice(0, 5).map((x) => x.aid).filter((x) => x !== aid)) : null;
    const liste = [];
    for (const [pr, angebote] of Object.entries(rg.angebote)) {
      if (eigene.has(pr)) continue;
      const e0 = angebote[0];
      // Im Gründermarkt erschließt eine Airline Konkurrenzstrecken aus ihrem eigenen Netz.
      if (st.gruendermarkt && !orte.has(e0.a) && !orte.has(e0.b)) continue;
      if (!kann(e0.a) || !kann(e0.b)) continue;
      const kap = angebote.reduce((x, e) => x + e.kap, 0), gaeste = angebote.reduce((x, e) => x + e.gaeste / 2, 0);
      const gewinn = angebote.reduce((x, e) => x + (a.hq ? Math.max(0,e.gaeste*e.preis*0.1) : Math.max(0,e.gewinn)), 0);
      if (gaeste < kap * 0.85 || gewinn <= 0) continue;
      // Lukrative Strecken sind umkämpfter (Florian, 2026-11-30): Wo viele Geschäftsreisende und Genießer fliegen, schauen
      // Rivalen zuerst hin. Wie viele Airlines sich eine Strecke teilen, hängt an der Stufe (einstiegGedraenge).
      if (new Set(angebote.map((e) => e.aid)).size >= (REGELN.einstiegGedraenge[st.gegner] || 3)) continue;
      const nf = grundNachfrage(st, e0.a, e0.b, tagVon(st)), dick = 1 + REGELN.einstiegDick * (nf.geschaeft + nf.geniesser) / Math.max(1, summe(nf));
      // Auffällig ist, wo viel verdient wird, wo teuer verkauft wird und was nah am eigenen Netz liegt.
      const teuer = angebote.some((e) => (flugzeugVon(st.airlines[e.aid], e.fid).linie.stufe) === "abschoepfen") ? 1.5 : 1;
      const nah = (orte.has(e0.a) || orte.has(e0.b) ? 2 : 1) * (STADT[e0.a].r === a.r || STADT[e0.b].r === a.r ? 1.5 : 0.6);
      liste.push({ a: e0.a, b: e0.b, typ: angebote.slice().sort((x, y) => y.kap - x.kap)[0].typ, dick, reiz: gewinn * teuer * nah * dick * (0.5 + zufall(st)), oben: !!spitze && (orte.has(e0.a) || orte.has(e0.b)) && angebote.some((e) => spitze.has(e.aid)) });
    }
    liste.sort((x, y) => y.reiz - x.reiz);
    if (spitze && zufall(st) < REGELN.einstiegSpitze * g.reaktion) {
      const i = liste.findIndex((x) => x.oben);
      if (i > 0) liste.unshift(liste.splice(i, 1)[0]);
    }
    const out = [];
    for (const k of liste.slice(0, Math.max(1, Math.round(REGELN.einstiegBlicke * g.klug)))) {
      // Mit dem Flugzeug, das dort schon fliegt, oder einer Nummer kleiner (wenn das Geld reicht).
      const i = KI_TYPEN.indexOf(k.typ);
      let best = null;
      for (const typ of [KI_TYPEN[i], KI_TYPEN[i - 1], KI_TYPEN[i - 2]]) {
        if (!typ || TYPEN[typ].preis > budget || !kannStrecke(typ, k.a, k.b)) continue;
        const r = kiBesteEinstellung(st, aid, { a: k.a, b: k.b, typ }, true);
        if (!r || netzGrenze(a,r.plan) || pruefen(st, aid, r.plan) === "voll") continue;
        const delta = r.delta + kiIrrtum(st, aid, typ, g.fehler * 0.5);
        if (delta < REGELN.einstiegGewinn || TYPEN[typ].preis / delta > REGELN.einstiegTage) continue;
        if (!best || delta / TYPEN[typ].preis > best.delta / best.preis) best = { plan: r.plan, delta, preis: TYPEN[typ].preis, dick: k.dick };
        if (best) break;
      }
      if (best) out.push(best);
    }
    return out;
  }
  const streckenName = (a, b) => `${STADT[a].name}–${STADT[b].name}`;
  const fliegtDort = (st, aid, a, b) => st.airlines[aid].flotte.some((f) => f.linie && paar(f.linie.a, f.linie.b) === paar(a, b));
  // Ein Einstieg wird angekündigt. Die Plätze an beiden Enden sind so lange vorgemerkt.
  function kiEinstiegPlanen(st, aid, plan, tag, revier) {
    const a = st.airlines[aid], ki = kiVon(a), ab = tag + REGELN.einstiegVorlauf;
    ki.einstieg = { plan, ab, seit: tag, revier: revier || null };
    if (!a.hq) {
      flughafen(st, plan.a).reserviert.push({ aid, art: plan.pa, bis: ab + 1, einstieg: true });
      flughafen(st, plan.b).reserviert.push({ aid, art: plan.pb, bis: ab + 1, einstieg: true });
    }
    geaendert(st);
    if (fliegtDort(st, SPIELER, plan.a, plan.b)) melden(st, { art: "einstieg", aid, a: plan.a, b: plan.b, text: revier
      ? `${a.name} verteidigt ihr Revier in ${STADT[revier].name} und will in ${REGELN.einstiegVorlauf} Tagen auch ${streckenName(plan.a, plan.b)} fliegen. Ein niedrigerer Preis oder mehr Plätze können sie abhalten.`
      : `${a.name} will in ${REGELN.einstiegVorlauf} Tagen auch ${streckenName(plan.a, plan.b)} fliegen. Dort verdienst du gut. Ein niedrigerer Preis oder mehr Plätze können sie abhalten.` });
  }
  // Revier verteidigen: die einträglichste fremde Strecke an einem Flughafen, der mir wichtig ist. Ich steige ein, wenn
  // ich dabei nichts verliere, auch wenn es anderswo mehr zu holen gäbe.
  function kiRevier(st, aid, tag) {
    const R = REGELN, a = st.airlines[aid], ki = kiVon(a), g = GEGNER[st.gegner], C = charakter(a);
    if (!R.revier || tag <= R.revierAbTag || ki.einstieg || a.geld < 0 || (ki.revier && tag - ki.revier < R.revierPause)) return false;
    if (zufall(st) >= R.revier * g.reaktion * (0.5 + C.streit)) return false;
    const zahl = {}, eigene = new Set();
    for (const f of a.flotte) if (f.linie) { eigene.add(paar(f.linie.a, f.linie.b)); for (const s of [f.linie.a, f.linie.b]) zahl[s] = (zahl[s] || 0) + 1; }
    const revier = new Set([...drehkreuzeVon(st, aid), ...Object.keys(zahl).filter((s) => zahl[s] >= R.revierLinien)]);
    if (zahl[a.basis]) revier.add(a.basis);
    if (!revier.size) return false;
    const rg = rechnung(st), kann = (s) => frei(st, s, "vorfeld", aid) + frei(st, s, "gate", aid) > 0;
    const liste = [];
    for (const [pr, angebote] of Object.entries(rg.angebote)) {
      const e0 = angebote[0];
      if (eigene.has(pr) || !(revier.has(e0.a) || revier.has(e0.b)) || !kann(e0.a) || !kann(e0.b)) continue;
      const gewinn = angebote.reduce((x, e) => x + (a.hq ? Math.max(0,e.gaeste*e.preis*0.1) : Math.max(0,e.gewinn)), 0);
      if (gewinn > 0) liste.push({ a: e0.a, b: e0.b, ort: revier.has(e0.a) ? e0.a : e0.b, typ: angebote.slice().sort((x, y) => y.kap - x.kap)[0].typ, gewinn });
    }
    liste.sort((x, y) => y.gewinn - x.gewinn);
    const budget = a.geld + Math.max(0, kreditRahmen(st, aid) - a.kredit) * 0.5;
    for (const k of liste.slice(0, 2)) {
      const i = KI_TYPEN.indexOf(k.typ);
      for (const typ of [KI_TYPEN[i], KI_TYPEN[i - 1], KI_TYPEN[i - 2]]) {
        if (!typ || TYPEN[typ].preis > budget || !kannStrecke(typ, k.a, k.b)) continue;
        const r = kiBesteEinstellung(st, aid, { a: k.a, b: k.b, typ }, true);
        if (!r || netzGrenze(a,r.plan) || pruefen(st, aid, r.plan) === "voll") continue;
        if (r.delta + kiIrrtum(st, aid, typ, g.fehler * 0.5) < R.revierGewinn) continue;
        kiEinstiegPlanen(st, aid, r.plan, tag, k.ort);
        ki.revier = tag;
        return true;
      }
    }
    return false;
  }
  // Wer hat für diese Strecke einen Einstieg angekündigt?
  function einstiegeAuf(st, a, b) {
    const out = [];
    for (const aid of st.reihenfolge) {
      const x = aid !== SPIELER && !st.airlines[aid].weg && st.airlines[aid].ki && st.airlines[aid].ki.einstieg;
      if (x && paar(x.plan.a, x.plan.b) === paar(a, b)) out.push({ aid, ab: x.ab, revier: x.revier });
    }
    return out;
  }
  // Am angekündigten Tag rechnet der Rivale noch einmal. Hat sich die Lage geändert (jemand hat den Preis gesenkt oder
  // Plätze dazugestellt), lässt er es bleiben.
  function kiEinstiegAusfuehren(st, aid, tag) {
    const a = st.airlines[aid], ki = kiVon(a), x = ki.einstieg;
    if (!x || tag < x.ab) return;
    ki.einstieg = null;
    const spieler = fliegtDort(st, SPIELER, x.plan.a, x.plan.b), name = streckenName(x.plan.a, x.plan.b);
    const r = kiBesteEinstellung(st, aid, { a: x.plan.a, b: x.plan.b, typ: x.plan.typ }, true);
    const preis = TYPEN[x.plan.typ].preis;
    let ok = r && a.geld >= 0 && (x.revier ? r.delta >= REGELN.revierGewinn * 0.6
      : r.delta >= REGELN.einstiegGewinn * 0.6 && preis / r.delta <= REGELN.einstiegTage * 1.5);
    if (ok && a.geld<preis) {
      if (a.hq) ok=kiFinanzieren(st,aid,preis-a.geld,35);
      else kreditAufnehmen(st,aid,runde(preis-a.geld,REGELN.kreditSchritt)+REGELN.kreditSchritt);
    }
    ok = ok && linieAnlegen(st, aid, r.plan).ok;
    for (const s of [x.plan.a, x.plan.b]) { const fh = flughafen(st, s), i = fh.reserviert.findIndex((y) => y.aid === aid && y.einstieg); if (i >= 0) fh.reserviert.splice(i, 1); }
    geaendert(st);
    if (spieler) melden(st, ok ? { art: "einstieg", aid, a: x.plan.a, b: x.plan.b, text: `${a.name} fliegt jetzt auch ${name}. Ihr teilt euch die Reisenden.` }
      : { art: "einstieg", aid, a: x.plan.a, b: x.plan.b, text: `${a.name} fliegt doch nicht ${name}: Es lohnt sich für sie nicht mehr.` });
    return ok;
  }
  // Für die Startflotte und für Flugzeuge ohne Linie: suchen und gleich anlegen.
  function kiNeueLinie(st, aid, opt) {
    opt = opt || {};
    const r = kiLinieSuchen(st, aid, opt);
    if (!r || r.delta <= (opt.start ? -2000 : 2000)) return false;
    return linieAnlegen(st, aid, r.plan, !!opt.start).ok;
  }
  // Der Betreiber einer umkämpften Strecke merkt sich, wer dort eingestiegen ist.
  function kiAergern(st, a, b, ausloeser = SPIELER) {
    const pr = paar(a, b), tag = tagVon(st);
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER || aid === ausloeser) continue;
      const r = st.airlines[aid];
      if (r.weg || !r.flotte.some((f) => f.linie && paar(f.linie.a, f.linie.b) === pr)) continue;
      const ki = kiVon(r);
      if (!ki.aerger.some((x) => x.paar === pr && (x.ausloeser || SPIELER) === ausloeser)) ki.aerger.push({ paar: pr, tag, ausloeser });
      if (ki.aerger.length > 6) ki.aerger.shift();
    }
  }
  // Die Bank ruft an: Das kann nicht warten, bis der Rivale wieder hinschaut.
  function kiGeldnot(st, aid) {
    const a = st.airlines[aid];
    if (a.hq && kiFinanzieren(st,aid,-a.geld+300000,0)) return;
    if (kreditAufnehmen(st, aid, -a.geld + 300000) && a.geld >= 0) return;
    // Erst fremde Anteile zu Geld machen, dann das schwächste Flugzeug, zuletzt eigene Anteile.
    const fremd = Object.entries(a.anteile || {}).filter(([x]) => st.airlines[x] && !st.airlines[x].weg).sort((x, y) => y[1] - x[1])[0];
    if (fremd) { aktienVerkaufen(st, aid, fremd[0], Math.min(fremd[1], 10)); return; }
    const rg = rechnung(st);
    const g = (f) => (f.linie && rg.linien[f.id] ? rg.linien[f.id].gewinn : -1e9);
    const schwach = a.flotte.slice().sort((x, y) => g(x) - g(y))[0];
    if (schwach && a.flotte.length > 1 && g(schwach) < 3000) { flugzeugVerkaufen(st, aid, schwach.id); return; }
    if (!a.hq && anteil(st,aid,aid)>15) { aktienVerkaufen(st,aid,aid,5); return; }
    if (a.hq && anteil(st,aid,aid)>0 && aktienVerkaufen(st,aid,aid,Math.min(10,Math.max(2,-a.geld/kurs(st,aid)))).ok) return;
    if (schwach && a.flotte.length > 1) flugzeugVerkaufen(st, aid, schwach.id);
  }
  // Was bringt ein Drehkreuz in dieser Stadt am Tag? Weniger Miete und Gebühren, mehr Gäste, sichere Plätze.
  function kiDrehkreuzNutzen(st, aid, stadt) {
    const a = st.airlines[aid], rg = rechnung(st);
    let nutzen = 0, gewinne = [];
    const speichen = {};
    for (const f of a.flotte) {
      const e = f.linie && rg.linien[f.id];
      if (!e || (e.a !== stadt && e.b !== stadt)) continue;
      const art = e.a === stadt ? f.linie.pa : f.linie.pb;
      nutzen += REGELN.drehkreuzRabatt * (REGELN.miete[art][STADT[stadt].k] + e.takt.rt * landegebuehr(st, stadt) * TYPEN[f.typ].groesse);
      if (e.auslastung < 0.9) nutzen += e.einnahmen * REGELN.drehkreuzGaeste * 0.6;
      gewinne.push(e.gewinn);
      const c = e.a === stadt ? e.b : e.a, s = speichen[c] || (speichen[c] = { frei: 0, ein: 0, gaeste: 0 });
      s.frei += Math.max(0, e.kap - summe(e.roh)); s.ein += e.einnahmen; s.gaeste += e.gaeste;
    }
    // Umsteiger: Wer hier mehrere Linien hat, füllt mit dem Drehkreuz die freien Plätze.
    const S = Object.keys(speichen), sv = profil(a), tag = tagVon(st);
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const T = umMenge(st, sv, S[i], S[j], stadt, tag, rg, true);
      const x = speichen[S[i]], y = speichen[S[j]];
      if (!T || !x.gaeste || !y.gaeste) continue;
      const m = Math.min(summe(T), x.frei, y.frei);
      x.frei -= m; y.frei -= m;
      nutzen += 2 * m * (x.ein / x.gaeste + y.ein / y.gaeste) * REGELN.umsteigerPreis * 0.8;
    }
    // Ist der Flughafen voll, sind die vier festen Plätze Gold wert: Dort passen noch zwei Linien hin.
    if (gewinne.length && frei(st, stadt, "gate", aid) + frei(st, stadt, "vorfeld", aid) === 0) {
      gewinne.sort((x, y) => x - y);
      nutzen += Math.max(0, gewinne[gewinne.length >> 1]) * 1.5;
    }
    return nutzen;
  }
  // Was bringt die Mehrheit an einer anderen Airline? Ihr Tagesgewinn, dazu ein Teil ihrer Kasse.
  function kiUebernahmeRechnen(st, aid, ziel) {
    const z = st.airlines[ziel];
    const habe = anteil(st, aid, ziel), fehlt = Math.max(0, REGELN.mehrheit - habe);
    if (aktienKaufbar(st, aid, ziel) < fehlt) return null;
    // Von der Börse in Stücken gekauft steigt der Kurs mit, den Rest geben andere Aktionäre nur mit Aufschlag ab.
    if (st.version===6) {
      const v=uebernahmeVorschau(st,aid,ziel,fehlt);
      if (niveau(st.airlines[aid],"finanzen")<3 || !v || v.gesperrtBis) return null;
      const fremd=Math.max(0,...Object.entries(v.halter).filter(([id])=>id!==aid && id!=="boerse").map(([,p])=>p));
      if (fremd>=50 || (v.eigenerAnteil<35 && v.eigenerAnteil<anteil(st,aid,aid))) return null;
      const kapital=Math.max(100000,v.kosten+v.restwert);
      const flotte=z.flotte.reduce((sum,f)=>sum+verkaufWert(f),0);
      const substanz=z.geld-z.kredit+flotte+Object.entries(z.anteile || {}).reduce((sum,[id,p])=>sum+kurs(st,id)*p,0);
      const sparbar=HQ_STUFEN[z.hq-1].unterhalt+Object.entries(z.abteilungen || {}).reduce(
        (sum,[id,stufe])=>sum+(ABTEILUNGEN[id].stufen[stufe-1]?.unterhalt || 0),0);
      // Für erworbene Gates, Flugzeuge und Schulden fallen weiterhin Kosten an.
      const betrieb=wochenSchnitt(z)+sparbar*0.75;
      // Ein eigenes Netz spart den Neuaufbau. Verluste und der Wert der für
      // Minderheitsaktionäre ausgegebenen Käuferaktien mindern die Rendite.
      const k=st.airlines[aid], eigenJeFlieger=Math.max(0,wochenSchnitt(k))/Math.max(1,k.flotte.length);
      const neueZinsen=kreditKostenTag(st,aid,k.kredit+z.kredit)-kreditKostenTag(st,aid);
      const umsetzen=z.flotte.length*eigenJeFlieger*0.55-neueZinsen;
      const nutzen=Math.max(betrieb+kreditKostenTag(st,ziel)-neueZinsen,umsetzen)+Math.max(0,substanz-kapital)/90;
      return {kosten:v.kosten+Math.max(0,-z.geld),nutzen:nutzen*(1-v.verduennung/100),fehlt};
    }
    const kosten = kaufKosten(st, aid, ziel, fehlt).kosten * 1.05;
    const kasse = Math.max(0, z.geld - z.kredit) * REGELN.mehrheit / 100;
    const flotte = z.flotte.reduce((x, f) => x + verkaufWert(f), 0);
    const gewinn = Math.max(0, wochenSchnitt(z));
    // Ein Schnäppchen ist es auch, wenn Kasse und Flugzeuge allein schon mehr wert sind als der Kaufpreis.
    // Auch ihre Beteiligungen sind etwas wert (vorsichtig gerechnet: 80 % vom Kurs).
    const beteiligt = Object.entries(z.anteile || {}).reduce((x, [w, p]) => x + (st.airlines[w] && !st.airlines[w].weg ? kurs(st, w) * p * 0.8 : 0), 0);
    const nutzen = gewinn + Math.max(0, kasse + flotte + beteiligt - kosten) / 60;
    return { kosten: Math.max(100000, kosten - kasse), nutzen, fehlt };
  }
  // In einem Satz, für die Börse: So sieht man, was ein Rivale vorhat.
  function kiPlanText(st, aid) {
    const a = st.airlines[aid];
    if (!a || a.weg || aid === SPIELER) return "";
    const ki = kiVon(a), p = ki.plan;
    if (a.geld < 0) return "Ist knapp bei Kasse.";
    if (ki.einstieg) return (ki.einstieg.revier ? "Verteidigt ihr Revier in " + STADT[ki.einstieg.revier].name + ": will" : "Will") + " ab Tag " + ki.einstieg.ab + " " + streckenName(ki.einstieg.plan.a, ki.einstieg.plan.b) + " fliegen.";
    if (ki.laune === "schlecht") return "Macht Verlust und räumt auf.";
    if (p && p.art === "drehkreuz") return "Spart auf ein Drehkreuz in " + STADT[p.stadt].name + ".";
    if (p && p.art === "uebernahme" && st.airlines[p.ziel] && !st.airlines[p.ziel].weg) return p.ziel === SPIELER ? "Kauft Anteile an deiner Airline." : "Kauft Anteile an " + st.airlines[p.ziel].name + ".";
    if (ki.abwehr && tagVon(st) - ki.abwehr < 10) return "Kauft eigene Anteile zurück.";
    if (p && p.art === "flugzeug") return "Spart auf " + (TYPEN[p.typ].gruppe === "lang" ? "ein Langstreckenflugzeug" : "ein größeres Flugzeug") + ".";
    if (p && p.art === "tilgen") return "Zahlt Schulden zurück.";
    return a.geld > kiReserve(a) + TYPEN.libelle.preis ? "Sucht neue Linien." : "Hält das Geld zusammen.";
  }
  // Pflege: Ein Rivale sieht sich ein paar seiner Linien genau an. Preis ändern? Gate oder Vorfeld? Umziehen? Aufgeben?
  // Etablierte Rivalen vergleichen zusätzliche Frequenzen mit einem Typwechsel im Kernnetz.
  function kernInvestition(st, aid) {
    const a = st.airlines[aid], rg = rechnung(st);
    const budget = a.geld - kiReserve(a);
    if (budget <= 0) return null;
    let beste = null;
    function bewerten(plan, kosten, art) {
      if (kosten <= 0 || kosten > budget) return;
      const netto = wirkung(st, aid, plan).delta;
      if (netto <= 3000 || kosten / netto >= 70) return;
      if (!beste || netto - kosten / 70 > beste.netto - beste.kosten / 70) {
        beste = { art, plan, kosten, netto };
      }
    }
    const maerkte = new Set();
    for (const f of a.flotte) {
      const e = rg.linien[f.id];
      if (!f.linie || !e || e.auslastung < 0.90 || e.gewinn <= 0) continue;
      const markt = paar(f.linie.a, f.linie.b);
      for (const typ of KI_TYPEN) {
        if (TYPEN[typ].sitze > TYPEN[f.typ].sitze && !tauschGrund(st, aid, f.id, typ)) {
          bewerten(tauschPlan(a, f, typ), tauschPreis(f, typ), "tausch");
        }
        if (maerkte.has(markt) || TYPEN[typ].preis > budget) continue;
        const plan = {...f.linie, typ};
        if (f.linie.sitze) plan.sitze = tauschPlan(a, f, typ).sitze;
        for (const [ort, seite] of [[plan.a,"pa"], [plan.b,"pb"]]) {
          if (!frei(st,ort,plan[seite],aid)) plan[seite] = plan[seite] === "gate" ? "vorfeld" : "gate";
        }
        if (!pruefen(st, aid, plan)) bewerten(plan, TYPEN[typ].preis, "frequenz");
      }
      maerkte.add(markt);
    }
    return beste;
  }
  function kiPflegen(st, aid, tag) {
    const a = st.airlines[aid], C = charakter(a), g = GEGNER[st.gegner];
    let rg = rechnung(st);
    const geduld = C.geduld + Math.round((1 - g.klug) * 6);
    // Die schwächsten zuerst, dazu eine beliebige (so kommt jede mal dran).
    const linien = a.flotte.filter((f) => f.linie && rg.linien[f.id] && tag - (f.seit || 0) >= 2);
    linien.sort((x, y) => rg.linien[x.id].gewinn - rg.linien[y.id].gewinn);
    const blick = linien.slice(0, 1 + Math.round(g.klug * 2));
    if (linien.length > blick.length) blick.push(linien[blick.length + Math.floor(zufall(st) * (linien.length - blick.length))]);
    for (const f of blick) {
      const e = rechnung(st).linien[f.id];
      if (!e) continue;
      // Ein Preiskampf kühlt nach zwei Wochen ab: Dann wird neu gerechnet.
      const streit = f.kiStreit && tag - f.kiStreit <= 14;
      if (f.kiStreit && !streit) delete f.kiStreit;
      // 1. Einstellung prüfen. Geändert wird nur, wenn es spürbar mehr bringt (Menschen sind träge).
      if (!streit) {
        const r = kiBesteEinstellung(st, aid, { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id }, zufall(st) < g.klug * 0.6);
        const gesehen = r ? r.delta + kiIrrtum(st, aid, f.typ, g.fehler * 0.4) : 0;
        if (r && gesehen > 1500 + Math.abs(e.gewinn) * 0.05) {
          if (a.hq) { linieAnlegen(st,aid,r.plan); continue; }
          f.linie = linienDaten(r.plan, f.linie);
          geaendert(st);
          continue;
        }
      }
      // 2. Macht die Linie schon länger Verlust: Gibt es eine bessere Strecke für das Flugzeug? Sonst verkaufen.
      if ((f.verlust || 0) >= geduld) {
        const neu = kiLinieSuchen(st, aid, { fid: f.id });
        if (neu && neu.delta > 2000) { linieAnlegen(st, aid, neu.plan); f.verlust = 0; }
        else if ((f.verlust || 0) >= geduld * 1.5 || a.geld < kiReserve(a)) flugzeugVerkaufen(st, aid, f.id);
      } else if (e.gewinn > 0 && e.auslastung < 0.5 && zufall(st) < g.klug * 0.5) {
        // 3. Halb leer, aber im Plus: Kluge Rivalen schauen, ob das Flugzeug woanders deutlich mehr bringt.
        const neu = kiLinieSuchen(st, aid, { fid: f.id });
        if (neu && neu.delta > Math.max(5000, e.gewinn * 0.5)) linieAnlegen(st, aid, neu.plan);
      } else if (e.gewinn > 0 && e.auslastung > 0.92 && tag - (f.seit || 0) >= 10 && zufall(st) < 0.15 + g.klug * 0.35) {
        // 4. Immer voll: Ein größeres Flugzeug auf dieselbe Linie, wenn es sich in absehbarer Zeit bezahlt macht.
        const groesser = KI_TYPEN.filter((t) => TYPEN[t].sitze > TYPEN[f.typ].sitze && !tauschGrund(st, aid, f.id, t)).slice(0, 2);
        let best = null;
        for (const t of groesser) {
          const preis = tauschPreis(f, t);
          if (a.geld - preis < kiReserve(a)) continue;
          const netto = wirkung(st, aid, tauschPlan(a, f, t)).delta;
          if (a.kernprofil && netto <= preis / 70) continue;
          const mehr = netto + kiIrrtum(st, aid, t, g.fehler * 0.4);
          if (mehr > 3000 && preis / mehr < 70 && (!best || preis / mehr < best.tage)) best = { t, tage: preis / mehr };
        }
        if (best) flugzeugTauschen(st, aid, f.id, best.t);
      }
    }
    for (const f of freieFlugzeuge(a)) if (!kiNeueLinie(st, aid, { fid: f.id })) flugzeugVerkaufen(st, aid, f.id);
  }
  // Wofür gibt der Rivale als Nächstes Geld aus? Er stellt die Möglichkeiten nebeneinander. Jede hat Kosten und einen
  // Nutzen pro Tag, daraus die Rendite. Der Charakter gewichtet (der Aufkäufer mag Aktien, der Vorsichtige tilgt gern).
  function kiMoeglichkeiten(st, aid, tag) {
    const a = st.airlines[aid], C = charakter(a), g = GEGNER[st.gegner], ki = kiVon(a);
    const rg = rechnung(st);
    const out = [];
    const sehen = (o) => {
      o.rendite=o.nutzen/Math.max(1,o.kosten);
      // Ein gekauftes Streckennetz ist eine betriebliche Investition. Auch
      // Rivalen mit geringer Börsenneigung vergleichen es mit neuen Linien.
      const neigung=a.hq && o.art==="aktien" && !o.anlage
        ? 0.75+0.25*C.neigung.aktien : (C.neigung[o.art] || 1);
      o.gefuehl=o.rendite*neigung*(o.zug || 1)*(1+(zufall(st)-0.5)*2*g.fehler*0.6);
      out.push(o);
    };
    const rahmen = Math.max(0, kreditRahmen(st, aid) - a.kredit) * C.mut * 0.6;
    const hoechstens = a.geld - kiReserve(a) + rahmen;
    // Eine reiche Airline hat mehr Planer: Sie sieht sich mehr Strecken an (siehe kiTatenGeld).
    const weit = 1 + REGELN.kiBlickeJe * Math.min(REGELN.kiTatenMax, Math.floor(Math.max(0, a.geld - kiReserve(a)) / REGELN.kiTatenGeld));
    // Neue Linie: einmal mit dem Geld, das da ist, und einmal mit dem, worauf man sparen könnte.
    const jetzt = kiLinieSuchen(st, aid, { budget: Math.max(0, hoechstens), weit });
    if (jetzt && jetzt.delta > 0) sehen({ art: "linie", kosten: jetzt.preis, nutzen: jetzt.delta, plan: jetzt.plan });
    if (zufall(st) < 0.3 + 0.4 * C.mut) {
      const traum = kiLinieSuchen(st, aid, { budget: Math.max(hoechstens, 0) * 2.5 + 2000000 });
      if (traum && traum.delta > 0 && traum.preis > Math.max(0, hoechstens)) sehen({ art: "linie", kosten: traum.preis, nutzen: traum.delta, plan: traum.plan, sparen: { art: "flugzeug", typ: traum.plan.typ } });
    }
    // Dem Geld folgen: Strecken, auf denen andere gut verdienen. Nur ein angekündigter Einstieg auf einmal.
    if (!ki.einstieg) for (const c of kiChancen(st, aid, Math.max(0, hoechstens))) sehen({ art: "einstieg", kosten: c.preis, nutzen: c.delta, plan: c.plan, zug: Math.pow(c.dick, g.reaktion) });   // dicke Strecken locken, je Stufe stärker
    // Volle Linie: ein zweites Flugzeug dazu, gleich groß oder eine Nummer größer. Gerechnet wird, was unterm Strich
    // für die ganze Airline dazukommt (das erste Flugzeug verliert ja Gäste an das zweite).
    const voll = a.flotte.filter((f) => f.linie && rg.linien[f.id] && rg.linien[f.id].auslastung > 0.9 && rg.linien[f.id].gewinn > 0)
      .sort((x, y) => rg.linien[y.id].nachfrage / rg.linien[y.id].kap - rg.linien[x.id].nachfrage / rg.linien[x.id].kap).slice(0, 2);
    for (const f of voll) {
      const i = KI_TYPEN.indexOf(f.typ);
      for (const typ of [f.typ, KI_TYPEN[i + 1]]) {
        if (!typ || !kannStrecke(typ, f.linie.a, f.linie.b)) continue;
        const r = kiBesteEinstellung(st, aid, { a: f.linie.a, b: f.linie.b, typ }, zufall(st) < g.klug);
        if (r && r.delta > 0 && !pruefen(st, aid, { ...r.plan, fid: "x" })) sehen({ art: "zweit", kosten: TYPEN[typ].preis, nutzen: r.delta + kiIrrtum(st, aid, typ, g.fehler * 0.5), plan: r.plan });
      }
    }
    // Drehkreuz: dort, wo viele eigene Linien zusammenlaufen.
    const hubs = drehkreuzeVon(st, aid).length;
    // Höchstens REGELN.kiDrehkreuze Drehkreuze je Rivale. Und solange der Spieler noch keins hat, bleibt auf jedem Kontinent ein großer
    // Flughafen frei, sonst wäre sein Ziel "erstes Drehkreuz" dort nicht mehr zu schaffen (in Ozeanien gibt es nur vier).
    const spielerOhne = !drehkreuzeVon(st, SPIELER).length;
    const letzter = (s) => spielerOhne && ALLE.filter((c) => c.r === STADT[s].r && c.k >= 2 && !flughafen(st, c.id).drehkreuz).length <= 1;
    if (!a.hq && hubs < REGELN.kiDrehkreuze) {
      const zahl = {};
      for (const f of a.flotte) if (f.linie) for (const s of [f.linie.a, f.linie.b]) zahl[s] = (zahl[s] || 0) + 1;
      const orte = Object.keys(zahl).filter((s) => zahl[s] >= REGELN.drehkreuzLinien && STADT[s].k >= 2 && !flughafen(st, s).drehkreuz && !letzter(s)).sort((x, y) => zahl[y] - zahl[x]).slice(0, 2);
      for (const s of orte) sehen({ art: "drehkreuz", kosten: drehkreuzPreis(st, aid, s), nutzen: kiDrehkreuzNutzen(st, aid, s), stadt: s, sparen: { art: "drehkreuz", stadt: s } });
    }
    // Übernahme: kleinere Airlines vom eigenen Kontinent, oder eine, an der man schon beteiligt ist.
    const dran = ki.plan && ki.plan.art === "uebernahme" ? ki.plan.ziel : null;
    // Nach einer Übernahme ist erst einmal Ruhe: Die neue Flotte will eingegliedert sein.
    const satt = ki.uebernahme && tag - ki.uebernahme < 90;
    const boerse = boerseOffen(st, aid);
    if (!a.hq && boerse && (dran || (!satt && zufall(st) < C.aktien))) {
      const wert = firmenwert(st, aid);
      const ziele = st.reihenfolge.filter((x) => x !== aid && x !== SPIELER && !st.airlines[x].weg && (x === dran || (firmenwert(st, x) < wert * 0.25 && (st.airlines[x].r === a.r || anteil(st, aid, x) > 0))));
      ziele.sort((x, y) => (y === dran) - (x === dran) || firmenwert(st, x) - firmenwert(st, y));
      for (const z of ziele.slice(0, 3)) {
        const r = kiUebernahmeRechnen(st, aid, z);
        // Wer schon dabei ist, bleibt eher dabei.
        if (r && r.nutzen > 0) sehen({ art: "aktien", kosten: r.kosten, nutzen: r.nutzen * (z === dran ? 1.3 : 1), ziel: z, fehlt: r.fehlt });
      }
    }
    // Anteile am Spieler. Liegt die Mehrheit an der Börse, wird er bewertet wie jede andere Airline, auch wenn er gar nicht
    // fliegt und nur Geld und Beteiligungen hat. Sonst sind seine Anteile eine Geldanlage wegen der Dividende.
    const frei2 = st.aktien[SPIELER].halter.boerse || 0;
    if (!a.hq && boerse && boerseOffen(st, SPIELER) && frei2 > 0 && g.jagd > 0 && (dran === SPIELER || zufall(st) < g.jagd * (C.aktien + 0.25))) {
      const p = st.airlines[SPIELER];
      const r = kiUebernahmeRechnen(st, aid, SPIELER);
      if (r && r.nutzen > 0) sehen({ art: "aktien", kosten: r.kosten, nutzen: r.nutzen * (dran === SPIELER ? 1.3 : 1), ziel: SPIELER, fehlt: r.fehlt });
      else if (!r) {
        const div = (Math.max(0, wochenSchnitt(p)) * REGELN.dividende) / 100;        // pro Prozent und Tag
        sehen({ art: "aktien", kosten: kurs(st, SPIELER), nutzen: div * 2.5, ziel: SPIELER, fehlt: Math.min(frei2, 5) });
      }
    }
    if (a.hq && boerse) {
      for (const z of st.reihenfolge) {
        if (z === aid || st.airlines[z].weg || !aktienKaufbar(st,aid,z)) continue;
        const kauf = kiUebernahmeRechnen(st,aid,z);
        if (kauf && kauf.nutzen>0 && kauf.kosten <= Math.max(0,hoechstens)*2) {
          sehen({art:"aktien",kosten:kauf.kosten,nutzen:kauf.nutzen*(z===dran ? 1.3 : 1),ziel:z,fehlt:kauf.fehlt});
          continue;
        }
        const stueck = Math.min(5,anteil(st,"boerse",z),20-anteil(st,aid,z));
        if (stueck<=0) continue;
        const kosten=kaufKosten(st,aid,z,stueck).kosten;
        const ertrag=Math.max(0,wochenSchnitt(st.airlines[z]))*stueck/100;
        const ertragswert=ertrag*(REGELN.dividende+0.5*(1-REGELN.dividende));
        const substanz=Math.max(0,firmenwert(st,z)*stueck/100-kosten);
        if (kosten<=Math.max(0,a.geld-kiReserve(a))*0.25) sehen({art:"aktien",kosten,nutzen:ertragswert+substanz/120,ziel:z,fehlt:stueck,anlage:true});
      }
    }
    // Schulden tilgen: spart Zinsen. Vorsichtigen ist das mehr wert, als es rechnerisch bringt.
    if (a.kredit > 0) sehen({ art: "tilgen", kosten: Math.min(a.kredit, 1000000), nutzen: (kreditKostenTag(st,aid)-kreditKostenTag(st,aid,Math.max(0,a.kredit-1000000))) * (1 + 5 * (1 - C.mut)) });
    return out;
  }
  // Ein Rivale schaut auf seine Airline und macht ein, zwei Dinge. Dann ist er ein paar Tage weg.
  function kiZug(st, aid, tag) {
    const a = st.airlines[aid], C = charakter(a), g = GEGNER[st.gegner], ki = kiVon(a);
    if (a.hq) {
      // Etablierte Gründer öffnen sich bei anhaltender Stagnation einem
      // Premiumangebot. Solange die Firma aus eigener Kraft wächst, schließen sie es.
      if (a.verlauf.length>=28 && a.flotte.length && a.ki.verkaufspruefung!==Math.floor(tag/14)) {
        const damals=a.verlauf.at(-28).wert, heute=a.verlauf.at(-1).wert;
        const markt=st.reihenfolge.map(id=>st.airlines[id]).filter(x=>!x.weg && x.verlauf.length>=28);
        const aufholbar=markt.some(x=>x.verlauf.at(-1).wert>heute*2 &&
          x.verlauf.at(-1).wert>x.verlauf.at(-28).wert*1.4);
        const schwach=damals>0 && heute>0 && heute<damals*(aufholbar ? 1.25 : 1.08);
        verkaufsbereitschaftSetzen(st,aid,schwach && wochenSchnitt(a)<firmenwert(st,aid)/100);
        a.ki.verkaufspruefung=Math.floor(tag/14);
      }
      // Einen Teil des Wachstums mit Eigenkapital finanzieren. Eine bereits
      // geplante Expansion oder hohe Schulden rechtfertigen stärkere Verwässerung.
      if (a.flotte.length && !niveau(a,"finanzen") && !abteilungSperre(a,"finanzen") && a.kredit>kreditRahmen(st,aid)*0.4 &&
          a.geld>ABTEILUNGEN.finanzen.stufen[0].preis && anteil(st,aid,aid)>55) abteilungKaufen(st,aid,"finanzen");
      // Für eine Übernahme braucht es die Finanzabteilung, und die gibt es erst ab 20 Flugzeugen: Vorher baut niemand dafür vor.
      if (a.hq<3 && a.flotte.length && (niveau(a,"finanzen") || a.flotte.length>=REGELN.finanzenAbFlotte) && a.geld>kiReserve(a)+HQ_STUFEN[a.hq].preis) {
        // Ein Käufer darf die Zentrale wie der Spieler vor Erreichen der Flottengrenze ausbauen.
        const hqKosten=HQ_STUFEN.slice(a.hq,3).reduce((sum,x)=>sum+x.preis,0);
        const finanzKosten=ABTEILUNGEN.finanzen.stufen.slice(niveau(a,"finanzen")).reduce((sum,x)=>sum+x.preis,0);
        const fix=HQ_STUFEN[2].unterhalt-HQ_STUFEN[a.hq-1].unterhalt;
        const budget=a.geld-kiReserve(a)-hqKosten-finanzKosten;
        if (budget>0 && wochenSchnitt(a)>2*fix && st.reihenfolge.some(id=>{
          const z=st.airlines[id];
          if (id===aid || z.weg || !z.flotte.length || (!z.verkaufsbereit && anteil(st,"boerse",id)<51)) return false;
          const preis=Math.max(kurs(st,id)*100,firmenwert(st,id))*0.75;
          const ertrag=Math.max(wochenSchnitt(z),0.55*wochenSchnitt(a)*z.flotte.length/a.flotte.length);
          return preis<budget && ertrag>fix+(preis+hqKosten+finanzKosten)/100;
        })) hqAusbauen(st,aid);
      }
      const betrieb = betriebsAusbau(st, aid);
      if (betrieb) abteilungKaufen(st, aid, betrieb.id);
      else if (a.flotte.length && a.geld > 1500000) {
        const reihenfolge = C.aktien >= 0.1
          ? ["finanzen","analyse","wartung","tanklager","business","eco","kueche","schulung","first"]
          : C.gross ? ["business","kueche","eco","schulung","wartung","first","analyse","finanzen","tanklager"]
          : ["wartung","tanklager","analyse","finanzen","eco","business","schulung","kueche","first"];
        const id = reihenfolge.find(id => {
          if (betriebsRabatt[id]) return false;
          const neu = ABTEILUNGEN[id].stufen[niveau(a,id)];
          return neu && !abteilungSperre(a,id) && neu.preis < a.geld * 0.12;
        });
        if (id) abteilungKaufen(st, aid, id);
      }
      if (!a.flotte.length) {
        const erste = angebote(st, a.r, aid)[0];
        if (erste) linieAnlegen(st, aid, erste.plan);
        else {
          // Ein zu dünner Heimatmarkt lässt immer noch einen Start an anderen Flughäfen zu.
          const orte=ALLE.filter(c=>c.r===a.r);
          let best;
          for (let i=0;i<16;i++) {
            const von=orte[Math.floor(zufall(st)*orte.length)].id;
            const nach=orte[Math.floor(zufall(st)*orte.length)].id;
            if (von===nach || !kannStrecke("libelle",von,nach)) continue;
            const plan={a:von,b:nach,pa:frei(st,von,"vorfeld",aid)?"vorfeld":"gate",pb:frei(st,nach,"vorfeld",aid)?"vorfeld":"gate",typ:"libelle"};
            if (pruefen(st,aid,plan)) continue;
            const delta=schnell(st,aid,von,nach,plan.typ,plan.pa,plan.pb);
            if (delta>fixkosten(st,a) && (!best || delta>best.delta)) best={delta,plan};
          }
          if (best) linieAnlegen(st,aid,best.plan);
        }
        return;
      }
      if (a.flotte.length >= flottenGrenze(st, aid).max && HQ_STUFEN[a.hq]?.preis + TYPEN.libelle.preis < a.geld) hqAusbauen(st, aid);
      if (a.basis && !frei(st, a.basis, "gate", aid) && a.geld > gateKosten(a) + TYPEN.libelle.preis) gateAnbauen(st, aid);
    }
    const schnitt = wochenSchnitt(a);
    ki.laune = schnitt < 0 ? "schlecht" : a.geld > kiReserve(a) * 2 + 2000000 ? "gut" : "normal";
    if (a.kernprofil && tag >= (ki.kapazitaetAb || 7)) {
      ki.kapazitaetAb = tag + 7;
      const wahl = kernInvestition(st, aid);
      if (wahl?.art === "tausch") flugzeugTauschen(st, aid, wahl.plan.fid, wahl.plan.typ);
      else if (wahl) linieAnlegen(st, aid, wahl.plan);
    }
    // 1. Erst die eigenen Linien pflegen.
    kiPflegen(st, aid, tag);
    if (a.geld < 0) return;
    // 2. Ärger über den Spieler: Wer auf meiner Strecke fliegt, bekommt eine Antwort. Nicht jeder, nicht immer, und
    //    nur, wenn es nicht zu weh tut.
    ki.aerger = ki.aerger.filter((x) => tag - x.tag <= 12);
    const streit = ki.aerger.shift();
    if (streit && zufall(st) < C.streit * g.reaktion) {
      const f = a.flotte.find((x) => x.linie && paar(x.linie.a, x.linie.b) === streit.paar);
      const ausloeser = streit.ausloeser || SPIELER;
      const andere = st.airlines[ausloeser];
      if (f && andere && !andere.weg && fliegtDort(st, ausloeser, f.linie.a, f.linie.b)
        && (rechnung(st).linien[f.id]?.auslastung ?? 1) <= 0.90) {
        const sichtbar = fliegtDort(st, SPIELER, f.linie.a, f.linie.b);
        const grund = ausloeser === SPIELER ? "du dort auch fliegst" : andere.name + " dort eingestiegen ist";
        const name = `${STADT[f.linie.a].name}–${STADT[f.linie.b].name}`;
        const schmerz = C.streit * 6000 * TYPEN[f.typ].groesse;       // so viel Gewinn am Tag ist ihm der Kampf wert
        if (C.gross) {
          // Edle Airlines kämpfen nicht über den Preis, sie ziehen ans Gate.
          const plan = { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id, stufe: f.linie.stufe, pa: frei(st, f.linie.a, "gate", aid) ? "gate" : f.linie.pa, pb: frei(st, f.linie.b, "gate", aid) ? "gate" : f.linie.pb };
          if ((plan.pa !== f.linie.pa || plan.pb !== f.linie.pb) && wirkung(st, aid, plan).delta > -schmerz) {
            if (a.hq) linieAnlegen(st,aid,plan);
            else { f.linie.pa = plan.pa; f.linie.pb = plan.pb; }
            f.kiStreit = tag; geaendert(st);
            st.beiStreckenreaktion?.("gate", ausloeser);
            if (sichtbar) melden(st, { art: "preiskampf", aid, text: `${a.name} zieht auf ${name} ans Gate, weil ${grund}.` });
          }
        } else if (!a.preissteuerung?.aktiv) {
          const plan = { ...f.linie, typ: f.typ, fid: f.id, stufe: "angreifen" };
          if (a.hq) plan.ticketpreis = Math.round(ticket(entfernung(f.linie.a, f.linie.b)) * STUFEN.angreifen.preis);
          const bisher = f.linie.ticketpreis ?? ticket(entfernung(f.linie.a, f.linie.b)) * STUFEN[f.linie.stufe || "normal"].preis;
          const senktPreis = a.hq ? plan.ticketpreis < bisher : f.linie.stufe !== "angreifen";
          if (senktPreis && wirkung(st, aid, plan).delta > -schmerz) {
            if (a.hq) f.linie.ticketpreis = plan.ticketpreis;
            f.linie.stufe = "angreifen"; f.kiStreit = tag; geaendert(st);
            st.beiStreckenreaktion?.("preis", ausloeser);
            if (sichtbar) melden(st, { art: "preiskampf", aid, text: `${a.name} senkt die Preise auf ${name}, weil ${grund}.` });
          }
        }
      }
    }
    // 2b. Revier verteidigen: Wer an meinen wichtigen Flughäfen gut verdient, bekommt Konkurrenz.
    kiRevier(st, aid, tag);
    // 3. Abwehr: Hält jemand viele meiner Anteile, kaufe ich zurück. Aber nie so viel, dass eine Übernahme unmöglich wird.
    const h = st.aktien[aid].halter;
    const fremde = Object.entries(h).filter(([w]) => w !== aid && w !== "boerse").sort((x, y) => y[1] - x[1]);
    const andere = fremde.filter(([w]) => w !== SPIELER).reduce((x, y) => x + y[1], 0);
    const grenze = a.hq ? 60 : 45 - andere;
    if (fremde.length && fremde[0][1] >= 10 && (h[aid] || 0) < grenze && (h.boerse || 0) > 0 && zufall(st) < C.abwehr * g.abwehr) {
      let pct = Math.min(h.boerse, grenze - (h[aid] || 0), 2 + Math.round(zufall(st) * 3));
      while (pct > 0.5 && kaufKosten(st, aid, aid, pct).kosten > a.geld - kiReserve(a) * 0.3) pct = r2(pct / 2);
      if (pct > 0.5 && aktienKaufen(st, aid, aid, pct).ok) {
        ki.abwehr = tag;
        if (fremde[0][0] === SPIELER) melden(st, { art: "abwehr", aid, text: `${a.name} kauft eigene Anteile zurück, weil du schon ${Math.round(fremde[0][1])} % hältst.` });
      }
    }
    // 4. Fremde Anteile ohne Plan: Braucht er Geld für Besseres, gehen sie nach und nach zurück an die Börse.
    const dran = ki.plan && ki.plan.art === "uebernahme" ? ki.plan.ziel : null;
    if (a.geld < kiReserve(a) + TYPEN.libelle.preis) {
      const liegt = Object.entries(a.anteile || {}).filter(([x]) => x !== dran && st.airlines[x] && !st.airlines[x].weg)[0];
      if (liegt) aktienVerkaufen(st, aid, liegt[0], Math.min(liegt[1], 5));
    }
    // 5. Geld ausgeben: abwägen. Wer gerade Verlust macht, räumt erst auf.
    if (ki.laune === "schlecht") { if (ki.plan && ki.plan.art !== "uebernahme") ki.plan = null; return; }
    if (ki.plan && tag - ki.plan.seit > 60) {
      // Aufgegeben. Bei einer Übernahme gehen die Anteile wieder an die Börse (siehe 4.).
      ki.plan = null;
    }
    // Wer mehrere eigene Flieger aus Gewinnen bezahlen kann, prüft häufiger Investitionen.
    // Auch dann gelten dieselbe Renditehürde, Reserven und Preise wie bisher.
    const freieKasse = Math.max(0, a.geld - kiReserve(a));
    // Mitwachsen (Florian, 2026-11-30): Eine große, reiche Airline hat mehr Leute, die Linien planen. Je kiTatenGeld freier
    // Kasse eine Tat mehr, höchstens kiTatenMax dazu. Ohne das blieben die Rivalen bei etwa 70 Flugzeugen stehen und
    // schütteten den Rest aus, während der Spieler immer weiter wuchs.
    const mehr = Math.min(REGELN.kiTatenMax, Math.floor(freieKasse / REGELN.kiTatenGeld));
    const taten = 1 + (ki.laune === "gut" ? 1 : 0) + (a.groesse >= 4 ? 1 : 0) + mehr;
    // Was sich nicht in so vielen Tagen bezahlt macht, lässt er bleiben. Mutige rechnen großzügiger.
    const huerde = 1 / (55 + 70 * C.mut);
    const investitionsdruck = Math.min(1, freieKasse / TYPEN.a320.preis) * Math.min(1, Math.max(0, schnitt) / 100000);
    const pruefchance = (a.hq ? 0.25 + 0.55*g.klug : 0) + 0.85 * g.wachstum + 0.55 * g.klug * investitionsdruck;
    for (let t = 0; t < taten; t++) {
      if (zufall(st) > pruefchance) continue;
      const liste = kiMoeglichkeiten(st, aid, tag).filter((o) => o.gefuehl > (o.anlage ? REGELN.kreditZins*1.25 : huerde) || o.art === "tilgen").sort((x, y) => y.gefuehl - x.gefuehl);
      if (!liste.length) { if (ki.plan && ki.plan.art !== "uebernahme") ki.plan = null; break; }
      const frei2 = a.geld - kiReserve(a);
      const rahmen = Math.max(0, kreditRahmen(st, aid) - a.kredit) * C.mut * 0.6;
      const beste = liste[0];
      const kostet = (o) => (o.art === "aktien" && !o.anlage && gruenderPaket(st,aid,o.ziel)>0 ? o.kosten : o.art === "aktien" ? Math.min(o.kosten, kurs(st, o.ziel) * 2) : o.kosten);     // Aktien kauft man in Stücken
      let wahl = null;
      if (kostet(beste) <= frei2 + rahmen) wahl = beste;
      else {
        // Das Beste ist noch zu teuer: darauf sparen. Etwas Kleineres nur, wenn es fast so gut ist.
        if (beste.sparen) ki.plan = { ...beste.sparen, seit: ki.plan && ki.plan.art === beste.sparen.art ? ki.plan.seit : tag };
        wahl = liste.find((o) => kostet(o) <= frei2 && o.gefuehl >= beste.gefuehl * 0.75) || null;
      }
      const minimum=C.mut>=0.75 ? 35 : 51;
      if (!wahl && a.hq && beste.art==="linie" && beste.nutzen>0 &&
          finanzierungsVergleich(st,aid,kostet(beste)-frei2,56,minimum)?.empfehlung) wahl=beste;
      if (!wahl) break;
      if (wahl.art === "einstieg") { kiEinstiegPlanen(st, aid, wahl.plan, tag); continue; }
      if (kostet(wahl)>a.geld-kiReserve(a) && wahl.art!=="tilgen") {
        const bedarf=kostet(wahl)-(a.geld-kiReserve(a));
        if (a.hq) { if (!kiFinanzieren(st,aid,bedarf,minimum)) break; }
        else kreditAufnehmen(st,aid,runde(bedarf,REGELN.kreditSchritt)+REGELN.kreditSchritt);
      }
      if (wahl.art === "linie" || wahl.art === "zweit") {
        if (linieAnlegen(st, aid, wahl.plan).ok && ki.plan && ki.plan.art === "flugzeug") ki.plan = null;
      } else if (wahl.art === "drehkreuz") {
        if (drehkreuzKaufen(st, aid, wahl.stadt).ok) ki.plan = null;
      } else if (wahl.art === "tilgen") {
        if (frei2 > 0) tilgen(st, aid, Math.min(frei2, wahl.kosten));
        if (!ki.plan) ki.plan = { art: "tilgen", seit: tag };
        if (a.kredit <= 0 && ki.plan.art === "tilgen") ki.plan = null;
      } else if (wahl.art === "aktien") {
        let paket;
        if (a.hq && !wahl.anlage && gruenderPaket(st,aid,wahl.ziel)>0) paket=wahl.fehlt;
        else if (a.hq) paket = wahl.anlage ? wahl.fehlt : Math.max(5,Math.floor(frei2/kurs(st,wahl.ziel)));
        else paket = wahl.ziel===SPIELER ? 1+Math.round(zufall(st)*2) : 2+Math.round(zufall(st)*4);
        let pct=Math.min(aktienKaufbar(st,aid,wahl.ziel),wahl.fehlt,paket);
        while (pct > 0.5 && kaufKosten(st, aid, wahl.ziel, pct).kosten > a.geld - kiReserve(a) * 0.5) pct = r2(pct / 2);
        if (pct > 0.5 && aktienKaufen(st, aid, wahl.ziel, pct).ok) {
          if (wahl.anlage) {
            if (wahl.ziel===SPIELER) melden(st,{art:"aktienkauf",aid,text:`${a.name} hält jetzt ${anteil(st,aid,SPIELER)} % deiner Airline.`});
            continue;
          }
          if (!st.airlines[wahl.ziel].weg) ki.plan = { art: "uebernahme", ziel: wahl.ziel, seit: ki.plan && ki.plan.art === "uebernahme" && ki.plan.ziel === wahl.ziel ? ki.plan.seit : tag };
          else { ki.plan = null; ki.uebernahme = tag; }
          if (wahl.ziel === SPIELER && !st.ende) melden(st, { art: "aktienkauf", aid, text: `${a.name} kauft ${pct.toLocaleString("de-DE")} % deiner Airline und hält jetzt ${anteil(st, aid, SPIELER).toLocaleString("de-DE")} %.` });
        } else break;
      }
    }
    // Ein Übernahmeplan, der nicht mehr aufgeht, wird fallen gelassen.
    if (ki.plan && ki.plan.art === "uebernahme") {
      const z = st.airlines[ki.plan.ziel];
      if (!z || z.weg || ((a.hq || ki.plan.ziel !== SPIELER) && anteil(st, aid, ki.plan.ziel) + aktienKaufbar(st, aid, ki.plan.ziel) < REGELN.mehrheit)) ki.plan = null;
    }
  }
  function kiDienst(st, a, tag) {
    const takt = Math.ceil(GEGNER[st.gegner].takt * 3);
    if (tag < (a.dienstPruefung || takt)) return;
    a.dienstPruefung = tag + takt;
    const aktiv = a.flotte.filter(f => f.linie);
    if (!aktiv.length) return;
    const f = aktiv[Math.floor(zufall(st)*aktiv.length)];
    const lang = entfernung(f.linie.a,f.linie.b) >= 3000;
    const klasse = f.kabine.business && zufall(st)<0.4 ? (lang?"langBusiness":"kurzBusiness") : (lang?"langEco":"kurzEco");
    const art = zufall(st)<0.5 ? "sitz":"essen", alt = a.dienst[klasse][art];
    const stil = charakter(a).service, min = stil==="premium"?1:0, max=stil==="billig"?1:2;
    const neu = alt + (alt<=min ? 1 : alt>=max ? -1 : zufall(st)<0.5 ? -1 : 1);
    const vorher = rechnung(st).airlines[a.id].gewinn;
    dienstSetzen(st,a.id,klasse,art,neu);
    if (rechnung(st).airlines[a.id].gewinn < vorher + 1500) dienstSetzen(st,a.id,klasse,art,alt);
    else melden(st,{art:"service",aid:a.id,text:a.name+" ändert "+KABINENDIENST[klasse].name+" auf "+KABINENDIENST[klasse][art][neu]+"."});
  }
  function kiTag(st, tag) {
    const g = GEGNER[st.gegner];
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER) continue;
      const a = st.airlines[aid];
      if (a.weg) continue;
      const ki = kiVon(a);
      if (a.geld < 0) kiGeldnot(st, aid);
      kiEinstiegAusfuehren(st, aid, tag);
      if (tag < ki.zug) continue;
      if (st.lizenzspiel) {
        const { naechste } = lizenzStand(a);
        if (naechste && a.geld >= naechste.preis + TYPEN.libelle.preis) lizenzKaufen(st, aid, a.lizenz + 1);
        if (!a.basis && a.lizenz === 3) {
          const hubs = ALLE.filter(c => c.k === 3 && linienAm(st, aid, c.id));
          hubs.sort((x,y) => linienAm(st,aid,y.id) - linienAm(st,aid,x.id));
          if (hubs.length) homebaseSetzen(st,aid,hubs[0].id);
        }
      }
      if (a.hq && standortFrei(a)) {
        const verkehr = {};
        for (const f of a.flotte) if (f.linie) {
          const rt = rechnung(st).linien[f.id]?.takt.rt || 0;
          for (const s of [f.linie.a,f.linie.b]) verkehr[s] = (verkehr[s] || 0) + rt;
        }
        for (const [s,rt] of Object.entries(verkehr)) if (rt >= STANDORT.abfluege) standortVereinbaren(st,aid,s);
      }
      if (!a.hq) kiDienst(st, a, tag);
      kiZug(st, aid, tag);
      // Mal schaut er nach zwei Tagen wieder rein, mal erst nach einer Woche.
      ki.zug = tag + Math.max(1, Math.round(g.takt / charakter(a).tempo * (0.5 + zufall(st))));
    }
    // Einmal in der Woche: Wer viel mehr Geld hat, als er braucht, schüttet es an seine Anteilseigner aus.
    if (tag % 7 === 0) for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (aid === SPIELER || a.weg) continue;
      let reserve = kiReserve(a) * 3 + 6000000;
      if (a.kernprofil) {
        const plan = a.ki.plan;
        const kauf = plan?.art === "flugzeug" ? TYPEN[plan.typ]?.preis || 0
          : plan?.art === "uebernahme" && st.airlines[plan.ziel] && !st.airlines[plan.ziel].weg
            ? kaufKosten(st,aid,plan.ziel,Math.max(0,REGELN.mehrheit-anteil(st,aid,plan.ziel))).kosten : 0;
        const einstieg = TYPEN[a.ki.einstieg?.plan.typ]?.preis || 0;
        const woche = a.verlauf.slice(-7);
        const betrieb = woche.reduce((sum,t)=>sum+t.kosten,0) * 7 / Math.max(1,woche.length);
        reserve = Math.max(kiReserve(a),betrieb) + Math.max(kauf,einstieg);
      }
      const zuviel = a.geld - a.kredit - reserve;
      if (zuviel > 0) {
        let ausschuettung = zuviel;
        if (a.kernprofil) {
          const spieler = st.airlines[SPIELER];
          const maerkte = new Set(spieler.flotte.filter(f => f.linie).map(f => paar(f.linie.a, f.linie.b)));
          const konkurrenz = spieler.flotte.length >= 5 && a.flotte.some(f => f.linie && maerkte.has(paar(f.linie.a, f.linie.b)));
          const gewinn = a.verlauf.slice(-7).reduce((summe, tag) => summe + tag.gewinn, 0);
          ausschuettung = Math.min(zuviel, Math.max(0, gewinn) * (konkurrenz ? 0.45 : 0.75));
        }
        if (ausschuettung > 0) sonderDividende(st, aid, ausschuettung);
      }
    }
  }

  // ---------- Ausbau und Versteigerung ----------
  // Wer am Flughafen schon fliegt, wird sofort gefragt (die Uhr steht). Überall sonst steht die Versteigerung ein paar
  // Tage offen: Man sieht sie auf der Karte und kann über den Flughafen mitbieten, muss aber nicht (Florian, 2026-11-30).
  function ausbauTag(st, tag) {
    const offen = st.ausschreibungen || (st.ausschreibungen = []);
    // Abgelaufene Versteigerungen: Die Rivalen bieten unter sich.
    for (const x of offen.slice()) {
      if (x.bis > tag || st.auktion) continue;
      offen.splice(offen.indexOf(x), 1);
      auktionStarten(st, x.stadt, false, x.tag);
      auktionAuto(st);
    }
    for (const s of Object.keys(st.flughaefen)) {
      const f = st.flughaefen[s];
      f.reserviert = f.reserviert.filter((r) => r.bis >= tag);
      f.vollTage = istVoll(st, s) ? f.vollTage + 1 : 0;
      if (f.vollTage < REGELN.ausbauTage || f.ausbau >= REGELN.ausbauMax || st.auktion || offen.some((x) => x.stadt === s)) continue;
      f.ausbau++;
      f.vollTage = 0;
      // Das neue Gate wird versteigert, die neuen Stellplätze sind sofort frei zu mieten.
      if (dabeiAm(st, SPIELER, s)) {
        // Ein reservierter Platz zählt bis zur Versteigerung als belegt.
        f.reserviert.push({ aid: "__auktion", art: "gate", bis: tag + 2 });
        melden(st, { art: "ausbau", stadt: s, text: `${STADT[s].name} war lange voll und baut aus: 1 Gate und 2 Stellplätze mehr.` });
        auktionStarten(st, s, true, tag);
      } else {
        const bis = tag + REGELN.auktionFrist;
        f.reserviert.push({ aid: "__auktion", art: "gate", bis: bis + 1 });
        offen.push({ stadt: s, tag, bis });
        melden(st, { art: "ausbau", stadt: s, offen: true, text: `${STADT[s].name} baut aus. Das neue Gate wird in ${REGELN.auktionFrist} Tagen versteigert. Du kannst mitbieten.` });
      }
    }
  }
  const dabeiAm = (st, aid, s) => { const b = belegung(st, s); return b.gate.concat(b.vorfeld).some((x) => x.aid === aid); };
  // Wer bietet mit? Alle, die dort schon stehen und denen ein Gate etwas bringt, dazu Rivalen, die dort hinwollen.
  function auktionStarten(st, s, mitSpieler, tag) {
    const k = STADT[s].k, g = GEGNER[st.gegner];
    const hier = [...new Set(belegung(st, s).gate.concat(belegung(st, s).vorfeld).map((x) => x.aid))].filter((aid) => !st.airlines[aid].weg);
    const max = {}, plaene = {};
    const deckel = (aid, wert) => Math.round(Math.min(wert, REGELN.auktionWert[k] * (0.5 + zufall(st)) * (0.7 + 0.6 * g.klug) * (0.6 + 0.6 * charakter(st.airlines[aid]).mut)) / REGELN.auktionSchritt[k]) * REGELN.auktionSchritt[k];
    for (const aid of hier) if (aid !== SPIELER) { const d = kiGateMehr(st, aid, s).delta; if (d > 0) max[aid] = deckel(aid, 60 * d); }
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER || hier.includes(aid) || st.airlines[aid].weg) continue;
      const x = kiGateFremd(st, aid, s);
      if (!x) continue;
      // Das Flugzeug für die neue Linie muss er auch noch bezahlen können.
      const m = Math.min(deckel(aid, 20 * x.gewinn), st.airlines[aid].geld - kiReserve(st.airlines[aid]) - flugzeugPreis(x.plan.typ));
      if (m < REGELN.auktionStart[k]) continue;
      max[aid] = Math.floor(m / REGELN.auktionSchritt[k]) * REGELN.auktionSchritt[k];
      plaene[aid] = x.plan;
    }
    const teilnehmer = [...new Set([...(mitSpieler ? [SPIELER] : []), ...hier.filter((aid) => aid === SPIELER ? mitSpieler : true), ...Object.keys(max)])];
    st.auktion = { stadt: s, art: "gate", stand: REGELN.auktionStart[k], fuehrer: null, schritt: REGELN.auktionSchritt[k], max, plaene, teilnehmer, spieler: mitSpieler, phase: "bereit", tag: tag ?? tagVon(st) };
    return st.auktion;
  }
  // Der Spieler bietet bei einer offenen Versteigerung mit: Sie beginnt jetzt, die Uhr steht.
  function mitbieten(st, s) {
    const offen = st.ausschreibungen || [];
    const x = offen.find((y) => y.stadt === s);
    if (!x || st.auktion) return false;
    offen.splice(offen.indexOf(x), 1);
    auktionStarten(st, s, true, x.tag);
    geaendert(st);
    return true;
  }
  const ausschreibung = (st, s) => (st.ausschreibungen || []).find((x) => x.stadt === s) || null;
  // Ein Rivale, der dort noch nicht fliegt: Schaut er überhaupt hin, und hätte er eine gute Linie für das Gate?
  // Wie ein Mensch: am ehesten in der eigenen Gegend, edle Airlines auch an großen Flughäfen anderswo.
  function kiGateFremd(st, aid, s) {
    const a = st.airlines[aid], g = GEGNER[st.gegner], C = charakter(a), c = STADT[s];
    if (a.geld < kiReserve(a) + 1000000 || kiVon(a).laune === "schlecht") return null;
    const blick = c.r === a.r ? 0.25 + 0.35 * g.klug : C.gross && c.k >= 2 ? 0.1 + 0.15 * g.klug : 0.03;
    if (zufall(st) >= blick) return null;
    const starts = [...new Set([a.basis || a.startort, ...drehkreuzeVon(st, aid)])].filter((x) => x !== s);
    const budget = a.geld - kiReserve(a);
    let best = null;
    for (const von of starts.slice(0, 3)) {
      if (entfernung(von, s) < 250 || a.flotte.some((f) => f.linie && paar(f.linie.a, f.linie.b) === paar(von, s))) continue;
      const pa = frei(st, von, "vorfeld", aid) ? "vorfeld" : frei(st, von, "gate", aid) ? "gate" : null;
      if (!pa) continue;
      for (const typ of KI_TYPEN) {
        if (!kannStrecke(typ, von, s) || TYPEN[typ].preis > budget) continue;
        const w = schnell(st, aid, von, s, typ, pa, "gate") + kiIrrtum(st, aid, typ, g.fehler);
        // Was sich nicht in absehbarer Zeit bezahlt macht, lässt er bleiben.
        if (w * (55 + 70 * C.mut) < TYPEN[typ].preis) continue;
        if (!best || w > best.gewinn) best = { gewinn: w, plan: { a: von, b: s, typ, pa, pb: "gate", stufe: C.stufe || "normal" } };
      }
    }
    return best;
  }
  // Ein Rivale überbietet, wenn es sich für ihn noch lohnt. true = es gab ein neues Gebot.
  function auktionKi(st) {
    const A = st.auktion;
    if (!A) return false;
    const ziel = A.fuehrer ? A.stand + A.schritt : A.stand;
    const wer = Object.keys(A.max).filter((aid) => aid !== A.fuehrer && A.max[aid] >= ziel && st.airlines[aid].geld > ziel + 500000)
      .sort((x, y) => A.max[y] - A.max[x])[0];
    if (!wer) return false;
    A.stand = ziel; A.fuehrer = wer;
    return true;
  }
  function auktionBieten(st) {
    const A = st.auktion;
    if (!A || A.fuehrer === SPIELER) return false;
    const ziel = A.fuehrer ? A.stand + A.schritt : A.stand;
    if (st.airlines[SPIELER].geld < ziel) return false;
    A.stand = ziel; A.fuehrer = SPIELER;
    return true;
  }
  function auktionAuto(st) {
    let n = 0;
    while (auktionKi(st) && n++ < 200);
    return auktionEnde(st);
  }
  function auktionEnde(st) {
    const A = st.auktion;
    if (!A) return null;
    const f = flughafen(st, A.stadt);
    f.reserviert = f.reserviert.filter((r) => r.aid !== "__auktion");
    st.auktion = null;
    if (!A.fuehrer) { geaendert(st); return { sieger: null }; }
    const a = st.airlines[A.fuehrer];
    a.geld -= A.stand;
    f.reserviert.push({ aid: A.fuehrer, art: "gate", bis: tagVon(st) + 1 });
    melden(st, { art: "versteigerung", aid: A.fuehrer, stadt: A.stadt, text: `${a.name} ersteigert das neue Gate in ${STADT[A.stadt].name} für ${Math.round(A.stand / 1000)} Tsd.` });
    if (A.fuehrer !== SPIELER) kiGateNutzen(st, A.fuehrer, A.stadt, A.plaene && A.plaene[A.fuehrer]);
    geaendert(st);
    return { sieger: A.fuehrer, preis: A.stand, stadt: A.stadt };
  }
  // Was bringt einem Rivalen ein Gate an diesem Flughafen am Tag? Er rechnet für jede Linie, die dort auf dem Vorfeld steht,
  // den Umzug durch. Bringt keiner etwas, bietet er nicht mit.
  function kiGateMehr(st, aid, stadt) {
    const a = st.airlines[aid];
    let best = { delta: 0, f: null };
    for (const f of a.flotte) {
      if (!f.linie) continue;
      const seite = f.linie.a === stadt && f.linie.pa === "vorfeld" ? "pa" : f.linie.b === stadt && f.linie.pb === "vorfeld" ? "pb" : null;
      if (!seite) continue;
      const d = wirkung(st, aid, { a: f.linie.a, b: f.linie.b, typ: f.typ, fid: f.id, pa: f.linie.pa, pb: f.linie.pb, stufe: f.linie.stufe, [seite]: "gate" }).delta;
      if (d > best.delta) best = { delta: d, f };
    }
    return best;
  }
  // Ein Rivale, der ein Gate gewonnen hat, stellt gleich die Linie darauf, der es am meisten bringt.
  // Kam er von außen, eröffnet er die Linie, für die er geboten hat.
  function kiGateNutzen(st, aid, stadt, plan) {
    const f = kiGateMehr(st, aid, stadt).f;
    const fh = flughafen(st, stadt);
    if (f) {
      if (f.linie.a === stadt) f.linie.pa = "gate"; else f.linie.pb = "gate";
      reservierungNutzen(st,stadt,aid,"gate");
      geaendert(st);
    } else if (plan && st.airlines[aid].geld > flugzeugPreis(plan.typ)) {
      linieAnlegen(st, aid, plan);      // klappt es nicht, verfällt das Gate morgen wie beim Spieler
    }
  }

  // ---------- Ziele ----------
  // Sechs Ziele nacheinander (Florian, 2026-11-29). Danach geht das Spiel endlos weiter.
  const linienZahl = (p) => p.flotte.filter((f) => f.linie).length;
  const ZIELE = [
    { id: "linie", text: "Eröffne deine erste Linie", pruefen: (st, p) => linienZahl(p) >= 1 },
    { id: "zwei", text: "Lass zwei Flugzeuge fliegen", pruefen: (st, p) => linienZahl(p) >= 2 },
    { id: "gewinn", text: "Verdiene 40 Tsd an einem Tag", pruefen: (st, p) => p.verlauf.length > 0 && p.verlauf[p.verlauf.length - 1].gewinn >= REGELN.zielGewinn },
    { id: "gross", text: "Fliege einen großen Flughafen an", pruefen: (st, p) => p.flotte.some((f) => f.linie && (STADT[f.linie.a].k >= 2 || STADT[f.linie.b].k >= 2)) },
    { id: "fuenf", text: "Lass fünf Flugzeuge fliegen", pruefen: (st, p) => linienZahl(p) >= 5 },
    { id: "drehkreuz", text: "Kaufe dein erstes Drehkreuz", pruefen: (st) => drehkreuzeVon(st, SPIELER).length > 0 },
    { id: "uebernahme", text: "Übernimm eine andere Airline", pruefen: (st, p) => (p.uebernahmen || 0) > 0 },
    { id: "fern", text: "Fliege auf einen anderen Kontinent", pruefen: (st, p) => p.flotte.some((f) => f.linie && STADT[f.linie.a].r !== STADT[f.linie.b].r) },
    { id: "kontinent", text: "Werde die größte Airline deines Kontinents", pruefen: (st) => platz(st, kontinentVonSpieler(st)) === 1 },
    { id: "welt", text: "Werde die größte Airline der Welt", pruefen: (st) => platz(st) === 1 },
  ];
  // Freiwillige Marktstudie für eine Region: zwei Ziele ab der eigenen Basis vergleichen.
  // Zwei Spieltage lassen bei einfachem Tempo noch Abstand zur Minutengrenze. Das Angebot verfällt nicht beim Tageswechsel.
  function marktauftragTermin(st, aid = SPIELER) {
    const a = st.airlines[aid];
    if (st.version !== 6 || st.ende || a?.weg || !(a?.basis || a?.startort)) return null;
    const aktiv = aid === SPIELER ? st.tatTag : a.netzTatTag;
    const faellig = Math.max(1, aktiv || 0, a.marktstudieTag || 0) + 2;
    return tagVon(st) >= faellig ? faellig : null;
  }
  function marktauftrag(st, aid = SPIELER) {
    const termin = marktauftragTermin(st, aid);
    if (!termin) return null;
    const a = st.airlines[aid], von = a.basis || a.startort;
    const start = Math.floor(hash([st.schaetz, aid, von, termin, "Marktstudie"].join("|")) * 1e6);
    const gast = GAESTE[start % GAESTE.length];
    const ziele = ALLE.filter(c => c.id !== von && c.r === STADT[von].r);
    const erste = start % ziele.length;
    const zweite = (erste + 1 + Math.floor(start / ziele.length) % (ziele.length - 1)) % ziele.length;
    const vorsaison = termin + (SAISONEN.length - 1) * REGELN.saisonTage;
    const optionen = [ziele[erste], ziele[zweite]].map(c => ({
      ziel: c.id, reisende: Math.round(nachfrageVon(st, von, c.id, termin)[gast]),
      vorher: Math.round(nachfrageVon(st, von, c.id, vorsaison)[gast]),
      km: entfernung(von, c.id), art: stadtArt(c.id),
    }));
    return { termin, von, gast, optionen, honorar: 15000, bonus: 10000 };
  }
  function marktstudieAbgeben(st, aid, termin, ziel) {
    const auftrag = marktauftrag(st, aid);
    if (!auftrag || auftrag.termin !== termin) return null;
    const wahl = auftrag.optionen.find(o => o.ziel === ziel);
    if (!wahl) return null;
    const beste = Math.max(...auftrag.optionen.map(o => o.reisende));
    const praemie = auftrag.honorar + (wahl.reisende === beste ? auftrag.bonus : 0);
    const a = st.airlines[aid];
    a.marktstudieTag = tagVon(st);
    a.geld += praemie;
    geaendert(st);
    return { praemie, optionen: auftrag.optionen };
  }
  const HQ_ZIELE = [
    {id:"linie",text:"Eröffne deine erste Linie",praemie:15000,pruefen:(_,a)=>linienZahl(a)>0},
    {id:"rentabel",text:"Erziele drei Tage in Folge Betriebsgewinn",praemie:100000,pruefen:(_,a)=>a.verlauf.length>=3 && a.verlauf.slice(-3).every(t=>t.gewinn>0)},
    {id:"netz",text:"Verbinde drei verschiedene Flughäfen",praemie:150000,pruefen:(_,a)=>new Set(a.flotte.filter(f=>f.linie).flatMap(f=>[f.linie.a,f.linie.b])).size>=3},
    {id:"qualitaet",text:"Verbessere deine Economy, Küche oder Serviceschulung",praemie:50000,pruefen:(_,a)=>niveau(a,"eco")>1 || niveau(a,"kueche")>0 || niveau(a,"schulung")>0},
    {id:"fuenf",text:"Betreibe fünf Linien mit positivem Wochenergebnis",praemie:75000,pruefen:(_,a)=>a.flotte.filter(f=>f.linie && f.verlauf?.length>=7 && f.verlauf.slice(-7).reduce((n,g)=>n+g,0)>0).length>=5},
    {id:"zentrale",text:"Erweitere dein Hauptquartier und betreibe zehn Flugzeuge",praemie:100000,pruefen:(_,a)=>a.hq>=2 && linienZahl(a)>=10},
    {id:"expansion",text:"Eröffne eine Interkontinentallinie oder übernimm eine Airline",praemie:175000,pruefen:(_,a)=>a.uebernahmen>0 || a.flotte.some(f=>f.linie && STADT[f.linie.a].r!==STADT[f.linie.b].r)},
    {id:"kontinent",text:"Führe die Wertung deines Kontinents an",praemie:250000,pruefen:(st,a)=>rangliste(st,kontinentVonAirline(st,a.id))[0]?.aid===a.id},
    {id:"welt",text:"Werde die wertvollste Airline der Welt",praemie:500000,pruefen:(st,a)=>rangliste(st)[0]?.aid===a.id},
  ];
  const zieleFuer = st => st?.version===6 ? HQ_ZIELE : ZIELE;
  const zielGeld = (i,st) => st?.version===6 ? HQ_ZIELE[i]?.praemie || 0 : REGELN.zielBelohnung[ZIELE[i]?.id] || 0;
  // Stände von vor den neuen Zielen zählen ihre Ziele in der alten Reihenfolge: auf die neue umrechnen.
  const ZIELE_ALT = ["linie", "gross", "drehkreuz", "uebernahme", "kontinent", "welt"];
  function zieleUmrechnen(st) {
    if (st.version===6) {
      if (st.zielFassung!==3) {
        // Bezahlte Etappen bleiben erreicht. Die frühere Zielliste hatte zehn Einträge.
        st.ziel=Math.min(st.ziel || 0,HQ_ZIELE.length);
        for (const id of st.reihenfolge) {
          if (id===SPIELER) continue;
          const a=st.airlines[id];
          a.ziel=0;
          while (a.ziel<HQ_ZIELE.length && HQ_ZIELE[a.ziel].pruefen(st,a)) a.ziel++;
        }
        st.zielFassung=3;
      }
      return;
    }
    if (st.zielFassung === 2) return;
    const alt = ZIELE_ALT[st.ziel || 0];
    st.ziel = alt ? ZIELE.findIndex((z) => z.id === alt) : ZIELE.length;
    st.zielFassung = 2;
  }
  function zielStand(st) {
    const ziele=zieleFuer(st), ziel=ziele[st.ziel];
    return ziel ? {...ziel,nr:st.ziel+1,von:ziele.length,belohnung:zielGeld(st.ziel,st)} : null;
  }
  function zielPruefen(st,aid=SPIELER) {
    if (aid!==SPIELER && st.version!==6) return null;
    const a=st.airlines[aid], ziele=zieleFuer(st);
    let i=aid===SPIELER ? st.ziel : a.ziel || 0;
    let erreicht=null;
    while (!a.weg && i<ziele.length && ziele[i].pruefen(st,a)) {
      const belohnung=zielGeld(i,st);
      a.geld+=belohnung;
      erreicht={...ziele[i],belohnung};
      if (aid===SPIELER) melden(st,{art:"ziel",text:`Ziel erreicht: ${ziele[i].text}. Prämie: ${Math.round(belohnung/1000)} Tsd.`});
      i++;
    }
    if (aid===SPIELER) st.ziel=i; else a.ziel=i;
    return erreicht;
  }

  // ---------- Rangliste ----------
  function kontinentVonSpieler(st) {
    // Der Kontinent der ersten Linie bleibt die Heimat, auch wenn man später vor allem woanders fliegt.
    if (st.heimat) return st.heimat;
    const p = st.airlines[SPIELER];
    const n = {};
    for (const f of p.flotte) if (f.linie) for (const s of [f.linie.a, f.linie.b]) n[STADT[s].r] = (n[STADT[s].r] || 0) + 1;
    return Object.keys(n).sort((x, y) => n[y] - n[x])[0] || p.r || "europa";
  }
  function kontinentVonAirline(st, aid) { return aid === SPIELER ? kontinentVonSpieler(st) : st.airlines[aid].r; }
  function rangliste(st, kontinent) {
    return st.reihenfolge.filter((aid) => !st.airlines[aid].weg && (!kontinent || kontinentVonAirline(st, aid) === kontinent))
      .map((aid) => ({ aid, name: st.airlines[aid].name, farbe: st.airlines[aid].farbe, wert: firmenwert(st, aid), flugzeuge: st.airlines[aid].flotte.length }))
      .sort((x, y) => y.wert - x.wert)
      .map((x, i) => ({ ...x, platz: i + 1 }));
  }
  function platz(st, kontinent) { const r = rangliste(st, kontinent).find((x) => x.aid === SPIELER); return r ? r.platz : null; }

  // ---------- Wochenbericht ----------
  function wochenbericht(st, tag) {
    const p = st.airlines[SPIELER], rg = rechnung(st);
    const v = p.verlauf.slice(-7);
    const zeilen = p.flotte.filter((f) => f.linie && rg.linien[f.id]).map((f) => ({ fid: f.id, e: rg.linien[f.id], f }));
    zeilen.sort((x, y) => y.e.gewinn - x.e.gewinn);
    const hinweise = [];
    if (p.assistenten.controller) {
      for (const { f, e } of zeilen) {
        if (tag - (f.seit || 0) < 3) continue;
        if (e.gewinn < 0) hinweise.push({ fid: f.id, art: "verlust", text: `${STADT[e.a].name}–${STADT[e.b].name} macht Verlust. Billiger fliegen oder einstellen.` });
        else if (e.auslastung < 0.45) hinweise.push({ fid: f.id, art: "leer", text: `${STADT[e.a].name}–${STADT[e.b].name} ist halb leer. Billiger fliegen oder ein kleineres Flugzeug.` });
        else if (e.auslastung > 0.97 && e.nachfrage > e.kap * 1.3) hinweise.push({ fid: f.id, art: "voll", text: `${STADT[e.a].name}–${STADT[e.b].name} ist immer voll. Teurer fliegen oder ein größeres Flugzeug.` });
      }
    }
    const b = {
      woche: Math.ceil(tag / 7), tag, gewinn: v.reduce((x, y) => x + y.gewinn, 0),
      beste: zeilen[0] ? { fid: zeilen[0].fid, gewinn: zeilen[0].e.gewinn } : null,
      schlechteste: zeilen.length > 1 ? { fid: zeilen[zeilen.length - 1].fid, gewinn: zeilen[zeilen.length - 1].e.gewinn } : null,
      hinweise: hinweise.slice(0, 3), dividende: p.letzteDividende || 0, controller: !!p.assistenten.controller,
    };
    st.berichte.push(b);
    if (st.berichte.length > 12) st.berichte.shift();
    return b;
  }

  // ---------- Pleite ----------
  function pleitePruefen(st) {
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER) continue;
      const a = st.airlines[aid];
      if (a.weg) continue;
      a.pleiteTage = a.geld < 0 ? a.pleiteTage + 1 : 0;
      if (a.pleiteTage >= REGELN.rivalenPleiteTage) rivalePleite(st, aid);
    }
    const p = st.airlines[SPIELER];
    if (p.geld >= 0) { st.pleite = { stufe: 0, tage: 0 }; return; }
    st.pleite.tage++;
    if (st.pleite.stufe === 0) { st.pleite.stufe = 1; melden(st, { art: "mahnung", text: "Deine Kasse ist im Minus. Nimm einen Kredit, verkaufe ein Flugzeug oder Anteile." }); }
    else if (st.pleite.stufe === 1 && st.pleite.tage > REGELN.mahnTage) { st.pleite.stufe = 2; st.pleite.tage = 0; melden(st, { art: "letzte", text: "Letzte Chance: Noch drei Tage im Minus, dann ist deine Airline pleite." }); }
    else if (st.pleite.stufe === 2 && st.pleite.tage >= REGELN.letzteChanceTage) { st.ende = { grund: "pleite", tag: tagVon(st) }; }
  }
  function rivalePleite(st, aid) {
    const a = st.airlines[aid];
    for (const f of a.flotte) gateFreigeben(st,aid,f.linie,null);
    a.flotte = [];
    if (st.version !== 6) for (const s of drehkreuzeVon(st, aid)) st.flughaefen[s].drehkreuz = null;
    for (const x of st.reihenfolge) { const b = st.airlines[x]; if (b.anteile) delete b.anteile[aid]; }
    st.aktien[aid].halter = {};
    a.weg = { grund: "pleite", tag: tagVon(st) };
    geaendert(st);
    melden(st, { art: "pleite", aid, text: `${a.name} ist pleite. Ihre Gates und Stellplätze sind frei.` });
  }

  // ---------- Ein Tag ist um ----------
  const strategieCache = new WeakMap();
  function strategie(st, a) {
    if (a.hq) return { standardisierung: 0, jeTyp: {}, stationen: {}, ferien: 0, typ: "Netzwerk" };
    let cache = strategieCache.get(st);
    if (!cache || cache.stand !== st.stand) {
      cache = {stand:st.stand, werte:{}};
      strategieCache.set(st,cache);
    }
    if (cache.werte[a.id]) return cache.werte[a.id];
    const typen={}, stationen={};
    let urlaub=0, linien=0;
    for (const f of a.flotte) {
      typen[f.typ]=(typen[f.typ]||0)+1;
      if (!f.linie) continue;
      linien++;
      const {a:von,b:nach}=f.linie,kilometer=entfernung(von,nach);
      const frequenz=takt(a,f.typ,kilometer,vorfeldEnden(f.linie)).rt;
      for(const ort of [von,nach]) if(STADT[ort].k===1) stationen[ort]=(stationen[ort]||0)+frequenz;
      if(STADT[von].t || STADT[nach].t) urlaub++;
    }
    const jeTyp = {};
    let standardisierung = 0;
    for (const [typ, anzahl] of Object.entries(typen)) {
      const anteil = anzahl / a.flotte.length;
      jeTyp[typ] = Math.min(1, (anzahl - 1) / 5) * Math.min(1, anteil / 0.8);
      standardisierung += anteil * jeTyp[typ];
    }
    const wert={standardisierung,jeTyp,stationen,ferien:linien?urlaub/linien:0,typ:betriebsProfil(a)};
    cache.werte[a.id]=wert;
    return wert;
  }
  function betriebsProfil(a) {
    const linien = a.flotte.filter(f=>f.linie), n=linien.length;
    let urlaub=0, regional=0, premium=0;
    for (const f of linien) {
      const {a:von,b:nach}=f.linie;
      if (STADT[von].t || STADT[nach].t) urlaub++;
      if (f.typ==="libelle" || f.typ==="dash8" || f.typ==="crj900") regional++;
      if ((f.kabine.business || 0)>=0.2 && a.dienst[entfernung(von,nach)>=3000?"langBusiness":"kurzBusiness"].sitz>=1) premium++;
    }
    if (n && premium/n>0.5) return "Premium";
    if (n && urlaub/n>0.5) return "Urlaub";
    if (n && regional/n>0.5) return "Regional";
    return a.dienst.kurzEco.sitz===0 ? "Billig":"Netzwerk";
  }
  function gaesteUrteil(a,e) {
    if (!e || !e.gaeste) return;
    const mix=summe(e.pax), lang=e.km>=3000;
    if (!mix) return;
    let gewicht=0, punkte=0;
    for (const [klasse,zahl] of Object.entries(e.klassen)) {
      if (!zahl) continue;
      const key=klasse==="first"?"first":(lang?"lang":"kurz")+(klasse==="eco"?"Eco":"Business");
      const i = buchungsKlassen.indexOf(klasse);
      const gruppen = e.tarife ? GAESTE : GAESTE.filter((g,i)=>KABINENDIENST[key].soll[i]);
      const mix = e.tarife ? jeGast(g => e.direktBuchungen[i][g]+e.umBuchungen[i][g]) : e.pax;
      const gesamt=gruppen.reduce((n,g)=>n+mix[g],0);
      if (!gesamt) continue;
      for(const g of gruppen) {
        const anteil=2*zahl*mix[g]/gesamt;
        const zufrieden=urteil(a,key,g,e.km);
        const wert=Math.max(1,Math.min(5,3.6+(zufrieden-1)*(zufrieden<1?6:9)));
        gewicht+=anteil; punkte+=wert*anteil;
      }
    }
    a.stimmen=(a.stimmen||0)+gewicht;
    a.punkte=(a.punkte||0)+punkte;
  }
  const sternTrend = a => ((a.punkte||0)+300)/((a.stimmen||0)+100);
  function verleihen(st,tag) {
    const aktive=st.reihenfolge.map(id=>st.airlines[id]).filter(a=>!a.weg && a.stimmen>0);
    aktive.sort((a,b)=>sternTrend(b)-sternTrend(a) || a.id.localeCompare(b.id));
    const preise={};
    for(const art of (st.version === 6 ? ["Gesamt"] : ["Gesamt","Billig","Urlaub","Premium","Regional"])) {
      const sieger=aktive.find(a=>art==="Gesamt"||betriebsProfil(a)===art);
      if(sieger){preise[art]=sieger.id; (sieger.pokale ||= {})[art]=(sieger.pokale[art]||0)+1;}
    }
    for(const a of aktive){a.sterne=Math.round(sternTrend(a));a.stimmen=0;a.punkte=0;}
    st.verleihung={tag,preise};
  }
  function tagesAbschluss(st) {
    const tag = tagVon(st) - 1;      // der Tag, der gerade zu Ende ging
    if (!st.heimat && st.airlines[SPIELER].flotte.some((f) => f.linie)) st.heimat = kontinentVonSpieler(st);     // ältere Spielstände
    const rg = rechnung(st);
    let spielerTag = null;
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      const x = rg.airlines[aid] || { einnahmen: 0, kosten: 0, gewinn: 0, gaeste: 0 };
      const fix = fixkosten(st, a);
      const g = x.gewinn - fix;
      // Einnahmen und Kosten wurden schon laufend gebucht (siehe landungen): je Flug bei der Landung, feste Kosten
      // gleichmäßig über den Tag. Hier wird nur der kleine Rest ausgeglichen, sodass der Tag genau den Tagesgewinn bringt.
      a.geld += g - (a.vorab || 0);
      a.vorab = 0;
      a.woche += g;
      let gates = 0, ende = 0;
      for (const f of a.flotte) {
        if (!f.linie) continue;
        const e = rg.linien[f.id];
        f.verlauf = (f.verlauf || []).concat([Math.round(e ? e.gewinn : 0)]).slice(-14);
        if (aid === SPIELER && st.gegner === "mittel") {
          const probe = f.buchungen?.at(-1);
          if (probe?.tag === tag && e) probe.gewinn = Math.round(e.gewinn);
        }
        f.verlust = e && e.gewinn < 0 ? (f.verlust || 0) + 1 : 0;
        gaesteUrteil(a,e);
        gates += (f.linie.pa === "gate") + (f.linie.pb === "gate"); ende += 2;
      }
      standortTag(st,a,tag);
      a.verlauf.push({ tag, gewinn: Math.round(g), einnahmen: Math.round(x.einnahmen), kosten: Math.round(x.kosten + fix), geld: Math.round(a.geld), gaeste: Math.round(x.gaeste), wert: 0 });
      // Rivalen brauchen nur die letzten Wochen, das hält den Spielstand klein (mehrere Spielstände passen in den Speicher).
      while (a.verlauf.length > (aid === SPIELER ? 200 : 40)) a.verlauf.shift();
      if (aid === SPIELER) spielerTag = { tag, gewinn: g, einnahmen: x.einnahmen, kosten: x.kosten + fix, gaeste: x.gaeste };
    }
    if(tag%28===0) verleihen(st,tag);
    kurseTag(st);
    for (const aid of st.reihenfolge) { const a = st.airlines[aid]; if (!a.weg && a.verlauf.length) a.verlauf[a.verlauf.length - 1].wert = Math.round(firmenwert(st, aid)); }
    let bericht = null;
    if (tag % 7 === 0) {
      for (const aid of st.reihenfolge) { const a = st.airlines[aid]; if (!a.weg) { dividende(st, aid, a.woche); a.woche = 0; } }
      bericht = wochenbericht(st, tag);
    }
    geaendert(st);
    ausbauTag(st, tag);
    kiTag(st, tag);
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER) continue;
      const auftrag = marktauftrag(st, aid);
      if (auftrag) {
        const [x, y] = auftrag.optionen;
        const wahl = x.reisende >= y.reisende ? x : y;
        marktstudieAbgeben(st, aid, auftrag.termin, wahl.ziel);
      }
    }
    if (st.version === 6) autopreiseTag(st);
    pleitePruefen(st);
    for (const aid of st.reihenfolge) if (!st.airlines[aid].weg && st.aktien[aid]) uebernahmePruefen(st, aid);
    const ziel = zielPruefen(st);
    if (st.version===6) for (const id of st.reihenfolge) if (id!==SPIELER && !st.airlines[id].weg) zielPruefen(st,id);
    st.platz = platz(st);
    st.letzterTag = spielerTag;
    geaendert(st);
    return { tag, spieler: spielerTag, bericht, ziel };
  }
  // Zeit läuft (in Tagen). Liefert die Tagesabschlüsse, die dabei passiert sind.
  // Geld gibt es sofort, wenn ein Flugzeug landet, nicht erst am Tagesende, und auch die Kosten gehen sofort ab
  // (Florian, 2026-11-29). Gilt für alle Airlines. Liefert die Landungen des Spielers (für die Anzeige).
  function landungen(st, von, bis, out) {
    const rg = rechnung(st);
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      // Feste Kosten laufen gleichmäßig über den Tag mit: Mieten für Gates und Vorfeld, Gehälter, Zinsen.
      let fest = fixkosten(st, a);
      for (const f of a.flotte) { const e = f.linie && rg.linien[f.id]; if (e) fest += e.kosten.miete; }
      if (fest) { const teil = fest * (bis - von); a.geld -= teil; a.vorab = (a.vorab || 0) - teil; }
      for (const f of a.flotte) {
        const e = f.linie && rg.linien[f.id];
        if (!e) continue;
        const tk = e.takt, h = hash(f.id), u0 = betriebsZeit(a, f, von) * (tk.basisRt ?? tk.rt) + h, u1 = betriebsZeit(a, f, bis) * (tk.basisRt ?? tk.rt) + h;
        const p1 = tk.flug / tk.umlauf, p2 = (2 * tk.flug + tk.boden) / tk.umlauf;
        const n1 = Math.floor(u1 - p1) - Math.floor(u0 - p1), n2 = Math.floor(u1 - p2) - Math.floor(u0 - p2);
        for (const [stadt, phase] of [[e.a,0],[e.b,0.5]]) {
          const v = a.standorte?.[stadt];
          if (v && Math.floor(von) + 1 >= v.ab) v.abfluege += Math.floor(u1-phase) - Math.floor(u0-phase);
        }
        if (n1 + n2 <= 0) continue;
        const verkehrstag = Math.floor(von) + 1;
        if (st.flughafenverkehr?.tag !== verkehrstag) st.flughafenverkehr = { tag: verkehrstag, orte: {} };
        const orte = st.flughafenverkehr.orte;
        const start = orte[e.a] ||= { ab: 0, an: 0 }, ziel = orte[e.b] ||= { ab: 0, an: 0 };
        const jeLandung = e.sitze.gesamt * e.auslastung;
        start.ab += n1 * jeLandung;
        ziel.an += n1 * jeLandung;
        ziel.ab += n2 * jeLandung;
        start.an += n2 * jeLandung;
        // Je Flug: Einnahmen minus Sprit, Crew, Gebühren, Technik und Service. Das ist der echte Gewinn des Flugs.
        const jeFlug = (e.gewinn + e.kosten.miete) / tk.fluege, betrag = (n1 + n2) * jeFlug;
        a.geld += betrag;
        a.vorab = (a.vorab || 0) + betrag;
        if (aid === SPIELER) {
          const tag = Math.floor(von) + 1;
          const buchungen = (f.buchungen ||= []);
          if (buchungen[buchungen.length - 1]?.tag !== tag) {
            buchungen.push({ tag, plaetze: 0, gaeste: 0 });
            if (buchungen.length > 3) buchungen.shift();
          }
          const probe = buchungen[buchungen.length - 1];
          const plaetze = (n1 + n2) * e.sitze.gesamt;
          probe.plaetze += plaetze;
          probe.gaeste += plaetze * e.auslastung;
        }
        if (aid === SPIELER && out) {
          if (n1) out.push({ fid: f.id, stadt: f.linie.b, betrag: n1 * jeFlug });
          if (n2) out.push({ fid: f.id, stadt: f.linie.a, betrag: n2 * jeFlug });
        }
      }
    }
  }
  function vorruecken(st, tage) {
    const out = [];
    out.landungen = [];
    if (st.ende || st.auktion) return out;
    let rest = tage;
    while (rest > 0 && !st.ende && !st.auktion) {
      const bisTag = Math.floor(st.zeit) + 1 - st.zeit;
      landungen(st, st.zeit, st.zeit + Math.min(rest, bisTag), out.landungen);
      if (rest < bisTag) { st.zeit += rest; break; }
      st.zeit = Math.floor(st.zeit) + 1;
      rest -= bisTag;
      out.push(tagesAbschluss(st));
    }
    return out;
  }

  // ---------- Für die Karte: wo ist ein Flugzeug gerade? ----------
  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0) / 4294967296; }
  function position(st, aid, f) {
    if (!f.linie) return null;
    const a = st.airlines[aid];
    const km = entfernung(f.linie.a, f.linie.b);
    const tk = takt(a, f.typ, km, vorfeldEnden(f.linie));
    if (a.hq && wartung(st, aid, f.id)?.inWartungBis) return { a: f.linie.a, b: f.linie.b, anteil: 0, hin: true, amBoden: true, inWartung: true };
    const phase = ((betriebsZeit(a, f, st.zeit) * tk.rt + hash(f.id)) % 1) * tk.umlauf;
    const w = tk.boden;
    if (phase < tk.flug) return { a: f.linie.a, b: f.linie.b, anteil: phase / tk.flug, hin: true, amBoden: false };
    if (phase < tk.flug + w) return { a: f.linie.a, b: f.linie.b, anteil: 1, hin: true, amBoden: true };
    if (phase < 2 * tk.flug + w) return { a: f.linie.a, b: f.linie.b, anteil: 1 - (phase - tk.flug - w) / tk.flug, hin: false, amBoden: false };
    return { a: f.linie.a, b: f.linie.b, anteil: 0, hin: false, amBoden: true };
  }

  // ---------- Speichern ----------
  // Ältere Spielstände, in denen zwei Airlines dieselbe Homebase haben: Der Spieler bleibt, ebenso der erste Rivale dort.
  // Jeder weitere zieht mit Hauptquartier und Flugsteig an den größten freien Flughafen seiner Region. Seine Linien bleiben;
  // die Gates, die er am alten Ort belegt, werden dort zu normalen, geteilten Gates (wie bei einer Übernahme).
  function homebasesEntflechten(st) {
    const belegt = new Set();
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (!a || a.weg || !a.basis) continue;
      if (!belegt.has(a.basis)) { belegt.add(a.basis); continue; }
      const frei = homebaseOrte().filter(c => !belegt.has(c.id) && !Object.values(st.airlines).some(x => !x.weg && x.basis === c.id))
        .sort((x, y) => (x.r !== a.r) - (y.r !== a.r) || y.k - x.k || y.g - x.g);
      if (!frei.length) continue;
      const fh = flughafen(st, a.basis);
      fh.uebernommeneGates = (fh.uebernommeneGates || 0) + belegung(st, a.basis).gate.filter(x => x.aid === aid).length;
      a.basis = frei[0].id;
      belegt.add(a.basis);
      geaendert(st);
    }
  }
  function laden(json, version) {
    let st;
    try { st = typeof json === "string" ? JSON.parse(json) : json; } catch (e) { return null; }
    // Ältere Stände (mit Slots) lassen sich nicht umrechnen: Dann beginnt ein neues Spiel (Florian, 2026-11-29).
    if (!st || ![5, 6].includes(st.version) || (version && st.version !== version)) return null;
    for (const a of Object.values(st.airlines)) {
      for (const v of Object.values(a.standorte || {})) delete v.bis;
      if (!Number.isFinite(a.sterne)) a.sterne = 3;
    }
    rivalenBenennen(st);
    if (st.version === 6 && !st.lizenzspiel) homebasesEntflechten(st);
    st.manager = managerPruefen(st.manager);
    zieleUmrechnen(st);
    for (const aid of st.reihenfolge || []) { const a = st.airlines[aid]; if (aid !== SPIELER && a && a.verlauf && a.verlauf.length > 40) a.verlauf = a.verlauf.slice(-40); }
    return st;
  }
  const istAlterStand = (json, version) => { try { const st = typeof json === "string" ? JSON.parse(json) : json; return !!st && (version ? st.version !== version : ![5, 6].includes(st.version)); } catch (e) { return false; } };
  const klonen = (st) => JSON.parse(JSON.stringify(st));

  return {
    LIZENZEN, regionalstarts, lizenzStand, lizenzKaufen, homebaseSetzen,
    PREISSTEUERUNG_AB, preissteuerungFrei, preissteuerungSetzen, preisregelSetzen, autopreiseTag,
    assistenzHinweis, assistenzHinweisGezeigt, assistenzAntwort, STANDORT, standortFrei, standortVereinbaren, empfehlungUebernehmen, ABTEILUNGEN, abteilungKaufen, klassen, ticketpreisWerte, ticketpreisEmpfehlung, linienPreisSetzen, sitzaufteilungSetzen, analyseStarten, analyseErgebnis, wartung,
    HQ_STUFEN, abteilungSperre, flottenGrenze, hqAusbauen, betriebsAusbau, ausbauVorschau, flugsteig, gateAnbauen, drehkreuzWahl,
    strategie, betriebsProfil, sternTrend, planSchaetzung, KABINENDIENST, dienstSetzen, dienstFaktor, urteil, gastGruende, SPIELER, REGELN, AIRLINES, RIVALEN, GEGNER, START_STUFE, KONTINENTE, ALLE, STADT, TYPEN, GRUPPEN, STUFEN, KLASSEN, KLASSEN_MAX, GRUNDSAETZE, VORLAGEN, SERVICE, SAISONEN, ASSISTENTEN, ZIELE, ARTEN,
    GESCHLECHTER, AUSSEHEN, aussehenFuer, managerPruefen, managerSetzen, anrede,
    neuesSpiel, laden, istAlterStand, klonen, entfernung, tagVon, saison, ticket, economyPreis, grundNachfrage, richtungsAnteil, reisende, staedte, profil,
    flughafen, plaetzeGesamt, belegung, frei, platzListe, istVoll, miete,
    zielBewertung, zielMoeglich, reiseziele, gruende, planungsSpanne, preisbericht, wettbewerbsbericht,
    kabineGrenzen, kabineStandard, sitzeVon, umsteigerVon, umHerkunft, takt, kannFliegen, kannStrecke, streckenFarbe, streckenTage, landeGrund, mindestKlasse, bodenzeit, vorfeldZeit, linienAm, flugzeugPreis, verkaufWert, flugzeugVon, freieFlugzeuge,
    rechnung, berechnen, sichtFuer, netzWert, kiDrehkreuzNutzen, kiRevier, fixkosten, pruefen, vorschau, rat, linieAnlegen: mitTat(linieAnlegen), tauschPreis, tauschGrund, tauschVorschau, flugzeugTauschen: mitTat(flugzeugTauschen), platzWechseln: mitTat(platzWechseln), preisStufe: mitTat(preisStufe), linieEinstellen: mitTat(linieEinstellen), flugzeugVerkaufen: mitTat(flugzeugVerkaufen), kabineSetzen: mitTat(kabineSetzen), grundsatzSetzen, umbenennen,
    einstellen, drehkreuzPreis, drehkreuzMoeglich, drehkreuzKaufen: mitTat(drehkreuzKaufen), drehkreuzeVon,
    uebernahmeVorschau, verkaufsbereitschaftSetzen, firmenwert, kurs, anteil, kaufPreis, verkaufErloes, kaufKosten, aktienQuellen, aktienKaufbar, aktienKaufen, aktienVerkaufen, boerseOffen, kursTrend, aktie,
    chance, chanceGezeigt, finanzierungsVergleich, kreditKostenTag, kreditRahmen, kreditAufnehmen, tilgen,
    angebote, schnell, wirkung, kiNeueLinie, kiTag, kiPlanText, geaendert, stadtMischung, stadtArt, flughafenVerkehr, flughafenNachfrage, kiChancen, kiEinstiegPlanen, kiEinstiegAusfuehren, sonderDividende, einstiegeAuf, paar, GAESTE, GAST, summe, charakter, CHARAKTER,
    auktionBieten, auktionKi, auktionEnde, auktionAuto, auktionStarten, mitbieten, ausschreibung,
    marktauftragTermin, marktauftrag, marktstudieAbgeben, zieleFuer, zielStand, zielPruefen, zielGeld, rangliste, platz, kontinentVonSpieler, kontinentVonAirline, wochenbericht,
    tagesAbschluss, vorruecken, position,
  };
});
