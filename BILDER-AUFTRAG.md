# Bildauftrag für ChatGPT: Airlines (Airline-Manager)

Diese Datei ist der komplette Auftrag. Bitte alles hier lesen und dann die Bilder erstellen und hochladen. Die Weltkarte zeichnet das Spiel selbst aus echten Landkarten-Daten, dafür ist **kein** Bild nötig.

## Regeln (bitte genau einhalten)

1. **Repository:** `flo-horn-sketch/Iphone-Game`, Branch `main`.
2. **Ordner:** jedes Bild nach `web/grafiken/`.
3. **Dateiname:** exakt wie in der Tabelle, klein geschrieben, Endung `.png`. Ein anderer Name wird vom Spiel nicht gefunden.
4. **Format:** PNG, Größe wie in der Tabelle angegeben.
5. **Kein Text im Bild:** keine Schrift, keine Buchstaben, keine Zahlen, keine Wasserzeichen.
6. **Nur Bilder hochladen.** Keine anderen Dateien ändern. Die Liste `web/grafiken/vorhanden.json` wird beim Veröffentlichen automatisch erzeugt.
7. Ein Commit pro Bild oder mehrere Bilder in einem Commit sind beide in Ordnung. Commit-Text zum Beispiel: `Bild air-start hinzugefügt`.
8. Ein Bild, das schon existiert, nur ersetzen, wenn ausdrücklich gewünscht.
9. Reihenfolge: von oben nach unten. Nach jedem Bild ist es sofort im Spiel sichtbar (ein paar Minuten nach dem Hochladen). Fehlende Bilder zeigt das Spiel als Platzhalter.

## Stil (vor jeden Prompt setzen)

> Moderne, freundliche Illustration im Stil eines hochwertigen Reiseplakats, leicht gemalt, klare Formen, sanfte Verläufe. Farben: Nachtblau, Himmelblau, warmes Gold, etwas Abendrot. Echte Flugzeugtypen, aber erfundene Airlines: keine Logos, keine Markennamen, keine echten Airline-Lackierungen. Keine Schrift, kein Text, keine Buchstaben, keine Zahlen.

## Die Bilder (in dieser Reihenfolge)

### 1. Startbild

| Datei | Größe | Prompt |
|---|---|---|
| `air-start.png` | 1536 × 1024 | Blick aus einem großen Terminalfenster auf ein Vorfeld bei Nacht: mehrere Flugzeuge an Gates, Lichter, ein Tower, in der Ferne startet ein Flugzeug. Eher dunkel und ruhig, weil Text darüber liegt. |

### 1b. Sperrbildschirm „Gerade im Umbau“ (neu)

| Datei | Größe | Prompt |
|---|---|---|
| `air-umbau.png` | 1536 × 1024 | Nächtliche Flugzeughalle: ein Flugzeug steht mit offenen Triebwerksabdeckungen im Hangar, davor Arbeitsbühnen, Werkzeugwagen und warmes goldenes Arbeitslicht. Eher dunkel und ruhig, weil Text darüber liegt. |

### 3. Die zwölf Flugzeugtypen (echte Typen, Seitenansicht, schlichter Hintergrund)

Die Bilder erscheinen groß im Flugzeug-Store und klein im Linien-Editor. Flugzeug groß und mittig, von der Seite, leicht schräg, schlichter heller Himmel als Hintergrund. Der Typ soll gut erkennbar sein. Alle in derselben neutralen Lackierung: weiß mit goldenem Streifen und nachtblauem Leitwerk, ohne Logo und ohne Schrift. Die bisherigen Dateinamen bleiben.

| Datei | Größe | Prompt |
|---|---|---|
| `air-flugzeug-libelle.png` | 1024 × 1024 | Eine ATR 72-600: Turboprop-Regionalflugzeug mit hohen Flügeln, zwei Propellertriebwerken und T-Leitwerk. |
| `air-flugzeug-falke.png` | 1024 × 1024 | Eine Embraer E195-E2: schlanker Regionaljet mit zwei großen Triebwerken unter den Flügeln. |
| `air-flugzeug-kranich.png` | 1024 × 1024 | Ein Airbus A321neo: langer Schmalrumpf-Jet mit zwei Triebwerken und nach oben gebogenen Flügelspitzen (Sharklets). |
| `air-flugzeug-albatros.png` | 1024 × 1024 | Eine Boeing 787-9 Dreamliner: Großraumjet mit sehr langen, elegant nach oben gebogenen Flügeln und gezackten Triebwerksverkleidungen. |
| `air-flugzeug-dash8.png` | 1024 × 1024 | Eine De Havilland Dash 8-400: schlankes Turboprop-Flugzeug mit hohen Flügeln, zwei großen Propellern und T-Leitwerk, länger als eine ATR. |
| `air-flugzeug-crj900.png` | 1024 × 1024 | Eine Bombardier CRJ900: schmaler Regionaljet mit zwei Triebwerken hinten am Rumpf und T-Leitwerk. |
| `air-flugzeug-a220.png` | 1024 × 1024 | Ein Airbus A220-300: moderner schlanker Jet mit großen Triebwerken unter den Flügeln und auffällig großen Kabinenfenstern. |
| `air-flugzeug-b737.png` | 1024 × 1024 | Eine Boeing 737 MAX 8: Schmalrumpf-Jet mit flachen Triebwerken und gespaltenen Flügelspitzen. |
| `air-flugzeug-a320.png` | 1024 × 1024 | Ein Airbus A320neo: Schmalrumpf-Jet mit großen runden Triebwerken und Sharklets an den Flügelspitzen. |
| `air-flugzeug-a350.png` | 1024 × 1024 | Ein Airbus A350-900: Großraumjet mit geschwungenen Flügelspitzen und markanten dunklen Cockpitfenstern (wie eine Maske). |
| `air-flugzeug-b777.png` | 1024 × 1024 | Eine Boeing 777-300ER: sehr langer Großraumjet mit zwei riesigen Triebwerken und sechs Rädern pro Hauptfahrwerk. |
| `air-flugzeug-a380.png` | 1024 × 1024 | Ein Airbus A380: riesiges Doppelstock-Flugzeug mit vier Triebwerken und zwei durchgehenden Fensterreihen. |

### 3b. Flugzeuge in der Lackierung der Airline (neu)

Im Spiel führt man jetzt eine echte Airline, je nach Startflughafen. Die eigenen Flugzeuge sollen in den Farben dieser Airline erscheinen. Fehlt ein Bild, zeigt das Spiel das neutrale Flugzeug aus Abschnitt 3, es geht also nichts kaputt.

**Abweichungen von den Regeln oben, nur für diesen Abschnitt:**

- **Ordner:** `web/grafiken/lack/` (nicht `web/grafiken/`). Die Liste `lack.json` entsteht beim Veröffentlichen von selbst.
- **Dateiname:** `air-flugzeug-<typ>-<kürzel>.png`, alles klein. Beispiel: der A320neo von Lufthansa heißt `air-flugzeug-a320-lh.png`.
- **Größe:** 768 × 768, PNG.
- **Bild:** dasselbe Flugzeug wie in Abschnitt 3 (gleicher Typ, gleiche Seitenansicht, gleicher schlichter heller Himmel), nur die Lackierung ist anders.
- **Lackierung:** Farben und Aufteilung wie in der Tabelle der Airlines beschrieben. **Kein Logo, kein Schriftzug, kein Wappen, keine Buchstaben, keine Zahlen**, auch nicht am Leitwerk: nur Farbflächen und Streifen.
- **Reihenfolge:** eine Airline nach der anderen, in der Reihenfolge der Tabelle, je Airline alle zwölf Typen. Jede fertige Airline ist sofort im Spiel sichtbar.

**Die zwölf Typen** (Beschreibung des Flugzeugs wie in Abschnitt 3):

| `<typ>` | Flugzeug |
|---|---|
| `libelle` | ATR 72-600 |
| `dash8` | De Havilland Dash 8-400 |
| `crj900` | Bombardier CRJ900 |
| `falke` | Embraer E195-E2 |
| `a220` | Airbus A220-300 |
| `b737` | Boeing 737 MAX 8 |
| `a320` | Airbus A320neo |
| `kranich` | Airbus A321neo |
| `albatros` | Boeing 787-9 |
| `a350` | Airbus A350-900 |
| `b777` | Boeing 777-300ER |
| `a380` | Airbus A380 |

**Die Airlines** (17 Stück, also 204 Bilder):

| `<kürzel>` | Airline (Heimat) | Lackierung |
|---|---|---|
| `lh` | Lufthansa (Frankfurt) | Rumpf ganz weiß, Leitwerk und Rumpfende tief dunkelblau, Triebwerke weiß. Sehr schlicht. |
| `ba` | British Airways (London) | Rumpf oben weiß, Bauch dunkelblau, Triebwerke dunkelblau, Leitwerk mit geschwungenen Bändern in Rot, Weiß und Dunkelblau. |
| `af` | Air France (Paris) | Rumpf weiß, Leitwerk mit schrägen Streifen in Dunkelblau, Weiß und Rot, Triebwerke weiß. |
| `kl` | KLM (Amsterdam) | Rumpf oben kräftig hellblau, schmaler dunkelblauer Streifen in der Mitte, Bauch weiß, Leitwerk weiß, Triebwerke hellblau. |
| `ib` | Iberia (Madrid) | Rumpf weiß, Leitwerk mit geschwungenen Flächen in Rot und Gelb, Triebwerke weiß. |
| `tk` | Turkish Airlines (Istanbul) | Rumpf weiß, Bauch hellgrau, Leitwerk kräftig rot, Triebwerke weiß. |
| `en` | Air Dolomiti (München) | Rumpf weiß, Leitwerk und Triebwerke türkisgrün. |
| `az` | ITA Airways (Rom) | Rumpf ganz in leuchtendem Azurblau, Leitwerk mit Streifen in Grün, Weiß und Rot, Triebwerke azurblau. |
| `os` | Austrian (Wien) | Rumpf weiß, Leitwerk rot mit einem weißen Querband, Triebwerke rot. |
| `sk` | SAS (Kopenhagen) | Rumpf hellgrau-beige, Leitwerk und Rumpfende dunkelblau, Triebwerke orange. |
| `ei` | Aer Lingus (Dublin) | Rumpf weiß, Leitwerk und Triebwerke in kräftigem Blaugrün. |
| `tp` | TAP Air Portugal (Lissabon) | Rumpf weiß, Leitwerk mit Flächen in Grün und Rot, Triebwerke weiß. |
| `a3` | Aegean (Athen) | Rumpf weiß, Leitwerk dunkelblau mit hellblauen geschwungenen Linien, Triebwerke dunkelblau. |
| `u2` | easyJet (Berlin) | Rumpf weiß, Leitwerk und Triebwerke kräftig orange. |
| `lo` | LOT (Warschau) | Rumpf weiß, Leitwerk dunkelblau, schmaler dunkelblauer Streifen entlang der Fenster, Triebwerke weiß. |
| `ew` | Eurowings (Hamburg) | Rumpf weiß, Leitwerk bordeauxrot mit einem türkisen Streifen, Triebwerke bordeauxrot. |
| `ay` | Finnair (Helsinki) | Rumpf ganz weiß, Leitwerk weiß mit dunkelblauer Spitze, Triebwerke weiß. Sehr schlicht und kühl. |

### 4c. Du als Manager (Porträts, quadratisch, neu)

Beim Start wählt man sein Aussehen aus sechs Gesichtern (bei „Divers“ aus allen zwölf). Werden rund gezeigt: groß auf der Profil-Seite, klein oben links neben dem Geld und in der Rangliste. Gesicht groß und mittig, Kopf und Schultern, freundlich und selbstbewusst, Business-Kleidung, schlichter nachtblauer Hintergrund mit leichtem goldenem Licht. Erfundene Personen, alle im selben Stil und gleich groß im Bild, damit sie nebeneinander passen.

| Datei | Größe | Prompt |
|---|---|---|
| `mgr-frau-1.png` | 1024 × 1024 | Managerin Mitte dreißig, schulterlange braune Haare, warmes Lächeln, dunkelblauer Blazer. |
| `mgr-frau-2.png` | 1024 × 1024 | Managerin Ende zwanzig, blonder Pferdeschwanz, wacher Blick, weiße Bluse mit goldener Kette. |
| `mgr-frau-3.png` | 1024 × 1024 | Managerin um die vierzig, dunkle Haut, kurze Locken, entschlossenes Lächeln, roter Blazer. |
| `mgr-frau-4.png` | 1024 × 1024 | Managerin um die fünfzig, silbergrauer Bob, schmale Brille, eleganter grauer Hosenanzug. |
| `mgr-frau-5.png` | 1024 × 1024 | Managerin Anfang dreißig, ostasiatisch, glatte schwarze Haare, ruhiger kluger Blick, dunkelgrüner Blazer. |
| `mgr-frau-6.png` | 1024 × 1024 | Managerin Mitte vierzig, rote Haare hochgesteckt, Sommersprossen, verschmitztes Lächeln, Seidenschal. |
| `mgr-mann-1.png` | 1024 × 1024 | Manager Mitte dreißig, kurze braune Haare, Dreitagebart, offenes Lächeln, dunkelblauer Anzug ohne Krawatte. |
| `mgr-mann-2.png` | 1024 × 1024 | Manager um die vierzig, dunkle Haut, Glatze, gepflegter Bart, selbstsicheres Lächeln, grauer Anzug mit goldener Krawatte. |
| `mgr-mann-3.png` | 1024 × 1024 | Manager Ende zwanzig, blonde Haare zur Seite gekämmt, glatt rasiert, ehrgeiziger Blick, hellblaues Hemd mit Weste. |
| `mgr-mann-4.png` | 1024 × 1024 | Manager um die sechzig, graue Haare, Brille, erfahrenes gelassenes Lächeln, dunkler Anzug mit Einstecktuch. |
| `mgr-mann-5.png` | 1024 × 1024 | Manager Anfang dreißig, südländisch, dunkle lockige Haare, breites Lächeln, Sakko über Rollkragenpullover. |
| `mgr-mann-6.png` | 1024 × 1024 | Manager Mitte vierzig, südasiatisch, kurze schwarze Haare, gepflegter Schnurrbart, ruhiger Blick, dunkelgrüner Anzug. |

### 7. App-Symbol (für den Home-Bildschirm)

Diese zwei Dateien kommen ausnahmsweise **nicht** nach `web/grafiken/`, sondern direkt nach `web/` und ersetzen die alten Dateien dort.

| Datei | Größe | Prompt |
|---|---|---|
| `web/app-icon.png` | 1024 × 1024 | App-Symbol: ein stilisiertes weißes Flugzeug mit goldenem Streifen steigt schräg nach oben vor nachtblauem Hintergrund mit einem goldenen Bogen wie eine Fluglinie. Sehr einfache, klare Form, ohne Rand, ohne Schrift. |
| `web/app-icon-180.png` | 180 × 180 | Genau dasselbe Bild, nur verkleinert auf 180 × 180. |

### 8. Symbole (klein, ersetzen alle Standard-Symbole im Spiel)

Alle Symbole im selben Stil. Diesen Satz **statt** des allgemeinen Stils vor jeden Symbol-Prompt setzen:

> Einzelnes Spiel-Symbol, flach mit leichtem Verlauf, kräftige klare Umrisse, Farben Nachtblau, Himmelblau, warmes Gold und Weiß, mittig, füllt das Bild fast ganz aus, **durchsichtiger Hintergrund**, kein Rahmen, kein Schatten nach außen, keine Schrift. Muss auch winzig klein (20 Pixel) noch erkennbar sein.

Wichtig: PNG mit **durchsichtigem Hintergrund**, quadratisch 256 × 256. Das Spiel zeigt jedes Symbol in fester Größe, auch wenn das Bild größer ist.

| Datei | Größe | Motiv |
|---|---|---|
| `ico-flugzeug.png` | 256 × 256 | Passagierjet von oben, schräg nach rechts oben |
| `ico-duell.png` | 256 × 256 | zwei gekreuzte Säbel |
| `ico-runter.png` | 256 × 256 | schlichtes Dreieck, Spitze nach unten, kräftiges Rot |
| `ico-sonne.png` | 256 × 256 | Sonne |
| `ico-fruehling.png` | 256 × 256 | junger grüner Spross |
| `ico-herbst.png` | 256 × 256 | Herbstblatt |
| `ico-winter.png` | 256 × 256 | Schneeflocke |
| `ico-landerecht.png` | 256 × 256 | Eintrittskarte / Ticketabschnitt |
| `ico-pfeil-runter.png` | 256 × 256 | Pfeil nach unten |
| `ico-pfeil-hoch.png` | 256 × 256 | Pfeil nach oben |
| `ico-pokal.png` | 256 × 256 | goldener Pokal |
| `ico-stoppuhr.png` | 256 × 256 | Stoppuhr |
| `ico-bericht.png` | 256 × 256 | Klemmbrett mit Blatt |
| `ico-ziel.png` | 256 × 256 | Zielscheibe mit Pfeil |
| `ico-geschenk.png` | 256 × 256 | Geschenk mit Schleife |
| `ico-preis.png` | 256 × 256 | Euro-Geldschein |
| `ico-muenze.png` | 256 × 256 | goldene Münze |
| `ico-bank.png` | 256 × 256 | Bankgebäude |
| `ico-essen.png` | 256 × 256 | Teller mit Messer und Gabel |
| `ico-premium.png` | 256 × 256 | zwei Sektgläser |
| `ico-koffer.png` | 256 × 256 | Rollkoffer |
| `ico-sitz.png` | 256 × 256 | Flugzeugsitz |
| `ico-umsteiger.png` | 256 × 256 | zwei Pfeile im Kreis |
| `ico-neu.png` | 256 × 256 | kreisförmiger Aktualisieren-Pfeil |
| `ico-stern.png` | 256 × 256 | goldener Stern, gefüllt |
| `ico-ausbau.png` | 256 × 256 | Baukran |
| `ico-sicher.png` | 256 × 256 | Schutzschild |
| `ico-beste.png` | 256 × 256 | drei Funkelsterne |
| `ico-warnung.png` | 256 × 256 | Warndreieck |
| `ico-welt.png` | 256 × 256 | Erdkugel |
| `ico-zeitung.png` | 256 × 256 | Zeitung |
| `ico-statistik.png` | 256 × 256 | Balkendiagramm mit drei Balken |
| `ico-teilen.png` | 256 × 256 | Teilen-Symbol wie in Safari: Quadrat mit Pfeil nach oben |
| `ico-homescreen.png` | 256 × 256 | Handy mit einem Plus-Zeichen auf dem Bildschirm |
| `ico-ton-an.png` | 256 × 256 | Lautsprecher mit zwei Schallwellen |
| `ico-ton-aus.png` | 256 × 256 | Lautsprecher, daneben ein kleines Kreuz statt Schallwellen |
| `ico-musik.png` | 256 × 256 | Zwei verbundene Musiknoten |
| `ico-aktie.png` | 256 × 256 | Aufsteigende Kurslinie mit Pfeil nach oben über drei Balken |
| `ico-drehkreuz.png` | 256 × 256 | Stern aus Fluglinien, die sich in einem goldenen Punkt treffen |
| `ico-gate.png` | 256 × 256 | Fluggastbrücke von der Seite, die an eine Flugzeugtür andockt |
| `ico-vorfeld.png` | 256 × 256 | Flugzeug von oben auf einer markierten Parkfläche, daneben ein kleiner Bus |
| `ico-wechsel.png` | 256 × 256 | Zwei Pfeile, die die Plätze tauschen |
| `ico-spielstand.png` | 256 × 256 | Spielstände: drei übereinanderliegende Speicherkarten, die oberste golden |
| `ico-zug.png` | 256 × 256 | Moderner Schnellzug von vorne-schräg (Grund "Zu kurz: viele fahren Zug") |
| `ico-andrang.png` | 256 × 256 | Dichte Menschenmenge mit Koffern, von der Seite (Grund "Viel Andrang") |
| `ico-kerosin.png` | 256 × 256 | Zapfsäule mit Tropfen, goldgelb (Grund "Viel Kerosin") |

### 9. Hauptquartier, Abteilungen, Klassen und eigener Flugsteig (neu, siehe `HAUPTQUARTIER-AUFTRAG.md`)

Allgemeiner Stil wie oben. Gebäude als freundliche, leicht schräg von oben gesehene Illustration (isometrisch), freigestellt auf ruhigem, hellem Himmel, damit sie auf einer Karte gut wirken. Alle Gebäude in derselben Farbwelt (Nachtblau, Himmelblau, warmes Gold), damit sie zusammen wie ein Gelände aussehen. Kein Logo, keine Schrift.

| Datei | Größe | Prompt |
|---|---|---|
| `hq-1.png` | 1536 × 768 | Kleines gemietetes Büro: zwei Fenster im Erdgeschoss eines Hauses am Flughafenzaun, davor ein Fahrrad, im Hintergrund ein startendes Flugzeug. Bescheiden, aber hoffnungsvoll. |
| `hq-2.png` | 1536 × 768 | Eigenes kleines Bürohaus mit drei Stockwerken, Glasfront, Parkplatz mit ein paar Autos, Flughafen im Hintergrund. |
| `hq-3.png` | 1536 × 768 | Moderne Zentrale: großes Bürogebäude aus Glas und hellem Stein, Vorplatz mit Fahnenmasten ohne Flaggen-Motiv, Flugzeuge am Horizont. |
| `hq-4.png` | 1536 × 768 | Konzernzentrale: geschwungenes Hochhaus aus Glas neben dem Flughafen, ein Flugzeugleitwerk als Skulptur auf dem Vorplatz, abends mit warmem Licht. |
| `hq-5.png` | 1536 × 768 | Weitläufiger Airline-Campus: mehrere moderne Gebäude, Grünflächen, Wartungshalle und Schulungszentrum im Hintergrund, ein Großraumflugzeug rollt vorbei. Eindrucksvoll. |
| `abt-tanklager.png` | 1024 × 768 | Tanklager am Flughafen: drei runde weiße Tanks mit goldenem Streifen, Tankwagen davor. |
| `abt-wartung.png` | 1024 × 768 | Große Wartungshalle mit offenem Tor, darin ein Jet mit geöffneter Triebwerksverkleidung, Arbeitsbühnen und Techniker. |
| `abt-kueche.png` | 1024 × 768 | Helle Airline-Cateringküche am Flughafen. Köche bereiten Mahlzeiten für Bordtrolleys vor, Edelstahl und warmes Licht. |
| `abt-schulung.png` | 1024 × 768 | Schulungszentrum für Flugbegleiter: Kabinen-Nachbau im Raum, Trainerin zeigt einer Gruppe in Uniform den Service am Wagen. |
| `abt-finanzen.png` | 1024 × 768 | Finanzabteilung: helles Büro mit großen Bildschirmen voller Kurskurven, Blick aufs Vorfeld. |
| `abt-analyse.png` | 1024 × 768 | Analyse-Abteilung: Team an einem großen Tisch mit leuchtender Weltkarte und Fluglinien als Bögen. |
| `air-flugsteig.png` | 1536 × 768 | Eigener Flugsteig an einem Terminal von schräg oben: ein langer Arm mit vielen Fluggastbrücken, an denen Flugzeuge in derselben Lackierung stehen, am Ende eine Baustelle für weitere Gates. |

Klassen: die Kabine von innen, Blick nach vorn, ohne Menschen oder mit wenigen ohne erkennbare Gesichter. Jede Stufe sichtbar besser als die vorige, damit man den Ausbau sieht. Innerhalb jeder Klasse bleiben Kamerawinkel, Anordnung, Sitzabstand und Grundfläche gleich. Jede Stufe wirkt durch Material, Form und sichtbare Sitzfunktionen hochwertiger. Keine Speisen, Getränke oder Menütabletts in den Kabinenbildern.

| Datei | Größe | Prompt |
|---|---|---|
| `klasse-eco-1.png` | 1024 × 768 | Einfacher Stoffsitz mit fester Kopfstütze. |
| `klasse-eco-2.png` | 1024 × 768 | Konturierter Sitz mit besserer Polsterung. |
| `klasse-eco-3.png` | 1024 × 768 | Verstellbare Kopfstütze mit Seitenflügeln. |
| `klasse-eco-4.png` | 1024 × 768 | Ergonomische Rückenlehne mit verstellbarer Neigung. |
| `klasse-eco-5.png` | 1024 × 768 | Hochwertiger Sitz mit fein einstellbarer Lordosenstütze und edlen Bezügen. |
| `klasse-business-1.png` | 1024 × 768 | Gepolsterter Sitz mit eigener Armlehne. |
| `klasse-business-2.png` | 1024 × 768 | Kontursitz mit verstellbarer Kopfstütze. |
| `klasse-business-3.png` | 1024 × 768 | Liegesitz mit ausfahrbarer Beinstütze. |
| `klasse-business-4.png` | 1024 × 768 | Auf Langstrecken vollständig flaches Bett. |
| `klasse-business-5.png` | 1024 × 768 | Flachbett mit individueller Einstellung und seitlichem Sichtschutz. |
| `klasse-first-1.png` | 1024 × 768 | Gepolsterter Einzelsitz mit Flachbettfunktion. |
| `klasse-first-2.png` | 1024 × 768 | Flachbett mit einstellbaren Polsterzonen. |
| `klasse-first-3.png` | 1024 × 768 | Sitz mit Bettfunktion und hoher seitlicher Abschirmung. |
| `klasse-first-4.png` | 1024 × 768 | Suite-Sitz mit verschließbarer Tür. |
| `klasse-first-5.png` | 1024 × 768 | Suite-Sitz mit verstellbarer Liegehärte, feinen Materialien und integrierter Lesebeleuchtung. |

Symbole (Regeln wie in Abschnitt 8, 256 × 256, durchsichtiger Hintergrund):

| Datei | Größe | Motiv |
|---|---|---|
| `ico-hq.png` | 256 × 256 | Bürogebäude mit kleinem Flugzeug darüber |
| `ico-tanklager.png` | 256 × 256 | runder Tank mit goldenem Tropfen |
| `ico-wartung.png` | 256 × 256 | Schraubenschlüssel vor einem Triebwerk |
| `ico-kueche.png` | 256 × 256 | Goldene Servierhaube über einem Tablett, transparenter Hintergrund. |
| `ico-schulung.png` | 256 × 256 | Flugbegleiter-Mütze mit goldenem Stern |
| `ico-finanzen.png` | 256 × 256 | Aktenkoffer mit Kurslinie |
| `ico-analyse.png` | 256 × 256 | Lupe über einer Fluglinie mit zwei Punkten |
| `ico-flugsteig.png` | 256 × 256 | Terminal-Arm von oben mit drei angedockten Flugzeugen |
| `ico-schloss.png` | 256 × 256 | geschlossenes Vorhängeschloss (noch nicht freigeschaltet) |
| `ico-economy.png` | 256 × 256 | einfacher Flugzeugsitz, himmelblau |
| `ico-business.png` | 256 × 256 | breiter Liegesitz, nachtblau |
| `ico-first.png` | 256 × 256 | Suite-Sitz mit Krone darüber, gold |

## Kontrolle

Nach dem Hochladen die Seite https://flo-horn-sketch.github.io/Iphone-Game/ ein paar Minuten später neu laden. Fehlende Bilder zeigt das Spiel als Symbol.
