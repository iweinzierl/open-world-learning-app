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

## Inhalte

`content/kiosk.json`: Artikel (Id, Name, Art = Ebene der Figur, Grafik im Figuren-Spritesheet, Preis), Texte und die Verkäuferin.
Für den Anfang 3 Hüte mit Platzhalter-Preisen. Mehr Artikel kommen mit #24, Preise mit #26, Tragen auf der Karte und Inventar mit #25.
Prüfung: `node tools/kiosk/pruefe-kiosk.mjs` (Teil von `npm test`).
