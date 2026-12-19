#!/usr/bin/env node
// Prüft den Ablauf eines Levels in der Rechen-Mühle (Issue #7) und der Lese-Höhle (Issue #17).
// Aufruf im Repo-Ordner:  node tools/dungeon/pruefe-level.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { Level } from '../../src/dungeon/level.js';
import { zwanzigerfeld, PLAETZE } from '../../src/dungeon/zwanzigerfeld.js';
import { silbenWoerter, silbenFarbe, zeilenUmbruch, SILBEN_FARBEN } from '../../src/dungeon/silben.js';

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

const SPIELBAR = ['rechnen', 'lesen'];
for (const dungeon of SPIELBAR) for (const sterne of [1, 2, 3]) {
  for (let lauf = 0; lauf < DURCHLAEUFE; lauf++) {
    const aufgaben = erzeugeLevel(dungeon, sterne, daten);
    const level = new Level(dungeon, sterne, aufgaben);
    const name = `${dungeon}, ${sterne} Sterne, Lauf ${lauf + 1}`;
    pruefe(level.anzahl === 5, `${name}: ${level.anzahl} statt 5 Aufgaben`);
    let erwartetErsterVersuch = 0;
    let erwartetMitHinweis = 0;
    for (let i = 0; i < level.anzahl; i++) {
      const a = level.aufgabe;
      pruefe(a === aufgaben[i], `${name}: falsche Reihenfolge`);
      pruefe(a.antworten.length === 3 && new Set(a.antworten).size === 3, `${name}: ${a.text} braucht 3 verschiedene Antworten`);
      const richtigeAntwort = a.antworten[a.richtig];
      pruefe(a.antworten.filter((z) => z === richtigeAntwort).length === 1, `${name}: ${a.text} hat nicht genau eine richtige Antwort`);
      if (dungeon === 'rechnen') pruefe(richtigeAntwort === a.ergebnis, `${name}: ${a.text} = ${richtigeAntwort}?`);
      if (dungeon === 'lesen') {
        // Wort bei 1 und 2 Sternen, Satz bei 3; die Silben ergeben genau den angezeigten Text
        pruefe(a.art === (sterne === 3 ? 'satz-bild' : 'wort-bild'), `${name}: Art ${a.art} bei ${sterne} Sternen`);
        const woerterDerAufgabe = silbenWoerter(a);
        pruefe(woerterDerAufgabe.map((w) => w.join('')).join(' ') === a.text, `${name}: Silben passen nicht zu "${a.text}"`);
      }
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
      if (dungeon === 'rechnen') {
        const feld = zwanzigerfeld(a.a, a.b, a.op);
        const zaehle = (art) => feld.filter((p) => p === art).length;
        const sichtbar = a.op === '+' ? zaehle('erste') + zaehle('zweite') : zaehle('erste');
        pruefe(sichtbar === a.ergebnis, `${name}: Zwanzigerfeld zu ${a.text} zeigt ${sichtbar} statt ${a.ergebnis}`);
      }
      const antwort = level.antworte(a.richtig);
      pruefe(antwort === (i === level.anzahl - 1 ? 'fertig' : 'richtig'), `${name}: Antwort ${antwort} bei Aufgabe ${i + 1}`);
    }
    const e = level.ergebnis;
    pruefe(e && e.sterne === sterne && e.aufgaben === 5 && e.dungeon === dungeon, `${name}: Ergebnis falsch`);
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

// ---------- Silben in der Lese-Höhle ----------
pruefe(silbenFarbe(0) === SILBEN_FARBEN[0] && silbenFarbe(1) === SILBEN_FARBEN[1] && silbenFarbe(2) === SILBEN_FARBEN[0],
  'Silben sollen abwechselnd gefärbt sein, jedes Wort beginnt mit der ersten Farbe');
const umbruch = (breiten, max) => JSON.stringify(zeilenUmbruch(breiten, 10, max));
pruefe(umbruch([50, 50, 50], 200) === '[[0,1,2]]', 'Zeilenumbruch: drei kurze Wörter passen in eine Zeile');
pruefe(umbruch([100, 100, 100], 220) === '[[0,1],[2]]', 'Zeilenumbruch: drittes Wort gehört in die zweite Zeile');
pruefe(umbruch([300, 40], 200) === '[[0],[1]]', 'Zeilenumbruch: zu breites Wort steht allein');
pruefe(umbruch([], 200) === '[]', 'Zeilenumbruch: ohne Wörter keine Zeile');
// Kein Satz braucht mehr als zwei Zeilen (geschätzt: 24 px Verdana fett, ein Zeichen höchstens 17 px breit)
for (const s of daten.saetze.saetze) {
  const zeilen = zeilenUmbruch(s.silben.map((w) => w.join('').length * 17), 10, 340);
  pruefe(zeilen.length <= 2, `Satz zu lang für zwei Zeilen: ${s.satz}`);
}
pruefe(typeof feedback.hinweis_lesen === 'string' && feedback.hinweis_lesen.length > 0, 'feedback.json: hinweis_lesen fehlt');

// ---------- Texte ----------
const texte = [...feedback.lob, ...feedback.erster_fehler, feedback.hinweis, feedback.hinweis_lesen];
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
console.log(`Level-Ablauf: je ${3 * DURCHLAEUFE} Level in ${SPIELBAR.join(' und ')} durchgespielt, ${felder} Zwanzigerfelder und ${texte.length} Texte geprüft, alles in Ordnung.`);
