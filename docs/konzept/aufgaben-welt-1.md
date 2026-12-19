# Aufgabenkatalog Welt 1

Erste Fassung zu Issue #3. Lesen und Schreiben nutzen eine gemeinsame Wortliste, Rechenaufgaben entstehen zufällig nach Regeln. Als Bilder dienen Emojis. Die Buchstaben X und Y kommen nicht vor, weil sie sie noch nicht kennt.

![Aufgaben-Vorschau](aufgaben-vorschau.png)

## Aufgaben je Dungeon und Sternestufe

| Dungeon | 1 Stern | 2 Sterne | 3 Sterne |
| --- | --- | --- | --- |
| Lese-Höhle | Kurzes lautgetreues Wort lesen, passendes Bild antippen | Längeres Wort, auch mit au, ei, eu, sch, ch, ie | Kurzen Satz lesen, passendes Bild antippen |
| Schreib-Turm | Fehlenden Selbstlaut einsetzen (W_l) | Fehlenden Anfangs- oder Endbuchstaben einsetzen (_omate, Kame_) | Wort aus Buchstaben-Kacheln legen, dazu 2 falsche Kacheln |
| Rechen-Mühle | Plus und Minus bis 10 | Bis 20 ohne Zehnerübergang, erste Zahl über 10 (13 + 4, 17 − 5) | Bis 20 mit Zehnerübergang (8 + 5, 14 − 6). In allen Stufen etwa jede dritte Aufgabe zum Ergänzen (4 + _ = 10) |

Jedes Level hat 5 Aufgaben ohne Wiederholung, Auswahl-Aufgaben haben 3 Antworten. Falsche Rechenantworten liegen nah an der richtigen (±1, ±2 oder das Ergebnis der anderen Rechenart).

## Dateien

| Datei | Inhalt |
| --- | --- |
| [`content/aufgaben/woerter.json`](../../content/aufgaben/woerter.json) | Wortliste mit Bild, Silben, Sternen, Thema und Angabe, ob lautgetreu |
| [`content/aufgaben/saetze.json`](../../content/aufgaben/saetze.json) | Sätze für die Lese-Höhle mit 3 Sternen, mit Silben je Wort |
| [`content/aufgaben/schreiben.json`](../../content/aufgaben/schreiben.json) | Regeln für den Schreib-Turm und erlaubte Buchstaben |
| [`content/aufgaben/rechnen.json`](../../content/aufgaben/rechnen.json) | Regeln für die Rechen-Mühle je Sternestufe |
| [`src/aufgaben/aufgaben.js`](../../src/aufgaben/aufgaben.js) | Erzeugt die Level; Spiel, Vorschau und Prüf-Script nutzen dieselbe Datei |
| [`tools/aufgaben/pruefe-aufgaben.mjs`](../../tools/aufgaben/pruefe-aufgaben.mjs) | Prüft Inhalte und 1000 erzeugte Level je Dungeon und Stufe |
| [`tools/aufgaben-vorschau.html`](../../tools/aufgaben-vorschau.html) | Zeigt je Dungeon und Stufe ein Beispiel-Level |

## Wörter

**1 Stern** (kurz und lautgetreu): Oma 👵, Opa 👴, Hut 🎩, Igel 🦔, Rose 🌹, Hase 🐇, Nase 👃, Dose 🥫, Sofa 🛋️, Mond 🌙, Ufo 🛸, Kiwi 🥝, Lupe 🔍, Lama 🦙, Kamel 🐪, Wal 🐋, Ente 🦆, Tiger 🐅, Bus 🚌, Zelt ⛺, Hose 👖, Dino 🦕, Panda 🐼, Zebra 🦓, Salat 🥗, Tulpe 🌷, Tomate 🍅, Melone 🍈, Pilz 🍄, Arm 💪

**2 Sterne**: Maus 🐭, Haus 🏠, Auto 🚗, Baum 🌳, Banane 🍌, Schaf 🐑, Fisch 🐟, Schuh 👟, Eis 🍦, Ei 🥚, Bein 🦵, Hund 🐕, Katze 🐈, Biene 🐝, Birne 🍐, Apfel 🍎, Brot 🍞, Buch 📖, Stern ⭐, Sonne ☀️, Blume 🌼, Schnecke 🐌, Frosch 🐸, Fuchs 🦊, Pferd 🐴, Vogel 🐦, Eule 🦉, Kuh 🐄, Elefant 🐘, Krokodil 🐊, Giraffe 🦒, Kuchen 🍰, Erdbeere 🍓, Zitrone 🍋, Schmetterling 🦋, Regenbogen 🌈, Brille 👓, Schlüssel 🔑, Feuer 🔥, Pinguin 🐧, Rakete 🚀, Zug 🚂, Hand ✋

## Wort ergänzen

1. In `content/aufgaben/woerter.json` einen Eintrag kopieren und anpassen:
   `{ "wort": "Igel", "bild": "🦔", "silben": ["I", "gel"], "sterne": 1, "thema": "tiere", "lautgetreu": true }`
2. `lautgetreu` nur auf `true` setzen, wenn das Wort so geschrieben wird, wie es klingt. Nur diese Wörter bekommen im Schreib-Turm Lücken.
3. Prüfen: `node tools/aufgaben/pruefe-aufgaben.mjs`. Das Script meldet zum Beispiel falsche Silben, doppelte Bilder oder die Buchstaben X und Y.
4. Ansehen: `python3 -m http.server 8000` und `http://localhost:8000/tools/aufgaben-vorschau.html` öffnen.

Wenn sie X und Y gelernt hat, die Prüfung in `pruefe-aufgaben.mjs` (Zeile mit `UNBEKANNT`) anpassen.
