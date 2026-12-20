#!/usr/bin/env node
// Prüft die Aufträge der Pilz-Höhle (Issue #34): node tools/aufgaben/pruefe-auftraege.mjs
// Erzeugt je Sternestufe 1000 Level und prüft, dass jeder Auftrag eindeutig und lösbar ist.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { passt } from '../../src/aufgaben/auftraege.js';
import { aufgabenProLevel } from '../../src/aufgaben/anzahl.js';
import { Level } from '../../src/dungeon/level.js';

const lade = (datei) => JSON.parse(readFileSync(new URL(`../../content/aufgaben/${datei}`, import.meta.url)));
const auftraege = lade('auftraege.json');
const schreiben = lade('schreiben.json');
const rechnen = lade('rechnen.json');
const daten = { auftraege, schreiben, rechnen };

const fehler = [];
const pruefe = (ok, text) => { if (!ok && fehler.length < 30) fehler.push(text); };

// Der Server zählt Lese-Level mit der Regel der Lese-Höhle; beide müssen gleich viele Aufgaben haben
pruefe(auftraege.aufgaben_pro_level === aufgabenProLevel('lesen', daten), 'aufgaben_pro_level passt nicht zur Lese-Höhle');
for (const d of auftraege.dinge) {
  for (const wort of [d.einzahl, d.mehrzahl, d.farbe]) pruefe(!/[xy]/i.test(wort), `X oder Y in ${wort}`);
  pruefe(['m', 'w', 's'].includes(d.geschlecht), `Geschlecht fehlt: ${d.einzahl}`);
}
pruefe(new Set(auftraege.dinge.map((d) => d.bild)).size === auftraege.dinge.length, 'Zwei Dinge haben dasselbe Bild');

const arten = { einfach: 0, farbe: 0, anzahl: 0 };
for (const sterne of [1, 2, 3]) {
  const ziele = new Set();
  for (let n = 0; n < 1000; n++) {
    const level = erzeugeLevel('auftrag', sterne, daten);
    pruefe(level.length === 5, `${sterne} Sterne: ${level.length} Aufgaben`);
    pruefe(new Set(level.map((a) => a.text)).size === level.length, `${sterne} Sterne: Auftrag doppelt im Level`);
    for (const a of level) {
      const passende = a.dinge.filter((d) => passt(d, a.soll));
      pruefe(a.dinge.length <= 10, `${a.text}: ${a.dinge.length} Dinge passen nicht auf den Boden`);
      pruefe(!/[xy]/i.test(a.text), `X oder Y: ${a.text}`);
      pruefe(a.ziele.some((z) => z.id === a.soll.ziel), `${a.text}: Ziel fehlt`);
      pruefe(a.text === a.woerter.map((w) => w.text).join(' ') && /^[A-ZÄÖÜ].*\.$/.test(a.text), `Satz kaputt: ${a.text}`);
      if (a.zaehlen) {
        arten.anzahl++;
        pruefe(passende.length > a.soll.anzahl, `${a.text}: es liegen nicht mehr da, als sie braucht`);
      } else {
        pruefe(passende.length === 1, `${a.text}: ${passende.length} Dinge passen, der Auftrag ist nicht eindeutig`);
        if (a.soll.farbe) {
          arten.farbe++;
          pruefe(a.dinge.some((d) => d.art === a.soll.art && d.farbe !== a.soll.farbe), `${a.text}: keine andere Farbe zum Vergleich`);
        } else arten.einfach++;
      }
      if (sterne === 1) pruefe(!a.soll.farbe && !a.zaehlen && a.soll.ziel === 'korb', `1 Stern zu schwer: ${a.text}`);
      ziele.add(a.soll.ziel);
    }
  }
  if (sterne === 3) pruefe(ziele.size === 3, '3 Sterne: nicht alle Ziele kommen vor');
}
pruefe(arten.einfach > 0 && arten.farbe > 0 && arten.anzahl > 0, 'Nicht alle Auftragsarten kommen vor');

// ---------- Ablauf im Level ----------
const einfach = {
  dungeon: 'lesen', sterne: 1, art: 'auftrag', text: 'Lege den Pilz in den Korb.', woerter: [],
  dinge: [{ art: 'nuss', farbe: 'braun' }, { art: 'pilz', farbe: 'rot' }], ziele: [{ id: 'korb' }],
  soll: { art: 'pilz', farbe: null, anzahl: 1, ziel: 'korb' }, zaehlen: false,
};
const zaehlen = {
  ...einfach, text: 'Bring zwei Pilze zum Igel.',
  dinge: [{ art: 'pilz' }, { art: 'nuss' }, { art: 'pilz' }, { art: 'pilz' }], ziele: [{ id: 'korb' }, { id: 'igel' }],
  soll: { art: 'pilz', farbe: null, anzahl: 2, ziel: 'igel' }, zaehlen: true,
};
let l = new Level('lesen', 1, [einfach, zaehlen]);
assert.throws(() => l.antworte(0));
assert.equal(l.lege(0, 'korb'), 'falsch');
assert.equal(l.lege(1, 'igel'), 'hinweis', 'falsches Ziel zählt als Fehler');
assert.deepEqual(l.passendeDinge, [1]);
assert.equal(l.lege(1, 'korb'), 'richtig');
assert.equal(l.lege(0, 'igel'), 'abgelegt');
assert.equal(l.lege(0, 'igel'), 'schon-gewaehlt');
assert.equal(l.lege(2, 'igel'), 'abgelegt');
assert.equal(l.lege(3, 'igel'), 'abgelegt');
assert.equal(l.fertigGetippt(), 'falsch', 'drei statt zwei');
assert.deepEqual(l.abgelegt, [], 'nach dem Fehler kommt alles zurück');
assert.equal(l.lege(0, 'igel'), 'abgelegt');
assert.equal(l.fertigGetippt(), 'hinweis', 'einer statt zwei');
assert.equal(l.lege(0, 'igel'), 'abgelegt');
assert.equal(l.lege(3, 'igel'), 'abgelegt');
assert.equal(l.fertigGetippt(), 'fertig');
assert.deepEqual(l.ergebnis, { dungeon: 'lesen', sterne: 1, aufgaben: 2, ersterVersuch: 0, mitHinweis: 2 });

if (fehler.length) {
  console.error(`${fehler.length} Fehler in den Aufträgen:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Aufträge: 3000 Level geprüft (${arten.einfach} einfach, ${arten.farbe} mit Farbe, ${arten.anzahl} zum Zählen), alles in Ordnung.`);
