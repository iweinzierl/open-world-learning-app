# Dungeon „Rechnen“: die Rechen-Mühle (Issue #7)

## Ablauf

1. Auf der Karte die Mühle antippen. Lia läuft zur Tür, das Namensschild bekommt einen Knopf ▶.
2. ▶ öffnet die Mühle. Dort wählt sie frei 1, 2 oder 3 Sterne. Jeder Knopf zeigt eine Beispielaufgabe.
3. 5 Aufgaben, je 3 Antwortknöpfe. Die Punkte oben zeigen, wie viele schon gelöst sind.
   - Richtig: Der Knopf wird grün, kurz danach kommt die nächste Aufgabe.
   - Falsch: Der Knopf wackelt und wird grau, sie probiert eine andere Antwort. Kein Abzug.
4. Nach der 5. Aufgabe: „Geschafft!“ mit den Sternen und „Zur Karte“. Lia steht dann vor der Mühlentür.
5. ⌂ oben links führt jederzeit ohne Folgen zur Karte zurück.

## Lob und Hinweise (Issue #8)

Lia steht unten links in der Mühle und reagiert mit.

| Was passiert | Anzeige |
| --- | --- |
| Richtige Antwort | Lob (z. B. „Super!“), Sternenfunken aus dem Knopf, Lia hüpft |
| 1. Fehler | Knopf wird grau, freundlicher Satz in Orange, Lia legt den Kopf schief |
| 2. Fehler | Zwanzigerfeld zur Aufgabe (Plus: blau + orange, Minus: abgezogene Punkte durchgestrichen), die richtige Antwort leuchtet gelb |
| „Geschafft!“ | Sternenregen, Lia hüpft |

## Münzen (Issue #9)

- 1 Münze je gelöste Aufgabe (auch mit Hinweis) plus 1 Münze Bonus je Stern: 6, 7 oder 8 Münzen pro Level.
- Nur für fertige Level, auch bei Wiederholung. Abbruch mit ⌂ bringt nichts, abgezogen wird nie etwas.
- Der Münzzähler steht oben rechts auf der Karte und im Dungeon. Bei „Geschafft!“ erscheint die Münzreihe (Aufgaben, dann Bonus mit Stern), danach fliegen die Münzen in den Zähler.
- Gespeichert wird in Phase 1 im Browser (localStorage, Schlüssel `lernspiel-spielstand`). Zum Zurücksetzen beim Testen in der Browser-Konsole `localStorage.removeItem('lernspiel-spielstand')` ausführen und neu laden.

Lobwörter und Sätze stehen in `content/feedback.json`. `npm test` prüft, dass sie kein X und kein Y enthalten.

Die Aufgaben kommen aus `erzeugeLevel('rechnen', sterne, …)` (siehe `aufgaben-welt-1.md`).

## Code

| Datei | Aufgabe |
| --- | --- |
| `src/dungeon/level.js` | Ablauf eines Levels ohne Phaser: aktuelle Aufgabe, `antworte(index)`, Ergebnis |
| `src/szenen/DungeonSzene.js` | Sternwahl, Aufgaben und „Geschafft!“; `SPIELBARE_DUNGEONS` sagt, welche Dungeons schon gehen |
| `src/dungeon/zwanzigerfeld.js` | Welcher der 20 Punkte blau, orange, durchgestrichen oder leer ist |
| `src/spielstand/muenzen.js` | Münzregel |
| `src/spielstand/spielstand.js` | Münzen und Ergebnisse laden und speichern, mit austauschbarem Speicher (später die API) |
| `src/ui/muenzzaehler.js` | Münzzähler oben rechts und die gezeichnete Münze |
| `src/ui/knopf.js` | Großer Knopf zum Antippen mit den Farben normal, richtig, falsch und aktion |
| `tools/dungeon/pruefe-level.mjs` | Spielt in `npm test` je 1500 Level in Mühle und Höhle mit richtigen und falschen Antworten durch |

Das Ergebnis eines Levels (`{ dungeon, sterne, aufgaben, ersterVersuch, mitHinweis }`) liegt danach in der Phaser-Registry unter `letztesErgebnis` und im Spielstand (`registry.get('spielstand')`).

Die Lese-Höhle nutzt dieselbe Szene ([dungeon-lesen.md](dungeon-lesen.md)), der Schreib-Turm folgt: Er kommt in `SPIELBARE_DUNGEONS` und bekommt eine eigene Anzeige der Aufgabe.
