# Gekauftes tragen und Kleiderschrank (Issue #25)

Lia trägt überall, was sie angezogen hat: auf der Karte, im Dungeon und im Kiosk. Höchstens ein Hut, ein Oberteil und ein Haustier gleichzeitig.

## Kleiderschrank

Der Knopf 🎒 unten links auf der Karte öffnet den Kleiderschrank (unten statt oben links, damit er die Sterne der Lese-Höhle nicht verdeckt). Reiter wie im Kiosk; „Ohne“ ist immer die erste Karte. Ein Tipp zieht an, ein zweiter Tipp auf dasselbe zieht aus. Name und „angezogen“ / „ausgezogen“ werden vorgelesen. Zurück auf die Karte geht es mit ⌂, Lia steht wieder dort, wo sie war.

![Kleiderschrank mit Hut, Rüstung und Katze](schrank-alles-an.png)

Die Weihnachtsmann-Mütze aus dem Geschenk in Blumental (Issue #82) steht wie Gekauftes unter 🎩 und lässt sich in beiden Welten ab- und wieder aufsetzen. Sie bleibt auch nach der Weihnachtszeit im Schrank.

Bis 8 Karten (mit „Ohne“) gibt es 2 Reihen zu 4, bis 12 kleinere Karten in 2 Reihen zu 6, ab 13 Karten drei noch kleinere Reihen zu 6 (`KLEIN` in `src/szenen/SchrankSzene.js`).

Noch nichts gekauft:

![Leerer Kleiderschrank](schrank-leer.png)

## Haustier

Auf der Karte läuft es ein Feld hinter Lia her, mit denselben Hüpfern. Bleibt sie stehen, setzt es sich. Im Dungeon sitzt es neben ihr und hüpft mit, wenn sie richtig antwortet.

![Karte mit Katze](karte-haustier.png)

![Dungeon mit Katze](dungeon-haustier.png)

## Kiosk

Lia kommt so angezogen, wie sie ist. Beim Anprobieren ersetzt der Artikel nur das Teil derselben Art. Was sie kauft, zieht sie gleich an (Ingos Wahl). Genauso setzt sie die Mütze aus dem Geschenk gleich auf.

## Technik

- `src/aussehen.js`: Aussehen ohne Phaser (bereinigen, Figur mit Aussehen, Haustier).
- `src/ui/lia.js`: `erzeugeLia`, `kleideLia`, `haustierBild` für alle Szenen.
- `Spielstand.zieheAn(art, id | null)`, `stand.aussehen`. Mit Server merkt sich `ServerSpielstand` das offene Aussehen und schickt es nach der Warteschlange (`PUT /api/aussehen`, siehe [API](../technik/api.md)). Es gilt, was zuletzt eingestellt wurde.
- Texte in `content/kiosk.json` unter `schrank`.
