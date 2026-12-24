# API

Erste Fassung aus Issue #5, umgesetzt in Issue #11 (`server/`), Login seit #13. Alle Pfade liegen unter `https://learning.die-weinzierls.com/api`, Antworten sind JSON. Außer `anmelden`, `abmelden` und `gesund` verlangen alle Endpunkte das Cookie `sitzung` (unter `/api/eltern/` stattdessen `eltern-sitzung`, siehe unten); ohne gültige Sitzung kommt `401 { "fehler": "anmeldung" }`.

| Methode und Pfad | Zweck |
| --- | --- |
| `POST /api/anmelden` | Name und Passwort prüfen, Sitzung anlegen, Cookie setzen |
| `POST /api/abmelden` | Sitzung löschen, Cookie entfernen |
| `POST /api/uebernahme` | Münzen aus dem Browser einmal ins Konto übernehmen |
| `GET /api/ich` | Angemeldetes Konto |
| `GET /api/spielstand` | Münzen, Ergebnisse je Level, Inventar, Aussehen |
| `PUT /api/level/:welt/:dungeon/:sterne` | Ergebnis eines gespielten Levels speichern |
| `POST /api/kauf` | Im Kiosk kaufen (Issue #23) |
| `POST /api/geschenk` | Ein Geschenk auf der Karte öffnen, einmal je Konto (Issue #82) |
| `PUT /api/aussehen` | Was Lia trägt (Issue #25) |
| `GET /api/verlauf` | Die letzten geschafften Level, neueste zuerst (Eltern-Seite) |
| `POST /api/eltern/anmelden` | Anmelden mit einem Eltern-Konto, setzt das Cookie `eltern-sitzung` (Issue #30) |
| `POST /api/eltern/abmelden` | Eltern-Sitzung beenden; das Tablet bleibt angemeldet |
| `GET /api/eltern/kinder` | Eigener Name und die verbundenen Kinder |
| `GET /api/eltern/kind/:id/fortschritt` | Fortschritt eines verbundenen Kindes je Lernbereich |
| `GET /api/gesund` | Health-Check (prüft auch die Datenbank) |

## POST /api/anmelden

```http
POST /api/anmelden
Content-Type: application/json

{ "name": "lia", "passwort": "…", "geraet": "Android-Tablet" }
```

Antwort `200`, setzt `Set-Cookie: sitzung=…; Expires=…; Path=/; HttpOnly; SameSite=Lax` (dazu `Secure` unter https):

```json
{ "id": 1, "name": "Lia", "rolle": "kind" }
```

- Der Name ist ohne Groß- und Kleinschreibung (`lia` = `Lia`), `geraet` (höchstens 60 Zeichen) dient nur zur Übersicht.
- Das Token hat 32 zufällige Bytes; in der Tabelle `sitzung` steht nur sein SHA-256-Hash. Gültig 1 Jahr. Wird die Sitzung genutzt und ist die letzte Nutzung länger als einen Tag her, verlängert der Server sie und schickt das Cookie neu.
- Falscher Name oder falsches Passwort: `401 { "fehler": "anmeldung" }`, ohne zu verraten, welches von beiden falsch war. Auch die Antwortzeit ist gleich, weil bei unbekanntem Namen gegen einen Platzhalter-Hash geprüft wird.
- Mehr als 10 Versuche pro Minute und IP: `429 { "fehler": "warten" }`.

## POST /api/abmelden

Löscht die Sitzung des Cookies (falls es eine gibt) und das Cookie. Antwort `200 { "ok": true }`.

## POST /api/uebernahme

Hat das Tablet vor dem ersten Anmelden ohne Server gespielt, schickt das Spiel einmal den alten Stand aus dem Browser (`lernspiel-spielstand`):

```json
{ "muenzen": 14, "ergebnisse": [ { "welt": "welt-1", "dungeon": "rechnen", "sterne": 3, "aufgaben": 5, "ersterVersuch": 5, "mitHinweis": 0 } ] }
```

```json
{ "muenzenNeu": 14, "muenzen": 14, "doppelt": false }
```

- Je Konto höchstens einmal. Jeder weitere Versuch, auch von einem anderen Tablet, ändert nichts und gibt `muenzenNeu: 0, doppelt: true` zurück.
- Ergebnisse mit unbekannter Welt, unbekanntem Dungeon oder falscher Aufgabenzahl werden übersprungen, die anderen kommen in die Bestenliste je Level.
- Die Münzen müssen zu den Ergebnissen passen (höchstens die Münzen, die es dafür nach der Münzregel gibt), sonst `400`. Das Spiel merkt sich nur die letzten 200 Ergebnisse; ist die Liste voll, gilt nur die Obergrenze von 20000 Münzen.
- Danach legt das Spiel den alten Stand als Sicherung unter `lernspiel-spielstand-uebernommen` ab und zählt ihn nicht mehr.

## GET /api/ich

```json
{ "id": 1, "name": "Lia", "rolle": "kind" }
```

## GET /api/spielstand

```json
{
  "muenzen": 42,
  "level": [
    { "welt": "welt-1", "dungeon": "rechnen", "sterne": 1, "besteErsterVersuch": 5, "aufgaben": 5, "anzahlGespielt": 3, "zuletzt": "2026-12-19T15:00:00.000Z" }
  ],
  "inventar": [],
  "aussehen": { "hut": null, "oberteil": null, "haustier": null }
}
```

## POST /api/kauf

Kauft einen Artikel aus `content/kiosk.json` (Issue #23). Der Server prüft in einer Transaktion, ob die Münzen reichen und ob der Artikel schon gekauft ist, und zieht den Preis ab. Den Preis schickt das Tablet nicht mit.

```http
POST /api/kauf
Content-Type: application/json

{ "artikel": "hut-orange" }
```

- `200 { "gekauft": true, "muenzen": 6, "inventar": ["hut-orange"] }`
- schon gekauft: `200 { "gekauft": false, … }`, es kostet nichts
- zu wenig Münzen: `409 { "fehler": "zu-wenig", "muenzen": …, "inventar": […] }`
- unbekannter Artikel oder weitere Felder: `400`
- Geschenk-Artikel (`geschenk: true`, z. B. `weihnachtsmuetze`): `400`, die gibt es nur über `POST /api/geschenk`

`GET /api/spielstand` liefert in `inventar` die Ids der gekauften Artikel.

## POST /api/geschenk

Öffnet ein Geschenk auf der Karte (Issue #82). Das Tablet schickt nur die Geschenk-Id aus `winter.geschenk.id` einer Welt (`content/welten/*.json`), nie einen Artikel. Der Server sucht den Artikel selbst heraus (`GESCHENKE` in `server/regeln.js`) und nimmt nur Artikel mit `geschenk: true`. Er kommt über `kaufe(kontoId, artikel, 0)` des Speichers ins Inventar: Preis 0 zieht keine Münzen ab, und die Prüfung „schon im Inventar“ läuft wie beim Kauf (bei PostgreSQL in der Transaktion). Darum braucht es keine eigene Tabelle. Den Zeitraum prüft der Server nicht, das Geschenk gibt aber immer nur seinen einen Artikel, einmal je Konto.

```http
POST /api/geschenk
Content-Type: application/json

{ "geschenk": "geschenk-welt-1" }
```

- erstes Mal: `200 { "geoeffnet": true, "inventar": ["weihnachtsmuetze"] }`
- schon offen (zweimal getippt oder auf einem anderen Gerät): `200 { "geoeffnet": false, "inventar": […] }`
- unbekannte Geschenk-Id, fehlendes oder weiteres Feld: `400`
- ohne Anmeldung: `401`

Ohne Netz bleibt das Geschenk im Spiel zu, wie der Kiosk: „Probier es später nochmal.“ Es gibt keine Warteschlange dafür. Aufsetzen geht danach mit `PUT /api/aussehen`.

## PUT /api/aussehen

Was Lia trägt (Issue #25): je Art (`hut`, `oberteil`, `haustier`) die Id eines gekauften Artikels oder `null`. Alle drei Felder müssen dabei sein. Gespeichert wird es in `inventar.angezogen`.

```http
PUT /api/aussehen
Content-Type: application/json

{ "hut": "hut-orange", "oberteil": null, "haustier": "katze" }
```

- `200 { "aussehen": { "hut": "hut-orange", "oberteil": null, "haustier": "katze" } }`
- etwas davon nicht gekauft: `409 { "fehler": "nicht-gekauft", "aussehen": … }` mit dem bisherigen Aussehen, nichts ändert sich
- Artikel unbekannt oder von einer anderen Art, Felder fehlen oder zu viel: `400`

Umziehen geht im Spiel auch ohne Netz. Das Tablet merkt sich `aussehenOffen` und schickt das zuletzt eingestellte Aussehen, sobald der Server wieder antwortet; bis dahin überschreibt `GET /api/spielstand` es nicht.

## GET /api/verlauf

Die letzten Meldungen aus `PUT /api/level/…`, neueste zuerst (Issue #22). `?anzahl=` 1 bis 100, Standard 30.
Münzen aus der einmaligen Übernahme (`/api/uebernahme`) stehen nicht darin.

```json
{
  "verlauf": [
    { "welt": "welt-1", "dungeon": "lesen", "sterne": 2, "aufgaben": 5, "ersterVersuch": 4, "mitHinweis": 1, "muenzen": 7, "zeit": "2026-12-19T22:41:00.000Z" }
  ]
}
```

## PUT /api/level/:welt/:dungeon/:sterne

Das Spiel meldet ein fertiges Level. Der Server prüft die Werte, rechnet die Münzen und speichert das Ergebnis.

```http
PUT /api/level/welt-1/rechnen/2
Content-Type: application/json

{ "id": "3f9c0a1e8b7d4c2a9e6f1b0d5c4a3b2e", "aufgaben": 5, "ersterVersuch": 4, "mitHinweis": 1 }
```

```json
{ "muenzenNeu": 7, "muenzen": 48, "doppelt": false }
```

- `id`: vom Spiel gewürfelt, 8 bis 64 Zeichen aus Buchstaben, Ziffern und `-`. Kommt dieselbe Meldung zweimal an (z. B. weil die Antwort im WLAN verloren ging), zählt der Server sie nur einmal und antwortet mit `muenzenNeu: 0, doppelt: true`.
- `aufgaben`: muss zur Zahl der Aufgaben pro Level passen (5). Spiel und Server lesen sie aus derselben Regel (`src/aufgaben/anzahl.js`).
- `ersterVersuch`, `mitHinweis`: ganze Zahlen ab 0, zusammen höchstens `aufgaben`.
- Weitere Felder sind nicht erlaubt, insbesondere keine Münzen.

Münzregel (Issue #9, `src/spielstand/muenzen.js`): 1 Münze je gelöste Aufgabe, auch mit Hinweis, dazu 1 Münze Bonus je Stern, also 6 bis 8 Münzen pro Level. Münzen gibt es nur für fertige Level und bei jeder Wiederholung, abgezogen wird nie etwas. Der Server nutzt dieselbe Datei wie das Spiel.

Ungültige Werte (unbekannte Welt oder unbekannter Dungeon, Sterne außerhalb 1 bis 3, falsche Zahl der Aufgaben, unbekannte Felder): `400 { "fehler": "ungueltig", "meldung": "…" }`.

## Spiel und Server

- Beim Start fragt das Spiel `GET /api/ich` (`src/spielstand/server.js`):
  - `200`: Spielstand vom Server. Das Konto merkt sich das Spiel unter `lernspiel-konto`.
  - `401`: Anmeldeseite (`src/anmeldung.js`), danach wie `200`, vorher einmal `POST /api/uebernahme`, falls es einen alten Stand gibt.
  - kein Netz oder Server-Fehler, aber `lernspiel-konto` ist da: weiter mit der Kopie vom Server; neue Ergebnisse warten in der Warteschlange.
  - sonst (z. B. `npm run spielen` ohne Server): nur der Speicher im Browser.
- Meldet sich auf dem Tablet ein anderes Konto an, verwirft das Spiel Kopie und Warteschlange des vorigen Kontos.
- Abmelden auf der Elternseite schickt erst die Warteschlange; wartet danach noch etwas, bricht es mit einem Hinweis ab.
- Bei „Geschafft!“ zählt das Spiel die Münzen sofort hoch und legt die Meldung in eine Warteschlange im Browser (`lernspiel-warteschlange`). Die Warteschlange wird sofort, beim nächsten Start, bei `online` und jede Minute gesendet.
- Die Antwort des Servers ist der gültige Stand. Eine Kopie liegt im Browser unter `lernspiel-spielstand-server`.
- Wird das Spiel wieder sichtbar (Tablet entsperrt, Tab wieder offen) und Lia steht auf der Karte, sendet es die Warteschlange und lädt danach `GET /api/spielstand` (Issue #22). Die Karte zeichnet Münzen und Sterne neu. So kommt ein Level vom Tablet auch auf dem Handy an. Mitten im Level wird nichts neu geladen.
- Die Eltern-Seite zeigt den Stand vom Server: Tabelle Dungeon × Sterne aus `level`, die letzten Level aus `GET /api/verlauf`, dazu, wie viele Ergebnisse auf diesem Gerät noch warten. Antwortet der Server nicht, zeigt sie wie früher den Stand dieses Geräts.

![Eltern-Seite mit Stand vom Server](eltern-server-stand.png)

## Elternbereich (Issue #30)

- Eltern haben ein eigenes Konto (`rolle = 'eltern'`) und melden sich auf `/eltern.html` an: `POST /api/eltern/anmelden` nimmt wie `/api/anmelden` Name, Passwort und Gerät, lässt aber nur Eltern-Konten herein (ein Kind-Konto bekommt `401`). Das Cookie heißt `eltern-sitzung`, so bleibt das Tablet als Kind angemeldet.
- Alles unter `/api/eltern/` zählt nur mit `eltern-sitzung` und Rolle `eltern`, sonst `401`. Das Tablet-Cookie des Kindes reicht dort nicht.
- Welche Kinder ein Eltern-Konto sieht, steht in `eltern_kind` (gibt es seit Migration 001). Verbunden wird auf dem Server mit `node server/konto.js verbinde <eltern> <kind>`.
- `GET /api/eltern/kinder` → `{ "ich": { "id": 2, "name": "Mama" }, "kinder": [{ "id": 1, "name": "Lia" }] }`
- `GET /api/eltern/kind/:id/fortschritt` → `403 { "fehler": "verboten" }`, wenn das Kind nicht verbunden ist. Sonst (gerechnet in `server/fortschritt.js`, Tage in Europe/Berlin):

```json
{
  "kind": { "id": 1, "name": "Lia" },
  "muenzen": 120,
  "bereiche": [{
    "dungeon": "lesen", "geschafft": [1, 2], "uebt": 3,
    "gespielt": 7, "gespieltWoche": 4,
    "ohneFehler": 86, "ohneFehlerLevel": 7, "vorher": null, "trend": null,
    "mitHinweis": 4, "zuletzt": "2026-12-19T18:17:00.000Z"
  }],
  "tage": [{ "tag": "2026-12-07", "lesen": 0, "schreiben": 0, "rechnen": 0 }],
  "level": [],
  "verlauf": []
}
```

- `ohneFehler`: Anteil der Aufgaben ohne Fehler in den letzten 10 Level des Bereichs; `vorher` dasselbe für die 10 davor (erst ab 3 Level), `trend` ist `hoch`/`runter` ab 5 Prozentpunkten Unterschied, sonst `gleich`. `tage` sind die letzten 14 Tage, `level` die besten Ergebnisse je Stufe, `verlauf` die letzten 30 Level.

## Speicher (Issue #12)

- Mit `DATABASE_URL` speichert der Server in PostgreSQL (`server/speicher/postgres.js`), sonst in einer JSON-Datei (`server/speicher/datei.js`, für die Entwicklung). Beide haben dieselbe Schnittstelle, die Tests laufen gegen beide.
- Jede Meldung steht einzeln in `level_meldung`, Schlüssel ist (Konto, Id). Meldung eintragen, bestes Ergebnis in `level_ergebnis` und Münzen in `spielstand` passieren in einer Transaktion: Kommt dieselbe Id doppelt, auch gleichzeitig, zählt sie genau einmal.
- Ist die Datenbank weg, antwortet `PUT /api/level/…` mit einem Fehler 5xx. Das Spiel behält die Meldung dann in der Warteschlange und sendet sie später.

## GET /api/gesund

`200 { "ok": true }`, wenn der Server läuft und die Datenbank antwortet; sonst `503`. Wird von Kubernetes (Liveness und Readiness) und der externen Prüfung genutzt.
