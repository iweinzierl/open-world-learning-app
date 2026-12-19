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
| `orte` | Ein Punkt je Ort vor der Tür, mit Id, Titel, Lage der Tür und Bereich des Gebäudes (`links_x`, `oben_y`, `breite`, `hoehe`) |

## Karte ändern

1. `content/welten/welt-1-karte.txt` bearbeiten. Jede der 16 Zeilen braucht genau 24 Zeichen. Die Legende steht unten in der Datei.
2. Im Repo-Ordner `python3 tools/karte/erzeuge-karte.py` ausführen. Das Script meldet, wenn eine Zeile falsch lang ist, ein Ort fehlt oder ein Ort nicht erreichbar ist.
3. Vorschau ansehen: `python3 -m http.server 8000` und `http://localhost:8000/tools/karte-vorschau.html` öffnen. Mit `?kollision` hinter der Adresse sind die gesperrten Felder gleich rot markiert.

Gebäude stehen als Blöcke aus Großbuchstaben in der Skizze und müssen ihre feste Größe haben (zum Beispiel `H` 3 × 3). Verschieben geht, indem der ganze Block an eine andere Stelle kommt.

## Laufen per Antippen (Issue #6)

| Angetippt | Was Lia tut |
| --- | --- |
| Wiese, Blumen, Weg, Brücke | läuft auf dem kürzesten Weg dorthin |
| Gebäude oder Tor | läuft zum Feld vor der Tür, dann erscheint der Name des Ortes |
| Bach, Baum, Felsen, Zaun | läuft zum nächsten erreichbaren Feld |
| neues Ziel unterwegs | plant ab dem nächsten Feld sofort neu |

- Lia läuft nur waagerecht und senkrecht, 4 Felder pro Sekunde, mit kleinem Hüpfer. Eine blinkende Marke zeigt das Ziel.
- Die Wegsuche (`src/karte/wegsuche.js`) und die Zielwahl (`src/karte/ziel.js`) brauchen kein Phaser. `npm test` tippt mit `tools/karte/pruefe-wegsuche.mjs` jedes Feld der Karte einmal an und prüft, dass jeder Weg lückenlos, begehbar und der kürzeste ist.
- Tempo, Hüpfhöhe und Anzeigedauer des Namensschilds stehen oben in `src/szenen/KartenSzene.js`.

## Sterne über den Dungeons (Issue #20)

![Sterne auf der Karte und Haken in der Sterne-Auswahl](sterne-eingaenge.png)

- Über Lese-Höhle, Schreib-Turm und Rechen-Mühle stehen immer drei kleine Sterne: geschaffte Stufen gold, offene grau.
- Schafft sie eine Stufe zum ersten Mal, springt der neue Stern beim Zurückkommen auf die Karte auf und funkelt. Bei einer Wiederholung passiert das nicht.
- In der Sterne-Auswahl im Dungeon haben geschaffte Stufen einen grünen Haken. Wählen kann sie weiter frei.
- Die Sterne kommen aus `geschaffteSterne()` (`src/spielstand/sterne.js`): Level vom Server (`level`) plus die Ergebnisse auf dem Gerät, darin auch noch nicht gesendete. Die Server-Level bleiben im Browser-Cache, damit die Sterne auch offline nach dem Neuladen stimmen.
