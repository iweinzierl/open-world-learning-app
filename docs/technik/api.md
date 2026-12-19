# API

Erste Fassung aus Issue #5. Alle Pfade liegen unter `https://learning.dev4fun.cloud/api`, Antworten sind JSON. Außer `anmelden` und `gesund` verlangen alle Endpunkte das Cookie `sitzung`; ohne gültige Sitzung kommt `401`.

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
    { "welt": "welt-1", "dungeon": "rechnen", "sterne": 1, "besteRichtige": 5, "aufgaben": 5, "anzahlGespielt": 3 },
    { "welt": "welt-1", "dungeon": "lesen", "sterne": 2, "besteRichtige": 4, "aufgaben": 5, "anzahlGespielt": 1 }
  ],
  "inventar": []
}
```

## PUT /api/level/:welt/:dungeon/:sterne

Das Spiel meldet, wie viele Aufgaben richtig waren. Der Server prüft die Werte, berechnet die Münzen und speichert das beste Ergebnis.

```http
PUT /api/level/welt-1/rechnen/2
Content-Type: application/json

{ "richtige": 5, "aufgaben": 5 }
```

```json
{ "muenzenNeu": 6, "muenzen": 48, "besteRichtige": 5, "geloest": true }
```

Münzregel (Issue #9, `src/spielstand/muenzen.js`): 1 Münze je gelöste Aufgabe, auch mit Hinweis, dazu 1 Münze Bonus je Stern, also 6 bis 8 Münzen pro Level. Münzen gibt es nur für fertige Level und bei jeder Wiederholung, abgezogen wird nie etwas. Der Server nutzt dieselbe Regel.

Ungültige Werte (unbekannte Welt oder unbekannter Dungeon, mehr Richtige als Aufgaben): `400`.

## GET /api/gesund

`200 { "ok": true }`, wenn der Server läuft und die Datenbank antwortet; sonst `503`. Wird von Kubernetes (Liveness und Readiness) und der externen Prüfung genutzt.
