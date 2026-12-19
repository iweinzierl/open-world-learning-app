# Betrieb

Ablauf vom Pull Request bis zum laufenden Spiel auf **learning.dev4fun.cloud**. Erste Fassung aus Issue #5; die Dateien unter `deploy/` entstehen in Issue #14.

## Vom Pull Request zum Rollout

1. Pull Request: GitHub Actions prüft Aufgaben, Karte und Build (`.github/workflows/ci.yml`, gibt es schon).
2. Merge auf `main`: ein zweiter Workflow baut das Docker-Image und schiebt es nach `ghcr.io/iweinzierl/open-world-learning-app` mit dem Commit als Tag.
3. Derselbe Workflow setzt das neue Tag mit Kustomize und führt `kubectl apply -k deploy/` gegen den k3s-Cluster aus. Kubernetes tauscht den Pod erst aus, wenn der neue `/api/gesund` meldet.
4. Zurückrollen: `kubectl rollout undo deployment/blumental -n blumental`.

Hinweis: Das Repo nutzt SHA-256-Objekt-IDs. `actions/checkout` scheitert daran, deshalb holen die Workflows den Code mit `git clone`.

## Kubernetes-Objekte (Namespace `blumental`)

| Objekt | Zweck |
| --- | --- |
| `Deployment blumental` | 1 Pod, Image aus ghcr.io, Proben auf `/api/gesund`, läuft als Nicht-root mit schreibgeschütztem Dateisystem |
| `Service blumental` | Port 80 zum Pod (3000) |
| `Ingress blumental` | Host `learning.dev4fun.cloud`, TLS über cert-manager |
| `Service postgres-host` + `EndpointSlice` | Fester Name für PostgreSQL auf dem Host (interne Host-IP, Port 5432) |
| `Secret blumental` | `DATABASE_URL` (von Hand angelegt, nicht im Repo) |
| `Secret ghcr` | Nur falls das Image privat bleibt: Zugang zu ghcr.io |

## Einmalige Einrichtung auf dem VPS

**DNS:** `learning.dev4fun.cloud` als A-Eintrag (und AAAA, falls vorhanden) auf die IP des VPS.

**cert-manager** installieren (falls noch nicht vorhanden) und einen `ClusterIssuer` für Let's Encrypt anlegen.

**PostgreSQL:**

```sql
-- als Benutzer postgres
CREATE ROLE blumental LOGIN PASSWORD '<langes Zufallspasswort>';
CREATE DATABASE blumental OWNER blumental;
```

Die Rolle braucht keine Superuser-Rechte. Die Tabellen legt der Server beim Start selbst an: Er spielt die Dateien aus `server/migrationen/` ein, die noch fehlen, und merkt sich das in der Tabelle `schema_migration`. Eine Sperre in der Datenbank sorgt dafür, dass zwei Pods nicht gleichzeitig migrieren. Ist die Datenbank beim Start nicht erreichbar, beendet sich der Server, und Kubernetes startet ihn neu.

Spielstand von Hand ansehen:

```sh
psql -U blumental -h localhost blumental -c 'SELECT k.name, s.muenzen FROM konto k JOIN spielstand s ON s.konto_id = k.id'
psql -U blumental -h localhost blumental -c 'SELECT * FROM level_meldung ORDER BY gemeldet_am DESC LIMIT 10'
```

`postgresql.conf`: `listen_addresses` auf `localhost` und die interne IP, die Pods erreichen (bei k3s meist die IP der Node-Schnittstelle).

`pg_hba.conf`: nur das Pod-Netz von k3s zulassen:

```text
host  blumental  blumental  10.42.0.0/16  scram-sha-256
```

Firewall: Port 5432 von außen sperren.

**Secret** anlegen:

```sh
kubectl create namespace blumental
kubectl -n blumental create secret generic blumental \
  --from-literal=DATABASE_URL='postgres://blumental:<passwort>@postgres-host:5432/blumental'
```

**GitHub:** Kubeconfig eines Service-Accounts mit Rechten nur im Namespace `blumental` als Repository-Secret `KUBECONFIG` hinterlegen.

## Konten anlegen

Es gibt keine Registrierung im Spiel. Konten legt ein kleines Kommando im Container an (Issue #13):

```sh
kubectl -n blumental exec -it deploy/blumental -- node server/konto.js anlegen Lia --rolle kind
```

Das Passwort wird abgefragt (ohne Anzeige, mindestens 4 Zeichen) und nur als Argon2id-Hash gespeichert. Weitere Befehle:

| Befehl | Zweck |
| --- | --- |
| `node server/konto.js liste` | Konten und Zahl der angemeldeten Geräte |
| `node server/konto.js passwort Lia` | Neues Passwort; meldet alle Geräte des Kontos ab |
| `node server/konto.js abmelden Lia` | Alle Geräte des Kontos abmelden, z. B. wenn ein Tablet verloren ging |

Ein Tablet bleibt 1 Jahr angemeldet, jede Nutzung verlängert das. Abmelden lässt es sich auch auf der Elternseite (`/eltern.html`).

Hinter dem Ingress muss `BLUMENTAL_HINTER_PROXY=1` gesetzt sein. Dann sieht der Raten-Schutz (10 Anmeldeversuche pro Minute) die echte IP, und das Cookie bekommt das Secure-Flag (#14).

## Backup

**Vorerst gibt es kein Backup** (Entscheidung vom 18.12.2026). Bis Issue #15 umgesetzt ist, gehen Spielstände bei einem Defekt des VPS oder der Datenbank verloren. Später geplant: nächtliches `pg_dump` per Cron auf dem Host, verschlüsselt auf einen Speicher außerhalb des VPS, und die Wiederherstellung einmal ausprobieren.

## Monitoring

- Kubernetes startet den Pod neu, wenn `/api/gesund` nicht antwortet.
- Eine externe Prüfung (Issue #16) ruft alle 5 Minuten `https://learning.dev4fun.cloud/api/gesund` auf und meldet Ausfälle.
- Logs: `kubectl -n blumental logs deploy/blumental`. Der Server schreibt keine Passwörter, Tokens oder Cookies ins Log.
