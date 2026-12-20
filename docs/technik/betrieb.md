# Betrieb

Ablauf vom Pull Request bis zum laufenden Spiel auf **learning.die-weinzierls.com**. Erste Fassung aus Issue #5, umgesetzt in Issue #14 (`Dockerfile`, `deploy/`, `.github/workflows/deploy.yml`).

## Vom Pull Request zum Rollout

1. **Pull Request:** GitHub Actions prüft Aufgaben, Karte, Server (mit PostgreSQL) und Build. Dazu baut sie das Docker-Image und testet es wie im Cluster: als Nicht-root, schreibgeschützt, ohne Capabilities (`.github/workflows/ci.yml`, Kurztest `tools/deploy/kurztest.sh`).
2. **Merge auf `main`:** `.github/workflows/deploy.yml` baut das Image und schiebt es nach `ghcr.io/iweinzierl/open-world-learning-app`, mit den ersten 12 Zeichen des Commits als Tag und zusätzlich `latest`.
3. Derselbe Workflow setzt das Tag in `deploy/kustomization.yaml` und führt `kubectl apply -k deploy/` aus. Kubernetes startet den neuen Pod und nimmt den alten erst weg, wenn der neue auf `/api/gesund` antwortet. Wird er in 3 Minuten nicht bereit, rollt der Workflow zurück und wird rot.
4. Fehlt das Secret `KUBECONFIG`, baut der Workflow nur das Image und rollt nichts aus.

Hinweis: Das Repo nutzt SHA-256-Objekt-IDs. `actions/checkout` scheitert daran, deshalb holen die Workflows den Code mit `git clone`.

## Kubernetes-Objekte (Namespace `blumental`)

| Objekt | Datei | Zweck |
| --- | --- | --- |
| `Deployment blumental` | `deploy/deployment.yaml` | 1 Pod als Nicht-root, schreibgeschützt, ohne Capabilities. Readiness auf `/api/gesund` (mit Datenbank), Liveness nur per TCP, damit ein kurzer Datenbank-Ausfall keine Neustart-Schleife auslöst. 96 MiB angefordert, höchstens 256 MiB |
| `Service blumental` | `deploy/service.yaml` | Port 80 zum Pod (3000) |
| `Ingress blumental` | `deploy/ingress.yaml` | Host `learning.die-weinzierls.com`, TLS über cert-manager (`ClusterIssuer letsencrypt-prod`) |
| `Middleware https`, `sicherheit` | `deploy/ingress.yaml` | Traefik: http auf https umleiten, HSTS und weitere Sicherheits-Header |
| `Service postgres-host` + `EndpointSlice` | `deploy/einmalig/postgres-host.yaml` | Fester Name für PostgreSQL auf dem Host. Die IP steht nicht im Repo |
| `ServiceAccount deployer` + `Role` | `deploy/einmalig/deployer.yaml` | Zugang für GitHub Actions, nur im Namespace `blumental` |
| `Secret blumental` | von Hand | `DATABASE_URL` |
| `Secret ghcr` | von Hand | Zugang zu ghcr.io zum Laden des Images (Token nur mit `read:packages`) |

Was unter `deploy/einmalig/` liegt, richtest du einmal von Hand ein. Der Workflow fasst es nicht an.

## Einmalige Einrichtung auf dem VPS

Alle Befehle auf dem VPS, im geklonten Repo.

**1. DNS:** `learning.die-weinzierls.com` als A-Eintrag (und AAAA, falls vorhanden) auf die IP des VPS.

**2. cert-manager** installieren, falls noch nicht da, und einen `ClusterIssuer` mit dem Namen `letsencrypt-prod` anlegen (HTTP-01 über Traefik). Heißt deiner anders, die Annotation in `deploy/ingress.yaml` anpassen.

**3. Namespace und echte IPs:**

```sh
kubectl apply -f deploy/einmalig/namespace.yaml
# Nur beim Traefik, das k3s mitbringt: echte IP der Tablets durchreichen (für den Raten-Schutz).
# Ist Traefik per eigenem Helm-Chart mit externalTrafficPolicy: Local installiert, entfällt das.
kubectl apply -f deploy/einmalig/traefik-echte-ip.yaml
```

**4. PostgreSQL:**

```sql
-- als Benutzer postgres
CREATE ROLE blumental LOGIN PASSWORD '<langes Zufallspasswort>';
CREATE DATABASE blumental OWNER blumental;
```

Die Rolle braucht keine Superuser-Rechte. Die Tabellen legt der Server beim Start selbst an: Er spielt die Dateien aus `server/migrationen/` ein, die noch fehlen, und merkt sich das in der Tabelle `schema_migration`. Eine Sperre in der Datenbank sorgt dafür, dass zwei Pods nicht gleichzeitig migrieren. Ist die Datenbank beim Start nicht erreichbar, beendet sich der Server, und Kubernetes startet ihn neu.

`postgresql.conf`: `listen_addresses` auf `localhost` und die interne IP des VPS, die Pods erreichen (bei k3s meist die IP der Node-Schnittstelle, `kubectl get nodes -o wide` zeigt sie als INTERNAL-IP).

`pg_hba.conf`: nur das Pod-Netz von k3s zulassen:

```text
host  blumental  blumental  10.42.0.0/16  scram-sha-256
```

Firewall: den Port von PostgreSQL (Standard 5432) von außen sperren, z. B. `sudo ufw deny 5432/tcp`. Prüfen von einem anderen Rechner: `nc -zv learning.die-weinzierls.com 5432` muss scheitern.

**5. Verbindung vom Cluster zur Datenbank** (IP und Port von PostgreSQL auf dem Host statt `10.0.0.5` und `5432`):

```sh
sed -e 's/HOST_IP/10.0.0.5/' -e 's/HOST_PORT/5432/' deploy/einmalig/postgres-host.yaml | kubectl apply -f -
kubectl -n blumental create secret generic blumental \
  --from-literal=DATABASE_URL='postgres://blumental:<passwort>@postgres-host:5432/blumental'
```

**5b. Zugang zu ghcr.io für den Cluster:** Auf dem VPS scheitern anonyme Pulls von ghcr.io mit `403` (auch bei öffentlichen Images), deshalb lädt der Pod das Image mit Zugangsdaten. Auf GitHub einen Token (classic) nur mit `read:packages` anlegen, dann:

```sh
kubectl -n blumental create secret docker-registry ghcr \
  --docker-server=ghcr.io --docker-username=iweinzierl --docker-password='<token>'
```

**6. Zugang für GitHub Actions:** Die k3s-API (Port 6443) muss aus dem Internet erreichbar sein. Der Zugang darf nur im Namespace `blumental` etwas ändern.

```sh
kubectl apply -f deploy/einmalig/deployer.yaml
sh deploy/einmalig/erzeuge-kubeconfig.sh https://<öffentliche-adresse-des-vps>:6443 > kubeconfig-deployer
```

Den Inhalt von `kubeconfig-deployer` im Repo unter *Settings → Secrets and variables → Actions* als `KUBECONFIG` hinterlegen und die Datei löschen. Bei k3s muss die Adresse im Zertifikat der API stehen. Wenn nicht, k3s mit `--tls-san <adresse>` starten (in `/etc/rancher/k3s/config.yaml`: `tls-san: [<adresse>]`).

**7. Erster Rollout:** Im Repo unter *Actions → Ausrollen → Run workflow* starten oder auf den nächsten Merge warten. Danach das Paket auf GitHub öffentlich stellen: *Packages → open-world-learning-app → Package settings → Change visibility → Public*. GitHub legt neue Pakete privat an, und ohne Zugangsdaten kann k3s ein privates Image nicht laden. Danach den Rollout noch einmal starten.

**8. Prüfen:**

```sh
kubectl -n blumental get pods,ingress,certificate
sh tools/deploy/kurztest.sh https://learning.die-weinzierls.com <name> <passwort>   # zählt 6 Münzen dazu
```

## Zurückrollen und nachsehen

```sh
kubectl -n blumental rollout undo deployment/blumental      # vorige Fassung
kubectl -n blumental rollout history deployment/blumental
kubectl -n blumental logs deploy/blumental --tail=100
kubectl -n blumental describe pod -l app=blumental            # z. B. wenn die Readiness-Probe scheitert
```

Spielstand von Hand ansehen:

```sh
psql -U blumental -h localhost blumental -c 'SELECT k.name, s.muenzen FROM konto k JOIN spielstand s ON s.konto_id = k.id'
psql -U blumental -h localhost blumental -c 'SELECT * FROM level_meldung ORDER BY gemeldet_am DESC LIMIT 10'
```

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
| `node server/konto.js verbinde Mama Lia` | Eltern-Konto mit einem Kind verbinden (Issue #30), dann sieht Mama Lias Fortschritt auf `/eltern.html` |

Ein Eltern-Konto legt `anlegen Mama --rolle eltern` an. Es meldet sich auf der Eltern-Seite mit eigenem Cookie (`eltern-sitzung`) an, das Tablet bleibt dabei als Kind angemeldet.

Ein Tablet bleibt 1 Jahr angemeldet, jede Nutzung verlängert das. Abmelden lässt es sich auch auf der Elternseite (`/eltern.html`).

Hinter dem Ingress ist `BLUMENTAL_HINTER_PROXY=1` gesetzt (`deploy/deployment.yaml`). Dann sieht der Raten-Schutz (10 Anmeldeversuche pro Minute) die IP aus `X-Forwarded-For`, und das Cookie bekommt das Secure-Flag.

## Backup

**Vorerst gibt es kein Backup** (Entscheidung vom 18.12.2026). Bis Issue #15 umgesetzt ist, gehen Spielstände bei einem Defekt des VPS oder der Datenbank verloren. Später geplant: nächtliches `pg_dump` per Cron auf dem Host, verschlüsselt auf einen Speicher außerhalb des VPS, und die Wiederherstellung einmal ausprobieren.

## Monitoring

- Kubernetes nimmt den Pod aus dem Verkehr, wenn `/api/gesund` nicht antwortet (z. B. Datenbank weg), und startet ihn neu, wenn der Port nicht mehr antwortet.

### Prüfung von außen (Issue #16)

Der Workflow `.github/workflows/pruefung.yml` läuft alle 360 Minuten auf GitHub, also außerhalb des VPS (Skript: `tools/pruefung/lauf.mjs`). Er prüft:

- `https://learning.die-weinzierls.com/api/gesund` antwortet innerhalb von 10 Sekunden mit `{"ok":true}` (Server, Pod und Datenbank),
- die Spielseite `/` liefert 200 und enthält „Blumental“,
- das Zertifikat ist noch mindestens 14 Tage gültig.

Was dann passiert:

| Lage | Folge |
|---|---|
| Ein Lauf schlägt fehl | Lauf im Actions-Tab rot, sonst nichts (ein Aussetzer löst keinen Alarm aus) |
| Zwei Läufe hintereinander schlagen fehl | Issue „Blumental nicht erreichbar“ mit Label `ausfall`, dem Repo-Besitzer zugewiesen. GitHub schickt dazu eine Mail bzw. Push-Nachricht |
| Weiter nicht erreichbar | Kein weiteres Issue, solange eins mit `ausfall` offen ist |
| Wieder erreichbar | Kommentar mit der Dauer des Ausfalls, Issue wird geschlossen |
| Zertifikat < 14 Tage gültig | Einmal ein Issue mit Label `zertifikat`; nach der Erneuerung schließt die Prüfung es |

„Zweimal hintereinander“ liest die Prüfung am Ergebnis des vorigen Laufs ab, sie braucht keinen eigenen Speicher. Damit die Nachricht ankommt, muss in den GitHub-Einstellungen unter Notifications „Assigned“ bzw. „Participating“ für E-Mail oder die Mobile-App eingeschaltet sein.

Von Hand starten: Actions → „Prüfung der Erreichbarkeit“ → Run workflow. Im Feld `adresse` lässt sich zum Testen eine andere Adresse eintragen (z. B. `https://gibt-es-nicht.die-weinzierls.com`). Zwei Testläufe dagegen öffnen ein Issue, ein Lauf ohne Adresse schließt es wieder.

Grenzen: GitHub startet geplante Läufe nicht auf die Minute, unter Last auch 10–20 Minuten später. In öffentlichen Repos schaltet GitHub geplante Workflows nach 60 Tagen ohne Commit ab (mit Mail vorher); dann unter Actions wieder einschalten. Ob das Internet zu Hause geht, sieht eine Prüfung von außen nicht.

### Logs

`kubectl -n blumental logs deploy/blumental`. Der Server schreibt keine Passwörter, Tokens oder Cookies ins Log.
