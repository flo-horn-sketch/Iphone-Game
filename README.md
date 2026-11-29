# Airlines

Ein Airline-Manager fürs iPhone im Querformat. Du startest irgendwo auf der Welt mit wenig Geld und einer kleinen Linie zwischen zwei kleinen Flughäfen. Jedes Flugzeug fliegt fest eine Linie und pendelt, so oft die Strecke es erlaubt. An jedem der rund 160 Flughäfen gibt es Gates und Vorfeld-Stellplätze, die sich alle Airlines teilen: Ein Flugzeug braucht an beiden Enden seiner Linie einen Platz. Das Gate kostet mehr Miete, bringt aber mehr Einnahmen und Ruf. Volle Flughäfen bauen aus, das neue Gate wird versteigert. An großen Flughäfen kann man ein Drehkreuz kaufen. Rund 25 Rivalen spielen mit. Jede Airline ist eine Aktiengesellschaft: Man kauft Anteile, ab 51 % gehört einem die Airline, und die eigenen Anteile muss man schützen.

## Spielen

https://flo-horn-sketch.github.io/Iphone-Game/ in Safari öffnen, iPhone quer halten. Über *Teilen → Zum Home-Bildschirm* lässt sich das Spiel wie eine App ablegen. Jeder Merge auf `main` wird automatisch veröffentlicht (GitHub Pages).

## Aufbau

- `web/airline/airline-logik.js`: alle Regeln und Zahlen (Stellschrauben in `REGELN`, `TYPEN`, `KLASSEN`, `GEGNER`).
- `web/airline/airline-spiel.js`: Oberfläche (Karte, Flughafen von oben, Linie anlegen, Flotte, Börse, Versteigerung, Rangliste).
- `web/airline/airline-karte.js`: Weltkarte, automatisch erzeugt aus Natural Earth (gemeinfrei).
- `web/grafiken/`: Bilder. Was dort liegt, übernimmt das Spiel automatisch. Der Auftrag für die Bilder steht in `BILDER-AUFTRAG.md`.

Logiktests: `node --test web/tests/*.test.js`. Probepartien für Balance und Rivalen (ein Test-Spieler misst, wann die sechs Ziele fallen): `node web/tests/probepartie.js 300 4`.
