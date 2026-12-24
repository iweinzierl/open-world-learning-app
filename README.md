# Roadmap: Lernspiel-Abenteuer

_Stand: 24.12.2026_

## Vision und Ziele

Ein Abenteuerspiel für eine Erstklässlerin: Sie läuft mit ihrer eigenen Figur durch eine Welt, löst in Dungeons Lese-, Schreib- und Rechenaufgaben und gibt die verdienten Münzen im Kiosk aus. Später schaltet sie eine zweite Welt frei, den Pilzwald, mit etwas schwereren Aufgaben der 1. Klasse und neuen Spielarten. Aufgaben für die 2. Klasse kommen in späteren Welten.

**Ziele**

- Lesen, Schreiben und Rechnen (Plus und Minus bis 20) spielerisch üben, ohne dass es sich wie ein Arbeitsblatt anfühlt
- Sie wählt selbst, was und wie schwer sie spielt (Schwierigkeit als 1 bis 3 Sterne)
- Fehler kosten nichts: Wiederholen und Hinweise statt Strafe
- Das Spiel wächst mit ihr: neue Welten und Aufgaben lassen sich ohne Umbau ergänzen

**Erfolgskriterium:** Sie spielt freiwillig mehrmals pro Woche 10 bis 15 Minuten und schafft die Level der 1. Welt überwiegend ohne Hilfe.

## Rahmenbedingungen und Technik

Das Spiel läuft als Web-App im Browser des Tablets. Das Spiel selbst (Phaser) läuft im Browser. Der Server, der die Spieldateien ausliefert und Spielstände über eine API speichert, wird in einem Kubernetes Cluster betrieben. Die Datenhaltung findet in einer Datenbank auf dem Host statt. Nutzer + Passwort Authentifizierung ist für den Login zum Spiel notwendig. Damit die Tochter nicht jedes Mal tippen muss, bleibt ihr Tablet dauerhaft angemeldet (alternativ ein Bild-Passwort).

| Thema | Entscheidung |
| --- | --- |
| Plattform | Browser auf Tablet (Touch-Bedienung zuerst), als Web-App auf den Startbildschirm legbar |
| Engine | JavaScript mit Phaser 4, gebaut mit Vite (Entscheidung in Issue #4) |
| Perspektive | Weltkarte von oben (wie Pokémon oder die Mario-World-Karte), keine Sprungpassagen in Version 1 |
| Steuerung | Antippen eines Ziels auf der Karte, die Figur läuft hin; optional Steuerkreuz |
| Speichern | Der Spielfortschritt wird automatisch auf dem Server gespeichert. |
| Sprachausgabe | Web Speech API auf Deutsch für Vorlese-Knöpfe |
| Aufgabeninhalte | In JSON-Dateien getrennt vom Code, damit neue Aufgaben ohne Programmieren dazukommen; sie werden mit jedem Deployment ausgeliefert. Für einen Aufgaben-Editor wandern sie später in die Datenbank |
| Grafik | Freie Pixel-Art-Pakete (z. B. Kenney, CC0) oder eigene Zeichnungen; keine geschützten Figuren |
| Hosting | In einem Kubernetes Cluster auf einem Virtual Private Server eines Betreibers. |
| Betrieb und Sicherheit | HTTPS, Passwörter nur gehasht speichern; Datenbank-Backup vorerst zurückgestellt (Issue #15) |
| Architektur | Ein Node.js-Container (Fastify) für Spiel und API in k3s, PostgreSQL auf dem Host, Domain learning.die-weinzierls.com. Details in [docs/technik](docs/technik/architektur.md) |

## Phasen im Überblick

Das Projekt läuft in sieben Phasen, dazu kommt Phase 1b für Server, Login und Speichern. Jede endet mit etwas, das die Tochter spielen kann, und eine Bedingung sagt, wann es weitergeht.

```mermaid
flowchart TD
    P0["Phase 0 · Konzept und Vorbereitung<br/>Figur, Karte und Aufgaben festlegen, Projekt aufsetzen"]
    P1["Phase 1 · Spielbarer Prototyp<br/>Lokal, ohne Server: Figur läuft, ein Rechen-Dungeon, erste Münzen"]
    P1b["Phase 1b · Server, Login und Speichern<br/>Backend-API, Datenbank, Deployment im Cluster, Backup"]
    P2["Phase 2 · Welt 1 vollständig<br/>Lesen, Schreiben, Rechnen mit Sternen"]
    P3["Phase 3 · Kiosk und Belohnungen<br/>Hüte, Kleidung, Haustier kaufen und an der Figur zeigen"]
    P4["Phase 4 · Testen und Feinschliff<br/>Zwei Wochen gemeinsam testen, danach Version 1.0"]
    P5["Phase 5 · Welt 2<br/>Pilzwald: neue Dungeon-Spielarten, neue Karte und Kiosk-Artikel"]
    P6["Phase 6 · Ausbau (optional)<br/>Weitere Welten, Aufgaben-Editor für Eltern"]

    P0 -->|"Karte und Aufgabenliste stehen"| P1
    P1 -->|"sie spielt den Prototyp freiwillig"| P1b
    P1b -->|"Prototyp läuft über den Server, Spielstand bleibt erhalten"| P2
    P2 -->|"Welt 1 komplett durchspielbar"| P3
    P3 -->|"sie spart gezielt auf Kiosk-Artikel"| P4
    P4 -->|"Welt 1 wird ihr zu leicht"| P5
    P5 -->|"beide Welten laufen stabil"| P6

    classDef main stroke-width:3px;
    classDef optional stroke-dasharray: 5 4;
    classDef fertig fill:#caecc8,stroke:#3e7d2a;
    class P2 main;
    class P6 optional;
    class P0,P1,P1b,P2,P3,P5 fertig;
```

Phase 2 ist der wichtigste Meilenstein: Danach ist Welt 1 komplett spielbar. Feste Termine gibt es bewusst nicht, das Tempo richtet sich nach der verfügbaren Freizeit.

**Wo wir stehen (21.12.2026):** Die Phasen 0 bis 3 und Phase 5 sind fertig. Das Spiel läuft seit dem 19.12.2026 auf learning.die-weinzierls.com, mit Blumental und dem Pilzwald, beide mit Kiosk. In Phase 4 fehlen noch der zweiwöchige Test mit ihr und die Anpassungen danach. Das Datenbank-Backup ist bewusst zurückgestellt (#15).

## Phasen im Detail

### Phase 0: Konzept und Vorbereitung

Ziel: Klarheit über Figur, Welt und Aufgabentypen, bevor Code entsteht.

- [x] Mit der Tochter Figur und Namen der Welt aussuchen (sie zeichnet oder wählt aus)
- [x] Karte von Welt 1 skizzieren: Start, 3 Dungeons, Kiosk, Tor zu Welt 2
- [x] Aufgabenkatalog Welt 1 festlegen: 50 bis 100 Lesewörter, Rechenaufgaben bis 20, Schreibwörter
- [x] Grafikpaket wählen und Projektordner mit Phaser aufsetzen
- [x] Technik skizzieren: Frontend (Phaser), Backend-API, Datenbank, Deployment im Cluster

Ergebnis: Skizze der Karte, Aufgabenliste, lauffähiges leeres Projekt.

### Phase 1: Spielbarer Prototyp

Ziel: Der Kern fühlt sich gut an, bevor Breite dazukommt.

- [x] Weltkarte mit Figur, die per Antippen läuft
- [x] Ein Dungeon „Rechnen“ mit 5 Aufgaben pro Level und Auswahl aus 3 Antworten
- [x] Feedback: Lob und Animation bei richtig, Hinweis bei falsch
- [x] Erste Münzen als Belohnung, Anzeige oben im Bild
- [x] Prototyp läuft lokal im Browser, noch ohne Server und Login, damit der Spaß-Test schnell geht

Ergebnis: Sie kann von der Karte in ein Level gehen, es lösen und mit Münzen zurückkehren.

### Phase 1b: Server, Login und Speichern

Ziel: Die Infrastruktur steht, bevor Welt 1 in die Breite wächst.

- [x] Backend mit API für Login, Spielstand und Münzen
- [x] Datenbank auf dem Host anbinden, Tabellen für Benutzer und Fortschritt
- [x] Login mit Benutzer und Passwort, Tablet der Tochter bleibt angemeldet
- [x] Deployment im Kubernetes Cluster auf dem VPS, mit HTTPS
- [x] Einfaches Monitoring: Prüfung alle 6 Stunden, Issue bei Ausfall (#16)
- [ ] Tägliches Datenbank-Backup außerhalb des VPS (zurückgestellt, #15)

Ergebnis: Der Prototyp läuft über den Server, sie meldet sich einmal an und ihre Münzen bleiben erhalten.

### Phase 2: Welt 1 vollständig (erste richtige Version)

Ziel: Alle drei Lernbereiche mit Schwierigkeitsstufen.

- [x] Dungeon „Lesen“: Wort lesen und passendes Bild antippen; bei 3 Sternen kurze Sätze
- [x] Dungeon „Schreiben“: Lücken füllen (H_nd) und Wörter aus Buchstaben-Kacheln legen
- [x] Dungeon „Rechnen“ ausbauen: 1 Stern bis 10, 2 Sterne bis 20 ohne Zehnerübergang, 3 Sterne mit Übergang
- [x] Sternesymbole an jedem Level-Eingang, erreichte Sterne werden angezeigt
- [x] Vorlese-Knopf für Anweisungen und Wörter
- [x] Fortschritt und Münzen aller Dungeons über die API aus Phase 1b speichern

Ergebnis: Welt 1 ist komplett durchspielbar und ist auf dem Server gespeichert.

### Phase 3: Kiosk und Belohnungen

Ziel: Münzen bekommen einen sichtbaren Sinn.

- [x] Kiosk-Gebäude auf der Karte mit Verkaufsfenster
- [x] 10 bis 15 Artikel: Hüte, Kleidung, ein Haustier, das der Figur folgt
- [x] Gekaufte Dinge an der Figur sichtbar, Inventar zum Wechseln
- [x] Preise in Stufen: das erste Teil nach etwa einem Spieltag (40 Münzen), ein Haustier nach etwa 21 Leveln (150 Münzen)

Ergebnis: Sie spart gezielt auf Dinge und zeigt ihre Figur gern her.

### Phase 4: Testen und Feinschliff

Ziel: Das Spiel passt zu ihr, nicht zur Vorstellung der Erwachsenen.

- [ ] Zwei Wochen gemeinsam spielen und beobachten: Wo hängt sie, was überspringt sie?
- [ ] Aufgaben, Schwierigkeit und Preise anpassen
- [x] Geräusche, Musik und Lob-Animationen ergänzen
- [x] Elternbereich (eigenes Eltern-Konto): Fortschritt je Lernbereich ansehen
- [x] Mehr Wörter für Lese-Höhle und Schreib-Turm (121 statt 73), damit sie sich seltener wiederholen
- [ ] ~~Pausenhinweis nach etwa 15 Minuten~~ (vorerst gestrichen, #31)

Ergebnis: Stabile Version 1.0 von Welt 1.

### Phase 5: Welt 2 (Pilzwald, 1. Klasse etwas schwerer)

Ziel: Neue Herausforderung, wenn Welt 1 zu leicht wird. Seit dem 20.12.2026 bleibt der Pilzwald bei der 1. Klasse, ist aber etwas schwerer, und jeder Dungeon hat ein eigenes Spiel. Der Stoff der 2. Klasse kommt in spätere Welten (#36).

- [x] Tor zu Welt 2 öffnet sich bei 80 % der Sterne in Welt 1 ([Tor](docs/konzept/tor-welt-2.md))
- [x] Neue Karte mit eigenem Thema: Pilzwald, ein Herbstwald ([Karte](docs/konzept/karte-welt-2.md))
- [x] Pilz-Höhle: Lies und tu es, Aufträge lesen und Dinge ziehen ([Pilz-Höhle](docs/konzept/dungeon-pilz-hoehle.md))
- [x] Baumhaus: Hör zu und schreib, Wörter frei schreiben auf einer Buchstaben-Tastatur ([Baumhaus](docs/konzept/dungeon-baumhaus.md))
- [x] Biber-Damm: Zahlenmauern bis 20 ([Biber-Damm](docs/konzept/dungeon-biber-damm.md))
- [x] Neue Kiosk-Artikel: eigenes Angebot im Pilzwald mit Pilzhut, Eichhörnchen, Igel und Eule ([Kiosk](docs/konzept/kiosk.md))

Ergebnis: Zwei Welten, Fortschritt zwischen ihnen bleibt erhalten.

### Phase 6: Ausbau (optional)

Ziel: Das Spiel lebendig halten, wenn sie es lange nutzt.

- [ ] Weitere Welten für spätere Klassenstufen, mit dem Stoff der 2. Klasse (#36)
- [ ] Aufgaben-Editor für Eltern (eigene Wörter aus der Schule eintragen), Aufgaben dafür in die Datenbank verlagern
- [ ] Ideen aus dem Abschnitt [Ideen für später](#ideen-für-später)

## Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
| --- | --- |
| Projekt wird zu groß, Motivation sinkt | Jede Phase endet mit etwas Spielbarem; Phase 1 bewusst klein halten |
| Aufgaben zu schwer, sie gibt frustriert auf | Hinweise nach 2 Fehlversuchen, freie Wahl der Sterne, nie Münzen abziehen |
| Aufgaben zu leicht, Langeweile | Sterne-Stufen, Zufallsaufgaben statt fester Listen, Welt 2 |
| Belohnungen verdrängen das Lernen | Münzen nur für gelöste Level, nicht für Herumlaufen; Kiosk-Preise bewusst wählen |
| Lesen am Bildschirm ist mühsam | Große Druckschrift, Silben farbig, Vorlese-Knopf |
| Schreiben per Handschrift ist technisch schwierig | Buchstaben-Kacheln und Lücken statt Handschrifterkennung |
| Spielstand geht verloren (Ausfall von Server oder Datenbank) | Tägliches Datenbank-Backup außerhalb des VPS, Wiederherstellung einmal ausprobieren |
| Zu viel Bildschirmzeit | Kurze Runden, Pausenhinweis nach z. B. 15 Minuten |
| Server oder Internet nicht erreichbar, sie kann nicht spielen | Einfaches Monitoring; später optional ein Offline-Modus, der den Spielstand nachträglich abgleicht |
| Betrieb des Clusters frisst Freizeit, die dem Spiel fehlt | Prototyp ohne Server; Infrastruktur erst in Phase 1b und so schlicht wie möglich |
| Login ist für ein Kind zu mühsam | Tablet bleibt angemeldet oder Bild-Passwort statt Tippen |
| Zugangsdaten oder Daten des Kindes gelangen nach außen | HTTPS, gehashte Passwörter, nur nötige Daten speichern |

## Ideen für später

- Eigenes Haus auf der Karte, das mit Kiosk-Dingen eingerichtet wird
- Tägliche Mini-Aufgabe mit Bonusmünze
- Uhrzeit lesen, Geld zählen und Formen als weitere Dungeon-Typen
- Kleine Geschichte, die sich durch die Welten zieht
- Gelegentliche Sprung-Passagen zur Abwechslung zwischen Karte und Dungeon
- Mehrere Spielstände, z. B. für Geschwister (mit Benutzerkonten fast ohne Mehraufwand)

## Nächste Schritte

- [ ] Zwei Wochen gemeinsam spielen und beobachten (#27), dabei Vorlesen und Klang auf dem iPad prüfen
- [ ] Danach Aufgaben, Schwierigkeit und Preise anpassen (#28)
- [ ] Datenbank-Backup wieder aufgreifen (#15)
- [ ] Nächste Welt mit Aufgaben der 2. Klasse planen (#36)
- [ ] Winter im Pilzwald mit Geschenk und Weihnachtsmann-Kleidung (#82, Teil 2)

## Entwicklung

Voraussetzungen: Node.js 22 oder neuer (im Image und in der CI Node 26), Python 3 (für die Karte). Ausrollen auf learning.die-weinzierls.com: [docs/technik/betrieb.md](docs/technik/betrieb.md).

```
npm install
npm run dev
```

**Spaß-Test auf dem Tablet:** `npm run spielen` baut das Spiel und zeigt Adresse und QR-Code fürs Tablet im selben WLAN. Anleitung und Checkliste: [docs/spass-test.md](docs/spass-test.md). Was gespielt wurde, steht auf der Eltern-Seite `/eltern.html`.

`npm run dev` zeigt zwei Adressen. Die Adresse mit der IP des Rechners funktioniert auch auf dem Tablet im selben WLAN. Dort lässt sich das Spiel über „Zum Home-Bildschirm“ als Web-App ablegen.

| Befehl | Zweck |
| --- | --- |
| `npm run spielen` | Spiel bauen und fürs Tablet im WLAN starten, mit QR-Code |
| `npm run dev` | Spiel mit automatischem Neuladen starten (leitet `/api` an `npm run server` weiter) |
| `npm run konto -- anlegen Lia` | Konto anlegen, das Passwort wird abgefragt (außerdem `passwort`, `abmelden`, `liste`). Mit der Datei vorher den Server anhalten |
| `npm run server` | Spiel bauen und mit Server und API auf Port 3000 starten, Spielstand in `daten/spielstand.json`. Beim ersten Start fragt das Spiel nach Name und Passwort |
| `DATABASE_URL=postgres://… npm run server` | Dasselbe mit PostgreSQL; die Tabellen legt der Server beim Start selbst an (auch `npm run konto` nutzt dann PostgreSQL) |
| `npm run build` | Spiel für den Server nach `dist/` bauen |
| `npm run preview` | Gebautes Spiel aus `dist/` ansehen |
| `npm test` | Aufgaben, Wegsuche, Winter, Level-Ablauf, Spielstand und Server prüfen |
| `BLUMENTAL_TEST_DATENBANK=postgres://… npm test` | Server-Tests zusätzlich mit PostgreSQL. **Die Datenbank wird dabei geleert**, nur eine eigene Test-Datenbank nehmen |
| `python3 tools/karte/erzeuge-karte.py` | Karte aus der Textskizze neu erzeugen |
| `docker build -t blumental .` | Image wie im Cluster bauen (Node 26, Nicht-root) |
| `sh tools/deploy/kurztest.sh <adresse> <name> <passwort>` | Kurztest gegen einen laufenden Server: Spiel, Gesundheit, Anmelden, Level, Abmelden |

**Ordner**

| Ordner | Inhalt |
| --- | --- |
| `src/` | Spielcode (Phaser-Szenen, Figur, Aufgaben-Generator) |
| `server/` | Server mit Fastify: liefert das Spiel aus, API unter `/api` ([docs/technik/api.md](docs/technik/api.md)) |
| `content/` | Inhalte als JSON: Figur, Welten, Karten, Aufgaben |
| `assets/` | Grafiken mit Lizenzdateien |
| `tools/` | Vorschau-Seiten und Scripts zum Prüfen und Erzeugen |
| `docs/konzept/` | Steckbriefe zu Figur, Karte und Aufgaben |

Die Vorschau-Seiten unter `tools/` funktionieren mit `npm run dev` unter `/tools/figur-vorschau.html`, `/tools/karte-vorschau.html` und `/tools/aufgaben-vorschau.html`.

Herkunft der Grafiken und Software: [CREDITS.md](CREDITS.md).
