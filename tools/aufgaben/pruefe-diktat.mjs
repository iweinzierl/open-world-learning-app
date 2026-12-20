#!/usr/bin/env node
// Prüft das Diktat im Baumhaus (Issue #73): node tools/aufgaben/pruefe-diktat.mjs
// Wörter passen zur Stufe und zur Tastatur, Level haben 5 verschiedene Wörter, der Ablauf im Level stimmt.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { aufgabenProLevel } from '../../src/aufgaben/anzahl.js';
import { Level } from '../../src/dungeon/level.js';
import { ansage } from '../../src/ui/vorlesen.js';

const lade = (datei) => JSON.parse(readFileSync(new URL(`../../content/${datei}`, import.meta.url)));
const diktat = lade('aufgaben/diktat.json');
const schreiben = lade('aufgaben/schreiben.json');
const vorlesen = lade('vorlesen.json');
const daten = { diktat, schreiben };

const fehler = [];
const pruefe = (ok, text) => { if (!ok && fehler.length < 30) fehler.push(text); };

// Der Server zählt Schreib-Level mit der Regel des Schreib-Turms; beide müssen gleich viele Aufgaben haben
pruefe(diktat.aufgaben_pro_level === aufgabenProLevel('schreiben', daten), 'aufgaben_pro_level passt nicht zum Schreib-Turm');

const tasten = diktat.tastatur.flat();
pruefe(new Set(tasten).size === tasten.length, 'Eine Taste gibt es doppelt');
pruefe(!tasten.includes('x') && !tasten.includes('y'), 'X oder Y auf der Tastatur');
pruefe(tasten.length === 24, `Tastatur hat ${tasten.length} statt 24 Tasten`);
const tastatur = new Set(tasten);

const DOPPELT = /(bb|ff|ll|mm|nn|pp|rr|ss|tt|zz)/;
const ZWIELAUT = /(au|ei|eu|sch|ch)/;
const alle = new Set();
for (const sterne of ['1', '2', '3']) {
  const woerter = diktat.stufen[sterne];
  pruefe(woerter.length >= 15, `${sterne} Sterne: nur ${woerter.length} Wörter`);
  for (const { wort, bild } of woerter) {
    const klein = wort.toLowerCase();
    pruefe(!alle.has(klein), `${wort} kommt doppelt vor`);
    alle.add(klein);
    pruefe(Boolean(bild), `${wort}: Bild fehlt`);
    pruefe(/^[A-Z]/.test(wort), `${wort}: Nomen fangen groß an`);
    for (const b of klein) pruefe(tastatur.has(b), `${wort}: ${b} ist nicht auf der Tastatur`);
    pruefe(klein.length >= 2 && klein.length <= 8, `${wort}: passt nicht in die Kästchen`);
    if (sterne === '1') pruefe(!DOPPELT.test(klein) && !ZWIELAUT.test(klein) && klein.length <= 6, `${wort} ist zu schwer für 1 Stern`);
    if (sterne === '2') pruefe(ZWIELAUT.test(klein) && !DOPPELT.test(klein), `${wort}: 2 Sterne brauchen au, ei, eu, sch oder ch`);
    if (sterne === '3') pruefe(DOPPELT.test(klein), `${wort}: 3 Sterne brauchen einen doppelten Mitlaut`);
  }
}

for (const sterne of [1, 2, 3]) {
  for (let n = 0; n < 500; n++) {
    const level = erzeugeLevel('diktat', sterne, daten);
    pruefe(level.length === 5, `${sterne} Sterne: ${level.length} Aufgaben`);
    pruefe(new Set(level.map((a) => a.wort)).size === level.length, `${sterne} Sterne: Wort doppelt im Level`);
    for (const a of level) {
      pruefe(a.art === 'diktat' && a.dungeon === 'schreiben' && a.sterne === sterne, `${a.wort}: falsche Aufgabe`);
      pruefe(a.buchstaben.join('') === a.wort.toLowerCase(), `${a.wort}: Buchstaben stimmen nicht`);
    }
  }
}

// ---------- Ablauf im Level ----------
const [hut] = erzeugeLevel('diktat', 1, { ...daten, diktat: { ...diktat, stufen: { 1: Array(5).fill({ wort: 'Hut', bild: '🎩' }) } } });
assert.deepEqual(ansage(hut, vorlesen), [{ text: vorlesen.schreiben_diktat }, { text: 'Hut', langsam: true }]);
const l = new Level('schreiben', 1, [hut, { ...hut, wort: 'Oma', buchstaben: ['o', 'm', 'a'] }]);
assert.throws(() => l.antworte(0), 'Diktat geht nur mit tippe');
assert.equal(l.naechsterBuchstabe, 'h');
assert.equal(l.tippe('H'), 'buchstabe', 'groß oder klein ist egal');
assert.equal(l.tippe('a'), 'falsch');
assert.equal(l.tippe('o'), 'hinweis', 'zweiter Fehler im Wort');
assert.equal(l.naechsterBuchstabe, 'u');
assert.equal(l.naechsteKachel, -1, 'beim Diktat gibt es keine Kacheln');
assert.equal(l.tippe('u'), 'buchstabe');
assert.equal(l.tippe('t'), 'richtig');
assert.equal(l.fehlversuche, 0, 'neues Wort, neue Fehler');
for (const b of 'oma') l.tippe(b);
assert.deepEqual(l.ergebnis, { dungeon: 'schreiben', sterne: 1, aufgaben: 2, ersterVersuch: 1, mitHinweis: 1 });
assert.throws(() => l.tippe('a'));

if (fehler.length) {
  console.error(`${fehler.length} Fehler im Diktat:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Diktat: ${alle.size} Wörter und 1500 Level geprüft, alles in Ordnung.`);
