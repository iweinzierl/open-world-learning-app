// Prüft das Tor zu Welt 2 (Issue #32): node tools/spielstand/pruefe-tor.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { torStand, startWelt, erreichbar, torSchild, schonGefeiert, merkeGefeiert, sternDungeons } from '../../src/spielstand/tor.js';

const lade = (pfad) => JSON.parse(readFileSync(new URL(`../../${pfad}`, import.meta.url)));
const welt1 = lade('content/welten/welt-1.json');
const welt2 = lade('content/welten/welt-2.json');
// Seit Issue #34 ist der Pilzwald bereit; zum Prüfen der Baustelle gibt es ihn auch noch im Bau
const fertig = { 'welt-1': { welt: welt1 }, 'welt-2': { welt: welt2 } };
const echt = { ...fertig, 'welt-2': { welt: { ...welt2, bereit: false } } };
assert.equal(welt2.bereit, true, 'Pilzwald ist seit #34 bereit');
const torHin = welt1.orte.find((o) => o.id === 'tor-welt-2');
const torZurueck = welt2.orte.find((o) => o.id === 'tor-welt-1');

// Spielstand mit n Sternen in Blumental, der Reihe nach lesen 1-3, schreiben 1-3, rechnen 1-3
const mitSternen = (n, extra = []) => {
  const alle = ['lesen', 'schreiben', 'rechnen'].flatMap((dungeon) => [1, 2, 3].map((sterne) => ({ welt: 'welt-1', dungeon, sterne })));
  return { daten: { level: [...alle.slice(0, n), ...extra], ergebnisse: [] } };
};

assert.deepEqual(sternDungeons(welt1), ['lesen', 'schreiben', 'rechnen']);
assert.deepEqual(sternDungeons(welt2), ['lesen', 'schreiben', 'rechnen'], 'alle drei Dungeons sind fertig');

// 80 % von 9 Sternen, aufgerundet: 8
let s = torStand(mitSternen(7), 'welt-1', torHin, fertig);
assert.deepEqual([s.sterne, s.gesamt, s.noetig, s.fehlen, s.offen], [7, 9, 8, 1, false]);
assert.equal(torSchild(s, welt2), 'Noch 1 Stern, dann geht das Tor auf.');
assert.equal(torSchild(torStand(mitSternen(3), 'welt-1', torHin, fertig), welt2), 'Noch 5 Sterne, dann geht das Tor auf.');
s = torStand(mitSternen(8), 'welt-1', torHin, fertig);
assert.deepEqual([s.genug, s.bereit, s.offen], [true, true, true]);
assert.equal(torSchild(s, welt2), null);

// Sterne aus Welt 2 oder doppelte Level zählen für Blumental nicht
const fremd = [{ welt: 'welt-2', dungeon: 'lesen', sterne: 1 }, { welt: 'welt-1', dungeon: 'lesen', sterne: 1 }];
assert.equal(torStand(mitSternen(7, fremd), 'welt-1', torHin, fertig).sterne, 7);
// Ältere Ergebnisse ohne Welt stammen aus Blumental, auch die auf dem Gerät
assert.equal(torStand({ daten: { level: [], ergebnisse: [{ dungeon: 'rechnen', sterne: 2 }] } }, 'welt-1', torHin, fertig).sterne, 1);

// Solange im Pilzwald gebaut wird, bleibt das Tor auch mit allen Sternen zu
s = torStand(mitSternen(9), 'welt-1', torHin, echt);
assert.deepEqual([s.genug, s.bereit, s.offen], [true, false, false]);
assert.equal(torSchild(s, welt2), 'Der Pilzwald wird noch gebaut.');

// Zurück nach Blumental geht immer
assert.equal(torStand(mitSternen(0), 'welt-2', torZurueck, echt).offen, true);

// Start: ?welt=2 zum Ausprobieren, sonst die letzte Welt, wenn das Tor dorthin offen ist
assert.equal(startWelt({ suche: '?welt=2', welten: echt }), 'welt-2');
assert.equal(startWelt({ suche: '?welt=7', welten: echt }), 'welt-1');
assert.equal(startWelt({ gespeichert: 'welt-2', spielstand: mitSternen(9), welten: echt }), 'welt-1');
assert.equal(startWelt({ gespeichert: 'welt-2', spielstand: mitSternen(8), welten: fertig }), 'welt-2');
assert.equal(startWelt({ gespeichert: 'welt-2', spielstand: mitSternen(5), welten: fertig }), 'welt-1');
assert.equal(startWelt({ gespeichert: 'welt-1', welten: echt }), 'welt-1');
assert.equal(startWelt({ gespeichert: 'quatsch', welten: echt }), 'welt-1');
assert.equal(startWelt({}), 'welt-1');
assert.equal(erreichbar(null, 'welt-1', echt), true);

// Feier nur einmal je Tor und Gerät
const werte = new Map();
const ls = { getItem: (k) => werte.get(k) ?? null, setItem: (k, v) => werte.set(k, v) };
assert.equal(schonGefeiert(ls, 'tor-welt-2'), false);
merkeGefeiert(ls, 'tor-welt-2');
merkeGefeiert(ls, 'tor-welt-2');
assert.equal(schonGefeiert(ls, 'tor-welt-2'), true);
assert.deepEqual(JSON.parse(werte.get('lernspiel-tor-gefeiert')), ['tor-welt-2']);
werte.set('lernspiel-tor-gefeiert', 'kaputt');
assert.equal(schonGefeiert(ls, 'tor-welt-2'), false);
assert.equal(schonGefeiert({ getItem: () => { throw new Error('gesperrt'); } }, 'tor-welt-2'), false);

// Kindertexte ohne X und Y
for (const text of [torSchild({ fehlen: 2 }, welt2), welt2.baustelleText]) assert.ok(!/[xy]/i.test(text), text);

console.log('Tor zu Welt 2: alles in Ordnung.');
