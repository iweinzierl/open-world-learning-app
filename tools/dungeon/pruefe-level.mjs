#!/usr/bin/env node
// Prüft den Ablauf eines Levels in der Rechen-Mühle (Issue #7).
// Aufruf im Repo-Ordner:  node tools/dungeon/pruefe-level.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { Level } from '../../src/dungeon/level.js';
import { zwanzigerfeld, PLAETZE } from '../../src/dungeon/zwanzigerfeld.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lade = (datei) => JSON.parse(readFileSync(join(REPO, 'content/aufgaben', datei), 'utf8'));
const daten = {
  woerter: lade('woerter.json'), saetze: lade('saetze.json'),
  schreiben: lade('schreiben.json'), rechnen: lade('rechnen.json'),
};

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const DURCHLAEUFE = 500;
const feedback = JSON.parse(readFileSync(join(REPO, 'content/feedback.json'), 'utf8'));

for (const sterne of [1, 2, 3]) {
  for (let lauf = 0; lauf < DURCHLAEUFE; lauf++) {
    const aufgaben = erzeugeLevel('rechnen', sterne, daten);
    const level = new Level('rechnen', sterne, aufgaben);
    const name = `${sterne} Sterne, Lauf ${lauf + 1}`;
    pruefe(level.anzahl === 5, `${name}: ${level.anzahl} statt 5 Aufgaben`);
    let erwartetErsterVersuch = 0;
    let erwartetMitHinweis = 0;
    for (let i = 0; i < level.anzahl; i++) {
      const a = level.aufgabe;
      pruefe(a === aufgaben[i], `${name}: falsche Reihenfolge`);
      pruefe(a.antworten.length === 3 && new Set(a.antworten).size === 3, `${name}: ${a.text} braucht 3 verschiedene Antworten`);
      pruefe(a.antworten.filter((z) => z === a.ergebnis).length === 1, `${name}: ${a.text} hat nicht genau eine richtige Antwort`);
      // Mal ohne Fehler, mal mit einem oder zwei Fehlern
      const falsche = a.antworten.map((_, k) => k).filter((k) => k !== a.richtig).slice(0, (lauf + i) % 3);
      for (const [nr, k] of falsche.entries()) {
        const erwartet = nr === 1 ? 'hinweis' : 'falsch';
        pruefe(level.antworte(k) === erwartet, `${name}: ${nr + 1}. Fehler sollte '${erwartet}' liefern`);
        pruefe(level.fehlversuche === nr + 1, `${name}: Fehlversuche falsch gezählt`);
        pruefe(level.antworte(k) === 'schon-gewaehlt', `${name}: graue Antwort ließ sich noch einmal wählen`);
        pruefe(level.aufgabe === a, `${name}: nach Fehler ging es weiter`);
      }
      if (falsche.length === 0) erwartetErsterVersuch++;
      if (falsche.length >= 2) erwartetMitHinweis++;
      // Das Zwanzigerfeld zum Hinweis passt zur Aufgabe
      const feld = zwanzigerfeld(a.a, a.b, a.op);
      const zaehle = (art) => feld.filter((p) => p === art).length;
      const sichtbar = a.op === '+' ? zaehle('erste') + zaehle('zweite') : zaehle('erste');
      pruefe(sichtbar === a.ergebnis, `${name}: Zwanzigerfeld zu ${a.text} zeigt ${sichtbar} statt ${a.ergebnis}`);
      const antwort = level.antworte(a.richtig);
      pruefe(antwort === (i === level.anzahl - 1 ? 'fertig' : 'richtig'), `${name}: Antwort ${antwort} bei Aufgabe ${i + 1}`);
    }
    const e = level.ergebnis;
    pruefe(e && e.sterne === sterne && e.aufgaben === 5 && e.dungeon === 'rechnen', `${name}: Ergebnis falsch`);
    pruefe(e && e.ersterVersuch === erwartetErsterVersuch, `${name}: ersterVersuch ${e?.ersterVersuch}, erwartet ${erwartetErsterVersuch}`);
    pruefe(e && e.mitHinweis === erwartetMitHinweis, `${name}: mitHinweis ${e?.mitHinweis}, erwartet ${erwartetMitHinweis}`);
    pruefe(level.aufgabe === null, `${name}: nach dem Ende gibt es noch eine Aufgabe`);
  }
}

// ---------- Zwanzigerfeld für alle Aufgaben bis 20 ----------
let felder = 0;
for (let a = 0; a <= 20; a++) {
  for (let b = 0; b <= 20; b++) {
    if (a + b <= 20) {
      const f = zwanzigerfeld(a, b, '+');
      pruefe(f.length === PLAETZE, `${a} + ${b}: ${f.length} Plätze`);
      pruefe(f.filter((p) => p === 'erste').length === a && f.filter((p) => p === 'zweite').length === b, `${a} + ${b}: falsch gefüllt`);
      felder++;
    }
    if (b <= a) {
      const f = zwanzigerfeld(a, b, '-');
      pruefe(f.filter((p) => p === 'erste').length === a - b && f.filter((p) => p === 'weg').length === b, `${a} − ${b}: falsch gefüllt`);
      felder++;
    }
  }
}
let zuGross = false;
try { zwanzigerfeld(15, 6, '+'); } catch { zuGross = true; }
pruefe(zuGross, '15 + 6 sollte nicht ins Zwanzigerfeld passen');

// ---------- Texte ----------
const texte = [...feedback.lob, ...feedback.erster_fehler, feedback.hinweis];
pruefe(feedback.lob.length > 0 && feedback.erster_fehler.length > 0 && feedback.hinweis, 'feedback.json: Texte fehlen');
for (const t of texte) pruefe(!/[xy]/i.test(t), `feedback.json: "${t}" enthält X oder Y`);

let wirft = false;
try { new Level('rechnen', 1, []); } catch { wirft = true; }
pruefe(wirft, 'Leeres Level sollte abgelehnt werden');

if (fehler.length) {
  console.error(`${fehler.length} Fehler:`);
  for (const f of fehler.slice(0, 30)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Level-Ablauf: ${3 * DURCHLAEUFE} Level der Rechen-Mühle durchgespielt, ${felder} Zwanzigerfelder und ${texte.length} Texte geprüft, alles in Ordnung.`);
