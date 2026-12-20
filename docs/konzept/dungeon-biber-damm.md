# Biber-Damm im Pilzwald: Zahlenmauern (Issue #74)

Im Biber-Damm baut sie Zahlenmauern. Jeder Stein ist so groß wie die zwei Steine darunter zusammen. Leere Steine füllt sie, indem sie **Holzstücke mit Zahlen hineinzieht**. Das ist Plus und Minus bis 20, aber als Rätsel statt als einzelne Aufgabe.

| Sterne | Mauer | Beispiel (leer = _) |
| --- | --- | --- |
| 1 | unten alles voll, oben höchstens 10, ohne Zehnerübergang-Pflicht | 3 · 4 · 2 → _ · _ → _ |
| 2 | ein Stein unten fehlt, oben 11 bis 20, keine Rechnung über die 10 | _ · 1 · 8, 10 · _, _ |
| 3 | ein oder zwei Steine unten fehlen, oben 11 bis 20, mindestens eine Rechnung über die 10 | _ · 4 · 1, _ · _, 13 |

![Sterne wählen](biber-damm-sterne.png)

- Es sind immer 3 Steine leer. Mehr geht bei 3 Reihen nicht, sonst hätte die Mauer mehrere Lösungen. Die Mauer lässt sich immer Stein für Stein ausrechnen.
- Unten liegen die passenden Holzstücke und 2 falsche mit Zahlen in der Nähe (±1, ±2, ±10). Ein falsches Stück springt zurück. Nach dem 1. Fehler kommt ein freundlicher Satz.
- Nach dem 2. Fehler steht rechts eine Rechnung für einen Stein, den sie gerade ausrechnen kann, z. B. „1 + ? = 10“ oder „4 + 1 = ?“, mit Zwanzigerfeld. Der Stein wackelt. Der Hinweis bleibt bis zum Ende der Mauer und geht zum nächsten Stein weiter.
- 5 Mauern pro Level, Münzen, Sterne und Ergebnis wie in Blumental (Ergebnis `welt-2/rechnen`).

![Hinweis nach dem 2. Fehler](biber-damm-hinweis.png)
![Holz ziehen](biber-damm-ziehen.png)
![Mauer fertig](biber-damm-geloest.png)

## Inhalte und Code

| Datei | Aufgabe |
| --- | --- |
| `content/aufgaben/mauern.json` | Regeln je Sternestufe (Zahlenraum, Lücken, Zehnerübergang, falsches Holz) |
| `src/aufgaben/mauern.js` | Erzeugt lösbare Mauern, `rechenweg` für den Hinweis |
| `src/dungeon/level.js` | `setze(stein, zahl)`, `rechenweg` |
| `src/szenen/DungeonSzene.js` | `zeigeMauer`, `holzAbgelegt`, `zeigeMauerHinweis`; nutzt `src/ui/ziehen.js` aus der Pilz-Höhle |
| `tools/aufgaben/pruefe-mauern.mjs` | 3000 Level: rechnet richtig, lösbar, im Zahlenraum, Holz passt, Ablauf im Level |
