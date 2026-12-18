# Steckbrief: Figur und Welt 1

Startvorschlag zu Issue #1. Alles lässt sich ohne Programmieren in den JSON-Dateien ändern.

![Lia im Blumental](lia-vorschau.png)

## Figur

| | |
| --- | --- |
| Name | Lia |
| Art | Mädchen im Grundschulalter |
| Aussehen | Lange braune Haare, lila T-Shirt, türkise Hose, braune Schuhe |
| Hut, Haustier | Noch keine, kommen später aus dem Kiosk (Phase 3) |
| Datei | [`content/figur.json`](../../content/figur.json) |

Die Figur besteht aus Ebenen (Körper, Hose, Schuhe, Oberteil, Haare, Hut), die übereinander gezeichnet werden. So können Kleidung und Hüte aus dem Kiosk später einfach ausgetauscht werden. Die auswählbaren Teile stehen in [`content/figur-teile.json`](../../content/figur-teile.json).

## Welt 1

| | |
| --- | --- |
| Name | Blumental (Blu-men-tal) |
| Thema | Blumenwiese mit Bach, Bäumen und Bauernhof am Rand |
| Orte | Start, Lese-Höhle, Schreib-Turm, Rechen-Mühle, Kiosk, Tor zu Welt 2 |
| Datei | [`content/welten/welt-1.json`](../../content/welten/welt-1.json) |

Die Namen der Orte sind Platzhalter für die Karte in Issue #2.

## Zeichnung

_Platz für ein Foto der Zeichnung, falls sie die Figur selbst malt: `docs/konzept/zeichnung-figur.jpg`._

## Anpassen mit der Vorschau-Seite

1. Im Repo-Ordner einen kleinen Webserver starten: `python3 -m http.server 8000`
2. Im Browser (auch auf dem Tablet im selben WLAN, dann mit der IP des Rechners) öffnen: `http://localhost:8000/tools/figur-vorschau.html`
3. Name, Haare, Kleidung und Körper auswählen, bis die Figur passt
4. „JSON für figur.json anzeigen“ antippen, den Text in `content/figur.json` einfügen und speichern

Den Weltnamen und die Silben direkt in `content/welten/welt-1.json` ändern.

## Grafik

- [Kenney Roguelike Characters](https://kenney.nl/assets/roguelike-characters) (Figur, 16×16 Pixel, CC0)
- Kenney Roguelike Base Pack (Wiese, Blumen, Bäume, 16×16 Pixel, CC0)

Beide liegen mit ihrer Lizenzdatei unter `assets/grafik/`.
