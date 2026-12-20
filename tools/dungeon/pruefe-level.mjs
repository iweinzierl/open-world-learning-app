#!/usr/bin/env node
// Prüft den Ablauf eines Levels in der Rechen-Mühle (Issue #7), der Lese-Höhle (Issue #17)
// und im Schreib-Turm (Issue #18).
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

const SPIELBAR = ['rechnen', 'lesen', 'schreiben'];
for (const dungeon of SPIELBAR) for (const sterne of [1, 2, 3]) {
  if (dungeon === 'schreiben' && sterne === 3) continue; // Kacheln: eigener Abschnitt unten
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
      if (dungeon === 'rechnen') pruefe(richtigeAntwort === (a.luecke ? a.b : a.ergebnis), `${name}: ${a.text} -> ${richtigeAntwort}?`);
      if (dungeon === 'schreiben') {
        pruefe(a.art === 'luecke' && a.silben.join('') === a.wort, `${name}: Lücke ${a.anzeige} passt nicht zu den Silben`);
        pruefe(richtigeAntwort === a.wort[a.stelle], `${name}: ${a.anzeige} -> ${richtigeAntwort}?`);
        const erwarteteStellen = sterne === 1 ? null : [0, a.wort.length - 1];
        if (erwarteteStellen) pruefe(erwarteteStellen.includes(a.stelle), `${name}: Lücke bei ${sterne} Sternen am Rand erwartet`);
        else pruefe(/[aeiou]/i.test(a.wort[a.stelle]), `${name}: Lücke bei 1 Stern sollte ein Selbstlaut sein`);
      }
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

// ---------- Kacheln im Schreib-Turm (3 Sterne) ----------
for (let lauf = 0; lauf < DURCHLAEUFE; lauf++) {
  const aufgaben = erzeugeLevel('schreiben', 3, daten);
  const level = new Level('schreiben', 3, aufgaben);
  const name = `schreiben, 3 Sterne, Lauf ${lauf + 1}`;
  let erwartetErsterVersuch = 0;
  let erwartetMitHinweis = 0;
  for (let i = 0; i < level.anzahl; i++) {
    const a = level.aufgabe;
    pruefe(a.art === 'kacheln', `${name}: Art ${a.art}`);
    pruefe(a.buchstaben.join('').toLowerCase() === a.loesung.toLowerCase() && a.buchstaben[0] === a.loesung[0], `${name}: Buchstaben passen nicht zu ${a.loesung}`);
    pruefe(a.kacheln.length === a.buchstaben.length + 2, `${name}: ${a.loesung} braucht 2 falsche Kacheln`);
    pruefe(a.silben.join('') === a.loesung, `${name}: Silben passen nicht zu ${a.loesung}`);
    // Jeder Buchstabe des Worts liegt als Kachel bereit
    const rest = [...a.kacheln];
    for (const b of a.buchstaben) { const k = rest.indexOf(b); pruefe(k >= 0, `${name}: Kachel ${b} fehlt für ${a.loesung}`); if (k >= 0) rest.splice(k, 1); }
    pruefe(!a.kacheln.some((k) => /[xy]/i.test(k)), `${name}: Kachel mit X oder Y`);
    // Fehler: 0, 1 oder 3 falsche Kacheln, verteilt aufs Wort
    const fehlerZahl = [0, 1, 3][(lauf + i) % 3];
    let gemacht = 0;
    for (let stelle = 0; stelle < a.buchstaben.length; stelle++) {
      if (gemacht < fehlerZahl && (stelle === 0 || stelle === a.buchstaben.length - 1 || gemacht === 0)) {
        const falsch = a.kacheln.findIndex((k, idx) => k !== level.naechsterBuchstabe && !level.gelegt.includes(idx));
        if (falsch >= 0) {
          const antwort = level.antworte(falsch);
          gemacht++;
          pruefe(antwort === (gemacht === 2 ? 'hinweis' : 'falsch'), `${name}: ${gemacht}. Fehler lieferte ${antwort}`);
          pruefe(level.gelegt.length === stelle, `${name}: falsche Kachel wurde gelegt`);
        }
      }
      const richtig = level.naechsteKachel;
      pruefe(richtig >= 0 && a.kacheln[richtig] === a.buchstaben[stelle], `${name}: keine passende Kachel für Stelle ${stelle}`);
      const antwort = level.antworte(richtig);
      const letzte = stelle === a.buchstaben.length - 1;
      const erwartet = !letzte ? 'buchstabe' : (i === level.anzahl - 1 ? 'fertig' : 'richtig');
      pruefe(antwort === erwartet, `${name}: Stelle ${stelle} lieferte ${antwort}, erwartet ${erwartet}`);
      if (!letzte) pruefe(level.antworte(richtig) === 'schon-gewaehlt', `${name}: gelegte Kachel ließ sich nochmal antippen`);
    }
    if (gemacht === 0) erwartetErsterVersuch++;
    if (gemacht >= 2) erwartetMitHinweis++;
  }
  const e = level.ergebnis;
  pruefe(e && e.aufgaben === 5 && e.dungeon === 'schreiben', `${name}: Ergebnis falsch`);
  pruefe(e && e.ersterVersuch === erwartetErsterVersuch, `${name}: ersterVersuch ${e?.ersterVersuch}, erwartet ${erwartetErsterVersuch}`);
  pruefe(e && e.mitHinweis === erwartetMitHinweis, `${name}: mitHinweis ${e?.mitHinweis}, erwartet ${erwartetMitHinweis}`);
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
pruefe(typeof feedback.hinweis_schreiben === 'string' && feedback.hinweis_schreiben.length > 0, 'feedback.json: hinweis_schreiben fehlt');
pruefe(typeof feedback.hinweis_auftrag === 'string' && feedback.hinweis_auftrag.length > 0, 'feedback.json: hinweis_auftrag fehlt');
pruefe(typeof feedback.hinweis_mauer === 'string' && feedback.hinweis_mauer.length > 0, 'feedback.json: hinweis_mauer fehlt');
const texte = [...feedback.lob, ...feedback.erster_fehler, feedback.hinweis, feedback.hinweis_lesen, feedback.hinweis_schreiben, feedback.hinweis_auftrag, feedback.hinweis_mauer];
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
