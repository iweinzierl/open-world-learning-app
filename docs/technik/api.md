# API

Erste Fassung aus Issue #5, umgesetzt in Issue #11 (`server/`). Alle Pfade liegen unter `https://learning.dev4fun.cloud/api`, Antworten sind JSON. Außer `anmelden` und `gesund` verlangen alle Endpunkte das Cookie `sitzung`; ohne gültige Sitzung kommt `401`.

**Stand #11:** Anmelden und Abmelden kommen mit #13. Bis dahin gibt es ein Testkonto ohne Passwort, aber nur, wenn der Server mit `BLUMENTAL_OHNE_LOGIN=1` läuft. Sonst antworten alle Endpunkte außer `gesund` mit `401`.

| Methode und Pfad | Zweck |
| --- | --- |
| `POST /api/anmelden` | Name und Passwort prüfen, Sitzung anlegen, Cookie setzen |
| `POST /api/abmelden` | Sitzung löschen, Cookie entfernen |
| `GET /api/ich` | Angemeldetes Konto |
| `GET /api/spielstand` | Münzen, Ergebnisse je Level, Inventar |
| `PUT /api/level/:welt/:dungeon/:sterne` | Ergebnis eines gespielten Levels speichern |
| `GET /api/gesund` | Health-Check (prüft auch die Datenbank) |

## POST /api/anmelden

```http
POST /api/anmelden
Content-Type: application/json

{ "name": "lia", "passwort": "…", "geraet": "Tablet Kinderzimmer" }
```

Antwort `200`, setzt `Set-Cookie: sitzung=…; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000`:

```json
{ "id": 1, "name": "Lia", "rolle": "kind" }
```

Falscher Name oder falsches Passwort: `401 { "fehler": "anmeldung" }`, ohne zu verraten, welches von beiden falsch war. Zu viele Versuche: `429`.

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
  "inventar": []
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
- `aufgaben`: muss zur Zahl der Aufgaben pro Level passen (5).
- `ersterVersuch`, `mitHinweis`: ganze Zahlen ab 0, zusammen höchstens `aufgaben`.
- Weitere Felder sind nicht erlaubt, insbesondere keine Münzen.

Münzregel (Issue #9, `src/spielstand/muenzen.js`): 1 Münze je gelöste Aufgabe, auch mit Hinweis, dazu 1 Münze Bonus je Stern, also 6 bis 8 Münzen pro Level. Münzen gibt es nur für fertige Level und bei jeder Wiederholung, abgezogen wird nie etwas. Der Server nutzt dieselbe Datei wie das Spiel.

Ungültige Werte (unbekannte Welt oder unbekannter Dungeon, Sterne außerhalb 1 bis 3, falsche Zahl der Aufgaben, unbekannte Felder): `400 { "fehler": "ungueltig", "meldung": "…" }`.

## Spiel und Server

- Beim Start fragt das Spiel `GET /api/ich`. Antwortet der Server mit JSON, nutzt es den Server (`src/spielstand/server.js`), sonst nur den Speicher im Browser.
- Bei „Geschafft!“ zählt das Spiel die Münzen sofort hoch und legt die Meldung in eine Warteschlange im Browser (`lernspiel-warteschlange`). Die Warteschlange wird sofort, beim nächsten Start, bei `online` und jede Minute gesendet.
- Die Antwort des Servers ist der gültige Stand. Eine Kopie liegt im Browser unter `lernspiel-spielstand-server`.

## Speicher (Issue #12)

- Mit `DATABASE_URL` speichert der Server in PostgreSQL (`server/speicher/postgres.js`), sonst in einer JSON-Datei (`server/speicher/datei.js`, für die Entwicklung). Beide haben dieselbe Schnittstelle, die Tests laufen gegen beide.
- Jede Meldung steht einzeln in `level_meldung`, Schlüssel ist (Konto, Id). Meldung eintragen, bestes Ergebnis in `level_ergebnis` und Münzen in `spielstand` passieren in einer Transaktion: Kommt dieselbe Id doppelt, auch gleichzeitig, zählt sie genau einmal.
- Ist die Datenbank weg, antwortet `PUT /api/level/…` mit einem Fehler 5xx. Das Spiel behält die Meldung dann in der Warteschlange und sendet sie später.

## GET /api/gesund

`200 { "ok": true }`, wenn der Server läuft und die Datenbank antwortet; sonst `503`. Wird von Kubernetes (Liveness und Readiness) und der externen Prüfung genutzt.
