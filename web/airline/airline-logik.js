// Spielregeln von "Airlines". Ohne Bildschirm, damit sie sich testen lassen.
//
// Seit 2026-11-29 (Florian): keine Uhrzeiten und Slots mehr. Jedes Flugzeug fliegt fest eine Linie und pendelt so oft,
// wie die Strecke es erlaubt. Jeder Flughafen hat Gates und Vorfeld-Stellplätze, die sich alle Airlines teilen.
// Jedes Flugzeug braucht an beiden Enden seiner Linie einen Platz. Rund 25 Rivalen, jede Airline ist eine Aktiengesellschaft.
(function (wurzel, fabrik) {
  if (typeof module === "object" && module.exports) module.exports = fabrik();
  else wurzel.AirLogik = fabrik();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SPIELER = "p";

  // Alle Stellschrauben an einem Ort. Feintuning folgt mit Florian in Probepartien.
  const REGELN = {
    stunden: 17, stundenLang: 20,    // so viele Stunden am Tag ist ein Flugzeug unterwegs (Langstrecke ab 3.000 km)
    rollen: 0.5,                     // Rollen, Steigen, Landen: so viele Stunden kommen zu jedem Flug dazu
    maxUmlaeufe: 6,                  // höchstens so oft hin und zurück am Tag
    nachfrage: 40, nachfrageExp: 0.8,   // Fluggäste pro Richtung und Tag = nachfrage × (Größe A × Größe B)^exp
    grundpreis: 85, proKm: 0.11, langAb: 1500, proKmLang: 0.045,
    reisende: 160,                   // Reisende pro Tag an einem Flughafen = reisende × Größe^1,7
    zoegern: 0.6,                    // je kleiner, desto mehr Gäste steigen bei wenig Angebot trotzdem ein
    plaetze: { 1: { gate: 2, vorfeld: 4 }, 2: { gate: 4, vorfeld: 6 }, 3: { gate: 6, vorfeld: 8 } },
    ausbau: { gate: 1, vorfeld: 2 }, ausbauMax: 2, ausbauTage: 7,
    miete: { gate: { 1: 1500, 2: 5000, 3: 12000 }, vorfeld: { 1: 400, 2: 1500, 3: 3500 } },   // pro Tag
    gateEco: 0.05, gateVorne: 0.12,  // am Gate zahlt jeder Gast etwas mehr, in Business und First deutlich mehr (je Ende)
    gateAnziehung: 1.08,             // auf geteilten Linien gewinnt das Gate gegen das Vorfeld (je Ende)
    gateRuf: 15,                     // wer viel am Gate steht, hat einen besseren Ruf
    gebuehr: { 1: 600, 2: 1800, 3: 4000 },   // pro Landung, mal Flugzeuggröße
    qualitaet: 0.05, mitteBonus: 0.45,
    technik: 3000,                   // Wartung, Abschreibung, Bodendienst: pro Flugstunde mal Flugzeuggröße
    drehkreuzPreis: { 1: 0, 2: 5000000, 3: 12000000 }, drehkreuzTeurer: 2,
    drehkreuzPlaetze: { gate: 2, vorfeld: 2 }, drehkreuzRabatt: 0.4, drehkreuzGaeste: 0.15,
    startGeld: 1500000, rufStart: 50,
    verkaufAnteil: 0.6, gewinnWert: 30, mindestWert: 200000,
    kreditZins: 0.002, kreditAnteil: 0.5, kreditMin: 1000000, kreditSchritt: 500000,
    mahnTage: 2, letzteChanceTage: 3, rivalenPleiteTage: 6,
    kursDruck: 0.012, rueckkaufAufschlag: 0.3, mehrheit: 51, dividende: 0.25, kursTage: 60,
    spanne: { 0: 0.45, 1: 0.25, 2: 0.14, 3: 0.06 },   // so ungenau ist die Schätzung ohne und mit Analyst (Sterne)
    auktionStart: { 1: 200000, 2: 600000, 3: 1500000 }, auktionSchritt: { 1: 50000, 2: 100000, 3: 250000 },
    auktionWert: { 1: 500000, 2: 1500000, 3: 4000000 },
    saisonTage: 7,
    zielBelohnung: [200000, 500000, 1000000, 2000000, 5000000, 10000000],
  };
  // ---------- Grundsätze der Airline ----------
  // Statt fester Service-Stufen legt man einzelne Grundsätze fest. Daraus ergibt sich, wen man anlockt.
  // komfort: mehr = Geschäftsleute zahlen mehr, weniger = Urlauber kommen wegen des Preises.
  const GRUNDSAETZE = {
    sitz: { name: "Sitzabstand", icon: "💺", optionen: {
      eng: { name: "Eng", text: "15 % mehr Sitze", fakt: "15 % mehr Sitze in jedem Flugzeug. Gäste finden es unbequem, gutes Essen hilft da nur halb.", komfort: -1, sitze: 1.15 },
      normal: { name: "Normal", text: "", fakt: "So viele Sitze, wie der Hersteller vorsieht.", komfort: 0, sitze: 1 },
      bequem: { name: "Bequem", text: "12 % weniger Sitze", fakt: "12 % weniger Sitze in jedem Flugzeug. Gäste zahlen dafür mehr.", komfort: 1, sitze: 0.88 } } },
    essen: { name: "Essen an Bord", icon: "🍽️", optionen: {
      keins: { name: "Keins", text: "spart Kosten", fakt: "Kostet dich nichts. Gäste sind weniger zufrieden.", komfort: -1, kosten: 0 },
      snack: { name: "Snack", text: "", fakt: "Kostet dich 6 € pro Gast.", komfort: 0, kosten: 6 },
      menue: { name: "Menü", text: "", fakt: "Kostet dich 16 € pro Gast. Gäste sind zufriedener.", komfort: 0.8, kosten: 16 },
      gourmet: { name: "Gourmet", text: "teuer, beeindruckt", fakt: "Kostet dich 30 € pro Gast. Geschäftsleute lieben es, in enger Kabine aber nur halb.", komfort: 1.6, kosten: 30 } } },
    essenZahlen: { name: "Essen bezahlen", icon: "💶", optionen: {
      inklusive: { name: "Im Preis", text: "", fakt: "Du zahlst das Essen für alle Gäste.", komfort: 0 },
      aufpreis: { name: "Aufpreis", text: "Gäste zahlen selbst", fakt: "Nur wer will, kauft Essen: Du sparst 80 % der Essenskosten. Gäste mögen es weniger.", komfort: -0.5, essenAnteil: 0.2 } } },
    platzwahl: { name: "Sitzplatzwahl", icon: "🎟️", optionen: {
      kostenlos: { name: "Kostenlos", text: "", fakt: "Bringt kein Geld, kostet keine Gäste.", komfort: 0 },
      gebuehr: { name: "Gebühr", text: "+5 € pro Gast", fakt: "Bringt dir 5 € pro Gast. Gäste mögen es weniger.", komfort: -0.5, extra: 5 } } },
    koffer: { name: "Koffer", icon: "🧳", optionen: {
      inklusive: { name: "Inklusive", text: "", fakt: "Bringt kein Geld, kostet keine Gäste.", komfort: 0 },
      gebuehr: { name: "Gebühr", text: "+9 € pro Gast", fakt: "Bringt dir 9 € pro Gast. Gäste mögen es weniger.", komfort: -0.7, extra: 9 } } },
    boarding: { name: "Boarding", icon: "⏱️", optionen: {
      schnell: { name: "Schnell", text: "30 Min am Boden", fakt: "Flugzeuge stehen nur 30 Minuten am Boden: Es passen mehr Flüge in den Tag. Gäste fühlen sich gehetzt.", komfort: -0.3, wende: 0.5 },
      gruendlich: { name: "Gründlich", text: "45 Min am Boden", fakt: "Flugzeuge stehen 45 Minuten am Boden.", komfort: 0, wende: 0.75 } } },
  };
  const VORLAGEN = {
    billig: { sitz: "eng", essen: "keins", essenZahlen: "aufpreis", platzwahl: "gebuehr", koffer: "gebuehr", boarding: "schnell" },
    standard: { sitz: "normal", essen: "snack", essenZahlen: "inklusive", platzwahl: "kostenlos", koffer: "inklusive", boarding: "gruendlich" },
    premium: { sitz: "bequem", essen: "gourmet", essenZahlen: "inklusive", platzwahl: "kostenlos", koffer: "inklusive", boarding: "gruendlich" },
  };
  // Aus den Grundsätzen das Profil, mit dem gerechnet wird.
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
    let K = 0;
    for (const k of Object.keys(o)) K += o[k].komfort;
    if (o.essen.kosten === 0) K -= o.essenZahlen.komfort;      // ohne Essen ist der Aufpreis egal
    if (o.sitz.sitze > 1 && o.essen.komfort > 0) K -= o.essen.komfort / 2;   // in enger Kabine wirkt gutes Essen nur halb
    const essenKosten = o.essen.kosten * (o.essenZahlen.essenAnteil ?? 1);
    const mitte = 1 + REGELN.mitteBonus * Math.exp(-K * K / 2);
    const pr = {
      komfort: K,
      sitze: o.sitz.sitze,
      preis: Math.max(0.7, Math.min(1.3, 1 + 0.08 * K)),
      kosten: 2 + essenKosten,
      extra: (o.platzwahl.extra || 0) + (o.koffer.extra || 0),
      wende: o.boarding.wende,
      betrieb: K < 0 ? 1 + 0.043 * K : 1 + 0.017 * K,
      // Die Mitte zieht beide Gästegruppen etwas an ("gut für alle").
      gast: { urlaub: Math.exp(-(K < 0 ? 0.25 : 0.23) * K) * mitte, geschaeft: Math.exp((K < 0 ? 0.23 : 0.135) * K) * mitte },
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
    billig: { name: "Billigflieger", icon: "🪙", farbe: "#F2B33D", staerke: "Volle Flieger mit Urlaubern, Geld kommt über Gebühren." },
    standard: { name: "Klassische Airline", icon: "✈️", farbe: "#7FC4E8", staerke: "Gut für alle, die meisten Umsteiger an Drehkreuzen." },
    premium: { name: "Premium-Airline", icon: "🥂", farbe: "#C9A0F0", staerke: "Geschäftsreisende zahlen viel und bleiben treu." },
  };

  // Sitzklassen. Business braucht doppelt so viel Platz wie Economy, First dreimal so viel.
  // anteil: welcher Teil der Geschäftsreisenden diese Klasse will (wie in echt: die meisten fliegen Economy).
  // First gibt es fast nur auf Langstrecken zwischen großen Städten (siehe klassenNachfrage).
  const KLASSEN = {
    eco: { name: "Economy", farbe: "#7FC4E8", platz: 1, preis: 1, service: 1, anteil: 0.67 },
    business: { name: "Business", farbe: "#F2C14E", platz: 2, preis: 3.2, service: 3, anteil: 0.25 },
    first: { name: "First", farbe: "#C9A0F0", platz: 3, preis: 6, service: 6, anteil: 0.03 },
  };
  const KLASSEN_START = { billig: { business: 0, first: 0 }, standard: { business: 0.2, first: 0 }, premium: { business: 0.3, first: 0 } };
  const KLASSEN_MAX = { business: 0.5, first: 0.2 };
  // Wie viele Gäste wollen welche Klasse? Business: knapp ein Drittel der Geschäftsleute und ein paar Urlauber,
  // auf kurzen Strecken weniger. First: nur ab etwa 2.500 km, richtig erst auf Langstrecke, und vor allem zwischen großen Städten.
  // Premium-Airlines ziehen mehr zahlende Gäste in die vorderen Klassen, Billigflieger weniger.
  function klassenNachfrage(e, sv) {
    const g = e.lokal.geschaeft, u = e.lokal.urlaub;
    const vorne = Math.max(0.6, Math.min(1.5, 1 + 0.18 * (sv ? sv.komfort : 0)));
    const lang = Math.max(0, Math.min(1, (e.km - 2500) / 4500));
    const kMin = Math.min(STADT[e.a].k, STADT[e.b].k);
    const gross = kMin >= 3 ? 1 : kMin >= 2 ? 0.5 : 0.1;
    const kurz = Math.max(0.2, Math.min(1, (e.km - 400) / 3600));   // auf Kurzstrecke bucht kaum jemand Business
    const first = g * KLASSEN.first.anteil * lang * gross * vorne;
    const business = (g * KLASSEN.business.anteil * kurz + u * 0.02) * vorne;
    return { first, business, eco: u + g - first - business };
  }

  // Preis pro Route: angreifen, normal, abschöpfen.
  const STUFEN = {
    angreifen: { name: "Angreifen", kurz: "Billiger", icon: "⬇", preis: 0.82, urlaub: 1.4, geschaeft: 1.12 },
    normal: { name: "Normal", kurz: "Normal", icon: "●", preis: 1.0, urlaub: 1.0, geschaeft: 1.0 },
    abschoepfen: { name: "Abschöpfen", kurz: "Teurer", icon: "⬆", preis: 1.25, urlaub: 0.55, geschaeft: 0.82, geschaeftTreu: 0.98 },
  };

  // Erfundene Flugzeugtypen.
  // Echte Flugzeugtypen mit gerundeten echten Eckdaten (Sitze, Reichweite, Reisegeschwindigkeit).
  // Preise und Kosten sind fürs Spiel vereinfacht. Die internen Namen (libelle …) bleiben, damit Spielstände passen.
  const TYPEN = {
    libelle: { name: "ATR 72", kurz: "ATR 72", gruppe: "propeller", sitze: 70, kmh: 510, reichweite: 1500, preis: 600000, verbrauch: 2.0, groesse: 0.5, crew: 2800, stufe: 1 },
    dash8: { name: "Dash 8-400", kurz: "Dash 8", gruppe: "propeller", sitze: 78, kmh: 660, reichweite: 2000, preis: 750000, verbrauch: 2.4, groesse: 0.55, crew: 3000, stufe: 1 },
    crj900: { name: "Bombardier CRJ900", kurz: "CRJ900", gruppe: "regional", sitze: 90, kmh: 830, reichweite: 2900, preis: 900000, verbrauch: 2.8, groesse: 0.7, crew: 3800, stufe: 1 },
    falke: { name: "Embraer E195", kurz: "E195", gruppe: "regional", sitze: 132, kmh: 830, reichweite: 4800, preis: 1400000, verbrauch: 3.6, groesse: 1.0, crew: 5500, stufe: 1 },
    a220: { name: "Airbus A220-300", kurz: "A220", gruppe: "regional", sitze: 140, kmh: 830, reichweite: 6300, preis: 1700000, verbrauch: 3.5, groesse: 1.05, crew: 5800, stufe: 2 },
    b737: { name: "Boeing 737 MAX 8", kurz: "737 MAX", gruppe: "mittel", sitze: 178, kmh: 840, reichweite: 6500, preis: 2100000, verbrauch: 4.6, groesse: 1.25, crew: 7000, stufe: 2 },
    a320: { name: "Airbus A320neo", kurz: "A320", gruppe: "mittel", sitze: 180, kmh: 840, reichweite: 6300, preis: 2150000, verbrauch: 4.5, groesse: 1.25, crew: 7000, stufe: 2 },
    kranich: { name: "Airbus A321neo", kurz: "A321", gruppe: "mittel", sitze: 200, kmh: 840, reichweite: 7400, preis: 2400000, verbrauch: 5.0, groesse: 1.35, crew: 7500, stufe: 2 },
    albatros: { name: "Boeing 787-9", kurz: "787", gruppe: "lang", sitze: 290, kmh: 900, reichweite: 14000, preis: 5500000, verbrauch: 7.6, groesse: 2.0, crew: 12000, stufe: 3 },
    a350: { name: "Airbus A350-900", kurz: "A350", gruppe: "lang", sitze: 315, kmh: 910, reichweite: 15000, preis: 6200000, verbrauch: 8.0, groesse: 2.1, crew: 13000, stufe: 3 },
    b777: { name: "Boeing 777-300ER", kurz: "777", gruppe: "lang", sitze: 396, kmh: 900, reichweite: 13600, preis: 7500000, verbrauch: 10.6, groesse: 2.6, crew: 15500, stufe: 3 },
    a380: { name: "Airbus A380", kurz: "A380", gruppe: "lang", sitze: 575, kmh: 900, reichweite: 15000, preis: 12000000, verbrauch: 16.5, groesse: 3.6, crew: 22000, stufe: 4 },
  };
  const GRUPPEN = { propeller: "Propeller", regional: "Regionaljets", mittel: "Mittelstrecke", lang: "Langstrecke" };

  // Städte: g = Größe (Nachfrage), w = Anteil Geschäftsreisende, k = Flughafenklasse
  // (3 Weltdrehkreuz, 2 Großflughafen, 1 Regionalflughafen), t = sonne/schnee.
  const STAEDTE = [
    { id: "london", name: "London", lon: -0.45, lat: 51.47, g: 10, w: 0.5, k: 3 },
    { id: "paris", name: "Paris", lon: 2.55, lat: 49.01, g: 9.5, w: 0.45, k: 3 },
    { id: "frankfurt", name: "Frankfurt", lon: 8.57, lat: 50.03, g: 8, w: 0.55, k: 3 },
    { id: "amsterdam", name: "Amsterdam", lon: 4.76, lat: 52.31, g: 8, w: 0.45, k: 3 },
    { id: "madrid", name: "Madrid", lon: -3.57, lat: 40.49, g: 8, w: 0.4, k: 3 },
    { id: "istanbul", name: "Istanbul", lon: 28.75, lat: 41.27, g: 9, w: 0.35, k: 3 },
    { id: "muenchen", name: "München", lon: 11.79, lat: 48.35, g: 6.5, w: 0.5, k: 2 },
    { id: "rom", name: "Rom", lon: 12.25, lat: 41.8, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "barcelona", name: "Barcelona", lon: 2.08, lat: 41.3, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "zuerich", name: "Zürich", lon: 8.55, lat: 47.46, g: 5, w: 0.6, k: 2, t: "schnee" },
    { id: "wien", name: "Wien", lon: 16.57, lat: 48.11, g: 5.5, w: 0.45, k: 2 },
    { id: "kopenhagen", name: "Kopenhagen", lon: 12.65, lat: 55.62, g: 5.5, w: 0.45, k: 2 },
    { id: "dublin", name: "Dublin", lon: -6.27, lat: 53.43, g: 5, w: 0.4, k: 2 },
    { id: "lissabon", name: "Lissabon", lon: -9.13, lat: 38.77, g: 5.5, w: 0.3, k: 2, t: "sonne" },
    { id: "mailand", name: "Mailand", lon: 8.72, lat: 45.63, g: 6.5, w: 0.5, k: 2 },
    { id: "bruessel", name: "Brüssel", lon: 4.48, lat: 50.9, g: 5, w: 0.6, k: 1 },
    { id: "stockholm", name: "Stockholm", lon: 17.92, lat: 59.65, g: 5, w: 0.45, k: 2 },
    { id: "athen", name: "Athen", lon: 23.94, lat: 37.94, g: 5.5, w: 0.25, k: 2, t: "sonne" },
    { id: "berlin", name: "Berlin", lon: 13.5, lat: 52.37, g: 7, w: 0.4, k: 2 },
    { id: "warschau", name: "Warschau", lon: 20.97, lat: 52.17, g: 5, w: 0.4, k: 2 },
    { id: "oslo", name: "Oslo", lon: 11.1, lat: 60.19, g: 4.5, w: 0.45, k: 1, t: "schnee" },
    { id: "hamburg", name: "Hamburg", lon: 9.99, lat: 53.63, g: 4.5, w: 0.45, k: 1 },
    { id: "duesseldorf", name: "Düsseldorf", lon: 6.77, lat: 51.29, g: 4, w: 0.5, k: 1 },
    { id: "stuttgart", name: "Stuttgart", lon: 9.22, lat: 48.69, g: 3.5, w: 0.5, k: 1 },
    { id: "manchester", name: "Manchester", lon: -2.27, lat: 53.35, g: 4.5, w: 0.35, k: 1 },
    { id: "edinburgh", name: "Edinburgh", lon: -3.37, lat: 55.95, g: 3, w: 0.35, k: 1 },
    { id: "lyon", name: "Lyon", lon: 5.08, lat: 45.73, g: 3, w: 0.45, k: 1, t: "schnee" },
    { id: "nizza", name: "Nizza", lon: 7.21, lat: 43.66, g: 3.5, w: 0.25, k: 1, t: "sonne" },
    { id: "palma", name: "Palma", lon: 2.73, lat: 39.55, g: 4, w: 0.1, k: 1, t: "sonne" },
    { id: "malaga", name: "Málaga", lon: -4.49, lat: 36.67, g: 4, w: 0.1, k: 1, t: "sonne" },
    { id: "porto", name: "Porto", lon: -8.68, lat: 41.24, g: 3, w: 0.25, k: 1, t: "sonne" },
    { id: "neapel", name: "Neapel", lon: 14.29, lat: 40.88, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "venedig", name: "Venedig", lon: 12.35, lat: 45.5, g: 3.5, w: 0.2, k: 1 },
    { id: "prag", name: "Prag", lon: 14.26, lat: 50.1, g: 4, w: 0.35, k: 1 },
    { id: "budapest", name: "Budapest", lon: 19.26, lat: 47.44, g: 3.5, w: 0.35, k: 1 },
    { id: "krakau", name: "Krakau", lon: 19.78, lat: 50.08, g: 2.5, w: 0.3, k: 1 },
    { id: "salzburg", name: "Salzburg", lon: 13.0, lat: 47.79, g: 2, w: 0.2, k: 1, t: "schnee" },
    { id: "innsbruck", name: "Innsbruck", lon: 11.34, lat: 47.26, g: 2, w: 0.15, k: 1, t: "schnee" },
    { id: "genf", name: "Genf", lon: 6.11, lat: 46.24, g: 3, w: 0.5, k: 1, t: "schnee" },
    { id: "split", name: "Split", lon: 16.3, lat: 43.54, g: 2.5, w: 0.1, k: 1, t: "sonne" },
    { id: "kreta", name: "Kreta", lon: 25.18, lat: 35.34, g: 3, w: 0.05, k: 1, t: "sonne" },
    { id: "helsinki", name: "Helsinki", lon: 24.96, lat: 60.32, g: 3.5, w: 0.45, k: 1, t: "schnee" },
    { id: "moskau", name: "Moskau", lon: 37.41, lat: 55.97, g: 9, w: 0.45, k: 3 },
    { id: "stpetersburg", name: "St. Petersburg", lon: 30.26, lat: 59.8, g: 5, w: 0.4, k: 2 },
    { id: "bilbao", name: "Bilbao", lon: -2.91, lat: 43.3, g: 2.5, w: 0.35, k: 1 },
    { id: "bordeaux", name: "Bordeaux", lon: -0.72, lat: 44.83, g: 2.5, w: 0.35, k: 1 },
    { id: "zagreb", name: "Zagreb", lon: 16.07, lat: 45.74, g: 2.5, w: 0.35, k: 1 },
    { id: "sevilla", name: "Sevilla", lon: -5.89, lat: 37.42, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "bukarest", name: "Bukarest", lon: 26.08, lat: 44.57, g: 3.5, w: 0.35, k: 1 },
  ];
  // Der Rest der Welt. Für die langen Strecken braucht man große Flugzeuge.
  const WELT = [
    { id: "newyork", name: "New York", lon: -73.78, lat: 40.64, g: 12, w: 0.5, k: 3 },
    { id: "losangeles", name: "Los Angeles", lon: -118.41, lat: 33.94, g: 10, w: 0.4, k: 3, t: "sonne" },
    { id: "chicago", name: "Chicago", lon: -87.9, lat: 41.98, g: 8, w: 0.5, k: 3 },
    { id: "atlanta", name: "Atlanta", lon: -84.43, lat: 33.64, g: 7, w: 0.45, k: 2 },
    { id: "mexiko", name: "Mexiko-Stadt", lon: -99.07, lat: 19.44, g: 8, w: 0.35, k: 2 },
    { id: "toronto", name: "Toronto", lon: -79.63, lat: 43.68, g: 7, w: 0.45, k: 2 },
    { id: "miami", name: "Miami", lon: -80.29, lat: 25.79, g: 6, w: 0.3, k: 2, t: "tropen" },
    { id: "sanfrancisco", name: "San Francisco", lon: -122.38, lat: 37.62, g: 7, w: 0.55, k: 2 },
    { id: "washington", name: "Washington", lon: -77.46, lat: 38.95, g: 6, w: 0.55, k: 2 },
    { id: "dallas", name: "Dallas", lon: -97.04, lat: 32.9, g: 6, w: 0.45, k: 2 },
    { id: "boston", name: "Boston", lon: -71.0, lat: 42.36, g: 5, w: 0.5, k: 2 },
    { id: "vancouver", name: "Vancouver", lon: -123.18, lat: 49.19, g: 4, w: 0.4, k: 2, t: "schnee" },
    { id: "seattle", name: "Seattle", lon: -122.31, lat: 47.45, g: 4.5, w: 0.5, k: 1 },
    { id: "montreal", name: "Montreal", lon: -73.74, lat: 45.47, g: 4, w: 0.4, k: 1, t: "schnee" },
    { id: "denver", name: "Denver", lon: -104.67, lat: 39.86, g: 4.5, w: 0.4, k: 1, t: "schnee" },
    { id: "lasvegas", name: "Las Vegas", lon: -115.15, lat: 36.08, g: 4, w: 0.1, k: 1 },
    { id: "cancun", name: "Cancún", lon: -86.87, lat: 21.04, g: 3.5, w: 0.05, k: 1, t: "tropen" },
    { id: "houston", name: "Houston", lon: -95.34, lat: 29.98, g: 6, w: 0.5, k: 2 },
    { id: "philadelphia", name: "Philadelphia", lon: -75.24, lat: 39.87, g: 5, w: 0.45, k: 1 },
    { id: "phoenix", name: "Phoenix", lon: -112.01, lat: 33.43, g: 4, w: 0.35, k: 1, t: "sonne" },
    { id: "detroit", name: "Detroit", lon: -83.35, lat: 42.21, g: 3.5, w: 0.5, k: 1 },
    { id: "minneapolis", name: "Minneapolis", lon: -93.22, lat: 44.88, g: 3.5, w: 0.45, k: 1, t: "schnee" },
    { id: "orlando", name: "Orlando", lon: -81.31, lat: 28.43, g: 4.5, w: 0.1, k: 1, t: "tropen" },
    { id: "charlotte", name: "Charlotte", lon: -80.94, lat: 35.21, g: 3.5, w: 0.45, k: 1 },
    { id: "sandiego", name: "San Diego", lon: -117.19, lat: 32.73, g: 3.5, w: 0.35, k: 1, t: "sonne" },
    { id: "neworleans", name: "New Orleans", lon: -90.26, lat: 29.99, g: 3, w: 0.2, k: 1 },
    { id: "calgary", name: "Calgary", lon: -114.02, lat: 51.13, g: 3, w: 0.4, k: 1, t: "schnee" },
    { id: "ottawa", name: "Ottawa", lon: -75.67, lat: 45.32, g: 2.5, w: 0.5, k: 1 },
    { id: "havanna", name: "Havanna", lon: -82.41, lat: 22.99, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "saopaulo", name: "São Paulo", lon: -46.47, lat: -23.43, g: 9, w: 0.35, k: 3 },
    { id: "rio", name: "Rio de Janeiro", lon: -43.25, lat: -22.81, g: 6, w: 0.2, k: 2, t: "sued" },
    { id: "buenosaires", name: "Buenos Aires", lon: -58.54, lat: -34.82, g: 7, w: 0.35, k: 2 },
    { id: "bogota", name: "Bogotá", lon: -74.15, lat: 4.7, g: 5, w: 0.35, k: 2 },
    { id: "lima", name: "Lima", lon: -77.11, lat: -12.02, g: 4.5, w: 0.3, k: 2 },
    { id: "santiago", name: "Santiago", lon: -70.79, lat: -33.39, g: 4.5, w: 0.35, k: 1, t: "sued" },
    { id: "brasilia", name: "Brasília", lon: -47.92, lat: -15.87, g: 3.5, w: 0.5, k: 1 },
    { id: "salvador", name: "Salvador", lon: -38.33, lat: -12.91, g: 3, w: 0.1, k: 1, t: "tropen" },
    { id: "montevideo", name: "Montevideo", lon: -56.03, lat: -34.84, g: 2.5, w: 0.35, k: 1, t: "sued" },
    { id: "panama", name: "Panama-Stadt", lon: -79.38, lat: 9.07, g: 4, w: 0.45, k: 2, t: "tropen" },
    { id: "curitiba", name: "Curitiba", lon: -49.18, lat: -25.53, g: 2.5, w: 0.4, k: 1 },
    { id: "kairo", name: "Kairo", lon: 31.4, lat: 30.12, g: 7, w: 0.3, k: 2, t: "sonne" },
    { id: "johannesburg", name: "Johannesburg", lon: 28.24, lat: -26.14, g: 6, w: 0.4, k: 2 },
    { id: "lagos", name: "Lagos", lon: 3.32, lat: 6.58, g: 6, w: 0.35, k: 2 },
    { id: "kapstadt", name: "Kapstadt", lon: 18.6, lat: -33.97, g: 4, w: 0.15, k: 1, t: "sued" },
    { id: "nairobi", name: "Nairobi", lon: 36.93, lat: -1.32, g: 4.5, w: 0.3, k: 1 },
    { id: "casablanca", name: "Casablanca", lon: -7.59, lat: 33.37, g: 4, w: 0.25, k: 1 },
    { id: "marrakesch", name: "Marrakesch", lon: -8.04, lat: 31.6, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "addisabeba", name: "Addis Abeba", lon: 38.8, lat: 8.98, g: 4.5, w: 0.35, k: 2 },
    { id: "tunis", name: "Tunis", lon: 10.23, lat: 36.85, g: 3, w: 0.2, k: 1, t: "sonne" },
    { id: "algier", name: "Algier", lon: 3.22, lat: 36.69, g: 3, w: 0.3, k: 1 },
    { id: "accra", name: "Accra", lon: -0.17, lat: 5.61, g: 3, w: 0.3, k: 1 },
    { id: "dakar", name: "Dakar", lon: -17.07, lat: 14.67, g: 2.5, w: 0.3, k: 1 },
    { id: "daressalaam", name: "Daressalam", lon: 39.2, lat: -6.88, g: 2.5, w: 0.3, k: 1 },
    { id: "luanda", name: "Luanda", lon: 13.23, lat: -8.86, g: 2.5, w: 0.35, k: 1 },
    { id: "dubai", name: "Dubai", lon: 55.36, lat: 25.25, g: 11, w: 0.45, k: 3 },
    { id: "doha", name: "Doha", lon: 51.61, lat: 25.27, g: 5, w: 0.45, k: 1 },
    { id: "telaviv", name: "Tel Aviv", lon: 34.89, lat: 32.01, g: 4.5, w: 0.45, k: 1 },
    { id: "riad", name: "Riad", lon: 46.7, lat: 24.96, g: 5, w: 0.45, k: 2 },
    { id: "abudhabi", name: "Abu Dhabi", lon: 54.65, lat: 24.43, g: 5, w: 0.45, k: 1 },
    { id: "dschidda", name: "Dschidda", lon: 39.16, lat: 21.68, g: 4, w: 0.3, k: 1 },
    { id: "amman", name: "Amman", lon: 35.99, lat: 31.72, g: 3, w: 0.35, k: 1 },
    { id: "maskat", name: "Maskat", lon: 58.28, lat: 23.59, g: 2.5, w: 0.35, k: 1 },
    { id: "delhi", name: "Delhi", lon: 77.1, lat: 28.56, g: 9, w: 0.35, k: 3 },
    { id: "mumbai", name: "Mumbai", lon: 72.87, lat: 19.09, g: 9, w: 0.4, k: 2 },
    { id: "malediven", name: "Malediven", lon: 73.53, lat: 4.19, g: 2, w: 0.02, k: 1, t: "tropen" },
    { id: "bangkok", name: "Bangkok", lon: 100.75, lat: 13.69, g: 8, w: 0.25, k: 2, t: "tropen" },
    { id: "singapur", name: "Singapur", lon: 103.99, lat: 1.36, g: 10, w: 0.5, k: 3 },
    { id: "kualalumpur", name: "Kuala Lumpur", lon: 101.71, lat: 2.75, g: 5, w: 0.35, k: 2 },
    { id: "jakarta", name: "Jakarta", lon: 106.66, lat: -6.13, g: 7, w: 0.3, k: 2 },
    { id: "bali", name: "Bali", lon: 115.17, lat: -8.75, g: 4, w: 0.05, k: 1, t: "tropen" },
    { id: "hongkong", name: "Hongkong", lon: 113.91, lat: 22.31, g: 9, w: 0.55, k: 3 },
    { id: "peking", name: "Peking", lon: 116.58, lat: 40.08, g: 10, w: 0.45, k: 3 },
    { id: "shanghai", name: "Shanghai", lon: 121.81, lat: 31.14, g: 10, w: 0.5, k: 3 },
    { id: "tokio", name: "Tokio", lon: 139.78, lat: 35.55, g: 12, w: 0.55, k: 3 },
    { id: "seoul", name: "Seoul", lon: 126.44, lat: 37.46, g: 8, w: 0.5, k: 3 },
    { id: "osaka", name: "Osaka", lon: 135.24, lat: 34.43, g: 5, w: 0.45, k: 2 },
    { id: "taipeh", name: "Taipeh", lon: 121.23, lat: 25.08, g: 5, w: 0.45, k: 2 },
    { id: "manila", name: "Manila", lon: 121.02, lat: 14.51, g: 6, w: 0.3, k: 2 },
    { id: "guangzhou", name: "Guangzhou", lon: 113.3, lat: 23.39, g: 7, w: 0.4, k: 2 },
    { id: "chengdu", name: "Chengdu", lon: 103.95, lat: 30.58, g: 6, w: 0.35, k: 2 },
    { id: "hochiminh", name: "Ho-Chi-Minh-Stadt", lon: 106.66, lat: 10.82, g: 5, w: 0.35, k: 2 },
    { id: "hanoi", name: "Hanoi", lon: 105.81, lat: 21.22, g: 4, w: 0.35, k: 1 },
    { id: "phuket", name: "Phuket", lon: 98.32, lat: 8.11, g: 3, w: 0.05, k: 1, t: "tropen" },
    { id: "busan", name: "Busan", lon: 128.94, lat: 35.18, g: 3.5, w: 0.3, k: 1 },
    { id: "sapporo", name: "Sapporo", lon: 141.69, lat: 42.78, g: 3, w: 0.3, k: 1, t: "schnee" },
    { id: "kolkata", name: "Kolkata", lon: 88.45, lat: 22.65, g: 5, w: 0.3, k: 2 },
    { id: "bangalore", name: "Bangalore", lon: 77.71, lat: 13.2, g: 5, w: 0.5, k: 2 },
    { id: "karachi", name: "Karachi", lon: 67.16, lat: 24.9, g: 5, w: 0.35, k: 2 },
    { id: "colombo", name: "Colombo", lon: 79.88, lat: 7.18, g: 3, w: 0.2, k: 1, t: "tropen" },
    { id: "sydney", name: "Sydney", lon: 151.18, lat: -33.95, g: 8, w: 0.4, k: 3, t: "sued" },
    { id: "melbourne", name: "Melbourne", lon: 144.84, lat: -37.67, g: 6, w: 0.4, k: 2 },
    { id: "perth", name: "Perth", lon: 115.97, lat: -31.94, g: 3.5, w: 0.4, k: 1, t: "sued" },
    { id: "auckland", name: "Auckland", lon: 174.79, lat: -37.01, g: 4, w: 0.35, k: 2, t: "sued" },
    { id: "brisbane", name: "Brisbane", lon: 153.12, lat: -27.38, g: 5, w: 0.4, k: 2, t: "sued" },
    { id: "adelaide", name: "Adelaide", lon: 138.53, lat: -34.95, g: 2.5, w: 0.35, k: 1, t: "sued" },
    { id: "cairns", name: "Cairns", lon: 145.75, lat: -16.88, g: 2.5, w: 0.05, k: 1, t: "tropen" },
    { id: "wellington", name: "Wellington", lon: 174.81, lat: -41.33, g: 2.5, w: 0.45, k: 1, t: "sued" },
    { id: "christchurch", name: "Christchurch", lon: 172.53, lat: -43.49, g: 2, w: 0.3, k: 1, t: "sued" },
    { id: "sotschi", name: "Sotschi", lon: 39.95, lat: 43.45, g: 2.5, w: 0.1, k: 1, t: "sonne", r: "europa" },
    { id: "jekaterinburg", name: "Jekaterinburg", lon: 60.8, lat: 56.74, g: 3, w: 0.4, k: 1, r: "asien" },
    { id: "nowosibirsk", name: "Nowosibirsk", lon: 82.65, lat: 55.01, g: 3, w: 0.4, k: 1, t: "schnee", r: "asien" },
    { id: "wladiwostok", name: "Wladiwostok", lon: 132.15, lat: 43.4, g: 2, w: 0.3, k: 1, r: "asien" },
    { id: "abuja", name: "Abuja", lon: 7.26, lat: 9.0, g: 2.5, w: 0.4, k: 1 },
    { id: "mombasa", name: "Mombasa", lon: 39.6, lat: -4.03, g: 2, w: 0.1, k: 1, t: "tropen" },
    { id: "sansibar", name: "Sansibar", lon: 39.22, lat: -6.22, g: 1.5, w: 0.05, k: 1, t: "tropen" },
    { id: "durban", name: "Durban", lon: 31.12, lat: -29.61, g: 3, w: 0.3, k: 1, t: "sued" },
    { id: "kinshasa", name: "Kinshasa", lon: 15.44, lat: -4.39, g: 3, w: 0.3, k: 1 },
    { id: "quito", name: "Quito", lon: -78.36, lat: -0.13, g: 2.5, w: 0.35, k: 1 },
    { id: "medellin", name: "Medellín", lon: -75.43, lat: 6.16, g: 3, w: 0.35, k: 1 },
    { id: "caracas", name: "Caracas", lon: -66.99, lat: 10.6, g: 4, w: 0.35, k: 1 },
    { id: "recife", name: "Recife", lon: -34.92, lat: -8.13, g: 3, w: 0.25, k: 1, t: "tropen" },
    { id: "asuncion", name: "Asunción", lon: -57.52, lat: -25.24, g: 2, w: 0.35, k: 1 },
    { id: "cusco", name: "Cusco", lon: -71.94, lat: -13.54, g: 1.5, w: 0.05, k: 1 },
    { id: "cebu", name: "Cebu", lon: 123.98, lat: 10.31, g: 2.5, w: 0.15, k: 1, t: "tropen" },
    { id: "danang", name: "Da Nang", lon: 108.2, lat: 16.04, g: 2, w: 0.1, k: 1, t: "tropen" },
    { id: "hobart", name: "Hobart", lon: 147.51, lat: -42.84, g: 1.5, w: 0.3, k: 1, t: "sued" },
    { id: "nadi", name: "Fidschi", lon: 177.44, lat: -17.76, g: 1.5, w: 0.02, k: 1, t: "tropen" },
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

  // Rund 25 Rivalen, nur Name und Farbe (Florian, 2026-11-29). Etwa fünf je Kontinent, Ozeanien weniger.
  // groesse: wie groß sie am Anfang sind (1 klein bis 5 Platzhirsch).
  const RIVALEN = [
    { id: "r1", name: "Kontinentia", farbe: "#B48CF2", r: "europa", groesse: 5 },
    { id: "r2", name: "Rheinflug", farbe: "#E0607E", r: "europa", groesse: 4 },
    { id: "r3", name: "Polarwind", farbe: "#5AB0FF", r: "europa", groesse: 3 },
    { id: "r4", name: "Sonnair", farbe: "#E9A23B", r: "europa", groesse: 2 },
    { id: "r5", name: "Alpina", farbe: "#8FD694", r: "europa", groesse: 1 },
    { id: "r6", name: "Prärieair", farbe: "#6C8CF5", r: "nordamerika", groesse: 5 },
    { id: "r7", name: "Küstenflug", farbe: "#F08A5D", r: "nordamerika", groesse: 3 },
    { id: "r8", name: "Seenland Air", farbe: "#4FC3C9", r: "nordamerika", groesse: 2 },
    { id: "r9", name: "Goldstaat", farbe: "#E8C547", r: "nordamerika", groesse: 3 },
    { id: "r10", name: "Nordlicht", farbe: "#9AD1F5", r: "nordamerika", groesse: 1 },
    { id: "r11", name: "Andenair", farbe: "#7FD3C4", r: "suedamerika", groesse: 3 },
    { id: "r12", name: "Condora", farbe: "#D97A3A", r: "suedamerika", groesse: 2 },
    { id: "r13", name: "Amazonia", farbe: "#5BBF6A", r: "suedamerika", groesse: 1 },
    { id: "r14", name: "Savannair", farbe: "#C9785B", r: "afrika", groesse: 2 },
    { id: "r15", name: "Sahelflug", farbe: "#E3B05B", r: "afrika", groesse: 2 },
    { id: "r16", name: "Kapwind", farbe: "#6FA8DC", r: "afrika", groesse: 1 },
    { id: "r17", name: "Wüstenfalke", farbe: "#D4A373", r: "asien", groesse: 4, start: "dubai" },
    { id: "r18", name: "Oasis Air", farbe: "#A3C4BC", r: "asien", groesse: 2, start: "doha" },
    { id: "r19", name: "Pazifica", farbe: "#F0D35A", r: "asien", groesse: 5 },
    { id: "r20", name: "Lotusair", farbe: "#F49AC2", r: "asien", groesse: 3 },
    { id: "r21", name: "Monsun", farbe: "#7EA8BE", r: "asien", groesse: 2 },
    { id: "r22", name: "Kirschblüte", farbe: "#FFB3C6", r: "asien", groesse: 3, start: "tokio" },
    { id: "r23", name: "Seidenstraße", farbe: "#C7A27C", r: "asien", groesse: 1 },
    { id: "r24", name: "Südkreuz", farbe: "#64B6AC", r: "ozeanien", groesse: 3 },
    { id: "r25", name: "Koralle", farbe: "#FF8C7A", r: "ozeanien", groesse: 1 },
  ];

  // Wie leicht der Start auf einem Kontinent ist (Florian: Europa und Nordamerika leichter, Australien schwerer).
  const START_STUFE = { europa: "leicht", nordamerika: "leicht", asien: "mittel", suedamerika: "mittel", afrika: "schwer", ozeanien: "schwer" };

  // Stärke der Rivalen.
  const GEGNER = {
    leicht: { name: "Leicht", text: "Rivalen machen Fehler und wachsen langsam.", klug: 0.35, takt: 4, geld: 0.7, aktien: 0.3 },
    mittel: { name: "Mittel", text: "Rivalen spielen ordentlich.", klug: 0.65, takt: 3, geld: 1, aktien: 0.6 },
    schwer: { name: "Schwer", text: "Rivalen rechnen genau und greifen zu.", klug: 0.9, takt: 2, geld: 1.3, aktien: 1 },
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
  // Fluggäste pro Richtung und Tag, getrennt nach Urlaubern und Geschäftsreisenden.
  function grundNachfrage(st, a, b, tag) {
    const A = STADT[a], B = STADT[b];
    const km = entfernung(a, b);
    const basis = REGELN.nachfrage * Math.pow(A.g * B.g, REGELN.nachfrageExp) * entfernungsFaktor(km) / (A.r !== B.r ? 1.3 : 1);
    const sai = saison(tag);
    const sf = (s) => (s.t ? sai[s.t] : 1);
    const w = (A.w + B.w) / 2;
    return { geschaeft: basis * w, urlaub: basis * (1 - w) * Math.min(1.8, Math.sqrt(sf(A) * sf(B))) };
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
    return REGELN.plaetze[k][art] + f.ausbau * REGELN.ausbau[art];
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
  // Freie Plätze für eine bestimmte Airline. Das Drehkreuz bringt dem Besitzer eigene, feste Plätze.
  function frei(st, stadt, art, aid) {
    const f = flughafen(st, stadt);
    const liste = belegung(st, stadt)[art];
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
      const fest = f.drehkreuz ? REGELN.drehkreuzPlaetze[art] : 0;
      const n = plaetzeGesamt(st, stadt, art) + fest;
      const liste = b[art].map((x) => ({ aid: x.aid, fid: x.fid }));
      for (const r of f.reserviert) if (r.art === art) liste.push({ aid: r.aid, reserviert: true });
      while (liste.length < n) liste.push({ aid: null });
      out[art] = liste.slice(0, Math.max(n, liste.length));
    }
    return out;
  }
  const istVoll = (st, stadt) => ARTEN.every((art) => frei(st, stadt, art, null) === 0);
  function miete(st, stadt, art, aid) {
    const k = STADT[stadt].k;
    let m = REGELN.miete[art][k];
    if (aid && flughafen(st, stadt).drehkreuz === aid) m *= 1 - REGELN.drehkreuzRabatt;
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
  function sitzeVon(a, f) {
    const t = TYPEN[f.typ], sv = profil(a);
    const plaetze = Math.round(t.sitze * sv.sitze);
    const k = f.kabine || { business: 0, first: 0 };
    const first = plaetze * k.first / KLASSEN.first.platz, business = plaetze * k.business / KLASSEN.business.platz;
    const eco = plaetze * (1 - k.first - k.business);
    return { first, business, eco, gesamt: first + business + eco };
  }
  // Wie oft pendelt ein Flugzeug am Tag? Kurzstrecke oft, Langstrecke selten (Florian, 2026-11-29).
  function takt(a, typ, km) {
    const t = TYPEN[typ];
    const flug = km / t.kmh + REGELN.rollen;
    const umlauf = 2 * (flug + profil(a).wende);
    const stunden = km > 3000 ? REGELN.stundenLang : REGELN.stunden;
    const rt = Math.min(REGELN.maxUmlaeufe, stunden / umlauf);
    return { flug, umlauf, rt, fluege: 2 * rt };
  }
  const kannFliegen = (typ, km) => TYPEN[typ].reichweite >= km;
  const flugzeugPreis = (typ) => TYPEN[typ].preis;
  const verkaufWert = (f) => Math.round(TYPEN[f.typ].preis * REGELN.verkaufAnteil);

  // ---------- Anziehung und Tagesrechnung ----------
  function anziehung(st, a, l, gast) {
    const sv = profil(a), sf = STUFEN[l.stufe || "normal"];
    let preis = gast === "geschaeft" ? (sv.treu && sf.geschaeftTreu ? sf.geschaeftTreu : sf.geschaeft) : sf.urlaub;
    const gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
    let f = sv.gast[gast] * preis * (0.55 + a.ruf / 100) * (1 + REGELN.qualitaet * sv.komfort) * Math.pow(REGELN.gateAnziehung, gates);
    for (const s of [l.a, l.b]) if (flughafen(st, s).drehkreuz === a.id) f *= 1 + REGELN.drehkreuzGaeste;
    return f;
  }
  function rechnung(st) {
    const c = cache.get(st) || {};
    const tag = tagVon(st);
    if (c.r && c.stand === st.stand && c.tag === tag) return c.r;
    const r = berechnen(st, tag);
    cache.set(st, Object.assign(c, { stand: st.stand, tag, r }));
    return r;
  }
  // Ein Durchlauf für alle Airlines. "dazu" ist ein gedachtes Flugzeug für Vorschauen: { aid, f }.
  function berechnen(st, tag, dazu) {
    const linien = {}, angebote = {};
    const eintragen = (aid, f) => {
      const a = st.airlines[aid], l = f.linie;
      const km = entfernung(l.a, l.b);
      const t = TYPEN[f.typ], sv = profil(a), tk = takt(a, f.typ, km);
      const s = sitzeVon(a, f);
      const e = {
        fid: f.id, aid, a: l.a, b: l.b, km, typ: f.typ, takt: tk, fluege: tk.fluege, sitze: s,
        kap: s.gesamt * tk.rt,       // Plätze pro Richtung und Tag
        att: { urlaub: anziehung(st, a, l, "urlaub"), geschaeft: anziehung(st, a, l, "geschaeft") },
        pax: { urlaub: 0, geschaeft: 0 },
      };
      e.kosten = {
        kerosin: tk.fluege * km * t.verbrauch * sv.betrieb * st.kerosin,
        gebuehr: tk.rt * (REGELN.gebuehr[STADT[l.a].k] + REGELN.gebuehr[STADT[l.b].k]) * t.groesse,
        crew: t.crew * Math.max(1, (tk.fluege * tk.flug) / 12),
        technik: tk.fluege * tk.flug * t.groesse * REGELN.technik,
        miete: miete(st, l.a, l.pa, aid) + miete(st, l.b, l.pb, aid),
      };
      linien[f.id] = e;
      (angebote[paar(l.a, l.b)] = angebote[paar(l.a, l.b)] || []).push(e);
    };
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      for (const f of a.flotte) if (f.linie) eintragen(aid, f);
    }
    if (dazu) eintragen(dazu.aid, dazu.f);
    // Jede Strecke: Gäste wählen nach Anziehung. Mehr Angebot holt mehr Leute in die Luft, aber nicht unbegrenzt.
    for (const liste of Object.values(angebote)) {
      const n = grundNachfrage(st, liste[0].a, liste[0].b, tag);
      for (const gast of GAESTE) {
        let rest = liste.slice();
        // Häufigkeit zählt: ein Flug am Tag zieht weniger als zehn.
        const gewicht = (e) => e.att[gast] * Math.min(1.25, 0.55 + 0.12 * e.fluege);
        const S = liste.reduce((x, e) => x + gewicht(e), 0);
        let markt = n[gast] * S / (S + REGELN.zoegern);
        for (let runde = 0; runde < 3 && markt > 0.5 && rest.length; runde++) {
          const s2 = rest.reduce((x, e) => x + gewicht(e), 0);
          let uebrig = 0;
          const neu = [];
          for (const e of rest) {
            const will = markt * gewicht(e) / s2;
            const frei = e.kap - e.pax.urlaub - e.pax.geschaeft;
            const nimmt = Math.min(will, frei);
            e.pax[gast] += nimmt;
            if (will > nimmt + 0.01) uebrig += (will - nimmt) * 0.7; else neu.push(e);
          }
          rest = neu; markt = uebrig;
        }
      }
    }
    // Jede Stadt hat nur so viele Reisende. Sind es mehr Plätze als Leute, teilen sich alle den Kuchen.
    const bedient = {};
    for (const e of Object.values(linien)) {
      const n = e.pax.urlaub + e.pax.geschaeft;
      bedient[e.a] = (bedient[e.a] || 0) + n;
      bedient[e.b] = (bedient[e.b] || 0) + n;
    }
    const faktor = {};
    for (const c of Object.keys(bedient)) faktor[c] = Math.min(1, reisende(c) / bedient[c]);
    // Klassen, Geld, Ergebnis je Flugzeug.
    const airlines = {};
    for (const e of Object.values(linien)) {
      const a = st.airlines[e.aid], sv = profil(a), l = e.aid === (dazu && dazu.aid) && e.fid === dazu.f.id ? dazu.f.linie : flugzeugVon(a, e.fid).linie;
      const fk = Math.min(faktor[e.a], faktor[e.b]);
      e.pax.urlaub *= fk; e.pax.geschaeft *= fk;
      const D = klassenNachfrage({ lokal: e.pax, km: e.km, a: e.a, b: e.b }, sv);
      const S = { first: e.sitze.first * e.takt.rt, business: e.sitze.business * e.takt.rt, eco: e.sitze.eco * e.takt.rt };
      const first = Math.min(D.first, S.first);
      D.business += (D.first - first) * 0.6;
      const business = Math.min(D.business, S.business);
      D.eco += (D.business - business) * 0.5;
      const eco = Math.min(D.eco, S.eco);
      e.klassen = { first, business, eco };
      e.gaeste = 2 * (first + business + eco);        // beide Richtungen
      e.auslastung = e.kap > 0 ? (first + business + eco) / e.kap : 0;
      const gates = (l.pa === "gate" ? 1 : 0) + (l.pb === "gate" ? 1 : 0);
      const basis = ticket(e.km) * sv.preis * STUFEN[l.stufe || "normal"].preis;
      e.preis = basis;
      e.einnahmen = 2 * (eco * basis * KLASSEN.eco.preis * (1 + REGELN.gateEco * gates)
        + business * basis * KLASSEN.business.preis * (1 + REGELN.gateVorne * gates)
        + first * basis * KLASSEN.first.preis * (1 + REGELN.gateVorne * gates)) + e.gaeste * sv.extra;
      e.kosten.essen = e.gaeste * sv.kosten + 2 * (business * KLASSEN.business.service + first * KLASSEN.first.service) * sv.essenKosten * 0.5;
      e.kostenSumme = Object.values(e.kosten).reduce((x, y) => x + y, 0);
      e.gewinn = e.einnahmen - e.kostenSumme;
      e.nachfrage = (() => { const n = grundNachfrage(st, e.a, e.b, tag); return n.urlaub + n.geschaeft; })();
      const x = airlines[e.aid] || (airlines[e.aid] = { einnahmen: 0, kosten: 0, gewinn: 0, gaeste: 0 });
      x.einnahmen += e.einnahmen; x.kosten += e.kostenSumme; x.gewinn += e.gewinn; x.gaeste += e.gaeste;
    }
    return { tag, linien, airlines, angebote };
  }
  const GAESTE = ["urlaub", "geschaeft"];
  const flugzeugVon = (a, fid) => a.flotte.find((f) => f.id === fid) || null;
  const freieFlugzeuge = (a) => a.flotte.filter((f) => !f.linie);

  // Fixkosten einer Airline am Tag (ohne Flugzeuge): Assistenten und Zinsen.
  function fixkosten(st, a) {
    let k = 0;
    for (const [rolle, sterne] of Object.entries(a.assistenten || {})) if (sterne) k += ASSISTENTEN[rolle].gehalt[sterne];
    k += a.kredit * REGELN.kreditZins;
    return k;
  }

  // ---------- Vorschau: was bringt eine neue Linie? ----------
  // plan = { a, b, typ, fid (vorhandenes Flugzeug) oder nichts (neu kaufen), pa, pb, stufe, kabine }
  function pruefen(st, aid, plan) {
    const a = st.airlines[aid];
    if (!plan.a || !plan.b || plan.a === plan.b) return "gleich";
    const km = entfernung(plan.a, plan.b);
    if (!kannFliegen(plan.typ, km)) return "reichweite";
    const alt = plan.fid ? flugzeugVon(a, plan.fid) : null;
    for (const [s, art, altArt] of [[plan.a, plan.pa, alt && alt.linie && alt.linie.a === plan.a ? alt.linie.pa : alt && alt.linie && alt.linie.b === plan.a ? alt.linie.pb : null],
      [plan.b, plan.pb, alt && alt.linie && alt.linie.a === plan.b ? alt.linie.pa : alt && alt.linie && alt.linie.b === plan.b ? alt.linie.pb : null]]) {
      const zusatz = altArt === art ? 1 : 0;       // ein Flugzeug, das schon dort steht, gibt seinen Platz frei
      const doppelt = plan.a === plan.b ? 1 : 0;
      if (frei(st, s, art, aid) + zusatz - doppelt < 1) return "voll";
    }
    if (!plan.fid && a.geld < flugzeugPreis(plan.typ)) return "geld";
    return null;
  }
  function vorschau(st, aid, plan) {
    const a = st.airlines[aid];
    const alt = plan.fid ? flugzeugVon(a, plan.fid) : null;
    const f = { id: plan.fid || "__neu", typ: plan.typ, kabine: plan.kabine || (alt ? alt.kabine : kabineStandard(plan.typ, a)), linie: { a: plan.a, b: plan.b, pa: plan.pa, pb: plan.pb, stufe: plan.stufe || "normal" } };
    // Ein vorhandenes Flugzeug fliegt dann nicht mehr seine alte Linie.
    let gemerkt = null;
    if (alt) { gemerkt = alt.linie; alt.linie = null; }
    geaendert(st);
    const r = berechnen(st, tagVon(st), { aid, f });
    if (alt) alt.linie = gemerkt;
    geaendert(st);
    const e = r.linien[f.id];
    const spanne = REGELN.spanne[(a.assistenten && a.assistenten.analyst) || 0];
    const d = Math.max(1500, Math.abs(e.gewinn) * spanne);
    return {
      fluege: e.fluege, gaeste: e.gaeste, auslastung: e.auslastung, gewinn: e.gewinn, einnahmen: e.einnahmen, kosten: e.kostenSumme,
      spanne: [e.gewinn - d, e.gewinn + d], preis: e.preis, km: e.km, takt: e.takt, fehler: pruefen(st, aid, plan),
      kaufpreis: plan.fid ? 0 : flugzeugPreis(plan.typ), klassen: e.klassen, sitze: e.sitze,
    };
  }
  // Rat des Analysten: bester Platz an jedem Ende, bestes Flugzeug, beste Preisstufe.
  function rat(st, aid, a, b, fest) {
    const air = st.airlines[aid];
    const km = entfernung(a, b);
    const typen = [];
    for (const f of freieFlugzeuge(air)) if (kannFliegen(f.typ, km)) typen.push({ typ: f.typ, fid: f.id });
    if (fest && fest.fid) { const f = flugzeugVon(air, fest.fid); if (f && !typen.some((x) => x.fid === f.id)) typen.push({ typ: f.typ, fid: f.id }); }
    const kaufbar = Object.keys(TYPEN).filter((t) => kannFliegen(t, km) && TYPEN[t].preis <= air.geld);
    // Nicht alle durchrechnen: die drei kleinsten passenden und die zwei größten bezahlbaren.
    const auswahl = [...new Set([...kaufbar.slice(0, 3), ...kaufbar.slice(-2)])];
    for (const t of auswahl) typen.push({ typ: t, fid: null });
    let best = null;
    const platzWahl = (s) => ARTEN.filter((art) => frei(st, s, art, aid) > 0 || (fest && fest.fid && (() => { const f = flugzeugVon(air, fest.fid); return f && f.linie && ((f.linie.a === s && f.linie.pa === art) || (f.linie.b === s && f.linie.pb === art)); })()));
    const pas = fest && fest.pa ? [fest.pa] : platzWahl(a), pbs = fest && fest.pb ? [fest.pb] : platzWahl(b);
    const typWahl = fest && fest.typ ? typen.filter((x) => x.typ === fest.typ && (fest.fid ? x.fid === fest.fid : true)) : typen;
    for (const t of typWahl) for (const pa of pas) for (const pb of pbs) for (const stufe of (fest && fest.stufe ? [fest.stufe] : Object.keys(STUFEN))) {
      const plan = { a, b, typ: t.typ, fid: t.fid, pa, pb, stufe };
      if (pruefen(st, aid, plan)) continue;
      const v = vorschau(st, aid, plan);
      // Ein neues Flugzeug muss sich lohnen: der Kaufpreis zählt mit (verteilt auf 120 Tage).
      const wert = v.gewinn - (t.fid ? 0 : flugzeugPreis(t.typ) / 120);
      if (!best || wert > best.wert) best = { wert, plan, v };
    }
    return best;
  }

  // ---------- Linie anlegen, ändern, einstellen ----------
  function linieAnlegen(st, aid, plan) {
    const a = st.airlines[aid];
    const fehler = pruefen(st, aid, plan);
    if (fehler) return { ok: false, grund: fehler };
    let f = plan.fid ? flugzeugVon(a, plan.fid) : null;
    if (!f) {
      a.geld -= flugzeugPreis(plan.typ);
      f = { id: aid + "f" + a.naechste++, typ: plan.typ, kabine: plan.kabine || kabineStandard(plan.typ, a), linie: null, gekauft: tagVon(st) };
      a.flotte.push(f);
    } else if (plan.kabine) f.kabine = plan.kabine;
    f.linie = { a: plan.a, b: plan.b, pa: plan.pa, pb: plan.pb, stufe: plan.stufe || "normal" };
    f.seit = tagVon(st);
    f.verlauf = [];
    // Eine reservierte Stelle (gewonnene Versteigerung) ist damit belegt.
    for (const s of [plan.a, plan.b]) {
      const fh = flughafen(st, s);
      const i = fh.reserviert.findIndex((r) => r.aid === aid && (r.art === (s === plan.a ? plan.pa : plan.pb)));
      if (i >= 0) fh.reserviert.splice(i, 1);
    }
    geaendert(st);
    return { ok: true, fid: f.id };
  }
  // Platz an einem Ende wechseln (Gate oder Vorfeld), wenn frei.
  function platzWechseln(st, aid, fid, stadt, art) {
    const a = st.airlines[aid], f = flugzeugVon(a, fid);
    if (!f || !f.linie) return false;
    const seite = f.linie.a === stadt ? "pa" : f.linie.b === stadt ? "pb" : null;
    if (!seite || f.linie[seite] === art) return false;
    if (frei(st, stadt, art, aid) < 1) return false;
    f.linie[seite] = art;
    geaendert(st);
    return true;
  }
  function preisStufe(st, aid, fid, stufe) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f || !f.linie || !STUFEN[stufe]) return false;
    f.linie.stufe = stufe;
    geaendert(st);
    return true;
  }
  // Linie einstellen: Plätze sind sofort frei, kein Geld zurück (Florian, 2026-11-29). Das Flugzeug steht dann frei.
  function linieEinstellen(st, aid, fid) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f || !f.linie) return false;
    f.linie = null;
    geaendert(st);
    return true;
  }
  function flugzeugVerkaufen(st, aid, fid) {
    const a = st.airlines[aid];
    const i = a.flotte.findIndex((f) => f.id === fid);
    if (i < 0) return 0;
    const wert = verkaufWert(a.flotte[i]);
    a.flotte.splice(i, 1);
    a.geld += wert;
    geaendert(st);
    return wert;
  }
  function kabineSetzen(st, aid, fid, business, first) {
    const f = flugzeugVon(st.airlines[aid], fid);
    if (!f) return false;
    const g = kabineGrenzen(f.typ);
    f.kabine = { business: Math.max(0, Math.min(g.business, business)), first: Math.max(0, Math.min(g.first, first)) };
    geaendert(st);
    return true;
  }
  function grundsatzSetzen(st, aid, k, wert) {
    const a = st.airlines[aid];
    if (!GRUNDSAETZE[k] || !GRUNDSAETZE[k].optionen[wert]) return false;
    a.grundsaetze = { ...a.grundsaetze, [k]: wert };
    geaendert(st);
    return true;
  }
  function umbenennen(st, aid, name) {
    const n = String(name || "").replace(/\s+/g, " ").trim().slice(0, 28);
    if (!n) return false;
    st.airlines[aid].name = n;
    return true;
  }

  // ---------- Assistenten ----------
  // Analyst: schätzt neue Linien genauer und empfiehlt. Controller: Wochenbericht mit Hinweisen.
  const ASSISTENTEN = {
    analyst: { name: "Analyst", text: "Schätzt neue Linien und empfiehlt Platz, Flugzeug und Preis. Je mehr Sterne, desto genauer.", gehalt: { 1: 1500, 2: 3500, 3: 7000 } },
    controller: { name: "Controller", text: "Schreibt jede Woche einen Bericht und zeigt, welche Linien Hilfe brauchen.", gehalt: { 1: 2000, 2: 2000, 3: 2000 } },
  };
  function einstellen(st, aid, rolle, sterne) {
    const a = st.airlines[aid];
    if (!ASSISTENTEN[rolle]) return false;
    a.assistenten = { ...a.assistenten, [rolle]: sterne || 0 };
    geaendert(st);
    return true;
  }

  // ---------- Drehkreuz ----------
  function drehkreuzPreis(st, aid, stadt) {
    const k = STADT[stadt].k;
    const schon = Object.values(st.flughaefen).filter((f) => f.drehkreuz === aid).length;
    return REGELN.drehkreuzPreis[k] * Math.pow(REGELN.drehkreuzTeurer, schon);
  }
  function drehkreuzMoeglich(st, aid, stadt) {
    if (STADT[stadt].k < 2) return "klein";
    const f = flughafen(st, stadt);
    if (f.drehkreuz) return f.drehkreuz === aid ? "deins" : "vergeben";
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
  const drehkreuzeVon = (st, aid) => Object.keys(st.flughaefen).filter((s) => st.flughaefen[s].drehkreuz === aid);

  // ---------- Firmenwert, Aktien, Übernahme ----------
  function firmenwert(st, aid) {
    const a = st.airlines[aid];
    if (a.weg) return 0;
    let w = a.geld - a.kredit;
    for (const f of a.flotte) w += verkaufWert(f);
    for (const s of drehkreuzeVon(st, aid)) w += REGELN.drehkreuzPreis[STADT[s].k] * 0.5;
    const v = a.verlauf.slice(-7);
    const schnitt = v.length ? v.reduce((x, y) => x + y.gewinn, 0) / v.length : 0;
    w += REGELN.gewinnWert * Math.max(0, schnitt);
    for (const [ziel, pct] of Object.entries(a.anteile || {})) if (st.airlines[ziel] && !st.airlines[ziel].weg) w += kurs(st, ziel) * pct;
    return Math.max(REGELN.mindestWert, w);
  }
  // Wem gehört eine Airline? halter: { aid oder "boerse": Prozent }. Jede Airline ist eine Aktiengesellschaft.
  const aktie = (st, aid) => st.aktien[aid];
  const kurs = (st, aid) => st.aktien[aid] ? st.aktien[aid].kurs : 0;        // Preis für 1 % der Anteile
  const anteil = (st, besitzer, ziel) => (st.aktien[ziel] && st.aktien[ziel].halter[besitzer]) || 0;
  const r2 = (x) => Math.round(x * 100) / 100;
  // Was kosten x % (große Käufe treiben den Preis)?
  const kaufPreis = (st, ziel, pct) => kurs(st, ziel) * pct * (1 + pct * REGELN.kursDruck);
  const verkaufErloes = (st, ziel, pct) => kurs(st, ziel) * pct * (1 - pct * REGELN.kursDruck * 0.7);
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
  // Kaufen: zuerst von der Börse. Eigene Anteile zurück: auch von Rivalen, aber nur mit Aufschlag.
  function aktienKaufbar(st, kaeufer, ziel) {
    const h = st.aktien[ziel].halter;
    let n = h.boerse || 0;
    if (kaeufer === ziel) for (const [w, p] of Object.entries(h)) if (w !== "boerse" && w !== ziel) n += p;
    return r2(n);
  }
  function aktienKaufen(st, kaeufer, ziel, pct) {
    pct = r2(Math.min(pct, aktienKaufbar(st, kaeufer, ziel)));
    if (pct <= 0 || st.airlines[ziel].weg) return { ok: false, grund: "keine" };
    const h = st.aktien[ziel].halter;
    const vonBoerse = Math.min(pct, h.boerse || 0);
    let kosten = kaufPreis(st, ziel, vonBoerse);
    const vonRivalen = [];
    let rest = r2(pct - vonBoerse);
    if (rest > 0) {
      for (const [w, p] of Object.entries(h).filter(([w]) => w !== "boerse" && w !== ziel).sort((x, y) => y[1] - x[1])) {
        const n = Math.min(rest, p);
        kosten += kurs(st, ziel) * n * (1 + REGELN.rueckkaufAufschlag);
        vonRivalen.push([w, n]);
        rest = r2(rest - n);
        if (rest <= 0) break;
      }
    }
    const k = st.airlines[kaeufer];
    if (k.geld < kosten) return { ok: false, grund: "geld", kosten };
    k.geld -= kosten;
    if (vonBoerse > 0) halterSetzen(st, ziel, "boerse", -vonBoerse);
    for (const [w, n] of vonRivalen) { halterSetzen(st, ziel, w, -n); st.airlines[w].geld += kurs(st, ziel) * n * (1 + REGELN.rueckkaufAufschlag); }
    halterSetzen(st, ziel, kaeufer, pct);
    st.aktien[ziel].kurs *= 1 + pct * REGELN.kursDruck;
    geaendert(st);
    uebernahmePruefen(st, ziel);
    return { ok: true, kosten, pct };
  }
  function aktienVerkaufen(st, verkaeufer, ziel, pct) {
    pct = r2(Math.min(pct, anteil(st, verkaeufer, ziel)));
    if (pct <= 0) return { ok: false };
    const erloes = verkaufErloes(st, ziel, pct);
    st.airlines[verkaeufer].geld += erloes;
    halterSetzen(st, ziel, verkaeufer, -pct);
    halterSetzen(st, ziel, "boerse", pct);
    st.aktien[ziel].kurs *= 1 - pct * REGELN.kursDruck * 0.7;
    geaendert(st);
    return { ok: true, erloes, pct };
  }
  // Ab 51 % gehört einem die Airline: Flugzeuge, Linien, Plätze, Drehkreuze, Geld und Schulden.
  function uebernahmePruefen(st, ziel) {
    const h = st.aktien[ziel].halter;
    for (const [wer, p] of Object.entries(h)) {
      if (wer === "boerse" || wer === ziel || p < REGELN.mehrheit) continue;
      if (ziel === SPIELER) { st.ende = { grund: "uebernommen", von: wer, tag: tagVon(st) }; melden(st, { art: "ende", text: `${st.airlines[wer].name} hat die Mehrheit an deiner Airline.` }); return true; }
      uebernehmen(st, wer, ziel);
      return true;
    }
    return false;
  }
  function uebernehmen(st, kaeufer, ziel) {
    const k = st.airlines[kaeufer], z = st.airlines[ziel];
    for (const f of z.flotte) { f.id = kaeufer + "f" + k.naechste++; k.flotte.push(f); }
    z.flotte = [];
    for (const s of drehkreuzeVon(st, ziel)) st.flughaefen[s].drehkreuz = drehkreuzeVon(st, kaeufer).includes(s) ? kaeufer : kaeufer;
    for (const fh of Object.values(st.flughaefen)) for (const r of fh.reserviert) if (r.aid === ziel) r.aid = kaeufer;
    // Die anderen Anteilseigner bekommen ihren Anteil aus der Kasse der übernommenen Airline (soweit sie reicht).
    let kasse = Math.max(0, z.geld - z.kredit);
    for (const [wer, p] of Object.entries(st.aktien[ziel].halter)) {
      if (wer === "boerse" || wer === ziel || wer === kaeufer || !st.airlines[wer]) continue;
      const betrag = Math.min(kasse, kurs(st, ziel) * p);
      st.airlines[wer].geld += betrag; kasse -= betrag;
      if (st.airlines[wer].anteile) delete st.airlines[wer].anteile[ziel];
    }
    k.geld += kasse;
    k.kredit += Math.max(0, z.kredit - Math.max(0, z.geld));
    if (k.anteile) delete k.anteile[ziel];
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
      if (wer === aid) continue;
      const betrag = D * p / 100;
      raus += betrag;
      if (wer !== "boerse" && st.airlines[wer] && !st.airlines[wer].weg) { st.airlines[wer].geld += betrag; st.airlines[wer].dividenden = (st.airlines[wer].dividenden || 0) + betrag; }
    }
    a.geld -= raus;
    a.letzteDividende = raus;
    return raus;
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
  function kreditAufnehmen(st, aid, betrag) {
    const a = st.airlines[aid];
    const b = Math.min(betrag, kreditRahmen(st, aid) - a.kredit);
    if (b <= 0) return false;
    a.kredit += b; a.geld += b;
    geaendert(st);
    return true;
  }
  function tilgen(st, aid, betrag) {
    const a = st.airlines[aid];
    const b = Math.min(betrag, a.kredit, Math.max(0, a.geld));
    if (b <= 0) return false;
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
      grundsaetze: { ...VORLAGEN[d.service || "standard"] }, assistenten: {},
      ruf: REGELN.rufStart, geld: d.geld, kredit: 0, flotte: [], naechste: 1, verlauf: [], woche: 0, anteile: {},
      uebernahmen: 0, pleiteTage: 0, weg: null,
    };
  }
  // opt: { airline: Index in AIRLINES oder { name, farbe, farbe2, kurz }, gegner, manager, seed }
  function neuesSpiel(opt) {
    opt = opt || {};
    const st = {
      version: 4, zeit: 0, rng: (opt.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0, kerosin: 1,
      airlines: {}, reihenfolge: [SPIELER], flughaefen: {}, aktien: {}, auktion: null, meldungen: [], berichte: [],
      ziel: 0, pleite: { stufe: 0, tage: 0 }, ende: null, stand: 0, platz: null,
      gegner: GEGNER[opt.gegner] ? opt.gegner : "mittel",
    };
    st.saat = st.rng;
    st.manager = managerPruefen(opt.manager);
    const wahl = typeof opt.airline === "object" && opt.airline ? opt.airline : AIRLINES[opt.airline || 0] || AIRLINES[0];
    const p = neueAirline(SPIELER, { name: opt.name || wahl.name, kurz: wahl.kurz, farbe: wahl.farbe, farbe2: wahl.farbe2, geld: REGELN.startGeld });
    st.airlines[SPIELER] = p;
    st.aktien[SPIELER] = { halter: { [SPIELER]: 100 }, kurs: 0, verlauf: [] };
    rivalenAufstellen(st);
    st.aktien[SPIELER].kurs = firmenwert(st, SPIELER) / 100;
    for (const aid of st.reihenfolge) st.aktien[aid].verlauf = [Math.round(st.aktien[aid].kurs)];
    geaendert(st);
    return st;
  }
  // Rivalen starten unterschiedlich groß, damit es von Anfang an Große und Kleine gibt.
  const RIVALEN_GELD = { 1: 2500000, 2: 5000000, 3: 10000000, 4: 20000000, 5: 40000000 };
  const RIVALEN_FLOTTE = { 1: 2, 2: 4, 3: 6, 4: 9, 5: 13 };
  function rivalenAufstellen(st) {
    const g = GEGNER[st.gegner];
    const vergeben = new Set();
    for (const R of RIVALEN) {
      const basis = R.start || ALLE.filter((c) => c.r === R.r && !vergeben.has(c.id)).sort((x, y) => y.k - x.k || y.g - x.g)[0].id;
      vergeben.add(basis);
      const a = neueAirline(R.id, { name: R.name, farbe: R.farbe, r: R.r, geld: RIVALEN_GELD[R.groesse] * g.geld, service: zufall(st) < 0.25 ? "billig" : zufall(st) < 0.15 ? "premium" : "standard" });
      a.basis = basis;
      a.groesse = R.groesse;
      st.airlines[R.id] = a;
      st.reihenfolge.push(R.id);
      const eigen = 55 + Math.round(zufall(st) * 30);
      st.aktien[R.id] = { halter: { [R.id]: eigen, boerse: 100 - eigen }, kurs: 0, verlauf: [] };
    }
    // Startflotten: abwechselnd, damit die Großen nicht alles zuerst belegen.
    for (let runde = 0; runde < 13; runde++) {
      for (const R of RIVALEN) {
        if (runde >= RIVALEN_FLOTTE[R.groesse]) continue;
        const a = st.airlines[R.id];
        const vorher = a.geld;
        a.geld += 15000000;                       // die Startflotte ist schon bezahlt
        kiNeueLinie(st, R.id, { start: true });
        a.geld = vorher;
      }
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
  function angebote(st, kontinent) {
    const orte = ALLE.filter((c) => c.r === kontinent && c.k <= 2);
    const typ = "libelle";
    const out = [], genutzt = new Set();
    // Erst zwei kleine Flughäfen und lauter verschiedene. Wo das nicht reicht (Ozeanien), darf ein Ende ein großer Flughafen
    // sein oder sich ein Flughafen wiederholen.
    for (const [maxK, streng] of [[2, true], [3, true], [3, false]]) {
      if (out.length === 3) break;
      const liste = [];
      for (let i = 0; i < orte.length; i++) for (let j = i + 1; j < orte.length; j++) {
        if (orte[i].k + orte[j].k > maxK) continue;
        const a = orte[i].k <= orte[j].k ? orte[i].id : orte[j].id, b = a === orte[i].id ? orte[j].id : orte[i].id, km = entfernung(a, b);
        if (km < 250 || km > 1450) continue;
        if (out.some((o) => o.plan.a === a && o.plan.b === b)) continue;
        const pa = frei(st, a, "vorfeld", SPIELER) ? "vorfeld" : "gate", pb = frei(st, b, "vorfeld", SPIELER) ? "vorfeld" : "gate";
        const plan = { a, b, typ, pa, pb, stufe: "normal" };
        if (pruefen(st, SPIELER, plan)) continue;
        liste.push({ plan, schnell: schnell(st, SPIELER, a, b, typ, pa, pb) });
      }
      liste.sort((x, y) => y.schnell - x.schnell);
      for (const x of liste.slice(0, 40)) {
        if (out.length === 3) break;
        if (streng && (genutzt.has(x.plan.a) || genutzt.has(x.plan.b))) continue;
        const v = vorschau(st, SPIELER, x.plan);
        if (v.gewinn <= 0) continue;
        out.push({ plan: x.plan, gewinn: v.gewinn, spanne: v.spanne });
        genutzt.add(x.plan.a); genutzt.add(x.plan.b);
      }
    }
    return out;
  }

  // ---------- Rivalen ----------
  // Schnelle Schätzung ohne ganze Tagesrechnung (für die Rivalen, die viele Strecken ansehen).
  function schnell(st, aid, a, b, typ, pa, pb) {
    const air = st.airlines[aid], sv = profil(air), t = TYPEN[typ];
    const km = entfernung(a, b), tk = takt(air, typ, km);
    const n = grundNachfrage(st, a, b, tagVon(st));
    const D = n.urlaub + n.geschaeft;
    const rg = rechnung(st);
    const fremde = (rg.angebote[paar(a, b)] || []).filter((e) => e.aid !== aid);
    const fremdKap = fremde.reduce((x, e) => x + e.kap, 0);
    const anteilMarkt = 1 / (1 + fremde.length) * 0.68;
    const kap = Math.round(t.sitze * sv.sitze) * tk.rt;
    const pax = Math.max(0, Math.min(kap, D * anteilMarkt, Math.max(D * 0.15, D - fremdKap * 0.8)));
    const erloes = 2 * pax * ticket(km) * sv.preis * (1 + (n.geschaeft / D) * 0.4);
    const kosten = tk.fluege * km * t.verbrauch * sv.betrieb + tk.rt * (REGELN.gebuehr[STADT[a].k] + REGELN.gebuehr[STADT[b].k]) * t.groesse
      + t.crew * Math.max(1, tk.fluege * tk.flug / 12) + tk.fluege * tk.flug * t.groesse * REGELN.technik + miete(st, a, pa, aid) + miete(st, b, pb, aid) + 2 * pax * sv.kosten;
    return erloes - kosten;
  }
  const KI_TYPEN = ["libelle", "crj900", "falke", "a320", "kranich", "albatros", "a350", "b777", "a380"];
  // Ein Rivale sucht sich eine neue Linie: von seinen Flughäfen zu passenden Zielen, mit freien Plätzen.
  function kiNeueLinie(st, aid, opt) {
    opt = opt || {};
    const a = st.airlines[aid], g = GEGNER[st.gegner];
    const eigeneOrte = [...new Set(a.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]))];
    const starts = [...new Set([a.basis, ...eigeneOrte])].filter((s) => frei(st, s, "vorfeld", aid) + frei(st, s, "gate", aid) > 0);
    if (!starts.length) return false;
    const heim = ALLE.filter((c) => c.r === a.r);
    const kandidaten = [];
    for (let i = 0; i < 18; i++) {
      const von = starts[Math.floor(zufall(st) * starts.length)];
      const pool = zufall(st) < 0.75 ? heim : ALLE;
      const nach = pool[Math.floor(zufall(st) * pool.length)].id;
      if (nach === von || entfernung(von, nach) < 250) continue;
      if (a.flotte.some((f) => f.linie && paar(f.linie.a, f.linie.b) === paar(von, nach))) continue;
      const platz = (s) => {
        const gf = frei(st, s, "gate", aid), vf = frei(st, s, "vorfeld", aid);
        if (!gf && !vf) return null;
        if (gf && (!vf || (STADT[s].k >= 2 && zufall(st) < g.klug * 0.6))) return "gate";
        return vf ? "vorfeld" : "gate";
      };
      const pa = platz(von), pb = platz(nach);
      if (!pa || !pb) continue;
      const km = entfernung(von, nach);
      for (const typ of KI_TYPEN) {
        if (!kannFliegen(typ, km) || (!opt.fid && TYPEN[typ].preis > a.geld - 200000)) continue;
        if (opt.fid && flugzeugVon(a, opt.fid).typ !== typ) continue;
        const w = schnell(st, aid, von, nach, typ, pa, pb);
        kandidaten.push({ plan: { a: von, b: nach, typ, pa, pb, stufe: "normal", fid: opt.fid }, w: w - (opt.fid ? 0 : TYPEN[typ].preis / 150) });
      }
    }
    if (!kandidaten.length) return false;
    kandidaten.sort((x, y) => y.w - x.w);
    // Kluge Rivalen nehmen die beste Strecke, andere irgendeine aus den guten.
    const idx = zufall(st) < g.klug ? 0 : Math.floor(zufall(st) * Math.min(5, kandidaten.length));
    const k = kandidaten[idx];
    if (k.w <= (opt.start ? -2000 : 1000)) return false;
    if (zufall(st) < 0.3 && STADT[k.plan.a].k >= 2) k.plan.stufe = zufall(st) < 0.5 ? "angreifen" : "abschoepfen";
    return linieAnlegen(st, aid, k.plan).ok;
  }
  function kiTag(st, tag) {
    const g = GEGNER[st.gegner];
    const rg = rechnung(st);
    st.reihenfolge.forEach((aid, i) => {
      if (aid === SPIELER) return;
      const a = st.airlines[aid];
      if (a.weg || (tag + i) % g.takt) return;
      // 1. Verlustlinien einstellen (nach ein paar schlechten Tagen), das Flugzeug fliegt dann woanders oder wird verkauft.
      for (const f of a.flotte.slice()) {
        if (!f.linie || (f.verlust || 0) < 6) continue;
        linieEinstellen(st, aid, f.id);
        f.verlust = 0;
        if (!kiNeueLinie(st, aid, { fid: f.id })) flugzeugVerkaufen(st, aid, f.id);
      }
      for (const f of freieFlugzeuge(a)) if (!kiNeueLinie(st, aid, { fid: f.id })) flugzeugVerkaufen(st, aid, f.id);
      // 2. Geldnot: erst Kredit, dann eigene Anteile verkaufen.
      if (a.geld < 0) {
        if (!kreditAufnehmen(st, aid, -a.geld + 500000) && anteil(st, aid, aid) > 60) aktienVerkaufen(st, aid, aid, 5);
        return;
      }
      // 3. Wachsen.
      // Nicht jede Runde: Rivalen wachsen in Schüben und behalten eine Reserve (sonst ist die Welt nach wenigen Wochen voll).
      const versuche = a.groesse >= 4 ? 2 : 1;
      if (zufall(st) < 0.35 + g.klug * 0.3) for (let n = 0; n < versuche; n++) if (a.geld > 1500000 + a.flotte.length * 150000) kiNeueLinie(st, aid);
      // 4. Volle Linien: ein zweites Flugzeug dazu.
      for (const f of a.flotte) {
        const e = f.linie && rg.linien[f.id];
        if (!e || e.auslastung < 0.97 || e.nachfrage < e.kap * 1.6 || a.geld < TYPEN[f.typ].preis + 1000000) continue;
        if (zufall(st) > g.klug) continue;
        const plan = { ...f.linie, typ: f.typ };
        if (!pruefen(st, aid, plan)) { linieAnlegen(st, aid, plan); break; }
      }
      // 5. Drehkreuz an einem großen Flughafen mit vielen eigenen Linien.
      if (a.geld > 8000000 && zufall(st) < g.klug * 0.3) {
        const n = {};
        for (const f of a.flotte) if (f.linie) for (const s of [f.linie.a, f.linie.b]) n[s] = (n[s] || 0) + 1;
        const ziel = Object.keys(n).filter((s) => n[s] >= 4 && !drehkreuzMoeglich(st, aid, s)).sort((x, y) => n[y] - n[x])[0];
        if (ziel && a.geld > drehkreuzPreis(st, aid, ziel) * 1.5) drehkreuzKaufen(st, aid, ziel);
      }
      // 6. Kredit zurückzahlen, wenn genug da ist.
      if (a.kredit > 0 && a.geld > a.kredit + 3000000) tilgen(st, aid, a.kredit);
    });
    // Einmal pro Woche: Rivalen kaufen Anteile an kleineren Airlines und übernehmen sie irgendwann.
    if (tag % 7 === 3) kiAktien(st);
  }
  function kiAktien(st) {
    const g = GEGNER[st.gegner];
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER) continue;
      const a = st.airlines[aid];
      if (a.weg || zufall(st) > g.aktien * 0.5) continue;
      const wert = firmenwert(st, aid);
      if (a.geld < 4000000) continue;
      // Am liebsten dort weitermachen, wo schon Anteile liegen.
      const ziele = st.reihenfolge.filter((x) => x !== aid && !st.airlines[x].weg && aktienKaufbar(st, aid, x) > 0
        && firmenwert(st, x) < wert * 0.5 && (x === SPIELER ? zufall(st) < g.aktien : st.airlines[x].r === a.r || anteil(st, aid, x) > 0));
      if (!ziele.length) continue;
      ziele.sort((x, y) => anteil(st, aid, y) - anteil(st, aid, x) || firmenwert(st, x) - firmenwert(st, y));
      const ziel = ziele[0];
      let pct = Math.min(aktienKaufbar(st, aid, ziel), 3 + Math.round(zufall(st) * 7));
      while (pct > 0.5 && kaufPreis(st, ziel, pct) > a.geld - 2000000) pct = r2(pct / 2);
      if (pct >= 0.5) {
        aktienKaufen(st, aid, ziel, pct);
        if (ziel === SPIELER) melden(st, { art: "aktienkauf", aid, text: `${a.name} kauft ${pct.toLocaleString("de-DE")} % deiner Airline.` });
      }
    }
  }

  // ---------- Ausbau und Versteigerung ----------
  function ausbauTag(st, tag) {
    for (const s of Object.keys(st.flughaefen)) {
      const f = st.flughaefen[s];
      f.reserviert = f.reserviert.filter((r) => r.bis >= tag);
      f.vollTage = istVoll(st, s) ? f.vollTage + 1 : 0;
      if (f.vollTage < REGELN.ausbauTage || f.ausbau >= REGELN.ausbauMax || st.auktion) continue;
      f.ausbau++;
      f.vollTage = 0;
      const k = STADT[s].k;
      // Das neue Gate wird versteigert, die neuen Stellplätze sind sofort frei zu mieten.
      const teilnehmer = [...new Set(belegung(st, s).gate.concat(belegung(st, s).vorfeld).map((x) => x.aid))].filter((aid) => !st.airlines[aid].weg);
      const max = {};
      for (const aid of teilnehmer) if (aid !== SPIELER) max[aid] = Math.round(REGELN.auktionWert[k] * (0.5 + zufall(st)) * (0.7 + 0.6 * GEGNER[st.gegner].klug) / REGELN.auktionSchritt[k]) * REGELN.auktionSchritt[k];
      // Ein reservierter Platz zählt bis zur Versteigerung als belegt.
      f.reserviert.push({ aid: "__auktion", art: "gate", bis: tag + 2 });
      st.auktion = { stadt: s, art: "gate", stand: REGELN.auktionStart[k], fuehrer: null, schritt: REGELN.auktionSchritt[k], max, teilnehmer, spieler: teilnehmer.includes(SPIELER), phase: "bereit", tag };
      melden(st, { art: "ausbau", stadt: s, text: `${STADT[s].name} war lange voll und baut aus: 1 Gate und 2 Stellplätze mehr.` });
      if (!st.auktion.spieler) auktionAuto(st);
    }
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
    if (A.fuehrer !== SPIELER) kiGateNutzen(st, A.fuehrer, A.stadt);
    geaendert(st);
    return { sieger: A.fuehrer, preis: A.stand, stadt: A.stadt };
  }
  // Ein Rivale, der ein Gate gewonnen hat, stellt gleich eine Linie darauf.
  function kiGateNutzen(st, aid, stadt) {
    const a = st.airlines[aid];
    const f = a.flotte.find((x) => x.linie && ((x.linie.a === stadt && x.linie.pa === "vorfeld") || (x.linie.b === stadt && x.linie.pb === "vorfeld")));
    const fh = flughafen(st, stadt);
    if (f) {
      if (f.linie.a === stadt) f.linie.pa = "gate"; else f.linie.pb = "gate";
      fh.reserviert = fh.reserviert.filter((r) => r.aid !== aid);
      geaendert(st);
    }
  }

  // ---------- Ziele ----------
  // Sechs Ziele nacheinander (Florian, 2026-11-29). Danach geht das Spiel endlos weiter.
  const ZIELE = [
    { id: "linie", text: "Eröffne deine erste Linie", pruefen: (st, p) => p.flotte.some((f) => f.linie) },
    { id: "gross", text: "Fliege einen großen Flughafen an", pruefen: (st, p) => p.flotte.some((f) => f.linie && (STADT[f.linie.a].k >= 2 || STADT[f.linie.b].k >= 2)) },
    { id: "drehkreuz", text: "Kaufe dein erstes Drehkreuz", pruefen: (st) => drehkreuzeVon(st, SPIELER).length > 0 },
    { id: "uebernahme", text: "Übernimm eine andere Airline", pruefen: (st, p) => (p.uebernahmen || 0) > 0 },
    { id: "kontinent", text: "Werde die größte Airline deines Kontinents", pruefen: (st) => platz(st, kontinentVonSpieler(st)) === 1 },
    { id: "welt", text: "Werde die größte Airline der Welt", pruefen: (st) => platz(st) === 1 },
  ];
  function zielStand(st) { return st.ziel < ZIELE.length ? { ...ZIELE[st.ziel], nr: st.ziel + 1, von: ZIELE.length, belohnung: REGELN.zielBelohnung[st.ziel] } : null; }
  function zielPruefen(st) {
    const p = st.airlines[SPIELER];
    let erreicht = null;
    while (st.ziel < ZIELE.length && ZIELE[st.ziel].pruefen(st, p)) {
      p.geld += REGELN.zielBelohnung[st.ziel];
      erreicht = { ...ZIELE[st.ziel], belohnung: REGELN.zielBelohnung[st.ziel] };
      melden(st, { art: "ziel", text: `Ziel erreicht: ${ZIELE[st.ziel].text}. Belohnung: ${Math.round(REGELN.zielBelohnung[st.ziel] / 1000)} Tsd.` });
      st.ziel++;
    }
    return erreicht;
  }

  // ---------- Rangliste ----------
  function kontinentVonSpieler(st) {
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
    const p = st.airlines[SPIELER];
    if (p.geld >= 0) { st.pleite = { stufe: 0, tage: 0 }; return; }
    st.pleite.tage++;
    if (st.pleite.stufe === 0) { st.pleite.stufe = 1; melden(st, { art: "mahnung", text: "Deine Kasse ist im Minus. Nimm einen Kredit, verkaufe ein Flugzeug oder Anteile." }); }
    else if (st.pleite.stufe === 1 && st.pleite.tage > REGELN.mahnTage) { st.pleite.stufe = 2; st.pleite.tage = 0; melden(st, { art: "letzte", text: "Letzte Chance: Noch drei Tage im Minus, dann ist deine Airline pleite." }); }
    else if (st.pleite.stufe === 2 && st.pleite.tage >= REGELN.letzteChanceTage) { st.ende = { grund: "pleite", tag: tagVon(st) }; }
    for (const aid of st.reihenfolge) {
      if (aid === SPIELER) continue;
      const a = st.airlines[aid];
      if (a.weg) continue;
      a.pleiteTage = a.geld < 0 ? a.pleiteTage + 1 : 0;
      if (a.pleiteTage >= REGELN.rivalenPleiteTage) rivalePleite(st, aid);
    }
  }
  function rivalePleite(st, aid) {
    const a = st.airlines[aid];
    a.flotte = [];
    for (const s of drehkreuzeVon(st, aid)) st.flughaefen[s].drehkreuz = null;
    for (const x of st.reihenfolge) { const b = st.airlines[x]; if (b.anteile) delete b.anteile[aid]; }
    st.aktien[aid].halter = {};
    a.weg = { grund: "pleite", tag: tagVon(st) };
    geaendert(st);
    melden(st, { art: "pleite", aid, text: `${a.name} ist pleite. Ihre Gates und Stellplätze sind frei.` });
  }

  // ---------- Ein Tag ist um ----------
  function tagesAbschluss(st) {
    const tag = tagVon(st) - 1;      // der Tag, der gerade zu Ende ging
    const rg = rechnung(st);
    let spielerTag = null;
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      const x = rg.airlines[aid] || { einnahmen: 0, kosten: 0, gewinn: 0, gaeste: 0 };
      const fix = fixkosten(st, a);
      const g = x.gewinn - fix;
      a.geld += g;
      a.woche += g;
      let gates = 0, ende = 0;
      for (const f of a.flotte) {
        if (!f.linie) continue;
        const e = rg.linien[f.id];
        f.verlauf = (f.verlauf || []).concat([Math.round(e ? e.gewinn : 0)]).slice(-14);
        f.verlust = e && e.gewinn < 0 ? (f.verlust || 0) + 1 : 0;
        gates += (f.linie.pa === "gate") + (f.linie.pb === "gate"); ende += 2;
      }
      const sv = profil(a);
      const ziel = 50 + 10 * sv.komfort + (ende ? REGELN.gateRuf * (gates / ende - 0.3) : 0);
      a.ruf = Math.max(10, Math.min(100, a.ruf + (ziel - a.ruf) * 0.05));
      a.verlauf.push({ tag, gewinn: Math.round(g), einnahmen: Math.round(x.einnahmen), kosten: Math.round(x.kosten + fix), geld: Math.round(a.geld), gaeste: Math.round(x.gaeste), wert: 0 });
      if (a.verlauf.length > 200) a.verlauf.shift();
      if (aid === SPIELER) spielerTag = { tag, gewinn: g, einnahmen: x.einnahmen, kosten: x.kosten + fix, gaeste: x.gaeste };
    }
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
    pleitePruefen(st);
    for (const aid of st.reihenfolge) if (!st.airlines[aid].weg && st.aktien[aid]) uebernahmePruefen(st, aid);
    const ziel = zielPruefen(st);
    st.platz = platz(st);
    st.letzterTag = spielerTag;
    geaendert(st);
    return { tag, spieler: spielerTag, bericht, ziel };
  }
  // Zeit läuft (in Tagen). Liefert die Tagesabschlüsse, die dabei passiert sind.
  function vorruecken(st, tage) {
    const out = [];
    if (st.ende || st.auktion) return out;
    let rest = tage;
    while (rest > 0 && !st.ende && !st.auktion) {
      const bisTag = Math.floor(st.zeit) + 1 - st.zeit;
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
    const tk = takt(a, f.typ, km);
    const phase = ((st.zeit * tk.rt + hash(f.id)) % 1) * tk.umlauf;
    const w = profil(a).wende;
    if (phase < tk.flug) return { a: f.linie.a, b: f.linie.b, anteil: phase / tk.flug, hin: true, amBoden: false };
    if (phase < tk.flug + w) return { a: f.linie.a, b: f.linie.b, anteil: 1, hin: true, amBoden: true };
    if (phase < 2 * tk.flug + w) return { a: f.linie.a, b: f.linie.b, anteil: 1 - (phase - tk.flug - w) / tk.flug, hin: false, amBoden: false };
    return { a: f.linie.a, b: f.linie.b, anteil: 0, hin: false, amBoden: true };
  }

  // ---------- Speichern ----------
  function laden(json) {
    let st;
    try { st = typeof json === "string" ? JSON.parse(json) : json; } catch (e) { return null; }
    // Ältere Stände (mit Slots) lassen sich nicht umrechnen: Dann beginnt ein neues Spiel (Florian, 2026-11-29).
    if (!st || st.version !== 4) return null;
    st.manager = managerPruefen(st.manager);
    return st;
  }
  const istAlterStand = (json) => { try { const st = typeof json === "string" ? JSON.parse(json) : json; return !!st && st.version !== 4; } catch (e) { return false; } };
  const klonen = (st) => JSON.parse(JSON.stringify(st));

  return {
    SPIELER, REGELN, AIRLINES, RIVALEN, GEGNER, START_STUFE, KONTINENTE, ALLE, STADT, TYPEN, GRUPPEN, STUFEN, KLASSEN, KLASSEN_MAX, GRUNDSAETZE, VORLAGEN, SERVICE, SAISONEN, ASSISTENTEN, ZIELE, ARTEN,
    GESCHLECHTER, AUSSEHEN, aussehenFuer, managerPruefen, managerSetzen, anrede,
    neuesSpiel, laden, istAlterStand, klonen, entfernung, tagVon, saison, ticket, grundNachfrage, reisende, staedte, profil,
    flughafen, plaetzeGesamt, belegung, frei, platzListe, istVoll, miete,
    kabineGrenzen, kabineStandard, sitzeVon, takt, kannFliegen, flugzeugPreis, verkaufWert, flugzeugVon, freieFlugzeuge,
    rechnung, berechnen, fixkosten, pruefen, vorschau, rat, linieAnlegen, platzWechseln, preisStufe, linieEinstellen, flugzeugVerkaufen, kabineSetzen, grundsatzSetzen, umbenennen,
    einstellen, drehkreuzPreis, drehkreuzMoeglich, drehkreuzKaufen, drehkreuzeVon,
    firmenwert, kurs, anteil, kaufPreis, verkaufErloes, aktienKaufbar, aktienKaufen, aktienVerkaufen, kursTrend, aktie,
    kreditRahmen, kreditAufnehmen, tilgen,
    angebote, schnell, kiNeueLinie, kiTag,
    auktionBieten, auktionKi, auktionEnde, auktionAuto,
    zielStand, zielPruefen, rangliste, platz, kontinentVonSpieler, kontinentVonAirline, wochenbericht,
    tagesAbschluss, vorruecken, position,
  };
});
