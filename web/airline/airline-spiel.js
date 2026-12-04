// Oberfläche von "Airlines". Alle Regeln stehen in airline-logik.js, die Karte in airline-karte.js.
//
// Seit 2026-11-29 (Florian): Gates und Vorfeld-Stellplätze statt Slots mit Uhrzeit. Ein Flugzeug fliegt fest eine Linie.
// Aufbau: Karte zum Schauen, Flughafen antippen zeigt ihn von oben. Linien legt man in einem einzigen Fenster an.
// Jede Airline ist eine Aktiengesellschaft (Börse im Menü oben).
(function () {
  "use strict";

  const L = window.AirLogik;
  const K = window.AirKarte;
  const P = L.SPIELER;
  // Drei Spielstände (Florian, 2026-11-29). Platz 1 nutzt den alten Schlüssel, so läuft ein bestehendes Spiel einfach weiter.
  const PLAETZE = 3;
  const PLATZ_KEY = "luftlinie-platz", INFO_KEY = "luftlinie-plaetze-v7";
  const speicherName = (n) => (n === 1 ? "luftlinie-v7" : "luftlinie-v7-" + n);
  let platz = 1;
  try { const n = +localStorage.getItem(PLATZ_KEY); if (n >= 1 && n <= PLAETZE) platz = n; } catch (e) { /* egal */ }
  let SPEICHER = speicherName(platz);
  // Mit der Weltliga beginnen alle neu (Florian, 2026-12-04): Stände aus früheren Fassungen werden gelöscht.
  const SPEICHER_ALT = ["luftlinie-v6", "luftlinie-v6-2", "luftlinie-v6-3", "luftlinie-plaetze-v6", "luftlinie-v5", "luftlinie-v5-2", "luftlinie-v5-3", "luftlinie-plaetze-v5", "luftlinie-v4","luftlinie-v4-2","luftlinie-v4-3","luftlinie-v3", "luftlinie-v2"];
  const EINFUEHRUNG = "luftlinie-einfuehrung-v4";
  let FELD_B = 844, FELD_H = 390;    // wächst mit dem Bildschirm; die Bedienung bleibt im sicheren Bereich 844 × 390
  const SEK_PRO_TAG = 20;              // ein Tag dauert bei normalem Tempo 20 Sekunden
  const SVG = "http://www.w3.org/2000/svg";
  // Finger, die gerade auf dem Bildschirm liegen (siehe "Tippen zuverlässig" unten).
  const finger = new Map();
  let fingerAufgaben = [], fingerWegSeit = 0, klickZahl = 0, nachgeholt = null, offeneTipps = [];

  const feld = document.getElementById("feld");
  const rahmen = document.getElementById("rahmen");

  // ---------- Zustand ----------
  let st = null;
  const ui = {
    skala: 1, tempo: 0, kamera: { x: 0, y: 0, z: 1 }, zMin: 0.5,
    tafel: null, stadt: null, fid: null,
    zielWahl: null,        // { von, fid }: Karte wartet auf Start oder Ziel einer neuen Linie
    fenster: null, modal: false, letzterAbschluss: null, letzteMeldung: 0, letzterBericht: 0,
  };
  // ---------- Kleinkram ----------
  // iPhone-Homescreen-App: iOS meldet beim Öffnen im Querformat manchmal einen zu niedrigen Bildschirm
  // (gut 60 Punkte fehlen, unten bleibt ein dunkler Streifen) und korrigiert das nie. Die App läuft dort
  // immer im Vollbild, also nehmen wir die echte Bildschirmgröße statt der gemeldeten.
  function rahmenAnBildschirm() {
    if (window.navigator.standalone !== true || !window.screen) return;
    const lang = Math.max(screen.width, screen.height), kurz = Math.min(screen.width, screen.height);
    const quer = innerWidth > innerHeight;
    const b = quer ? lang : kurz, h = quer ? kurz : lang;
    // Nur wenn die Breite zum Vollbild passt (sonst z. B. iPad-Teilbildschirm: dann nichts erzwingen).
    if (Math.abs(innerWidth - b) <= 2 && innerHeight < h) { rahmen.style.boxSizing = "border-box"; rahmen.style.width = b + "px"; rahmen.style.height = h + "px"; }
    else { rahmen.style.width = ""; rahmen.style.height = ""; }
  }
  function skalieren() {
    rahmenAnBildschirm();
    const cs = getComputedStyle(rahmen);
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    const W = rahmen.clientWidth, H = rahmen.clientHeight;
    // Die Bedienung passt in den sicheren Bereich (ohne Kamera-Insel und Home-Balken), die Karte füllt den ganzen Bildschirm.
    ui.skala = Math.max(0.2, Math.min((W - pl - pr) / 844, (H - pt - pb) / 390));
    FELD_B = W / ui.skala; FELD_H = H / ui.skala;
    feld.style.width = FELD_B + "px"; feld.style.height = FELD_H + "px";
    feld.style.transform = `scale(${ui.skala})`;
    // Ränder in Spielfeld-Pixeln; dazu kommt Luft, damit die Bedienung mittig im sicheren Bereich sitzt.
    const extraB = (FELD_B - (pl + pr) / ui.skala - 844) / 2;
    feld.style.setProperty("--sl", pl / ui.skala + extraB + "px");
    feld.style.setProperty("--sr", pr / ui.skala + extraB + "px");
    feld.style.setProperty("--st", pt / ui.skala + "px");
    feld.style.setProperty("--sb", pb / ui.skala + "px");
    const svg = document.getElementById("karte");
    if (svg) { svg.setAttribute("viewBox", `0 0 ${FELD_B} ${FELD_H}`); const hg = svg.querySelector("rect"); if (hg) { hg.setAttribute("width", FELD_B); hg.setAttribute("height", FELD_H); } }
  }
  function el(tag, props, ...kinder) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "style" && typeof v === "object") for (const [sk, sv2] of Object.entries(v)) { if (sk.startsWith("--")) e.style.setProperty(sk, sv2); else e.style[sk] = sv2; }
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "text") e.replaceChildren(...mitIcons(v));
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const kind of kinder.flat(Infinity)) {
      if (kind == null || kind === false) continue;
      if (kind.nodeType) e.append(kind); else e.append(...mitIcons(kind));
    }
    return e;
  }
  function sv(tag, props) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "text") e.textContent = v;
      else e.setAttribute(k, v);
    }
    return e;
  }
  function lesen(schluessel, ersatz) {
    try { const roh = localStorage.getItem(schluessel); return roh ? JSON.parse(roh) : ersatz; } catch (e) { return ersatz; }
  }
  function schreiben(schluessel, wert) {
    try { localStorage.setItem(schluessel, JSON.stringify(wert)); return true; } catch (e) { return false; /* ohne Speicher spielbar */ }
  }
  // Geld kurz und lesbar: 1,2 Mio · 85 Tsd · 900
  function geld(x, vorzeichen) {
    const v = Math.round(x);
    const s = vorzeichen && v > 0 ? "+" : v < 0 ? "−" : "";
    const a = Math.abs(v);
    let t;
    if (a >= 1e6) t = (a / 1e6).toLocaleString("de-DE", { maximumFractionDigits: a >= 1e8 ? 0 : 1 }) + " Mio";
    else if (a >= 1e4) t = Math.round(a / 1e3).toLocaleString("de-DE") + " Tsd";
    else t = a.toLocaleString("de-DE");
    return s + t;
  }
  function kurz(x) {
    const a = Math.abs(x);
    if (a >= 1000 && a < 10000) return (x > 0 ? "+" : "−") + (a / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + "k";
    return geld(x, true).replace(" Tsd", "k").replace(" Mio", "M");
  }
  const farbeGewinn = (g) => (g > 2000 ? "#4ADE80" : g < -2000 ? "#F87171" : "#FACC15");

  // ---------- Bilder ----------
  // Jedes Bild hat einen festen Namen (siehe BILDER-AUFTRAG.md, Abschnitt Luftlinie).
  const dateien = new Set();
  function bild(name) { return dateien.has(name + ".png") ? "../grafiken/" + name + ".png" : null; }
  // Flugzeuge in der Lackierung der eigenen Airline: grafiken/lack/air-flugzeug-<typ>-<kürzel>.png.
  // Gibt es das Bild (noch) nicht, erscheint das neutrale Flugzeug.
  const lack = new Set();
  const lackKurz = () => (st && st.airlines[L.SPIELER].kurz ? st.airlines[L.SPIELER].kurz.toLowerCase() : "");
  function flugzeugBild(typ, ersatz) {
    const n = "air-flugzeug-" + typ + "-" + lackKurz() + ".png";
    if (!lackKurz() || !lack.has(n)) return bildEl("air-flugzeug-" + typ, ersatz);
    const img = el("img", { src: "../grafiken/lack/" + n, alt: "" });
    const neutral = bild("air-flugzeug-" + typ);
    img.onerror = () => { img.onerror = null; if (neutral) img.src = neutral; };
    return img;
  }
  function lackMerken() {
    try { localStorage.setItem("luftlinie-lack", lackKurz()); } catch (e) { /* egal */ }
    if (lackKurz() && window.luftlinieLackLaden) window.luftlinieLackLaden(lackKurz());
  }
  function bildEl(name, ersatz) {
    const pfad = bild(name);
    return pfad ? el("img", { src: pfad, alt: "" }) : ersatz != null ? el("span", { class: "ersatz", text: ersatz }) : null;
  }
  // ---------- Eigene Symbole ----------
  // Jedes Symbol im Spiel ist ein eigenes Bild (ico-*.png, malt ChatGPT, siehe BILDER-AUFTRAG.md).
  // Bis das Bild da ist, steht das Zeichen als Platzhalter in einem festen Kästchen gleicher Größe.
  const ICONS = {
    "✈": "flugzeug", "⚔": "duell", "▼": "runter", "☀": "sonne", "🌱": "fruehling", "🍂": "herbst", "❄": "winter", "🎟": "landerecht", "⬇": "pfeil-runter", "⬆": "pfeil-hoch",
    "🏆": "pokal", "⏱": "stoppuhr", "📋": "bericht", "🎯": "ziel", "🎁": "geschenk", "💶": "preis", "🪙": "muenze", "🏦": "bank", "🍽": "essen", "🥂": "premium",
    "🧳": "koffer", "💺": "sitz", "🔁": "umsteiger", "🔄": "neu", "⭐": "stern", "★": "stern", "🏗": "ausbau", "🛡": "sicher", "✨": "beste", "⚠": "warnung",
    "🌍": "welt", "📰": "zeitung", "📊": "statistik", "📤": "teilen", "📲": "homescreen", "🔊": "ton-an", "🔇": "ton-aus", "🎵": "musik", "🚪": "gate", "🅿": "vorfeld",
    "💹": "aktie", "🛰": "drehkreuz", "🔀": "wechsel", "💾": "spielstand",
    "🚆": "zug", "👥": "andrang", "⛽": "kerosin", "🏢": "hq", "🛫": "flugsteig",
  };
  const ICON_RE = new RegExp("(" + Object.keys(ICONS).join("|") + ")[\\uFE0F\\u200D\\u2708]*", "gu");
  function icon(zeichen) {
    const name = ICONS[zeichen];
    const pfad = name && bild("ico-" + name);
    if (pfad) return el("img", { class: "ico", src: pfad, alt: "" });
    const e = document.createElement("span");
    e.className = "ico ico-ersatz";
    e.textContent = zeichen;
    return e;
  }
  function textSetzen(e, t) { if (e._t !== t) { e._t = t; e.replaceChildren(...mitIcons(t)); } }
  // Text in Stücke zerlegen: normale Wörter bleiben Text, bekannte Zeichen werden Symbole.
  function mitIcons(text) {
    const s = String(text);
    ICON_RE.lastIndex = 0;
    if (!ICON_RE.test(s)) return [s];
    const teile = [];
    let rest = 0;
    ICON_RE.lastIndex = 0;
    for (const m of s.matchAll(ICON_RE)) {
      if (m.index > rest) teile.push(s.slice(rest, m.index));
      teile.push(icon(m[1]));
      rest = m.index + m[0].length;
    }
    if (rest < s.length) teile.push(s.slice(rest));
    return teile;
  }
  // Symbol auf der Karte (SVG): Bild, wenn vorhanden, sonst das Zeichen.
  function svIcon(zeichen, x, y, groesse, props) {
    const name = ICONS[zeichen.replace(/[️]/g, "")];
    const pfad = name && bild("ico-" + name);
    if (pfad) return sv("image", { href: pfad, x: x - groesse / 2, y: y - groesse / 2, width: groesse, height: groesse, class: props && props.class });
    return sv("text", Object.assign({ x, y: y + groesse * 0.35, "font-size": groesse, "text-anchor": "middle", text: zeichen }, props));
  }

  // ---------- Grundlagen ----------
  let einf = lesen(EINFUEHRUNG, { gesehen: {} });
  einf.gesehen = einf.gesehen || {};
  let speicherWarnung = false;
  function speichern() {
    if (!st || st.ende) return;
    if (schreiben(SPEICHER, st)) { infoSetzen(platz, kurzInfo(st)); return; }
    if (!speicherWarnung) { speicherWarnung = true; meldung("⚠️ Der Speicher ist voll. Lösche unter Menü › Spielstände ein altes Spiel, sonst geht dieses verloren."); }
  }
  // Kurzinfo je Spielstand, damit die Liste nicht drei große Stände lesen muss.
  function kurzInfo(s) {
    const p = s.airlines[P];
    return { name: p.name, farbe: p.farbe, tag: L.tagVon(s), wert: Math.round(L.firmenwert(s, P)), flugzeuge: p.flotte.length, gegner: s.gegner, zeit: Date.now() };
  }
  function infos() { return lesen(INFO_KEY, {}) || {}; }
  function infoSetzen(n, info) { const i = infos(); if (info) i[n] = info; else delete i[n]; schreiben(INFO_KEY, i); }
  function platzInfo(n) {
    const i = infos()[n];
    let roh = null;
    try { roh = localStorage.getItem(speicherName(n)); } catch (e) { /* egal */ }
    if (!roh) return null;
    if (i) return i;
    const s = L.laden(roh);   // alter Stand ohne Kurzinfo: einmal lesen
    if (!s || s.ende) return null;
    const neu = kurzInfo(s);
    neu.zeit = 0;
    infoSetzen(n, neu);
    return neu;
  }
  const ich = () => st.airlines[P];
  const ton = (name) => { if (window.Ton) window.Ton.spielen(name); };
  // Prozent immer mit zwei Nachkommastellen (Florian, 2026-11-29).
  const pz = (x) => (Math.round(x * 100) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " %";
  const name = (id) => id ? L.STADT[id].name : "Noch keine Homebase";
  const strecke2 = (a, b) => name(a) + " – " + name(b);
  const KLASSE = { 3: "Weltdrehkreuz", 2: "Großer Flughafen", 1: "Kleiner Flughafen" };
  const ART = { gate: "Gate", vorfeld: "Vorfeld" };
  const ART_ICON = { gate: "🚪", vorfeld: "🅿️" };
  const GRUND = { lizenz: "Passende Betriebslizenz fehlt", reichweite: "Zu weit für dieses Flugzeug", geld: "Zu wenig Geld", voll: "Kein Platz frei", gleich: "Start und Ziel sind gleich", gross: "Zu groß für einen kleinen Flughafen", welt: "Der A380 braucht zwei Weltdrehkreuze",
    hq: "Flotte voll: erst das Hauptquartier ausbauen", preis: "Der Ticketpreis passt nicht", sitze: "So passen die Sitze nicht in die Kabine", flugzeug: "Dieses Flugzeug gibt es nicht mehr" };
  const LANDE_KURZ = { gross: "nur große Flughäfen", welt: "nur Weltdrehkreuze" };
  const airlineVon = (aid) => st.airlines[aid];
  const punktEl = (farbe) => el("span", { class: "punkt", style: { background: farbe } });
  const chipAirline = (aid) => el("span", { class: "chip" }, punktEl(airlineVon(aid).farbe), airlineVon(aid).name + (aid === P ? " (du)" : ""));

  const stadtXY = {};
  for (const s of L.ALLE) stadtXY[s.id] = K.projektion(s.lon, s.lat);
  // Ausschnitt: die ganze Welt, oder die Gegend um eine Stadt.
  function gegend(id) {
    const nah = L.ALLE.filter((c) => L.entfernung(id, c.id) < 2200);
    const x0 = stadtXY[id][0];
    const xs = nah.map((c) => x0 + rund(stadtXY[c.id][0] - x0)), ys = nah.map((c) => stadtXY[c.id][1]);
    return { x0: Math.min(...xs) - 30, x1: Math.max(...xs) + 30, y0: Math.min(...ys) - 22, y1: Math.max(...ys) + 18 };
  }
  function kameraPassend(r) {
    r = r || { x0: 0, x1: K.B, y0: 60, y1: K.H - 120 };
    zMinSetzen();
    const z = Math.max(ui.zMin, Math.min((FELD_B - 20) / (r.x1 - r.x0), (FELD_H - 70) / (r.y1 - r.y0)));
    ui.kamera = { z, x: FELD_B / 2 - ((r.x0 + r.x1) / 2) * z, y: 44 + (FELD_H - 70) / 2 - ((r.y0 + r.y1) / 2) * z };
  }
  // Die Karte läuft rundherum (über den Pazifik geht es nahtlos weiter). Ganz herausgezoomt sieht man die Welt genau einmal.
  function zMinSetzen() { ui.zMin = FELD_B / K.B; }
  // Abstand auf der rundherum laufenden Karte: in -K.B/2 .. K.B/2.
  function rund(dx) { return dx - Math.round(dx / K.B) * K.B; }
  kameraPassend();

  let karte = null;
  // Das Land einmal auf den Kartenrand zuschneiden (statt clip-path, siehe unten).
  let landCache = null;
  function landZugeschnitten() {
    if (landCache) return landCache;
    const teile = [];
    for (const stueck of K.land.split(/(?=M)/)) {
      let pts = (stueck.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).reduce((a, v, i, arr) => (i % 2 ? a : a.concat([[v, arr[i + 1]]])), []);
      for (const [innen, schnitt] of [
        [(p) => p[0] >= 0, (a, b) => [0, a[1] + (b[1] - a[1]) * (0 - a[0]) / (b[0] - a[0])]],
        [(p) => p[0] <= K.B, (a, b) => [K.B, a[1] + (b[1] - a[1]) * (K.B - a[0]) / (b[0] - a[0])]],
        [(p) => p[1] >= 0, (a, b) => [a[0] + (b[0] - a[0]) * (0 - a[1]) / (b[1] - a[1]), 0]],
        [(p) => p[1] <= K.H, (a, b) => [a[0] + (b[0] - a[0]) * (K.H - a[1]) / (b[1] - a[1]), K.H]],
      ]) {
        const neu = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[(i + pts.length - 1) % pts.length], b = pts[i];
          if (innen(b)) { if (!innen(a)) neu.push(schnitt(a, b)); neu.push(b); }
          else if (innen(a)) neu.push(schnitt(a, b));
        }
        pts = neu;
        if (!pts.length) break;
      }
      if (pts.length > 2) teile.push("M" + pts.map((q) => Math.round(q[0] * 10) / 10 + " " + Math.round(q[1] * 10) / 10).join("L") + "Z");
    }
    landCache = teile.join("");
    return landCache;
  }

  function karteBauen() {
    const svg = sv("svg", { id: "karte", viewBox: `0 0 ${FELD_B} ${FELD_H}` });
    const defs = sv("defs");
    const verlauf = sv("radialGradient", { id: "meerlicht", cx: "50%", cy: "35%", r: "75%" });
    verlauf.append(sv("stop", { offset: "0%", "stop-color": "#173A55" }), sv("stop", { offset: "100%", "stop-color": "#0A1828" }));
    defs.append(verlauf);
    svg.append(defs, sv("rect", { x: 0, y: 0, width: FELD_B, height: FELD_H, fill: "url(#meerlicht)" }));
    const g = sv("g");
    // Ohne clip-path: Safari verliert den Verweis nach dem Wiederöffnen der Homescreen-App, dann fehlt das Land.
    const landG = sv("g", { class: "landschaft" });
    const netz = sv("g", { class: "netz" });
    for (let x = 0; x <= K.B; x += 50) netz.append(sv("line", { x1: x, y1: 0, x2: x, y2: K.H }));
    for (let y = 0; y <= K.H; y += 50) netz.append(sv("line", { x1: 0, y1: y, x2: K.B, y2: y }));
    landG.append(netz, sv("path", { class: "land", d: landZugeschnitten() }), sv("path", { class: "grenze", d: K.grenzen }));
    // Dreimal nebeneinander, damit am Pazifik die Welt nahtlos weitergeht.
    const links = landG.cloneNode(true), rechts = landG.cloneNode(true);
    links.setAttribute("transform", `translate(${-K.B} 0)`);
    rechts.setAttribute("transform", `translate(${K.B} 0)`);
    g.append(links, landG, rechts);
    const fremd = sv("g"), routen = sv("g"), staedte = sv("g"), namen = sv("g"), schilder = sv("g"), flieger = sv("g"), symbole = sv("g"), effekte = sv("g");
    g.append(fremd, routen, flieger, staedte, namen, schilder, symbole, effekte);
    svg.append(g);
    feld.append(svg);
    karte = { svg, g, fremd, routen, staedte, namen, schilder, flieger, symbole, effekte, fliegerEls: new Map() };
    gestenAn(svg);
    kameraSetzen();
  }

  function kameraBegrenzen(c) {
    const r = { y0: -40, y1: K.H + 40 };
    c.z = Math.max(ui.zMin, Math.min(6, c.z));
    c.y = Math.min(FELD_H - 60 - r.y0 * c.z, Math.max(60 - r.y1 * c.z, c.y));
    return c;
  }
  // Mitte der Ansicht in Karten-x.
  const blickX = () => (FELD_B / 2 - ui.kamera.x) / ui.kamera.z;
  // x so verschieben, dass es der Mitte der Ansicht am nächsten liegt (die Stelle, an der man es sieht).
  const nahX = (x) => { const m = blickX(); return m + rund(x - m); };
  function kameraSetzen() {
    zMinSetzen();
    const c = kameraBegrenzen(ui.kamera);
    // Nach dem Wischen über den Rand: zurück auf dieselbe Stelle in der ersten Welt (sieht gleich aus).
    const m = (FELD_B / 2 - c.x) / c.z, k = Math.floor(m / K.B);
    if (k) c.x += k * K.B * c.z;
    if (karte.svg.style.transform) karte.svg.style.transform = "";
    karte.g.setAttribute("transform", `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.z.toFixed(4)})`);
    karteZeichnen();
    tippAusrichten();
  }
  // Die Karte läuft rundherum: Über den Pazifik geht es nahtlos auf der anderen Seite weiter.
  // Linien sind Bögen: der kürzeste Weg über die Erdkugel (Großkreis), so wie das Spiel auch die Entfernung rechnet.
  // Auf der flachen Karte biegen sie sich zum Pol hin, kurze Strecken bleiben fast gerade.
  const GRAD = Math.PI / 180;
  const kugel = (id) => { const c = L.STADT[id], la = c.lat * GRAD, lo = c.lon * GRAD; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
  const bogenCache = new Map();
  // Punkte von a nach b auf der Karte. x läuft ohne Sprung weiter (auch über den Kartenrand hinaus).
  function bogen(a, b) {
    const key = a + "|" + b;
    let pts = bogenCache.get(key);
    if (pts) return pts;
    const A = kugel(a), B = kugel(b);
    const w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
    const n = Math.max(1, Math.min(64, Math.ceil(w / (1.5 * GRAD))));
    pts = [];
    let vorher = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, sw = Math.sin(w) || 1;
      const ka = w ? Math.sin((1 - t) * w) / sw : 1 - t, kb = w ? Math.sin(t * w) / sw : t;
      const x = ka * A[0] + kb * B[0], y = ka * A[1] + kb * B[1], z = ka * A[2] + kb * B[2];
      const lat = Math.min(84, Math.atan2(z, Math.hypot(x, y)) / GRAD);
      let lon = Math.atan2(y, x) / GRAD;
      if (lon < -170) lon += 360;
      let [px, py] = K.projektion(lon, lat);
      if (vorher) { while (px - vorher[0] > K.B / 2) px -= K.B; while (vorher[0] - px > K.B / 2) px += K.B; }
      pts.push([px, py]);
      vorher = [px, py];
    }
    bogenCache.set(key, pts);
    return pts;
  }
  // Punkt und Flugrichtung (Grad) bei einem Anteil 0..1 des Weges von a nach b.
  function aufBogen(a, b, anteil) {
    const pts = bogen(a, b), n = pts.length - 1;
    const f = Math.max(0, Math.min(1, anteil)) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    return [nahX(x1 + (x2 - x1) * t), y1 + (y2 - y1) * t, Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI];
  }
  // Eine Linie dort, wo man sie sieht. Reicht sie über den Rand der Ansicht hinaus, auch ein zweites Mal daneben.
  function linieSv(gruppe, a, b, props) {
    const pts = bogen(a, b);
    const xs = pts.map((q) => q[0]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const v0 = nahX((x0 + x1) / 2) - (x0 + x1) / 2;
    const l = -ui.kamera.x / ui.kamera.z, r = (FELD_B - ui.kamera.x) / ui.kamera.z, rand = 200;
    const versatz = [v0, v0 - K.B, v0 + K.B].filter((v, i) => !i || (x1 + v > l - rand && x0 + v < r + rand));
    for (const v of versatz) gruppe.append(sv("path", { ...props, fill: "none", d: "M" + pts.map((q) => (q[0] + v).toFixed(1) + " " + q[1].toFixed(1)).join("L") }));
  }
  function mitteVon(a, b) { const [x, y] = aufBogen(a, b, 0.5); return [x, y]; }
  const bildschirm = (id) => { const [x0, y] = stadtXY[id], x = nahX(x0); return [x * ui.kamera.z + ui.kamera.x, y * ui.kamera.z + ui.kamera.y]; };

  // Wischen verschiebt, zwei Finger zoomen, kurzes Tippen wählt aus.
  function gestenAn(svg) {
    const zeiger = new Map();
    let start = null, bewegt = false;
    const punkt = (e) => {
      const r = feld.getBoundingClientRect();
      return { x: (e.clientX - r.left) / ui.skala, y: (e.clientY - r.top) / ui.skala };
    };
    // Während der Geste wird nur das fertige Bild verschoben und gezoomt (flüssig, die Grafikkarte macht das).
    // Erst wenn die Finger weg sind, wird die Karte neu gezeichnet.
    let vorschau = null;
    const vorschauSetzen = (c) => {
      kameraBegrenzen(c);
      const b = ui.kamera, k = c.z / b.z;
      vorschau = c;
      feld.classList.add("geste");
      svg.style.transform = `translate3d(${(c.x - k * b.x).toFixed(1)}px, ${(c.y - k * b.y).toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
    };
    const vorschauFertig = () => {
      if (!vorschau) return;
      Object.assign(ui.kamera, vorschau);
      vorschau = null;
      feld.classList.remove("geste");
      kameraSetzen();
    };
    svg.addEventListener("pointerdown", (e) => {
      try { svg.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
      zeiger.set(e.pointerId, punkt(e));
      bewegt = false;
      start = { kamera: { ...(vorschau || ui.kamera) }, punkte: [...zeiger.values()].map((p) => ({ ...p })), ziel: e.target };
    });
    svg.addEventListener("pointermove", (e) => {
      if (!zeiger.has(e.pointerId) || !start) return;
      zeiger.set(e.pointerId, punkt(e));
      const pts = [...zeiger.values()];
      if (pts.length !== start.punkte.length) start = { kamera: { ...(vorschau || ui.kamera) }, punkte: pts.map((p) => ({ ...p })), ziel: null };
      const c = { ...start.kamera };
      if (pts.length === 1) {
        const dx = pts[0].x - start.punkte[0].x, dy = pts[0].y - start.punkte[0].y;
        if (Math.abs(dx) + Math.abs(dy) > 6) bewegt = true;
        if (!bewegt) return;
        c.x = start.kamera.x + dx; c.y = start.kamera.y + dy;
      } else {
        bewegt = true;
        const [a, b] = pts, [a0, b0] = start.punkte;
        const d = Math.hypot(a.x - b.x, a.y - b.y), d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mx0 = (a0.x + b0.x) / 2, my0 = (a0.y + b0.y) / 2;
        const z = Math.max(ui.zMin, Math.min(6, start.kamera.z * d / d0));
        const wx = (mx0 - start.kamera.x) / start.kamera.z, wy = (my0 - start.kamera.y) / start.kamera.z;
        c.z = z; c.x = mx - wx * z; c.y = my - wy * z;
      }
      vorschauSetzen(c);
    });
    svg.addEventListener("pointerup", (e) => {
      if (!zeiger.has(e.pointerId)) return;
      zeiger.delete(e.pointerId);
      if (zeiger.size === 0) vorschauFertig();
      if (!bewegt && zeiger.size === 0 && start && start.ziel) tippen(start.ziel);
    });
    svg.addEventListener("pointercancel", (e) => { zeiger.delete(e.pointerId); bewegt = true; if (zeiger.size === 0) vorschauFertig(); });
    svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = punkt(e);
      const z = Math.max(ui.zMin, Math.min(6, ui.kamera.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const wx = (p.x - ui.kamera.x) / ui.kamera.z, wy = (p.y - ui.kamera.y) / ui.kamera.z;
      ui.kamera.z = z; ui.kamera.x = p.x - wx * z; ui.kamera.y = p.y - wy * z;
      kameraSetzen();
    }, { passive: false });
  }


  function tippen(ziel) {
    const t = ziel.closest ? ziel.closest("[data-stadt],[data-fid]") : null;
    if (ui.zielWahl) { if (t && t.dataset.stadt) zielGetippt(t.dataset.stadt); return; }
    if (!t) { ui.letzteStadt = null; tafelZu(); return; }
    if (t.dataset.fid) zeigeLinie(t.dataset.fid);
    else zeigeFlughafen(t.dataset.stadt);
  }

  // Beim Anlegen einer Linie zeigt die Karte nur noch, was nicht geht (grau). Ob sich ein Ziel lohnt, überlegt man selbst,
  // mit der Reiseziele-Seite (Florian, 2026-11-30: "das soll das Tool sein, eine gute Linie zu finden").
  let heatCache = null;
  function heatmap() {
    const z = ui.zielWahl;
    if (!z || !z.von || z.abWahl) return null;
    const key = z.von + "|" + (z.fid || "") + "|" + (z.typ || "") + "|" + st.stand;
    if (heatCache && heatCache.key === key) return heatCache.werte;
    const werte = {}, info = {};
    for (const c of L.ALLE) {
      if (c.id === z.von) continue;
      let m = L.zielMoeglich(st, P, z.von, c.id, z.fid);
      // Ein gewähltes Flugzeug (noch nicht gekauft): was es nicht schafft, ist auch grau.
      if (!m && z.typ && !z.fid) {
        const lg = L.landeGrund(z.typ, c.id);
        if (lg && L.kannFliegen(z.typ, L.entfernung(z.von, c.id))) m = { grund: "klein", stadt: c.id, typ: z.typ };
        else if (!L.kannStrecke(z.typ, z.von, c.id)) m = { grund: "reichweite", typ: z.typ };
      }
      if (m) { werte[c.id] = "grau"; info[c.id] = m; }
    }
    heatCache = { key, werte, info };
    return werte;
  }
  const HEAT = { gruen: "#4ADE80", gelb: "#FACC15", rot: "#F87171", grau: "#5B6B78" };
  const NICHT = { lizenz: "Lizenz fehlt", voll: "voll", nah: "zu nah", klein: "zu klein", geld: "zu teuer", reichweite: "zu weit" };
  function lizenzKnopf(danach) {
    if (!st.lizenzspiel) return null;
    const a=ich(), { linien, naechste }=L.lizenzStand(a);
    if (!naechste) return null;
    const stufe=a.lizenz+1;
    return el("button", { class:"nebenknopf", disabled:linien<naechste.linien || a.geld<naechste.preis,
      text:"Lizenz "+stufe+" · "+naechste.name+" · "+linien+"/"+naechste.linien+" Linien · "+geld(naechste.preis),
      onclick:()=>{if(L.lizenzKaufen(st,P,stufe)){nachAktion(); danach();}} });
  }
  function nichtText(m, von, id, fid) {
    const f = fid && L.flugzeugVon(ich(), fid);
    if (m.grund === "lizenz") return "Für diese Verbindung fehlt dir die passende Betriebslizenz.";
    return m.grund === "voll" ? name(m.stadt || id) + " ist voll." : m.grund === "nah" ? "Zu nah: Da fährt man Zug." :
      m.grund === "klein" ? name(m.stadt) + " ist zu klein für die " + L.TYPEN[m.typ].kurz + "." :
      m.grund === "geld" ? "Zu teuer: Dafür brauchst du mindestens eine " + L.TYPEN[m.typ].kurz + " (" + geld(L.TYPEN[m.typ].preis) + ")." :
      f ? "Zu weit für die " + L.TYPEN[f.typ].kurz + "." : m.typ ? "Zu weit für die " + L.TYPEN[m.typ].kurz + "." : "Zu weit für jedes Flugzeug.";
  }

  // Eigene Linien: alle Flugzeuge auf derselben Strecke zusammen.
  function meineStrecken() {
    const p = ich(), rg = L.rechnung(st), m = new Map();
    for (const f of p.flotte) {
      if (!f.linie) continue;
      const k = [f.linie.a, f.linie.b].sort().join("|");
      const e = rg.linien[f.id];
      const x = m.get(k) || { a: f.linie.a, b: f.linie.b, fids: [], gewinn: 0, auslastung: 0, n: 0 };
      x.fids.push(f.id); x.gewinn += e ? e.gewinn : 0; x.auslastung += e ? e.auslastung : 0; x.n++;
      m.set(k, x);
    }
    for (const x of m.values()) x.auslastung /= x.n;
    return [...m.values()];
  }

  // Alles Statische der Karte. Flieger kommen jedes Bild neu.
  function karteZeichnen() {
    if (!karte || !st) return;
    const z = ui.kamera.z, s = 1 / z;
    for (const g of [karte.fremd, karte.routen, karte.staedte, karte.namen, karte.schilder, karte.symbole]) g.replaceChildren();
    const p = ich();
    const fokus = ui.zielWahl ? ui.zielWahl.von : ui.stadt;
    const gewaehlt = ui.fid && L.flugzeugVon(p, ui.fid);
    // Rivalen-Linien nur am angetippten Flughafen, sonst wird es zu voll (Florian, 2026-11-29).
    if (fokus) {
      for (const aid of st.reihenfolge) {
        if (aid === P) continue;
        const a = st.airlines[aid];
        if (a.weg) continue;
        const da = new Set();
        for (const f of a.flotte) {
          if (!f.linie || (f.linie.a !== fokus && f.linie.b !== fokus)) continue;
          const k = f.linie.a + f.linie.b;
          if (da.has(k)) continue;
          da.add(k);
          linieSv(karte.fremd, f.linie.a, f.linie.b, { stroke: a.farbe, "stroke-width": 1.4 * s, "stroke-opacity": 0.75, "stroke-dasharray": `${4 * s} ${3 * s}`, "stroke-linecap": "round" });
        }
      }
    }
    // Belegte Flächen merken, damit Schilder und Namen sich nicht überlappen.
    const belegt = [];
    const frei = (x, y, w, h) => {
      const sx = x * z + ui.kamera.x, sy = y * z + ui.kamera.y, sw = w * z, sh = h * z;
      if (belegt.some((b) => Math.abs(b.x - sx) < (b.w + sw) / 2 + 2 && Math.abs(b.y - sy) < (b.h + sh) / 2 + 1)) return false;
      belegt.push({ x: sx, y: sy, w: sw, h: sh });
      return true;
    };
    const strecken = meineStrecken();
    const orte = new Set(strecken.flatMap((x) => [x.a, x.b]));
    const sortiert = strecken.slice().sort((x, y) => y.gewinn - x.gewinn);
    const zahlen = new Set(sortiert.length <= 8 ? sortiert : sortiert.slice(0, 4).concat(sortiert.slice(-4)));
    for (const x of strecken) {
      const farbe = farbeGewinn(x.gewinn);
      const aktiv = gewaehlt && x.fids.includes(gewaehlt.id);
      const breite = (1.8 + Math.min(5, x.n) * 0.9) * s * (strecken.length > 20 ? 0.65 : 1);
      linieSv(karte.routen, x.a, x.b, { stroke: "#06101a", "stroke-width": breite + 2 * s, "stroke-linecap": "round", "stroke-opacity": 0.6 });
      linieSv(karte.routen, x.a, x.b, { stroke: aktiv ? "#FFFFFF" : farbe, "stroke-width": breite, "stroke-linecap": "round", opacity: ui.zielWahl ? 0.4 : 1 });
      linieSv(karte.routen, x.a, x.b, { stroke: "transparent", "stroke-width": 16 * s, "data-fid": x.fids[0] });
    }
    if (!ui.zielWahl) for (const x of sortiert) {
      if (!zahlen.has(x) && !(gewaehlt && x.fids.includes(gewaehlt.id))) continue;
      const [mx, my] = mitteVon(x.a, x.b);
      const farbe = farbeGewinn(x.gewinn);
      const text = kurz(x.gewinn);
      const w = (text.length * 5.8 + 10) * s, h = 13 * s;
      if (!frei(mx, my, w, h)) continue;
      const schild = sv("g", { class: "preis-schild", "data-fid": x.fids[0] });
      schild.append(sv("rect", { x: mx - w / 2, y: my - h / 2, width: w, height: h, rx: h / 2, stroke: farbe, "stroke-width": 1 * s }));
      schild.append(sv("text", { x: mx, y: my + 0.5 * s, fill: farbe, "font-size": 9.5 * s, text }));
      karte.schilder.append(schild);
    }
    // Geplante Linie.
    if (ui.zielWahl && ui.zielWahl.von && ui.zielWahl.ziel) linieSv(karte.routen, ui.zielWahl.von, ui.zielWahl.ziel, { stroke: "#F2C14E", "stroke-width": 3 * s, "stroke-dasharray": `${6 * s} ${4 * s}`, "stroke-linecap": "round" });
    const heat = heatmap();
    const hubs = new Set(L.drehkreuzeVon(st, P));
    // Weit weg: nur große Flughäfen und die eigenen. Näher dran kommen die kleinen dazu (Florian, 2026-11-29).
    // Offene Gate-Versteigerungen sieht man immer (Florian, 2026-11-30).
    const versteigert = new Set((st.ausschreibungen || []).map((x) => x.stadt));
    const zeigen = (c) => c.k === 3 || (c.k === 2 && z > 0.6) || (c.k === 1 && z > 1.2) || orte.has(c.id) || c.id === fokus || versteigert.has(c.id);
    const liste = L.ALLE.filter(zeigen).sort((x, y) => (orte.has(y.id) - orte.has(x.id)) || y.k - x.k);
    for (const c of liste) {
      const [x0, y] = stadtXY[c.id], x = nahX(x0);
      const grau = !!(heat && heat[c.id]);
      const g = sv("g", grau ? { "data-stadt": c.id, opacity: 0.32 } : { "data-stadt": c.id });
      const r = (c.k === 3 ? 6 : c.k === 2 ? 4.6 : 3.3) * s;
      g.append(sv("circle", { cx: x, cy: y, r: Math.max(r, 11 * s), fill: "transparent" }));
      // Voll: roter Ring. Eigenes Drehkreuz: goldener Ring.
      if (!heat && L.istVoll(st, c.id)) g.append(sv("circle", { cx: x, cy: y, r: r + 2.6 * s, fill: "none", stroke: "#F87171", "stroke-width": 1.4 * s }));
      if (hubs.has(c.id)) g.append(sv("circle", { cx: x, cy: y, r: r + 4.4 * s, fill: "none", stroke: "#F2C14E", "stroke-width": 1.8 * s }));
      // Versteigerung offen: gestrichelter heller Ring, antippen öffnet den Flughafen mit "Mitbieten".
      if (versteigert.has(c.id)) g.append(sv("circle", { cx: x, cy: y, r: r + 6 * s, fill: "none", stroke: "#7DD3FC", "stroke-width": 1.6 * s, "stroke-dasharray": `${3 * s} ${2.4 * s}` }));
      if (fokus === c.id || (ui.zielWahl && ui.zielWahl.ziel === c.id)) g.append(sv("circle", { cx: x, cy: y, r: r + 7 * s, fill: "none", stroke: "#fff", "stroke-width": 1.6 * s, class: "puls" }));
      const eigen = orte.has(c.id);
      // Bei der Planung: der Abflugort gold, die Ziele nach dem gewählten Flugzeug grün, gelb oder rot.
      const fuell = (ui.zielWahl && ui.zielWahl.von === c.id && !ui.zielWahl.abWahl) ? "#F2C14E" : planFarbe(c.id) || (eigen ? p.farbe : c.k === 3 ? "#EAF2F8" : c.k === 2 ? "#C5D6E2" : "#93A9B8");
      g.append(sv("circle", { cx: x, cy: y, r, fill: fuell, class: "stadt-punkt", "stroke-width": 1.2 * s }));
      const muss = fokus === c.id || (ui.zielWahl && ui.zielWahl.ziel === c.id);
      const zeigeName = muss || eigen || (c.k === 3 && z > 0.45) || (c.k === 2 && z > 1.0) || z > 2.2;
      const nameB = c.name.length * (c.k === 3 ? 5.6 : 4.9) * s;
      if (zeigeName && (muss || frei(x + r + 2.5 * s + nameB / 2, y, nameB, 9 * s)))
        karte.namen.append(sv("text", { x: x + r + 2.5 * s, y: y + 3.2 * s, class: "stadt-name", "font-size": (c.k === 3 ? 10.5 : 9) * s, "stroke-width": 2.6 * s, text: c.name }));
      karte.staedte.append(g);
    }
  }

  const FLIEGER_FORM = "M6 0 L1 -1.2 L-1 -5 L-2.4 -5 L-1.2 -1.2 L-4 -1 L-5 -2.4 L-6 -2.4 L-5.2 0 L-6 2.4 L-5 2.4 L-4 1 L-1.2 1.2 L-2.4 5 L-1 5 L1 1.2 Z";
  // Symbolgröße nach Sitzen: ATR 72 klein, A380 gut doppelt so groß.
  function groesseFlieger(typ) {
    const t = L.TYPEN[typ];
    if (!t) return 1;
    return 0.7 + 0.9 * Math.sqrt(Math.max(0, Math.min(1, (t.sitze - 70) / 505)));
  }
  // Eigene Flugzeuge immer, fremde nur am angetippten Flughafen (sonst sind es Hunderte).
  function fliegerZeichnen() {
    if (!karte || !st) return;
    const s = 1 / ui.kamera.z;
    const da = new Set();
    const fokus = ui.stadt;
    for (const aid of st.reihenfolge) {
      const a = st.airlines[aid];
      if (a.weg) continue;
      const eigen = aid === P;
      if (!eigen && !fokus) continue;
      for (const f of a.flotte) {
        if (!f.linie || (!eigen && f.linie.a !== fokus && f.linie.b !== fokus)) continue;
        const pos = L.position(st, aid, f);
        if (!pos) continue;
        let [x, y, winkel] = aufBogen(pos.a, pos.b, pos.anteil);
        if (!pos.hin) winkel += 180;
        let e = karte.fliegerEls.get(f.id);
        if (!e) {
          e = sv("path", { d: FLIEGER_FORM, class: "flieger", fill: a.farbe, stroke: "#06101a", "stroke-width": 0.8 });
          karte.flieger.append(e);
          karte.fliegerEls.set(f.id, e);
        }
        e.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${winkel.toFixed(1)}) scale(${((eigen ? 1.25 : 0.75) * groesseFlieger(f.typ) * s).toFixed(3)})`);
        e.setAttribute("opacity", pos.amBoden ? 0 : eigen ? 1 : 0.6);
        da.add(f.id);
      }
    }
    for (const [id, e] of karte.fliegerEls) if (!da.has(id)) { e.remove(); karte.fliegerEls.delete(id); }
  }

  // ---------- Kopfleiste ----------
  const hud = {};
  function hudBauen() {
    const oben = el("div", { class: "oben" });
    hud.name = el("div", { class: "airline-name" });
    hud.geldB = el("b", { class: "zahl" });
    hud.geldS = el("small", { class: "zahl" });
    hud.chef = el("span", { class: "hud-chef" });
    hud.geldK = el("button", { class: "kachel geld", onclick: meineAirline }, hud.chef, el("span", { class: "geld-spalte" }, hud.name, el("span", { class: "geld-reihe" }, hud.geldB, hud.geldS)));
    hud.tag = el("span"); hud.saison = el("span"); hud.balken = el("i");
    hud.uhr = el("div", { class: "kachel uhr" }, el("div", { class: "zeile" }, hud.tag, hud.saison), el("div", { class: "balken" }, hud.balken));
    hud.tempo = el("button", { class: "kachel tempoknopf", onclick: tempoWeiter, "aria-label": "Tempo" });
    hud.platz = el("button", { class: "kachel treppchen", onclick: zeigeRang, "aria-label": "Rangliste" });
    hud.hq = el("button", { class: "kachel rundknopf hq-knopf", onclick: () => hqFenster(), "aria-label": "Hauptquartier" }, "🏢");
    hud.boerse = el("button", { class: "kachel rundknopf knopf-mit", onclick: () => zeigeBoerse(), "aria-label": "Börse" }, "💹");
    hud.frei = el("span", { class: "abzeichen" });
    hud.flotte = el("button", { class: "kachel linienknopf knopf-mit", onclick: () => (ui.tafel === "flotte" ? tafelZu() : zeigeFlotte()) }, "✈️ Flotte", hud.frei);
    hud.menue = el("button", { class: "kachel rundknopf", onclick: menueZeigen, "aria-label": "Menü" }, "☰");
    oben.append(hud.geldK, hud.uhr, hud.tempo, el("div", { class: "luecke" }), hud.platz, hud.hq, hud.boerse, hud.flotte, hud.menue);
    hud.ziel = el("button", { class: "zielleiste", onclick: zielAntippen });
    hud.warn = el("div");
    hud.neu = el("button", { class: "neue-linie", onclick: () => neueLinie() }, "+ Neue Linie");
    feld.append(oben, hud.ziel, hud.warn, hud.neu);
    hudAktualisieren();
  }

  function hudAktualisieren() {
    if (!st || !hud.geldB) return;
    const p = ich();
    const tag = L.tagVon(st);
    const rufSig = p.name + p.farbe + p.sterne;
    if (hud.rufSig !== rufSig) { hud.rufSig = rufSig; hud.name.replaceChildren(punktEl(p.farbe), p.name, el("span", { class: "ruf-chip", text: "⭐ " + p.sterne })); }
    const chefSig = st.manager ? st.manager.aussehen + st.manager.name : "";
    if (hud.chefSig !== chefSig) { hud.chefSig = chefSig; hud.chef.replaceChildren(st.manager ? managerGesicht(st.manager) : ""); hud.chef.hidden = !st.manager; }
    hud.geldB.textContent = geld(p.geld);
    hud.geldB.className = "zahl" + (p.geld < 0 ? " minus" : "");
    const gestern = p.verlauf.length ? p.verlauf[p.verlauf.length - 1].gewinn : null;
    hud.geldS.textContent = (p.kredit > 0 ? "Kredit " + geld(p.kredit) + " · " : "") + (gestern == null ? "noch kein Tag" : "gestern " + geld(gestern, true));
    hud.tag.textContent = "Tag " + tag;
    const sai = L.saison(tag);
    textSetzen(hud.saison, sai.icon + " " + sai.name);
    hud.balken.style.width = ((st.zeit % 1) * 100).toFixed(1) + "%";
    textSetzen(hud.tempo, ui.tempo === 0 ? "❚❚" : ui.tempo + "×");
    hud.tempo.setAttribute("aria-label", ["Pause. Mit normalem Tempo fortsetzen", "Normales Tempo. Auf doppeltes Tempo wechseln", "Doppeltes Tempo. Spiel pausieren"][ui.tempo]);
    hud.tempo.classList.toggle("pause", ui.tempo === 0);
    hud.boerse.classList.toggle("zu", !L.boerseOffen(st, P));
    const pl = st.platz || L.platz(st);
    if (hud.platzSig !== pl) {
      hud.platzSig = pl;
      hud.platz.replaceChildren(el("span", { class: "stufen-bild" }, [3, 1, 2].map((i) => el("i", { class: i === pl ? "an" : "", style: { height: (i === 1 ? 14 : i === 2 ? 10 : 7) + "px" } }))), el("b", { text: pl + "." }));
    }
    const frei = L.freieFlugzeuge(p).length;
    hud.frei.textContent = frei; hud.frei.style.display = frei ? "" : "none";
    hud.neu.style.display = ui.zielWahl || ui.modal ? "none" : "";
    hud.warn.style.display = ui.zielWahl ? "none" : "";
    if (!finger.size) zielZeichnen();   // die Ziel-Leiste ist ein Knopf: nicht unter dem Finger umbauen
    warnungZeichnen();
  }

  function zielZeichnen() {
    const z = L.zielStand(st);
    const termin = L.marktauftragTermin(st);
    const sig = termin ? "markt-" + termin : z ? z.id : "fertig";
    if (hud.zielSig === sig) return;
    hud.zielSig = sig;
    if (termin) {
      const o = L.marktauftrag(st);
      hud.ziel.replaceChildren(el("span", { class: "zielnr", text: "📋" }),
        el("div", { class: "zieltext" }, el("b", { text: "Marktauftrag ab " + name(o.von) })),
        el("span", { class: "praemie", text: "bis " + geld(o.honorar + o.bonus) }));
      return;
    }
    if (!z) { hud.ziel.replaceChildren(el("span", { class: "zielnr", text: "🏆" }), el("div", { class: "zieltext" }, el("b", { text: "Alle Ziele geschafft. Bleib die Nummer eins!" }))); return; }
    hud.ziel.replaceChildren(
      el("span", { class: "zielnr", text: "🎯" }),
      el("div", { class: "zieltext" }, el("b", { text: z.text }), el("div", { class: "spur" }, el("i", { style: { width: ((z.nr - 1) / z.von * 100).toFixed(0) + "%" } }))),
      el("span", { class: "zielzahl", text: z.nr + " von " + z.von }),
      el("span", { class: "praemie", text: "🎁 " + geld(z.belohnung) }));
  }
  // Der zuletzt angetippte Flughafen wird Abflugort (Florian, 2026-12-01), ohne Linie sonst die Homebase.
  function neueLinie() { zielWahlStarten(ui.letzteStadt || (ich().flotte.length ? null : ich().basis || ich().startort), null); }
  function zielAntippen() {
    const o = L.marktauftrag(st);
    if (!o) return hauptzielAntippen();
    const gruppe = L.GAST[o.gast].name;
    fenster("marktstudie", "Marktauftrag ab " + name(o.von), gruppe + " · " + L.saison(o.termin).name, [
      el("p", { text: "Welches Ziel hat in dieser Saison mehr Nachfrage aus dieser Reisegruppe? Zum Vergleich siehst du die Werte der Vorsaison. Honorar " + geld(o.honorar) + ", zusätzlich " + geld(o.bonus) + " für das stärkere Ziel." }),
      o.optionen.map(x => el("button", { class: "wahl", onclick: () => {
        const r = L.marktstudieAbgeben(st, P, o.termin, x.ziel);
        if (!r) { fensterZu(); return; }
        speichern(); hudAktualisieren(); ton("kauf");
        fenster("marktergebnis", "Marktstudie abgeschlossen", geld(r.praemie) + " erhalten", [
          r.optionen.map(v => el("div", { class: "fh-zeile" }, el("b", { text: name(v.ziel) }),
            el("span", { text: v.reisende + " Reisende dieser Gruppe pro Richtung und Tag" }))),
          el("button", { class: "hauptknopf", text: "Strecke nach " + name(x.ziel) + " prüfen", onclick: () => { fensterZu(); linieFenster({ a: o.von, b: x.ziel }); } }),
        ], { klasse: "fenster-klein" });
      } }, el("b", { text: name(x.ziel) }), el("span", { text: x.art + " · " + x.km + " km · Vorsaison: " + x.vorher + " Reisende" }))),
      L.zielStand(st) ? el("button", { class: "nebenknopf", text: "Zum Hauptziel", onclick: () => { fensterZu(); hauptzielAntippen(); } }) : null,
    ], { klasse: "fenster-klein" });
  }
  function hauptzielAntippen() {
    const z = L.zielStand(st);
    if (!z) return zeigeRang();
    if (z.id === "linie") return ich().flotte.length ? zeigeFlotte() : neueLinie();
    if (z.id === "netz" || z.id === "fuenf" || z.id === "expansion") return neueLinie();
    if (z.id === "rentabel") { tippZeigen("Unter deinem Geld steht, was gestern übrig blieb. Vollere Flugzeuge, ein passender Preis oder eine zweite Linie bringen mehr.", hud.geldK, null, "OK"); return; }
    if (z.id === "qualitaet") return hqFenster("kabine");
    if (z.id === "zentrale") return hqFenster("zentrale");
    zeigeRang();
  }

  // Warnungen oben: Konto im Minus, und wenn ein Rivale viele deiner Anteile hält.
  function warnungZeichnen() {
    const pl = st.pleite;
    const groesster = Object.entries(st.aktien[P].halter).filter(([w]) => w !== P && w !== "boerse").sort((x, y) => y[1] - x[1])[0];
    const gefahr = groesster && groesster[1] >= 30 ? groesster : null;
    const sig = pl.stufe + "|" + (gefahr ? gefahr.join() : "");
    if (hud.warnSig === sig) return;
    hud.warnSig = sig;
    hud.warn.replaceChildren();
    if (pl.stufe) {
      const texte = { 1: "Die Bank mahnt: Konto im Minus! Kredit, Flugzeug oder Anteile verkaufen.", 2: "Letzte Chance: Bring dein Konto ins Plus, sonst ist die Airline pleite!" };
      hud.warn.append(el("div", { class: "warnung" }, el("span", { class: "stufen" }, [1, 2, 3].map((i) => el("i", { class: i <= pl.stufe ? "an" : "" }))), texte[pl.stufe],
        el("button", { text: "Kredit", onclick: meineAirline })));
    } else if (gefahr) {
      hud.warn.append(el("div", { class: "warnung" }, "⚠️ " + airlineVon(gefahr[0]).name + " hält " + pz(gefahr[1]) + " deiner Airline. Ab " + pz(L.REGELN.mehrheit) + " gehört sie ihr.",
        el("button", { text: "Zurückkaufen", onclick: () => zeigeBoerse(P) })));
    }
  }

  function tempoWeiter() {
    tempo((ui.tempo + 1) % 3);
  }
  function tempo(t) { ui.tempo = t === 2 ? 2 : t ? 1 : 0; hudAktualisieren(); }

  // Geht ein Fenster unten weiter, blendet der Rand aus: So sieht man, dass sich Wischen lohnt.
  function mehrZeigen(rumpf) {
    const pruefen = () => rumpf.classList.toggle("mehr", rumpf.scrollTop + rumpf.clientHeight < rumpf.scrollHeight - 4);
    rumpf.addEventListener("scroll", pruefen, { passive: true });
    requestAnimationFrame(pruefen);
    setTimeout(pruefen, 400);
  }
  // ---------- Seitentafel (rechts) ----------
  let tafelEl = null;
  function tafel(art, titel, untertitel, ...inhalt) {
    const schluessel = art + "|" + (typeof titel === "string" ? titel : "");
    const alt = tafelEl && tafelEl.dataset.schluessel === schluessel ? (tafelEl.querySelector(".rumpf") || {}).scrollTop || 0 : 0;
    if (tafelEl) tafelEl.remove();
    ui.tafel = art;
    tafelEl = el("div", { class: "tafel" + (art === "flughafen" ? " tafel-breit" : "") },
      el("div", { class: "kopf" }, el("h2", {}, titel, untertitel ? el("small", { text: untertitel }) : null),
        el("button", { class: "zu", text: "✕", onclick: tafelZu, "aria-label": "Schließen" })),
      el("div", { class: "rumpf" }, inhalt));
    tafelEl.dataset.schluessel = schluessel;
    feld.append(tafelEl);
    if (alt) tafelEl.querySelector(".rumpf").scrollTop = alt;
    mehrZeigen(tafelEl.querySelector(".rumpf"));
    feld.classList.add("tafel-an");
    karteZeichnen();
    return tafelEl;
  }
  // Große Tafel über den ganzen Bildschirm (Linie, Flughafen; Florian, 2026-12-01: "klein und fummelig").
  // Verhält sich wie die Seitentafel (Uhr läuft weiter, tafelNeu zeichnet neu), nur alles auf einen Blick.
  function grossTafel(art, schluessel, kopf, ...inhalt) {
    schluessel = art + "|" + schluessel;
    const alt = tafelEl && tafelEl.dataset.schluessel === schluessel ? (tafelEl.querySelector(".rumpf") || {}).scrollTop || 0 : 0;
    if (tafelEl) tafelEl.remove();
    ui.tafel = art;
    tafelEl = el("div", { class: "tafel tafel-voll tafel-" + art },
      el("div", { class: "kopf" }, kopf, el("button", { class: "zu", text: "✕", onclick: tafelZu, "aria-label": "Schließen" })),
      el("div", { class: "rumpf" }, inhalt));
    tafelEl.dataset.schluessel = schluessel;
    feld.append(tafelEl);
    if (alt) tafelEl.querySelector(".rumpf").scrollTop = alt;
    mehrZeigen(tafelEl.querySelector(".rumpf"));
    feld.classList.add("tafel-an");
    karteZeichnen();
    return tafelEl;
  }
  function tafelZu() {
    if (tafelEl) tafelEl.remove();
    if (tour && tour.tafel) tourEnde();
    tafelEl = null; ui.tafel = null; ui.stadt = null; ui.fid = null;
    feld.classList.remove("tafel-an");
    karteZeichnen();
  }
  function tafelNeu() {
    if (ui.modal) return;
    if (ui.tafel === "flughafen" && ui.stadt) zeigeFlughafen(ui.stadt);
    else if (ui.tafel === "linie") { if (ui.fid && L.flugzeugVon(ich(), ui.fid)) zeigeLinie(ui.fid); else tafelZu(); }
    else if (ui.tafel === "flotte") zeigeFlotte();
  }

  // ---------- Fenster (Mitte, hält die Uhr an) ----------
  let fensterEl = null;
  function fenster(art, titel, untertitel, inhalt, opt) {
    opt = opt || {};
    const alt = fensterEl && fensterEl.dataset.art === art ? (fensterEl.querySelector(".rumpf") || {}).scrollTop || 0 : 0;
    if (fensterEl) fensterEl.remove();
    if (tour && tour.fenster !== art) tourEnde();          // eine Tour gehört zu ihrem Fenster (oder zur Karte)
    else if (!tour && tippEl && ui.fenster !== art) tippWeg();   // dasselbe Fenster neu gezeichnet: der Hinweis bleibt
    ui.fenster = art; ui.modal = true;
    if (art !== "meine") ui.meineZurueck = null;          // "Zurück" aus dem Service gilt nur, solange man dort bleibt
    fensterEl = el("div", { class: "fenster" + (opt.klasse ? " " + opt.klasse : "") },
      el("div", { class: "kopf" }, opt.zurueck ? el("button", { class: "zu", text: "◀", onclick: opt.zurueck, "aria-label": "Zurück" }) : null,
        el("h2", {}, titel, untertitel ? el("small", { text: untertitel }) : null),
        opt.ohneZu ? null : el("button", { class: "zu", text: "✕", onclick: opt.zu || fensterZu, "aria-label": "Schließen" })),
      el("div", { class: "rumpf" }, inhalt));
    fensterEl.dataset.art = art;
    feld.append(fensterEl);
    if (alt) fensterEl.querySelector(".rumpf").scrollTop = alt;
    mehrZeigen(fensterEl.querySelector(".rumpf"));
    hudAktualisieren();
    return fensterEl;
  }
  function fensterZu() {
    if (fensterEl) fensterEl.remove();
    if (tour && tour.fenster) tourEnde();
    else if (tippEl && !tour) tippWeg();
    fensterEl = null; ui.fenster = null; ui.modal = false; ui.plan = null; ui.meineZurueck = null;
    if (st) { karteZeichnen(); hudAktualisieren(); }
  }

  // Ein Knopf, der erst beim zweiten Tipp wirkt (für Dinge, die man nicht zurücknehmen kann).
  function sicherKnopf(text, aktion, klasse) {
    let scharf = false;
    const k = el("button", { class: klasse || "nebenknopf warnknopf", text, onclick: () => {
      if (!scharf) { scharf = true; textSetzen(k, "Sicher? Nochmal tippen"); return; }
      aktion();
    } });
    return k;
  }
  // Kleine Kurve (für Gewinne und Aktienkurse).
  function kurve(werte, b, h, farbe, opt) {
    opt = opt || {};
    const svg = sv("svg", { width: b, height: h, viewBox: `0 0 ${b} ${h}`, class: "kurve" });
    const v = werte.filter((x) => x != null);
    if (v.length < 2) { svg.append(sv("line", { x1: 0, y1: h / 2, x2: b, y2: h / 2, stroke: "rgba(160,200,230,.3)", "stroke-width": 1 })); return svg; }
    let min = Math.min(...v), max = Math.max(...v);
    if (opt.null) { min = Math.min(0, min); max = Math.max(0, max); }
    if (max - min < 1e-9) { max += 1; min -= 1; }
    const xy = v.map((w, i) => [(i / (v.length - 1)) * (b - 2) + 1, h - 2 - ((w - min) / (max - min)) * (h - 4)]);
    const f = farbe || (v[v.length - 1] >= v[0] ? "#4ADE80" : "#F87171");
    if (opt.flaeche) svg.append(sv("path", { d: "M" + xy.map((q) => q.map((n) => n.toFixed(1)).join(" ")).join("L") + `L${b - 1} ${h}L1 ${h}Z`, fill: f, opacity: 0.14 }));
    if (opt.null && min < 0) { const y0 = h - 2 - ((0 - min) / (max - min)) * (h - 4); svg.append(sv("line", { x1: 0, y1: y0, x2: b, y2: y0, stroke: "rgba(160,200,230,.35)", "stroke-width": 0.8, "stroke-dasharray": "3 2" })); }
    svg.append(sv("path", { d: "M" + xy.map((q) => q.map((n) => n.toFixed(1)).join(" ")).join("L"), fill: "none", stroke: f, "stroke-width": opt.dick || 1.6, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    return svg;
  }
  // Schieberegler ohne <input>: auf dem iPhone mit gesperrtem Zoom zuverlässiger.
  function regler(werte, wert, beiAenderung, format) {
    let i = Math.max(0, werte.indexOf(wert));
    if (werte.indexOf(wert) < 0) { let best = 0; werte.forEach((w, j) => { if (Math.abs(w - wert) < Math.abs(werte[best] - wert)) best = j; }); i = best; }
    const knopf = el("i", { class: "regler-knopf" }), fuell = el("b", { class: "regler-fuell" }), text = el("span", { class: "regler-wert" });
    const bahn = el("div", { class: "regler-bahn" }, fuell, knopf);
    const setzen = (j, melden) => {
      i = Math.max(0, Math.min(werte.length - 1, j));
      const a = (i / (werte.length - 1)) * 100;
      knopf.style.left = a + "%"; fuell.style.width = a + "%";
      text.textContent = format ? format(werte[i]) : werte[i];
      if (melden) beiAenderung(werte[i]);
    };
    const ausPunkt = (e) => { const r = bahn.getBoundingClientRect(); setzen(Math.round(((e.clientX - r.left) / r.width) * (werte.length - 1)), true); };
    let zieht = false;
    bahn.addEventListener("pointerdown", (e) => { zieht = true; try { bahn.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } ausPunkt(e); });
    bahn.addEventListener("pointermove", (e) => { if (zieht) ausPunkt(e); });
    bahn.addEventListener("pointerup", () => { zieht = false; });
    bahn.addEventListener("pointercancel", () => { zieht = false; });
    setzen(i, false);
    return el("div", { class: "regler" },
      el("button", { class: "regler-pm", text: "−", onclick: () => setzen(i - 1, true) }), bahn,
      el("button", { class: "regler-pm", text: "+", onclick: () => setzen(i + 1, true) }), text);
  }
  function meldung(text, beiTipp) {
    const alt = feld.querySelector(".meldung");
    if (alt) alt.remove();
    const m = el("div", { class: "meldung", text, onclick: () => { m.remove(); if (beiTipp) beiTipp(); } });
    feld.append(m);
    setTimeout(() => m.remove(), 4800);
  }
  // Eine Chance (L.chance): ein leiser Hinweis in den ersten Wochen, wenn der Spieler länger nichts getan hat und es
  // wirklich etwas Lohnendes gibt. Er nennt den Grund, nicht die fertige Lösung. Antippen öffnet die passende Stelle.
  let chanceGeprueft = -1;
  function chancePruefen() {
    if (!st || st.ende || tour || tippEl || ui.modal || ui.zielWahl || ui.tafel || finger.size || feld.querySelector(".meldung")) return;
    const tag = L.tagVon(st);
    if (tag === chanceGeprueft) return;
    chanceGeprueft = tag;
    const c = L.chance(st);
    if (!c) return;
    L.chanceGezeigt(st, c);
    const m = el("button", { class: "meldung chance", onclick: () => {
      m.remove();
      if (c.art === "linie") { zielWahlStarten(c.stadt, null); zeigeReiseziele(c.stadt); }   // die Reiseziele-Seite zeigt, wohin die Leute wollen; wählen muss er selbst
      else if (c.stadt) zeigeFlughafen(c.stadt);
      else if (c.fid && L.flugzeugVon(ich(), c.fid)) zeigeLinie(c.fid);
    } }, el("span", { class: "chance-text", text: c.text }), el("span", { class: "chance-los", text: "Ansehen" }));
    feld.append(m);
    setTimeout(() => m.remove(), 14000);
  }

  // ---------- Flughafen von oben ----------
  // Gezeichnet aus den echten Zahlen: Nach einem Ausbau sind mehr Gates und Stellplätze zu sehen (Florian, 2026-11-29).
  // Wer hier seine Homebase hat (höchstens eine Airline), bekommt einen eigenen Arm am Terminal (Florian, 2026-12-01): Dach in der Farbe der
  // Airline, goldener Rand heißt deins, Gates links und rechts, vorne die Baustelle für das nächste Gate.
  // Gezeichnet wird in doppelter Größe (784 x 256), angezeigt in 392 x 128.
  function draufsicht(stadt, opt) {
    opt = opt || {};
    const liste = L.platzListe(st, stadt);
    const B = 392, H = 128, VW = 784, VH = 256;
    const GOLD = "#F2C14E", RAND = "rgba(160,200,230,.45)", FREI = "#86A3B8";
    const svg = sv("svg", { class: "draufsicht", width: B, height: H, viewBox: `0 0 ${VW} ${VH}` });
    const flieger = (cx, cy, farbe, s, rund) => sv("path", { d: FLIEGER_FORM, transform: `translate(${cx} ${cy}) rotate(${rund}) scale(${s / 12})`, fill: farbe, stroke: "#06101a", "stroke-width": 0.6 });
    const rect = (x, y, w, h, p) => svg.append(sv("rect", Object.assign({ x, y, width: Math.max(0, w), height: Math.max(0, h) }, p)));
    const schrift = (x, y, t, p) => svg.append(sv("text", Object.assign({ x, y, text: t, "font-family": "Outfit, system-ui, sans-serif" }, p)));
    rect(12, 8, VW - 24, 32, { rx: 8, fill: "#1E3448", stroke: "rgba(160,200,230,.35)" });

    // Wer hat hier seine Homebase? Je Flughafen nur eine Airline (Florian, 2026-12-01): ihr Arm steht rechts am Terminal.
    const v6 = st.version === 6;
    const heimat = v6 ? st.reihenfolge.filter((aid) => { const a = airlineVon(aid); return a && !a.weg && a.basis === stadt && a.gates > 0; }) : [];
    const armMass = (n) => {
      const finger = n <= 10 ? 1 : n <= 40 ? 2 : 3;
      const proFinger = Math.ceil(n / finger);
      const proSeite = Math.max(1, Math.ceil((proFinger + 1) / 2));
      const gh = proSeite <= 5 ? 36 : proSeite <= 8 ? 24 : Math.max(8, Math.floor(200 / proSeite));
      const gw = gh >= 36 ? 60 : gh >= 24 ? 46 : 36;
      const fw = gw * 2 + 24;
      return { finger, proFinger, gh, gw, fw, breite: finger * fw + (finger - 1) * 20 };
    };
    const arme = [];
    const links = 16;
    let rechts = VW - 16;
    for (const aid of heimat) {
      const m = armMass(airlineVon(aid).gates);
      if (rechts - links - m.breite - 22 < 150) continue;
      arme.push({ aid, x0: rechts - m.breite, m }); rechts -= m.breite + 22;
    }
    const mitArm = new Set(arme.map((x) => x.aid));
    const geteilt = liste.gate.filter((x) => !(mitArm.has(x.aid || x.eigentuemer) && !x.reserviert && airlineVon(x.aid || x.eigentuemer).basis === stadt));

    for (const { aid, x0, m } of arme) {
      const a = airlineVon(aid), meins = aid === P;
      const farbe = a.farbe || "#2B5BD7", rand = meins ? GOLD : farbe;
      let belegt = L.belegung(st, stadt).gate.filter((x) => x.aid === aid);
      rect(x0 - 8, 40, m.breite + 16, VH - 46, { rx: 12, fill: farbe, "fill-opacity": 0.12 });
      let rest = a.gates;
      for (let f = 0; f < m.finger; f++) {
        const fx = x0 + f * (m.fw + 20), kx = fx + m.gw;
        const anzahl = Math.min(m.proFinger, rest); rest -= anzahl;
        const stummel = meins && opt.anbauen && f === m.finger - 1 ? 1 : 0;
        const plaetze = anzahl + stummel;
        const laenge = Math.ceil(plaetze / 2) * m.gh + 10;
        rect(kx - 3, 34, 30, laenge + 9, { rx: 10, fill: "#0E1D2B" });
        rect(kx, 34, 24, laenge + 6, { rx: 9, fill: farbe, stroke: rand, "stroke-width": 2.5 });
        rect(kx + 11, 46, 2, laenge - 14, { fill: "rgba(255,255,255,.3)" });
        for (let k = 0; k < plaetze; k++) {
          const seite = k % 2, y = 44 + Math.floor(k / 2) * m.gh;
          const x = seite === 0 ? fx : kx + 24;
          const w = m.gw - 8, h = m.gh - 4, s = Math.min(m.gh - 6, m.gw - 14, 34);
          rect(seite === 0 ? kx - 6 : kx + 24, y + m.gh / 2 - 3, 6, 6, { fill: "#2B4760" });
          if (k >= anzahl) {
            const g = sv("g", { class: "fs-baustelle", role: "button", "aria-label": "Gate anbauen" });
            g.append(sv("rect", { x: x + 2, y: y + 1, width: w, height: h, rx: 6, fill: "rgba(242,193,78,.08)", stroke: GOLD, "stroke-dasharray": "5 4", "stroke-width": 2 }));
            g.append(sv("text", { x: x + 2 + w / 2, y: y + 1 + h / 2 + Math.min(22, h - 8) * 0.36, "text-anchor": "middle", "font-size": Math.min(24, h - 6), "font-weight": 800, fill: GOLD, text: "+" }));
            g.addEventListener("click", (e) => { e.stopPropagation(); opt.anbauen(); });
            svg.append(g);
          } else if (belegt.length) {
            belegt.shift();
            rect(x + 2, y + 1, w, h, { rx: 6, fill: meins ? "rgba(242,193,78,.12)" : "rgba(255,255,255,.04)", stroke: rand, "stroke-width": meins ? 2 : 1.5 });
            svg.append(flieger(x + 2 + w / 2, y + 1 + h / 2, farbe, s, seite === 0 ? 0 : 180));
          } else {
            rect(x + 2, y + 1, w, h, { rx: 6, fill: "transparent", stroke: rand, "stroke-dasharray": "5 4", "stroke-width": 1.5 });
            if (m.gh >= 24) schrift(x + 2 + w / 2, y + 1 + h / 2 + 4, "frei", { "text-anchor": "middle", "font-size": 12, "font-weight": 600, fill: rand });
          }
        }
      }
      // Schild am Terminal: Kürzel und Zahl der Gates
      const mitte = x0 + m.breite / 2;
      rect(mitte - 40, 11, 80, 26, { rx: 13, fill: farbe, stroke: rand, "stroke-width": 2 });
      schrift(mitte, 29, (a.kurz || a.name || "").slice(0, 2).toUpperCase() + " · " + a.gates, { "text-anchor": "middle", "font-size": 15, "font-weight": 800, fill: "#fff", stroke: "rgba(0,0,0,.35)", "stroke-width": 0.6 });
    }

    // Geteilter Teil: Gates am Terminal, darunter Rollweg und Vorfeld
    const reihe = (plaetze, y, h, art) => {
      const ww = Math.min(58, (rechts - links) / Math.max(1, plaetze.length)), x0 = links + ((rechts - links) - ww * plaetze.length) / 2;
      plaetze.forEach((x, i) => {
        const cx = x0 + ww * i + ww / 2;
        const a = x.aid && st.airlines[x.aid];
        const wem = x.eigentuemer || null;
        const festFarbe = wem ? (wem === P ? GOLD : airlineVon(wem).farbe) : null;
        if (art === "gate") rect(cx - 4, 40, 8, 18, { fill: "#2B4760" });   // Fluggastbrücke
        rect(cx - ww / 2 + 2, y, ww - 4, h, { rx: 6,
          fill: a ? (x.aid === P ? "rgba(242,193,78,.14)" : "rgba(255,255,255,.04)") : "transparent",
          stroke: x.aid === P || wem === P ? GOLD : wem ? festFarbe : a ? RAND : "rgba(160,200,230,.5)",
          "stroke-dasharray": a ? null : "5 4", "stroke-width": x.aid === P ? 2 : 1.5 });
        if (a && !x.reserviert) svg.append(flieger(cx, y + h / 2, a.farbe, Math.min(36, ww - 12, h - 10), -90));
        const t = x.reserviert ? (x.aid === "__auktion" ? "neu" : "res.") : !a ? (wem && wem !== P ? "res." : "frei") : null;
        if (t) schrift(cx, y + h / 2 + 5, t, { "text-anchor": "middle", "font-size": 13, "font-weight": 600, fill: x.reserviert ? GOLD : wem && wem !== P ? festFarbe : FREI });
      });
    };
    schrift((links + rechts) / 2, 29, "TERMINAL", { "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: "#9FB4C4", "letter-spacing": 4 });
    reihe(geteilt, 58, 56, "gate");
    svg.append(sv("line", { x1: links, y1: 132, x2: rechts, y2: 132, stroke: "rgba(242,193,78,.35)", "stroke-width": 2, "stroke-dasharray": "10 7" }));
    schrift(links + 4, 152, "VORFELD", { "font-size": 14, "letter-spacing": 2, fill: "#9FB4C4" });
    reihe(liste.vorfeld, 162, 56, "vorfeld");
    return { svg, ng: liste.gate.length, nv: liste.vorfeld.length };
  }

  function zeigeFlughafen(id) {
    ui.stadt = id; ui.fid = null; ui.letzteStadt = id;
    const c = L.STADT[id], p = ich(), fh = L.flughafen(st, id);
    const ansicht = draufsicht(id, { anbauen: p.basis === id ? () => kaufFenster("gate", () => { fensterZu(); zeigeFlughafen(id); }) : null });
    const freiG = L.frei(st, id, "gate", P), freiV = L.frei(st, id, "vorfeld", P);
    const zeile = (art, n) => el("div", { class: "fh-zeile" },
      el("span", { class: "fh-art" }, icon(ART_ICON[art]), ART[art]),
      el("b", { class: n ? "plus" : "minus", text: n ? n + " frei" : "voll" }),
      el("span", { class: "blass", text: geld(L.miete(st, id, art, P)) + " am Tag" }));
    // Wer steht hier?
    const zahl = {};
    for (const art of L.ARTEN) for (const x of L.belegung(st, id)[art]) { const z = zahl[x.aid] || (zahl[x.aid] = { gate: 0, vorfeld: 0 }); z[art]++; }
    const wer = Object.entries(zahl).sort((x, y) => (y[0] === P) - (x[0] === P) || (y[1].gate + y[1].vorfeld) - (x[1].gate + x[1].vorfeld));
    const meine = p.flotte.filter((f) => f.linie && (f.linie.a === id || f.linie.b === id));
    const rg = L.rechnung(st);
    // Ausbau
    let bau;
    if (fh.ausbau >= L.REGELN.ausbauMax) bau = "Schon " + fh.ausbau + "-mal ausgebaut, mehr geht nicht.";
    else if (L.istVoll(st, id)) bau = "Voll seit " + fh.vollTage + " " + (fh.vollTage === 1 ? "Tag" : "Tagen") + ". Nach " + L.REGELN.ausbauTage + " Tagen wird ausgebaut.";
    else bau = "Bleibt es " + L.REGELN.ausbauTage + " Tage voll, kommen 1 Gate und 2 Stellplätze dazu.";
    const basis = p.basis === id;
    const heimatVon = st.reihenfolge.filter((aid) => aid !== P && !airlineVon(aid).weg && airlineVon(aid).basis === id);
    const aus = L.ausschreibung(st, id);
    const noch = aus ? aus.bis - L.tagVon(st) : 0;
    const tag = L.tagVon(st), nachfrage = L.flughafenNachfrage(st, id, tag);
    const verkehr = L.flughafenVerkehr(st,id);
    const anzahl = n => Math.round(n).toLocaleString("de-DE");
    const anbauen = () => kaufFenster("gate", () => { fensterZu(); zeigeFlughafen(id); });
    // Links: der Flughafen von oben, darunter Plätze, wer hier steht und der Ausbau.
    let platzTeil;
    if (basis) {
      const fs = L.flugsteig(st, P);
      platzTeil = el("div", { class: "fh-links gx-flugsteig" + (freiG ? "" : " voll") },
        el("span", { class: "gx-flugsteig-bild" }, icon("🛫")),
        el("span", { class: "gx-mitte-text" }, el("b", { text: freiG ? "Dein Flugsteig · " + freiG + " frei" : "Dein Flugsteig ist voll" }),
          el("small", { class: "blass", text: fs.belegt + " von " + fs.gates + " Gates belegt · ohne Miete" })),
        el("button", { class: "nebenknopf gx-knopf", onclick: anbauen }, "Gate anbauen"));
    } else platzTeil = el("div", { class: "fh-links gx-plaetze" }, zeile("gate", freiG), zeile("vorfeld", freiV));
    const links = el("div", { class: "gx-fh-links" },
      el("div", { class: "fh-oben" }, ansicht.svg),
      platzTeil,
      p.lizenz && c.k > p.lizenz ? lizenzKnopf(()=>zeigeFlughafen(id)) : null,
      st.lizenzspiel && !p.basis && p.lizenz===3 && c.k===3 && meine.length
        ? el("button",{class:"hauptknopf",text:"Homebase hier festlegen",onclick:()=>{
          fenster("basis","Homebase in "+name(id)+" festlegen?","Diese Wahl gilt dauerhaft.",[
            el("button",{class:"hauptknopf",text:"Homebase festlegen",onclick:()=>{
              if(L.homebaseSetzen(st,P,id)){fensterZu();nachAktion();zeigeFlughafen(id);}
            }})]);
        }}) : null,
      el("div", { class: "fh-rechts gx-wer" },
        el("span", { class: "blass", text: "Hier stehen:" }),
        wer.length ? wer.slice(0, 4).map(([aid, z]) => el("span", { class: "gx-wer-eintrag" }, punktEl(airlineVon(aid).farbe), aid === P ? "Du" : airlineVon(aid).name,
          el("small", { class: "blass zahl", text: " " + (z.gate + z.vorfeld) }))) : el("span", { class: "blass", text: "noch niemand" }),
        wer.length > 4 ? el("span", { class: "blass", text: "+" + (wer.length - 4) }) : null),
      el("div", { class: "fh-bau gx-klein blass" }, icon("🏗"), bau),
      basis ? el("button", { class: "nebenknopf gx-knopf hq-oeffnen gx-breit", onclick: () => hqFenster("zentrale") }, icon("🏢"), "Hauptquartier öffnen") : standortTeil(id));
    // Rechts: Versteigerung, Gäste, eigene Linien, unten Reiseziele und Neue Linie.
    const platzFuerLinien = 3 - (aus ? 1 : 0);
    const gezeigt = meine.slice(0, Math.max(1, platzFuerLinien));
    const rechts = el("div", { class: "gx-fh-rechts" },
      aus ? el("div", { class: "fh-auktion" },
        el("span", { class: "mitte" }, el("b", {}, icon("🏗"), "Neues Gate wird versteigert"),
          el("span", { class: "blass", text: noch <= 0 ? "Heute ist der letzte Tag." : "Noch " + noch + (noch === 1 ? " Tag." : " Tage.") })),
        el("button", { class: "hauptknopf gx-knopf", disabled: !!st.auktion, onclick: () => { if (L.mitbieten(st, id)) { tafelZu(); auktionPruefen(); } } }, "Mitbieten")) : null,
      el("div", { class: "gx-karte gx-eng" },
        el("b", { text: anzahl(verkehr.tagesschnitt) + " Passagiere pro Tag" }),
        el("small", { class: "blass gx-klein", text: "An- und Abreisen · " + verkehr.quelle + " · " + (verkehr.jahr/1e6).toLocaleString("de-DE",{maximumFractionDigits:1}) + " Mio. im Jahr" }),
        el("small", { class: "gx-klein", text: "Heute im Spiel: " + anzahl(verkehr.ab) + " abgereist · " + anzahl(verkehr.an) + " angekommen" }),
        gaesteBalken(nachfrage.mix, "Nachfragemix im Spiel · " + L.stadtArt(id)),
        el("small", { class: "blass gx-klein", text: (nachfrage.hochsaison ? "Am meisten im " + nachfrage.hochsaison + ". " : "") + "Beliebtestes Ziel: " + name(nachfrage.topZiel) + "." })),
      meine.length ? el("div", { class: "k" }, "Deine Linien hier · " + meine.length) : el("div", { class: "k" }, "Noch keine Linie hier"),
      gezeigt.map((f) => { const e = rg.linien[f.id], ziel = f.linie.a === id ? f.linie.b : f.linie.a; return el("button", { class: "wahl gx-linie", onclick: () => zeigeLinie(f.id) },
        el("span", { class: "mitte" }, el("b", { text: name(ziel) }), el("span", { text: L.TYPEN[f.typ].kurz + " · " + ART[f.linie.a === id ? f.linie.pa : f.linie.pb] + " hier" })),
        el("span", { class: "wert", style: { color: farbeGewinn(e ? e.gewinn : 0) }, text: geld(e ? e.gewinn : 0, true) })); }),
      meine.length > gezeigt.length ? el("button", { class: "gx-mehr blass", text: "und " + (meine.length - gezeigt.length) + " weitere in der Flotte", onclick: () => zeigeFlotte() }) : null,
      el("div", { class: "gx-luft" }),
      el("div", { class: "gx-zwei" },
        el("button", { class: "nebenknopf gx-knopf rz-oeffnen", onclick: () => zeigeReiseziele(id) }, icon("🎯"), "Reiseziele"),
        basis && !freiG ? el("button", { class: "hauptknopf gx-knopf fh-los", onclick: anbauen }, "Flugsteig voll: Gate anbauen")
          : el("button", { class: "hauptknopf gx-knopf fh-los", disabled: !freiG && !freiV, onclick: () => zielWahlStarten(id, null) }, freiG || freiV ? (p.flotte.length ? "+ Neue Linie ab " : "+ Erste Linie ab ") + c.name : "Voll: keine neue Linie")));
    grossTafel("flughafen", id, [
      el("h2", {}, c.name, el("small", { class: basis ? "gx-gold" : "", text: basis ? "Deine Homebase · " + KLASSE[c.k] : KLASSE[c.k] + " · " + L.KONTINENTE[c.r] })),
      heimatVon.length ? el("span", { class: "blass gx-heimat" }, "Homebase von ", heimatVon.map((aid) => chipAirline(aid))) : null,
    ], el("div", { class: "gx-fh" }, links, rechts));
    tourEreignis("flughafen");
    if (basis && !p.flotte.length) tourHomebase();
    else if (!tourFlughafen() && !basis && meine.length >= 2 && !(p.standorte && p.standorte[id]))
      hinweis("standort", "Du fliegst schon öfter nach " + c.name + ". Mit einer Standortvereinbarung zahlst du hier weniger, sobald du genug Abflüge am Tag hast.", inTafel(".so-box"), { seite: "oben" });
  }

  // ---------- Neue Linie: Planung auf der Karte (Florian, 2026-12-01, Variante 2) ----------
  // Nur „+ Neue Linie“ startet die Planung. Der Abflugort steht fest (änderbar über „Ab · ändern“), Ziel und Flugzeug
  // wählt man in beliebiger Reihenfolge. Jeder Zieltipp füllt dieselbe Streckenkarte rechts, die Karte bleibt bedienbar.
  // Ohne Flugzeug: kurze Einschätzung (Nachfrage, Konkurrenz, Gebühren). Mit Flugzeug: Sitzbalken mit Spanne, darunter
  // die Kacheln Sitze, Preis und Plätze (vorbelegt mit der Empfehlung), wer hier reist und bei wem, zwei Sätze und der
  // wichtigste Unterschied zum Rivalen. Keine Gewinnprognose. Eröffnet wird nur über den Knopf unten links.
  const URTEIL = { gut: { wort: "Passt gut", farbe: "#4ADE80" }, geht: { wort: "Geht", farbe: "#FACC15" }, kaum: { wort: "Lohnt kaum", farbe: "#F87171" } };
  const urteilVon = (fuellung) => (fuellung >= 0.8 ? "gut" : fuellung >= 0.58 ? "geht" : "kaum");
  const spanneText = (x) => (x[0] === x[1] ? String(x[0]) : x[0] + "–" + x[1]);
  let planEl = null;
  // Kurze Schätzungen (Karte und Flugzeugleiste) entstehen nach und nach im Bildtakt, damit nichts ruckelt.
  const kurzSchaetzung = { stand: -1, werte: new Map(), offen: [], karte: false };
  const platzFuer = (stadt) => (stadt === ich().basis ? "gate" : L.frei(st, stadt, "vorfeld", P) ? "vorfeld" : "gate");
  const kurzSchluessel = (a, b, typ, fid) => a + "|" + b + "|" + typ + "|" + (fid || "");
  function kurzWert(a, b, typ, fid) {
    if (kurzSchaetzung.stand !== st.stand) { kurzSchaetzung.stand = st.stand; kurzSchaetzung.werte.clear(); kurzSchaetzung.offen = []; }
    const k = kurzSchluessel(a, b, typ, fid);
    if (kurzSchaetzung.werte.has(k)) return kurzSchaetzung.werte.get(k);
    if (!kurzSchaetzung.offen.some((x) => x.k === k)) kurzSchaetzung.offen.push({ k, a, b, typ, fid });
    return null;
  }
  // Läuft in jedem Bild, solange geplant wird: höchstens ein paar Millisekunden Rechnen.
  function planTakt() {
    const z = ui.zielWahl;
    if (!z || !st || ui.modal) return;
    if (z.von && z.typ && !z.abWahl && !kurzSchaetzung.karte) {
      // Alle sichtbaren Ziele für das gewählte Flugzeug einreihen, die nächsten zuerst.
      kurzSchaetzung.karte = true;
      const heat = heatmap() || {};
      L.ALLE.filter((c) => c.id !== z.von && !heat[c.id]).sort((x, y) => L.entfernung(z.von, x.id) - L.entfernung(z.von, y.id))
        .forEach((c) => kurzWert(z.von, c.id, z.typ, z.fid));
    }
    const start = performance.now();
    let karteNeu = false;
    while (kurzSchaetzung.offen.length && performance.now() - start < 6) {
      const j = kurzSchaetzung.offen.shift();
      const plan = { a: j.a, b: j.b, typ: j.typ, fid: j.fid || null, pa: platzFuer(j.a), pb: platzFuer(j.b), stufe: "normal" };
      let w = { fehler: "geht" };
      if (L.kannStrecke(j.typ, j.a, j.b) && !L.landeGrund(j.typ, j.a) && !L.landeGrund(j.typ, j.b)) {
        const v = L.vorschau(st, P, plan, true), n = v.sitze.gesamt;
        const lo = Math.round(Math.min(...v.auslastungSpanne) * n), hi = Math.max(lo, Math.round(Math.max(...v.auslastungSpanne) * n));
        w = { lo, hi, sitze: n, fuellung: n ? (lo + hi) / 2 / n : 0 };
      }
      kurzSchaetzung.werte.set(j.k, w);
      if (j.b === (z.ziel || "") && z.von === j.a) leisteBeschriften();
      else karteNeu = true;
    }
    if (karteNeu && !finger.size && (!kurzSchaetzung.offen.length || performance.now() - (kurzSchaetzung.gezeichnet || 0) > 400)) {
      kurzSchaetzung.gezeichnet = performance.now();
      karteZeichnen();
    }
  }
  // Farbe eines Ziels auf der Karte während der Planung (null: noch nicht geschätzt oder kein Flugzeug gewählt).
  function planFarbe(id) {
    const z = ui.zielWahl;
    if (!z || !z.von || !z.typ || z.abWahl || id === z.von) return null;
    const k = kurzSchluessel(z.von, id, z.typ, z.fid);
    const w = kurzSchaetzung.stand === st.stand ? kurzSchaetzung.werte.get(k) : null;
    return w && !w.fehler ? URTEIL[urteilVon(w.fuellung)].farbe : null;
  }

  function zielWahlStarten(von, fid, opt) {
    opt = opt || {};
    if (tour) tourEnde(); else tippWeg();
    tafelZu(); fensterZu();
    const p = ich(), f = fid ? L.flugzeugVon(p, fid) : null;
    if (von && !L.frei(st, von, "gate", P) && !L.frei(st, von, "vorfeld", P)) { meldung(name(von) + " ist voll. Wähle einen anderen Abflugort."); von = null; }
    ui.zielWahl = { von, ziel: null, fid: fid || null, typ: f ? f.typ : null, fest: !!fid, pa: null, pb: null, paWunsch: opt.pa || null, sitze: null, ticketpreis: null,
      edit: null, abWahl: !von, erste: !p.flotte.length, fertig: null };
    heatCache = null;
    feld.classList.add("planung");
    if (opt.ziel && opt.ziel !== von) planZiel(opt.ziel, opt.plan); else planungZeichnen();
    karteZeichnen(); hudAktualisieren();
  }
  // Aus anderen Stellen (Reiseziele, Marktauftrag, fertige Analyse, „Noch ein Flugzeug“): Planung mit Ziel öffnen.
  function zielGewaehlt(von, id, opt) {
    opt = opt || {};
    zielWahlStarten(von, opt.fid, { ziel: id, pa: opt.pa, plan: opt.plan });
  }
  function linieFenster(start) {
    const plan = start.plan || {};
    zielWahlStarten(start.a, start.fid || plan.fid, { ziel: start.b, pa: start.pa || plan.pa, plan: start.plan });
  }
  function zielWahlEnde() {
    ui.zielWahl = null; heatCache = null;
    if (planEl) planEl.remove();
    planEl = null;
    feld.classList.remove("planung");
    karteZeichnen(); hudAktualisieren();
  }
  // Plätze an beiden Enden neu vorbelegen (Homebase: eigenes Gate, sonst Vorfeld, wenn frei).
  function planPlaetze() {
    const z = ui.zielWahl;
    z.pa = z.von ? (z.paWunsch && z.von !== ich().basis && L.frei(st, z.von, z.paWunsch, P) ? z.paWunsch : platzFuer(z.von)) : null;
    z.pb = z.ziel ? platzFuer(z.ziel) : null;
  }
  function planZiel(id, vorgabe) {
    const z = ui.zielWahl;
    z.ziel = id; z.sitze = null; z.ticketpreis = null; z.edit = null; z.fertig = null;
    planPlaetze();
    if (vorgabe) {
      if (vorgabe.typ && !z.fest) { z.typ = vorgabe.typ; z.fid = vorgabe.fid || null; }
      if (vorgabe.sitze) z.sitze = { ...vorgabe.sitze };
      if (vorgabe.ticketpreis) z.ticketpreis = vorgabe.ticketpreis;
      if (vorgabe.pb) z.pb = vorgabe.pb;
    }
    planungZeichnen(); karteZeichnen();
  }
  function zielGetippt(id) {
    const z = ui.zielWahl;
    if (z.abWahl || !z.von) {
      if (!L.frei(st, id, "gate", P) && !L.frei(st, id, "vorfeld", P)) { meldung(name(id) + " ist voll."); return; }
      z.von = id; z.abWahl = false; z.fertig = null;
      if (z.ziel === id) z.ziel = null;
      z.sitze = null; z.ticketpreis = null; z.edit = null;
      planPlaetze();
      heatCache = null; kurzSchaetzung.karte = false;
      planungZeichnen(); karteZeichnen(); return;
    }
    if (id === z.von) { meldung(name(id) + " ist dein Abflugort. Tippe ein Ziel an."); return; }
    const h = heatmap();
    if (h && h[id]) { meldung(nichtText(heatCache.info[id] || {}, z.von, id, z.fid)); return; }
    planZiel(id);
  }
  function planFlugzeug(typ, fid) {
    const z = ui.zielWahl;
    if (z.typ === typ && (z.fid || null) === (fid || null)) { if (z.fest) return; z.typ = null; z.fid = null; }
    else { z.typ = typ; z.fid = fid || null; }
    z.sitze = null; z.ticketpreis = null; z.fertig = null;
    heatCache = null; kurzSchaetzung.karte = false;
    planungZeichnen(); karteZeichnen();
    if (z.typ) tourEreignis("flugzeug");
  }
  function planVon(z) {
    return { a: z.von, b: z.ziel, typ: z.typ, fid: z.fid, pa: z.pa, pb: z.pb, stufe: "normal",
      ...(z.sitze ? { sitze: { ...z.sitze } } : {}), ...(z.ticketpreis ? { ticketpreis: z.ticketpreis } : {}) };
  }
  // Empfohlener Preis je Strecke, Flugzeug, Kabine und Plätze (ein paar Millisekunden, darum gemerkt).
  const empfMerk = { k: null, w: 0 };
  function planEmpfehlung(z) {
    const k = [st.stand, z.von, z.ziel, z.typ, z.fid, z.pa, z.pb, JSON.stringify(z.sitze)].join("|");
    if (empfMerk.k !== k) { const plan = planVon(z); delete plan.ticketpreis; empfMerk.k = k; empfMerk.w = L.ticketpreisEmpfehlung(st, P, plan); }
    return empfMerk.w;
  }

  function planungZeichnen() {
    const z = ui.zielWahl;
    if (!z) return;
    const alt = planEl && planEl.querySelector(".pl-karte");
    const altScroll = alt ? alt.scrollTop : 0;
    const altLeiste = planEl && planEl.querySelector(".pl-flieger");
    const altLinks = altLeiste ? altLeiste.scrollLeft : 0;
    if (planEl) planEl.remove();
    const p = ich();
    const f = z.fid ? L.flugzeugVon(p, z.fid) : null;
    const t = z.typ ? L.TYPEN[z.typ] : null;
    // Mit Ziel und Flugzeug: zuerst der Preis (Empfehlung, solange man nichts selbst gewählt hat), dann die Schätzung.
    let s = null;
    if (z.von && z.ziel && !z.abWahl) {
      let plan = planVon(z);
      if (z.typ && !z.ticketpreis) plan.ticketpreis = planEmpfehlung(z);
      s = L.planSchaetzung(st, P, plan);
      if (s.sitze) kurzSchaetzung.werte.set(kurzSchluessel(z.von, z.ziel, z.typ, z.fid), { lo: s.gaeste[0], hi: s.gaeste[1], sitze: s.sitze, fuellung: s.fuellung });
      s.plan = plan;
    }
    const chip = (klein, wert, opt) => el(opt && opt.onclick ? "button" : "div", { class: "kachel pl-chip" + (opt && opt.an ? " an" : "") + (opt && opt.klasse ? " " + opt.klasse : ""), onclick: opt && opt.onclick },
      el("small", { text: klein }), el("b", { text: wert }));
    const oben = el("div", { class: "pl-oben" },
      chip(z.von ? "Ab · ändern" : "Ab", z.abWahl ? "antippen" : z.von ? name(z.von) : "antippen", { an: z.abWahl || !z.von, klasse: "pl-ab", onclick: z.von ? () => { z.abWahl = !z.abWahl; z.edit = null; heatCache = null; planungZeichnen(); karteZeichnen(); } : null }),
      // Ziel ändern (Florian, 2026-12-04): Antippen setzt das Ziel zurück, dann gibt es wieder „Reiseziele ansehen“.
      // Ein anderes Ziel auf der Karte antippen geht jederzeit direkt.
      chip(z.ziel ? "Nach · ändern" : "Nach", z.ziel ? name(z.ziel) : "Ziel antippen", { an: !!z.von && !z.abWahl && !z.ziel, klasse: z.ziel ? "pl-ab" : "",
        onclick: z.ziel ? () => { z.ziel = null; z.edit = null; z.sitze = null; z.ticketpreis = null; z.fertig = null; planungZeichnen(); karteZeichnen(); } : null }),
      chip("Mit", t ? t.kurz + (z.fid ? " · deins" : "") : "Flugzeug wählen", { an: !!z.ziel && !t }),
      el("div", { class: "pl-luecke" }),
      el("div", { class: "kachel pl-geld" }, el("small", { text: "Dein Geld" }), el("b", { class: "zahl", text: geld(p.geld) })),
      el("button", { class: "kachel pl-ende-knopf", text: "Planung beenden", onclick: zielWahlEnde }));
    planEl = el("div", { class: "planung-ebene" }, oben, planUnten(z, s), el("div", { class: "pl-karte" }, planKarteInhalt(z, s)));
    feld.append(planEl);
    const neu = planEl.querySelector(".pl-karte");
    if (altScroll && neu) neu.scrollTop = altScroll;
    const leiste = planEl.querySelector(".pl-flieger");
    if (leiste) leiste.scrollLeft = altLinks;
    leisteBeschriften();
    if (z.erste && z.ziel && z.typ && s && !s.fehler) tourErsteLinie();
  }

  // Unten links: der Knopf zum Eröffnen (mit Kaufpreis) und die wischbare Flugzeugleiste.
  function planUnten(z, s) {
    const p = ich();
    const t = z.typ ? L.TYPEN[z.typ] : null;
    const fehler = s && s.sitze ? s.fehler : null;
    const bereit = !!(z.ziel && t && s && !fehler && !z.fertig);
    const unter = !z.von || z.abWahl ? "Abflugort antippen" : !z.ziel ? "Ziel antippen" : !t ? "Flugzeug wählen" : fehler ? GRUND[fehler] || "Geht nicht" : z.fid ? "mit deiner " + t.kurz : t.kurz + " kaufen";
    const los = el("button", { class: "pl-los" + (bereit ? "" : " aus"), onclick: () => {
      if (!bereit) { meldung(unter + "."); return; }
      planEroeffnen(s.plan);
    } },
      el("b", { text: "Linie eröffnen" }), el("small", { text: unter }),
      bereit && !z.fid ? el("span", { class: "zahl", text: geld(s.kaufpreis) }) : null);
    // Eigene freie Flugzeuge zuerst („deins“), dann alle Typen zum Kaufen.
    const eigene = L.freieFlugzeuge(p).slice();
    if (z.fid && !eigene.some((x) => x.id === z.fid)) { const x = L.flugzeugVon(p, z.fid); if (x) eigene.unshift(x); }
    const karte = (typ, fid) => {
      const tt = L.TYPEN[typ], an = z.typ === typ && (z.fid || null) === (fid || null);
      return el("button", { class: "pl-fz" + (an ? " an" : ""), "data-typ": typ, "data-fid": fid || "", onclick: () => {
        const lg = z.von && (L.landeGrund(typ, z.von) || (z.ziel && L.landeGrund(typ, z.ziel)));
        if (lg) { meldung(tt.kurz + ": " + GRUND[lg] + "."); return; }
        if (z.von && z.ziel && !z.abWahl && !L.kannStrecke(typ, z.von, z.ziel)) { meldung("Zu weit für die " + tt.kurz + "."); return; }
        planFlugzeug(typ, fid);
      } },
        el("span", { class: "pl-fz-bild" }, flugzeugBild(typ, "✈️")),
        el("span", { class: "pl-fz-text" }, el("b", {}, tt.kurz, el("span", { class: "blass", text: " · " + tt.sitze })), el("small", { class: "zahl pl-fz-unter" })));
    };
    return el("div", { class: "pl-unten" }, los,
      el("div", { class: "pl-flieger" }, eigene.map((x) => karte(x.typ, x.id)), Object.keys(L.TYPEN).map((typ) => karte(typ, null))));
  }
  // Die Zeile unter jedem Flugzeug: ohne Ziel Preis oder „deins“, mit Ziel die geschätzten Gäste (kommen nach und nach).
  function leisteBeschriften() {
    const z = ui.zielWahl;
    if (!z || !planEl) return;
    const p = ich();
    for (const k of planEl.querySelectorAll(".pl-fz")) {
      const typ = k.dataset.typ, fid = k.dataset.fid || null, tt = L.TYPEN[typ], u = k.querySelector(".pl-fz-unter");
      let text, farbe = "", aus = false;
      const lg = z.von && (L.landeGrund(typ, z.von) || (z.ziel && L.landeGrund(typ, z.ziel)));
      if (lg) { text = LANDE_KURZ[lg]; aus = true; }
      else if (z.von && z.ziel && !z.abWahl) {
        if (!L.kannStrecke(typ, z.von, z.ziel)) { text = "zu weit"; aus = true; }
        else {
          const w = kurzWert(z.von, z.ziel, typ, fid);
          if (!w) text = "…";
          else if (w.fehler) { text = "geht nicht"; aus = true; }
          else { text = spanneText([w.lo, w.hi]) + " Gäste"; farbe = URTEIL[urteilVon(w.fuellung)].farbe; }
        }
      } else if (fid) { text = "deins"; farbe = "#4ADE80"; }
      else { text = geld(tt.preis); if (p.geld < tt.preis) farbe = "#F87171"; }
      if (u.textContent !== text) u.textContent = text;
      u.style.color = farbe;
      k.classList.toggle("gesperrt", aus);
    }
  }

  function planEroeffnen(plan) {
    const z = ui.zielWahl;
    const r = L.linieAnlegen(st, P, plan);
    if (!r.ok) { meldung(GRUND[r.grund] || "Geht nicht"); return; }
    ton("linie");
    nachAktion();
    tourEreignis("linie");
    if (z.erste) {
      // Die erste Linie: zurück auf die Karte, man sieht das Flugzeug starten, dann erklärt die Tour die Karte.
      zielWahlEnde();
      if (ui.tempo === 0 && !einf.gesehen["karte"]) tempo(1);
      tourKarte(r.fid);
      return;
    }
    z.fertig = { b: plan.b, typ: plan.typ };
    z.ziel = null; z.edit = null; z.sitze = null; z.ticketpreis = null;
    if (z.fest) { z.fest = false; z.fid = null; z.typ = null; }
    else if (z.fid) { z.fid = null; z.typ = null; }
    heatCache = null; kurzSchaetzung.karte = false;
    planungZeichnen(); karteZeichnen();
  }

  // Die Streckenkarte rechts: je nach Stand Abflugort wählen, Ziel wählen, Einschätzung oder Planung mit Flugzeug.
  function planKarteInhalt(z, s) {
    const p = ich();
    if (z.abWahl || !z.von) return [
      el("small", { class: "k", text: "Planung" }),
      el("h3", { text: "Wo soll die Linie starten?" }),
      el("p", { class: "pl-text", text: "Tippe auf der Karte den Flughafen an, von dem die Linie starten soll. Am einfachsten einer, an dem du schon fliegst." }),
      z.von ? el("button", { class: "nebenknopf", text: "Bei " + name(z.von) + " bleiben", onclick: () => { z.abWahl = false; heatCache = null; planungZeichnen(); karteZeichnen(); } }) : null,
    ];
    if (z.fertig) return [
      el("small", { class: "k plus", text: "Linie eröffnet" }),
      el("h3", { text: strecke2(z.von, z.fertig.b) }),
      el("p", { class: "pl-text", text: "Deine " + L.TYPEN[z.fertig.typ].kurz + " fliegt, sobald du die Planung beendest. Du kannst gleich die nächste Linie planen." }),
      el("div", { class: "pl-luecke" }),
      el("button", { class: "hauptknopf pl-gross", text: "Weitere Linie ab " + name(z.von), onclick: () => { z.fertig = null; planungZeichnen(); } }),
      el("button", { class: "nebenknopf pl-gross", text: "Planung beenden", onclick: zielWahlEnde }),
    ];
    if (!z.ziel) {
      const t = z.typ && L.TYPEN[z.typ];
      return [
        el("small", { class: "k", text: "Ab " + name(z.von) }),
        el("h3", { text: "Wohin soll es gehen?" }),
        el("p", { class: "pl-text", text: "Tippe ein Ziel auf der Karte an. Die Karte bleibt offen, du kannst Ziele einfach nacheinander antippen. Grau geht nicht." }),
        t ? el("div", { class: "pl-legende" }, el("small", { class: "blass", text: "Die Ziele sind nach deiner " + t.kurz + " gefärbt:" }),
          ["gut", "geht", "kaum"].map((u) => el("span", {}, el("i", { style: { background: URTEIL[u].farbe } }), URTEIL[u].wort)))
          : el("small", { class: "blass", text: "Du kannst auch zuerst unten ein Flugzeug wählen. Dann färben sich die Ziele danach, wie gut sie zu ihm passen." }),
        el("div", { class: "pl-luecke" }),
        el("button", { class: "nebenknopf rz-knopf", onclick: () => zeigeReiseziele(z.von, { fid: z.fid, pa: z.paWunsch, erste: z.erste }) }, icon("🧳"), "Reiseziele ab " + name(z.von) + " ansehen"),
      ];
    }
    const km = L.entfernung(z.von, z.ziel);
    const kopf = el("div", { class: "pl-kopf" },
      el("div", {}, el("b", { text: name(z.von) + " → " + name(z.ziel) }), el("small", { class: "blass", text: km.toLocaleString("de-DE") + " km" + (s.sitze ? " · " + anzahl(s.fluege) + " Flüge am Tag" : "") }),
        el("small", { class: "blass", text: "Anderes Ziel: einfach auf der Karte antippen." })),
      s.sitze && (!s.fehler || s.fehler === "geld") ? el("span", { class: "pl-urteil", style: { "--farbe": URTEIL[urteilVon(s.fuellung)].farbe }, text: URTEIL[urteilVon(s.fuellung)].wort }) : null);
    if (!s.sitze) return [kopf, ...planEinschaetzung(z, s), gaesteBlock(s, false),
      el("small", { class: "blass", text: "Wähle unten ein Flugzeug, dann siehst du, wie voll es wird und wer bei dir mitfliegt." })];
    const fehler = s.fehler ? el("div", { class: "pl-fehler" }, el("span", { text: GRUND[s.fehler] || "Geht nicht" }),
      s.fehler === "hq" ? el("button", { class: "nebenknopf klein", onclick: () => kaufFenster("hq", planZurueck) }, icon("🏢"), "Hauptquartier") : null) : null;
    return [kopf, sitzbalken(z, s), fehler, planKacheln(z, s),
      z.edit ? planEditor(z, s) : [gaesteBlock(s, true), planSaetze(z, s), planUnterschied(s)]];
  }
  const planZurueck = () => { fensterZu(); planungZeichnen(); };

  // Ohne Flugzeug: Nachfrage, Konkurrenz und Gebühren in je einer Zeile, dazu ein Satz.
  function planEinschaetzung(z, s) {
    const r = Math.round, lo = r(s.reisende[0] / 10) * 10, hi = Math.max(lo + 10, r(s.reisende[1] / 10) * 10);
    const mitte = (s.reisende[0] + s.reisende[1]) / 2;
    const nWort = mitte < 120 ? "niedrig" : mitte < 300 ? "mittel" : "hoch";
    const top = s.rivalen[0];
    const fluege = (x) => Math.max(1, Math.round(x.fluege));
    const kWort = !top ? "keine" : top.name + (s.rivalen.length > 1 ? " +" + (s.rivalen.length - 1) : "");
    const kText = !top ? "Niemand fliegt hier direkt" : s.abgedeckt >= 0.85 ? top.name + " deckt fast alles ab" : top.name + " fliegt " + fluege(top) + "× am Tag";
    const gr = Math.max(L.STADT[z.von].k, L.STADT[z.ziel].k);
    const gText = gr === 3 ? (L.STADT[z.ziel].k === 3 ? name(z.ziel) : name(z.von)) + " ist ein Weltdrehkreuz" : gr === 2 ? (L.STADT[z.ziel].k === 2 ? name(z.ziel) : name(z.von)) + " ist ein großer Flughafen" : "zwei kleine Flughäfen";
    const kurzSatz = !top ? "Freie Strecke." + (s.gebuehren === "niedrig" ? " Die Gebühren sind niedrig." : "")
      : s.abgedeckt >= 0.85 ? top.name + " nimmt fast alle Reisenden schon mit. Für eine neue Linie bleibt wenig übrig."
      : s.abgedeckt >= 0.6 ? top.name + " fliegt schon und nimmt einen guten Teil der Reisenden mit."
      : top.name + " fliegt schon, es bleibt aber Platz für eine zweite Airline.";
    const zeile = (zeichen, klein, text) => el("div", { class: "pl-zeile" }, icon(zeichen), el("span", {}, el("small", { class: "k", text: klein }), el("b", { text })));
    return [
      zeile("👥", "Nachfrage · " + nWort, "etwa " + lo + "–" + hi + " Reisende am Tag"),
      zeile("⚔", "Konkurrenz · " + kWort, kText),
      zeile("🎟", "Gebühren · " + s.gebuehren, gText),
      el("div", { class: "pl-satz" }, kurzSatz),
    ];
  }

  // Sitzbalken: die Kabine von oben. Gold sicher, Türkis Umsteiger, hell vielleicht, leer bleibt leer.
  function sitzbalken(z, s) {
    const n = s.sitze, [lo, hi] = s.gaeste, um = Math.min(s.umsteiger[0], lo);
    const reihen = n <= 100 ? 4 : n <= 160 ? 5 : n <= 240 ? 6 : n <= 400 ? 8 : 10;
    const spalten = Math.ceil(n / reihen);
    const g = Math.max(2, Math.min(5, Math.floor(226 / spalten) - 2));
    const kabine = el("div", { class: "pl-kabine", style: { gridTemplateRows: "repeat(" + reihen + "," + g + "px)", gridAutoColumns: g + "px" } });
    const teile = [];
    for (let i = 0; i < n; i++) teile.push(el("i", { class: i < lo - um ? "sicher" : i < lo ? "um" : i < hi ? "vielleicht" : "" }));
    kabine.append(...teile);
    const preis = s.plan.ticketpreis;
    return el("div", { class: "pl-balken" },
      el("div", { class: "pl-spanne" }, el("b", { class: "zahl", text: spanneText([lo, hi]) }), el("span", { text: " von " + n + " Sitzen" })),
      el("small", { class: "blass", text: "beim Ticketpreis " + preis + " €" + (z.ticketpreis ? "" : " (Empfehlung)") }),
      el("div", { class: "pl-rumpf" }, kabine),
      s.umsteiger[1] > 0 ? el("small", { class: "pl-um" }, el("i"), "davon " + spanneText(s.umsteiger) + " Umsteiger" + (s.umHub ? " über " + name(s.umHub) : "") +
        (s.umZiele > 1 ? " aus " + s.umZiele + " deiner Linien" : "") + (s.umTop ? ", die meisten von und nach " + name(s.umTop) : "")) : null);
  }

  // Drei Kacheln: Sitze, Preis, Plätze. Antippen öffnet die Wahl darunter, die Spanne oben rechnet sofort mit.
  function planKacheln(z, s) {
    const m = s.sitzMix, preis = s.plan.ticketpreis;
    const sitzeText = m.business || m.first ? m.eco + " + " + m.business + " B" + (m.first ? " + " + m.first + " F" : "") : "Eco " + m.eco;
    const platzText = z.pa === z.pb ? "2× " + ART[z.pa] : ART[z.pa] + " · " + ART[z.pb];
    const kachel = (id, label, wert) => el("button", { class: "pl-kachel" + (z.edit === id ? " an" : ""), onclick: () => { z.edit = z.edit === id ? null : id; planungZeichnen(); } },
      el("small", { text: label }), el("b", { class: "zahl", text: wert }));
    return el("div", { class: "pl-kacheln" }, kachel("sitze", "Sitze", sitzeText), kachel("preis", "Preis", preis + " €"), kachel("plaetze", "Plätze", platzText));
  }
  function planEditor(z, s) {
    const km = L.entfernung(z.von, z.ziel), plan = s.plan;
    const fertig = el("button", { class: "hauptknopf pl-fertig", text: "Fertig", onclick: () => { z.edit = null; planungZeichnen(); } });
    if (z.edit === "preis") {
      const norm = ueblicherPreis(km), empf = planEmpfehlung(z), jetzt = plan.ticketpreis;
      const wirkung = jetzt === empf ? "Das ist die Empfehlung. Teurer heißt weniger Gäste, billiger mehr. Den Unterschied siehst du oben im Sitzbalken."
        : jetzt > empf ? "Teurer als empfohlen: weniger Gäste, jeder zahlt mehr." : "Billiger als empfohlen: mehr Gäste, jeder zahlt weniger.";
      return el("div", { class: "pl-editor" },
        el("div", { class: "pl-preis" }, preisWahl(preisWerte(km, jetzt), jetzt, (w) => { z.ticketpreis = w; wennFingerWeg(planungZeichnen); }, { ueblich: norm, empfehlung: empf }),
          el("div", { class: "gx-zwei" },
            el("button", { class: "nebenknopf gx-knopf", onclick: () => { z.ticketpreis = norm; planungZeichnen(); } }, "Üblich " + norm + " €"),
            el("button", { class: "nebenknopf gx-knopf gx-goldrand", onclick: () => { z.ticketpreis = null; planungZeichnen(); } }, "Empfehlung " + empf + " €")),
          el("small", { class: "pl-text", text: wirkung })),
        fertig);
    }
    if (z.edit === "sitze") {
      const sitze = s.sitzMix;
      const tun = (neu) => { z.sitze = neu; planungZeichnen(); };
      const b = klasseGrund("business", z.typ, km), f = klasseGrund("first", z.typ, km);
      return el("div", { class: "pl-editor" },
        kabinenKacheln(z.typ, km, sitze, () => {}),
        b && f ? el("small", { class: "pl-text", text: "Economy füllt das ganze Flugzeug. Business und First: " + b + "." }) : null,
        sitzZaehler("business", z.typ, km, sitze, tun),
        sitzZaehler("first", z.typ, km, sitze, tun),
        !b || !f ? el("small", { class: "blass", text: "Economy bekommt den Rest. Business holt Geschäftsreisende und Genießer, kostet aber Platz." }) : null,
        el("button", { class: "nebenknopf gx-knopf an-knopf", onclick: () => analyseFenster(plan, { zurueck: planZurueck, setzen: (x) => { z.sitze = { ...x }; } }) }, icon("📋"), "Kabinenanalyse"),
        fertig);
    }
    // Plätze an beiden Enden. An der Homebase steht jedes Flugzeug an einem eigenen Gate des Flugsteigs.
    const p = ich(), alt = z.fid && L.flugzeugVon(p, z.fid);
    const zurueckAlt = (ort, art) => (alt && alt.linie && ((alt.linie.a === ort && alt.linie.pa === art) || (alt.linie.b === ort && alt.linie.pb === art)) ? 1 : 0);
    const ende = (seite, ort) => {
      const kopf = el("small", { class: "pl-ort" }, el("b", { text: name(ort) }), " · " + (ort === p.basis ? "Homebase" : KLASSE[L.STADT[ort].k]));
      if (ort === p.basis) {
        const frei = L.frei(st, ort, "gate", P) + zurueckAlt(ort, "gate");
        return el("div", { class: "pl-ende" }, kopf, frei ? el("span", { class: "gx-eigen" }, icon("🛫"), "Dein Flugsteig · " + frei + (frei === 1 ? " Gate frei" : " Gates frei"))
          : el("button", { class: "nebenknopf gx-knopf", onclick: () => kaufFenster("gate", planZurueck) }, icon("🛫"), "Voll: Gate anbauen"));
      }
      return el("div", { class: "pl-ende" }, kopf, el("div", { class: "segment pl-seg" }, L.ARTEN.map((art) => {
        const frei = L.frei(st, ort, art, P) + zurueckAlt(ort, art);
        return el("button", { class: z[seite] === art ? "an" : "", disabled: !frei, onclick: () => { z[seite] = art; if (seite === "pa") z.paWunsch = art; planungZeichnen(); } },
          ART[art], el("small", { text: frei ? frei + " frei · " + geld(L.miete(st, ort, art, P)) + " am Tag" : "voll" }));
      })));
    };
    const vz = L.vorfeldZeit(z.typ);
    return el("div", { class: "pl-editor" }, ende("pa", z.von), ende("pb", z.ziel),
      el("small", { class: "pl-text", text: anzahl(s.fluege) + " Flüge am Tag. " + (vz ? "Auf dem Vorfeld dauert jeder Halt " + Math.round(vz * 60) + " Min länger. Gates kosten mehr, die Gäste zahlen dort etwas mehr." : "Bei diesem Flugzeug kostet das Vorfeld keine Zeit.") }),
      fertig);
  }

  // Wer reist hier, und bei wem fliegt jede Art lieber? Ohne Flugzeug nur die Anteile.
  function gaesteBlock(s, mitTendenz) {
    const alle = L.summe(s.mix);
    if (!(alle > 0)) return null;
    const teile = L.GAESTE.map((g) => ({ g, p: s.mix[g] / alle })).filter((x) => x.p >= 0.005).sort((x, y) => y.p - x.p);
    const tend = (g) => {
      const t = s.tendenz && s.tendenz[g];
      if (!t) return null;
      if (!s.rivalen.length) return el("b", { class: "plus", text: "alle bei dir" });
      return t.stufe === "du" ? el("b", { class: "plus", text: "eher bei dir" }) : t.stufe === "gleich" ? el("b", { style: { color: "#FACC15" }, text: "geteilt" }) : el("b", { class: "minus", text: "eher " + t.name });
    };
    return el("div", { class: "pl-gaeste" },
      el("small", { class: "k", text: mitTendenz ? "Wer hier reist · bei wem" : "Wer hier reist" }),
      el("div", { class: "gaeste-balken" }, teile.map((x) => el("i", { style: { width: (x.p * 100).toFixed(1) + "%", background: L.GAST[x.g].farbe } }))),
      teile.map((x) => el("div", { class: "pl-gast" }, el("i", { style: { background: L.GAST[x.g].farbe } }), el("span", { text: L.GAST[x.g].name }),
        el("small", { class: "blass zahl", text: Math.round(x.p * 100) + " %" }), el("span", { class: "pl-luecke" }), mitTendenz ? tend(x.g) : null)));
  }
  // Höchstens zwei kurze Sätze: wie voll es wird, und warum.
  const UNTERSCHIED = {
    preis: { was: "Ticketpreis", zeichen: "💶", rivale: (r) => "weil " + r + " günstiger ist", du: () => "weil du günstiger bist" },
    business: { was: "Business-Kabine", zeichen: "💺", rivale: (r) => "weil " + r + " eine Business-Kabine hat", du: () => "weil nur du eine Business-Kabine hast" },
    service: { was: "Service an Bord", zeichen: "🍽", rivale: (r) => "weil " + r + " an Bord mehr bietet", du: () => "weil du an Bord mehr bietest" },
    sterne: { was: "Ruf", zeichen: "⭐", rivale: (r) => "weil " + r + " den besseren Ruf hat", du: () => "weil du den besseren Ruf hast" },
    drehkreuz: { was: "Drehkreuz", zeichen: "🛰", rivale: (r) => "weil " + r + " hier ein Drehkreuz hat", du: () => "weil du hier ein Drehkreuz hast" },
    gate: { was: "Gate statt Vorfeld", zeichen: "🚪", rivale: (r) => "weil " + r + " am Gate abfertigt", du: () => "weil du am Gate abfertigst" },
  };
  function planSaetze(z, s) {
    const t = L.TYPEN[z.typ], dein = "deine " + t.kurz, sp = spanneText(s.gaeste), top = s.rivalen[0];
    const u = urteilVon(s.fuellung);
    let s1;
    if (!top) s1 = u === "gut" ? "Niemand fliegt hier, " + dein + " wird fast immer voll." : "Niemand fliegt hier. Wir erwarten " + sp + " Gäste für " + dein + ".";
    else if (s.abgedeckt >= 0.85) s1 = top.name + " deckt die Nachfrage fast ganz ab, für " + dein + " bleiben " + sp + " Gäste.";
    else s1 = top.name + " fliegt hier bereits, " + (u === "kaum" ? "für " + dein + " bleiben " + sp + " Gäste." : "trotzdem erwarten wir " + sp + " Gäste für " + dein + ".");
    let s2 = "";
    const preis = s.plan.ticketpreis, empf = planEmpfehlung(z);
    const voll = s.gaeste[1] >= s.sitze;
    if (preis >= empf * 1.12) s2 = "Dein Preis liegt über der Empfehlung, darum kommen weniger Gäste.";
    else if (preis <= empf * 0.88) s2 = voll ? "Billiger bringt hier nichts mehr: Die Maschine ist schon voll." : "Der niedrige Preis bringt mehr Gäste, jeder zahlt aber weniger.";
    else if (u === "kaum" && s.abgedeckt < 0.85) s2 = "Für " + s.sitze + " Sitze gibt es hier zu wenige Reisende. Eine kleinere Maschine passt besser.";
    else if (s.unterschied) {
      const d = s.unterschied, U = UNTERSCHIED[d.was];
      s2 = (d.wer === "du" ? L.GAST[d.gast].name + " fliegen lieber mit dir, " + U.du() : L.GAST[d.gast].name + " fliegen lieber mit " + d.name + ", " + U.rivale(d.name)) + ".";
    } else if (voll) s2 = "Es gibt mehr Reisende als Sitze. Ein größeres Flugzeug könnte mehr mitnehmen.";
    else if (s.gebuehren === "niedrig") s2 = "Die niedrigen Gebühren der kleinen Flughäfen lassen dir viel vom Ticketpreis.";
    return el("div", { class: "pl-saetze" }, el("span", { text: s1 }), s2 ? el("span", { class: "blass", text: s2 }) : null);
  }
  // Der eine wichtigste Unterschied zum Rivalen, mit Vorteil du oder Vorteil Rivale.
  function planUnterschied(s) {
    const top = s.rivalen[0];
    const box = (zeichen, kopf, was, vorteil, eigen, fuer) => el("div", { class: "pl-unterschied" }, icon(zeichen),
      el("span", {}, el("small", { class: "k", text: kopf }), el("b", {}, was, vorteil ? el("span", { class: "pl-vorteil" + (eigen ? " du" : ""), text: vorteil }) : null), el("small", { class: "blass", text: fuer })));
    if (!top) return box("🎯", "Kein Rivale auf der Strecke", "Alle Reisenden", "für dich", true, "Niemand macht dir hier die Gäste streitig.");
    const r = s.unterschied ? s.rivalen.find((x) => x.aid === s.unterschied.aid) || top : top;
    const kopf = r.name + " · " + Math.max(1, Math.round(r.fluege)) + "× am Tag";
    if (!s.unterschied) return box("⚔", kopf, "Kein großer Unterschied", null, false, "Die Gäste teilen sich etwa gleich auf.");
    const d = s.unterschied, U = UNTERSCHIED[d.was];
    const groesste = L.GAESTE.slice().sort((x, y) => s.mix[y] - s.mix[x])[0] === d.gast;
    return box(U.zeichen, kopf, U.was, d.wer === "du" ? "Vorteil du" : "Vorteil " + d.name, d.wer === "du", "zählt für " + L.GAST[d.gast].name + (groesste ? ", die größte Gruppe hier" : ""));
  }

  // ---------- Reiseziele eines Flughafens (Florian, 2026-11-30) ----------
  // "Eine separate Pop-up-Seite pro Flughafen, wo steht: 300 Personen Typ X wollen nach Rom, 150 Business-Leute nach
  // Frankfurt." Links die vier Arten von Gästen, rechts alle Ziele, die meisten Reisenden zuerst. Die Zahlen gelten je
  // Richtung (hin wie zurück). Keine Bewertung: Ob sich eine Linie lohnt, leitet man selbst her.
  function zeigeReiseziele(stadt, opt) {
    opt = opt || {};
    const alt = ui.rz && ui.rz.stadt === stadt ? ui.rz : null;
    ui.rz = { stadt, typ: alt ? alt.typ : "alle", frei: alt ? alt.frei : false, fid: opt.fid || null, pa: opt.pa || null, erste: !!opt.erste };
    reisezieleZeichnen();
    hinweis("reiseziele", "So findest du eine gute Linie: Wo wollen viele hin, und wer fliegt dort schon? Links wählst du eine Art von Gästen. Tippe ein Ziel an, um die Linie zu planen.", imFenster(".rz-liste .rz-zeile"), { imFenster: true, seite: "links" });
  }
  function reisezieleZeichnen() {
    const z = ui.rz, p = ich(), stadt = z.stadt;
    const analyst = (p.assistenten && p.assistenten.analyst) || 0;
    const alle = L.reiseziele(st, P, stadt);
    const wert = (r, t) => (t === "alle" ? r.summe : r.gaeste[t]);
    // Geschätzte Zahlen stehen gerundet da: Ohne guten Analysten weiß man es nicht auf den Kopf genau.
    const zahl = (x, r) => (r.geschaetzt && analyst < 2 ? Math.round(x / 10) * 10 : Math.round(x));
    const zeilen = alle.filter((r) => !z.frei || !r.flieger.length).sort((x, y) => wert(y, z.typ) - wert(x, z.typ));
    const max = Math.max(1, ...zeilen.map((r) => wert(r, z.typ)));
    const neu = (aendern) => { aendern(); reisezieleZeichnen(); const l = fensterEl && fensterEl.querySelector(".rz-liste"); if (l) l.scrollTop = 0; };
    const arten = ["alle", ...L.GAESTE].map((t) => {
      const bestes = alle.slice().sort((x, y) => wert(y, t) - wert(x, t))[0];
      return el("button", { class: "rz-art" + (z.typ === t ? " an" : ""), onclick: () => neu(() => { z.typ = t; }) },
        el("i", { style: { background: t === "alle" ? "linear-gradient(180deg," + L.GAESTE.map((g) => L.GAST[g].farbe).join(",") + ")" : L.GAST[t].farbe } }),
        el("span", {}, el("b", { text: t === "alle" ? "Alle Gäste" : L.GAST[t].name }), el("small", { text: bestes ? "am liebsten " + name(bestes.id) : "" })));
    });
    const zeile = (r) => {
      const m = z.fid ? L.zielMoeglich(st, P, stadt, r.id, z.fid) : r.grund ? { grund: r.grund, typ: r.typ, stadt: r.grundStadt } : null;
      const teile = (z.typ === "alle" ? L.GAESTE : [z.typ]).map((g) => {
        const anteil = r.gaeste[g] / max;
        return el("i", { style: { width: (anteil * 100).toFixed(1) + "%", background: L.GAST[g].farbe }, text: anteil > 0.13 ? String(zahl(r.gaeste[g], r)) : "" });
      });
      let wer;
      if (m) wer = el("span", { class: "rz-wer nicht", text: NICHT[m.grund] || "geht nicht" });
      else if (!r.flieger.length) wer = el("span", { class: "rz-wer frei" }, el("i"), "frei");
      else {
        const f = r.flieger[0], sitze = r.flieger.reduce((x, y) => x + y.sitze, 0);
        wer = el("span", { class: "rz-wer" }, punktEl(airlineVon(f.aid).farbe),
          el("span", { class: "rz-wer-name", text: (f.aid === P ? "Du" : airlineVon(f.aid).name) + (r.flieger.length > 1 ? " +" + (r.flieger.length - 1) : "") }),
          el("small", { text: sitze.toLocaleString("de-DE") + " Sitze" }));
      }
      return el("button", { class: "rz-zeile" + (m ? " grau" : ""), onclick: () => {
        if (m) { meldung(nichtText(m, stadt, r.id, z.fid)); return; }
        const o = { fid: z.fid, pa: z.pa, erste: z.erste, zurueck: () => { fensterZu(); zeigeReiseziele(stadt, { fid: z.fid, pa: z.pa, erste: z.erste }); } };
        fensterZu();
        // Läuft die Planung schon ab diesem Flughafen, bleibt das gewählte Flugzeug.
        if (ui.zielWahl && ui.zielWahl.von === stadt && !ui.zielWahl.abWahl) { planZiel(r.id); return; }
        if (ui.zielWahl) zielWahlEnde();
        zielGewaehlt(stadt, r.id, o);
      } },
        el("span", { class: "rz-ziel" }, el("b", { text: name(r.id) }), el("small", { text: r.km.toLocaleString("de-DE") + " km" })),
        el("span", { class: "rz-balken" }, teile),
        el("b", { class: "rz-zahl zahl", text: (r.geschaetzt && analyst < 2 ? "~" : "") + zahl(wert(r, z.typ), r).toLocaleString("de-DE") }),
        wer);
    };
    const genau = analyst >= 2 ? "deine Analyse-Abteilung schätzt" : analyst ? "deine Analyse-Abteilung schätzt grob" : "grob geschätzt, die Analyse-Abteilung schätzt genauer";
    fenster("reiseziele", name(stadt) + ": Wer reist von und nach wo?", "Reisende am Tag je Richtung, hin wie zurück · " + genau, [
      el("div", { class: "rz" },
        el("div", { class: "rz-arten" }, arten,
          el("button", { class: "rz-filter" + (z.frei ? " an" : ""), onclick: () => neu(() => { z.frei = !z.frei; }) }, el("i"), "Nur freie Ziele")),
        el("div", { class: "rz-rechts" },
          el("div", { class: "rz-kopf" }, el("span", { text: z.typ === "alle" ? "Ziel" : "Ziel · nur " + L.GAST[z.typ].name }), el("span", { text: "Wer fliegt schon?" })),
          el("div", { class: "rz-liste" }, zeilen.length ? zeilen.map(zeile) : el("div", { class: "blass", text: "Kein Ziel ohne Flug. Hier fliegt überall schon jemand." })))),
    ], { klasse: "fenster-reiseziele" });
  }

  // ---------- Linie anlegen: ein einziges Fenster ----------
  // Neu mit dem Homebase-System (Florian, 2026-11-30): Flugzeug, Sitzverteilung und Ticketpreis stellt man selbst ein.
  // Rechts empfiehlt das Team einen Tarif für die gewählte Konfiguration.
  const paarVon = (x) => [x.a, x.b].sort().join("|");
  const istLang = (km) => km >= 3000;
  const stufeVon = (id) => { const a = ich().abteilungen; return a && a[id] != null ? a[id] : id === "eco" ? 1 : 0; };
  // Platz je Sitz wie im Rechenkern (dessen sitzPlan ist nicht nach außen gegeben): ein Business-Sitz braucht
  // 2,5 Economy-Plätze, auf der Langstrecke 4, ein First-Sitz 6,5.
  function ecoSitze(typ, km, business, first) { return Math.floor(L.TYPEN[typ].sitze - business * (istLang(km) ? 4 : 2.5) - first * 6.5); }
  function sitzGrenzen(typ, km) {
    const g = L.kabineGrenzen(typ), n = L.TYPEN[typ].sitze;
    return { business: g.business > 0 && stufeVon("business") > 0 ? Math.floor(n * g.business / (istLang(km) ? 4 : 2.5)) : 0,
      first: g.first > 0 && istLang(km) && stufeVon("first") > 0 ? Math.floor(n * g.first / 6.5) : 0 };
  }
  // Warum gibt es eine Klasse hier nicht? Der Grund steht direkt an der Stelle.
  function klasseGrund(klasse, typ, km) {
    const g = L.kabineGrenzen(typ);
    if (!stufeVon(klasse)) return "erst im Hauptquartier bauen";
    if (!(g[klasse] > 0)) return "passt nicht in die " + L.TYPEN[typ].kurz;
    if (klasse === "first" && !istLang(km)) return "erst ab 3.000 km";
    return null;
  }
  const KLASSEN_NAME = { eco: "Economy", business: "Business", first: "First" };
  function klassenBild(klasse, stufe) { return bildEl("klasse-" + klasse + "-" + Math.max(1, stufe), KLASSEN_NAME[klasse][0]); }
  // Die drei Klassen als kleine Karten: Kabinenbild, Zahl der Sitze, Sitzkomfort.
  function kabinenReihe(typ, km, sitze) {
    const kl = L.klassen(st, P);
    return el("div", { class: "kab-reihe" }, ["eco", "business", "first"].map((k) => {
      const n = Math.round(sitze[k] || 0), grund = k === "eco" ? null : klasseGrund(k, typ, km);
      return el("div", { class: "kab-karte" + (n ? "" : " leer") },
        el("span", { class: "kab-bild" }, klassenBild(k, kl[k].stufe)),
        el("span", { class: "kab-text" }, el("b", { text: KLASSEN_NAME[k] + " · " + n + (n === 1 ? " Sitz" : " Sitze") }),
          el("small", { text: grund ? grund : "Stufe " + kl[k].stufe + ": " + kl[k].text })));
    }));
  }
  function sitzZaehler(klasse, typ, km, sitze, tun) {
    const jetzt = { business: Math.round(sitze.business || 0), first: Math.round(sitze.first || 0) };
    const max = sitzGrenzen(typ, km)[klasse], schritt = klasse === "first" ? 1 : 2;
    const setze = (x) => { const s = { ...jetzt, [klasse]: Math.max(0, Math.min(max, x)) }; tun({ eco: Math.max(0, ecoSitze(typ, km, s.business, s.first)), business: s.business, first: s.first }); };
    if (klasseGrund(klasse, typ, km)) return null;
    return el("div", { class: "kl-zeile" }, el("span", { text: KLASSEN_NAME[klasse] }),
        el("div", { class: "segment zaehler" },
          el("button", { text: "−", disabled: jetzt[klasse] <= 0 ? "" : null, onclick: () => setze(jetzt[klasse] - schritt) }),
          el("b", { text: jetzt[klasse] + (jetzt[klasse] === 1 ? " Sitz" : " Sitze") }),
          el("button", { text: "+", disabled: jetzt[klasse] >= max ? "" : null, onclick: () => setze(jetzt[klasse] + schritt) })));
  }
  // Der übliche Preis für diese Strecke mit den eigenen Economy-Sitzen. Bessere Sitze erlauben einen höheren Preis.
  const ueblicherPreis = (km) => Math.round(L.ticket(km) * (1 + L.klassen(st, P).eco.preiswirkung));
  function preisWerte(km, jetzt) {
    const w = L.ticketpreisWerte(ueblicherPreis(km));
    if (jetzt && !w.includes(jetzt)) { w.push(jetzt); w.sort((x, y) => x - y); }
    return w;
  }
  const genauigkeit = () => "± " + Math.round(L.REGELN.schaetzFehler[stufeVon("analyse")] * 100) + " %";
  // Kabinenanalyse: beauftragen, warten (Dauer aus dem Rechenkern), dann Sitzmix übernehmen.
  // opt.fid: die Linie fliegt schon. opt.setzen(rat, feld): bei einer neuen Linie in den Plan schreiben. opt.neu: neu zeichnen.
  function analyseBlock(plan, opt) {
    const p = ich(), stufe = stufeVon("analyse"), tag = L.tagVon(st);
    if (!stufe) return el("div", { class: "an-block" },
      el("small", { class: "blass mini", text: "Ohne Analyse-Abteilung schätzt du grob (" + genauigkeit() + "). Sie untersucht eine Strecke und empfiehlt die Sitzverteilung." }),
      el("button", { class: "nebenknopf klein", text: "Analyse-Abteilung ansehen", onclick: () => kaufFenster("analyse", opt.zurueck) }));
    const jobs = Object.entries(p.analysen || {}).filter(([, j]) => paarVon(j.plan) === paarVon(plan) && j.plan.typ === plan.typ && (!j.plan.fid || j.plan.fid === (opt.fid || plan.fid)))
      .sort((x, y) => y[0] - x[0]);
    const dauer = stufe === 3 ? 1 : 2;
    const starten = () => {
      const auftrag = { a: plan.a, b: plan.b, pa: plan.pa, pb: plan.pb, typ: plan.typ };
      if (opt.fid || plan.fid) auftrag.fid = opt.fid || plan.fid;
      if (plan.ticketpreis) auftrag.ticketpreis = plan.ticketpreis;
      if (plan.sitze) auftrag.sitze = { ...plan.sitze };
      const id = L.analyseStarten(st, P, auftrag);
      if (!id) { meldung("Die Analyse geht erst, wenn die Linie so möglich ist: genug Geld und freie Plätze."); return; }
      ton("kauf"); speichern(); opt.neu();
      meldung("Analyse beauftragt. Das Ergebnis kommt an Tag " + p.analysen[id].fertig + ".");
    };
    const knopf = (text) => el("button", { class: "nebenknopf klein an-start", text, onclick: starten });
    if (!jobs.length) return el("div", { class: "an-block" }, el("div", { class: "k", text: "Kabinenanalyse" }),
      el("small", { class: "blass mini", text: "Dein Team empfiehlt die Sitzverteilung zum aktuell empfohlenen Ticketpreis. Dauert " + dauer + (dauer === 1 ? " Tag." : " Tage.") }),
      knopf("Kabine untersuchen lassen"));
    const [id, job] = jobs[0];
    const rat = L.analyseErgebnis(st, P, +id);
    if (!rat) { const noch = job.fertig - tag; return el("div", { class: "an-block" }, el("div", { class: "k", text: "Kabinenanalyse läuft" }),
      el("small", { class: "mini", text: "Ergebnis an Tag " + job.fertig + (noch > 0 ? ", noch " + noch + (noch === 1 ? " Tag." : " Tage.") : ".") })); }
    job.gemeldet = true;
    const mix = rat.sitze.eco + " Economy" + (rat.sitze.business ? " · " + rat.sitze.business + " Business" : "") + (rat.sitze.first ? " · " + rat.sitze.first + " First" : "");
    const uebernehmen = () => {
      if (opt.fid) {
        if (!L.empfehlungUebernehmen(st, P, +id, opt.fid, "sitze")) { meldung("Lass diese Kabine erneut untersuchen."); return; }
        nachAktion();
      } else opt.setzen(rat.sitze);
      ton("kauf");
      opt.neu();
      meldung("Kabine übernommen: " + mix + ".");
    };
    return el("div", { class: "an-block fertig" },
      el("div", { class: "k", text: "Kabinenanalyse · Stufe " + stufe }),
      el("div", { class: "vk-zeile" }, el("span", { text: "Sitzmix" }), el("b", { text: mix })),
      el("button", { class: "hauptknopf klein", text: "Sitzmix übernehmen", onclick: uebernehmen }),
      el("button", { class: "an-neu", text: "Neu untersuchen lassen", onclick: starten }));
  }
  // Eine Spanne in einer Einheit: "+4 bis +12 Tsd" statt "+4.383 bis +12 Tsd".
  function geldSpanne(x, y) {
    const gross = Math.max(Math.abs(x), Math.abs(y));
    if (gross < 1e4) return geld(x, true) + " bis " + geld(y, true);
    const [teiler, einheit, stellen] = gross >= 1e6 ? [1e6, " Mio", 1] : [1e3, " Tsd", 0];
    const zahl = (v) => { const r = v / teiler; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toLocaleString("de-DE", { maximumFractionDigits: stellen }); };
    return zahl(x) + " bis " + zahl(y) + einheit;
  }
  // Wer reist auf dieser Strecke? Ein Balken mit den vier Arten von Gästen (Florian, 2026-11-30), darunter die Namen.
  // So sieht man vor der Preiswahl, ob hier Sparfüchse oder zahlende Gäste unterwegs sind.
  function gaesteBalken(mix, titel, hinweis) {
    const alle = L.summe(mix);
    if (!(alle > 0)) return null;
    const teile = L.GAESTE.map((g) => ({ g, p: mix[g] / alle })).filter((x) => x.p >= 0.005);
    return el("div", { class: "gaeste" },
      el("small", { class: "blass", text: titel }),
      el("div", { class: "gaeste-balken" }, teile.map((x) => el("i", { style: { width: (x.p * 100).toFixed(1) + "%", background: L.GAST[x.g].farbe } }))),
      el("div", { class: "gaeste-namen" }, teile.map((x) => el("span", {}, el("i", { style: { background: L.GAST[x.g].farbe } }), L.GAST[x.g].name + " " + Math.round(x.p * 100) + " %"))),
      hinweis ? el("small", { class: "blass mini", text: hinweis }) : null);
  }
  // ---------- Bausteine der großen Fenster (Florian, 2026-12-01: "klein und fummelig") ----------
  // Ticketpreis: große − und +, darunter eine Bahn mit Marken für "üblich" (grau) und die Empfehlung (gold).
  // Ändert den Wert an Ort und Stelle, ohne das Fenster neu zu bauen (sonst verwirft das iPhone den Tipp).
  function preisWahl(werte, jetzt, setzen, marken) {
    marken = marken || {};
    let i = 0;
    werte.forEach((w, j) => { if (Math.abs(w - jetzt) < Math.abs(werte[i] - jetzt)) i = j; });
    const lo = werte[0], hi = werte[werte.length - 1];
    const anteil = (w) => Math.max(0, Math.min(1, (w - lo) / (hi - lo || 1)));
    const zahl = el("b", { class: "gx-preis zahl" });
    const knopf = el("i", { class: "gx-bahn-knopf" }), fuell = el("b", { class: "gx-bahn-fuell" });
    const marke = (w, klasse) => (w ? el("i", { class: "gx-marke " + klasse, style: { left: anteil(w) * 100 + "%" } }) : null);
    const bahn = el("div", { class: "gx-bahn" }, fuell, marke(marken.ueblich, "grau"), marke(marken.empfehlung, "gold"), knopf);
    const setz = (j, melden) => {
      i = Math.max(0, Math.min(werte.length - 1, j));
      const a = anteil(werte[i]) * 100 + "%";
      knopf.style.left = a; fuell.style.width = a;
      zahl.textContent = werte[i] + " €";
      if (melden) setzen(werte[i]);
    };
    const ausPunkt = (e) => {
      const r = bahn.getBoundingClientRect(), w = lo + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (hi - lo);
      let best = 0; werte.forEach((x, j) => { if (Math.abs(x - w) < Math.abs(werte[best] - w)) best = j; });
      if (best !== i) setz(best, true);
    };
    let zieht = false;
    bahn.addEventListener("pointerdown", (e) => { zieht = true; try { bahn.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } ausPunkt(e); });
    bahn.addEventListener("pointermove", (e) => { if (zieht) ausPunkt(e); });
    bahn.addEventListener("pointerup", () => { zieht = false; });
    bahn.addEventListener("pointercancel", () => { zieht = false; });
    setz(i, false);
    return el("div", { class: "gx-preiswahl" },
      el("div", { class: "gx-preiszeile" },
        el("button", { class: "gx-pm", text: "−", "aria-label": "Billiger", onclick: () => setz(i - 1, true) }), zahl,
        el("button", { class: "gx-pm", text: "+", "aria-label": "Teurer", onclick: () => setz(i + 1, true) })),
      bahn);
  }
  // Die drei Klassen als große Kacheln mit Bild und Sitzzahl. Antippen öffnet das Einteilen der Sitze.
  function kabinenKacheln(typ, km, sitze, oeffnen) {
    const kl = L.klassen(st, P);
    const gruende = ["business", "first"].map((k) => klasseGrund(k, typ, km));
    const tippen = (k, grund) => () => {
      if (grund) { meldung(KLASSEN_NAME[k] + ": " + grund + "."); return; }
      if (gruende[0] && gruende[1]) { meldung("Economy füllt das ganze Flugzeug. Business und First: " + gruende[0] + "."); return; }
      oeffnen();
    };
    return el("div", { class: "gx-kabine" }, ["eco", "business", "first"].map((k) => {
      const n = Math.round(sitze[k] || 0), grund = k === "eco" ? null : klasseGrund(k, typ, km);
      return el("button", { class: "gx-klasse" + (n ? " an" : "") + (grund ? " gesperrt" : ""), onclick: tippen(k, grund) },
        el("span", { class: "gx-klasse-bild" }, klassenBild(k, kl[k].stufe)),
        el("b", { class: "zahl", text: String(n) }), el("small", { text: KLASSEN_NAME[k] }));
    }));
  }
  function kabinenHinweis(typ, km) {
    const b = klasseGrund("business", typ, km), f = klasseGrund("first", typ, km);
    return el("small", { class: "blass gx-klein", text: b && f ? "Business und First: " + b + "." : "Antippen teilt die Sitze ein." });
  }
  // Sitze einteilen: kleines Fenster mit den Kacheln und den Zählern für Business und First.
  function sitzFenster(typ, km, sitze, tun, fertig) {
    fenster("sitze", "Sitze einteilen", L.TYPEN[typ].kurz + " · " + km.toLocaleString("de-DE") + " km · Economy bekommt den Rest", [
      kabinenReihe(typ, km, sitze),
      sitzZaehler("business", typ, km, sitze, tun),
      sitzZaehler("first", typ, km, sitze, tun),
      el("button", { class: "hauptknopf", text: "Fertig", onclick: fertig }),
    ], { klasse: "fenster-klein", zu: fertig });
  }
  // Kabinenanalyse in einem eigenen kleinen Fenster (vorher als Kasten unten in der Tafel).
  function analyseFenster(plan, opt) {
    const neu = () => analyseFenster(plan, opt);
    fenster("analyse-strecke", "Kabinenanalyse", strecke2(plan.a, plan.b), [
      analyseBlock(plan, { fid: opt.fid, setzen: opt.setzen, neu, zurueck: () => analyseFenster(plan, opt) }),
    ], { klasse: "fenster-klein", zurueck: opt.zurueck, zu: opt.zurueck });
  }
  const anzahl = (x) => (Math.round(x * 10) / 10).toLocaleString("de-DE");

  // ---------- Eine Linie (große Tafel über den ganzen Bildschirm) ----------
  // Oben Name und Gewinn, darunter drei Felder (Gäste, Preis, Kabine und Plätze), unten die Knöpfe. Kein Scrollen.
  function zeigeLinie(fid) {
    const p = ich(), f = L.flugzeugVon(p, fid);
    if (!f) return tafelZu();
    if (!f.linie) return zeigeFlotte();
    ui.fid = fid; ui.stadt = null;
    const l = f.linie, e = L.rechnung(st).linien[fid] || {};
    const km = L.entfernung(l.a, l.b);
    const plan = { a: l.a, b: l.b, pa: l.pa, pb: l.pb, typ: f.typ, fid };
    const sitze = L.sitzeVon(p, f);
    const norm = ueblicherPreis(km), preisJetzt = l.ticketpreis || norm;
    const empfehlung = L.ticketpreisEmpfehlung(st, P, plan);
    let wartet = false;
    const preisSetzen = (w) => {
      L.linienPreisSetzen(st, P, fid, w);
      if (wartet) return;
      wartet = true;
      requestAnimationFrame(() => { wartet = false; heatCache = null; hudAktualisieren(); speichern(); });
    };
    const quote = e.auslastung || 0;
    const gewinn = f.verlauf && f.verlauf.length ? f.verlauf[f.verlauf.length - 1] : null;
    const markt = L.wettbewerbsbericht(st, f);
    const karte = L.assistenzHinweis(st);
    const andere = p.flotte.filter((x) => x.id !== fid && x.linie && paarVon(x.linie) === paarVon(l));
    const rivalen = (L.rechnung(st).angebote[paarVon(l)] || []).filter((x) => x.aid !== P);
    const w = L.wartung(st, P, fid);
    const wText = !w ? null : w.inWartungBis ? "In der Wartung" : "Wartung in " + Math.max(1, Math.ceil(w.faelligInTagen)) + (Math.ceil(w.faelligInTagen) <= 1 ? " Tag" : " Tagen");
    const herkunft = e.umsteiger >= 10 && L.umHerkunft(e.umVon, 2);

    const gaeste = el("div", { class: "gx-karte" },
      el("div", { class: "k" }, icon("🧳"), "Gäste"),
      el("div", { class: "gx-gross" }, el("b", { class: "zahl", text: Math.round(quote * 100) + " %" }), el("span", { class: "blass", text: "besetzt" })),
      el("div", { class: "auslastung" }, el("i", { style: { width: Math.round(Math.min(1, quote) * 100) + "%", background: quote > 0.9 ? "#4ADE80" : quote > 0.6 ? "#FACC15" : "#F87171" } })),
      el("div", { class: "gx-zeile" }, Math.round(e.gaeste || 0) + " Gäste am Tag"),
      e.umsteiger >= 10 ? el("div", { class: "gx-zeile blass" }, icon("🔁"), Math.round(e.umsteiger) + " steigen um" + (herkunft ? ", vor allem " + herkunft : "")) : null,
      markt ? el("div", { class: "gx-zeile gelb" }, icon("⚔"), airlineVon(markt.aid).name + " seit Tag " + markt.tag + ": " + Math.round(markt.vorher.quote * 100) + " → " + Math.round(markt.nachher.quote * 100) + " % besetzt") : null,
      L.einstiegeAuf(st, l.a, l.b).map((x) => el("div", { class: "gx-zeile gelb" }, icon("⚠"), airlineVon(x.aid).name + " will ab Tag " + x.ab + " auch hier fliegen.")),
      el("div", { class: "gx-luft" }),
      gaesteBalken(e.pax || L.grundNachfrage(st, l.a, l.b, L.tagVon(st)), "Wer hier reist"));

    const preis = el("div", { class: "gx-karte gx-preiskarte li-preis" },
      el("div", { class: "k" }, icon("💶"), "Ticketpreis Economy"),
      preisWahl(preisWerte(km, preisJetzt), preisJetzt, preisSetzen, { ueblich: norm, empfehlung }),
      el("div", { class: "gx-legende" }, el("span", { class: "blass", text: "üblich " + norm + " €" }), el("span", { class: "gx-gold", text: "Empfehlung " + empfehlung + " €" })),
      el("div", { class: "gx-luft" }),
      el("button", { class: "hauptknopf gx-knopf pw-empf", onclick: () => { L.linienPreisSetzen(st, P, fid, empfehlung); nachAktion(); zeigeLinie(fid); } },
        icon("📋"), "Empfehlung übernehmen · " + empfehlung + " €"),
      el("small", { class: "blass gx-klein gx-mitte", text: "Geschätzt " + genauigkeit() + ". Teurer vertreibt zuerst Sparfüchse und Familien." }));

    const platzZeile = (s, seite) => {
      const jetzt = l[seite];
      if (s === p.basis) return el("div", { class: "gx-platz" }, el("b", { class: "gx-ort", text: name(s) }), el("span", { class: "gx-eigen" }, icon("🛫"), "Dein Flugsteig · ohne Miete"));
      return el("div", { class: "gx-platz" }, el("b", { class: "gx-ort", text: name(s) }),
        el("div", { class: "segment gx-seg" }, L.ARTEN.map((art) => {
          const an = jetzt === art, geht = an || L.frei(st, s, art, P) > 0;
          return el("button", { class: an ? "an" : "", disabled: !geht, onclick: () => { if (!an && L.platzWechseln(st, P, fid, s, art)) { ton("kauf"); nachAktion(); zeigeLinie(fid); } } },
            ART[art], el("small", { text: geht ? geld(L.miete(st, s, art, P)) + " am Tag" : "voll" }));
        })));
    };
    const sitzeSetzen = (s) => { if (L.sitzaufteilungSetzen(st, P, fid, s)) { nachAktion(); sitzFenster(f.typ, km, L.sitzeVon(p, f), sitzeSetzen, sitzeFertig); } else meldung("So passt die Kabine nicht."); };
    const sitzeFertig = () => { fensterZu(); zeigeLinie(fid); };
    const kabine = el("div", { class: "gx-karte" },
      el("div", { class: "k" }, icon("💺"), "Kabine"),
      kabinenKacheln(f.typ, km, sitze, () => sitzFenster(f.typ, km, sitze, sitzeSetzen, sitzeFertig)),
      kabinenHinweis(f.typ, km),
      el("div", { class: "k gx-abstand" }, icon("🚪"), "Plätze"),
      platzZeile(l.a, "pa"), platzZeile(l.b, "pb"));

    const zurueckHier = () => { fensterZu(); zeigeLinie(fid); };
    grossTafel("linie", fid, [
      el("span", { class: "gx-kopfbild" }, flugzeugBild(f.typ, "✈️")),
      el("h2", {}, strecke2(l.a, l.b), el("small", { text: L.TYPEN[f.typ].kurz + " · " + km.toLocaleString("de-DE") + " km · " + anzahl(e.fluege || 0) + " Flüge am Tag" })),
      el("div", { class: "gx-gewinn" }, el("small", { class: "blass", text: "Gewinn gestern" }),
        el("b", { class: "zahl", style: { color: gewinn == null ? null : farbeGewinn(gewinn) }, text: gewinn == null ? "noch offen" : geld(gewinn, true) })),
      kurve((f.verlauf || []).slice(-14), 90, 34, null, { null: true }),
    ],
      el("div", { class: "gx-spalten" }, gaeste, preis, kabine),
      el("div", { class: "gx-fuss" },
        wText ? el("span", { class: "gx-info blass" }, icon("🏗"), wText) : null,
        el("button", { class: "nebenknopf gx-knopf an-knopf", onclick: () => analyseFenster(plan, { fid, zurueck: zurueckHier }) }, icon("📋"), "Analyse"),
        rivalen.length ? el("button", { class: "nebenknopf gx-knopf", onclick: () => vergleichFenster(fid) }, icon("⚔"), "Vergleich") : null,
        karte && karte.fid === fid ? el("button", { class: "nebenknopf gx-knopf team-knopf", onclick: () => assistenzFenster(karte) }, "Team-Vorschlag") : null,
        andere.length ? andere.map((x) => el("button", { class: "nebenknopf gx-knopf", text: "Auch hier: " + L.TYPEN[x.typ].kurz, onclick: () => zeigeLinie(x.id) })) : null,
        el("span", { class: "gx-luft" }),
        el("button", { class: "nebenknopf gx-knopf", onclick: () => linieFenster({ a: l.a, b: l.b }) }, icon("✈"), "Noch ein Flugzeug"),
        el("button", { class: "nebenknopf gx-knopf", onclick: () => tauschFenster(fid) }, icon("🔀"), "Tauschen"),
        sicherKnopf("Einstellen", () => { L.linieEinstellen(st, P, fid); nachAktion(); zeigeFlotte(); meldung("Linie eingestellt. Die Plätze sind frei, das Flugzeug wartet in der Flotte."); }, "nebenknopf gx-knopf gx-weg")));
  }

  // Das Flugzeug dieser Linie gegen ein größeres (oder kleineres) tauschen. Das alte wird angerechnet.
  function tauschFenster(fid) {
    const p = ich(), f = L.flugzeugVon(p, fid);
    if (!f || !f.linie) return;
    const l = f.linie, jetzt = (L.rechnung(st).linien[fid] || {}).gewinn || 0, alt = L.TYPEN[f.typ];
    const zeilen = Object.keys(L.TYPEN).filter((t) => t !== f.typ).map((t) => ({ t, v: L.tauschVorschau(st, P, fid, t) }))
      .filter((x) => x.v.grund !== "reichweite").sort((x, y) => L.TYPEN[x.t].sitze - L.TYPEN[y.t].sitze);
    const zeile = ({ t, v }) => {
      const T = L.TYPEN[t], geht = !v.grund, mehr = (v.gewinn || 0) - jetzt;
      const sperre = v.grund === "gross" || v.grund === "welt";
      return el("button", { class: "wahl" + (geht && mehr > 0 ? " gut" : ""), disabled: !geht, onclick: () => {
        const r = L.flugzeugTauschen(st, P, fid, t);
        if (r.ok) { ton("kauf"); fensterZu(); nachAktion(); zeigeLinie(fid); meldung(strecke2Text(l) + " fliegt jetzt mit der " + T.kurz + "."); }
      } },
        el("span", { class: "ic" }, flugzeugBild(t, "✈️")),
        el("span", { class: "mitte" }, el("b", { text: T.name + " · " + T.sitze + " Sitze" }),
          el("span", { text: sperre ? GRUND[v.grund] : (T.sitze > alt.sitze ? "größer" : "kleiner") + " · " + (v.preis >= 0 ? "kostet " + geld(v.preis) : "bringt " + geld(-v.preis)) + (v.grund === "geld" ? " · zu wenig Geld" : "") })),
        sperre ? null : el("span", { class: "wert", style: { color: farbeGewinn(v.gewinn) }, text: geld(v.gewinn, true) },
          el("small", { text: (mehr >= 0 ? "+" : "−") + geld(Math.abs(mehr)) + " am Tag" })));
    };
    fenster("tausch", "Flugzeug tauschen", strecke2Text(l) + " · jetzt " + alt.name + " mit " + geld(jetzt, true) + " am Tag", [
      el("div", { class: "blass mini", text: "Dein " + alt.kurz + " wird für " + geld(L.verkaufWert(f)) + " angerechnet. Linie, Plätze und Preis bleiben. Rechts steht, was die Linie dann am Tag bringt." }),
      el("div", { class: "tausch-liste" }, zeilen.map(zeile)),
    ]);
  }
  const strecke2Text = (l) => name(l.a) + "–" + name(l.b);

  // Zwei gleiche Linien direkt nebeneinander (du und der stärkste Rivale).
  function vergleichFenster(fid) {
    const p = ich(), f = L.flugzeugVon(p, fid), l = f.linie, rg = L.rechnung(st);
    const ich2 = rg.linien[fid];
    const rivalen = (rg.angebote[[l.a, l.b].sort().join("|")] || []).filter((x) => x.aid !== P).sort((x, y) => y.gaeste - x.gaeste);
    const r = rivalen[0];
    const ra = airlineVon(r.aid), rf = L.flugzeugVon(ra, r.fid);
    const gesamt = ich2.gaeste + rivalen.reduce((x, y) => x + y.gaeste, 0) || 1;
    const zeile = (links, titel, rechts, besser) => el("div", { class: "vg-zeile" },
      el("div", { class: "vg-l" }, besser === -1 ? el("span", { class: "vor", text: "besser" }) : null, links), el("div", { class: "vg-m", text: titel }),
      el("div", { class: "vg-r" }, rechts, besser === 1 ? el("span", { class: "vor", text: "besser" }) : null));
    const q1 = L.profil(p).sterne, q2 = L.profil(ra).sterne;
    const pa1 = l.a === r.a ? l.pa : l.pb, pb1 = l.a === r.a ? l.pb : l.pa;
    const rl = rf.linie;
    const gw = (x) => (x === "gate" ? 1 : 0);
    const teil1 = Math.round(ich2.gaeste / gesamt * 100);
    fenster("vergleich", strecke2(l.a, l.b), rivalen.length + 1 + " Airlines fliegen diese Strecke. Die Gäste wählen.", [
      el("div", { class: "vg-kopf" }, el("div", { class: "vg-l" }, chipAirline(P)), el("div", { class: "vg-m" }), el("div", { class: "vg-r" }, chipAirline(r.aid))),
      zeile(Math.round(ich2.preis) + " €", "Preis", Math.round(r.preis) + " €", ich2.preis < r.preis * 0.98 ? -1 : r.preis < ich2.preis * 0.98 ? 1 : 0),
      zeile(q1 + " von 5", "Qualität", q2 + " von 5", q1 > q2 ? -1 : q2 > q1 ? 1 : 0),
      zeile(ART[pa1], "Platz in " + name(rl.a), ART[rl.pa], gw(pa1) > gw(rl.pa) ? -1 : gw(rl.pa) > gw(pa1) ? 1 : 0),
      zeile(ART[pb1], "Platz in " + name(rl.b), ART[rl.pb], gw(pb1) > gw(rl.pb) ? -1 : gw(rl.pb) > gw(pb1) ? 1 : 0),
      zeile(L.TYPEN[f.typ].kurz, "Flugzeug", L.TYPEN[rf.typ].kurz, 0),
      el("div", { class: "spaltentitel", text: "So teilen sich die Gäste auf" }),
      el("div", { class: "anteil-balken" }, el("i", { style: { width: teil1 + "%", background: p.farbe } }, teil1 + " %"), el("i", { style: { width: 100 - teil1 + "%", background: "rgba(160,200,230,.25)" } }, 100 - teil1 + " %")),
      el("div", { class: "hinweis", text: ich2.preis > r.preis * 1.1 ? "Du bist teurer. Mit einem niedrigeren Preis holst du mehr Gäste." : gw(pa1) + gw(pb1) < gw(rl.pa) + gw(rl.pb) ? "Der Rivale steht am Gate und wirkt besser. Ein Gate holt dir Gäste zurück." : ich2.auslastung > 0.95 ? "Du bist voll. Ein Preis höher bringt mehr Geld pro Gast." : "Gleichauf. Preis, Gate und Qualität entscheiden." }),
    ], { klasse: "fenster-klein" });
    hinweis("vergleich", "Die Gäste wählen nach Preis, Qualität und Platz. Hier siehst du, wer wo besser ist, und unten, wie sich die Gäste aufteilen.", imFenster(".anteil-balken"), { imFenster: true });
  }

  // ---------- Flotte ----------
  // Gleiche Strecke: mehrere eigene Flugzeuge zwischen denselben zwei Städten, z. B. nach einer Übernahme.
  // Sie teilen sich die Gäste der Strecke (Florian, 2026-11-30: "gleiche Strecken filtern können").
  const streckeSchluessel = (l) => [l.a, l.b].sort().join("|");
  function gleicheStrecken(p) {
    const g = {};
    for (const f of p.flotte) if (f.linie) (g[streckeSchluessel(f.linie)] = g[streckeSchluessel(f.linie)] || []).push(f);
    return Object.values(g).filter((x) => x.length > 1);
  }
  function preissteuerungFenster() {
    const a = ich(), ps = a.preissteuerung, aktiv = !!ps?.aktiv;
    const maerkte = Object.entries(L.rechnung(st).angebote).filter(([, es]) =>
      es.some(e => e.aid === P) && es.some(e => e.aid !== P));
    const aktualisieren = () => { speichern(); zeigeFlotte(); preissteuerungFenster(); };
    fenster("preissteuerung", "Automatische Flugpreise", "Analysegenauigkeit " + genauigkeit(), [
      el("small", { class: "blass", text: "Dein Team prüft jede Linie wöchentlich. Du siehst hier jede automatische Änderung." }),
      el("button", { class: "hauptknopf", text: aktiv ? "Preissteuerung ausschalten" : "Preissteuerung aktivieren",
        onclick: () => { L.preissteuerungSetzen(st, P, !aktiv); aktualisieren(); } }),
      aktiv && maerkte.length ? el("div", { class: "spaltentitel", text: "Strecken mit Konkurrenz" }) : null,
      aktiv && maerkte.length ? el("small", { class: "blass", text: "Wähle je Strecke eine Regel. Bis dahin gilt dein Preis. Ertragsorientiert senkt das Team nur bei freien Sitzen, zusätzlichen Gästen und höherem Gewinn." }) : null,
      aktiv ? maerkte.map(([markt, es]) => el("div", { class: "an-block" },
        el("b", { text: strecke2(es[0].a, es[0].b) }),
        el("div", { class: "segment" }, [["halten", "Preis halten"], ["ertrag", "Ertragsorientiert"]].map(([regel, text]) =>
          el("button", { class: ps.regeln[markt] === regel ? "an" : "", "aria-pressed": String(ps.regeln[markt] === regel),
            text, onclick: () => { L.preisregelSetzen(st, P, markt, regel); aktualisieren(); } }))))) : null,
      (st.assistenzVerlauf || []).filter(e => e.text.startsWith("Preissteuerung · ")).slice().reverse().map(e =>
        el("div", { class: "an-block" }, el("b", { text: "Änderungen an Tag " + e.tag }), el("small", { text: e.text.slice("Preissteuerung · ".length) }))),
    ], { klasse: "fenster-klein" });
  }
  function zeigeFlotte(nurGleiche) {
    const p = ich(), rg = L.rechnung(st);
    // Der Filter bleibt an, solange die Flotte offen ist (auch wenn die Uhr sie neu baut).
    if (nurGleiche !== undefined) ui.nurGleiche = !!nurGleiche;
    else if (ui.tafel !== "flotte") ui.nurGleiche = false;
    ui.stadt = null; ui.fid = null;
    const gewinn = (f) => (rg.linien[f.id] || {}).gewinn || 0;
    const gruppen = gleicheStrecken(p);
    if (!gruppen.length) ui.nurGleiche = false;
    const liste = p.flotte.slice().sort((x, y) => (!!y.linie - !!x.linie) || gewinn(y) - gewinn(x));
    const summe = p.flotte.reduce((s, f) => s + gewinn(f), 0);
    // In einer Strecken-Gruppe steht die Strecke schon oben, die Zeile nennt dann das Flugzeug.
    const zeile = (f, inGruppe) => {
      const e = rg.linien[f.id];
      if (!f.linie) return el("div", { class: "fz-zeile frei" }, el("span", { class: "fz-bild" }, flugzeugBild(f.typ, "✈️")),
        el("span", { class: "mitte" }, el("b", { text: L.TYPEN[f.typ].kurz }), el("span", { class: "blass", text: "Steht frei, keine Linie" })),
        el("span", { class: "fz-knoepfe" }, el("button", { class: "nebenknopf klein", text: "Linie geben", onclick: () => zielWahlStarten(null, f.id) }),
          sicherKnopf("Verkaufen · " + geld(L.verkaufWert(f)), () => { L.flugzeugVerkaufen(st, P, f.id); ton("kauf"); nachAktion(); zeigeFlotte(); }, "nebenknopf klein warnknopf")));
      const w = L.wartung(st, P, f.id);
      const hw = w && w.inWartungBis ? "In der Wartung" : e && e.auslastung < 0.45 ? "Halb leer" : e && e.gewinn < 0 ? "Verlust" : e && e.auslastung > 0.97 ? "Immer voll" : null;
      return el("button", { class: "fz-zeile", onclick: () => zeigeLinie(f.id) }, el("span", { class: "fz-bild" }, flugzeugBild(f.typ, "✈️")),
        el("span", { class: "mitte" }, el("b", { text: inGruppe ? L.TYPEN[f.typ].name : strecke2(f.linie.a, f.linie.b) }),
          el("span", { class: "blass" }, (inGruppe ? "" : L.TYPEN[f.typ].kurz + " · ") + ART[f.linie.pa] + " / " + ART[f.linie.pb], hw ? el("span", { class: "fz-hw", text: " · " + hw }) : null)),
        el("span", { class: "wert zahl", style: { color: farbeGewinn(e ? e.gewinn : 0) }, text: geld(e ? e.gewinn : 0, true) }));
    };
    let inhalt;
    if (ui.nurGleiche) {
      // Je Strecke ein Block: oben die Strecke mit Zahl der Flugzeuge, zusammen besetzt und Gewinn; schwächste Strecken zuerst.
      const bloecke = gruppen.map((fs) => {
        // Besetzt: nach Plätzen gewichtet, ein großes Flugzeug zählt mehr.
        const kap = fs.reduce((s, f) => s + ((rg.linien[f.id] || {}).kap || 0), 0);
        const besetzt = fs.reduce((s, f) => s + ((rg.linien[f.id] || {}).kap || 0) * ((rg.linien[f.id] || {}).auslastung || 0), 0);
        const quote = kap > 0 ? besetzt / kap : 0;
        return { fs: fs.sort((x, y) => gewinn(y) - gewinn(x)), quote, gewinn: fs.reduce((s, f) => s + gewinn(f), 0) };
      }).sort((x, y) => x.quote - y.quote);
      inhalt = [
        el("small", { class: "blass", text: "Mehrere Flugzeuge auf einer Strecke teilen sich die Gäste. Halb leer? Gib einem eine andere Linie." }),
        bloecke.map((b) => el("div", { class: "gs-block" },
          el("div", { class: "gs-kopf" },
            el("span", { class: "mitte" }, el("b", { text: strecke2(b.fs[0].linie.a, b.fs[0].linie.b) }),
              el("span", {}, el("span", { class: "blass", text: b.fs.length + " Flugzeuge · " }),
                el("span", { class: "gs-quote", style: { color: b.quote > 0.9 ? "#4ADE80" : b.quote > 0.6 ? "#FACC15" : "#F87171" }, text: Math.round(b.quote * 100) + " % besetzt" }))),
            el("span", { class: "wert zahl", style: { color: farbeGewinn(b.gewinn) }, text: geld(b.gewinn, true) })),
          b.fs.map((f) => zeile(f, true)))),
      ];
    } else inhalt = liste.map((f) => zeile(f));
    tafel("flotte", "Deine Flotte", p.flotte.length + " von " + flotteMaxText(L.flottenGrenze(st, P).max) + " Flugzeugen · zusammen " + geld(summe, true) + " am Tag",
      el("button", { class: "hauptknopf", onclick: () => neueLinie() }, "+ Neue Linie"),
      p.flotte.length >= L.flottenGrenze(st, P).max ? el("button", { class: "nebenknopf", text: "🏢 Flotte voll: Hauptquartier ausbauen", onclick: () => kaufFenster("hq") }) : null,
      L.preissteuerungFrei(p) ? el("button", { class: "nebenknopf", text: "Automatische Flugpreise · " + (p.preissteuerung?.aktiv ? "Ein" : "Aus"), onclick: preissteuerungFenster })
        : el("small", { class: "blass mini", text: "Automatische Flugpreise ab Zentrale und " + L.PREISSTEUERUNG_AB + " Flugzeugen" }),
      gruppen.length ? el("button", { class: "rz-filter gs-filter" + (ui.nurGleiche ? " an" : ""), onclick: () => zeigeFlotte(!ui.nurGleiche) },
        el("i"), "Gleiche Strecken · " + gruppen.length) : null,
      liste.length ? null : el("div", { class: "hinweis", text: "Noch kein Flugzeug. Lege eine Linie an, das Flugzeug kaufst du dabei gleich mit." }),
      inhalt);
  }

  // ---------- Ausbau-Versteigerung ----------
  // Offen, mit 5 Sekunden. Die Uhr steht, bis man "Los" drückt (Florian, 2026-11-29).
  let auk = null;
  function auktionPruefen() {
    if (!st.auktion || ui.fenster === "auktion") return;
    if (!st.auktion.spieler) { L.auktionAuto(st); return; }
    fensterZu(); tafelZu();
    auk = { tempo: ui.tempo || 1, phase: "bereit", ende: 0, naechsteKi: 0 };
    tempo(0);
    ton("entscheidung");
    auktionZeichnen();
  }
  function auktionZeichnen() {
    const A = st.auktion;
    const p = ich();
    if (!A) return;
    const k = L.STADT[A.stadt].k;
    const naechstes = A.fuehrer ? A.stand + A.schritt : A.stand;
    const wert = L.REGELN.auktionWert[k];
    const analyst = (p.assistenten && p.assistenten.analyst) || 0;
    const fuehrer = A.fuehrer ? airlineVon(A.fuehrer) : null;
    const sek = auk.phase === "laeuft" ? Math.max(0, Math.ceil((auk.ende - performance.now()) / 1000)) : 5;
    const inhalt = [
      el("div", { class: "ag-oben" },
        el("div", { class: "ag-bild" }, draufsicht(A.stadt).svg),
        el("div", { class: "ag-info" },
          el("div", { class: "k", text: "Wer bietet mit" }),
          el("div", { class: "chips" }, A.teilnehmer.map((aid) => chipAirline(aid))),
          el("div", { class: "hinweis", text: (analyst ? "Analyst: " : "Grob geschätzt: ") + "Bis etwa " + geld(wert * (analyst ? 1 : 1)) + " lohnt sich das Gate für dich. Danach zahlst du drauf." }))),
      el("div", { class: "ag-stand" },
        el("div", {}, el("small", { class: "blass", text: "Höchstes Gebot" }), el("b", { class: "gross zahl", text: A.fuehrer ? geld(A.stand) : "noch keins" }),
          el("div", {}, fuehrer ? chipAirline(A.fuehrer) : el("small", { class: "blass", text: "Startpreis " + geld(A.stand) }))),
        auk.phase === "laeuft" ? el("div", { class: "ag-uhr" + (sek <= 2 ? " knapp" : "") }, el("b", { text: String(sek) }), el("small", { text: "Sekunden" })) : null),
    ];
    if (auk.phase === "bereit") inhalt.push(
      el("div", { class: "blass", text: "Die Uhr steht. Schau dir alles in Ruhe an. Sobald du „Los“ drückst, laufen die Sekunden. Jedes neue Gebot startet die 5 Sekunden neu." }),
      el("div", { class: "knopfreihe" },
        el("button", { class: "nebenknopf", text: "Nicht mitbieten", onclick: () => { const r = L.auktionAuto(st); auktionFertig(r); } }),
        el("button", { class: "hauptknopf", text: "Los", onclick: () => { auk.phase = "laeuft"; auk.ende = performance.now() + 5000; auk.naechsteKi = performance.now() + 1200 + Math.random() * 1500; auktionZeichnen(); } })));
    else if (auk.phase === "laeuft") inhalt.push(
      el("div", { class: "knopfreihe" },
        el("button", { class: "hauptknopf", disabled: A.fuehrer === P || p.geld < naechstes, onclick: () => {
          if (L.auktionBieten(st)) { ton("gebot"); auk.ende = performance.now() + 5000; auk.naechsteKi = performance.now() + 900 + Math.random() * 2200; auktionZeichnen(); }
        } }, A.fuehrer === P ? "Du führst" : p.geld < naechstes ? "Zu wenig Geld" : "Bieten · " + geld(naechstes))));
    const ohneLinie = !ich().flotte.some((f) => f.linie && (f.linie.a === A.stadt || f.linie.b === A.stadt));
    fenster("auktion", L.STADT[A.stadt].name + " baut aus", "War " + L.REGELN.ausbauTage + " Tage voll. Neu: 1 Gate und 2 Stellplätze. Das Gate wird versteigert." + (ohneLinie ? " Gewinnst du, stellst du gleich eine neue Linie darauf." : ""), inhalt, { klasse: "fenster-auktion", ohneZu: true });
    if (auk.phase === "bereit") hinweis("auktion", "Deine erste Versteigerung. Wer am meisten bietet, bekommt das neue Gate. Biete nicht mehr, als hier steht, sonst zahlst du drauf.", imFenster(".ag-info .hinweis"), { imFenster: true });
  }
  // Läuft im Bildtakt: Sekunden zählen, Rivalen bieten nach kurzer Zeit.
  function auktionTakt(jetzt) {
    if (!auk || auk.phase !== "laeuft" || !st.auktion) return;
    if (jetzt >= auk.naechsteKi) {
      if (L.auktionKi(st)) { ton("gebot"); auk.ende = jetzt + 5000; }
      auk.naechsteKi = jetzt + 1300 + Math.random() * 2500;
      wennFingerWeg(auktionZeichnen);
      return;
    }
    if (jetzt >= auk.ende) { const r = L.auktionEnde(st); auktionFertig(r); return; }
    const u = fensterEl && fensterEl.querySelector(".ag-uhr b");
    const sek = String(Math.max(0, Math.ceil((auk.ende - jetzt) / 1000)));
    if (u && u.textContent !== sek) { u.textContent = sek; u.parentNode.classList.toggle("knapp", +sek <= 2); }
  }
  function auktionFertig(r) {
    const t = auk ? auk.tempo : 1;
    auk = null;
    if (!r || !r.sieger) { fensterZu(); tempo(t); meldung("Niemand hat geboten. Das Gate ist frei zu mieten."); return; }
    if (r.sieger !== P) { ton("verloren"); fensterZu(); tempo(t); meldung(airlineVon(r.sieger).name + " ersteigert das Gate in " + name(r.stadt) + " für " + geld(r.preis) + "."); nachAktion(); return; }
    // Gewonnen: Das Gate muss gleich genutzt werden (Florian).
    ton("sieg");
    const p = ich();
    const hier = p.flotte.filter((f) => f.linie && ((f.linie.a === r.stadt && f.linie.pa === "vorfeld") || (f.linie.b === r.stadt && f.linie.pb === "vorfeld")));
    fenster("auktion", "Das Gate in " + name(r.stadt) + " gehört dir", "Für " + geld(r.preis) + ". Stell gleich eine Linie darauf, sonst ist es morgen wieder frei.", [
      hier.length ? el("div", { class: "k", text: "Eine Linie vom Vorfeld ans Gate holen" }) : null,
      hier.map((f) => el("button", { class: "wahl", onclick: () => { L.platzWechseln(st, P, f.id, r.stadt, "gate"); ton("kauf"); fensterZu(); tempo(t); nachAktion(); zeigeLinie(f.id); } },
        el("span", { class: "mitte" }, el("b", { text: strecke2(f.linie.a, f.linie.b) }), el("span", { text: L.TYPEN[f.typ].kurz + " · steht hier auf dem Vorfeld" })), el("span", { class: "wert", text: "Ans Gate" }))),
      el("button", { class: "hauptknopf", onclick: () => { fensterZu(); tempo(t); zielWahlStarten(r.stadt, null, { pa: "gate" }); } }, "+ Neue Linie ab " + name(r.stadt)),
    ], { klasse: "fenster-klein", ohneZu: false, zu: () => { fensterZu(); tempo(t); } });
  }

  // ---------- Börse ----------
  // Jede Airline ist eine Aktiengesellschaft. Kaufen in frei wählbarer Menge, ab 51 % übernommen (Florian, 2026-11-29).
  const MENGEN = [];
  for (let x = 0.25; x <= 20.0001; x += 0.25) MENGEN.push(Math.round(x * 100) / 100);
  function zeigeBoerse(wahl) {
    const p = ich();
    // Die Börse öffnet mit dem ersten Drehkreuz. Wer pleite ist, darf trotzdem eigene Anteile verkaufen.
    if (!L.boerseOffen(st, P)) {
      fenster("boerse", "Börse", "Noch geschlossen", [
        el("div", { class: "hinweis", text: "Für die Börse brauchst du die Finanzabteilung in deinem Hauptquartier. Die gibt es ab " + L.REGELN.finanzenAbFlotte + " Flugzeugen" + (p.flotte.length < L.REGELN.finanzenAbFlotte ? ", du hast " + p.flotte.length + "." : ".") + " Mit ihr kaufst du Anteile anderer Airlines und verkaufst eigene. Übernahmen gehen ab Finanzen Stufe 3." }),
        el("button", { class: "hauptknopf", text: "Finanzabteilung ansehen", onclick: () => kaufFenster("finanzen", () => zeigeBoerse()) }),
      ], { klasse: "fenster-klein" });
      return;
    }
    ui.boerse = ui.boerse || { wahl: null, menge: 5, sort: "wert" };
    if (wahl) ui.boerse.wahl = wahl;
    // Sortieren nach Marktwert (alle Anteile zusammen), nach dem Kurs der letzten 30 Tage oder nach dem eigenen Anteil (Florian, 2026-11-30).
    const marktwert = (aid) => L.kurs(st, aid) * 100;
    const ordnung = { wert: (aid) => marktwert(aid), trend: (aid) => L.kursTrend(st, aid, 30), anteil: (aid) => L.anteil(st, P, aid) * 1e12 + marktwert(aid) }[ui.boerse.sort] || marktwert;
    const liste = st.reihenfolge.filter((aid) => !st.airlines[aid].weg).sort((x, y) => (y === P) - (x === P) || ordnung(y) - ordnung(x));
    if (!ui.boerse.wahl || st.airlines[ui.boerse.wahl].weg) ui.boerse.wahl = liste.find((x) => x !== P) || P;
    const sortWahl = el("div", { class: "segment klein bo-sort" }, [["wert", "Marktwert"], ["trend", "30 Tage"], ["anteil", "Dein Anteil"]].map(([id, t]) =>
      el("button", { class: ui.boerse.sort === id ? "an" : "", text: t, onclick: () => { ui.boerse.sort = id; zeigeBoerse(); } })));
    const links = el("div", { class: "bo-liste" }, sortWahl, liste.map((aid) => {
      const a = airlineVon(aid), tr = L.kursTrend(st, aid, 30);
      const meins = L.anteil(st, P, aid);
      return el("button", { class: "bo-zeile" + (ui.boerse.wahl === aid ? " an" : ""), onclick: () => zeigeBoerse(aid) },
        punktEl(a.farbe), el("span", { class: "bo-name" }, el("b", { text: aid === P ? "Deine Aktie" : a.name }),
          el("small", { class: meins && aid !== P ? "gold" : "blass", text: geld(marktwert(aid)) + (meins && aid !== P ? " · du: " + pz(meins) : "") })),
        kurve(st.aktien[aid].verlauf.slice(-30), 46, 18),
        el("span", { class: "bo-trend zahl " + (tr >= 0 ? "plus" : "minus"), text: (tr >= 0 ? "+" : "−") + pz(Math.abs(tr)).replace(" %", " %") }));
    }));
    fenster("boerse", "Börse", "Unter dem Namen der Marktwert. Kurve und Zahl: Kurs der letzten 30 Tage.", [el("div", { class: "bo-spalten" }, links, boerseDetail(ui.boerse.wahl))], { klasse: "fenster-gross" });
    tourBoerse();
  }
  // Wem gehört die Airline? Ein Balken mit allen Anteilseignern.
  function besitzBalken(ziel) {
    const h = st.aktien[ziel].halter;
    const teile = Object.entries(h).sort((x, y) => (y[0] === ziel) - (x[0] === ziel) || (y[0] === P) - (x[0] === P) || (x[0] === "boerse") - (y[0] === "boerse") || y[1] - x[1]);
    return el("div", { class: "besitz" },
      el("div", { class: "besitz-balken" }, teile.map(([w, pct]) => el("i", { style: { width: pct + "%", background: w === "boerse" ? "rgba(160,200,230,.22)" : airlineVon(w).farbe }, title: w }))),
      el("div", { class: "besitz-legende" }, teile.slice(0, 5).map(([w, pct]) => el("span", {}, el("i", { style: { background: w === "boerse" ? "rgba(160,200,230,.4)" : airlineVon(w).farbe } }),
        (w === "boerse" ? "Börse" : w === P ? "Du" : airlineVon(w).name) + " " + pz(pct)))));
  }
  function boerseDetail(ziel) {
    const p = ich(), a = airlineVon(ziel), A = st.aktien[ziel];
    const eigen = ziel === P;
    const mein = L.anteil(st, P, ziel);
    const kaufbar = L.aktienKaufbar(st, P, ziel);
    const menge = ui.boerse.menge;
    const tr = L.kursTrend(st, ziel, 30);
    const preisEl = el("b", { class: "zahl" }), danachEl = el("small", { class: "blass" }), kaufK = el("button", { class: "hauptknopf" }), verkK = el("button", { class: "nebenknopf" });
    // Größter fremder Halter (für die Warnung bei der eigenen Aktie)
    const fremd = Object.entries(A.halter).filter(([w]) => w !== ziel && w !== "boerse").sort((x, y) => y[1] - x[1]);
    const auffrischen = () => {
      const m = ui.boerse.menge;
      const km = Math.min(m, kaufbar), vm = Math.min(m, mein);
      // Reicht die Börse nicht, geht der Rest als Angebot an die anderen Aktionäre: Sie geben nur mit Aufschlag ab.
      const kk = km > 0 ? L.kaufKosten(st, P, ziel, km) : { kosten: 0, teile: [] };
      const kostenEcht = kk.kosten;
      const angebot = kk.teile.map((t) => pz(t.pct) + " von " + (t.wer === ziel && !eigen ? "der Airline selbst" : airlineVon(t.wer).name) + " (+" + Math.round(t.aufschlag * 100) + " %)").join(", ");
      preisEl.textContent = geld(L.kurs(st, ziel));
      textSetzen(danachEl, (eigen ? "Danach hättest du " + pz(Math.min(100, mein + km)) + " (kaufen) oder " + pz(Math.max(0, mein - vm)) + " (verkaufen)." : "Danach hättest du " + pz(mein + km) + ".")
        + (angebot ? " Angebot an Aktionäre, mit Aufschlag: " + angebot + "." : eigen ? "" : " Große Käufe machen jeden Anteil etwas teurer."));
      textSetzen(kaufK, km <= 0 ? "Nichts zu kaufen" : p.geld < kostenEcht ? "Zu wenig Geld · " + geld(kostenEcht) : (eigen ? pz(km) + " zurückkaufen · " : pz(km) + (angebot ? " mit Angebot kaufen · " : " kaufen · ")) + geld(kostenEcht));
      kaufK.disabled = km <= 0 || p.geld < kostenEcht;
      // Vor einer Übernahme: was sie kostet, was man übernimmt und wie lange die Eingliederung dauert.
      const ueb = !eigen && km > 0 && mein + km >= L.REGELN.mehrheit ? L.uebernahmeVorschau(st, P, ziel, km) : null;
      const zeile = (t, w) => el("div", { class: "vk-zeile" }, el("span", { text: t }), el("b", { class: "zahl", text: w }));
      const finanzen = stufeVon("finanzen");
      uebEl.replaceChildren(...(!ueb ? [] : [
        el("div", { class: "k", text: "Mit diesem Kauf übernimmst du " + a.name }),
        zeile("Kaufpreis der Anteile", geld(kostenEcht - (kk.integration || 0))),
        zeile("Übernommene Schulden", geld(a.kredit || 0)),
        zeile("Kosten der Eingliederung", geld(kk.integration || ueb.integration || 0)),
        zeile("Dauer der Eingliederung", ueb.integrationTage + " Tage"),
        zeile("Dein Anteil an deiner Airline danach", pz(ueb.eigenerAnteil)),
        el("small", { class: "blass mini", text: a.name + " fliegt unter deinem Namen weiter: Flugzeuge, Linien und Plätze gehören dann dir. Die übrigen Aktionäre bekommen dafür Anteile an deiner Airline. Während der Eingliederung geht keine weitere Übernahme." }),
        finanzen < 3 ? el("div", { class: "hinweis", text: "Übernahmen gehen erst mit Finanzen Stufe 3. Du hast Stufe " + finanzen + "." }) : null,
        ueb.gesperrtBis ? el("div", { class: "hinweis", text: "Du gliederst gerade eine Airline ein, bis Tag " + ueb.gesperrtBis + "." }) : null,
      ].filter(Boolean)));
      uebEl.hidden = !ueb;
      if (ueb && (finanzen < 3 || ueb.gesperrtBis)) { kaufK.disabled = true; textSetzen(kaufK, finanzen < 3 ? "Übernahme ab Finanzen Stufe 3" : "Eingliederung läuft noch"); }
      textSetzen(verkK, vm <= 0 ? "Nichts zu verkaufen" : "Verkaufen · +" + geld(L.verkaufErloes(st, ziel, vm)));
      verkK.disabled = vm <= 0;
      kaufK.onclick = () => { const r = L.aktienKaufen(st, P, ziel, km); if (!r.ok) meldung(r.grund === "finanzen" ? "Dafür reicht deine Finanzabteilung noch nicht." : "Das geht gerade nicht."); if (r.ok) { ton("kauf"); nachAktion(); if (!eigen && a.weg) { uebernahmeFenster(ziel); return; } zeigeBoerse(ziel); } };
      verkK.onclick = () => { const r = L.aktienVerkaufen(st, P, ziel, vm); if (r.ok) { ton("kauf"); nachAktion(); zeigeBoerse(ziel); } };
    };
    const uebEl = el("div", { class: "ueb-karte", hidden: true });
    const reglerEl = regler(MENGEN, menge, (m) => { ui.boerse.menge = m; auffrischen(); }, (m) => pz(m));
    const fehlt = Math.max(0, L.REGELN.mehrheit - mein);
    const teile = [
      el("div", { class: "bo-kopf" }, punktEl(a.farbe), el("b", { class: "bo-titel", text: eigen ? "Deine Aktie: " + a.name : a.name }),
        el("small", { class: "blass", text: eigen ? "Solange du mehr als die Hälfte hast, gehört sie dir." : a.flotte.length + " Flugzeuge · Homebase " + name(a.basis) + " · Marktwert " + geld(L.kurs(st, ziel) * 100) })),
      a.kernprofil ? el("div", { class: "bo-plan" },
        el("b", {text:"Kernnetz"}),
        el("span", {text:new Set(a.flotte.filter(f=>f.linie).map(f=>L.paar(f.linie.a,f.linie.b))).size+" von "+a.streckenLimit+" Strecken · "+a.gates+" Heimatgates"}),
        el("span", {text:"Sonderausschüttungen bisher "+geld(a.ausgeschuettet || 0)})) : null,
      eigen ? null : el("div", { class: "bo-plan" }, el("b", { text: L.charakter(a).name }), el("span", { text: L.kiPlanText(st, ziel) })),
      el("div", { class: "bo-chart" }, kurve(A.verlauf.slice(-30), 300, 58, null, { flaeche: true, dick: 2 }),
        el("div", { class: "bo-chart-zahlen" }, el("small", { class: "blass", text: "Preis für 1,00 %" }), preisEl,
          el("small", { class: tr >= 0 ? "plus" : "minus", text: "30 Tage " + (tr >= 0 ? "+" : "−") + pz(Math.abs(tr)) }))),
      el("div", { class: "k", text: "Wem gehört " + a.name + "?" }), besitzBalken(ziel),
    ];
    if (eigen) {
      const g = fremd[0];
      if (g && g[1] >= 30) teile.push(el("div", { class: "warnung-box", text: "⚠️ " + airlineVon(g[0]).name + " hält " + pz(g[1]) + ". Ab " + pz(L.REGELN.mehrheit) + " gehört deine Airline ihr, dann ist das Spiel verloren. Zurückkaufen schützt dich (von Rivalen nur mit " + Math.round(L.REGELN.rueckkaufAufschlag * 100) + " % Aufschlag)." }));
      if (mein - menge < L.REGELN.mehrheit && mein >= L.REGELN.mehrheit) teile.push(el("div", { class: "hinweis", text: "Achtung: Mit diesem Verkauf hast du keine Mehrheit mehr. Rivalen könnten dich übernehmen." }));
      teile.push(el("div", { class: "bo-werte" },
        el("div", {}, el("small", { class: "blass", text: "Dividende an andere, letzte Woche" }), el("b", { class: "zahl", text: geld(p.letzteDividende || 0) }))));
    } else {
      teile.push(el("div", { class: "bo-werte" },
        el("div", {}, el("small", { class: "blass", text: "Wert deiner Anteile" }), el("b", { class: "zahl", text: geld(mein * L.kurs(st, ziel)) })),
        el("div", {}, el("small", { class: "blass", text: "Dividenden bisher" }), el("b", { class: "zahl", text: geld(p.dividenden || 0) })),
        el("div", {}, el("small", { class: "blass", text: "Bis zur Übernahme" }), el("b", { class: "zahl", text: fehlt > 0 ? pz(fehlt) : "erreicht" }))));
    }
    if (!eigen && a.verkaufsbereit) teile.push(el("div", { class: "hinweis", text: "Die Gründer von " + a.name + " sind bereit, ihre Mehrheit zu verkaufen." }));
    teile.push(el("div", { class: "k", text: "Wie viel?" }), reglerEl, danachEl, uebEl, el("div", { class: "knopfreihe" }, verkK, kaufK));
    auffrischen();
    return el("div", { class: "bo-detail" }, teile);
  }
  function uebernahmeFenster(ziel) {
    const a = airlineVon(ziel);
    const doppelt = gleicheStrecken(ich()).length;
    ton("sieg");
    fenster("uebernahme", "Übernahme", a.name + " gehört jetzt dir", [
      el("div", { class: "hinweis gruen", text: a.name + " fliegt jetzt unter deinem Namen. Flugzeuge, Linien und Plätze sind in deiner Flotte, Geld und Schulden auch." }),
      ich().integrationBis > L.tagVon(st) ? el("div", { class: "hinweis", text: "Die Eingliederung dauert bis Tag " + ich().integrationBis + ". So lange geht keine weitere Übernahme." }) : null,
      doppelt ? el("div", { class: "hinweis", text: doppelt === 1 ? "Eine Strecke fliegst du jetzt mit mehreren Flugzeugen. Sie teilen sich die Gäste." : doppelt + " Strecken fliegst du jetzt mit mehreren Flugzeugen. Sie teilen sich die Gäste." }) : null,
      el("button", { class: "hauptknopf", text: doppelt ? "Gleiche Strecken zeigen" : "Zur Flotte", onclick: () => { fensterZu(); zeigeFlotte(!!doppelt); } }),
    ], { klasse: "fenster-klein" });
  }

  // ---------- Homebase: Hauptquartier, Flugsteig, Kabine, Küche (Florian, 2026-11-30) ----------
  // Aufbau nach dem Entwurf aus Claude Design: links das Gebäude mit dem großen Ausbau-Knopf, rechts die Abteilungen
  // als Karten. Preise, Unterhalt, Freischaltungen und Wirkung kommen aus dem Rechenkern (HQ_STUFEN, ABTEILUNGEN,
  // ausbauVorschau). Vor jedem Kauf zeigt ein Fenster Preis, laufende Kosten und den Nutzen.
  const hqStufe = (n) => L.HQ_STUFEN[n - 1];
  const stufenPunkte = (n, max) => el("span", { class: "hb-pips" }, Array.from({ length: max }, (_, i) => el("i", { class: i < n ? "an" : "" })));
  const flotteMaxText = (x) => (Number.isFinite(x) ? String(x) : "beliebig viele");
  const HQ_REITER = [["zentrale", "Zentrale"], ["flugsteig", "Flugsteig"], ["kabine", "Kabine"], ["kueche", "Küche"]];
  const ABT_REIHE = ["tanklager", "wartung", "schulung", "analyse", "finanzen"];
  // Was man ohne die Abteilung hat: die Wartung nennt ihre Zahlen, der Rest ist schlicht noch nicht gebaut.
  function abtJetzt(id) {
    const n = stufeVon(id), A = L.ABTEILUNGEN[id];
    if (id === "wartung") {
      const f = ich().flotte[0], w = f && L.wartung(st, P, f.id);
      if (w) return "Alle " + w.intervall + " Tage " + w.dauer + " Std. am Boden";
    }
    return n ? A.stufen[n - 1].text : "Noch nicht gebaut";
  }
  function hqFenster(reiter) {
    reiter = reiter || ui.hqReiter || "zentrale";
    ui.hqReiter = reiter;
    const p = ich(), g = L.flottenGrenze(st, P), stufe = hqStufe(p.hq), naechste = L.HQ_STUFEN[p.hq];
    const zurueck = () => hqFenster(reiter);
    let inhalt;
    if (reiter === "flugsteig" && !p.basis) {
      inhalt = el("p", { text: "Deinen Flugsteig eröffnest du mit Lizenz 3 an einem Weltdrehkreuz deines Netzes." });
    } else if (reiter === "zentrale") {
      const voll = Number.isFinite(g.max) ? Math.min(1, g.jetzt / g.max) : 0;
      // Eine Zeile je Abteilung (Entwurf "Hauptquartier Zentrale ohne Dopplung", 2026-12-01): Bild, Name mit Stufen,
      // was sie heute bringt, rechts Preis oder Sperre. Flugsteig, Kabine und Küche haben eigene Reiter und stehen hier nicht.
      const zeile = (id) => {
        const A = L.ABTEILUNGEN[id], n = stufeVon(id), next = A.stufen[n], sperre = L.abteilungSperre(p, id), zu = next && !!sperre;
        return el("button", { class: "hb-abt" + (n ? "" : " leer") + (next && !zu ? " offen" : "") + (next && !zu && p.geld >= next.preis ? " geht" : ""), onclick: () => kaufFenster(id, zurueck) },
          el("span", { class: "hb-ico" }, bildEl("ico-" + id, A.name[0])),
          el("span", { class: "hb-abt-name" }, el("b", { text: A.name }), stufenPunkte(n, A.stufen.length)),
          el("span", { class: "hb-k-text" + (n ? " plus" : ""), text: abtJetzt(id) }),
          el("span", { class: "hb-abt-preis", text: !next ? "Voll ausgebaut" : sperre === "flotte" ? "ab " + L.REGELN.finanzenAbFlotte + " Flugzeugen" : zu ? "ab " + hqStufe(next.abHq).name : (n ? "Stufe " + (n + 1) : "Bauen") + " · " + geld(next.preis) }));
      };
      inhalt = el("div", { class: "hb-spalten" },
        el("div", { class: "hb-links" },
          el("div", { class: "hb-bild" }, bildEl("hq-" + p.hq, "🏢")),
          el("div", { class: "hb-titel" }, el("b", { text: stufe.name }), el("small", { class: "blass", text: "Stufe " + p.hq + " von " + L.HQ_STUFEN.length + " · " + name(p.basis) })),
          el("div", { class: "hb-zeile" }, el("span", { class: "blass", text: "Flugzeuge" }), el("b", { class: "zahl", text: g.jetzt + " von " + flotteMaxText(g.max) })),
          el("div", { class: "hb-balken" }, el("i", { style: { width: Math.round(voll * 100) + "%", background: voll >= 0.8 ? "var(--gelb)" : "var(--gruen)" } })),
          el("small", { class: "blass mini", text: "Unterhalt " + geld(stufe.unterhalt) + " am Tag" }),
          naechste ? el("button", { class: "hauptknopf hb-ausbau", onclick: () => kaufFenster("hq", zurueck) },
            el("b", { text: "Zu „" + naechste.name + "“ ausbauen · " + geld(naechste.preis) }),
            el("small", { text: "bis " + flotteMaxText(naechste.flotteMax) + " Flugzeuge, neue Abteilungs-Stufen" }))
            : el("div", { class: "hinweis gruen", text: "Größte Ausbaustufe erreicht." })),
        el("div", { class: "hb-liste" }, el("small", { class: "hb-liste-kopf", text: "Abteilungen" }), ABT_REIHE.map(zeile)));
    } else if (reiter === "flugsteig") {
      const fs = L.flugsteig(st, P), gv = L.ausbauVorschau(st, P, "gate");
      const hier = p.flotte.filter((f) => f.linie && ((f.linie.a === p.basis && f.linie.pa === "gate") || (f.linie.b === p.basis && f.linie.pb === "gate")));
      const gates = Array.from({ length: fs.gates }, (_, i) => hier[i] || null);
      const umsteiger = hier.reduce((s, f) => s + ((L.rechnung(st).linien[f.id] || {}).umsteiger || 0), 0);
      inhalt = el("div", { class: "fs-spalten" },
        el("div", { class: "fs-plan" },
          bild("air-flugsteig") ? el("img", { class: "fs-bg", src: bild("air-flugsteig"), alt: "" }) : null,
          el("div", { class: "fs-kopf" }, el("small", { class: "blass", text: name(p.basis) + " · deine Homebase" }), el("b", { text: "Dein Flugsteig" })),
          el("div", { class: "fs-gates" }, gates.map((f) => f
            ? el("button", { class: "fs-gate belegt", onclick: () => { fensterZu(); zeigeLinie(f.id); } }, el("b", { text: L.TYPEN[f.typ].kurz }), el("small", { text: name(f.linie.a === p.basis ? f.linie.b : f.linie.a) }))
            : el("div", { class: "fs-gate frei" }, el("small", { text: "frei" }))),
            el("button", { class: "fs-gate plus", "aria-label": "Gate anbauen", onclick: () => kaufFenster("gate", zurueck) }, el("b", { text: "+" }))),
          el("small", { class: "fs-fuss blass", text: "Jedes Flugzeug, das hier startet, braucht ein Gate. Andere Airlines landen an den geteilten Gates. Dein Flugsteig gehört nur dir." })),
        el("div", { class: "fs-rechts" },
          el("div", { class: "st-kacheln" },
            el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Gates" }), el("b", { class: "zahl", text: String(fs.gates) })),
            el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Belegt" }), el("b", { class: "zahl", text: String(fs.belegt) }))),
          el("div", { class: "hb-zeile" }, el("span", { class: "blass", text: "Unterhalt am Tag" }), el("b", { class: "zahl", text: geld(gv.unterhalt * fs.gates) })),
          el("div", { class: "hb-zeile" }, el("span", { class: "blass", text: "Umsteiger am Tag" }), el("b", { class: "zahl", text: Math.round(umsteiger).toLocaleString("de-DE") })),
          el("small", { class: "blass mini", text: "Miete zahlst du hier nicht. Ein neues Gate ist sofort fertig." }),
          el("button", { class: "hauptknopf hb-ausbau", onclick: () => kaufFenster("gate", zurueck) },
            el("b", { text: "Gate anbauen · " + geld(gv.preis) }), el("small", { text: "+" + geld(gv.unterhalt) + " Unterhalt am Tag" }))));
    } else if (reiter === "kabine") {
      const kl = L.klassen(st, P);
      inhalt = [
        el("div", { class: "kb-spalten" }, ["eco", "business", "first"].map((id) => {
          const A = L.ABTEILUNGEN[id], n = kl[id].stufe, next = A.stufen[n], zu = next && p.hq < next.abHq;
          return el("div", { class: "kb-spalte" + (n ? "" : " leer") },
            el("div", { class: "kb-kopf" }, el("b", { text: KLASSEN_NAME[id] }), el("small", { class: "blass", text: n ? "Stufe " + n + " von " + A.stufen.length : "nicht gebaut" })),
            stufenPunkte(n, A.stufen.length),
            el("div", { class: "kb-bild" }, klassenBild(id, n || 1)),
            el("span", { class: "kb-text", text: n ? kl[id].text : id === "first" ? "Ohne First fliegt niemand First. Erst bauen, dann teilst du in Langstrecken-Flugzeugen First-Plätze ein." : "Erst bauen, dann teilst du in deinen Flugzeugen Business-Plätze ein." }),
            n && kl[id].preiswirkung ? el("small", { class: "plus", text: "Gäste zahlen bis " + Math.round(kl[id].preiswirkung * 100) + " % mehr als für Stufe 1" }) : null,
            !next ? el("div", { class: "hinweis gruen", text: "Beste Stufe erreicht." })
              : zu ? el("div", { class: "kb-zu" }, "ab „" + hqStufe(next.abHq).name + "“ · " + geld(next.preis))
              : el("button", { class: "hauptknopf hb-ausbau", onclick: () => kaufFenster(id, zurueck) },
                el("b", { text: (n ? "Stufe " + (n + 1) : "Bauen") + " · " + geld(next.preis) }), el("small", { text: next.text })));
        })),
        el("small", { class: "blass mini", text: "Hier geht es nur um die Sitze. Wie viele Sitze je Klasse ein Flugzeug hat, stellst du bei der Linie ein. Das Essen macht die Küche." }),
      ];
    } else {
      const A = L.ABTEILUNGEN.kueche, n = stufeVon("kueche"), next = A.stufen[n], zu = next && p.hq < next.abHq;
      inhalt = el("div", { class: "ku-spalten" },
        el("div", { class: "ku-links" },
          el("div", { class: "hb-bild" }, bildEl("abt-kueche", "🍽")),
          el("div", { class: "hb-titel" }, el("b", { text: "Küche und Catering" }), el("small", { class: "blass", text: n ? "Stufe " + n + " von " + A.stufen.length : "noch nicht gebaut" })),
          el("small", { class: "blass mini", text: "Die Küche kocht für alle Klassen. Besseres Essen macht vor allem Geschäftsreisende und Genießer zufriedener." }),
          !next ? el("div", { class: "hinweis gruen", text: "Beste Küche erreicht." })
            : zu ? el("div", { class: "kb-zu" }, "Stufe " + (n + 1) + " ab „" + hqStufe(next.abHq).name + "“ · " + geld(next.preis))
            : el("button", { class: "hauptknopf hb-ausbau", onclick: () => kaufFenster("kueche", zurueck) },
              el("b", { text: (n ? "Stufe " + (n + 1) : "Küche bauen") + " · " + geld(next.preis) }), el("small", { text: "+" + geld(next.unterhalt) + " Unterhalt am Tag" }))),
        el("div", { class: "ku-stufen" }, A.stufen.map((s, i) => el("div", { class: "ku-stufe" + (i < n ? " fertig" : i === n ? " naechste" : "") },
          el("span", { class: "ku-nr", text: i < n ? "✓" : String(i + 1) }),
          el("span", { class: "mitte" }, el("b", { text: s.text }), el("small", { class: "blass", text: i < n ? "gebaut" : geld(s.preis) + " · " + geld(s.unterhalt) + " am Tag · ab „" + hqStufe(s.abHq).name + "“" }))))));
    }
    fenster("hq", "Hauptquartier", p.basis ? name(p.basis) + " · deine Homebase" : "Regionalbüro · " + name(p.startort), [
      el("div", { class: "hb-kopf" },
        el("div", { class: "segment reiter" }, HQ_REITER.map(([id, t]) => el("button", { class: reiter === id ? "an" : "", text: t, onclick: () => hqFenster(id) }))),
        el("span", { class: "hb-geld zahl", text: geld(p.geld) })),
      inhalt,
    ], { klasse: "fenster-gross fenster-hq" });
    tourHq();
  }
  // Vor dem Kauf: was es kostet, was es laufend kostet und was es bringt. Heute links, danach rechts.
  function kaufFenster(id, danach) {
    const p = ich(), v = L.ausbauVorschau(st, P, id);
    const istHq = id === "hq", istGate = id === "gate";
    const A = !istHq && !istGate ? L.ABTEILUNGEN[id] : null, n = A ? stufeVon(id) : 0, next = A ? A.stufen[n] : null;
    const zurueck = danach || (() => hqFenster());
    if (A && !next) { meldung(A.name + " ist voll ausgebaut."); return; }
    const naechste = L.HQ_STUFEN[p.hq];
    if (istHq && !naechste) { meldung("Dein Hauptquartier ist voll ausgebaut."); return; }
    const titel = istHq ? "Zu „" + naechste.name + "“ ausbauen" : istGate ? "Gate anbauen" : A.name + (n ? ": Stufe " + (n + 1) : " bauen");
    const sperre = A ? L.abteilungSperre(p, id) : null, zuFrueh = sperre === "hq", zuKlein = sperre === "flotte";
    const zeilen = [];
    for (const w of v.wirkung || []) {
      // Bei Abteilungen nennt der Rechenkern die neue Stufe als Text: Die Zahlen daneben sind die Stufen.
      if (A) zeilen.push([A.name + ", Stufe", w.vorher || "–", w.nachher]);
      else zeilen.push([w.text, flotteMaxText(w.vorher), flotteMaxText(w.nachher)]);
    }
    if (A) zeilen.push(["Was du hast", n ? A.stufen[n - 1].text : abtJetzt(id), next.text]);
    if (A && (id === "eco" || id === "business" || id === "first")) zeilen.push(["Kabinenbild", n ? klassenBild(id, n) : "–", klassenBild(id, n + 1)]);
    if (istHq) {
      const frei = Object.entries(L.ABTEILUNGEN).flatMap(([k, a]) => a.stufen.map((s, i) => (s.abHq === p.hq + 1 ? a.name + " " + (i + 1) : null)).filter(Boolean));
      zeilen.push(["Gebäude", bildEl("hq-" + p.hq, hqStufe(p.hq).name), bildEl("hq-" + (p.hq + 1), naechste.name)]);
      if (frei.length) zeilen.push(["Schaltet frei", "–", frei.join(", ")]);
    }
    zeilen.push(["Unterhalt am Tag", geld(istHq ? hqStufe(p.hq).unterhalt : istGate ? v.unterhalt * p.gates : n ? A.stufen[n - 1].unterhalt : 0), geld(istHq ? naechste.unterhalt : istGate ? v.unterhalt * (p.gates + 1) : next.unterhalt)]);
    const genau = (x) => (Math.abs(x) >= 1e4 && Math.abs(x) < 1e6 ? (x < 0 ? "−" : "+") + (Math.abs(x) / 1e3).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Tsd" : geld(x, true));
    if (v.gewinnNachher != null) zeilen.push(["Gewinn am Tag", genau(v.gewinnVorher), genau(v.gewinnNachher)]);
    const mehr = v.gewinnNachher != null ? v.gewinnNachher - v.gewinnVorher : null;
    const nutzen = zuKlein ? "Die Finanzabteilung gibt es ab " + L.REGELN.finanzenAbFlotte + " Flugzeugen. Du hast " + p.flotte.length + "."
      : zuFrueh ? "Dafür brauchst du erst „" + hqStufe(next.abHq).name + "“ als Hauptquartier."
      : mehr == null ? "" : mehr > 0 ? "Bringt mit deinen heutigen Linien etwa " + geld(mehr) + " mehr am Tag" + (v.tageBisBezahlt ? ", bezahlt in etwa " + Math.ceil(v.tageBisBezahlt) + " Tagen." : ".")
      : istHq ? "Kostet heute " + geld(-mehr) + " mehr am Tag. Es lohnt sich, sobald du mehr Flugzeuge brauchst."
      : istGate ? "Kostet " + geld(-mehr) + " mehr am Tag. Dafür kann ein weiteres Flugzeug ab deiner Homebase fliegen."
      : "Kostet mit deinen heutigen Linien " + geld(-mehr) + " mehr am Tag. Mit mehr Linien wirkt es stärker.";
    const fehlt = v.preis > p.geld;
    fenster("kauf", titel, "Einmal " + geld(v.preis) + " · laufend " + geld(v.unterhalt, true) + " am Tag", [
      el("div", { class: "kf-tabelle" },
        el("div", { class: "kf-zeile kf-kopf" }, el("span"), el("span", { text: "Heute" }), el("span", { text: "Danach" })),
        zeilen.map(([t, x, y]) => el("div", { class: "kf-zeile" }, el("span", { class: "blass", text: t }), el("span", { class: "kf-alt" }, x), el("b", { class: "kf-neu" }, y)))),
      nutzen ? el("div", { class: "hinweis" + (mehr > 0 ? " gruen" : ""), text: nutzen }) : null,
      el("div", { class: "knopfreihe" },
        el("div", { class: "dk-geld" }, el("small", { class: "blass", text: "Dein Geld" }), el("b", { class: "zahl", text: geld(p.geld) })),
        el("button", { class: "hauptknopf", disabled: zuFrueh || zuKlein || fehlt, onclick: () => {
          const r = istHq ? L.hqAusbauen(st, P) : istGate ? L.gateAnbauen(st, P) : L.abteilungKaufen(st, P, id);
          if (!r.ok) { meldung(r.grund === "geld" ? "Zu wenig Geld." : r.grund === "flotte" ? "Dafür brauchst du " + L.REGELN.finanzenAbFlotte + " Flugzeuge." : r.grund === "hq" ? "Dafür ist dein Hauptquartier noch zu klein." : "Das geht gerade nicht."); return; }
          ton("kauf"); nachAktion(); zurueck();
          meldung(istHq ? "🏢 Dein Hauptquartier ist jetzt „" + naechste.name + "“: bis " + flotteMaxText(naechste.flotteMax) + " Flugzeuge." : istGate ? "🛫 Neues Gate am Flugsteig: jetzt " + ich().gates + "." : A.name + " ist jetzt auf Stufe " + (n + 1) + ": " + next.text);
        } }, zuKlein ? "Ab " + L.REGELN.finanzenAbFlotte + " Flugzeugen" : zuFrueh ? "Erst Hauptquartier ausbauen" : fehlt ? "Zu wenig Geld · " + geld(v.preis) : "Kaufen · " + geld(v.preis))),
      zuFrueh ? el("button", { class: "nebenknopf", text: "🏢 Hauptquartier ausbauen ansehen", onclick: () => kaufFenster("hq", danach) }) : null,
    ], { klasse: "fenster-klein fenster-kauf", zurueck });
  }

  // ---------- Assistenz: kurze Hinweise mit Wahl (Florian, 2026-11-30) ----------
  // Steigt ein Rivale auf einer eigenen Linie ein oder passt die Kapazität dauerhaft nicht, meldet sich das Team mit den
  // Möglichkeiten für genau diese Lage. Der Rechenkern wählt aus und begrenzt (höchstens alle sieben Tage ein neuer
  // Hinweis). Nichts ändert sich ohne Bestätigung. Danach steht da, was sich geändert hat.
  let assistenzTag = -1;
  const assistenzGezeigt = new Set();
  function assistenzPruefen() {
    if (!st || st.ende || tour || tippEl || ui.modal || ui.zielWahl || ui.tafel || finger.size || feld.querySelector(".meldung")) return;
    const tag = L.tagVon(st);
    if (tag === assistenzTag) return;
    assistenzTag = tag;
    const k = L.assistenzHinweis(st);
    const f = k && L.flugzeugVon(ich(), k.fid);
    if (!k || !f || !f.linie) return;
    const schluessel = k.art + k.markt + k.tag + k.fid;
    if (assistenzGezeigt.has(schluessel) || !L.assistenzHinweisGezeigt(st, k)) return;
    assistenzGezeigt.add(schluessel);
    const s = strecke2(f.linie.a, f.linie.b);
    const text = k.art === "wettbewerb" ? "Ein Rivale fliegt jetzt auch " + s + ", ab " + k.fremdpreis + " €. Wie reagierst du?"
      : k.art === "saison" ? k.saison + ": Dein Team empfiehlt einen neuen Ticketpreis für " + s + "."
      : s + (k.last >= 0.75 ? " ist seit Tagen fast voll." : " ist seit Tagen halb leer.") + " Dein Team hat Vorschläge.";
    const m = el("button", { class: "meldung chance", onclick: () => { m.remove(); assistenzFenster(k); } }, el("span", { class: "chance-text", text }), el("span", { class: "chance-los", text: "Ansehen" }));
    feld.append(m);
    setTimeout(() => m.remove(), 16000);
  }
  function assistenzFenster(k, wahl) {
    const p = ich(), f = L.flugzeugVon(p, k.fid);
    if (!f || !f.linie) return;
    const s = strecke2(f.linie.a, f.linie.b), stufe = stufeVon("analyse");
    wahl = wahl || "halten";
    const detail = (o) => o.id === "halten" ? "Nichts ändert sich."
      : o.id === "analyse" ? "Dauert " + (stufe === 3 ? "einen Tag" : "zwei Tage") + ". Dein Preis bleibt so lange."
      : k.art === "saison" ? "Bisher " + k.preis + " € · für die laufende Saison empfohlen."
      : o.id === "preis" ? "Von " + k.preis + " € auf " + o.preis + " €. Geschätzt " + geldSpanne(o.von, o.bis) + " am Tag."
      : (o.kosten > 0 ? "Kostet " + geld(o.kosten) : o.kosten < 0 ? "Bringt einmalig " + geld(-o.kosten) : "Kostet nichts") + ". Geschätzt " + geldSpanne(o.von, o.bis) + " am Tag.";
    const kurzText = (o) => (o.id === "preis" && k.art !== "saison" ? "Preis auf " + o.preis + " € senken" : o.text);
    const gewaehlt = k.optionen.find((o) => o.id === wahl) || k.optionen[0];
    const zuTeuer = gewaehlt.kosten > p.geld;
    fenster("assistenz", k.art === "wettbewerb" ? "Ein Rivale auf " + s : k.art === "saison" ? "Saisonpreis für " + s : "Kapazität auf " + s,
      k.art === "wettbewerb" ? "Dein Preis " + k.preis + " € · der günstigste Rivale " + k.fremdpreis + " €" : k.art === "saison" ? k.saison + " · " + (k.steigt ? "mehr" : "weniger") + " Nachfrage als in der Vorsaison" : "Die letzten Tage " + Math.round(k.last * 100) + " % besetzt · " + L.TYPEN[f.typ].name, [
        el("div", { class: "as-liste" }, k.optionen.map((o) => el("button", { class: "wahl as-wahl" + (o.id === gewaehlt.id ? " an" : ""), onclick: () => assistenzFenster(k, o.id) },
          el("span", { class: "as-punkt" }),
          el("span", { class: "mitte" }, el("b", { text: kurzText(o) }), el("span", { text: detail(o) }))))),
        el("small", { class: "blass mini", text: "Schätzung deines Teams, " + genauigkeit() + ". Eine bessere Analyse-Abteilung schätzt genauer und findet mehr Möglichkeiten. Ohne deine Bestätigung ändert sich nichts." }),
        el("button", { class: "hauptknopf", disabled: zuTeuer, onclick: () => {
          if (!L.assistenzAntwort(st, k, gewaehlt.id)) { fensterZu(); meldung("Die Lage hat sich inzwischen geändert. Der Vorschlag gilt nicht mehr."); return; }
          ton("kauf"); nachAktion();
          const text = (st.assistenzVerlauf || []).at(-1);
          fenster("assistenz", "Erledigt", s, [
            el("div", { class: "hinweis gruen", text: text ? text.text : "Gespeichert." }),
            el("button", { class: "hauptknopf", text: "Zur Linie", onclick: () => { fensterZu(); zeigeLinie(k.fid); } }),
          ], { klasse: "fenster-klein" });
        } }, zuTeuer ? "Zu wenig Geld" : "Bestätigen: " + kurzText(gewaehlt)),
      ], { klasse: "fenster-klein fenster-assistenz" });
  }
  // Eine fertige Kabinenanalyse meldet sich einmal.
  function analysenMelden() {
    const p = ich(), tag = L.tagVon(st);
    for (const [, j] of Object.entries(p.analysen || {})) {
      if (j.gemeldet || tag < j.fertig) continue;
      j.gemeldet = true;
      const f = p.flotte.find((x) => x.linie && paarVon(x.linie) === paarVon(j.plan) && x.typ === j.plan.typ);
      meldung("📋 Die Analyse für " + strecke2(j.plan.a, j.plan.b) + " ist fertig. Antippen.", () => { if (ui.modal) return; if (f) zeigeLinie(f.id); else linieFenster({ plan: j.plan, a: j.plan.a, b: j.plan.b }); });
      return;
    }
  }

  // ---------- Standortvereinbarung an fremden Flughäfen ----------
  function standortTeil(id) {
    const p = ich(), S = L.STANDORT, v = p.standorte && p.standorte[id];
    if (!L.standortFrei(p)) return el("div", { class: "so-box" },
      el("span", { class: "gx-mitte-text" }, el("b", { text: "Standortvereinbarung" }),
        el("small", { class: "blass", text: (v ? "Dein Vorteil ruht." : "Noch gesperrt.") + " Verfügbar ab " + S.linien + " verschiedenen Linien in deinem Streckennetz." })));
    const vorteil = Math.round(S.rabatt * 100) + " % weniger Miete und Gebühren, ab " + S.abfluege + " Abflügen am Tag.";
    if (!v) return el("div", { class: "so-box" },
      el("span", { class: "gx-mitte-text" }, el("b", { text: "Standortvereinbarung" }), el("small", { class: "blass", text: vorteil + " Kostet nichts." })),
      el("button", { class: "nebenknopf gx-knopf", text: "Vereinbaren", onclick: () => { if (L.standortVereinbaren(st, P, id)) { ton("kauf"); nachAktion(); zeigeFlughafen(id); meldung("Standort " + name(id) + " vereinbart. Der Vorteil gilt ab " + S.abfluege + " Abflügen am Tag."); } } }));
    const n = Math.round((v.abfluege || 0) * 10) / 10;
    return el("div", { class: "so-box" + (v.aktiv ? " aktiv" : "") },
      el("span", { class: "gx-mitte-text" }, el("b", { text: v.aktiv ? "Dein Standort: Vorteil aktiv" : "Dein Standort: Vorteil ruht noch" }),
        el("small", { class: v.aktiv ? "plus" : "gelb", text: n.toLocaleString("de-DE") + " von " + S.abfluege + " Abflügen am Tag" + (v.aktiv && v.fehltage ? " · seit " + v.fehltage + (v.fehltage === 1 ? " Tag" : " Tagen") + " darunter" : "") + ". " + vorteil })));
  }

  // ---------- Rangliste mit Zielen ----------
  // Oben die besten fünf, dazu du und deine Nachbarn (Florian, 2026-11-29).
  // Sterneverleihung (alle 28 Tage): fünf Pokal-Karten mit Sieger, deine Karte leuchtet gold, darunter deine neuen Sterne.
  const PREIS_ARTEN = ["Gesamt", "Billig", "Urlaub", "Premium", "Regional"];
  function verleihungFenster(sterneVorher) {
    const v = st.verleihung;
    if (!v) return;
    const p = ich();
    fenster("sterne", "Sterneverleihung", "Tag " + v.tag + " · alle 28 Tage", [
      el("div", { class: "vl-text blass", text: "Die Gäste haben abgestimmt. Die beste Airline je Stil:" }),
      el("div", { class: "vl-karten" }, PREIS_ARTEN.filter((art) => art in v.preise).map((art) => {
        const a = v.preise[art] && st.airlines[v.preise[art]];
        return el("div", { class: "vl-karte" + (a && a.id === P ? " ich" : "") },
          el("span", { class: "vl-pokal" }, icon("🏆")), el("small", { class: "k", text: art }),
          a ? el("b", { class: "vl-sieger" }, punktEl(a.farbe), a.id === P ? "Du" : a.name) : el("small", { class: "blass", text: "niemand" }));
      })),
      el("div", { class: "vl-ich" }, el("span", { class: "blass", text: "Deine Sterne" }), sterneEl(p.sterne, true),
        el("b", { text: sterneVorher != null && sterneVorher !== p.sterne ? sterneVorher + " → " + p.sterne : p.sterne + " von 5" }),
        sterneVorher != null && sterneVorher !== p.sterne ? el("small", { style: { color: p.sterne > sterneVorher ? "#4ADE80" : "#F87171" }, text: p.sterne > sterneVorher ? "mehr Buchungen ab heute" : "weniger Buchungen ab heute" }) : null),
      el("button", { class: "hauptknopf vl-weiter", text: "Weiter", onclick: fensterZu }),
    ], { klasse: "fenster-gross" });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      feld.querySelectorAll(".vl-karte").forEach((k, i) => k.animate?.([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: 90 * i, fill: "backwards" }));
  }
  function sterneFenster(verleihung) { if (verleihung) verleihungFenster(); else zeigeRang(undefined, "sterne"); }
  function zeigeRang(kontinent, art) {
    if (kontinent === undefined) kontinent = ui.rangKontinent || null;
    ui.rangKontinent = kontinent;
    art = art || ui.rangArt || "wert";
    ui.rangArt = art;
    const mein = L.kontinentVonSpieler(st);
    let liste = L.rangliste(st, kontinent);
    if (art === "sterne") {
      // Gleiche Airlines, sortiert nach Sternen, bei Gleichstand nach dem laufenden Urteil.
      liste = liste.map((x) => ({ ...x, a: st.airlines[x.aid] })).sort((x, y) => y.a.sterne - x.a.sterne || L.sternTrend(y.a) - L.sternTrend(x.a))
        .map((x, i) => ({ ...x, platz: i + 1 }));
    }
    const ichPlatz = (liste.find((x) => x.aid === P) || {}).platz || 0;
    const zeigen = new Set(liste.filter((x) => x.platz <= 5 || Math.abs(x.platz - ichPlatz) <= 1).map((x) => x.aid));
    const zeilen = [];
    let vorher = 0;
    for (const x of liste) {
      if (!zeigen.has(x.aid)) continue;
      if (x.platz > vorher + 1) zeilen.push(el("div", { class: "rg-luecke", text: "···" }));
      vorher = x.platz;
      let rechts;
      if (art === "sterne") {
        const t = L.sternTrend(x.a), s = x.a.sterne;
        const trend = t > s + 0.3 ? ["↑ steigt", "#4ADE80"] : t < s - 0.3 ? ["↓ fällt", "#F87171"] : ["→ gleich", "var(--blass)"];
        rechts = [el("span", { class: "rg-wert" }, sterneEl(s)), el("span", { class: "rg-fz", style: { color: trend[1] }, text: trend[0] })];
      } else rechts = [el("span", { class: "rg-wert zahl", text: geld(x.wert) }), el("span", { class: "rg-fz zahl blass", text: x.flugzeuge + " ✈" })];
      zeilen.push(el("button", { class: "rg-zeile" + (art === "sterne" ? " rg-sterne" : "") + (x.aid === P ? " ich" : ""), onclick: () => { fensterZu(); zeigeBoerse(x.aid); } },
        el("span", { class: "rg-platz", text: x.platz + "." }), el("span", { class: "rg-name" }, punktEl(x.farbe), x.name + (x.aid === P ? " (du)" : "")), rechts));
    }
    let rechts;
    if (art === "sterne") {
      const v = st.verleihung;
      const tage = naechsteVerleihung();
      rechts = [el("div", { class: "k", text: v ? "Pokale der letzten Verleihung · Tag " + v.tag : "Pokale" }),
        v ? PREIS_ARTEN.filter((pa) => pa in v.preise).map((pa) => { const a = v.preise[pa] && st.airlines[v.preise[pa]];
          return el("div", { class: "rg-pokal" + (a && a.id === P ? " ich" : "") }, icon("🏆"), el("span", { class: "blass", text: pa }), el("b", { text: a ? (a.id === P ? "Du" : a.name) : "niemand" })); })
          : el("small", { class: "blass", text: "Die erste Verleihung ist an Tag 28." }),
        el("small", { class: "blass mini", text: tage ? "Nächste Verleihung in " + tage + (tage === 1 ? " Tag." : " Tagen.") : "Verleihung heute Abend." })];
    } else {
      rechts = [el("div", { class: "k", text: "Deine Ziele" }), L.zieleFuer(st).map((z, i) => el("div", { class: "rg-ziel" + (i < st.ziel ? " fertig" : i === st.ziel ? " jetzt" : "") },
        el("span", { class: "rg-haken", text: i < st.ziel ? "✓" : String(i + 1) }), el("span", { text: z.text }), el("small", { class: "blass", text: "🎁 " + geld(L.zielGeld(i, st)) })))];
    }
    fenster("rang", "Rangliste", art === "sterne" ? "Sterne aus dem Urteil der Gäste, neu alle 28 Tage." : "Nach Firmenwert. Antippen öffnet die Aktie.", [
      el("div", { class: "rg-spalten" },
        el("div", { class: "rg-links" },
          el("div", { class: "rg-wahl" },
            el("div", { class: "segment" }, el("button", { class: art === "wert" ? "an" : "", text: "Firmenwert", onclick: () => zeigeRang(kontinent, "wert") }),
              el("button", { class: art === "sterne" ? "an" : "", text: "Service-Sterne", onclick: () => zeigeRang(kontinent, "sterne") })),
            el("div", { class: "segment" }, el("button", { class: !kontinent ? "an" : "", text: "Welt", onclick: () => zeigeRang(null, art) }),
              el("button", { class: kontinent ? "an" : "", text: L.KONTINENTE[mein], onclick: () => zeigeRang(mein, art) }))),
          el("div", { class: "rg-kopf" + (art === "sterne" ? " rg-sterne" : "") }, el("span", { text: "Platz" }), el("span", { text: "Airline" }),
            el("span", { text: art === "sterne" ? "Sterne" : "Firmenwert" }), el("span", { text: art === "sterne" ? "Trend" : "Flotte" })),
          zeilen),
        el("div", { class: "rg-rechts" }, rechts,
          el("button", { class: "nebenknopf", text: "💹 Zur Börse", onclick: () => zeigeBoerse() }))),
    ], { klasse: "fenster-gross" });
    hinweis("rang", "Die Rangliste zählt den Firmenwert: Flugzeuge, Geld und Gewinn. Rechts deine Ziele, jedes bringt eine Belohnung.", imFenster(".rg-rechts"), { imFenster: true, seite: "links" });
  }

  // ---------- Statistik ----------
  function statistikZeigen() {
    const p = ich(), rg = L.rechnung(st);
    const v = p.verlauf.slice(-30);
    const linien = p.flotte.filter((f) => f.linie && rg.linien[f.id]).map((f) => ({ f, e: rg.linien[f.id] })).sort((x, y) => y.e.gewinn - x.e.gewinn);
    const summe = (k) => v.reduce((s, x) => s + (x[k] || 0), 0);
    fenster("statistik", "Statistik", "Die letzten " + v.length + " Tage", [
      el("div", { class: "st-kacheln" },
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Gewinn" }), el("b", { class: "zahl", style: { color: farbeGewinn(summe("gewinn")) }, text: geld(summe("gewinn"), true) })),
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Einnahmen" }), el("b", { class: "zahl", text: geld(summe("einnahmen")) })),
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Kosten" }), el("b", { class: "zahl", text: geld(summe("kosten")) })),
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Gäste" }), el("b", { class: "zahl", text: Math.round(summe("gaeste")).toLocaleString("de-DE") })),
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Firmenwert" }), el("b", { class: "zahl", text: geld(L.firmenwert(st, P)) }))),
      el("div", { class: "st-kurven" },
        el("div", {}, el("small", { class: "blass", text: "Geld" }), kurve(v.map((x) => x.geld), 360, 54, "#F2C14E", { flaeche: true })),
        el("div", {}, el("small", { class: "blass", text: "Gewinn pro Tag" }), kurve(v.map((x) => x.gewinn), 360, 54, null, { null: true }))),
      el("div", { class: "k", text: "Deine Linien" }),
      linien.map(({ f, e }) => el("button", { class: "st-zeile", onclick: () => { fensterZu(); zeigeLinie(f.id); } },
        el("span", { class: "mitte", text: strecke2(f.linie.a, f.linie.b) }), el("span", { class: "blass", text: L.TYPEN[f.typ].kurz }),
        el("span", { class: "blass zahl", text: Math.round(e.auslastung * 100) + " %" }),
        el("b", { class: "zahl", style: { color: farbeGewinn(e.gewinn) }, text: geld(e.gewinn, true) }))),
    ], { klasse: "fenster-gross" });
  }

  // ---------- Meine Airline: Name, Profil, Homebase, Geld und Kredit ----------
  // Sterne als Zeichen: gefüllte und blasse.
  function sterneEl(n, gross) {
    return el("span", { class: "sterne" + (gross ? " gross" : "") }, [1, 2, 3, 4, 5].map((i) => { const s = icon("★"); if (i > n) s.classList.add("aus"); return s; }));
  }
  // Die Verleihung ist am Ende jedes 28. Tages (verleihen in tagesAbschluss).
  const naechsteVerleihung = () => (28 - (L.tagVon(st) % 28)) % 28;
  // Karte "Service-Sterne" in Meine Airline: Sterne, Trend, Tage bis zur Verleihung, Pokale.
  function sterneKarte(p) {
    const t = L.sternTrend(p);
    const trend = t > p.sterne + 0.3 ? "steigt" : t < p.sterne - 0.3 ? "fällt" : "gleichbleibend";
    const pokale = Object.entries(p.pokale || {});
    const tage = naechsteVerleihung();
    return el("div", { class: "ma-karte" },
      el("div", { class: "k", text: "Service-Sterne" }),
      el("div", { class: "ma-sterne" }, sterneEl(p.sterne, true), el("b", { text: p.sterne + " von 5" })),
      el("div", { class: "ma-chips" }, el("span", { text: "Trend: " + trend }), el("span", { text: tage ? "Verleihung in " + tage + (tage === 1 ? " Tag" : " Tagen") : "Verleihung heute" })),
      el("small", { class: "blass mini", text: "Mehr Sterne heißt mehr Buchungen. Sie kommen aus dem Urteil deiner Gäste." }),
      el("div", { class: "k", text: "Deine Pokale" }),
      el("div", { class: "ma-chips" }, pokale.length ? pokale.map(([art, n]) => el("span", { class: "gold" }, icon("🏆"), art + " × " + n)) : el("span", { class: "blass", text: "noch keiner" })));
  }
  // Finanzierung im Vergleich (Florian, 2026-11-30): derselbe Betrag über Kredit, Aktienverkauf oder beides. Die Zahlen
  // rechnet der Rechenkern (finanzierungsVergleich): zusätzliche Zinsen, zu verkaufende Anteile, verbleibender Anteil.
  const FIN_BETRAEGE = [250e3, 500e3, 1e6, 1.5e6, 2e6, 3e6, 5e6, 7.5e6, 10e6, 15e6, 20e6, 30e6, 50e6];
  const FIN_NAME = { kredit: "Nur Kredit", anteile: "Nur Anteile verkaufen", mischung: "Halb und halb" };
  function finanzVergleich() {
    const p = ich(), betrag = ui.finBetrag || 1e6;
    const fv = L.finanzierungsVergleich(st, P, betrag);
    const rat = fv.empfehlung && fv.empfehlung.art;
    const box = el("div", { class: "fin-karten" });
    const zeile = (t, w, klasse) => el("div", { class: "vk-zeile" }, el("span", { text: t }), el("b", { class: "zahl " + (klasse || ""), text: w }));
    const karten = ["kredit", "anteile", "mischung"].map((art) => {
      const x = fv.varianten.find((y) => y.art === art);
      if (!x) return el("div", { class: "fin-karte leer" }, el("b", { text: FIN_NAME[art] }),
        el("small", { class: "blass", text: art === "kredit" ? "Dafür reicht dein Kreditrahmen nicht." : !L.boerseOffen(st, P) ? "Anteile verkaufst du erst mit der Finanzabteilung (Hauptquartier, ab " + L.REGELN.finanzenAbFlotte + " Flugzeugen)." : "Geht für diesen Betrag gerade nicht." }));
      return el("div", { class: "fin-karte" + (rat === art ? " fin-rat" : "") },
        el("b", {}, FIN_NAME[art], rat === art ? el("span", { class: "empf", style: { position: "static", marginLeft: "6px" }, text: "günstigste" }) : null),
        zeile("Zinsen mehr am Tag", x.zinsTag > 0 ? geld(x.zinsTag) : "keine"),
        zeile("Anteile zu verkaufen", x.aktien > 0 ? pz(x.aktien) : "keine"),
        zeile("Dein Anteil danach", pz(x.eigenDanach), x.mehrheitVerloren ? "minus" : ""),
        zeile("Kostet in " + fv.tage + " Tagen", geld(x.kosten)),
        x.mehrheitVerloren ? el("small", { class: "minus", text: "Achtung: Du verlierst die Mehrheit." }) : null,
        sicherKnopf("So finanzieren", () => {
          let ok = true;
          if (x.kredit > 0) ok = L.kreditAufnehmen(st, P, x.kredit) && ok;
          if (x.aktien > 0) ok = L.aktienVerkaufen(st, P, P, x.aktien).ok && ok;
          ton("kauf"); nachAktion(); meineAirline("kredit");
          meldung(ok ? geld(betrag) + " sind auf deinem Konto: " + (x.kredit > 0 ? "Kredit " + geld(x.kredit) : "") + (x.kredit > 0 && x.aktien > 0 ? " und " : "") + (x.aktien > 0 ? pz(x.aktien) + " deiner Anteile verkauft" : "") + "." : "Das ging nur zum Teil. Schau auf dein Konto.");
        }, "nebenknopf"));
    });
    box.append(...karten);
    return [
      el("div", { class: "k", text: "Geld beschaffen: was kostet welcher Weg?" }),
      regler(FIN_BETRAEGE, betrag, (w) => { ui.finBetrag = w; requestAnimationFrame(() => { if (ui.fenster === "meine") meineAirline("kredit"); }); }, (w) => geld(w)),
      box,
      el("small", { class: "blass mini", text: "Gerechnet mit deinem Gewinn der letzten Tage (" + geld(fv.gewinnTag, true) + " am Tag). Verkaufte Anteile bekommen jede Woche ihren Teil vom Gewinn." }),
    ];
  }
  function meineAirline(reiter) {
    reiter = reiter === "kredit" ? "kredit" : reiter === "airline" ? "airline" : ui.meineReiter || "airline";
    ui.meineReiter = reiter;
    const p = ich();
    let inhalt;
    if (reiter === "airline") {
      const g = L.flottenGrenze(st, P);
      inhalt = [
        el("div", { class: "ma-reihe" },
          el("input", { class: "namensfeld", value: p.name, maxlength: 28, onchange: (e) => { if (L.umbenennen(st, P, e.target.value)) { hud.rufSig = null; hudAktualisieren(); } }, onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); } }),
          st.manager ? el("button", { class: "manager-karte", onclick: () => { fensterZu(); profilSeite((m) => { st.manager = m; speichern(); hud.chefSig = null; hudAktualisieren(); meineAirline(); }, () => meineAirline(), "Fertig"); } },
            managerGesicht(st.manager), el("span", { class: "mitte" }, el("b", { text: st.manager.name }), el("small", { text: "Profil ändern" }))) : null),
        el("div", { class: "ma-karten" }, sterneKarte(p),
          el("div", { class: "ma-karte" },
            el("div", { class: "k", text: "Deine Homebase" }),
            el("b", { class: "ma-strategie", text: name(p.basis) }),
            el("small", { class: "blass mini", text: hqStufe(p.hq).name + " · " + g.jetzt + " von " + flotteMaxText(g.max) + " Flugzeugen · " + p.gates + " eigene Gates" }),
            el("button", { class: "nebenknopf", text: "🏢 Hauptquartier", onclick: () => hqFenster("zentrale") }))),
      ];
    } else {
      const rahmen2 = L.kreditRahmen(st, P);
      inhalt = [
        el("div", { class: "st-kacheln" },
          el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Dein Geld" }), el("b", { class: "zahl", text: geld(p.geld) })),
          el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Kredit" }), el("b", { class: "zahl", text: geld(p.kredit) })),
          el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Zinsen am Tag" }), el("b", { class: "zahl", text: geld(L.kreditKostenTag(st, P)) })),
          el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Rahmen" }), el("b", { class: "zahl", text: geld(rahmen2) })),
          el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Dein Anteil" }), el("b", { class: "zahl", text: pz(L.anteil(st, P, P)) }))),
        finanzVergleich(),
        el("div", { class: "knopfreihe" },
          el("button", { class: "nebenknopf", disabled: p.kredit <= 0 || p.geld <= 0, onclick: () => { L.tilgen(st, P, L.REGELN.kreditSchritt); ton("kauf"); nachAktion(); meineAirline("kredit"); } }, geld(Math.min(p.kredit, L.REGELN.kreditSchritt)) + " zurückzahlen"),
          el("button", { class: "nebenknopf", disabled: p.kredit <= 0 || p.geld < p.kredit, onclick: () => { L.tilgen(st, P, p.kredit); ton("kauf"); nachAktion(); meineAirline("kredit"); } }, "Alles zurückzahlen"),
          el("button", { class: "nebenknopf", text: "💹 Zur eigenen Aktie", onclick: () => zeigeBoerse(P) })),
      ];
    }
    fenster("meine", "Meine Airline", "Jederzeit änderbar", [
      el("div", { class: "segment reiter" }, [["airline", "Airline"], ["kredit", "Geld und Kredit"]].map(([id, t]) => el("button", { class: reiter === id ? "an" : "", text: t, onclick: () => meineAirline(id) }))),
      inhalt,
      reiter === "airline" ? lizenzKnopf(()=>meineAirline("airline")) : null,
      reiter === "airline" ? el("button", { class: "nebenknopf", text: "Einführung von vorn zeigen", onclick: () => {
        einf = { gesehen: {} }; schreiben(EINFUEHRUNG, einf);
        fensterZu(); tafelZu();
        zeigeFlughafen(ich().basis || ich().startort);
      } }) : null,
    ], { klasse: "fenster-gross" });
    if (reiter === "kredit") hinweis("finanzen", "Brauchst du Geld, vergleiche hier: Ein Kredit kostet jeden Tag Zinsen. Verkaufte Anteile kosten keine Zinsen, aber einen Teil deiner Airline und deines Gewinns.", imFenster(".fin-karten"), { imFenster: true });
  }

  // ---------- Menü ----------
  // Welche Fassung läuft gerade? Die Veröffentlichung stempelt Datum, Uhrzeit und PR ein (Florian, 2026-11-30).
  function versionText() {
    const meta = (n) => { const c = (document.querySelector('meta[name="luftlinie-' + n + '"]') || {}).content || ""; return c.startsWith("__") ? "" : c; };
    const stand = meta("stand"), pr = meta("pr");
    if (!stand) return "Version: Testfassung";
    return "Version vom " + stand + " Uhr" + (pr ? " · PR " + pr : "");
  }
  function menueZeigen() {
    const alt = feld.querySelector(".menue");
    if (alt) { alt.remove(); return; }
    const punkt = (ic, text, f) => el("button", { class: "menue-punkt", onclick: () => { m.remove(); f(); } }, el("span", { class: "gross-icon", text: ic }), text);
    const m = el("div", { class: "menue" },
      punkt("✈️", "Meine Airline", () => meineAirline("airline")),
      punkt("🏢", "Hauptquartier", () => hqFenster("zentrale")),
      punkt("🍽", "Küche und Catering", () => hqFenster("kueche")),
      punkt("📊", "Statistik", statistikZeigen),
      punkt("📋", "Letzter Wochenbericht", () => berichtZeigen(st.berichte[st.berichte.length - 1])),
      punkt("💾", "Spielstände", plaetzeFenster),
      punkt(!window.Ton || window.Ton.an ? "🔊" : "🔇", "Ton", tonFenster),
      el("div", { class: "menue-version", text: versionText() }));
    feld.append(m);
    const weg = (e) => {
      if (m.isConnected && !m.contains(e.target) && !hud.menue.contains(e.target)) m.remove();
      if (!m.isConnected) document.removeEventListener("pointerdown", weg, true);
    };
    document.addEventListener("pointerdown", weg, true);
  }
  // ---------- Spielstände ----------
  // Drei Plätze. Jedes Spiel speichert sich selbst. Antippen wechselt, das jetzige Spiel ist vorher gesichert.
  function zuletzt(t) {
    if (!t) return "";
    const d = new Date(t), h = new Date();
    const uhr = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === h.toDateString()) return "heute " + uhr;
    h.setDate(h.getDate() - 1);
    if (d.toDateString() === h.toDateString()) return "gestern " + uhr;
    return d.toLocaleDateString("de-DE", { day: "numeric", month: "numeric" });
  }
  function plaetzeListe(neuZeichnen) {
    if (st && !st.ende) speichern();
    const reihen = [];
    for (let n = 1; n <= PLAETZE; n++) {
      const i = platzInfo(n);
      const jetzt = n === platz && st && !st.ende;
      const g = i && L.GEGNER[i.gegner];
      reihen.push(el("div", { class: "sp-reihe" + (jetzt ? " an" : "") + (i ? "" : " leer") },
        el("span", { class: "sp-nr", text: String(n) }),
        i ? el("span", { class: "sp-farbe", style: { background: i.farbe } }) : null,
        el("span", { class: "sp-mitte" },
          el("b", { text: i ? i.name : "Freier Platz" }),
          el("small", { text: i ? "Tag " + i.tag + " · " + i.flugzeuge + (i.flugzeuge === 1 ? " Flugzeug" : " Flugzeuge") + " · Wert " + geld(i.wert) + (g ? " · Rivalen " + g.name.toLowerCase() : "") : "Hier kannst du ein neues Spiel beginnen." })),
        i && !jetzt ? el("small", { class: "sp-zeit", text: zuletzt(i.zeit) }) : null,
        i ? sicherKnopf("Löschen", () => { platzLoeschen(n); neuZeichnen(); }, "nebenknopf sp-weg") : null,
        jetzt ? el("span", { class: "sp-jetzt", text: "Läuft gerade" })
          : el("button", { class: i ? "hauptknopf sp-knopf" : "nebenknopf sp-knopf", text: i ? "Spielen ▶" : "Neues Spiel", onclick: () => platzWechseln(n) })));
    }
    return el("div", { class: "sp-liste" }, reihen);
  }
  function plaetzeFenster() {
    tippWeg();
    fenster("plaetze", "Spielstände", "Bis zu drei Spiele nebeneinander. Jedes speichert sich von selbst.", [plaetzeListe(plaetzeFenster)], { klasse: "fenster-plaetze" });
  }
  function platzLoeschen(n) {
    try { localStorage.removeItem(speicherName(n)); } catch (e) { /* egal */ }
    infoSetzen(n, null);
    if (n === platz && st) { fensterZu(); st = null; startSeite(); }
  }
  function platzWechseln(n) {
    if (st && !st.ende) speichern();
    fensterZu();
    platz = n; SPEICHER = speicherName(n); speicherWarnung = false;
    try { localStorage.setItem(PLATZ_KEY, String(n)); } catch (e) { /* egal */ }
    const roh = lesen(SPEICHER, null);
    st = roh ? L.laden(roh) : null;
    heatCache = null;
    if (st && !st.ende) { spielStarten(); lackMerken(); }
    else { st = null; startSeite(); }
  }
  // Startseite: Gibt es schon Spiele, zeigt ein Knopf die Liste.
  function plaetzeSeite() {
    leeren();
    const seite = el("div", { class: "seite" });
    const zeichnen = () => seite.replaceChildren(
      el("button", { class: "kachel rundknopf zurueck-knopf", onclick: startSeite, "aria-label": "Zurück", text: "◀" }),
      el("h1", {}, "Spielstände", el("small", { text: "Bis zu drei Spiele nebeneinander. Jedes speichert sich von selbst." })),
      plaetzeListe(zeichnen));
    zeichnen();
    feld.append(seite);
  }

  // ---------- Wochenbericht ----------
  function berichtZeigen(b) {
    if (!b) { meldung("Noch kein Wochenbericht. Der erste kommt an Tag 7."); return; }
    const p = ich();
    const linie = (x) => { const f = x && L.flugzeugVon(p, x.fid); return f && f.linie ? strecke2(f.linie.a, f.linie.b) : "–"; };
    fenster("bericht", "Woche " + b.woche, b.controller ? "Bericht deines Controllers" : "Kurzbericht", [
      el("div", { class: "st-kacheln" },
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Gewinn der Woche" }), el("b", { class: "zahl", style: { color: farbeGewinn(b.gewinn) }, text: geld(b.gewinn, true) })),
        b.beste ? el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Beste Linie" }), el("b", { text: linie(b.beste) }), el("small", { class: "plus zahl", text: geld(b.beste.gewinn, true) + " am Tag" })) : null,
        b.schlechteste ? el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Schwächste Linie" }), el("b", { text: linie(b.schlechteste) }), el("small", { class: "zahl", style: { color: farbeGewinn(b.schlechteste.gewinn) }, text: geld(b.schlechteste.gewinn, true) + " am Tag" })) : null,
        el("div", { class: "st-kachel" }, el("small", { class: "blass", text: "Dividende an andere" }), el("b", { class: "zahl", text: geld(b.dividende) }))),
      b.controller ? (b.hinweise.length ? b.hinweise.map((h) => el("button", { class: "wahl", onclick: () => { fensterZu(); zeigeLinie(h.fid); } }, el("span", { class: "mitte" }, el("b", { text: h.text })), el("span", { class: "wert", text: "Ansehen" })))
        : el("div", { class: "hinweis gruen", text: "Alles in Ordnung. Keine Linie braucht gerade Hilfe." }))
        : el("div", { class: "blass mini", text: "Mit einem Controller (Meine Airline, Assistenten) bekommst du jede Woche Hinweise, welche Linien Hilfe brauchen." }),
    ], { klasse: "fenster-klein" });
  }

  // ---------- Takt ----------
  let letzterRahmen = null, letzteHud = 0, letztesSpeichern = 0;
  function schleife(jetzt) {
    requestAnimationFrame(schleife);
    fingerTakt(jetzt);
    if (!st || st.ende || !karte) { letzterRahmen = jetzt; return; }
    const dt = letzterRahmen == null ? 0 : Math.min(0.25, (jetzt - letzterRahmen) / 1000);
    letzterRahmen = jetzt;
    auktionTakt(jetzt);
    // Ist irgendetwas über der Karte offen (Fenster, Tafel, Menü, Tipp, Linienwahl), steht die Uhr (Florian, 2026-11-29).
    const steht = uhrSteht();
    if (hud.uhr) hud.uhr.classList.toggle("steht", steht && ui.tempo > 0);
    if (ui.tempo > 0 && dt > 0 && !steht && !st.auktion) {
      const sterneVorher = ich().sterne;
      const ab = L.vorruecken(st, dt * ui.tempo / SEK_PRO_TAG);
      if (ab.landungen && ab.landungen.length) landungZeigen(ab.landungen);
      if (ab.length) tagEnde(ab);
      if (ab.some((t) => t.tag === st.verleihung?.tag)) wennFingerWeg(() => verleihungFenster(sterneVorher));
      if (st.ende) { endeSeite(); return; }
    }
    if (st.auktion && !auk) wennFingerWeg(auktionPruefen);
    fliegerZeichnen();
    if (ui.zielWahl) planTakt();
    if (jetzt - letzteHud > 250) { hudAktualisieren(); tippAusrichten(); hinweisePruefen(); chancePruefen(); assistenzPruefen(); letzteHud = jetzt; }
    if (jetzt - letztesSpeichern > 5000) { speichern(); letztesSpeichern = jetzt; }
  }

  function uhrSteht() {
    return !!(ui.modal || ui.tafel || ui.zielWahl || tippEl || feld.querySelector(".menue, .tonfenster"));
  }
  function tagEnde(ab) {
    heatCache = null;
    karteZeichnen();
    wennFingerWeg(tafelNeu);          // nicht unter dem Finger neu bauen, sonst geht der Tipp verloren
    meldungenZeigen();
    analysenMelden();
    const lt = st.letzterTag;
    if (lt && lt.tag !== ui.letzterAbschluss) {
      ui.letzterAbschluss = lt.tag;
      if (ich().flotte.some((f) => f.linie)) {
        const alt = feld.querySelector(".abschluss");
        if (alt) alt.remove();
        const box = el("div", { class: "abschluss" },
          el("div", {}, el("div", { class: "blass mini", text: "Tag " + lt.tag + " · Gewinn" }), el("div", { class: "gross zahl", style: { color: farbeGewinn(lt.gewinn) }, text: geld(lt.gewinn, true) })));
        feld.append(box);
        setTimeout(() => box.remove(), 4200);
      }
    }
    for (const x of ab) {
      if (x.ziel) { ton("ziel"); meldung("🎯 Ziel geschafft: " + x.ziel.text + ". Belohnung " + geld(x.ziel.belohnung) + "."); }
      if (x.bericht && ich().assistenten.controller) wennFingerWeg(() => { if (!ui.modal) berichtZeigen(x.bericht); });
    }
    speichern();
  }

  // Geld kommt sofort, wenn ein Flugzeug landet (Florian, 2026-11-29): Am Flughafen steigt kurz der Betrag auf, und der
  // Kontostand oben zählt gleich mit. Die Münzen am Tagesende gibt es nicht mehr.
  function landungZeigen(liste) {
    hudAktualisieren();
    if (document.hidden || !karte || ui.modal) return;
    for (const l of liste.slice(0, 4)) {
      if (feld.querySelectorAll(".landegeld").length >= 8) break;
      const [x, y] = bildschirm(l.stadt);
      if (!(x > 0 && y > 40 && x < feld.clientWidth && y < feld.clientHeight)) continue;
      const m = el("div", { class: "landegeld zahl" + (l.betrag < 0 ? " minus" : ""), text: geld(l.betrag, true), style: { left: x + "px", top: y + "px" } });
      feld.append(m);
      setTimeout(() => m.remove(), 1300);
    }
  }

  // Meldungen: nur, was dich betrifft (sonst wären es bei 25 Rivalen viel zu viele).
  function meldungenZeigen() {
    const p = ich();
    const orte = new Set(p.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]));
    const regionen = new Set([...orte].map((s) => L.STADT[s].r));
    const neu = st.meldungen.filter((m) => m.id > ui.letzteMeldung);
    if (!neu.length) return;
    ui.letzteMeldung = neu[neu.length - 1].id;
    const wichtig = neu.filter((m) => m.aid === P || ["mahnung", "letzte", "aktienkauf", "preiskampf", "abwehr", "einstieg", "marktbeobachtung", "uebernahme"].includes(m.art)
      || (m.stadt && orte.has(m.stadt) && ["ausbau", "versteigerung", "drehkreuz"].includes(m.art)) || (m.art === "pleite" && m.aid && airlineVon(m.aid).groesse >= 3)
      // Versteigerungen anderswo: nur in Gegenden, in denen du fliegst, sonst wären es zu viele.
      || (m.art === "ausbau" && m.offen && regionen.has(L.STADT[m.stadt].r))).filter((m) => m.art !== "ziel");
    if (!wichtig.length) return;
    const preisinfo = wichtig.find(m => m.art === "assistenz" && m.text.startsWith("Preissteuerung"));
    const m = wichtig[wichtig.length - 1];
    if (preisinfo && !["mahnung", "letzte", "uebernahme"].includes(m.art)) {
      meldung("Preissteuerung: Neue Informationen zu deinen Strecken.", () => { if (!ui.modal) preissteuerungFenster(); });
      return;
    }
    if (["mahnung", "letzte", "aktienkauf"].includes(m.art)) ton("warnung");
    if (m.art === "ausbau" && m.offen && L.ausschreibung(st, m.stadt)) { meldung("🏗 " + m.text + " Antippen.", () => { if (!ui.modal) zeigeFlughafen(m.stadt); }); return; }
    if (m.art === "marktbeobachtung") { const f = ich().flotte.find((x) => x.linie && paarVon(x.linie) === m.markt); meldung("⚔️ " + m.text + (f ? " Antippen." : ""), () => { if (f && !ui.modal) zeigeLinie(f.id); }); return; }
    meldung((m.art === "aktienkauf" || m.art === "uebernahme" ? "💹 " : m.art === "mahnung" || m.art === "letzte" ? "⚠️ " : "📰 ") + m.text);
  }

  // Nach jeder eigenen Änderung: Karte und Anzeige neu, Ziele prüfen.
  function nachAktion() {
    heatCache = null;
    const z = L.zielPruefen(st);
    if (z) { ton("ziel"); meldung("🎯 Ziel geschafft: " + z.text + ". Belohnung " + geld(z.belohnung) + "."); }
    karteZeichnen(); hudAktualisieren(); speichern();
  }

  function endeSeite() {
    try { localStorage.removeItem(SPEICHER); } catch (e) { /* egal */ }
    infoSetzen(platz, null);
    fensterZu();
    ui.modal = false;
    const p = ich(), e = st.ende;
    const titel = e.grund === "uebernommen" ? "Übernommen von " + airlineVon(e.von).name : "Pleite";
    const text = e.grund === "uebernommen" ? airlineVon(e.von).name + " hat mehr als die Hälfte deiner Anteile gekauft. " : "Dein Konto war zu lange im Minus. ";
    feld.append(el("div", { class: "seite" },
      bild("air-ende") ? el("img", { class: "bg", src: bild("air-ende"), alt: "" }) : null,
      el("h1", {}, titel, el("small", { text: text + (st.manager ? st.manager.name + " und " : "") + p.name + (st.manager ? " haben " : " hat ") + (e.tag - 1) + " Tage durchgehalten." })),
      el("button", { class: "hauptknopf", text: "Neues Spiel", onclick: neuStart }),
      andereSpiele() ? el("button", { class: "nebenknopf", text: "💾 Anderes Spiel weiterspielen", onclick: () => { st = null; plaetzeSeite(); } }) : null));
  }

  // ---------- Start ----------
  const andereSpiele = () => { let z = 0; for (let n = 1; n <= PLAETZE; n++) if (n !== platz && platzInfo(n)) z++; return z; };
  function neuStart() {
    try { localStorage.removeItem(SPEICHER); } catch (e) { /* egal */ }
    infoSetzen(platz, null);
    st = null;
    startSeite();
  }
  let altHinweis = false;
  const GEGNER_KEY = "luftlinie-gegner";
  let gegnerWahl = "mittel";
  try { const g = localStorage.getItem(GEGNER_KEY); if (L.GEGNER[g]) gegnerWahl = g; } catch (e) { /* egal */ }
  function leeren() {
    feld.replaceChildren();
    feld.classList.remove("tafel-an");
    feld.classList.remove("planung");
    karte = null; tafelEl = null; fensterEl = null; planEl = null; auk = null;
    ui.tafel = null; ui.stadt = null; ui.fid = null; ui.zielWahl = null; ui.fenster = null; ui.modal = false;
  }
  function startSeite() {
    leeren();
    const seite = el("div", { class: "seite" });
    function zeichnen() {
      seite.replaceChildren(...[
        bild("air-start") ? el("img", { class: "bg", src: bild("air-start"), alt: "" }) : null,
        el("h1", {}, "Airlines", el("small", { text: "Fang klein an. Wer wird die größte Airline der Welt?" })),
        altHinweis ? el("div", { class: "neu-hinweis" },
          el("b", { text: "Willkommen in der Weltliga" }),
          el("small", { class: "blass", text: "Alle beginnen neu: Frühere Spielstände wurden gelöscht. Dein Manager-Profil bleibt." })) : null,
        el("div", { class: "gegnerwahl" },
          el("b", { text: "Wie gut sollen die Rivalen spielen?" }),
          el("div", { class: "gegner-reihe" }, Object.entries(L.GEGNER).map(([id, g], i) =>
            el("button", { class: "gegner" + (gegnerWahl === id ? " an" : ""), onclick: () => { gegnerWahl = id; try { localStorage.setItem(GEGNER_KEY, id); } catch (e) { /* egal */ } zeichnen(); } },
              el("span", { class: "gegner-stufe" }, [0, 1, 2].map((n) => el("i", { class: n <= i ? "voll" : "" }))),
              el("b", { text: g.name }), el("small", { text: g.text }))))),
        // Nur noch die Weltliga, man wählt bloß den Schwierigkeitsgrad (Florian, 2026-12-04).
        el("button", { class: "hauptknopf", text: "Neues Spiel starten ▶", onclick: () => {
          startWahl.kernnetz = true;
          startWahl.gruendermarkt = false;
          altHinweis = false;
          try { for (const k of SPEICHER_ALT) localStorage.removeItem(k); } catch (e) { /* egal */ }
          profilSeite(airlineWahl, startSeite, "Weiter ▶");
        } }),
        andereSpiele() ? el("button", { class: "nebenknopf", onclick: plaetzeSeite }, "💾 Gespeicherte Spiele (" + andereSpiele() + ")") : null].filter(Boolean));
    }
    zeichnen();
    feld.append(seite);
  }

  // Schritt 1: Welche Airline? 17 echte, nur die Farben zählen. Der Name ist änderbar.
  const startWahl = { airline: 0, name: null, basis: null };
  function airlineWahl() {
    leeren();
    const seite = el("div", { class: "seite start-seite" });
    if (startWahl.gruendermarkt || startWahl.kernnetz) {
      const eingabe = el("input", { class: "namensfeld", placeholder: "Name deiner Airline", maxlength: 28, value: startWahl.gruenderName || "" });
      const farbe = el("input", { type: "color", value: startWahl.gruenderFarbe || "#3572ac", "aria-label": "Airlinefarbe" });
      seite.append(el("h1", {}, "Gründe deine Airline"), eingabe, farbe,
        el("button", { class: "hauptknopf", text: "Startort wählen", onclick: () => {
          const name = eingabe.value.trim();
          if (!name || L.RIVALEN.some(r => r.name.toLowerCase() === name.toLowerCase()) || L.AIRLINES.some(a => a.name.toLowerCase() === name.toLowerCase())) {
            eingabe.setCustomValidity("Bitte wähle einen eigenen Airline-Namen."); eingabe.reportValidity(); return;
          }
          startWahl.gruenderName = name;
          startWahl.gruenderFarbe = farbe.value;
          homebaseWahl();
        } }), el("button", { class: "nebenknopf", text: "Zurück", onclick: startSeite }));
      eingabe.oninput = () => eingabe.setCustomValidity("");
      feld.append(seite);
      return;
    }
    const zeichnen = () => {
      const A = L.AIRLINES[startWahl.airline];
      const nameFeld = el("input", { class: "namensfeld", value: startWahl.name || A.name, maxlength: 28, oninput: (e) => { startWahl.name = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); } });
      seite.replaceChildren(
        el("button", { class: "kachel rundknopf zurueck-knopf", onclick: () => profilSeite(() => airlineWahl(), startSeite, "Weiter ▶"), "aria-label": "Zurück", text: "◀" }),
        el("h1", {}, "Welche Airline führst du?", el("small", { text: "Farben und Name gehören dir. Danach wählst du deinen regionalen Startort." })),
        el("div", { class: "aw-reihe" },
          el("div", { class: "aw-gitter" }, L.AIRLINES.map((a, i) => el("button", { class: "aw-kachel" + (i === startWahl.airline ? " an" : ""), style: { "--f1": a.farbe, "--f2": a.farbe2 }, onclick: () => { startWahl.airline = i; startWahl.name = null; startWahl.basis = null; zeichnen(); } },
            el("i"), el("span", { text: a.name })))),
          el("div", { class: "aw-vorschau" },
            el("div", { class: "aw-bild", style: { "--f1": A.farbe, "--f2": A.farbe2 } }, (lack.has("air-flugzeug-a320-" + A.kurz + ".png") ? el("img", { src: "../grafiken/lack/air-flugzeug-a320-" + A.kurz + ".png", alt: "" }) : el("span", { class: "ersatz", text: "✈️" }))),
            el("small", { class: "blass", text: "Name, änderbar" }), nameFeld,
            el("button", { class: "hauptknopf", text: "Weiter: Startort ▶", onclick: () => { startWahl.name = nameFeld.value.trim() || A.name; homebaseWahl(); } }))));
    };
    zeichnen();
    feld.append(seite);
  }

  function homebaseWahl() {
    leeren();
    const gruender = startWahl.gruendermarkt || startWahl.kernnetz;
    const spiel = L.neuesSpiel({ gruendermarkt: startWahl.gruendermarkt, kernnetz: startWahl.kernnetz,
      airline: gruender ? { name: startWahl.gruenderName, farbe: startWahl.gruenderFarbe } : startWahl.airline,
      name: gruender ? startWahl.gruenderName : startWahl.name, gegner: gegnerWahl,
      manager: lesen("luftlinie-manager", null), startort: "hamburg" });
    const orte = L.regionalstarts(spiel);
    const seite = el("div", { class: "seite start-seite" });
    let auswahl = orte.includes("hamburg") ? "hamburg" : orte[0];
    const zeichnen = () => {
      const region = L.STADT[auswahl].r;
      seite.replaceChildren(
        el("button", { class: "kachel rundknopf zurueck-knopf", onclick: airlineWahl, "aria-label": "Zurück", text: "◀" }),
        el("h1", {}, "Wo startest du?", el("small", { text: "Regionalbetrieb · Deine Homebase wählst du später an einem Weltdrehkreuz." })),
        el("div", { class: "segment klein" }, Object.keys(L.KONTINENTE).filter(r=>orte.some(id=>L.STADT[id].r===r)).map(r=>
          el("button", { class: r===region ? "an" : "", text:L.KONTINENTE[r], onclick:()=>{ auswahl=orte.find(id=>L.STADT[id].r===r); zeichnen(); } }))),
        el("div", { class: "hw-gitter" }, orte.filter(id=>L.STADT[id].r===region).map(id=>
          el("button", {class:"hw-ort"+(id===auswahl?" an":""),text:name(id),onclick:()=>{auswahl=id;zeichnen();}}))),
        el("button", { class: "hauptknopf", text:"In "+name(auswahl)+" starten", onclick:()=>{
          spiel.airlines[P].startort=auswahl; spiel.heimat=L.STADT[auswahl].r;
          losGehts(spiel,auswahl); speichern(); zeigeFlughafen(auswahl);
        }}));
    };
    if (auswahl) zeichnen();
    else seite.append(el("button",{class:"hauptknopf",text:"Neue Startnetze auslosen",onclick:homebaseWahl}));
    feld.append(seite);
  }

  function losGehts(s, ort) {
    st = s;
    einf = { gesehen: {}, aus: einf.aus }; schreiben(EINFUEHRUNG, einf);
    lackMerken();
    spielStarten(ort);
  }
  function spielStarten(ort) {
    leeren();
    const p = ich();
    const orte = p.flotte.filter((f) => f.linie).flatMap((f) => [f.linie.a, f.linie.b]);
    kameraPassend(gegend(ort || p.basis || p.startort || orte[0] || "frankfurt"));
    karteBauen();
    hudBauen();
    tempo(p.flotte.length ? 1 : 0);
    ui.letzterAbschluss = st.letzterTag && st.letzterTag.tag;
    ui.letzteMeldung = st.meldungen.length ? st.meldungen[st.meldungen.length - 1].id : 0;
  }
  // Kleines Fenster aus dem Menü: zwei Schalter, Töne und Hintergrundklang (der Knopf oben ist weg, Florian 2026-11-30).
  function tonFenster() {
    const alt = feld.querySelector(".tonfenster");
    if (alt) { alt.remove(); return; }
    if (!window.Ton) return;
    const T = window.Ton;
    const zeile = (zeichen, text, an, f) => el("button", { class: "ton-zeile" + (an ? " an" : ""), onclick: () => { f(); fenster.remove(); tonFenster(); } },
      el("span", { class: "gross-icon" }, icon(zeichen)), el("span", { text }), el("span", { class: "schieber" }, el("i")));
    const fenster = el("div", { class: "tonfenster" },
      zeile(T.an ? "🔊" : "🔇", "Töne", T.an, () => T.anSetzen(!T.an)),
      zeile("🎵", "Hintergrundklang", T.an && T.musik, () => { if (T.an && T.musik) T.musikSetzen(false); else { T.anSetzen(true); T.musikSetzen(true); } }));
    feld.append(fenster);
    // Tippen daneben schließt das Fenster.
    const weg = (e) => {
      if (fenster.isConnected && !fenster.contains(e.target)) fenster.remove();
      if (!fenster.isConnected) document.removeEventListener("pointerdown", weg, true);
    };
    document.addEventListener("pointerdown", weg, true);
  }

  const MANAGER_KEY = "luftlinie-manager";
  let profilEntwurf = null;
  function managerGesicht(m, gross) {
    const look = L.AUSSEHEN.find((a) => a.id === (m && m.aussehen)) || L.AUSSEHEN[0];
    return el("div", { class: "gesicht mgr-gesicht" + (gross ? " gross" : ""), style: { background: look.farbe } },
      bildEl("mgr-" + look.id, m && m.name ? m.name[0].toUpperCase() : "?"));
  }
  // weiter(m) bekommt das fertige Profil; zurueck() geht einen Schritt zurück.
  function profilSeite(weiter, zurueck, knopfText) {
    const m = profilEntwurf || (st && st.manager ? { ...st.manager } : lesen(MANAGER_KEY, null)) || { name: "", geschlecht: "frau", aussehen: "frau-1" };
    profilEntwurf = m;
    const seite = el("div", { class: "seite profil" });
    const fertig = () => !!L.managerPruefen(m);
    let knopf, vorschau, anredeEl;
    const oben = () => { vorschau.replaceWith(vorschau = managerGesicht(m, true)); textSetzen(anredeEl, fertig() ? L.anrede(L.managerPruefen(m)) : "Wie heißt du?"); knopf.disabled = !fertig(); };
    function zeichnen() {
      const looks = L.aussehenFuer(m.geschlecht);
      if (!looks.some((a) => a.id === m.aussehen)) m.aussehen = looks[0].id;
      vorschau = managerGesicht(m, true);
      anredeEl = el("b", { class: "profil-anrede" });
      knopf = el("button", { class: "hauptknopf", text: knopfText, onclick: () => {
        const neu = L.managerPruefen(m);
        if (!neu) return;
        schreiben(MANAGER_KEY, neu);
        profilEntwurf = null;
        seite.remove();
        weiter(neu);
      } });
      seite.replaceChildren(
        el("button", { class: "kachel rundknopf", onclick: () => { profilEntwurf = null; seite.remove(); zurueck(); }, style: { position: "absolute", left: "calc(6px + var(--sl))", top: "calc(6px + var(--st))", height: "38px", zIndex: 9 }, "aria-label": "Zurück", text: "◀" }),
        el("h1", {}, "Dein Profil", el("small", { text: "Du leitest die Airline. Wer bist du?" })),
        el("div", { class: "profil-reihe" },
          el("div", { class: "profil-links" }, vorschau, anredeEl),
          el("div", { class: "profil-rechts" },
            el("input", { class: "namensfeld", value: m.name, maxlength: 24, placeholder: "Vor- und Nachname", autocomplete: "name",
              oninput: (e) => { m.name = e.target.value; oben(); },
              onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); } }),
            el("div", { class: "segment" }, Object.entries(L.GESCHLECHTER).map(([id, g]) =>
              el("button", { class: m.geschlecht === id ? "an" : "", "data-geschlecht": id, text: g.name, onclick: () => { m.geschlecht = id; zeichnen(); } }))),
            el("div", { class: "looks" + (looks.length > 6 ? " viele" : "") }, looks.map((a, i) =>
              el("button", { class: "look" + (m.aussehen === a.id ? " an" : ""), "data-look": a.id, "aria-label": "Aussehen " + (i + 1), style: { background: a.farbe },
                onclick: () => { m.aussehen = a.id; zeichnen(); } }, bildEl("mgr-" + a.id, String(i + 1))))))),
        knopf);
      oben();
    }
    zeichnen();
    feld.append(seite);
  }

  // ---------- Einführung ----------
  // Florian (2026-11-29): "noch einführender". Der Spieler wird Schritt für Schritt an die Hand genommen:
  // - Touren: mehrere kurze Schritte hintereinander (Weiter-Knopf), die Uhr steht so lange.
  //   Ein Schritt kann auch auf eine Handlung warten ("Tippe auf ..."), dann geht es von selbst weiter.
  // - Hinweise: einzelne Tipps, wenn eine Funktion zum ersten Mal wichtig wird (erster Rivale auf der Linie, Konto im Minus ...).
  // Ein heller Rahmen zeigt, wovon die Rede ist, der Rest wird etwas dunkler. Jeder Tipp kommt nur einmal.
  // Ziele sind Funktionen, weil Fenster und Karte oft neu gebaut werden: der Tipp sucht sein Ziel jedes Mal neu.
  let tippEl = null, ringEl = null, tippZiel = null, tippSeite = null;
  let tour = null;   // { id, schritte, i, tempo }
  const zielVon = (z) => { try { const e = typeof z === "function" ? z() : z; return e && e.isConnected && e.getBoundingClientRect ? e : null; } catch (x) { return null; } };
  // Kleine Bildreihe im Tipp: Symbol und ein, zwei Wörter darunter (visuell statt Text).
  const bildReihe = (teile) => el("div", { class: "tipp-bilder" }, teile.map(([ic, t], i) => [i ? el("span", { class: "tipp-pfeil", text: "›" }) : null,
    el("span", { class: "tipp-bild" }, el("span", { class: "tipp-ic", text: ic }), el("small", { text: t }))]));
  // text, ziel (Element oder Funktion), opt: { seite, knopf, weiter, nr, bilder, ueberspringen, ohneRing }
  function tippZeigen(text, ziel, seite, knopf, opt) {
    opt = opt || {};
    tippWeg();
    tippZiel = ziel || null; tippSeite = seite || null;
    tippEl = el("div", { class: "tipp" + (opt.nr ? " tour" : "") },
      opt.nr ? el("div", { class: "tipp-nr" }, el("span", { class: "tipp-punkte" }, Array.from({ length: opt.nr[1] }, (_, i) => el("i", { class: i < opt.nr[0] ? "an" : "" })))) : null,
      el("div", { class: "tipp-text", text }),
      opt.bilder ? bildReihe(opt.bilder) : null,
      knopf || opt.ueberspringen ? el("div", { class: "tipp-knoepfe" },
        opt.ueberspringen ? el("button", { class: "tipp-leise", text: opt.ueberspringen, onclick: opt.beiUeberspringen || tourAus }) : null,
        knopf ? el("button", { text: knopf, onclick: opt.weiter || tippWeg }) : null) : null);
    feld.append(tippEl);
    if (!opt.ohneRing && zielVon(ziel)) { ringEl = el("div", { class: "fokus-ring" + (opt.dunkel === false ? " hell" : "") }); feld.append(ringEl); }
    tippAusrichten();
  }
  function tippAusrichten() {
    if (!tippEl) return;
    const f = feld.getBoundingClientRect();
    const ziel = zielVon(tippZiel);
    let r = null;
    if (ziel) {
      const b = ziel.getBoundingClientRect();
      r = { x: (b.left - f.left) / ui.skala, y: (b.top - f.top) / ui.skala, w: b.width / ui.skala, h: b.height / ui.skala };
      if (r.w < 1 && r.h < 1) r = null;
    }
    if (ringEl) {
      ringEl.style.display = r ? "" : "none";
      if (r) { const rand = 4; Object.assign(ringEl.style, { left: r.x - rand + "px", top: r.y - rand + "px", width: r.w + 2 * rand + "px", height: r.h + 2 * rand + "px" }); }
    }
    const tw = tippEl.offsetWidth, th = tippEl.offsetHeight;
    let x, y, seite = tippSeite;
    if (!r) { x = FELD_B / 2 - tw / 2; y = FELD_H / 2 - th / 2; seite = "mitte"; }
    else {
      // Seite von selbst wählen, wenn keine passt: dort, wo Platz ist.
      const passt = { unten: r.y + r.h + th + 14 < FELD_H, oben: r.y - th - 14 > 0, links: r.x - tw - 14 > 0, rechts: r.x + r.w + tw + 14 < FELD_B };
      if (!seite || !passt[seite]) seite = ["unten", "oben", "links", "rechts"].find((s) => passt[s]) || "unten";
      if (seite === "links") { x = r.x - tw - 12; y = r.y + r.h / 2 - 20; }
      else if (seite === "rechts") { x = r.x + r.w + 12; y = r.y + r.h / 2 - 20; }
      else if (seite === "oben") { x = r.x + r.w / 2 - 34; y = r.y - th - 12; }
      else { x = r.x + r.w / 2 - 34; y = r.y + r.h + 12; }
    }
    x = Math.max(6, Math.min(FELD_B - tw - 6, x)); y = Math.max(6, Math.min(FELD_H - th - 6, y));
    tippEl.className = tippEl.className.replace(/ ?pfeil-\w+/g, "") + (seite === "mitte" ? "" : " pfeil-" + { unten: "oben", oben: "unten", links: "rechts", rechts: "links" }[seite]);
    // Der Pfeil zeigt auf die Mitte des Ziels, auch wenn der Tipp am Rand anstößt.
    if (r) tippEl.style.setProperty("--pfeil", (seite === "links" || seite === "rechts" ? Math.max(10, Math.min(th - 18, r.y + r.h / 2 - y - 6)) : Math.max(12, Math.min(tw - 22, r.x + r.w / 2 - x - 6))) + "px");
    tippEl.style.left = x + "px"; tippEl.style.top = y + "px";
  }
  function tippWeg() {
    if (tippEl) tippEl.remove();
    if (ringEl) ringEl.remove();
    tippEl = null; ringEl = null; tippZiel = null;
  }

  // Touren
  function tourStarten(id, schritte) {
    if (einf.aus || tour || einf.gesehen[id]) return false;
    schritte = schritte.filter((s) => !s.wenn || s.wenn());
    if (!schritte.length) return false;
    einf.gesehen[id] = true; schreiben(EINFUEHRUNG, einf);
    // Die Uhr steht von selbst, solange ein Tipp offen ist (uhrSteht).
    tour = { id, schritte, i: 0 };
    tourZeigen();
    return true;
  }
  function tourZeigen() {
    const s = tour.schritte[tour.i], n = tour.schritte.length, letzter = tour.i === n - 1;
    if (s.vorher) s.vorher();
    tippZeigen(typeof s.text === "function" ? s.text() : s.text, s.ziel, s.seite, s.warten ? null : letzter ? s.knopf || "Verstanden" : "Weiter", {
      nr: n > 1 ? [tour.i + 1, n] : null, bilder: s.bilder, weiter: tourWeiter, dunkel: s.dunkel,
      // Wer das Spiel kennt, schaltet die Einführung ganz ab. Wartet ein Schritt auf eine Handlung, geht es auch ohne weiter.
      ueberspringen: tour.i === 0 && tour.id === "start" ? "Ich kenne das Spiel" : s.warten && tour.id !== "start" ? "Später" : null,
      beiUeberspringen: tour.i === 0 && tour.id === "start" ? tourAus : tourEnde,
    });
  }
  function tourWeiter() {
    if (!tour) return tippWeg();
    if (tour.i < tour.schritte.length - 1) { tour.i++; tourZeigen(); } else tourEnde();
  }
  function tourEnde() {
    const t = tour;
    tour = null; tippWeg();
    if (t && t.danach) t.danach();
  }
  function tourAus() { einf.aus = true; schreiben(EINFUEHRUNG, einf); tourEnde(); }
  // Etwas ist passiert (Linie angelegt, Flughafen geöffnet ...). Wartet die Tour darauf, geht es weiter.
  function tourEreignis(art) {
    if (!tour) return;
    const j = tour.schritte.findIndex((s, k) => k >= tour.i && s.warten === art);
    if (j < 0) return;
    tour.i = j;
    tourWeiter();
  }
  // Ein einzelner Hinweis, wenn eine Funktion zum ersten Mal wichtig wird. Läuft gerade etwas anderes, kommt er später.
  function hinweis(id, text, ziel, opt) {
    opt = opt || {};
    if (einf.aus || einf.gesehen[id] || tour || tippEl || !st || !ich().flotte.some((f) => f.linie)) return false;   // erst nach der ersten Linie
    if (ui.modal && !opt.imFenster) return false;
    if (ziel && !zielVon(ziel) && !opt.ohneZiel) return false;
    einf.gesehen[id] = true; schreiben(EINFUEHRUNG, einf);
    tippZeigen(text, ziel, opt.seite, opt.knopf || "OK", { bilder: opt.bilder, dunkel: opt.dunkel });
    return true;
  }

  // ---------- Die Einführung im Einzelnen ----------
  const imFenster = (sel, n) => () => fensterEl && (n ? fensterEl.querySelectorAll(sel)[n] : fensterEl.querySelector(sel));
  const inTafel = (sel) => () => tafelEl && tafelEl.querySelector(sel);
  const stadtPunkt = (id) => () => karte && karte.staedte.querySelector('[data-stadt="' + id + '"]');

  // 0. Ganz am Anfang: die Homebase. Die Karte steht am Heimatflughafen, die Tafel rechts zeigt ihn von oben.
  function tourHomebase() {
    const p = ich(), ort = name(p.basis);
    const willkommen = "Willkommen" + (st.manager ? ", " + L.anrede(st.manager) : "") + "! ";
    const ok = tourStarten("start", [
      { text: willkommen + ort + " ist deine Homebase: dein einziges Drehkreuz. Hier stehen dein Hauptquartier und dein eigener Flugsteig.",
        bilder: [["🏢", "Hauptquartier"], ["🛫", "eigener Flugsteig"], ["✈️", "deine Linien"]] },
      { ziel: inTafel(".draufsicht"), seite: "rechts", text: "Der Flughafen von oben. Rechts am Terminal steht dein eigener Flugsteig: der Arm in deiner Farbe gehört nur dir und kostet keine Miete. Jedes Flugzeug, das hier startet, braucht ein Gate. Du beginnst mit zwei, mit dem Plus vorne baust du eins an." },
      { ziel: inTafel(".hq-oeffnen"), seite: "rechts", text: "Im Hauptquartier baust du deine Airline aus: Platz für mehr Flugzeuge, bessere Sitze, Küche, Wartung, Analyse. Am Anfang reicht das kleine Büro." },
      { ziel: inTafel(".rz-oeffnen"), seite: "links", text: "Hier siehst du, wohin die Leute ab " + ort + " reisen wollen, wer sie sind und wer dort schon fliegt." },
      { ziel: inTafel(".fh-los"), seite: "links", knopf: "Los geht's", text: "Jetzt du: Tippe auf „Erste Linie“ und such dir auf der Karte ein Ziel aus. Grüne Ziele lohnen sich am ehesten." },
    ]);
    if (ok) tour.tafel = true;
    return ok;
  }
  // 1. Bei der Planung der ersten Linie, sobald Ziel und Flugzeug gewählt sind: jeder Teil kurz erklärt, dann der Knopf.
  function tourErsteLinie() {
    const imPlan = (sel) => () => planEl && planEl.querySelector(sel);
    tourStarten("erste-linie", [
      { text: "So entsteht eine Linie: Ziel antippen, Flugzeug wählen, eröffnen. Bei jeder Landung verdienst du Geld.",
        bilder: [["🎯", "Ziel"], ["✈️", "Flugzeug"], ["💶", "Preis"]] },
      { ziel: imPlan(".pl-balken"), seite: "links", text: "Die Kabine von oben: So viele Sitze werden voraussichtlich belegt. Gold ist sicher, hell vielleicht. Am Anfang ist das grob geschätzt, eine Analyse-Abteilung schätzt später genauer." },
      { ziel: imPlan(".pl-flieger"), seite: "oben", text: "Unten wischst du durch die Flugzeuge. Unter jedem steht, wie viele Gäste es hier hätte. Grün passt gut, rot lohnt kaum." },
      { ziel: imPlan(".pl-kacheln"), seite: "links", text: "Sitze, Preis und Plätze sind schon nach der Empfehlung eingestellt. Antippen, wenn du etwas ändern willst. Die Spanne oben rechnet sofort mit." },
      { ziel: imPlan(".pl-los"), seite: "oben", warten: "linie", text: "Jetzt du: Tippe auf „Linie eröffnen“. Du kaufst das Flugzeug, und die Linie startet." },
    ]);
  }
  // Das Hauptquartier, beim ersten Öffnen.
  function tourHq() {
    if (ui.hqReiter !== "zentrale") return;
    const ok = tourStarten("hq-tour", [
      { ziel: imFenster(".hb-links"), seite: "rechts", text: "Dein Hauptquartier. Die Stufe bestimmt, wie viele Flugzeuge du haben darfst. Ein Ausbau schaltet außerdem bessere Abteilungen frei." },
      { ziel: imFenster(".hb-liste"), seite: "links", text: "Die Abteilungen. Jede hat Stufen und kostet Unterhalt. Tippe eine an: Du siehst erst Preis, laufende Kosten und Nutzen und entscheidest dann.",
        bilder: [["⛽", "Tanklager"], ["🏗", "Wartung"], ["📋", "Analyse"], ["🏦", "Finanzen"]] },
      { ziel: imFenster(".reiter"), seite: "unten", text: "Oben wechselst du zu Flugsteig, Kabine und Küche. Bessere Sitze und besseres Essen machen Gäste zufriedener, und du kannst mehr verlangen." },
    ]);
    if (ok) tour.fenster = "hq";
  }
  // 2. Nach der ersten Linie: die Karte und die Leiste oben, dann einmal einen Flughafen antippen.
  function tourKarte(fid) {
    const f = L.flugzeugVon(ich(), fid);
    const a = f && f.linie ? f.linie.a : null;
    tourStarten("karte", [
      { ziel: () => karte && karte.schilder.querySelector(".preis-schild"), text: "Geschafft! Dein Flugzeug fliegt jetzt hin und her, so oft es geht. Die Zahl auf der Linie ist dein Gewinn am Tag.",
        bilder: [["🪙", "grün: lohnt"], ["⚠️", "rot: Verlust"]] },
      { ziel: () => karte && karte.schilder.querySelector(".preis-schild"), text: "Tippst du eine Linie an, öffnet sie sich groß: wie voll das Flugzeug ist, der Ticketpreis, die Sitze und die Plätze. Alles lässt sich dort jederzeit ändern." },
      { ziel: () => hud.geldK, vorher: () => { if (ui.tafel) tafelZu(); }, text: "Dein Geld. Bei jeder Landung kommt der Ticketpreis sofort dazu, du siehst den Betrag kurz am Flughafen. Antippen öffnet „Meine Airline“." },
      { ziel: () => hud.tempo, text: "Tippe auf die Uhr, um zwischen Pause, 1× und 2× zu wechseln. Ein Spieltag dauert bei 1× 20 Sekunden und bei 2× 10 Sekunden. In offenen Fenstern pausiert das Spiel." },
      { ziel: () => hud.ziel, seite: "oben", text: () => { const z = L.zielStand(st); return "Dein nächstes Ziel" + (z ? ": " + z.text : "") + ". Schaffst du es, gibt es Geld. Antippen zeigt dir den Weg."; } },
      { ziel: () => hud.flotte, text: "Deine Flotte: alle Flugzeuge und Linien auf einen Blick." },
      { ziel: () => hud.hq, text: "Dein Hauptquartier: Hier baust du aus, sobald Geld da ist. Schau bald hinein." },
      { ziel: a ? stadtPunkt(a) : null, wenn: () => !!a, warten: "flughafen", text: "Tippe jetzt auf " + (a ? name(a) : "einen Flughafen") + ". Du siehst den Flughafen von oben." },
    ]);
  }
  // 3. Der erste Flughafen von oben.
  function tourFlughafen() {
    const ok = tourStarten("flughafen", [
      { ziel: inTafel(".draufsicht"), seite: "rechts", text: "Der Flughafen von oben. Oben die Gates am Terminal, unten das Vorfeld. Deine Plätze sind gold umrandet. Außerhalb ihrer Homebase teilen sich alle Airlines die Plätze.",
        bilder: [["🚪", "Gate"], ["🅿️", "Vorfeld"]] },
      { ziel: inTafel(".fh-links"), seite: "rechts", text: "Wie viele Plätze frei sind und was einer am Tag kostet. An großen Flughäfen ist die Miete viel höher." },
      { ziel: inTafel(".fh-bau"), seite: "rechts", text: "Ist ein Flughafen voll, bekommt er einen roten Ring. Bleibt er eine Woche voll, wird ausgebaut, und das neue Gate wird versteigert." },
      { ziel: inTafel(".fh-rechts"), seite: "rechts", text: "Wer hier noch steht, mit der Zahl der Plätze. Schließt du den Flughafen, siehst du ihre Linien gestrichelt auf der Karte." },
      { ziel: inTafel(".fh-los"), seite: "oben", knopf: "Los geht's", text: "Das war's fürs Erste. Sammle Geld und eröffne dann mit „+ Neue Linie“ die nächste, hier oder unten links auf der Karte. Alles Weitere erklärt das Spiel, sobald es wichtig wird." },
    ]);
    if (ok) tour.tafel = true;
    return ok;
  }
  // 4. Die Börse, beim ersten Öffnen.
  function tourBoerse() {
    const ok = tourStarten("boerse-tour", [
      { ziel: imFenster(".bo-liste"), seite: "rechts", text: "Jede Airline ist eine Aktiengesellschaft. Links stehen alle, mit dem Kurs der letzten 30 Tage." },
      { ziel: imFenster(".besitz"), text: "Wem gehört die Airline? Jede Farbe ist ein Besitzer. Wer mehr als " + L.REGELN.mehrheit + " % hat, dem gehört sie.",
        bilder: [["💹", "Anteile kaufen"], ["🪙", "Dividende jede Woche"], ["🏆", "ab " + L.REGELN.mehrheit + " %: deine"]] },
      { ziel: imFenster(".bo-detail .regler"), seite: "oben", text: "Hier wählst du, wie viel du kaufst oder verkaufst. Für deine Anteile bekommst du jede Woche einen Teil vom Gewinn." },
      { ziel: imFenster(".bo-zeile"), seite: "rechts", text: "Deine eigene Aktie. Verkaufen bringt schnell Geld. Aber behalte mehr als " + L.REGELN.mehrheit + " %, sonst kann ein Rivale dich übernehmen." },
      { ziel: imFenster(".bo-sort"), seite: "rechts", text: "Hier sortierst du die Liste: nach Marktwert, nach dem Kurs der letzten 30 Tage oder nach deinem Anteil." },
    ]);
    if (ok) tour.fenster = "boerse";
  }

  // Hinweise, wenn etwas zum ersten Mal wichtig wird. Läuft im Takt der Anzeige, zeigt höchstens einen auf einmal.
  function hinweisePruefen() {
    if (!st || einf.aus || tour || tippEl || ui.modal || ui.zielWahl || finger.size) return;
    const p = ich(), tag = L.tagVon(st), rg = L.rechnung(st);
    const linien = p.flotte.filter((f) => f.linie);
    if (!linien.length) return;
    const R = L.REGELN;
    if (st.pleite.stufe && hinweis("minus", "Dein Konto ist im Minus! Bleibt es ein paar Tage so, ist die Airline pleite. Hilfe: einen Kredit nehmen, ein Flugzeug oder Anteile verkaufen.", () => hud.warn.firstChild,
      { bilder: [["🏦", "Kredit"], ["✈️", "Flugzeug verkaufen"], ["💹", "Anteile verkaufen"]] })) return;
    const fremd = Object.entries(st.aktien[P].halter).filter(([w]) => w !== P && w !== "boerse").sort((x, y) => y[1] - x[1])[0];
    if (fremd && fremd[1] >= 30 && hinweis("gefahr", airlineVon(fremd[0]).name + " kauft deine Aktien! Ab " + R.mehrheit + " % gehört ihr deine Airline, dann ist das Spiel aus. Kauf Anteile zurück.", () => hud.warn.firstChild)) return;
    if (tag >= 2 && st.letzterTag && hinweis("erster-tag", "Der erste Tag ist vorbei. Unter deinem Geld steht, was gestern nach allen Kosten übrig blieb.", () => hud.geldK)) return;
    const frei = L.freieFlugzeuge(p).length;
    if (frei && hinweis("frei", "Ein Flugzeug steht ohne Linie. Die Zahl am Knopf zeigt es. Gib ihm in der Flotte eine neue Linie oder verkauf es.", () => hud.flotte)) return;
    // Rot, voll, Rivale: an der ersten passenden Linie.
    for (const f of linien) {
      const e = rg.linien[f.id];
      if (!e || tag < 3) continue;
      const s = strecke2(f.linie.a, f.linie.b);
      if (e.gewinn < -2000 && hinweis("verlust", "Rot heißt Verlust: " + s + " kostet mehr, als sie bringt. Probier einen anderen Preis oder Platz, oder stell die Linie ein.", () => hud.flotte)) return;
      if (e.auslastung > 0.97 && hinweis("voll", s + " ist immer voll. Ein zweites Flugzeug auf der Strecke oder ein höherer Preis bringt mehr.", () => hud.flotte)) return;
      const rivalen = (rg.angebote[[f.linie.a, f.linie.b].sort().join("|")] || []).filter((x) => x.aid !== P);
      if (rivalen.length && hinweis("rivale", airlineVon(rivalen[0].aid).name + " fliegt jetzt auch " + s + ". Die Gäste teilen sich auf. Öffne die Linie und tippe auf „Vergleich“.", () => hud.flotte,
        { bilder: [["💶", "Preis"], ["⭐", "Qualität"], ["🚪", "Gate"]] })) return;
    }
    const billigstes = Math.min(...Object.values(L.TYPEN).map((t) => t.preis));
    if (linien.length === 1 && tag >= 3 && p.geld >= billigstes && hinweis("zweite-linie", "Du hast genug Geld für ein zweites Flugzeug. Tippe auf „+ Neue Linie“.", () => hud.neu, { seite: "oben" })) return;
    const g = L.flottenGrenze(st, P);
    if (g.max - g.jetzt <= 1 && Number.isFinite(g.max) && hinweis("hq-voll", "Dein Hauptquartier reicht für " + g.max + " Flugzeuge, du hast " + g.jetzt + ". Für mehr baust du es aus.", () => hud.hq)) return;
    if (linien.some((f) => { const w = L.wartung(st, P, f.id); return w && w.inWartungBis; }) && hinweis("wartung", "Ein Flugzeug steht gerade in der Wartung und fliegt nicht. Das passiert regelmäßig. Eine eigene Wartungshalle im Hauptquartier macht es seltener und kürzer.", () => hud.hq)) return;
    if (linien.length >= 2 && tag >= 5 && !stufeVon("analyse") && hinweis("analyse", "Tipp: Die Analyse-Abteilung im Hauptquartier untersucht eine Strecke und empfiehlt die Sitzverteilung. Sie schätzt auch neue Linien genauer.", () => hud.hq)) return;
    // Die Börse erst erklären, wenn man sie auch öffnen kann: ab 20 Flugzeugen (Florian, 2026-12-01).
    if (!stufeVon("finanzen") && !L.abteilungSperre(p, "finanzen") && hinweis("boerse-frei", "Ab " + R.finanzenAbFlotte + " Flugzeugen gibt es die Finanzabteilung, jetzt kannst du sie im Hauptquartier bauen. Sie öffnet die Börse: Du kaufst Anteile von Rivalen, und sie von dir.", () => hud.hq,
      { bilder: [["💹", "Anteile kaufen"], ["🪙", "Dividende"], ["🏆", "ab " + R.mehrheit + " %: übernommen"]] })) return;
    if (linien.length >= 3 && stufeVon("eco") < 2 && !stufeVon("kueche") && hinweis("kabine", "Bessere Sitze und eine Küche machen deine Gäste zufriedener, und du kannst höhere Preise verlangen. Beides findest du im Hauptquartier.", () => hud.hq,
      { bilder: [["💺", "Sitze"], ["🍽", "Küche"]] })) return;
    if (st.berichte && st.berichte.length && hinweis("woche", "Die erste Woche ist um. Im Menü findest du den Wochenbericht und die Statistik.", () => hud.menue)) return;
    const voll = [...new Set(linien.flatMap((f) => [f.linie.a, f.linie.b]))].find((s) => L.istVoll(st, s));
    if (voll && hinweis("voll-fh", name(voll) + " ist voll, siehst du den roten Ring? Dort geht keine neue Linie. Bleibt es eine Woche so, wird ausgebaut.", stadtPunkt(voll))) return;
  }


  // ---------- Los ----------
  // Beim Öffnen meldet iOS manchmal erst falsche Maße (Hochformat-Ränder, zu kleine Höhe) und schickt danach
  // kein "resize" mehr. Deshalb: bei jedem Anlass und zusätzlich jede halbe Sekunde nachsehen, ob die Maße
  // noch stimmen, und nur dann neu skalieren (kostet sonst nichts).
  let masse = "";
  function masseHolen() {
    const cs = getComputedStyle(rahmen);
    return [innerWidth, innerHeight, rahmen.clientWidth, rahmen.clientHeight, cs.paddingLeft, cs.paddingRight, cs.paddingTop, cs.paddingBottom].join("|");
  }
  function skalierenWennNoetig() {
    const neu = masseHolen();
    if (neu === masse) return;
    masse = neu;
    skalieren();
    if (karte) kameraSetzen();
  }
  const baldNachsehen = () => { skalierenWennNoetig(); for (const t of [100, 300, 700, 1500]) setTimeout(skalierenWennNoetig, t); };
  window.addEventListener("resize", baldNachsehen);
  window.addEventListener("orientationchange", baldNachsehen);
  window.addEventListener("pageshow", baldNachsehen);
  window.addEventListener("focus", baldNachsehen);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) baldNachsehen(); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", baldNachsehen);
  if (window.ResizeObserver) new ResizeObserver(skalierenWennNoetig).observe(rahmen);
  setInterval(skalierenWennNoetig, 500);
  document.addEventListener("visibilitychange", () => { if (document.hidden) speichern(); });
  window.addEventListener("pagehide", speichern);
  masse = masseHolen();
  skalieren();
  baldNachsehen();

  // Android: Die Zurück-Taste schließt erst ein offenes Fenster oder eine Tafel. Auf der freien Karte heißt
  // der erste Druck "Nochmal zum Beenden", erst der zweite verlässt die App (gespeichert wird vorher).
  if (/Android/.test(navigator.userAgent)) {
    let wiederSeit = null;
    const vormerken = () => { try { history.pushState({ airlines: 1 }, ""); } catch (e) { /* egal */ } };
    vormerken();
    window.addEventListener("popstate", () => {
      clearTimeout(wiederSeit);
      if (fensterEl) {
        const zu = fensterEl.querySelector('.kopf .zu[aria-label="Schließen"]') || fensterEl.querySelector('.kopf .zu[aria-label="Zurück"]');
        if (zu) zu.click();
        vormerken();
      } else if (tafelEl) { tafelZu(); vormerken(); }
      else {
        speichern();
        if (st) meldung("Nochmal „Zurück“ zum Beenden");
        wiederSeit = setTimeout(vormerken, 3000);
      }
    });
  }

  // ---------- Tippen zuverlässig ----------
  // Auf dem iPhone geht ein Tipp verloren, wenn der Knopf zwischen Berühren und Loslassen neu gebaut wird
  // (die Uhr läuft weiter und baut Tafeln und Anzeigen neu). Darum:
  // 1. Solange ein Finger liegt, baut das Spiel Tafeln nicht von selbst neu (wennFingerWeg).
  // 2. Ging ein Tipp trotzdem verloren, holt das Spiel ihn am selben Knopf nach.
  const KNOPF = "button";
  const knopfSig = (k) => k.className + "|" + (k.getAttribute("aria-label") || "") + "|" + (k.textContent || "").trim().slice(0, 80);
  // Wichtig (iPhone): In den Finger-Handlern selbst keine Zeitschalter (setTimeout) starten. Safari wartet bei einem Tipp
  // auf kurze Zeitschalter, die währenddessen gestartet werden, und verwirft den Klick, wenn sich derweil etwas
  // Sichtbares ändert (und auf der laufenden Karte ändert sich immer etwas). Darum läuft alles Spätere im Bildtakt (fingerTakt).
  function wennFingerWeg(f) {
    if (!finger.size && performance.now() - fingerWegSeit > 350) { f(); return; }
    if (!fingerAufgaben.includes(f)) fingerAufgaben.push(f);
  }
  // Läuft in jedem Bild (schleife).
  function fingerTakt(jetzt) {
    // Falls ein Loslassen nie ankommt (App im Hintergrund o. Ä.): alte Finger vergessen, damit nichts liegen bleibt.
    for (const [id, f] of finger) if (jetzt - f.t > 4000) { finger.delete(id); fingerWegSeit = jetzt; }
    // Zurückgestellte Neubauten: etwas nach dem Loslassen, damit der Klick vorher ankommt.
    if (fingerAufgaben.length && !finger.size && jetzt - fingerWegSeit > 350) {
      const a = fingerAufgaben; fingerAufgaben = [];
      for (const f of a) f();
    }
    // Verlorene Tipps nachholen.
    if (offeneTipps.length) {
      const reif = offeneTipps.filter((o) => jetzt - o.t > 180);
      offeneTipps = offeneTipps.filter((o) => jetzt - o.t <= 180);
      for (const o of reif) tippNachholen(o);
    }
  }
  function tippNachholen(o) {
    const f = o.f;
    if (klickZahl !== f.klicks) return;                           // der Tipp ist angekommen
    let k = null;
    if (f.knopf.isConnected && f.ziel && !f.ziel.isConnected) k = f.knopf;     // nur der Inhalt des Knopfs wurde neu gebaut
    else if (!f.knopf.isConnected) {                              // der ganze Knopf wurde neu gebaut: denselben an derselben Stelle suchen
      const da = document.elementFromPoint(o.x, o.y);
      const neu = da && da.closest(KNOPF);
      if (neu && knopfSig(neu) === f.sig) k = neu;
    }
    if (!k || k.disabled) return;
    nachgeholt = { knopf: k, alt: f.knopf, t: performance.now() };
    k.click();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { finger.clear(); offeneTipps = []; } });
  document.addEventListener("pointerdown", (e) => {
    const ziel = e.target instanceof Element ? e.target : null;
    const knopf = ziel && ziel.closest(KNOPF);
    nachgeholt = null;                                            // ein neuer Tipp ist ein neuer Tipp
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), ziel, knopf, sig: knopf ? knopfSig(knopf) : "", klicks: klickZahl });
  }, true);
  document.addEventListener("click", (e) => {
    // Ein echter Klick, der nach dem Nachholen doch noch kommt, darf nicht ein zweites Mal wirken.
    if (e.isTrusted && nachgeholt && performance.now() - nachgeholt.t < 700 && (nachgeholt.knopf.contains(e.target) || (nachgeholt.alt && nachgeholt.alt.contains(e.target)))) {
      e.stopImmediatePropagation(); e.preventDefault(); nachgeholt = null; return;
    }
    klickZahl++;
  }, true);
  function fingerHoch(e, abgebrochen) {
    const f = finger.get(e.pointerId);
    finger.delete(e.pointerId);
    const jetzt = performance.now();
    if (!finger.size) fingerWegSeit = jetzt;
    if (abgebrochen || !f || !f.knopf || e.pointerType === "mouse") return;
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 12 || jetzt - f.t > 1000) return;
    offeneTipps.push({ f, x: e.clientX, y: e.clientY, t: jetzt });   // nur merken, geprüft wird im Bildtakt
  }
  document.addEventListener("pointerup", (e) => fingerHoch(e, false), true);
  document.addEventListener("pointercancel", (e) => fingerHoch(e, true), true);

  // Kein Seitenzoom wie im Browser (Zwei-Finger, Doppeltipp, Strg+Rad). Die Karte zoomt weiter über ihre eigenen Gesten.
  for (const art of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(art, (e) => e.preventDefault(), { passive: false });
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 || e.scale && e.scale !== 1) e.preventDefault(); }, { passive: false });
  document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
  window.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

  // Neue Version: regelmäßig nachsehen, auf Knopfdruck laden.
  const VERSION = (document.querySelector('meta[name="luftlinie-version"]') || {}).content || "";
  let updateEl = null;
  function updatePruefen() {
    if (!VERSION || VERSION.startsWith("__") || updateEl) return;
    fetch("../version.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => {
      if (!v || !v.version || v.version === VERSION || updateEl) return;
      updateEl = el("div", { class: "update" }, el("span", { text: "🔄 Neue Version da" }),
        el("button", { text: "Jetzt laden", onclick: () => { speichern(); location.replace(location.pathname + "?u=" + encodeURIComponent(v.version)); } }));
      document.body.appendChild(updateEl);
    });
  }
  setTimeout(updatePruefen, 3000);
  setInterval(updatePruefen, 120000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { updatePruefen(); landNeuZeichnen(); } });
  window.addEventListener("pageshow", (e) => { if (e.persisted) landNeuZeichnen(); });
  // Safari zeichnet große Pfade nach dem Zurückkehren manchmal nicht neu: das Land einmal frisch einsetzen.
  function landNeuZeichnen() {
    if (!karte) return;
    const alt = karte.svg.querySelector(".landschaft");
    if (alt) alt.replaceWith(alt.cloneNode(true));
  }

  // Spielen nur als App vom Home-Bildschirm (Florians Wunsch). Im Browser kommt eine Anleitung.
  function alsAppGestartet() {
    if (window.luftlinieAlsApp) return window.luftlinieAlsApp();   // gemeinsame Erkennung in airline-laden.js
    if (window.navigator.standalone === true) return true;
    if (window.matchMedia && (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches)) return true;
    try { if (localStorage.getItem("luftlinie-entwickler") === "1") return true; } catch (e) {}
    return false;
  }
  function anleitungZeigen() {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    const samsung = /SamsungBrowser/.test(ua);
    const schritte = ios ? [
      ["📤", "Tippe unten auf „Teilen“"],
      ["📲", "Wähle „Zum Home-Bildschirm“"],
      [null, "Tippe auf „Hinzufügen“ und starte Airlines über das neue Symbol"],
    ] : android ? [
      ["⋮", samsung ? "Tippe unten rechts auf das Menü ☰" : "Tippe in Chrome oben rechts auf das Menü ⋮"],
      ["📲", "Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“"],
      [null, "Starte Airlines über das neue Symbol auf dem Startbildschirm"],
    ] : [
      ["📲", "Öffne diese Seite auf deinem Handy (iPhone: Safari, Android: Chrome)"],
      ["📤", "iPhone: „Teilen“ und „Zum Home-Bildschirm“. Android: Menü ⋮ und „App installieren“"],
      [null, "Starte Airlines über das neue Symbol"],
    ];
    // Android: Chrome bietet das Installieren direkt an, dann reicht ein Knopf.
    const knopf = el("button", { class: "anleitung-knopf", hidden: true, text: "Airlines installieren", onclick: () => {
      const e = window.luftlinieInstallieren;
      if (!e) return;
      e.prompt();
      (e.userChoice || Promise.resolve()).then(() => { window.luftlinieInstallieren = null; knopf.hidden = true; oder.hidden = true; });
    } });
    const oder = el("p", { class: "anleitung-oder", hidden: true, text: "oder von Hand:" });
    const knopfZeigen = () => { if (window.luftlinieInstallieren) { knopf.hidden = false; oder.hidden = false; } };
    document.addEventListener("luftlinie-installierbar", knopfZeigen);
    document.body.classList.add("anleitung-an");
    document.body.append(el("div", { class: "anleitung" },
      el("img", { class: "anleitung-logo", src: "../app-icon-180.png", alt: "" }),
      el("h1", { text: "Airlines installieren" }),
      el("p", { text: android ? "Airlines läuft nur als App auf deinem Startbildschirm. So geht's:" : "Airlines läuft nur als App auf deinem Home-Bildschirm. So geht's:" }),
      knopf, oder,
      el("ol", {}, schritte.map(([ic, text], i) => el("li", {},
        el("span", { class: "nr", text: String(i + 1) }),
        ic ? el("span", { class: "anleitung-ic", text: ic }) : el("img", { class: "anleitung-ic klein-logo", src: "../app-icon-180.png", alt: "" }),
        el("span", { class: "anleitung-text", text }))))));
    knopfZeigen();
  }


  // Erst wenn alle Grafiken offline da sind (airline-laden.js), geht es los.
  (window.luftlinieBereit || Promise.resolve()).then(() => fetch("../grafiken/vorhanden.json", { cache: "no-cache" })).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((liste) => {
    for (const n of liste) dateien.add(n);
    return fetch("../grafiken/lack.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  }).then((lacke) => {
    for (const n of lacke) lack.add(n);
    const bereit = () => { if (window.luftlinieLaeuft) window.luftlinieLaeuft(); };
    if (!alsAppGestartet()) { anleitungZeigen(); bereit(); return; }
    try {
      const alt = lesen(SPEICHER, null);
      st = alt ? L.laden(alt) : null;
      if (st && st.version !== 6) st = null;
      try {
        altHinweis = !st && SPEICHER_ALT.some((k) => !!localStorage.getItem(k));
        for (const k of SPEICHER_ALT) localStorage.removeItem(k);
      } catch (e) { /* egal */ }
      if (st && !st.ende) { spielStarten(); lackMerken(); }
      else startSeite();
    } catch (e) {
      // Ein Spielstand, der sich nicht laden lässt, darf das Spiel nicht für immer blockieren:
      // Er wird beiseitegelegt (nicht gelöscht), dann geht es mit der Startseite weiter.
      try { const roh = localStorage.getItem(SPEICHER); if (roh) { localStorage.setItem(SPEICHER + "-defekt", roh); localStorage.removeItem(SPEICHER); } } catch (e2) { /* egal */ }
      st = null;
      leeren();
      try { startSeite(); meldung("Dein letzter Spielstand ließ sich nicht öffnen und wurde beiseitegelegt."); }
      catch (e3) { if (window.luftlinieFehler) window.luftlinieFehler(String(e3 && e3.message || e3)); return; }
      if (window.console) console.error(e);
    }
    bereit();
    requestAnimationFrame(schleife);
  }).catch((e) => { if (window.luftlinieFehler) window.luftlinieFehler(String(e && e.message || e)); });

  // Für Tests im Browser.
  window.luftlinie = { get st() { return st; }, set st(x) { st = x; }, ui, tempo, zeigeRang, verleihungFenster, zeigeBoerse, zeigeFlotte, zeigeFlughafen, zeigeReiseziele, zeigeLinie, linieFenster, plaetzeFenster, platzWechseln, get platz() { return platz; }, meineAirline, statistikZeigen, berichtZeigen, hqFenster, kaufFenster, assistenzFenster, homebaseWahl, auktionPruefen, spielStarten, airlineWahl, zielWahlStarten, zielGetippt, zoomAuf: (id) => { kameraPassend(gegend(id)); kameraSetzen(); } };
})();
