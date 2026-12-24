# Kiosk (Issue #23)

Hier bekommen die Münzen einen Sinn: Sie probiert Dinge an Lia an und kauft sie.
Reichen die Münzen nicht, sieht sie, wie viele noch fehlen, und kann gezielt sparen.

![Anprobieren und Kaufen](kiosk-anprobieren.png)
![Noch nicht genug Münzen: Spar-Balken](kiosk-sparen.png)

## Ablauf

1. Auf der Karte das Schild „Kiosk“ antippen, dann ▶.
2. Einen Artikel im Regal antippen: Lia trägt ihn zur Probe, darunter stehen Name und Preis (wird vorgelesen).
3. Reichen die Münzen: grüner Knopf „Kaufen“. Sonst „Noch 9 Münzen“ und ein Spar-Balken.
4. „Kaufen“: Münzen fliegen in die Kasse, Lia hüpft. Im Regal steht danach ✓.

Zwei Schritte (anprobieren, dann kaufen), damit sie nichts aus Versehen kauft. Ingos Wahl, 2026-12-20.

## Regeln

- Kaufen geht mit Server nur online (Ingos Wahl). Ohne Verbindung: „Der Kiosk hat gerade zu.“ Anprobieren geht trotzdem.
- Vor dem Kauf schickt das Spiel wartende Level-Ergebnisse, damit die Münzen auf dem Server stimmen.
- Den Preis nimmt der Server aus `content/kiosk.json`, nie vom Tablet (`POST /api/kauf`, siehe `docs/technik/api.md`).
- Zweimal kaufen kostet nichts; zwei Tablets gleichzeitig können dieselben Münzen nicht zweimal ausgeben.
- „Nie abziehen“ (Issue #9) gilt weiter für Fehler im Dungeon. Abgezogen wird nur, was sie selbst ausgibt.

## Artikel (Issue #24)

14 Artikel in drei Reitern (🎩 Hüte, 👕 Kleidung, 🐾 Tiere), Ingos OK vom 2026-12-20:

- Hüte (7): Oranger, Türkiser, Lila und Grüner Hut, Lila und Türkises Stirnband, Hörnerhelm
- Kleidung (4): Grünes Hemd, Türkiser Pulli, Ritterrüstung, Schwarzes Hemd (ersetzen Lias Oberteil)
- Haustiere (3): Katze, Hund, Hase; beim Anprobieren sitzen sie neben Lia

![Hüte](kiosk-huete.png)
![Haustiere](kiosk-tiere.png)

Hüte und Kleidung kommen aus dem Kenney-Paket. Die Haustiere sind selbst gezeichnet (16×16 Pixel):
`python3 tools/grafik/zeichne-haustiere.py` schreibt `assets/grafik/eigene/haustiere.png`. Ein neues Tier: Zeilen in `TIERE` ergänzen, Skript laufen lassen, Artikel in `content/kiosk.json` mit `"grafik": { "bild": "haustiere", "spalte": N, "zeile": 0 }`.

## Inhalte

`content/kiosk.json`: Gruppen (Reiter), Artikel (Id, Name, Gruppe, Art = Ebene der Figur oder `haustier`, Grafik, Preis), Texte und die Verkäuferin.
Ein Artikel mit `geschenk: true` (die Weihnachtsmann-Mütze, Issue #82) hat keinen Preis und keine Welt. Er steht in keinem Kiosk und kommt nur aus dem Geschenk einer Welt (`winter.geschenk`, siehe [karte-welt-1.md](karte-welt-1.md)). `POST /api/kauf` lehnt ihn ab.
Tragen, Kleiderschrank und das Haustier, das Lia folgt: siehe [kleiderschrank.md](kleiderschrank.md) (#25).

## Preise (Issue #26)

Ein Level bringt 6 bis 8 Münzen, im Mittel 7; bei etwa 5 Leveln am Tag rund 35 Münzen. Ingo wollte die Preise bewusst höher als „2 bis 4 Level“, damit nicht alles schnell gekauft ist. Die Stufen stehen in `content/kiosk.json` unter `preisstufen`, jeder Preis muss eine davon sein (`npm test` prüft das).

| Stufe | Preis | Level | Artikel |
| --- | --- | --- | --- |
| Klein | 40 | etwa 6 | Oranger Hut, Türkiser Hut, Lila Stirnband |
| Mittel | 60 | etwa 9 | Lila Hut, Türkises Stirnband, Grünes Hemd, Türkiser Pulli, Schwarzes Hemd |
| Groß | 100 | etwa 14 | Grüner Hut, Hörnerhelm, Ritterrüstung |
| Großer Wunsch | 150 | etwa 21 | Katze, Hund, Hase |

Alles zusammen kostet 1170 Münzen, etwa 167 Level.

![Kiosk mit den neuen Preisen](kiosk-preise.png) Schon Gekauftes bleibt gekauft; ändert sich ein Preis, wird nichts erstattet oder nachberechnet.
Prüfung: `node tools/kiosk/pruefe-kiosk.mjs` (Teil von `npm test`): je Welt 8 bis 15 Artikel, jede Gruppe 1 bis 8, im Kleiderschrank höchstens 17 je Gruppe (mit „Ohne“ 3 Reihen zu 6), Geschenke ohne Preis und Welt, Grafik liegt im Bild und ist nicht doppelt, keine X und Y.

## Kiosk im Pilzwald (Issue #35)

Jeder Kiosk hat sein eigenes Angebot (Feld `welt` in `content/kiosk.json`). Im Pilzwald gibt es 10 neue Sachen zu den gleichen Preisstufen wie in Blumental, zusammen 1020 Münzen:

| Reiter | Artikel | Preis |
| --- | --- | --- |
| Hüte | Oranges Kopftuch, Grüne Zipfelmütze, Federhelm, Pilzhut (selbst gezeichnet) | 40, 60, 100, 150 |
| Kleidung | Oranger Pulli, Försterweste, Herbstweste | 60, 60, 100 |
| Tiere | Eichhörnchen, Igel, Eule (selbst gezeichnet) | je 150 |

- Gekauft ist gekauft: Im Kleiderschrank stehen die Sachen aus beiden Kiosken, und sie kann alles in beiden Welten tragen. Bei mehr als 8 Karten werden die Karten im Schrank kleiner (6 pro Reihe).
- Pilzhut und Waldtiere zeichnet `tools/grafik/zeichne-haustiere.py` in `assets/grafik/eigene/haustiere.png` (Spalten 3 bis 6). Ein Figurenteil mit `"bild": "haustiere"` kommt aus diesem Bild (`teilBild` in `src/figur.js`).

![Pilzhut im Kiosk](kiosk-pilzwald-huete.png)
![Waldtiere](kiosk-pilzwald-tiere.png)
![Kleiderschrank mit vielen Hüten](schrank-viele.png)
