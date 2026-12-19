# Dungeon „Lesen“: die Lese-Höhle (Issue #17)

![Lese-Höhle mit Satz und Hinweis](lese-hoehle.png)

## Ablauf

Wie in der Rechen-Mühle ([dungeon-rechnen.md](dungeon-rechnen.md)): Auf der Karte die Höhle antippen, ▶ öffnet sie, sie wählt 1, 2 oder 3 Sterne, löst 5 Aufgaben und bekommt dieselben Münzen (6, 7 oder 8 pro Level).

| Sterne | Aufgabe | Beispiel auf dem Knopf |
| --- | --- | --- |
| 1 | Kurzes lautgetreues Wort lesen, passendes Bild antippen | Oma |
| 2 | Längeres Wort, auch mit au, ei, eu, sch, ch, ie | Haus |
| 3 | Kurzen Satz lesen, passendes Bild antippen | Die Maus |

- **Große Druckschrift in Andika** (Leseschrift für Leseanfänger, SIL Open Font License, liegt unter `assets/schrift/andika/`): Wörter in 40 px, Sätze in 24 px (bei 3-facher Vergrößerung auf dem Tablet). Zu lange Wörter wie „Schmetterling“ werden etwas kleiner, Sätze brechen auf höchstens zwei Zeilen um.
- **Silben farbig:** abwechselnd rot und blau, jedes Wort beginnt wieder mit Rot. So sieht sie auch im Satz, wo ein Wort anfängt.
- **Antworten:** 3 Bilder. Die falschen Bilder kommen aus derselben Sternestufe (bei Sätzen aus anderen Sätzen).

## Lob und Hinweise

| Was passiert | Anzeige |
| --- | --- |
| Richtige Antwort | Lob, Sternenfunken, Lia hüpft (wie in der Mühle) |
| 1. Fehler | Bild wird grau und blass, freundlicher Satz in Orange, Lia legt den Kopf schief |
| 2. Fehler | Silbenbögen unter jeder Silbe, „Lies Silbe für Silbe!“, das richtige Bild leuchtet gelb |

Der Hinweistext steht in `content/feedback.json` unter `hinweis_lesen`. Vorlesen: siehe [vorlesen.md](vorlesen.md) (Issue #21).

## Inhalte

- Wörter: `content/aufgaben/woerter.json` (Bild, Silben, Sterne)
- Sätze: `content/aufgaben/saetze.json`, mit `silben` je Wort; das Satzzeichen hängt an der letzten Silbe:
  `{ "satz": "Die Maus ist klein.", "bild": "🐭", "silben": [["Die"], ["Maus"], ["ist"], ["klein."]] }`
- `npm test` prüft, dass die Silben genau den Satz ergeben, dass Wörter aus der Wortliste dort dieselben Silben haben und dass kein Satz mehr als zwei Zeilen braucht.

## Code

| Datei | Aufgabe |
| --- | --- |
| `src/aufgaben/aufgaben.js` | Erzeugt die Lese-Aufgaben (`wort-bild` mit `silben`, `satz-bild` mit `woerter`) |
| `src/dungeon/silben.js` | Silbenfarben, Wörter einer Aufgabe, Zeilenumbruch, ohne Phaser |
| `src/szenen/DungeonSzene.js` | Höhle als Hintergrund, Silben zeichnen, Bilder als Antworten, Silbenbögen als Hinweis |
| `tools/dungeon/pruefe-level.mjs` | Spielt je 1500 Level in Mühle und Höhle durch und prüft Silben und Zeilenumbruch |
