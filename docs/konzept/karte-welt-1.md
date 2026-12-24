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
| `winter-boden` | Unsichtbar, nur im Winter an: Schnee, liegt direkt über `boden` und unter `wege` (Issue #82) |
| `winter-objekte` | Unsichtbar, im Winter statt `objekte`: dieselben Dinge, im Schnee sind Laubbäume Tannen |
| `winter-kollision` | Unsichtbar: wie `kollision`, dazu Schneemann und Geschenk |
| `winter` | Ein Punkt `schneemann` und ein Punkt `geschenk` mit `geschenk` (Id aus `welt-1.json`), `eingang_x` und `eingang_y` |

In der Liste stehen die Winter-Ebenen gleich hinter ihrer Sommer-Ebene, weil Phaser in dieser Reihenfolge zeichnet. Welt 2 hat noch keine Winter-Ebenen.

## Karte ändern

1. `content/welten/welt-1-karte.txt` bearbeiten. Jede der 16 Zeilen braucht genau 24 Zeichen. Die Legende steht unten in der Datei.
2. Im Repo-Ordner `python3 tools/karte/erzeuge-karte.py` ausführen. Das Script meldet, wenn eine Zeile falsch lang ist, ein Ort fehlt oder ein Ort nicht erreichbar ist.
3. Vorschau ansehen: `python3 -m http.server 8000` und `http://localhost:8000/tools/karte-vorschau.html` öffnen. Mit `?kollision` hinter der Adresse sind die gesperrten Felder gleich rot markiert.

Gebäude stehen als Blöcke aus Großbuchstaben in der Skizze und müssen ihre feste Größe haben (zum Beispiel `H` 3 × 3). Verschieben geht, indem der ganze Block an eine andere Stelle kommt.

## Winter (Issue #82)

Zur Weihnachtszeit liegt rechts vom Bach Schnee. Die Laubbäume dort sind Tannen, und auf der Wiese steht ein Schneemann, um den Lia herumläuft. Links von Lias Haus liegt ein Geschenk auf der Wiese.

- **Zeitraum:** `winter.von` und `winter.bis` in [`content/welten/welt-1.json`](../../content/welten/welt-1.json), als `MM-TT` und einschließlich, jetzt `12-01` bis `01-06`. Ist `von` größer als `bis`, geht der Zeitraum über den Jahreswechsel. Es zählt das Datum des Tablets. Nach dem 6. Januar ist der Winter von selbst weg, ohne dass jemand Code ändert.
- **Ausprobieren:** `?winter` in der Adresse schaltet den Winter an, `?winter=0` aus (wie `?welt=2`).
- **Schnee:** [`content/welten/welt-1-winter.txt`](../../content/welten/welt-1-winter.txt) ist eine zweite Skizze im selben Raster, mit Legende: `.` kein Schnee, `*` Schnee, `s` Schneemann, `g` Geschenk. Der Generator erzeugt daraus die Winter-Ebenen und bricht ab, wenn Schnee auf Bach, Brücke oder einem Gebäude liegt, wenn Schneemann oder Geschenk nicht auf Wiese oder Blumen stehen oder vor einer Tür, wenn neben dem Schneemann kein Schnee liegt, wenn unter dem Geschenk kein begehbares Feld ist, oder wenn im Winter ein Ort oder das Geschenk nicht erreichbar ist. Der Schnee ist der helle 3 × 3-Satz aus dem Kenney-Blatt (Spalten 44 bis 46, Zeilen 25 bis 27).
- **Geschenk:** Die Tochter tippt das Geschenk an, und Lia läuft auf das Feld darunter. Das Geschenk wackelt, springt mit einer Fanfare auf, und die Weihnachtsmann-Mütze fliegt Lia auf den Kopf. Ein Schild zeigt Name und Satz aus `winter.geschenk`. Mit automatischem Vorlesen wird beides vorgelesen. Danach liegt dort ein offenes, leeres Geschenk. Antwortet der Server nicht, bleibt es zu, und das Schild sagt `winter.geschenk.spaeter`. Die Mütze liegt danach im Kleiderschrank, siehe [kleiderschrank.md](kleiderschrank.md) und `POST /api/geschenk` in [api.md](../technik/api.md).
- **Bilder:** Schneemann, Geschenk und offenes Geschenk stehen in `assets/grafik/eigene/haustiere.png`. Die Spalten nennt `winter.grafik`.
- **Prüfung:** `npm test` prüft mit `tools/karte/pruefe-winter.mjs` Zeitraum, Texte, Ebenen, Schneemann und Geschenk. `tools/karte/pruefe-wegsuche.mjs` tippt jedes Feld auch im Winter einmal an.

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
