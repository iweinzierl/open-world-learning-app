#!/usr/bin/env node
// Prüft die Zahlenmauern im Biber-Damm (Issue #74): node tools/aufgaben/pruefe-mauern.mjs
// Je Sternestufe 1000 Level: Mauern rechnen richtig, sind lösbar, bleiben im Zahlenraum, Holz passt; dazu der Ablauf im Level.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { erzeugeLevel, hatZehneruebergang } from '../../src/aufgaben/aufgaben.js';
import { aufgabenProLevel } from '../../src/aufgaben/anzahl.js';
import { BEZIEHUNGEN, loesungsweg, rechenweg, mitZehneruebergang } from '../../src/aufgaben/mauern.js';
import { Level } from '../../src/dungeon/level.js';
import { ansage } from '../../src/ui/vorlesen.js';

const lade = (datei) => JSON.parse(readFileSync(new URL(`../../content/${datei}`, import.meta.url)));
const mauern = lade('aufgaben/mauern.json');
const rechnen = lade('aufgaben/rechnen.json');
const vorlesen = lade('vorlesen.json');
const daten = { mauern, rechnen };

const fehler = [];
const pruefe = (ok, text) => { if (!ok && fehler.length < 30) fehler.push(text); };

// Der Server zählt Rechen-Level mit der Regel der Rechen-Mühle; beide müssen gleich viele Aufgaben haben
pruefe(mauern.aufgaben_pro_level === aufgabenProLevel('rechnen', daten), 'aufgaben_pro_level passt nicht zur Rechen-Mühle');

let mitZehner = 0;
for (const sterne of [1, 2, 3]) {
  const regel = mauern.stufen[sterne];
  for (let n = 0; n < 1000; n++) {
    const level = erzeugeLevel('mauer', sterne, daten);
    pruefe(level.length === 5, `${sterne} Sterne: ${level.length} Mauern`);
    pruefe(new Set(level.map((m) => m.werte.join() + m.leer.join())).size === 5, `${sterne} Sterne: Mauer doppelt`);
    for (const m of level) {
      const name = `${sterne}★ ${m.werte.join(',')} leer ${m.leer.join(',')}`;
      for (const [o, l, r] of BEZIEHUNGEN) pruefe(m.werte[o] === m.werte[l] + m.werte[r], `${name}: rechnet falsch`);
      pruefe(m.werte.every((w) => w >= 1 && w <= regel.zahlenraum), `${name}: Zahl außerhalb des Zahlenraums`);
      pruefe(m.werte[5] >= regel.oben_mindestens, `${name}: oberster Stein zu klein`);
      pruefe(m.leer.length === regel.luecken && loesungsweg(m.leer), `${name}: nicht lösbar`);
      pruefe(regel.unten_luecken.includes(m.leer.filter((i) => i < 3).length), `${name}: falsche Zahl Lücken unten`);
      const zehner = mitZehneruebergang(m.werte, m.leer);
      if (zehner) mitZehner++;
      if (regel.zehneruebergang === true) pruefe(zehner, `${name}: kein Zehnerübergang`);
      if (regel.zehneruebergang === false) pruefe(!zehner, `${name}: Zehnerübergang bei 2 Sternen`);
      // Holz: jede gesuchte Zahl so oft, wie sie gebraucht wird, dazu falsche Stücke
      const gesucht = m.leer.map((i) => m.werte[i]).sort((a, b) => a - b);
      const holz = m.holz.slice().sort((a, b) => a - b);
      pruefe(holz.length === gesucht.length + mauern.extra_holz, `${name}: ${holz.length} Holzstücke`);
      const rest = holz.slice();
      for (const g of gesucht) { const i = rest.indexOf(g); pruefe(i >= 0, `${name}: Holz für ${g} fehlt`); if (i >= 0) rest.splice(i, 1); }
      pruefe(rest.every((z) => !gesucht.includes(z) && z >= 1 && z <= regel.zahlenraum), `${name}: falsches Holz passt doch`);
      // Der Hinweis findet immer einen Rechenweg, und er passt ins Zwanzigerfeld
      const weg = rechenweg(m.werte, [0, 1, 2, 3, 4, 5].filter((i) => !m.leer.includes(i)));
      pruefe(weg && m.leer.includes(weg.stein) && weg.a + weg.b <= 20, `${name}: kein Rechenweg`);
    }
  }
}
pruefe(mitZehner > 0, 'Nie ein Zehnerübergang');
assert.equal(hatZehneruebergang(8, 5, '+'), true);

// ---------- Ablauf im Level ----------
const mauer = { dungeon: 'rechnen', sterne: 1, art: 'mauer', werte: [3, 4, 2, 7, 6, 13], leer: [3, 4, 5], holz: [7, 6, 13, 8, 5] };
assert.deepEqual(ansage(mauer, vorlesen), [{ text: vorlesen.rechnen_mauer }]);
const l = new Level('rechnen', 1, [mauer, { ...mauer, leer: [0, 4, 5] }]);
assert.throws(() => l.antworte(0), 'Zahlenmauern gehen nur mit setze');
assert.equal(l.rechenweg.text, '3 + 4 = ?');
assert.equal(l.setze(0, 3), 'schon-gewaehlt', 'voller Stein');
assert.equal(l.setze(5, 12), 'falsch');
assert.equal(l.setze(3, 6), 'hinweis');
assert.equal(l.setze(3, 7), 'stein');
assert.equal(l.setze(3, 7), 'schon-gewaehlt');
assert.equal(l.rechenweg.stein, 4);
assert.equal(l.setze(4, 6), 'stein');
assert.equal(l.setze(5, 13), 'richtig');
assert.deepEqual(l.rechenweg, { stein: 0, a: 4, b: 3, op: '+', text: '4 + ? = 7' }, 'unten: Ergänzung');
assert.equal(l.setze(0, 3), 'stein');
assert.equal(l.setze(4, 6), 'stein');
assert.equal(l.setze(5, 13), 'fertig');
assert.deepEqual(l.ergebnis, { dungeon: 'rechnen', sterne: 1, aufgaben: 2, ersterVersuch: 1, mitHinweis: 1 });

if (fehler.length) {
  console.error(`${fehler.length} Fehler in den Zahlenmauern:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Zahlenmauern: 3000 Level geprüft (${mitZehner} Mauern mit Zehnerübergang), alles in Ordnung.`);
