# Service je Klasse, Sterne und Strategien (Bauauftrag für ChatGPT)

Florian möchte, dass ChatGPT dieses Konzept selbst einprogrammiert. **Erst Stellung nehmen** (Abschnitt "Was wir von dir wissen wollen" ganz unten), Florian entscheidet über Änderungen, **dann bauen** nach dem Abschnitt "Bauauftrag". Bitte prüfe das Konzept kritisch. Am wichtigsten sind uns **Realismus** (es soll sich wie die echte Luftfahrt anfühlen, keine Zahl darf nur fürs Gleichgewicht verbogen werden) und **Übersichtlichkeit** (es darf nicht komplex wirken). Sag uns, wo etwas unrealistisch ist, wo Zahlen falsch liegen, wo eine Strategie zu stark oder zu schwach wird und was wir vergessen haben.

## Das Spiel in Kürze

"Airlines" ist eine Web-App fürs iPhone (Querformat). Man führt eine Airline auf einer Weltkarte: Flugzeuge kaufen, Linien zwischen echten Städten eröffnen, Gates oder Vorfeld-Plätze an Flughäfen mieten, ein Drehkreuz bauen, gegen rund 25 Rivalen (Computer) antreten. Die Zeit läuft (1 Spieltag = 20 Sekunden). Code: `web/airline/airline-logik.js` (Regeln), `web/airline/airline-spiel.js` (Oberfläche) im Repo flo-horn-sketch/Iphone-Game.

Heute gibt es vier Gästearten: **Sparfüchse, Familien, Geschäftsreisende, Genießer**. Jede Strecke hat ihre eigene Mischung. Alle Airlines auf einer Strecke teilen sich die Gäste nach ihrer "Anziehung" (Preisstufe, Service, Ruf, Gate, Drehkreuz, Flüge am Tag). Sitzklassen Economy/Business/First teilt man je Linie ein. Service-Grundsätze (Sitzabstand, Essen, Essen bezahlen, Sitzplatzwahl, Koffer, Boarding) gelten heute für die ganze Airline und alle Klassen gleich.

Eine Grafik mit allen heutigen Einflüssen und Beiwerten: https://claude.ai/artifact/AMVYBiSM2vDraxq2aAgCYS

## Was Florian festgelegt hat

**Service je Klasse**
1. Je Klasse einstellbar sind nur **Sitz** und **Essen**. Koffer, Sitzplatzwahl und Boarding bleiben einmal für die ganze Airline (in Business und First automatisch kostenlos). "Essen bezahlen" fällt weg.
2. Es gibt **zwei Fassungen**: Kurzstrecke und Langstrecke, jeweils für die ganze Airline (nicht je Linie).
3. **Langstrecke ab 3.000 km** Entfernung. First gibt es nur auf Langstrecke. Zusammen 10 Wahlen.
4. Je Wahl drei Stufen:

| | Sitz | Essen |
|---|---|---|
| Kurz Economy | eng / normal / bequem | zum Kaufen / Snack / Menü |
| Kurz Business | Economy-Sitz mit freiem Mittelplatz / breiter Sitz / Liegesitz | Snack / Menü / Gourmet |
| Lang Economy | eng / normal / bequem | einfaches Menü / Menü / gutes Menü |
| Lang Business | Liegesitz / Flachbett / Flachbett mit eigenem Gang | Menü / Gourmet / Sterneküche |
| First | Flachbett / Suite / Suite mit Tür | Gourmet / Sterneküche / à la carte |

   Ein besserer Sitz braucht mehr Platz, also passen weniger Sitze ins Flugzeug. Besseres Essen kostet pro Gast mehr.
5. **Jede Gästeart hat eine Erwartung an ihre Klasse.** Liegt der Service darunter, kommen von dieser Gästeart deutlich weniger. Liegt er darüber, kommen etwas mehr und sie geben mehr aus. Fliegt ein Rivale dieselbe Strecke mit besserem Service, bekommt er einen größeren Anteil.
6. Die Erwartungen sind **offen sichtbar**: Unter jeder Wahl steht, wem sie reicht (z. B. "Geschäftsreisende ✓, Genießer ✗").
7. Der **Analyst** zeigt im Linien-Fenster (neue Strecke und bestehende Linie) je Gästeart eine **Tendenz statt genauer Zahlen**: "fliegen gern mit dir", "geht so", "eher nicht", dazu den Grund ("wünschen sich Flachbett in Business", "finden dich zu teuer", "Flugzeug zu klein") und ob sie mehr ausgeben. Ein besserer Analyst liegt öfter richtig.
8. Der heutige "Mitte-Bonus" (die mittlere Einstellung zieht alle vier Gästearten um bis zu 45 % stärker an) **fällt weg**. Er ist der Grund, warum Premium heute kaum etwas bringt.

**Service-Sterne und Verleihung**

9. Neue Rangliste neben "größte Airline": **1 bis 5 Sterne** aus dem Urteil der Gäste, die wirklich geflogen sind (bekommen gegen erwartet), dazu Gate-Anteil, Auslastung und Flugzeugtyp.
10. Die **Sterne ersetzen den heutigen Ruf** und wirken beim Ticketverkauf so stark wie er (Anziehung etwa ×0,62 bis ×1,48).
11. Sterne werden **nur bei der Verleihung** neu vergeben, **alle 28 Spieltage** (ein Spieljahr, gut 9 Minuten), mit kleiner Animation, die Uhr hält an. Dazwischen zeigt "Meine Airline" einen Pfeil, wohin es geht.
12. **Fünf Wertungen**: beste Airline gesamt, beste Billig-Airline, bester Urlaubsflieger, beste Premium-Airline, beste Regional-Airline. Jede Airline wird automatisch der Art zugeordnet, die zu ihrem Handeln passt. Weil die Sterne Erwartung gegen Leistung messen, kann auch ein guter Billigflieger viele Sterne haben.
13. Ein Sieg bringt **nur Ehre** (Pokal in "Meine Airline" und in der Rangliste), kein Preisgeld und keinen Extra-Bonus.

**Strategien (der Kern)**

14. Mehrere klare Strategien sollen **ähnlich gut** funktionieren: reiner Premium-Flieger, reiner Billigflieger, solider Durchschnittsflieger, Urlaubsflieger, Low-Budget nur auf kleinen Flughäfen (wegen der Gebühren). **Wer alles gleichzeitig bedient, soll schlechter fahren.** Alles muss auf Realismus aufbauen.
15. Jede klare Strategie bekommt einen **eigenen Vorteil mit echtem Vorbild**, der Mischer bekommt keinen. Die Strategie wird nicht gewählt, sie **ergibt sich aus dem Handeln**. "Meine Airline" zeigt, welche Vorteile man gerade hat und wie nah man am nächsten ist.
16. Die **Rivalen** haben je einen Stil (Billig, Premium usw.) und bessern innerhalb ihres Stils nach, wo ihnen Gäste davonlaufen. Auf "Schwer" schneller und treffsicherer. Meldung in der Nachrichtenleiste ("Aurelia führt Flachbetten ein").
17. Geprüft wird das Gleichgewicht zuerst nur auf der Stufe **Mittel**.
18. Alte Spielstände werden nicht übernommen: Beim Update werden sie zurückgesetzt, eine Meldung beim ersten Start erklärt die neuen Regeln.

## Wie Claude es umsetzen würde (Vorschlag, Zahlen noch nicht gemessen)

**Erwartungen** (Stufe 0, 1 oder 2 aus der Tabelle oben; Sitz / Essen)

| | Sparfüchse | Familien | Geschäftsreisende | Genießer |
|---|---|---|---|---|
| Kurz Economy | 0 / 0 | 1 / 0 | 1 / 1 | 1 / 1 |
| Kurz Business | – | – | 0 / 1 | 1 / 2 |
| Lang Economy | 0 / 0 | 1 / 1 | 1 / 1 | 1 / 2 |
| Lang Business | – | – | 1 / 0 | 1 / 1 |
| First | – | – | 0 / 0 | 1 / 1 |

Je Stufe unter der Erwartung etwa ×0,6 Anziehung für diese Gästeart, je Stufe darüber etwa ×1,08 und etwa 5 % mehr Ausgaben (höchstens zwei Stufen). Auf Kurzstrecke wirkt der Sitz schwächer als auf Langstrecke.

**Platz je Sitz** (in Economy-Sitzen): Kurz Business 1,5 / 1,8 / 2,2; Lang Business 2,5 / 3,5 / 4,5; First 5 / 6,5 / 8. Economy eng +15 %, bequem −12 % Sitze (wie heute).

**Essenskosten je Gast** (steigen mit der Flugdauer): Kurz Economy 1 / 4 / 10 €; Lang Economy 12 / 18 / 28 €; Kurz Business 8 / 20 / 35 €; Lang Business 45 / 80 / 130 €; First 150 / 250 / 400 €.

**Ticketpreise**: Heute kostet Business das 2,6-fache von Economy, First das 4,4-fache, unabhängig von der Strecke. Auf Langstrecke sind in echt eher 4 bis 6 (Business) und 8 bis 12 (First) üblich. Mit mehr Platz je Sitz müsste der Faktor auf Langstrecke steigen. Hier bitten wir um deine Einschätzung.

**Sterne**: Zufriedenheit aller geflogenen Gäste (Mittel aus "bekommen gegen erwartet", nach Zahl der Gäste gewichtet), dazu Gate-Anteil, angenehme Auslastung (sehr volle Flüge kosten etwas) und Flugzeugtyp (neue Großraumflugzeuge wie A350 und 787 besser als ältere). Umgerechnet auf 1 bis 5 Sterne.

**Vorteile je Strategie** (Schwellen und Werte sind Vorschläge):
- Billigflieger: mindestens 80 % der Flotte ein Typ → Technik −15 %, Crew −10 % (Vorbild Ryanair mit nur Boeing 737).
- Low-Budget Regional: mindestens 3 eigene Linien an einem kleinen Flughafen → Gebühren dort −25 % (Vorbild: Rabattverträge kleiner Flughäfen mit Billigfliegern).
- Premium: hohe Sterne und viel Business → Geschäftsreisende bleiben auch bei "Teurer" (Vielflieger-Programm), Lounge am eigenen Drehkreuz bringt mehr Business-Umsteiger (Vorbild Lufthansa, Emirates).
- Urlaubsflieger: mehr als die Hälfte der Linien zu Ferienzielen → Reiseveranstalter kaufen in der Saison einen Teil der Sitze fest (Vorbild Condor, TUI fly). Weniger Risiko, etwas niedrigerer Preis je Sitz.
- Durchschnitt: die meisten Umsteiger und Familien (gibt es heute schon).
- Mischer: erreicht keine Schwelle.

**Rivalen**: Stil je Rivale aus seinem Charakter. Alle 28 Tage (zur Verleihung) prüft jeder Rivale seine wichtigsten Strecken und hebt oder senkt eine Stufe, wenn es ihm Gewinn bringt und zu seinem Stil passt.

**Reihenfolge**: erst warten, bis die offenen PRs 74 und 75 (Rivalen-Revier, Reiseziele-Seite, Gästemischung nach Streckenlänge) drin sind, weil sie dieselbe Datei ändern. Dann in drei Schritten, nach jedem Schritt messen:
1. Service je Klasse, Erwartungen, Analyst-Tendenzen, Mitte-Bonus weg, Rivalen ziehen mit.
2. Sterne statt Ruf, Verleihung mit fünf Wertungen.
3. Strategie-Vorteile.

**Messen**: Auf Stufe Mittel spielen sechs Test-Bots je eine Strategie (Premium, Billig, Durchschnitt, Urlaub, Regional, Mischer), mehrere Partien bis Tag 300. Ziel: Die fünf klaren Strategien liegen beim Firmenwert nah beieinander (etwa ±15 %), der Mischer deutlich darunter. Werkzeug: `web/tests/balance.js`, Auftrag in `BALANCE-AUFTRAG.md`.

## Was wir von dir wissen wollen

1. Sind die Stufen, Platzbedarfe, Essenskosten und Ticketfaktoren realistisch? Was würdest du ändern?
2. Passen die Erwartungen je Gästeart und Klasse?
3. Sind die Strategie-Vorteile realistisch begründet? Fehlt eine Strategie oder ein Vorteil?
4. Wo siehst du die Gefahr, dass eine Strategie alles schlägt oder dass "alles gleichzeitig" doch funktioniert?
5. Wirkt etwas davon zu komplex für einen Spieler auf dem iPhone?

## Bauauftrag

### Feste Regeln
- **Realismus vor Gleichgewicht.** Keine Zahl nur fürs Gleichgewicht verbiegen. Jeder Vorteil braucht ein echtes Vorbild. Lässt sich eine Strategie in realistischen Spannen nicht ausgleichen, Florian das sagen.
- **Übersichtlichkeit ist das Wichtigste.** Bei jeder Einstellung sieht man sofort, was sie bewirkt (ein Satz darunter). Keine Standard-Emojis als Symbole: neue Symbole als Platzhalter anlegen und in `BILDER-AUFTRAG.md` eintragen.
- **Rivalen ziehen mit.** Jede neue Funktion nutzen auch die Rivalen, menschlich (Stil, Abwägen, Stärke je Schwierigkeit über `GEGNER`).
- **Eigener Branch**, Pull Request, **nichts auf main ohne Florians Okay.** Seite geht über GitHub Pages online, sobald main sich ändert.
- **Tests**: `node --test web/tests/*.test.js` muss bestehen; neue Regeln bekommen Tests in `web/tests/airline.test.js`.
- Texte im Spiel auf Deutsch, einfache Worte, Querformat iPhone 16 Pro (874 × 402), feste Größen, damit nichts umbricht.

### Vorher: offene Pull Requests
PR 74 (Rivalen verteidigen ihr Revier, mehr Ziele mit Prämien) und PR 75 (Reiseziele-Seite je Flughafen, Gästemischung nach Streckenlänge in `mischung(...)` mit `REGELN.mischung`, Rivalen zieht es zu Geschäftsstrecken, farbige Zielkreise und Urteil im Linien-Fenster entfallen) ändern dieselben Dateien. Erst bauen, wenn beide auf main sind (oder Florian sagt, sie fallen weg), und den Branch von dem dann aktuellen main abzweigen.

### Wo im Code (Stand main f8e9974, Zeilen ungefähr)
- `web/airline/airline-logik.js`
  - `REGELN` (Anfang der Datei): alle Stellschrauben. `mitteBonus: 0.45` entfällt.
  - `GRUNDSAETZE`, `VORLAGEN`, `profil(a)` (ab Zeile 75): heute ein Komfortwert K für die ganze Airline und `gast`-Faktoren je Gästeart. Umbauen auf Service je Klasse in zwei Fassungen (Kurz/Lang ab 3.000 km), Koffer/Sitzplatzwahl/Boarding bleiben airline-weit.
  - `KLASSEN`, `KLASSEN_MAX`, `klassenNachfrage(e, sv)` (ab Zeile 157): wer welche Klasse bucht; `kabineGrenzen`, `kabineStandard`, `sitzeVon` (ab Zeile 664): Sitze je Flugzeug, hier wirkt der Platzbedarf je Sitzstufe.
  - `anziehung(st, a, l, gast)`, `zugkraft`, `preisWirkung` (ab Zeile 716): Anteil an den Gästen; hier wirken Erwartungen und Sterne (statt `a.ruf`).
  - `verteilen` (ab Zeile 917) und `abrechnen` (ab Zeile 958): Gäste auf Flugzeuge, Klassen, Einnahmen, Essenskosten (`e.kosten.essen`).
  - `vorschau`, `rat`, `sichtFuer`, `REGELN.schaetzFehler` (ab Zeile 1171): Analyst und Schätzung; hier entstehen die Tendenzen "gern / geht so / eher nicht" mit Grund.
  - Tagesabschluss mit Ruf (um Zeile 2686: `a.ruf = ...`): wird ersetzt durch Sterne, die nur bei der Verleihung alle 28 Tage neu vergeben werden.
  - Rivalen: `neueAirline` (Zeile 1814, Stil), `kiChancen`, `kiEinstiegPlanen` (ab Zeile 2054), `CHARAKTER`, `GEGNER`.
- `web/airline/airline-spiel.js`
  - "Meine Airline" (ab Zeile 1569): Tafel "Grundsätze für alle Linien" wird zur Service-Tafel je Klasse (Kurz/Lang), mit Zeichen, wem eine Wahl reicht; dazu Sterne mit Pfeil, aktive Strategie-Vorteile und Abstand zum nächsten, Pokale.
  - `gaesteBalken` (Zeile 1159, benutzt um 1087 und 1229): Balken "Wer hier reist" / "Wer bei dir mitfliegt" werden durch den Analysten-Block mit Tendenzen ersetzt.
  - Spielstände: `speicherName` (Zeile 15, heute `luftlinie-v4`). Neuer Schlüssel, alte Stände zurücksetzen, Meldung beim ersten Start.
  - Verleihung: neues Fenster mit kurzer Animation, Uhr hält an (wie bei offenen Entscheidungen).
- `web/tests/probepartie.js`, `web/tests/balance.js`: Test-Spieler; für das Messen sechs Strategie-Bots ergänzen (Premium, Billig, Durchschnitt, Urlaub, Regional, Mischer).

### Reihenfolge und Abgabe
Drei Pull Requests in dieser Reihenfolge, jeder mit Messung auf Stufe Mittel und einer kurzen Zusammenfassung für Florian in einfachen Worten (was sich ändert, gemessene Zahlen vorher/nachher, wo bewusst von diesem Auftrag abgewichen wurde):
1. Service je Klasse, Erwartungen, Analyst-Tendenzen, Mitte-Bonus weg, Rivalen ziehen mit, Spielstände zurücksetzen.
2. Sterne statt Ruf, Verleihung alle 28 Tage mit fünf Wertungen und Pokalen.
3. Strategie-Vorteile, Messung aller sechs Strategien (Ziel: die fünf klaren ±15 % beim Firmenwert an Tag 300, der Mischer deutlich darunter).
