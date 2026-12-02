"""Aufruf im Repository: python3 scripts/importiere-flugnachfrage.py Flugnachfrage-171-Regionen.xlsx
Benötigt openpyxl. Liest die lokalen Reisenden je Richtung und Tag aus der geprüften Marktauswertung.
"""
import json
import subprocess
import sys
from pathlib import Path

from openpyxl import load_workbook

root = Path(__file__).resolve().parents[1]
folder = root / "web/airline"
code = "console.log(JSON.stringify(require('./airline-logik').ALLE.map(c=>[c.name,c.id])))"
cities = dict(json.loads(subprocess.check_output(["node", "-e", code], cwd=folder)))
book = load_workbook(sys.argv[1], read_only=True, data_only=True)
markets = {}


def read(sheet):
    rows = iter(book[sheet].values)
    for _ in range(3):
        next(rows)
    headers = next(rows)
    for values in rows:
        row = dict(zip(headers, values))
        key = "|".join(sorted([cities[row["Region A"]], cities[row["Region B"]]]))
        mix = [row[name] for name in ("Sparfüchse", "Familien", "Geschäftlich", "Genuss")]
        if not all(isinstance(n, int) and n >= 0 for n in mix) or sum(mix) != row["Lokal geschätzt"]:
            raise ValueError(f"Ungültige Reisendenzahlen für {key}")
        yield key, mix, row


for key, mix, row in read("Strecken"):
    if key in markets:
        raise ValueError(f"Doppelter Markt: {key}")
    markets[key] = [mix]
for key, mix, row in read("Quartale"):
    values = markets[key]
    if len(values) != row["Quartal"]:
        raise ValueError(f"Unvollständige oder doppelte Quartale: {key}")
    values.append(mix)
if any(len(v) not in (1, 5) for v in markets.values()):
    raise ValueError("Unvollständiges Quartalsprofil")
if {c for k in markets for c in k.split("|")} != set(cities.values()):
    raise ValueError("Flughafen ohne Marktprofil")

header = """// Generiert mit scripts/importiere-flugnachfrage.py. Gruppen: Spar, Familie, Geschäft, Genuss.
// Je Städtepaar Jahresmittel, danach ggf. Q1 bis Q4. Lokale Nachfrage nach Abzug geschätzter Umsteiger.
// Quellen: Eurostat avia_par, US DOT Table 6, UK CAA und BITRE (2024); historische Ersatzkapazität:
// Salgas et al., AeroSCOPE 2019, doi:10.5281/zenodo.10143773. Gruppenanteile sind Modellwerte.
(function (root, data) {
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.AirMaerkte = data;
})(typeof self !== "undefined" ? self : this, {
"""
entries = [f'  "{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(markets.items())]
(folder / "airline-maerkte.js").write_text(header + ",\n".join(entries) + "\n});\n", encoding="utf-8")
