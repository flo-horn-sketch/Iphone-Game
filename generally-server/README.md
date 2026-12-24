# GeneRally-Vermittlung

Kleiner Server für den Online-Modus von `generally/`. Er bringt die Handys zusammen, die denselben Code nennen, und reicht ihre
Tastendrücke weiter, solange keine direkte Verbindung klappt. Er speichert nichts.

Läuft auf Vercel: Projekt `generally-mehrspieler`, Root Directory `generally-server`, Region Frankfurt.
Die App sucht ihn unter `wss://generally-mehrspieler.vercel.app/api/ws` und nutzt ihn, sobald jemand einen Online-Fahrer hinzufügt oder ein Passwort eingibt.
