// Ladebildschirm für "Luftlinie": Vor dem Spiel liegen alle Grafiken und Dateien offline auf dem iPhone.
//
// Bei jedem Start fragt die App dateien.json ab (die Liste aller aktuellen Dateien mit Prüfsumme,
// erzeugt beim Veröffentlichen). Was fehlt oder sich geändert hat, wird geladen und im Cache
// "luftlinie-dateien" gespeichert. Der Service Worker (../sw.js) liefert es von dort, auch ohne Netz.
// Ohne Internet startet das Spiel, wenn alles schon da ist.
//
// Das Spiel wartet auf window.luftlinieBereit, bevor es startet. Sonst greift diese Datei nirgends ein.
// (Töne werden im Browser erzeugt, dafür gibt es keine Dateien.)
(function () {
  "use strict";

  const CACHE = "luftlinie-dateien";
  const STAND = "luftlinie-dateien-stand";
  const NEULADEN = "luftlinie-neu-geladen";
  const GLEICHZEITIG = 4;
  const VERSION = (document.querySelector('meta[name="luftlinie-version"]') || {}).content || "";
  const basis = new URL("../", location.href);

  // Android (Chrome): Das Installieren-Angebot kommt früh. Merken, die Anleitung zeigt dann einen Knopf "Installieren".
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    window.luftlinieInstallieren = e;
    document.dispatchEvent(new Event("luftlinie-installierbar"));
  });

  let fertig;
  window.luftlinieBereit = new Promise((r) => { fertig = r; });

  // Flugzeuge in Airline-Lackierung (grafiken/lack/): Es gibt sie für viele Airlines, gebraucht wird nur die eigene.
  // Deshalb lädt die App nur die Bilder mit dem Kürzel der gespielten Airline (das Spiel merkt es in "luftlinie-lack").
  const LACK = "grafiken/lack/";
  const LACK_KEY = "luftlinie-lack";
  const meinLack = () => { try { return (localStorage.getItem(LACK_KEY) || "").toLowerCase(); } catch (e) { return ""; } };
  const gebraucht = (pfad) => !pfad.startsWith(LACK) || (!!meinLack() && pfad.endsWith("-" + meinLack() + ".png"));
  window.luftlinieLackLaden = () => Promise.resolve();

  // Wie im Spiel: Geladen wird nur in der App vom Home-Bildschirm (im Browser kommt die Installationsanleitung).
  // Android: Der Start vom Symbol öffnet "airline/?quelle=app" (start_url im Manifest). Das zählt immer als App,
  // auch wenn ein Browser den Anzeigemodus falsch meldet oder nur eine Verknüpfung angelegt hat. Gemerkt für die
  // Neustarts danach (?v=…, ?u=…), die den Zusatz nicht mehr tragen.
  const APP_KEY = "luftlinie-als-app";
  try { if (new URLSearchParams(location.search).get("quelle") === "app") sessionStorage.setItem(APP_KEY, "1"); } catch (e) { /* egal */ }
  function alsApp() {
    if (window.navigator.standalone === true) return true;
    if (window.matchMedia && ["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia("(display-mode: " + m + ")").matches)) return true;
    if (/^android-app:/.test(document.referrer || "")) return true;
    try { if (sessionStorage.getItem(APP_KEY) === "1") return true; } catch (e) { /* egal */ }
    try { if (localStorage.getItem("luftlinie-entwickler") === "1") return true; } catch (e) { /* egal */ }
    return false;
  }
  window.luftlinieAlsApp = alsApp;

  // ---------- Rettung, falls der Start hängt ----------
  // Statt eines schwarzen Bildschirms: Fehlertext zeigen und Knöpfe zum Neuladen anbieten (Spielstände bleiben).
  const fehlerLog = [];
  window.addEventListener("error", (e) => { fehlerLog.push((e.message || "Fehler") + (e.filename ? " (" + e.filename.split("/").pop().split("?")[0] + ":" + e.lineno + ")" : "")); });
  window.addEventListener("unhandledrejection", (e) => { const r = e.reason; fehlerLog.push(String((r && (r.message || r.name)) || r)); });
  let laeuft = false, rettungDa = null;
  window.luftlinieLaeuft = () => { laeuft = true; if (rettungDa) { rettungDa.remove(); rettungDa = null; } };
  window.luftlinieFehler = (text) => { fehlerLog.push(text); rettungZeigen(); };
  async function speicherLeeren() {
    try { localStorage.removeItem(STAND); } catch (e) { /* egal */ }
    try { await caches.delete(CACHE); } catch (e) { /* egal */ }
    try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* egal */ }
  }
  function rettungZeigen() {
    if (rettungDa || laeuft) return;
    weg();
    rettungDa = document.createElement("div");
    rettungDa.className = "laden";
    rettungDa.style.zIndex = 150;
    const zeile = (tag, text, stil) => { const e = document.createElement(tag); e.textContent = text; if (stil) e.style.cssText = stil; rettungDa.appendChild(e); return e; };
    zeile("h1", "Airlines startet nicht richtig");
    zeile("div", "Deine Spielstände sind nicht betroffen. Versuch es nochmal, sonst lade die Grafiken neu.", "font-size:13px;color:#9FB3C3;max-width:420px");
    if (fehlerLog.length) zeile("div", "Fehler: " + fehlerLog.slice(0, 3).join(" · "), "font-size:11px;color:#F87171;max-width:520px;-webkit-user-select:text;user-select:text");
    const reihe = zeile("div", "", "display:flex;gap:10px;flex-wrap:wrap;justify-content:center");
    const knopfDazu = (text, neben, wenn) => { const b = document.createElement("button"); b.textContent = text; if (neben) b.className = "neben"; b.onclick = wenn; reihe.appendChild(b); };
    knopfDazu("Nochmal versuchen", false, () => location.replace(location.pathname + "?r=" + Date.now()));
    knopfDazu("Grafiken neu laden", true, async () => { await speicherLeeren(); location.replace(location.pathname + "?r=" + Date.now()); });
    const dazu = () => { stilDazu(); document.body.appendChild(rettungDa); };
    if (document.body) dazu(); else document.addEventListener("DOMContentLoaded", dazu);
  }
  // Nach 20 Sekunden nachsehen. Läuft gerade ein Download oder wartet der Ladebildschirm auf einen Tipp, später nochmal.
  function wachhund() {
    if (laeuft || rettungDa || sperrSchirm) return;
    if (schirm) { setTimeout(wachhund, 10000); return; }
    rettungZeigen();
  }
  setTimeout(wachhund, 20000);

  // ---------- Sperre "Gerade im Umbau" ----------
  // Schalter: web/sperre.json ("gesperrt": true oder false). Kommt immer frisch aus dem Netz.
  // Ohne Netz gilt der zuletzt bekannte Zustand (gemerkt in "luftlinie-sperre"), so bleibt die Sperre auch offline.
  const SPERRE = "luftlinie-sperre";
  let sperrSchirm = null;
  function sperreHolen() {
    return fetch(adresse("sperre.json") + "?t=" + Date.now(), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : (r.status === 404 ? { gesperrt: false } : null)))
      .catch(() => null);
  }
  async function sperrePruefen() {
    let s = await sperreHolen();
    if (s) { try { if (s.gesperrt) localStorage.setItem(SPERRE, JSON.stringify(s)); else localStorage.removeItem(SPERRE); } catch (e) { /* egal */ } }
    else { try { s = JSON.parse(localStorage.getItem(SPERRE)); } catch (e) { s = null; } }
    if (!s || !s.gesperrt) return false;
    sperreZeigen(s);
    return true;
  }
  function sperreZeigen(s) {
    const css = document.createElement("style");
    css.textContent = `
.sperre { position: fixed; inset: 0; z-index: 200; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; overflow: hidden;
  background: radial-gradient(ellipse at 50% 0%, #1d3a58 0%, #0B1622 72%); color: #EAF2F8; font-family: Outfit, "Avenir Next", system-ui, sans-serif; text-align: center;
  padding: calc(20px + env(safe-area-inset-top)) calc(24px + env(safe-area-inset-right)) calc(20px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left)); box-sizing: border-box;
  -webkit-user-select: none; user-select: none; }
.sperre .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .32; pointer-events: none; }
.sperre > :not(.bg) { position: relative; }
.sperre .logo { width: 76px; height: 76px; border-radius: 18px; box-shadow: 0 8px 28px rgba(0,0,0,.55); }
.sperre .marke { font-size: 12px; font-weight: 600; letter-spacing: 3px; text-transform: uppercase; color: #F2C14E; }
.sperre h1 { margin: -6px 0 0; font-size: 30px; font-weight: 800; letter-spacing: .5px; }
.sperre p { margin: 0; max-width: 440px; font-size: 14px; line-height: 1.4; color: #9FB4C4; }
.sperre .baustelle { width: 180px; height: 6px; border-radius: 3px; overflow: hidden;
  background: repeating-linear-gradient(-45deg, #F2C14E 0 10px, #0B1622 10px 20px); background-size: 28px 28px; animation: sperreBand 1.2s linear infinite; opacity: .85; }
@keyframes sperreBand { to { background-position: 28px 0; } }
.sperre .gesichert { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: #EAF2F8; background: rgba(9,18,28,.7);
  border: 1px solid rgba(160,200,230,.22); border-radius: 12px; padding: 6px 12px; }
.sperre .gesichert i { width: 8px; height: 8px; border-radius: 50%; background: #4ADE80; box-shadow: 0 0 6px #4ADE80; }
@media (max-height: 360px) { .sperre { gap: 10px; } .sperre .logo { width: 58px; height: 58px; } .sperre h1 { font-size: 26px; } }`;
    document.head.appendChild(css);
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    // Hintergrundbild: eigenes Umbau-Bild, sonst das Startbild, sonst nur der Farbverlauf.
    const bg = el("img", "bg"); bg.alt = "";
    const bilder = ["grafiken/air-umbau.png", "grafiken/air-start.png"];
    bg.onerror = () => { bilder.shift(); if (bilder.length) bg.src = adresse(bilder[0]); else bg.remove(); };
    bg.src = adresse(bilder[0]);
    const logo = el("img", "logo"); logo.src = adresse("app-icon-180.png"); logo.alt = ""; logo.onerror = () => logo.remove();
    const gesichert = el("div", "gesichert"); gesichert.append(el("i"), document.createTextNode(s.hinweis || "Deine Spielstände bleiben erhalten."));
    sperrSchirm = el("div", "sperre");
    sperrSchirm.append(bg, logo, el("div", "marke", "Airlines"), el("h1", "", s.titel || "Gerade im Umbau"),
      el("div", "baustelle"), el("p", "", s.text || "Wir arbeiten gerade an Airlines. Bald geht es weiter."), gesichert);
    const dazu = () => document.body.appendChild(sperrSchirm);
    if (document.body) dazu(); else document.addEventListener("DOMContentLoaded", dazu);
    // Wird die Sperre aufgehoben: von selbst neu starten (beim Zurückkehren in die App und jede Minute).
    const nachsehen = () => sperreHolen().then((n) => {
      if (!n || n.gesperrt) return;
      try { localStorage.removeItem(SPERRE); } catch (e) { /* egal */ }
      location.reload();
    });
    setInterval(nachsehen, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) nachsehen(); });
  }

  const lesen = () => { try { return JSON.parse(localStorage.getItem(STAND)) || null; } catch (e) { return null; } };
  const merken = (s) => { try { localStorage.setItem(STAND, JSON.stringify(s)); } catch (e) { /* egal */ } };
  const adresse = (pfad) => new URL(pfad, basis).href;
  const mb = (b) => (b / 1e6).toLocaleString("de-DE", { maximumFractionDigits: b < 1e7 ? 1 : 0 });

  // ---------- Bildschirm ----------
  let schirm = null, balken = null, zeile = null, titel = null, knoepfe = null;
  let stilDa = false;
  function stilDazu() {
    if (stilDa) return;
    stilDa = true;
    const css = document.createElement("style");
    css.textContent = `
.laden { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  background: radial-gradient(circle at 50% 30%, #173A55, #0A1828); color: #EAF2F8; font-family: Outfit, system-ui, sans-serif; text-align: center; padding: 20px; }
.laden img { width: 72px; height: 72px; border-radius: 16px; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
.laden h1 { margin: 0; font-size: 20px; font-weight: 800; }
.laden .leiste { width: min(360px, 80vw); height: 10px; border-radius: 5px; background: rgba(255,255,255,.12); overflow: hidden; }
.laden .leiste i { display: block; height: 100%; width: 0; background: #F2C14E; border-radius: 5px; transition: width .2s; }
.laden .zeile { font-size: 13px; color: #9FB3C3; min-height: 1.3em; }
.laden .knoepfe { display: flex; gap: 10px; }
.laden button { font: inherit; font-weight: 800; border: 0; border-radius: 10px; padding: 9px 18px; background: #F2C14E; color: #1a1205; }
.laden button.neben { background: rgba(255,255,255,.12); color: #EAF2F8; }`;
    document.head.appendChild(css);
  }
  function zeigen() {
    if (schirm) return;
    stilDazu();
    schirm = document.createElement("div");
    schirm.className = "laden";
    schirm.innerHTML = '<img src="../app-icon-180.png" alt=""><h1>Airlines wird vorbereitet</h1><div class="leiste"><i></i></div><div class="zeile">Prüfe Grafiken …</div><div class="knoepfe"></div>';
    document.body.appendChild(schirm);
    titel = schirm.querySelector("h1"); balken = schirm.querySelector(".leiste i"); zeile = schirm.querySelector(".zeile"); knoepfe = schirm.querySelector(".knoepfe");
  }
  function weg() { if (schirm) schirm.remove(); schirm = null; }
  function knopf(text, neben, wenn) {
    const b = document.createElement("button");
    b.textContent = text;
    if (neben) b.className = "neben";
    b.onclick = wenn;
    knoepfe.appendChild(b);
  }
  function problem(text, mitSpielen) {
    zeigen();
    titel.textContent = "Keine Verbindung";
    zeile.textContent = text;
    knoepfe.innerHTML = "";
    knopf("Nochmal versuchen", false, () => { knoepfe.innerHTML = ""; titel.textContent = "Airlines wird vorbereitet"; pruefen(); });
    if (mitSpielen) knopf("Trotzdem spielen", true, () => { weg(); fertig(); });
  }

  // ---------- Prüfen und Laden ----------
  async function pruefen() {
    // Kurz warten, ehe der Bildschirm erscheint: Ist alles schon da, merkt man nichts davon.
    const uhr = setTimeout(zeigen, 400);
    let liste = null, offline = false;
    try {
      const r = await fetch(adresse("dateien.json") + "?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) liste = await r.json();
      else if (r.status !== 404) offline = true;
    } catch (e) { offline = true; }
    const cache = await caches.open(CACHE);
    const vorhanden = new Set((await cache.keys()).map((q) => q.url.split("?")[0]));
    let stand = lesen() || { version: null, hashes: {} };

    if (!liste) {
      clearTimeout(uhr);
      // Zum Entwickeln (keine Liste auf dem Server): einfach starten.
      if (!offline && !stand.version) { weg(); fertig(); return; }
      // Ohne Netz: starten, wenn der letzte Stand vollständig ist.
      const fehlt = Object.keys(stand.hashes).filter((p) => !vorhanden.has(adresse(p)));
      if (stand.version && !fehlt.length) { weg(); fertig(); return; }
      problem(stand.version ? `Es fehlen noch ${fehlt.length} Dateien. Dafür braucht Airlines einmal Internet.` : "Beim ersten Start braucht Airlines einmal Internet, um alle Grafiken zu laden.", !!stand.version);
      return;
    }

    const alle = liste.dateien;
    liste.dateien = alle.filter((d) => gebraucht(d.pfad));
    const zuLaden = liste.dateien.filter((d) => stand.hashes[d.pfad] !== d.hash || !vorhanden.has(adresse(d.pfad)));
    const gesamt = zuLaden.reduce((s, d) => s + d.groesse, 0);
    let geladen = 0, stueck = 0;
    const fehler = [];
    const anzeigen = () => {
      if (!schirm) return;
      balken.style.width = (gesamt ? Math.round(geladen / gesamt * 100) : 100) + "%";
      zeile.textContent = `${stueck} von ${zuLaden.length} Dateien · ${mb(geladen)} von ${mb(gesamt)} MB`;
    };
    if (zuLaden.length) { zeigen(); titel.textContent = stand.version ? "Neue Grafiken werden geladen" : "Airlines wird geladen"; anzeigen(); }

    async function holen(d) {
      for (let versuch = 0; versuch < 3; versuch++) {
        try {
          // "laden" im Link: am Service Worker vorbei, direkt vom Server (und an keinem alten Zwischenspeicher hängen bleiben).
          const r = await fetch(adresse(d.pfad) + "?laden=" + d.hash, { cache: "no-store" });
          if (!r.ok) throw new Error(r.status);
          await cache.put(adresse(d.pfad), r);
          stand.hashes[d.pfad] = d.hash;
          return true;
        } catch (e) { await new Promise((ok) => setTimeout(ok, 600 * (versuch + 1))); }
      }
      return false;
    }
    let naechste = 0;
    async function arbeiter() {
      while (naechste < zuLaden.length) {
        const d = zuLaden[naechste++];
        if (await holen(d)) { geladen += d.groesse; stueck++; if (stueck % 5 === 0) merken(stand); }
        else fehler.push(d);
        anzeigen();
      }
    }
    await Promise.all(Array.from({ length: GLEICHZEITIG }, arbeiter));
    clearTimeout(uhr);

    if (fehler.length) {
      merken(stand);
      const codeDa = liste.dateien.filter((d) => /\.(html|js)$/.test(d.pfad)).every((d) => stand.hashes[d.pfad]);
      problem(`${fehler.length} Dateien konnten nicht geladen werden.`, codeDa);
      return;
    }
    // Alte Dateien, die es nicht mehr gibt, wegräumen.
    const aktuell = new Set(alle.map((d) => adresse(d.pfad)));
    for (const q of await cache.keys()) if (!aktuell.has(q.url.split("?")[0])) cache.delete(q);
    stand = { version: liste.version, hashes: Object.fromEntries(liste.dateien.map((d) => [d.pfad, d.hash])) };
    merken(stand);

    // Neue Spielversion geladen, aber hier läuft noch die alte: einmal neu starten (nur einmal pro Version).
    if (VERSION && !VERSION.startsWith("__") && liste.version !== VERSION) {
      let schonMal = null;
      try { schonMal = sessionStorage.getItem(NEULADEN); sessionStorage.setItem(NEULADEN, liste.version); } catch (e) { /* egal */ }
      if (schonMal !== liste.version) { location.replace(location.pathname + "?v=" + encodeURIComponent(liste.version)); return; }
    }
    weg();
    fertig();
  }
  // Neue Airline gewählt: ihre Flugzeugbilder im Hintergrund nachladen, ohne das Spiel aufzuhalten.
  window.luftlinieLackLaden = async (kurz) => {
    try {
      localStorage.setItem(LACK_KEY, String(kurz || "").toLowerCase());
      const r = await fetch(adresse("dateien.json") + "?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const liste = await r.json();
      const cache = await caches.open(CACHE);
      const stand = lesen() || { version: null, hashes: {} };
      for (const d of liste.dateien) {
        if (!d.pfad.startsWith(LACK) || !gebraucht(d.pfad) || stand.hashes[d.pfad] === d.hash) continue;
        const a = await fetch(adresse(d.pfad) + "?laden=" + d.hash, { cache: "no-store" });
        if (!a.ok) continue;
        await cache.put(adresse(d.pfad), a);
        stand.hashes[d.pfad] = d.hash;
        merken(stand);
      }
    } catch (e) { /* ohne Netz bleibt es beim neutralen Flugzeug */ }
  };
  // Erst die Sperre prüfen (sperre.json, siehe dort). Ist Airlines gesperrt, startet das Spiel gar nicht erst.
  // Spielstände werden dabei weder gelesen noch geschrieben.
  sperrePruefen().then((gesperrt) => {
    if (gesperrt) return;
    if (!alsApp() || !("caches" in window)) { fertig(); return; }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("sw.js", basis).href).catch(() => {});
    pruefen().catch(() => { weg(); fertig(); });
  });
  // Läuft das Spiel schon und Airlines wird inzwischen gesperrt: beim Zurückkehren in die App neu starten,
  // dann erscheint der Sperrbildschirm (das Spiel hat beim Verlassen schon gespeichert).
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || sperrSchirm) return;
    sperreHolen().then((s) => { if (s && s.gesperrt) location.reload(); });
  });

})();
