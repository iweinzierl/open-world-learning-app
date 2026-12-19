#!/usr/bin/env node
// Prüft den Aufgabenkatalog von Welt 1.
// Aufruf im Repo-Ordner:  node tools/aufgaben/pruefe-aufgaben.mjs
//
// Prüft die Inhalte in content/aufgaben/ und erzeugt je Dungeon und Sternestufe
// 1000 Level, um die Regeln (Zahlenraum, Zehnerübergang, Antworten) zu testen.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erzeugeLevel, hatZehneruebergang, DUNGEONS } from '../../src/aufgaben/aufgaben.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lade = (datei) => JSON.parse(readFileSync(join(REPO, 'content/aufgaben', datei), 'utf8'));
const daten = {
  woerter: lade('woerter.json'),
  saetze: lade('saetze.json'),
  schreiben: lade('schreiben.json'),
  rechnen: lade('rechnen.json'),
};

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const UNBEKANNT = /[xy]/i; // Buchstaben, die sie noch nicht kennt

// ---------- Inhalte ----------
const woerter = daten.woerter.woerter;
const gesehen = new Set();
for (const w of woerter) {
  pruefe(!gesehen.has(w.wort), `Wort doppelt: ${w.wort}`);
  gesehen.add(w.wort);
  pruefe(w.silben.join('') === w.wort, `Silben ergeben nicht das Wort: ${w.wort} (${w.silben.join('-')})`);
  pruefe(typeof w.bild === 'string' && w.bild.length > 0, `Bild fehlt: ${w.wort}`);
  pruefe([1, 2].includes(w.sterne), `Sterne müssen 1 oder 2 sein: ${w.wort}`);
  pruefe(!UNBEKANNT.test(w.wort), `Wort enthält X oder Y: ${w.wort}`);
}
const bilder = woerter.map((w) => w.bild);
pruefe(new Set(bilder).size === bilder.length, 'Zwei Wörter haben dasselbe Bild');
pruefe(woerter.length >= 60, `Mindestens 60 Wörter nötig, es sind ${woerter.length}`);
pruefe(woerter.filter((w) => w.sterne === 1).length >= 25, 'Mindestens 25 Wörter für 1 Stern nötig');

const saetze = daten.saetze.saetze;
pruefe(saetze.length >= 15, `Mindestens 15 Sätze nötig, es sind ${saetze.length}`);
pruefe(new Set(saetze.map((s) => s.bild)).size === saetze.length, 'Zwei Sätze haben dasselbe Bild');
for (const s of saetze) pruefe(!UNBEKANNT.test(s.satz), `Satz enthält X oder Y: ${s.satz}`);
// Silben der Sätze (Issue #17): ergeben den Satz und passen zur Wortliste
const silbenAus = new Map(woerter.map((w) => [w.wort, w.silben.join('-')]));
for (const s of saetze) {
  const ok = Array.isArray(s.silben) && s.silben.every((w) => Array.isArray(w) && w.length && w.every((t) => typeof t === 'string' && t));
  pruefe(ok, `Satz ohne gültige Silben: ${s.satz}`);
  if (!ok) continue;
  pruefe(s.silben.map((w) => w.join('')).join(' ') === s.satz, `Silben ergeben nicht den Satz: ${s.satz}`);
  for (const w of s.silben) {
    const wort = w.join('').replace(/[.,!?]$/, '');
    const ohneZeichen = [...w.slice(0, -1), w[w.length - 1].replace(/[.,!?]$/, '')].join('-');
    if (silbenAus.has(wort)) {
      pruefe(silbenAus.get(wort) === ohneZeichen, `${s.satz}: ${wort} hat in woerter.json die Silben ${silbenAus.get(wort)}, hier ${ohneZeichen}`);
    }
  }
}
for (const b of [...daten.schreiben.selbstlaute, ...daten.schreiben.mitlaute]) {
  pruefe(!UNBEKANNT.test(b), `Buchstabe ${b} ist noch nicht bekannt`);
}

// ---------- Erzeugte Aufgaben ----------
const RUNDEN = 1000;
const statistik = [];
for (const dungeon of DUNGEONS) {
  for (const sterne of [1, 2, 3]) {
    let aufgaben = 0;
    for (let r = 0; r < RUNDEN; r++) {
      let level;
      try {
        level = erzeugeLevel(dungeon, sterne, daten);
      } catch (e) {
        fehler.push(`${dungeon} ${sterne} Sterne: ${e.message}`);
        break;
      }
      const texte = level.map((a) => a.text || a.wort || a.loesung);
      pruefe(new Set(texte).size === level.length, `${dungeon} ${sterne}: Aufgabe doppelt im Level (${texte})`);
      for (const a of level) {
        aufgaben++;
        if (a.antworten) {
          pruefe(a.antworten.length === 3, `${dungeon} ${sterne}: nicht 3 Antworten`);
          pruefe(new Set(a.antworten).size === a.antworten.length, `${dungeon} ${sterne}: Antworten doppelt (${a.antworten})`);
          pruefe(a.richtig >= 0 && a.richtig < a.antworten.length, `${dungeon} ${sterne}: richtige Antwort fehlt`);
        }
        if (a.art === 'rechnen') {
          const st = daten.rechnen.stufen[String(sterne)];
          const ue = hatZehneruebergang(a.a, a.b, a.op);
          pruefe(a.ergebnis >= 0 && a.ergebnis <= st.zahlenraum, `${a.text}: Ergebnis außerhalb des Zahlenraums`);
          pruefe(Math.max(a.a, a.b) <= st.zahlenraum, `${a.text}: Zahl außerhalb des Zahlenraums`);
          pruefe(a.antworten[a.richtig] === (a.op === '+' ? a.a + a.b : a.a - a.b), `${a.text}: falsches Ergebnis`);
          if (st.zehneruebergang !== null) pruefe(ue === st.zehneruebergang, `${a.text}: Zehnerübergang passt nicht zu ${sterne} Sternen`);
          pruefe(a.antworten.every((z) => z >= 0), `${a.text}: negative Antwort`);
        }
        if (a.art === 'luecke') {
          const eingesetzt = a.anzeige.replace('_', a.antworten[a.richtig]);
          pruefe(eingesetzt === a.wort, `${a.wort}: Lücke ergibt nicht das Wort`);
          pruefe(a.antworten.every((b) => !UNBEKANNT.test(b)), `${a.wort}: Antwort mit X oder Y`);
        }
        if (a.art === 'kacheln') {
          const rest = a.kacheln.map((k) => k.toLowerCase());
          for (const b of a.loesung.toLowerCase()) {
            const i = rest.indexOf(b);
            pruefe(i >= 0, `${a.loesung}: Kachel ${b} fehlt`);
            if (i >= 0) rest.splice(i, 1);
          }
          pruefe(a.kacheln.every((k) => !UNBEKANNT.test(k)), `${a.loesung}: Kachel mit X oder Y`);
        }
      }
    }
    statistik.push(`${dungeon.padEnd(10)} ${sterne} Stern${sterne > 1 ? 'e' : ' '}: ${aufgaben} Aufgaben geprüft`);
  }
}

const einzigartig = [...new Set(fehler)];
if (einzigartig.length) {
  console.error(`${einzigartig.length} Fehler gefunden:`);
  for (const f of einzigartig.slice(0, 30)) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Wörter: ${woerter.length} (1 Stern: ${woerter.filter((w) => w.sterne === 1).length}, ` +
  `2 Sterne: ${woerter.filter((w) => w.sterne === 2).length}, lautgetreu: ${woerter.filter((w) => w.lautgetreu).length})`);
console.log(`Sätze: ${saetze.length}`);
for (const s of statistik) console.log(s);
console.log('Alles in Ordnung.');
