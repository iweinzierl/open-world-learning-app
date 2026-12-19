#!/usr/bin/env node
// Prüft Münzregel und Spielstand (Issue #9).
// Aufruf im Repo-Ordner:  node tools/spielstand/pruefe-spielstand.mjs

import { muenzenFuer } from '../../src/spielstand/muenzen.js';
import { Spielstand, speicherImArbeitsspeicher, SPEICHER_SCHLUESSEL, bereinige } from '../../src/spielstand/spielstand.js';

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const ergebnis = (sterne, extra = {}) => ({ dungeon: 'rechnen', sterne, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0, ...extra });

// ---------- Münzregel ----------
for (const [sterne, summe] of [[1, 6], [2, 7], [3, 8]]) {
  const m = muenzenFuer(ergebnis(sterne));
  pruefe(m.aufgaben === 5 && m.bonus === sterne && m.summe === summe, `${sterne} Sterne: ${JSON.stringify(m)}, erwartet ${summe}`);
}
const mitHilfe = muenzenFuer(ergebnis(2, { ersterVersuch: 0, mitHinweis: 5 }));
pruefe(mitHilfe.summe === 7, 'Aufgaben mit Hinweis sollten genauso zählen');
pruefe(muenzenFuer(null).summe === 0, 'Kein Ergebnis (Abbruch) sollte 0 Münzen bringen');
pruefe(muenzenFuer({ sterne: -3, aufgaben: -5 }).summe === 0, 'Nie negative Münzen');

// ---------- Spielstand ----------
const speicher = speicherImArbeitsspeicher();
const stand = new Spielstand(speicher);
pruefe(stand.muenzen === 0, 'Neuer Spielstand sollte 0 Münzen haben');
stand.levelGeschafft(ergebnis(1));
stand.levelGeschafft(ergebnis(3));
pruefe(stand.muenzen === 14, `Nach 6 + 8 Münzen: ${stand.muenzen}`);
const wieder = new Spielstand(speicher);
pruefe(wieder.muenzen === 14 && wieder.ergebnisse.length === 2, 'Spielstand sollte nach Neuladen erhalten sein');
pruefe(wieder.ergebnisse[1].muenzen === 8 && wieder.ergebnisse[1].zeit, 'Ergebnis sollte Münzen und Zeit enthalten');

// Kaputte Daten
for (const kaputt of ['{nicht json', '"text"', '{"muenzen":"viel"}', '{"muenzen":-7}', 'null', '[]']) {
  const s = new Spielstand(speicherImArbeitsspeicher({ [SPEICHER_SCHLUESSEL]: kaputt }));
  pruefe(s.muenzen === 0 && Array.isArray(s.ergebnisse), `Kaputte Daten ${kaputt} nicht abgefangen`);
}
pruefe(bereinige({ muenzen: 12.7 }).muenzen === 12, 'Münzen sollten ganze Zahlen sein');

// Speicher, der beim Schreiben scheitert
const voll = { lesen: () => null, schreiben: () => { throw new Error('voll'); } };
const ohneSpeicher = new Spielstand(voll);
ohneSpeicher.levelGeschafft(ergebnis(2));
pruefe(ohneSpeicher.muenzen === 7, 'Ohne Speicher sollte das Spiel trotzdem zählen');

// Viele Level: Liste bleibt begrenzt, Münzen steigen nur
const viele = new Spielstand(speicherImArbeitsspeicher());
let vorher = 0;
for (let i = 0; i < 300; i++) {
  viele.levelGeschafft(ergebnis((i % 3) + 1));
  pruefe(viele.muenzen > vorher, 'Münzen dürfen nie sinken');
  vorher = viele.muenzen;
}
pruefe(viele.ergebnisse.length === 200, `Ergebnisliste sollte begrenzt sein: ${viele.ergebnisse.length}`);
pruefe(viele.muenzen === 100 * (6 + 7 + 8), `300 Level: ${viele.muenzen} Münzen`);

if (fehler.length) {
  console.error(`${fehler.length} Fehler:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log('Münzen und Spielstand: alles in Ordnung.');
