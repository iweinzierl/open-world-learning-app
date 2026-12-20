# Pilz-Höhle im Pilzwald: Lies und tu es (Issue #34)

Der Pilzwald bleibt bei der 1. Klasse, ist aber etwas schwerer als Blumental, und jeder Dungeon hat ein eigenes Spiel (Entscheidung vom 20.12.2026). In der Pilz-Höhle liest sie einen kurzen Auftrag und **zieht** die passenden Dinge zum Ziel. So übt sie, zu verstehen, was sie liest.

| Sterne | Auftrag | Beispiel |
| --- | --- | --- |
| 1 | ein Ding, das es nur einmal gibt, in den Korb | „Lege den Pilz in den Korb.“ |
| 2 | mit Farbe (die andere Farbe liegt auch da) oder mit Anzahl, dann „Fertig“ | „Lege den roten Apfel in den Korb.“, „Lege drei Äpfel in den Korb.“ |
| 3 | wie 2, dazu drei Ziele: Korb, Igel, Fuchs | „Bring zwei Blätter zum Fuchs.“ |

![Zählen mit Fertig](pilz-hoehle-zaehlen.png)

- Ein Ding, das nicht passt, oder das falsche Ziel springt zurück. Nach dem 1. Fehler kommt ein freundlicher Satz. Nach dem 2. Fehler werden die wichtigen Wörter bunt, das richtige Ziel wackelt, und es erscheint „Lies die bunten Wörter genau!“.
- Bei Anzahl-Aufträgen liegen 1 oder 2 Dinge mehr da, als sie braucht. Sie tippt selbst auf „Fertig“. Bei einer falschen Zahl kommt alles zurück.
- Den Auftrag selbst liest der Lautsprecher-Knopf erst nach dem Hinweis vor, vorher nur „Lies den Auftrag. Zieh die Dinge an die richtige Stelle.“ So liest sie zuerst selbst. Nach der Lösung wird der Auftrag vorgelesen.
- Münzen, Sterne und Ergebnis wie in Blumental (Ergebnis `welt-2/lesen`).

![Hinweis nach dem 2. Fehler](pilz-hoehle-hinweis.png)

## Inhalte und Code

| Datei | Aufgabe |
| --- | --- |
| `content/aufgaben/auftraege.json` | Dinge (Bild, Farbe, Geschlecht, Einzahl, Mehrzahl), Ziele, Regeln je Stufe |
| `src/aufgaben/auftraege.js` | Erzeugt eindeutige Aufträge mit richtigem Wenfall („den roten Apfel“, „das grüne Blatt“) |
| `src/dungeon/level.js` | `lege(ding, ziel)` und `fertigGetippt()` |
| `src/ui/ziehen.js` | Ziehen und Ablegen, gemeinsam für alle Dungeons im Pilzwald |
| `src/szenen/DungeonSzene.js` | `zeigeAuftrag`; welches Spiel ein Dungeon hat, steht in `welt-2.json` unter `spiel` |
| `tools/aufgaben/pruefe-auftraege.mjs` | 3000 Level: eindeutig, lösbar, ohne X und Y, Ablauf im Level |

Mit der Pilz-Höhle ist der Pilzwald `bereit`: Das Tor in Blumental geht ab 8 Sternen auf. Baumhaus (#73) und Biber-Damm (#74) sind noch im Bau.
