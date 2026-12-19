# Dungeon „Schreiben“: der Schreib-Turm (Issue #18)

![Schreib-Turm: Wort aus Kacheln legen, mit Hinweis](schreib-turm.png)

## Ablauf

Wie in Mühle und Höhle ([dungeon-rechnen.md](dungeon-rechnen.md), [dungeon-lesen.md](dungeon-lesen.md)): Turm auf der Karte antippen, ▶ öffnet ihn, 1 bis 3 Sterne wählen, 5 Aufgaben lösen, 6 bis 8 Münzen. Oben steht immer ein großes Bild, das sagt, welches Wort gemeint ist.

| Sterne | Aufgabe | Beispiel auf dem Knopf |
| --- | --- | --- |
| 1 | Fehlenden Selbstlaut einsetzen, 3 Buchstaben zur Auswahl | H_se |
| 2 | Fehlenden Anfangs- oder Endbuchstaben einsetzen | _ose |
| 3 | Wort aus Buchstaben-Kacheln legen, dazu 2 falsche Kacheln | F i s c h |

- Das Wort steht in Andika mit rot-blauen Silben wie in der Lese-Höhle. Die Lücke ist ein gelbes Kästchen; nach der richtigen Antwort steht der Buchstabe grün darin.
- **Kacheln werden angetippt** (Entscheidung von Ingo, 19.12.2026): Eine richtige Kachel fliegt ins nächste leere Kästchen und bekommt dort ihre Silbenfarbe. Eine falsche wackelt und bleibt liegen, denn derselbe Buchstabe kann später noch gebraucht werden.
- Erster Buchstabe groß, die anderen klein. Lücken nur bei lautgetreuen Wörtern, Kacheln für Wörter mit 3 bis 6 Buchstaben (Regeln in `content/aufgaben/schreiben.json`).

## Lob und Hinweise

| Was passiert | Anzeige |
| --- | --- |
| Richtig (Lücke oder ganzes Wort) | Lob, Sternenfunken, Lia hüpft |
| 1. Fehler | Wackeln, freundlicher Satz in Orange, Lia legt den Kopf schief |
| 2. Fehler | „Sprich das Wort langsam!“, der richtige Buchstabe leuchtet gelb. Beim Kachellegen leuchtet danach immer die nächste richtige Kachel, bis das Wort fertig ist |

Bei den Kacheln zählen Fehler für das ganze Wort. Münzen und „erster Versuch“ werden also genauso gerechnet wie in Mühle und Höhle. Der Hinweistext steht in `content/feedback.json` unter `hinweis_schreiben`.

## Code

| Datei | Aufgabe |
| --- | --- |
| `src/aufgaben/aufgaben.js` | Erzeugt `luecke` (mit `silben`, `stelle`) und `kacheln` (mit `buchstaben`, `kacheln`, `silben`) |
| `src/dungeon/level.js` | Kachel-Aufgaben: `antworte(kachel)` liefert `buchstabe` bis zum letzten Buchstaben; `naechsteKachel` für den Hinweis |
| `src/szenen/DungeonSzene.js` | Turm als Hintergrund, Lücke mit Kästchen, Kacheln legen, Hinweis |
| `tools/dungeon/pruefe-level.mjs` | Spielt Lücken und Kacheln mit und ohne Fehler durch |
