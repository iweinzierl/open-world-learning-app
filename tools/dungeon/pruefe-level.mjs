#!/usr/bin/env node
// Prüft den Ablauf eines Levels in der Rechen-Mühle (Issue #7).
// Aufruf im Repo-Ordner:  node tools/dungeon/pruefe-level.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { Level } from '../../src/dungeon/level.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lade = (datei) => JSON.parse(readFileSync(join(REPO, 'content/aufgaben', datei), 'utf8'));
const daten = {
  woerter: lade('woerter.json'), saetze: lade('saetze.json'),
  schreiben: lade('schreiben.json'), rechnen: lade('rechnen.json'),
};

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const DURCHLAEUFE = 500;

for (const sterne of [1, 2, 3]) {
  for (let lauf = 0; lauf < DURCHLAEUFE; lauf++) {
    const aufgaben = erzeugeLevel('rechnen', sterne, daten);
    const level = new Level('rechnen', sterne, aufgaben);
    const name = `${sterne} Sterne, Lauf ${lauf + 1}`;
    pruefe(level.anzahl === 5, `${name}: ${level.anzahl} statt 5 Aufgaben`);
    let erwartetErsterVersuch = 0;
    for (let i = 0; i < level.anzahl; i++) {
      const a = level.aufgabe;
      pruefe(a === aufgaben[i], `${name}: falsche Reihenfolge`);
      pruefe(a.antworten.length === 3 && new Set(a.antworten).size === 3, `${name}: ${a.text} braucht 3 verschiedene Antworten`);
      pruefe(a.antworten.filter((z) => z === a.ergebnis).length === 1, `${name}: ${a.text} hat nicht genau eine richtige Antwort`);
      // Mal ohne Fehler, mal mit einem oder zwei Fehlern
      const falsche = a.antworten.map((_, k) => k).filter((k) => k !== a.richtig).slice(0, (lauf + i) % 3);
      for (const k of falsche) {
        pruefe(level.antworte(k) === 'falsch', `${name}: falsche Antwort nicht erkannt`);
        pruefe(level.antworte(k) === 'schon-gewaehlt', `${name}: graue Antwort ließ sich noch einmal wählen`);
        pruefe(level.aufgabe === a, `${name}: nach Fehler ging es weiter`);
      }
      if (falsche.length === 0) erwartetErsterVersuch++;
      const antwort = level.antworte(a.richtig);
      pruefe(antwort === (i === level.anzahl - 1 ? 'fertig' : 'richtig'), `${name}: Antwort ${antwort} bei Aufgabe ${i + 1}`);
    }
    const e = level.ergebnis;
    pruefe(e && e.sterne === sterne && e.aufgaben === 5 && e.dungeon === 'rechnen', `${name}: Ergebnis falsch`);
    pruefe(e && e.ersterVersuch === erwartetErsterVersuch, `${name}: ersterVersuch ${e?.ersterVersuch}, erwartet ${erwartetErsterVersuch}`);
    pruefe(level.aufgabe === null, `${name}: nach dem Ende gibt es noch eine Aufgabe`);
  }
}

let wirft = false;
try { new Level('rechnen', 1, []); } catch { wirft = true; }
pruefe(wirft, 'Leeres Level sollte abgelehnt werden');

if (fehler.length) {
  console.error(`${fehler.length} Fehler:`);
  for (const f of fehler.slice(0, 30)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Level-Ablauf: ${3 * DURCHLAEUFE} Level der Rechen-Mühle durchgespielt, alles in Ordnung.`);
