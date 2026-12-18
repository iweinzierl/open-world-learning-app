# Karte von Welt 1: Blumental

Erste Fassung zu Issue #2. Die Karte hat 24 × 16 Kacheln à 16 Pixel und wird im Spiel dreifach vergrößert (1152 × 768). Sie passt damit ganz auf ein Tablet im Querformat, ohne Scrollen.

![Karte von Blumental](karte-welt-1.png)

## Orte

| Ort | Lage | Id in `welt-1.json` |
| --- | --- | --- |
| Lias Haus (Start) | Unten in der Mitte, Lia steht vor der Tür | `start` |
| Kiosk | Links neben dem Start | `kiosk` |
| Lese-Höhle | Links in den Felsen | `dungeon-lesen` |
| Schreib-Turm | Oben links | `dungeon-schreiben` |
| Rechen-Mühle | Rechts hinter der Brücke, mit Mühlrad am Bach | `dungeon-rechnen` |
| Tor zu Welt 2 | Oben in der Mitte im Zaun | `tor-welt-2` |

Ein Sandweg führt vom Start zu jedem Ort. Bis zum Kiosk sind es 10 Felder, bis zu den Dungeons 16 bis 20 und bis zum Tor 17.

## Dateien

| Datei | Inhalt |
| --- | --- |
| [`content/welten/welt-1-karte.txt`](../../content/welten/welt-1-karte.txt) | Textskizze, ein Zeichen pro Kachel, mit Legende. **Hier wird die Karte geändert.** |
| [`tools/karte/erzeuge-karte.py`](../../tools/karte/erzeuge-karte.py) | Erzeugt aus der Skizze die Spielkarte und prüft, dass alle Orte erreichbar sind |
| [`content/welten/welt-1-karte.json`](../../content/welten/welt-1-karte.json) | Erzeugte Karte im Tiled-Format, die Phaser direkt lädt. Nicht von Hand ändern |
| [`tools/karte-vorschau.html`](../../tools/karte-vorschau.html) | Vorschau mit Lia am Start, Namen der Orte und gesperrten Feldern |

## Ebenen der Spielkarte

| Ebene | Inhalt |
| --- | --- |
| `boden` | Wiese, Blumen, Bach |
| `wege` | Sandweg und Brücke |
| `objekte` | Bäume, Felsen, Zaun, Gebäude |
| `details` | Türen und Fenster |
| `kollision` | Unsichtbar: alle Felder, auf die Lia nicht laufen darf (für Issue #6) |
| `orte` | Ein Punkt je Ort vor der Tür, mit Id, Titel und Lage der Tür |

## Karte ändern

1. `content/welten/welt-1-karte.txt` bearbeiten. Jede der 16 Zeilen braucht genau 24 Zeichen. Die Legende steht unten in der Datei.
2. Im Repo-Ordner `python3 tools/karte/erzeuge-karte.py` ausführen. Das Script meldet, wenn eine Zeile falsch lang ist, ein Ort fehlt oder ein Ort nicht erreichbar ist.
3. Vorschau ansehen: `python3 -m http.server 8000` und `http://localhost:8000/tools/karte-vorschau.html` öffnen. Mit `?kollision` hinter der Adresse sind die gesperrten Felder gleich rot markiert.

Gebäude stehen als Blöcke aus Großbuchstaben in der Skizze und müssen ihre feste Größe haben (zum Beispiel `H` 3 × 3). Verschieben geht, indem der ganze Block an eine andere Stelle kommt.
