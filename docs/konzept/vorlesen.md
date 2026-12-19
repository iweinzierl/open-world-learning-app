# Vorlese-Knopf (Issue #21)

Sie liest noch langsam. Damit sie trotzdem weiß, was zu tun ist, liest das Spiel Aufgaben, Hinweise und Lob vor.
Das Lesen selbst übt sie weiter: Das Lösungswort der Lese-Höhle hört sie erst nach der richtigen Antwort.

![Lautsprecher-Knopf neben dem Haus, hier in der Lese-Höhle mit Hinweis](vorlesen.png)

## Was vorgelesen wird

| Wo | Lautsprecher-Knopf 🔊 | Von selbst |
| --- | --- | --- |
| Sterne wählen | „Wie schwer soll es sein? Tippe auf die Sterne.“ | – |
| Rechen-Mühle | die Rechnung: „8 plus 3.“, Lücke: „8 plus wie viel ist 11?“ | erste Aufgabe des Levels |
| Schreib-Turm | „Welcher Buchstabe fehlt?“ bzw. „Lege das Wort.“, dann das Wort langsam | erste Aufgabe des Levels |
| Lese-Höhle | nur „Lies das Wort/den Satz. Tippe das passende Bild an.“ | erste Aufgabe; nach der richtigen Antwort das Wort oder den Satz |
| Nach Fehlern | – | Ermutigung (1. Fehler), Hinweis (2. Fehler), bei 3 Sternen Rechnen auch „Erst bis 10: …“ |
| Richtig / fertig | – | das Lob („Super!“) und „Geschafft!“ |

Nochmal antippen liest nochmal vor und bricht eine laufende Ansage ab.

## Technik

- `src/ui/vorlesen.js`: Web Speech API (`speechSynthesis`), Stimme `de-DE`, Tempo 0,85, das Schreib-Wort 0,6.
  Rechenzeichen werden Wörter (`+` plus, `−` minus, `=` ist, `_` wie viel).
- Die Ansagetexte stehen in `content/vorlesen.json`, Lob und Hinweise weiter in `content/feedback.json`.
- Ohne deutsche Stimme ist der Knopf unsichtbar und es wird nichts vorgelesen.
- iPad/Safari spricht erst nach dem ersten Antippen; das passt, weil sie vorher die Sterne antippt.
- Eltern-Seite: Schalter „Automatisch vorlesen“ (Standard an, gespeichert im Browser unter `lernspiel-automatisch-vorlesen`).
  Der Lautsprecher-Knopf geht immer.
- Prüfung: `node tools/vorlesen/pruefe-vorlesen.mjs` (Teil von `npm test`).
