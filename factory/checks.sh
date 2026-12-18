#!/usr/bin/env bash
# Checks der Factory-Pipeline: dieselben Prüfungen wie .github/workflows/ci.yml.
# Läuft im Checks-Image (factory/Dockerfile, Ziel checks) im Klon des Run-Branches.
set -euo pipefail

echo '== npm ci'
npm ci

echo '== npm test (Aufgaben und Wegsuche prüfen)'
npm test

echo '== Karte neu erzeugen und vergleichen'
python3 tools/karte/erzeuge-karte.py
git diff --exit-code content/welten/welt-1-karte.json

echo '== npm run build'
npm run build

echo '== alle Checks bestanden'
