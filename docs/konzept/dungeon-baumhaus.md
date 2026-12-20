# Baumhaus im Pilzwald: Hör zu und schreib (Issue #73)

Im Baumhaus hört sie ein Wort, sieht das Bild dazu und **schreibt das Wort selbst** auf einer Buchstaben-Tastatur. Anders als im Schreib-Turm von Blumental gibt es keine vorgegebenen Kacheln: Alle Buchstaben stehen zur Wahl.

| Sterne | Wörter | Beispiele |
| --- | --- | --- |
| 1 | kurz und lautgetreu | Hut, Oma, Sofa, Tomate |
| 2 | mit au, ei, eu, sch oder ch | Maus, Fisch, Eule, Kuchen |
| 3 | mit doppeltem Mitlaut | Ball, Sonne, Brille, Giraffe |

![Sterne wählen](baumhaus-sterne.png)

- Die Tastatur hat das ABC ohne X und Y in drei Reihen, kleine Buchstaben. Den ersten Buchstaben zeigt das Kästchen groß, weil alle Wörter Nomen sind.
- Ein falscher Buchstabe erscheint rot im Kästchen, wackelt und fällt heraus. Nach dem 1. Fehler kommt ein freundlicher Satz.
- Nach dem 2. Fehler im Wort steht „Sprich das Wort langsam!“, das Wort wird langsam vorgesagt, und der nächste richtige Buchstabe steht blass im Kästchen. Das bleibt so bis zum Ende des Worts.
- Das Wort wird bei jeder Aufgabe gesagt, auch wenn das automatische Vorlesen aus ist, denn ohne Hören geht das Diktat nicht. Der gelbe 🔊-Knopf neben dem Bild sagt es nochmal. Ohne deutsche Stimme hilft das Bild allein.
- 5 Wörter pro Level, Münzen, Sterne und Ergebnis wie in Blumental (Ergebnis `welt-2/schreiben`).

![Falscher Buchstabe](baumhaus-fehler.png)
![Hinweis nach dem 2. Fehler](baumhaus-hinweis.png)
![Wort geschafft](baumhaus-geloest.png)

## Inhalte und Code

| Datei | Aufgabe |
| --- | --- |
| `content/aufgaben/diktat.json` | Tastatur und Wörter mit Bild je Sternestufe |
| `src/aufgaben/diktat.js` | Erzeugt 5 verschiedene Wörter pro Level |
| `src/dungeon/level.js` | `tippe(buchstabe)` |
| `src/szenen/DungeonSzene.js` | `zeigeDiktat`, `tippeBuchstabe`, `zeigeDiktatHinweis`; im Pilzwald steht in `welt-2.json` `"spiel": "diktat"` |
| `tools/aufgaben/pruefe-diktat.mjs` | Wörter passen zu Stufe und Tastatur, 1500 Level, Ablauf im Level |

Neue Wörter kommen in `diktat.json`. Der Check prüft, dass sie nur Buchstaben der Tastatur haben (also keine Umlaute) und zur Stufe passen.
