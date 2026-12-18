# Software-Factory

Issues dieses Repos mit dem Label `factory` setzt die
[Software-Factory](https://github.com/iweinzierl/open-software-factory) unter
https://factory.dev4fun.cloud um: intake → spec → build → checks → review
(Code und Sicherheit) → approve. Alle Agenten laufen auf der
Claude-Code-Runtime der Factory mit einem `claude setup-token`-Token.

| Datei | Inhalt |
| --- | --- |
| `Dockerfile` | Ziel `checks`: Node 24, Python 3, git, für `checks.sh`. Ziel `build-runtime`: die Claude-Code-Runtime der Factory plus Python 3, für den Build-Agenten |
| `checks.sh` | Die Checks der Pipeline, dieselben wie in `.github/workflows/ci.yml` |
| `agents.json` | Die sechs Agenten: Name, Image (`doc` oder `build`), Modell, Werkzeuge, Ressourcen |
| `prompts/<agent>.md` | Der System-Prompt jedes Agenten |
| `pipeline.yaml` | Die Pipeline im Format von `POST /api/v1/pipelines/import` |
| `up.sh` | Baut und pusht die Images, legt Agenten und Pipeline an oder aktualisiert sie |

Die Doku-Stufen (intake, spec, review, approve) nutzen das unveränderte
Runtime-Image `ghcr.io/iweinzierl/factory-claude-code-runtime`; sie lesen
nur. Der Build-Agent hat zusätzlich `Edit`, `Write` und `Bash`.

## Einrichten und aktualisieren

```bash
FACTORY_API_TOKEN=<token> PUSH_IMAGES=1 factory/up.sh
```

Das Script baut `owl-build-claude-code` und `owl-checks` für `linux/amd64`,
getaggt mit dem kurzen Commit, und pusht sie nach `ghcr.io/iweinzierl`
(vorher `docker login ghcr.io`). Ohne `PUSH_IMAGES=1` aktualisiert es nur
Agenten und Pipeline. Vorhandene Agenten werden aktualisiert; eine vorhandene
Pipeline bleibt, nur ihr Checks-Image folgt dem neuen Tag.

Einmalig nötig, außerhalb dieses Repos:

1. Credential `claude-code` in der Factory (Credentials-Seite) mit einem
   `claude setup-token`-Token.
2. Die GitHub App der Factory auf diesem Repo installieren.
3. Das Build-Image im Orchestrator für den Sandbox-Step-Pod freigeben:
   `orchestrator.stepSandboxImages` (Helm) bzw. `STEP_SANDBOX_IMAGES` muss
   genau die Referenz enthalten, die `up.sh` am Ende ausgibt, mit Tag. Jeder
   neue Tag braucht einen neuen Eintrag; sonst scheitert jeder Build mit
   `sandbox:`.
4. Die Step-Pods müssen die privaten Images aus `ghcr.io/iweinzierl` ziehen
   können (Pull-Secret am ServiceAccount `default` im Namespace
   `factory-steps`, wie für die Factory selbst).
5. Label `factory` im Repo anlegen und an ein Issue hängen.

## Bewusste Entscheidungen

- `concurrency: 1`: Mehrere Builds gleichzeitig ändern oft dieselben Szenen.
- `merge_method: merge`, wie die bisherigen Pull Requests.
- 50 USD Monatsbudget; die Kosten sind rechnerisch, abgerechnet wird das Abo.
- Alle Agenten nutzen `claude-opus-5-5`.
- Approve eskaliert an einen Menschen bei Login, Datenbank, Deployment,
  `factory/`, `.github/`, neuen Abhängigkeiten und neuen Grafiken.
