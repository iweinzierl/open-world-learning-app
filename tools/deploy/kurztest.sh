#!/bin/sh
# Kurztest gegen einen laufenden Server (Issue #14): Spiel, Gesundheit, Anmelden, Level melden, Abmelden.
#   sh tools/deploy/kurztest.sh http://localhost:3000 Lia geheim1
#   sh tools/deploy/kurztest.sh https://learning.die-weinzierls.com Test <passwort>   (zählt 6 Münzen dazu)
# Das Konto muss es schon geben (npm run konto -- anlegen …).
set -eu
BASIS="${1:?Aufruf: kurztest.sh <adresse> <name> <passwort>}"
NAME="${2:?Name fehlt}"
PASSWORT="${3:?Passwort fehlt}"
KEKSE=$(mktemp)
trap 'rm -f "$KEKSE"' EXIT
fehler() { echo "FEHLER: $*" >&2; exit 1; }
pruefe() { echo "ok: $*"; }

curl -fsS "$BASIS/" | grep -q '<title>Blumental</title>' || fehler "Spielseite fehlt"
pruefe "Spielseite"
[ "$(curl -fsS "$BASIS/api/gesund")" = '{"ok":true}' ] || fehler "/api/gesund"
pruefe "Gesundheit mit Datenbank"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASIS/api/ich")" = 401 ] || fehler "ohne Anmeldung kein 401"
pruefe "ohne Anmeldung 401"

KOERPER=$(printf '{"name":"%s","passwort":"%s","geraet":"Kurztest"}' "$NAME" "$PASSWORT")
curl -fsS -c "$KEKSE" -H 'content-type: application/json' -d "$KOERPER" "$BASIS/api/anmelden" | grep -q '"rolle"' || fehler "Anmelden"
grep -q 'sitzung' "$KEKSE" || fehler "kein Cookie"
case "$BASIS" in https://*) grep -q 'TRUE.*sitzung' "$KEKSE" || fehler "Cookie ohne Secure unter https";; esac
pruefe "Anmelden"

VORHER=$(curl -fsS -b "$KEKSE" "$BASIS/api/spielstand" | sed 's/^{"muenzen":\([0-9]*\).*/\1/')
ID="kurztest-$(date +%s)-$$"
curl -fsS -b "$KEKSE" -X PUT -H 'content-type: application/json' \
  -d "{\"id\":\"$ID\",\"aufgaben\":5,\"ersterVersuch\":5,\"mitHinweis\":0}" "$BASIS/api/level/welt-1/rechnen/1" >/dev/null || fehler "Level melden"
NACHHER=$(curl -fsS -b "$KEKSE" "$BASIS/api/spielstand" | sed 's/^{"muenzen":\([0-9]*\).*/\1/')
[ "$NACHHER" -eq $((VORHER + 6)) ] || fehler "Münzen: vorher $VORHER, nachher $NACHHER"
pruefe "Level gemeldet, Münzen $VORHER -> $NACHHER"

curl -fsS -b "$KEKSE" -X POST "$BASIS/api/abmelden" >/dev/null || fehler "Abmelden"
[ "$(curl -s -o /dev/null -w '%{http_code}' -b "$KEKSE" "$BASIS/api/ich")" = 401 ] || fehler "nach Abmelden kein 401"
pruefe "Abmelden"
echo "Kurztest bestanden."
