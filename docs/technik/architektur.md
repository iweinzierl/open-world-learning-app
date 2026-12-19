# Architektur

Stand: Dezember 2026, Ergebnis von Issue #5. Umgesetzt wird sie in Phase 1b (Issues #11 bis #16).

Ein einziger Container mit Node.js liefert das gebaute Spiel aus und stellt die API bereit. Er läuft im k3s-Cluster auf dem VPS und speichert alles in PostgreSQL auf dem Host. Das Spiel ist unter **https://learning.die-weinzierls.com** erreichbar.

```mermaid
flowchart TB
    tablet["Tablet<br/>Browser / Web-App"]
    subgraph vps["VPS"]
        subgraph k3s["k3s-Cluster"]
            ingress["Traefik Ingress<br/>+ cert-manager (Let's Encrypt)"]
            app["Deployment blumental<br/>Node.js 26 + Fastify<br/>Spiel (dist/) + API (/api)"]
            secret[("Secret<br/>DB-Passwort")]
            dbsvc["Service postgres-host<br/>(Endpoint auf Host-IP)"]
        end
        pg[("PostgreSQL 16+<br/>auf dem Host<br/>Datenbank blumental")]
    end
    gh["GitHub Actions<br/>Test, Build, Image"]
    ghcr[("ghcr.io<br/>Container-Image")]
    monitor["Externe Prüfung<br/>der Erreichbarkeit (#16)"]

    tablet -- "HTTPS" --> ingress
    ingress --> app
    secret -.-> app
    app -- "TCP 5432, nur intern" --> dbsvc --> pg
    gh -- "push" --> ghcr
    ghcr -- "pull" --> app
    gh -- "kubectl apply -k deploy/" --> k3s
    monitor -- "GET /api/gesund" --> ingress
```

## Entscheidungen

| Thema | Entscheidung | Begründung |
| --- | --- | --- |
| Backend | Node.js 26 (LTS) mit Fastify 5 | Gleiche Sprache wie das Spiel. `src/aufgaben/aufgaben.js` und die JSON-Inhalte lassen sich auf dem Server wiederverwenden |
| Auslieferung | Ein Container für Spiel und API | Ein Image, ein Deployment, keine CORS-Fragen, Cookies auf derselben Domain |
| Datenbank | PostgreSQL auf dem Host, Rolle und Datenbank `blumental` | Vorgabe der Roadmap; bewährt; `pg_dump` für ein späteres Backup |
| Verbindung Pod zu Host | Service ohne Selector mit Endpoint auf die interne Host-IP | Die Datenbank bleibt außerhalb des Clusters, Pods erreichen sie unter einem festen Namen (`postgres-host`) |
| Absicherung Datenbank | PostgreSQL lauscht nur auf der internen Schnittstelle; `pg_hba.conf` erlaubt nur das Pod-Netz von k3s (Standard `10.42.0.0/16`) mit `scram-sha-256`; Firewall sperrt 5432 nach außen | Die Datenbank ist aus dem Internet nicht erreichbar |
| Login | Benutzername und Passwort, Hash mit Argon2id | Stand der Technik, Roadmap „Passwörter nur gehasht speichern“ |
| Angemeldet bleiben | Zufälliges Token (32 Byte) im Cookie `sitzung` (HttpOnly, Secure, SameSite=Lax), 1 Jahr gültig, bei Nutzung verlängert. In der Datenbank steht nur der SHA-256-Hash | Das Tablet bleibt angemeldet; Abmelden und Sperren einzelner Geräte bleibt möglich |
| Schutz vor Raten | Höchstens 10 Anmeldeversuche pro Minute und IP (`@fastify/rate-limit`) | Kurze Passwörter für ein Kind sind sonst leicht zu erraten |
| Konten | Rollen `kind` und `eltern`, Zuordnung über `eltern_kind` | Elternbereich (#30) und Geschwister ohne Umbau |
| Spielstand | Der Server ist die Wahrheit. Das Spiel schickt nach jedem Level das Ergebnis, der Server berechnet Münzen und bestes Ergebnis | Regeln an einer Stelle; Münzen lassen sich im Browser nicht verändern |
| HTTPS | Traefik (bei k3s dabei) mit cert-manager und Let's Encrypt | Zertifikate erneuern sich selbst |
| Image | Mehrstufiger Docker-Build: Spiel mit Vite bauen, dann schlankes Node-Image mit Server und `dist/`, läuft als Nicht-root | Kleines Image, kein Build-Werkzeug im Betrieb |
| Deployment | Image in ghcr.io, Manifeste mit Kustomize in `deploy/`, Rollout aus GitHub Actions nach dem Merge auf `main` | Nachvollziehbar, keine zusätzlichen Werkzeuge im Cluster |
| Geheimnisse | DB-Passwort als Kubernetes-Secret (das Sitzungs-Token ist zufällig und nur gehasht gespeichert, ein Schlüssel zum Signieren ist nicht nötig); Kubeconfig für den Rollout als GitHub-Secret | Nichts Geheimes im Repo |
| Daten des Kindes | Nur Anmeldename, Passwort-Hash und Spielstand; keine E-Mail, kein Geburtsdatum, keine Analyse-Dienste | Roadmap „nur nötige Daten speichern“ |
| Backup | **Vorerst keins** (Entscheidung vom 18.12.2026). Issue #15 bleibt offen | Risiko bewusst getragen, siehe [Betrieb](betrieb.md#backup) |
| Monitoring | Health-Endpunkt `/api/gesund` für Kubernetes-Proben und eine externe Prüfung (#16) | Risiko „Server nicht erreichbar“ |

## Weiterführend

- [API](api.md)
- [Datenmodell](../../server/migrationen/) (SQL-Migrationen, die der Server beim Start einspielt)
- [Betrieb](betrieb.md): Deployment, Secrets, Datenbank einrichten, Monitoring
