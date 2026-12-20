// Was der Server über Welten und Dungeons weiß, aus denselben Inhalten wie das Spiel.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { aufgabenProLevel as anzahlFuer } from '../src/aufgaben/anzahl.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const lade = (pfad) => JSON.parse(readFileSync(join(REPO, pfad), 'utf8'));

const welt1 = lade('content/welten/welt-1.json');
const schreiben = lade('content/aufgaben/schreiben.json');
const rechnen = lade('content/aufgaben/rechnen.json');


// welt-id -> Set der Dungeons, die es dort gibt
export const WELTEN = new Map([
  [welt1.id, new Set(welt1.orte.filter((o) => o.lernbereich).map((o) => o.lernbereich))],
]);

// Aufgaben pro Level je Dungeon, mit derselben Regel wie das Spiel (src/aufgaben/anzahl.js)
export function aufgabenProLevel(dungeon) {
  return anzahlFuer(dungeon, { schreiben, rechnen });
}
