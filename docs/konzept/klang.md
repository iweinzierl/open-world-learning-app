# Geräusche, Musik und Lob-Animationen (Issue #29)

Alle Töne entstehen im Code (`src/ui/klang.js`, Web Audio API) im 8-Bit-Stil, passend zur Pixelgrafik. Es gibt keine Audiodateien (Ingos Wahl).

## Geräusche

| Wann | Name in `GERAEUSCHE` | Klang |
| --- | --- | --- |
| Richtige Antwort, Wort fertig | `richtig` | helles, aufsteigendes „Pling“ |
| Falsche Antwort | `falsch` | weiches, tiefes „Plopp“ |
| Richtige Kachel gelegt | `klick` | kurzes „Klick“ |
| 3 richtig in Folge | `serie` | Tonleiter nach oben |
| Level geschafft | `fanfare` | kleine Fanfare |
| Münze fliegt in den Zähler | `muenze` | „Kling“ |
| Neuer Stern auf der Karte | `stern` | Glitzer-Ton |
| Kiosk gekauft | `kasse` | Kassen-„Kling“ |
| Anprobieren, an- und ausziehen | `wusch` | leises Rauschen |
| Jeder Knopf | `tick` | sehr leises „Tick“ |

## Musik

Eine ruhige Spieluhr-Melodie mit Bass aus `content/klang.json`, in Dauerschleife und leise. Sie läuft auf der Karte, im Kiosk und im Kleiderschrank. In den Dungeons ist sie aus, damit sie sich konzentrieren kann (Ingos Wahl). Während vorgelesen wird, wird sie leiser. `tools/klang/pruefe-klang.mjs` prüft die Noten (Tonbereich C4 bis C7, ganze Takte, Bass so lang wie die Melodie) und dass die Geräusche kurz und nicht zu laut sind.

Tablets spielen Ton erst nach einer Berührung: Der erste Tipp ins Spiel schaltet ihn frei, davor ist es still. Wird das Tablet gesperrt, pausiert der Ton.

## Lob-Animationen

- Das Lob-Wort springt groß auf und wackelt kurz.
- Nach 3 richtigen Antworten in Folge: Sternen-Regen in Regenbogenfarben, Lia springt mit einer Drehung. Ein Fehler setzt die Serie still zurück.
- Geschafft: Konfetti zusätzlich zum Sternen-Regen; bei 3 Sternen tanzt Lia, ihr Haustier hüpft mit.

![Serie](serie.png)

![Geschafft mit Konfetti](geschafft-konfetti.png)

## Eltern

Auf der Eltern-Seite gibt es je Gerät die Schalter **Geräusche** (`lernspiel-geraeusche`) und **Musik** (`lernspiel-musik`); beide sind zuerst an. Eine geänderte Einstellung gilt ab dem nächsten Ortswechsel im Spiel.
