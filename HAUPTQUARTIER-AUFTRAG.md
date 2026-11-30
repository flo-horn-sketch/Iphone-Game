# Drehkreuz ab Start, eigener Flugsteig und Hauptquartier (Bauauftrag für ChatGPT)

Florian möchte, dass ChatGPT dieses Konzept umsetzt. **Deine Aufgabe ist nur der Rechenkern und die Bilder.** Die Oberfläche (alles, was man sieht und antippt) baut Claude nach einem eigenen Entwurf. Bitte **zuerst Stellung nehmen** (Abschnitt "Was wir von dir wissen wollen" ganz unten). Florian entscheidet über Änderungen, **dann bauen** nach dem Abschnitt "Bauauftrag".

Am wichtigsten sind uns **Realismus** (jede Zahl braucht ein echtes Vorbild, keine Zahl nur fürs Gleichgewicht verbiegen) und **Übersichtlichkeit** (es darf nicht komplex wirken). Sag uns, wo etwas unrealistisch ist, wo Zahlen falsch liegen und was wir vergessen haben.

## Das Spiel in Kürze

"Airlines" ist eine Web-App fürs iPhone (Querformat). Man führt eine Airline auf einer Weltkarte mit 171 echten Flughäfen (99 klein, 52 groß, 20 Weltdrehkreuze): Flugzeuge kaufen (12 echte Typen von ATR 72 bis A380), Linien eröffnen, an jedem Ende ein Gate oder einen Vorfeld-Platz mieten, gegen 25 Rivalen (Computer) antreten. 1 Spieltag = 20 Sekunden, ein Spieljahr = 28 Tage. Code: `web/airline/airline-logik.js` (Regeln, dein Teil), `web/airline/airline-spiel.js` (Oberfläche, Claudes Teil) im Repo flo-horn-sketch/Iphone-Game.

Heute: Start irgendwo auf der Welt mit 1,1 Mio und ohne Flugzeug. Rivalen starten schon mit 1 bis 10 Flugzeugen. Ein Drehkreuz kauft man ab drei Linien an einem großen Flughafen (erstes 2 Mio, weitere teurer). Ein Analyst (1 bis 3 Sterne) und ein Controller sind Personen, die man einstellt. Service (Sitz und Essen je Klasse, Kurz- und Langstrecke) stellt man frei ein (seit PR 77 nach `SERVICE-AUFTRAG.md`).

## Was Florian festgelegt hat

**Drehkreuz und eigener Flugsteig**
1. Man wählt sein **Drehkreuz gleich am Start**, frei unter den Drehkreuz-Flughäfen, am besten passend zur eigenen Airline.
2. **Man darf nur ein Drehkreuz haben.**
3. Am eigenen Drehkreuz teilt man sich die Gates nicht mit anderen: Man bekommt einen **eigenen Flugsteig** (einen eigenen "Arm" am Terminal), den man **beliebig erweitern** kann. Dort gibt es **keine Grenze**.
4. Alle anderen Flughäfen bleiben wie heute: Gates und Vorfeld werden geteilt, sind begrenzt und werden nach und nach ausgebaut (Versteigerung).

**Hauptquartier**
5. Man beginnt mit einem **kleinen Büro**. Ab etwa **10 Flugzeugen** muss man das Hauptquartier ausbauen, dann wieder ab etwa **20**, **50** und **100**.
6. Je größer das Hauptquartier, desto **bessere Abteilungen** kann man dazukaufen. Jede Abteilung hat **mehrere Ausbaustufen**, und **alles kostet**.
7. Die Abteilungen:
   - **Öllager (Tanklager):** Man kauft mehr Kerosin auf einmal und bekommt einen Rabatt.
   - **Küche (Gourmetküche):** Das Essen in den Flugzeugen wird besser. Service soll **durch Ausbau entstehen**, nicht einfach gewählt werden. (Siehe Punkt 13: Essen steckt jetzt in den Klassen-Stufen.)
   - **Wartung:** Flugzeuge brauchen mit der Zeit Wartung. Ohne Wartungshalle müssen sie **alle 3 Tage** zur Wartung, je besser die Halle, desto länger fliegen sie ohne Wartung und desto kürzer fallen sie aus.
   - **Service-Schulung:** Das Bordpersonal wird geschult, mehrere Stufen.
   - **Finanzabteilung (Broker):** braucht man für die Aktien.
   - **Analyse-Abteilung:** ersetzt den Analysten als Person. Je besser ausgebaut, desto genauer sagt sie, was man mit einer Strecke verdient und was man ändern sollte.
8. Wenn man etwas kauft oder baut, soll man **die Wirkung sofort spüren**.
9. Es soll **optisch** sein: Hauptquartier und Abteilungen mit Bildern (von dir, siehe "Bilder").

**Außerdem heute von Florian gesammelt**
10. **Alle Airlines starten bei Null**, auch die Rivalen.
11. **Übernahme ab 51 % nur per Aktientausch**: Die übrigen Aktionäre der übernommenen Airline bekommen wertgleiche Anteile am Käufer. Die übernommene Airline geht ganz im Käufer auf. Kein Auszahlen, keine Tochterfirma, keine Wahl.
12. **Service nur über Ausbau, keine Strategien mehr** (Florian, 2026-11-30, wörtlich: "Man soll nicht bewusst tiefer bleiben. Es soll auch nicht mehr mehrere Strategien geben, sondern je besser man einfach ist, umso bessere Qualität liefert man. ... Gebäude legt auch alles fest. ... man soll einfach bei 0 starten und entsprechend verbessern, sodass das Ziel ist, am Ende einfach eine Premium-Airline zu werden."):
    - Die Gebäude legen den Service **ganz fest**. Die freie Wahl von Sitz und Essen je Klasse (`dienstSetzen`) fällt weg.
    - Die Stufen gehen in **kleinen Schritten** hoch, Gourmet erst etwa auf Stufe 4, nicht gleich auf Stufe 2.
    - Die **Strategien fallen weg**: Strategie-Vorteile (`strategie`, `betriebsProfil`, Flottenvorteil bei Technik und Crew, Gebührenrabatt, Reiseveranstalter usw. aus PR 79) und die fünf Wertungen der Verleihung (Billig, Urlaub, Premium, Regional). Es bleibt **eine** Service-Rangliste mit Sternen und eine Verleihung "beste Airline".
    - Jeder startet bei 0 und verbessert sich. **Ziel ist am Ende eine Premium-Airline.**
13. **Economy, Business und First als eigene Ausbauten** (Florian, 2026-11-30, wörtlich: "Die Business Class kannst du erst bauen, wenn du auch eine Stufe Business Class machst, und die kannst du dann auch verbessern ... genauso wie auch die First Class. Da soll es dann am Ende nicht darum gehen, wie viel Stühle die verbrauchen, die sollen in jeder Stufe gleich bleiben, aber die Qualität soll einfach besser werden. Das Gleiche gilt für die Economy Class. Man soll da nicht mehr einstellen können, wie eng die Sitzreihen sind. Das soll ein Standard sein, und je besser du da halt bist, umso einen höheren Preis kannst du auch verlangen. ... das müssten wir nochmal besser ausarbeiten."):
    - **Economy** hat man von Anfang an (Stufe 1) und baut sie aus. **Business** und **First** gibt es erst, wenn man ihre erste Stufe gebaut hat, danach ebenfalls ausbaubar.
    - Der **Platz je Sitz bleibt in jeder Stufe gleich** (ein fester Standard je Klasse). Nur die Qualität steigt. Sitzabstand ist nicht mehr einstellbar.
    - **Bessere Qualität erlaubt höhere Preise.**
    - Die **vier Gästearten bleiben** (Sparfüchse, Familien, Geschäftsreisende, Genießer). Florian wollte sie erst weglassen, dann: "Nee, obwohl lass die Gästearten drin. Das finde ich gut." Jede Gästeart hat weiter eine Erwartung an ihre Klasse, jetzt gemessen an der Klassen-Stufe statt an Sitz und Essen.
    - Florian sagt selbst: **muss noch ausgearbeitet werden.** Dieser Teil ist ein Entwurf, siehe "Offene Fragen zum Service".
14. Die **Verwaltungskosten** (`REGELN.verwaltung`) fallen weg. Das baut gerade ein eigener Pull Request aus (Branch eines anderen Claude-Threads); bitte auf dessen Stand aufbauen, sobald er auf main ist.

## Claudes Lesart (Florian hat sie gesehen, Änderungen kommen noch)

Wo Florians Wunsch dem heutigen Spiel widerspricht, gilt bis auf Weiteres:

- **Ein Drehkreuz statt mehrerer**: Kaufbare weitere Drehkreuze (PR 85, `drehkreuzKaufen`, `drehkreuzPreis`, `REGELN.drehkreuzLinien`, `kiDrehkreuze`) fallen weg. Das Ziel "erstes Drehkreuz" in der Ziel-Leiste entfällt oder wird durch "Hauptquartier ausgebaut" ersetzt.
- **Welche Flughäfen**: Drehkreuz wählbar unter allen Weltdrehkreuzen und großen Flughäfen (`k >= 2`, 72 Orte). Das echte Drehkreuz der gewählten Airline ist vorausgewählt (Lufthansa Frankfurt, Austrian Wien, SAS Kopenhagen usw.). Grund: Nur 6 der 17 wählbaren Airlines haben ihr echtes Drehkreuz an einem Weltdrehkreuz.
- **Mehrere Airlines an einem Flughafen**: Höchstens zwei Airlines haben denselben Flughafen als Drehkreuz, jede mit eigenem Flugsteig (wie in echt London mit British Airways und Virgin, Dubai mit Emirates und flydubai).
- **Eigener Flugsteig**: nur Gates (kein Vorfeld), einzeln anbaubar, keine Versteigerung, keine Obergrenze. Wer am Drehkreuz einer anderen Airline landet, nutzt die geteilten Plätze wie heute.
- **Hauptquartier begrenzt die Flotte**: Mehr Flugzeuge als die Stufe erlaubt kann man nicht kaufen (Übernahmen gehen trotzdem, dann aber kein Kauf mehr bis zum Ausbau).
- **Küche**: Weil jede Klassen-Stufe Sitz, Essen und Kleinigkeiten zusammen verbessert, geht die Küche als eigenes Gebäude in den Klassen auf (offene Frage an Florian).
- **Analyse und Controller**: Die Assistenten (`ASSISTENTEN`, `einstellen`) fallen weg. Analyse-Abteilung Stufe 1 bis 3 übernimmt die Sterne des Analysten (`schaetzFehler`, Empfehlungen in `rat`). Der Wochenbericht des Controllers kommt mit der Finanzabteilung.
- **Wartung** war früher von Florian abgelehnt. Sein neuer Wunsch gilt.
- **Rivalen** haben dieselben Abteilungen und bauen sie menschlich aus. Sie unterscheiden sich nur noch in Tempo und Reihenfolge (der eine zuerst Wartung und Tanklager, der andere zuerst Business und Schulung), alle mit dem Ziel Premium.
- **Alle bei Null**: Alle Airlines starten mit demselben Geld, ohne Flugzeug, mit Büro und Drehkreuz, zu 100 % im Besitz ihrer Gründer. Schwierigkeit kommt nur noch aus Klugheit und Tempo der Rivalen (`GEGNER`), nicht aus Startvorsprung. An die Börse kommen Anteile erst, wenn eine Airline welche verkauft (Geldnot oder Wachstum).
- **Spielstände**: neuer Speicherschlüssel, alte Stände starten neu, Meldung beim ersten Start.

## Vorschlag für Zahlen (bitte prüfen und mit echtem Vorbild begründen)

Bezug: Flugzeuge kosten im Spiel 0,75 Mio (ATR 72) bis 13,5 Mio (A380), ein Gate an einem Weltdrehkreuz 18.000 € Miete am Tag.

**Hauptquartier**

| Stufe | Name | Flugzeuge bis | Bau | Unterhalt am Tag |
|---|---|---|---|---|
| 1 | Büro | 10 | Start | 2.000 € |
| 2 | Bürohaus | 20 | 1 Mio | 8.000 € |
| 3 | Zentrale | 50 | 5 Mio | 25.000 € |
| 4 | Konzernzentrale | 100 | 15 Mio | 60.000 € |
| 5 | Campus | ohne Grenze | 40 Mio | 120.000 € |

**Klassen** (Entwurf, je fünf Stufen; Stufe n ab Hauptquartier-Stufe n, Business frühestens ab Bürohaus, First frühestens ab Zentrale). Eine Stufe verbessert alles in dieser Klasse auf einmal: Sitz, Essen, Getränke, Unterhaltung, Gepäck, Lounge. Der Platz je Sitz bleibt gleich (Economy 1, Business etwa 2,5 auf Kurz- und 4 auf Langstrecke, First etwa 6,5 Economy-Sitze).

| Stufe | Economy | Business | First |
|---|---|---|---|
| 1 | Standardsitz, Essen zum Kaufen | Economy-Sitz mit freiem Nachbarsitz, Snack | Flachbett, Gourmet-Menü |
| 2 | Wasser und Snack gratis | Breiter Sitz, warmes Menü | Flachbett mit mehr Platz, Sterneküche |
| 3 | Bildschirm am Sitz, Menü auf Langstrecke | Liegesitz, Lounge am Drehkreuz | Suite, Chauffeur zum Flugzeug |
| 4 | Menü auch auf Kurzstrecke, mehr Freigepäck | Flachbett auf Langstrecke, Gourmet | Suite, à la carte |
| 5 | Gutes Menü, WLAN, Premium-Gefühl | Flachbett mit eigenem Gang, Sterneküche | Suite mit Tür, Dusche an Bord (A380) |

Vorschlag Wirkung: Jede Stufe hebt den Preis, den Reisende in dieser Klasse gern zahlen, um etwa 6 % (Economy) bis 10 % (Business, First), und bei gleichem Preis wählen Reisende die Airline mit der besseren Stufe. Jede Stufe kostet einmalig und je Gast mehr (Essen, Ausstattung). Vorbild für "fester Platz, steigende Qualität": Kabinen-Nachrüstungen echter Airlines (Lufthansa Allegris, Emirates Premium-Umbau). Ziel: Jede Stufe lohnt sich irgendwann, die letzten erst mit großem Netz und vielen Langstrecken.

**Weitere Abteilungen**: Stufe 1 ab Bürohaus, Stufe 2 ab Zentrale, Stufe 3 ab Konzernzentrale. Ausnahme Analyse: Stufe 1 schon im Büro (damit die erste Strecke nicht blind gewählt wird). Jede Stufe kostet einmalig (Richtwert 0,5 / 2 / 6 Mio) plus Unterhalt am Tag (Personal).

| Abteilung | ohne | Stufe 1 | Stufe 2 | Stufe 3 | Vorbild |
|---|---|---|---|---|---|
| Tanklager | Marktpreis | Kerosin −4 % | −8 % | −12 % | Großeinkauf und Preisabsicherung (Hedging) großer Airlines |
| Wartung | alle 3 Tage 8 Std. Ausfall, Fremdwartung teurer | alle 5 Tage, 6 Std. | alle 8 Tage, 4 Std. | alle 12 Tage, 3 Std., Technik −10 % | A-Check, Lufthansa Technik |
| Schulung | – | Reisende wählen dich bei gleichem Preis etwas lieber (+3 %), Sterne höher | +6 % | +10 % | Singapore Airlines, Crew-Akademien |
| Finanzen | keine Börse | Aktien kaufen/verkaufen, eigene Anteile verkaufen, Wochenbericht | Kreditzins −25 %, halbe Börsengebühr | Übernahmen ab 51 % | Investor Relations, M&A-Abteilung |
| Analyse | Schätzung ±30 % | ±18 %, empfiehlt Flugzeug, Preis, Platz | ±9 %, schlägt Sitzklassen vor | ±3 %, sagt bei laufenden Linien, was man ändern sollte | Netzplanung, Revenue Management |

Wartung: Die heutige Kostenstelle `technik` enthält schon Wartung. Bitte nicht doppelt rechnen. Ein Flugzeug in Wartung fliegt in dieser Zeit nicht, die Linie verliert die Flüge (keine Strafe darüber hinaus).

**Eigener Flugsteig**: Start mit 2 Gates. Jedes weitere Gate einmalig nach Größe des Flughafens (Richtwert 150.000 € groß, 300.000 € Weltdrehkreuz), Unterhalt 40 % der heutigen Gate-Miete (wie heute `drehkreuzRabatt`). Keine Obergrenze. Ein Gate anbauen geht sofort.

**Start bei Null**: Alle mit 1,1 Mio (`REGELN.startGeld`). Bitte prüfen, ob man an einem teuren Weltdrehkreuz (hohe Landegebühren) mit einem kleinen Flugzeug überhaupt einen guten Start hat. Wenn nicht: Startgeld nach Drehkreuz-Größe oder Gebühren für die Heimat-Airline senken (in echt zahlen Heimat-Airlines Mengenrabatte).

## Schnittstelle für die Oberfläche

Claude baut die Oberfläche auf diese Funktionen. Bitte genau diese Namen exportieren (oder vorher sagen, warum anders):

- `HQ_STUFEN` (Liste: `id`, `name`, `flotteMax`, `preis`, `unterhalt`) und `ABTEILUNGEN` (je `id`: `name`, `stufen` mit `preis`, `unterhalt`, `abHq`, `text` in einfachen Worten).
- `hqAusbauen(st, aid)` und `abteilungKaufen(st, aid, id)`: geben `{ ok, grund }` zurück (`grund`: `"geld"`, `"hq"`, `"max"`).
- `ausbauVorschau(st, aid, id)` (für `"hq"`, jede Abteilung und `"gate"`): `{ preis, unterhalt, wirkung: [{ text, vorher, nachher }], gewinnVorher, gewinnNachher, tageBisBezahlt }`. Damit sieht man vor jedem Kauf, was er bewirkt.
- `flottenGrenze(st, aid)`: `{ jetzt, max, naechsteStufe }`.
- `drehkreuzWahl(airlineIndex)`: erlaubte Orte und vorausgewählter Ort. `neuesSpiel({ ..., drehkreuz })`.
- `flugsteig(st, aid)`: `{ stadt, gates, belegt }`, `gateAnbauen(st, aid)`.
- `wartung(st, aid, fid)`: `{ faelligInTagen, inWartungBis, intervall, dauer }`; Flugzeuge in Wartung tragen ein Kennzeichen, das die Karte zeigen kann.
- `klassen(st, aid)`: `{ eco, business, first }` mit Stufe (0 = nicht gebaut) und je Stufe `text` (was die Reisenden bekommen) und Preiswirkung.
- Meldungen über `melden` auch für Rivalen ("Aurelia baut eine Wartungshalle").

## Bilder

Bitte nach den Regeln in `BILDER-AUFTRAG.md` erstellen und hochladen, Abschnitt **9. Hauptquartier und Flugsteig** (Dateinamen und Prompts stehen dort). Fehlt ein Bild, zeigt das Spiel einen Platzhalter.

## Offene Fragen zum Service (klärt Florian noch, bitte deine Meinung dazu)

1. Bleibt die Aufteilung der Sitzklassen je Linie einstellbar (wie viel Business im Flugzeug), sobald die Klasse gebaut ist?
2. Welche Klassen-Stufe erwartet jede Gästeart? Vorschlag: Sparfüchse Economy 1, Familien Economy 2, Geschäftsreisende Economy 3 oder Business 2, Genießer Economy 4, Business 3, First 2. Die Sterne entstehen weiter aus "bekommen gegen erwartet", dazu Schulung und Pünktlichkeit (Wartung).
3. Bleiben die drei Preisstufen (Billiger, Normal, Teurer) je Linie, oder legt die Klassen-Stufe den Preis fest?
4. Die Gründe je Gästeart (PR 82, "warum fliegen sie mit dir") nennen künftig die fehlende Klassen-Stufe statt Sitz oder Essen ("wünschen sich Business Stufe 3"). Passt das?

## Was wir von dir wissen wollen

1. Sind die Klassen-Stufen in der richtigen Reihenfolge, und sind Preise, Unterhalt und Wirkungen realistisch? Was würdest du ändern, mit welchem Vorbild?
2. Ist "alle 3 Tage Wartung" mit 1 Spieltag = 20 Sekunden sinnvoll, und wie lang soll ein Ausfall sein?
3. Funktioniert der Start bei Null für alle 26 Airlines, ohne dass die ersten Minuten leer und langweilig wirken?
4. Gibt es eine Abteilung, die sich nie lohnt, oder eine Reihenfolge, die immer die beste ist (dann ist es keine Entscheidung mehr)?
5. Was passiert mit dem Drehkreuz, dem Flugsteig und den Abteilungen der übernommenen Airline bei einer Übernahme? Unser Vorschlag: Ihr Flugsteig wird zu normalen gemieteten Gates des Käufers, ihre Abteilungen fallen weg (ihr Wert steckt im Kurs).
6. Wirkt etwas davon zu komplex für einen Spieler auf dem iPhone?

## Bauauftrag

### Feste Regeln
- **Nur Rechenkern und Bilder.** Du änderst `web/airline/airline-logik.js`, die Tests unter `web/tests/` und lädst Bilder hoch. `web/airline/airline-spiel.js` (Oberfläche) baust du **nicht** um. Wo alte Funktionen wegfallen, die die Oberfläche aufruft (`einstellen`, `drehkreuzKaufen` usw.), lass bis zum Umbau der Oberfläche eine dünne Hülle stehen, damit das Spiel nicht abstürzt.
- **Realismus vor Gleichgewicht.** Jede Zahl mit echtem Vorbild. Lässt sich etwas in realistischen Spannen nicht ausgleichen, Florian das sagen.
- **Rivalen ziehen mit.** Jede neue Funktion nutzen auch die Rivalen, menschlich (Stil aus `CHARAKTER`, Abwägen, Stärke je Schwierigkeit über `GEGNER`).
- **Eigener Branch**, Pull Request, **nichts auf main ohne Florians Okay.** Deine Pull Requests bleiben offen, bis Claude die Oberfläche dazu gebaut hat; beides geht zusammen online.
- **Tests**: `node --test web/tests/*.test.js` muss bestehen, neue Regeln bekommen Tests in `web/tests/airline.test.js`.
- Alle Texte in `text`-Feldern auf Deutsch, einfache Worte, ein Satz.

### Wo im Code (Stand main 1fff2c7, Zeilen ungefähr)
- `REGELN` (ab Zeile 15): Stellschrauben. Weg: `drehkreuzPreis`, `drehkreuzErstes`, `drehkreuzAufschlag`, `drehkreuzLinien`, `kiDrehkreuze`, `drehkreuzPlaetze`, `boerseAbDrehkreuz` (Börse hängt jetzt an der Finanzabteilung). Bleibt: `drehkreuzRabatt`, `drehkreuzGaeste`, alles zu Umsteigern.
- `GRUNDSAETZE`, `VORLAGEN`, `KABINENDIENST`, `kabinenDienst`, `dienstSetzen`, `urteil`, `dienstFaktor` (ab Zeile 95): ersetzt durch die drei Klassen-Ausbauten. Sitzabstand fällt weg.
- Gästearten (`GAESTE`, `mischung`, `STUFEN`, `gastGruende`, `gaesteUrteil`) bleiben. Die Erwartung je Gästeart und Klasse (heute `KABINENDIENST[..].soll` mit Sitz und Essen) wird eine Mindest-Stufe der Klasse, z. B. Geschäftsreisende erwarten Business Stufe 2, Genießer Stufe 3. Darunter kommen deutlich weniger, darüber etwas mehr und sie zahlen mehr (wie heute in `urteil`).
- `strategie`, `betriebsProfil` (ab Zeile 3188), ihre Nutzung in den Kosten (um Zeile 1123, 1237, 2330) und `verleihen` (Zeile 3253): Strategien und die Wertungen Billig/Urlaub/Premium/Regional fallen weg, nur "Gesamt" bleibt.
- `takt`, `bodenzeit` (ab Zeile 765): Wartung nimmt Flugstunden weg.
- Kosten je Linie (um Zeile 1134 und 2331): Kerosin mal Tanklager-Rabatt, Technik mal Wartungsstufe, Essen und Ausstattung je Gast nach Klassen-Stufe.
- `verwaltung` (Zeile 1414): fällt weg (anderer PR), dafür Unterhalt von Hauptquartier und Abteilungen in den festen Kosten.
- `rat`, `vorschau`, `sichtFuer`, `REGELN.schaetzFehler`: hängen an der Analyse-Abteilung statt an `assistenten.analyst`.
- `ASSISTENTEN`, `einstellen` (ab Zeile 1779): fallen weg.
- `drehkreuzPreis`, `drehkreuzMoeglich`, `drehkreuzKaufen` (ab Zeile 1791): fallen weg, das Drehkreuz entsteht in `neuesSpiel`.
- `uebernehmen` (ab Zeile 2050): Aktientausch statt Verschwinden der übrigen Anteile. Vorgeschlagene Umrechnung: Restwert W = Kurs des Ziels × (100 − Anteil des Käufers); die übrigen Halter bekommen zusammen den Anteil s = W / (Börsenwert des Käufers + W) am Käufer, anteilig nach ihren Anteilen am Ziel; alle bisherigen Halter des Käufers werden um (1 − s) verdünnt. Vor dem Kauf muss die Oberfläche zeigen können "Danach hast du noch X % an deiner Airline" (Funktion `uebernahmeVorschau`). Rivalen-KI bedenkt die Verdünnung.
- `neueAirline`, `neuesSpiel`, `rivalenAufstellen` (ab Zeile 2158): Start bei Null, Drehkreuz und Büro für alle, keine Startflotten (`RIVALEN_GELD`, `START_TYP`, `RIVALEN_FLOTTE` fallen weg). Drehkreuz der Rivalen: ihr echtes, sonst der größte freie Flughafen ihres Kontinents.
- Rivalen-KI (`kiNeueLinie`, `kiChancen`, `CHARAKTER`, `GEGNER`): Hauptquartier ausbauen, bevor die Grenze bremst; Abteilungen nach Stil; Gates am eigenen Flugsteig anbauen.
- Tests: `web/tests/probepartie.js`, `web/tests/balance.js`: Test-Spieler baut Hauptquartier und Abteilungen nach einfacher Regel.

### Messen (Stufe Mittel zuerst, sechs Partien, Tag 300, siehe `BALANCE-AUFTRAG.md`)
- An welchem Tag erreichen Spieler und Rivalen die Hauptquartier-Stufen?
- Wie viel Prozent der Flugzeuge stehen im Schnitt in Wartung, je Wartungsstufe?
- Nach wie vielen Tagen bezahlt sich jede Abteilungsstufe, und in welcher Reihenfolge bauen gute Spieler? Ziel: Jede Stufe bezahlt sich in vernünftiger Zeit, aber nicht jede sofort; Business und First lohnen sich erst mit genug Langstrecken und großen Städten.
- Wie viele Flugzeuge haben Spieler und Rivalen an Tag 50, 150, 300 (Vergleich zu heute)?
- Wie viele Übernahmen gibt es, und wie viel Prozent ihrer eigenen Airline halten die Käufer danach?

### Reihenfolge und Abgabe
Drei Pull Requests, jeder mit Messung und kurzer Zusammenfassung für Florian in einfachen Worten (was sich ändert, Zahlen vorher/nachher, wo bewusst von diesem Auftrag abgewichen wurde):
1. Start bei Null, Drehkreuz ab Start, eigener Flugsteig, Hauptquartier mit Flottengrenze, Spielstände zurücksetzen.
2. Abteilungen (Analyse und Finanzen ersetzen die Assistenten; Tanklager, Wartung, Schulung) und die drei Klassen-Ausbauten, Strategien und Sonderwertungen weg, Rivalen bauen mit.
3. Übernahme per Aktientausch.
