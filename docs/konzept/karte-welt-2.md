# Karte von Welt 2: Pilzwald

Issue #33. Ein Herbstwald mit dunklem Waldboden, orangen und grünen Bäumen, Laub, Pilzen und einem Fluss mit Biberdamm. Wie Blumental hat die Karte 24 × 16 Kacheln und alle Grafiken stammen aus demselben Kenney-Paket.

![Karte vom Pilzwald](pilzwald.png)

## Orte

| Ort | Lage | Id in `welt-2.json` |
| --- | --- | --- |
| Lias Zelt (Start) | Unten in der Mitte | `start` |
| Kiosk | Unten links | `kiosk` |
| Pilz-Höhle (Lesen) | Oben links in den bemoosten Felsen | `dungeon-lesen` |
| Baumhaus (Schreiben) | Links, unter den Baumkronen | `dungeon-schreiben` |
| Biber-Damm (Rechnen) | Rechts hinter der Brücke | `dungeon-rechnen` |
| Tor nach Blumental | Oben in der Mitte im Zaun | `tor-welt-1` |

## So verhält sich Welt 2 heute

- Die drei Dungeons sind noch im Bau (`"baustelle": true`). Das Schild sagt „Hier wird noch gebaut“, und es gibt keinen ▶-Knopf und keine Sterne. Die Aufgaben der 2. Klasse kommen mit Issue #34.
- Das Tor nach Blumental ist offen. Lia kommt direkt vor dem Tor zu Welt 2 an.
- Das Tor zu Welt 2 in Blumental bleibt zu, bis Issue #32 es bei 80 % der Sterne öffnet. Zum Ausprobieren startet das Spiel mit `?welt=2` in der Adresse im Pilzwald.
- Münzen, Kleidung und Haustier gelten in beiden Welten. Sterne zählen je Welt (der Server kennt `welt-2`).
- Die Musik ist ruhiger und in G-Dur (`welten.welt-2` in `content/klang.json`).

![Baumhaus im Bau](pilzwald-baustelle.png)

![Tor nach Blumental](pilzwald-tor.png)

## Dateien

- `content/welten/welt-2-karte.txt`: die Skizze mit Legende
- `content/welten/welt-2.json`: Name, Orte, Tore
- `tools/karte/erzeuge-karte.py`: erzeugt `welt-2-karte.json`; jede Welt hat dort ihre eigene Legende (`WELTEN`)
- `tools/karte/pruefe-wegsuche.mjs`: prüft beide Karten und dass jedes Tor einen Ankunftsort hat
