# Balance prüfen (Auftrag für ChatGPT)

Florian möchte, dass ChatGPT die Balance des Spiels "Airlines" prüft. Hier steht, wie das geht und was gebraucht wird.

## So wird gemessen

Im Ordner des Repositorys, mit Node.js (keine weiteren Pakete nötig):

```
node --test web/tests/*.test.js                                # alle Tests müssen bestehen
node web/tests/balance.js 300 6 leicht,mittel,schwer europa    # Kennzahlen an Tag 300
node web/tests/probepartie.js 300 6 leicht,mittel,schwer europa  # Verlauf Tag 10 bis 300
```

- Ein Test-Spieler spielt gegen die 25 Rivalen. Die Partien laufen mit festem Würfel: Derselbe Aufruf liefert dieselben
  Zahlen.
- Weitere Startkontinente: `nordamerika`, `suedamerika`, `afrika`, `asien`, `ozeanien` (letztes Argument).
- Regeln probeweise ändern, ohne Dateien anzufassen: `REGELN='{"nachfrage":28}' node web/tests/balance.js 300 6 mittel`
- Alle Stellschrauben stehen in `web/airline/airline-logik.js`: `REGELN`, `STUFEN` (Preisstufen je Gästeart),
  `TYPEN` (Flugzeuge), `GEGNER` (Schwierigkeit), `CHARAKTER` (Rivalen).

## Was geprüft werden soll

1. Preisstufen: Auf welchem Anteil der Linien fliegen Spieler und Rivalen "Teurer", "Normal", "Billiger"? Keine Stufe soll
   fast überall die beste sein.
2. Tempo: An welchem Tag werden die sechs Ziele erreicht (erste Linie, großer Flughafen, Drehkreuz, Übernahme, größte
   Airline des Kontinents, größte der Welt), je Schwierigkeitsgrad?
3. Wettbewerb: Wie viele Linien haben einen Rivalen auf derselben Strecke? Verliert jemand Linien, gehen Rivalen pleite?
4. Strecken: Umsatz, Gewinn und Tage bis bezahlt für kurze (unter 1.500 km), mittlere und lange Strecken (über 4.000 km).
   Lange Strecken sollen sich lohnen, aber auch scheitern können.
5. Geld: Häuft der Spieler spät im Spiel Geld an, ohne es sinnvoll ausgeben zu können?
6. Flugzeuge: Wird jeder Typ irgendwo gebraucht, oder ist einer überall der beste?

## Zwei weitere Werkzeuge (seit 2026-11-30)

- `node web/tests/wartezeit.js 300 6 leicht,mittel,schwer europa`: Wie lange hat der Spieler nichts Sinnvolles zu tun?
  Abstand zwischen zwei Handlungen und bis zur nächsten bezahlbaren, lohnenden Möglichkeit (aus der Kasse und mit Kredit),
  getrennt nach Tag 1-10, 11-30, 31-60, 61-300.
- `node web/tests/verlauf.js 300 6 leicht,mittel,schwer europa 100 einzeln`: Wie offen ist das Rennen? Top 5, Platz 1,
  Führungswechsel, Rückschläge, Einstiege von Rivalen auf fremden Strecken (nach 10 und 30 Tagen noch da und im Plus),
  aufgegebene Linien, Flugzeugtypen.
- Regeln probeweise ändern: `REGELN='{"einstiegSpitze":1}' STUFEN='{"angreifen":{"preis":0.82}}' node web/tests/…`

## Vorgaben von Florian (nicht ändern)

- Einfach und übersichtlich, aber realistisch. Bei jeder Einstellung soll man sofort erkennen, was sie bewirkt.
- Spieler und Rivalen spielen nach denselben Regeln. Schwierigkeit kommt aus dem Können der Rivalen, nicht aus geschenktem Geld.
- Keine Flugzeugalterung, keine Wartung, keine Flugpläne mit Uhrzeiten.
- Der Start soll langsam sein, das späte Spiel nicht hektisch.

## Was zurückkommen soll

Ein kurzer Bericht: gemessene Zahlen als Tabelle, die auffälligsten Probleme, und zu jedem Problem ein Vorschlag mit der
konkreten Stellschraube und dem neuen Wert. Gemessenes und Vermutetes bitte klar trennen. Nichts im Repository ändern
und nichts pushen: Die Änderungen baut Claude ein, nachdem Florian zugestimmt hat.

## Neu seit 2026-11-30: Gäste nach Streckenlänge, umkämpfte Strecken

- `REGELN.mischung`: Wer reist, hängt jetzt auch an der Entfernung. Unter 300 km fast nur Geschäftsreisende (bis 750 km
  abnehmend), ab 3.000 km mehr Genießer und Geschäftsreisende und weniger Sparfüchse, zu Ferienzielen fliegt die Masse
  (`urlaubMasse`). Bitte prüfen: Lohnen sich Geschäfts- und Urlaubsstrecken ähnlich gut, auf verschiedene Art?
- `REGELN.einstiegDick`, `einstiegGedraenge`: Rivalen zieht es auf Strecken mit vielen Geschäftsreisenden und Genießern,
  je Stufe fliegen höchstens 2, 3 oder 4 Airlines dieselbe Strecke.
- Die farbigen Kreise bei der Zielwahl gibt es nicht mehr, der Spieler plant mit der Reiseziele-Seite (`L.reiseziele`).
  Der Test-Spieler rechnet weiter mit `L.rat`.
