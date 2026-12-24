// Was der Server über Welten und Dungeons weiß, aus denselben Inhalten wie das Spiel.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { aufgabenProLevel as anzahlFuer } from '../src/aufgaben/anzahl.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const lade = (pfad) => JSON.parse(readFileSync(join(REPO, pfad), 'utf8'));

const welt1 = lade('content/welten/welt-1.json');
const welt2 = lade('content/welten/welt-2.json'); // Pilzwald (Issue #33)
const schreiben = lade('content/aufgaben/schreiben.json');
const rechnen = lade('content/aufgaben/rechnen.json');
const kiosk = lade('content/kiosk.json');

// Kiosk-Artikel nach Id (Issue #23); den Preis kennt nur der Server, nie das Tablet
export const KIOSK = new Map(kiosk.artikel.map((a) => [a.id, a]));

// Geschenk-Id -> Artikel-Id (Issue #82), aus winter.geschenk der Welten. Das Tablet schickt nur die
// Geschenk-Id, nie den Artikel: So kann es nichts anderes ohne Münzen ins Inventar holen.
export const GESCHENKE = new Map([welt1, welt2]
  .map((w) => w.winter?.geschenk)
  .filter(Boolean)
  .map((g) => [g.id, g.artikel]));


// welt-id -> Set der Dungeons, die es dort gibt
export const WELTEN = new Map([
  ...[welt1, welt2].map((w) => [w.id, new Set(w.orte.filter((o) => o.lernbereich).map((o) => o.lernbereich))]),
]);

// Aufgaben pro Level je Dungeon, mit derselben Regel wie das Spiel (src/aufgaben/anzahl.js)
export function aufgabenProLevel(dungeon) {
  return anzahlFuer(dungeon, { schreiben, rechnen });
}
