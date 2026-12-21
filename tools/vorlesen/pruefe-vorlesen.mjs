// Prüft die Ansagen des Vorlese-Knopfs (Issue #21): node tools/vorlesen/pruefe-vorlesen.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ansage, loesungsAnsage, sprechbar, automatischAn, setzeAutomatisch, Vorleser } from '../../src/ui/vorlesen.js';
import { erzeugeLevel } from '../../src/aufgaben/aufgaben.js';
import { Level } from '../../src/dungeon/level.js';

const lies = (datei) => JSON.parse(readFileSync(new URL('../../content/' + datei, import.meta.url)));
const texte = lies('vorlesen.json');
const aufgaben = Object.fromEntries(['woerter', 'saetze', 'schreiben', 'rechnen'].map((n) => [n, lies(`aufgaben/${n}.json`)]));
let fehler = 0;
const pruefe = (name, f) => {
  try { f(); console.log('ok  ', name); } catch (e) { fehler++; console.log('FEHLER', name, '\n  ', e.message); }
};

pruefe('Rechenzeichen werden Wörter', () => {
  assert.equal(sprechbar('8 + 3'), '8 plus 3');
  assert.equal(sprechbar('13 − 5'), '13 minus 5');
  assert.equal(sprechbar('8 + _ = 11'), '8 plus wie viel ist 11');
  assert.equal(sprechbar('8 + 2 + 3'), '8 plus 2 plus 3');
});

pruefe('Ansagetexte haben kein X und kein Y', () => {
  for (const [k, v] of Object.entries(texte)) if (typeof v === 'string' && !k.startsWith('_')) assert.doesNotMatch(v, /[xy]/i, k);
});

pruefe('jede Aufgabe aller Dungeons und Stufen hat eine Ansage', () => {
  for (const dungeon of ['rechnen', 'lesen', 'schreiben']) {
    for (const sterne of [1, 2, 3]) {
      for (let lauf = 0; lauf < 30; lauf++) {
        for (const aufgabe of erzeugeLevel(dungeon, sterne, aufgaben)) {
          const teile = ansage(aufgabe, texte);
          assert.ok(teile.length > 0 && teile.every((t) => t.text), `${dungeon} ${sterne}: ${JSON.stringify(aufgabe)}`);
          const alles = teile.map((t) => t.text).join(' ');
          assert.doesNotMatch(alles, /[+=_−]/, alles);
        }
      }
    }
  }
});

pruefe('Lese-Höhle verrät das Wort nicht, erst nach der richtigen Antwort', () => {
  for (const sterne of [1, 2, 3]) {
    for (let lauf = 0; lauf < 30; lauf++) {
      for (const aufgabe of erzeugeLevel('lesen', sterne, aufgaben)) {
        const vorher = ansage(aufgabe, texte).map((t) => t.text).join(' ');
        for (const wort of aufgabe.text.replace(/[.!?]/g, '').split(' ')) {
          if (wort.length > 2) assert.ok(!vorher.includes(wort), `"${wort}" steckt in "${vorher}"`);
        }
        assert.deepEqual(loesungsAnsage(aufgabe), [{ text: aufgabe.text }]);
      }
    }
  }
});

// Fehler aus #21: Die Szene fragte level.aufgabe erst nach level.antworte() ab. Nach der letzten
// Antwort ist das null, loesungsAnsage stürzte ab und "Geschafft!" kam nie.
pruefe('nach der letzten Antwort geht es weiter zu "Geschafft!"', () => {
  assert.deepEqual(loesungsAnsage(null), []);
  assert.deepEqual(loesungsAnsage(undefined), []);
  for (const dungeon of ['rechnen', 'lesen', 'schreiben']) {
    for (const sterne of [1, 2, 3]) {
      const level = new Level(dungeon, sterne, erzeugeLevel(dungeon, sterne, aufgaben));
      let ergebnis;
      while (!level.fertig) {
        const aufgabe = level.aufgabe; // so wie in DungeonSzene.antworte: vor dem Antworten merken
        if (aufgabe.art === 'kacheln') {
          do ergebnis = level.antworte(level.naechsteKachel); while (ergebnis === 'buchstabe');
        } else {
          ergebnis = level.antworte(aufgabe.richtig);
        }
        const gesagt = loesungsAnsage(aufgabe);
        if (aufgabe.art === 'wort-bild' || aufgabe.art === 'satz-bild') assert.deepEqual(gesagt, [{ text: aufgabe.text }]);
      }
      assert.equal(ergebnis, 'fertig');
      assert.ok(level.ergebnis);
    }
  }
});

pruefe('Schreib-Turm sagt Anweisung und Wort, das Wort langsam', () => {
  const [luecke] = erzeugeLevel('schreiben', 1, aufgaben);
  assert.deepEqual(ansage(luecke, texte), [{ text: texte.schreiben_luecke }, { text: luecke.wort, langsam: true }]);
  const [kacheln] = erzeugeLevel('schreiben', 3, aufgaben);
  assert.deepEqual(ansage(kacheln, texte), [{ text: texte.schreiben_kacheln }, { text: kacheln.loesung, langsam: true }]);
});

pruefe('Lückenrechnung wird als Frage gelesen', () => {
  assert.deepEqual(ansage({ art: 'rechnen', luecke: true, text: '8 + _ = 11' }, texte), [{ text: '8 plus wie viel ist 11?' }]);
  assert.deepEqual(ansage({ art: 'rechnen', text: '8 + 3' }, texte), [{ text: '8 plus 3.' }]);
});

pruefe('automatisch vorlesen: Standard an, Eltern können es abschalten', () => {
  const daten = new Map();
  const speicher = { getItem: (k) => daten.get(k) ?? null, setItem: (k, v) => daten.set(k, v) };
  assert.equal(automatischAn(speicher), true);
  setzeAutomatisch(speicher, false);
  assert.equal(automatischAn(speicher), false);
  setzeAutomatisch(speicher, true);
  assert.equal(automatischAn(speicher), true);
  assert.equal(automatischAn(undefined), true);
});

pruefe('Vorleser: nur mit deutscher Stimme, bricht ab und spricht langsam', () => {
  const gesagt = [];
  let abgebrochen = 0;
  const synth = (stimmen) => ({ getVoices: () => stimmen, speak: (u) => gesagt.push(u), cancel: () => abgebrochen++ });
  class U { constructor(text) { this.text = text; } }
  const ohne = new Vorleser(synth([{ lang: 'en-US' }]), U);
  assert.equal(ohne.verfuegbar, false);
  assert.equal(ohne.sage({ text: 'Hallo' }), false);
  assert.equal(new Vorleser(undefined, undefined).verfuegbar, false);

  const anna = { lang: 'de-DE', name: 'Anna', localService: true };
  const v = new Vorleser(synth([{ lang: 'en-US' }, { lang: 'de-AT' }, anna]), U, { tempo: 0.85, tempoWort: 0.6 });
  assert.equal(v.stimme, anna);
  v.sage([{ text: 'Welcher Buchstabe fehlt?' }, { text: 'Hose', langsam: true }]);
  assert.equal(abgebrochen, 1);
  assert.deepEqual(gesagt.map((u) => [u.text, u.rate, u.lang]), [['Welcher Buchstabe fehlt?', 0.85, 'de-DE'], ['Hose', 0.6, 'de-DE']]);
  v.haengeAn({ text: 'Geschafft!' });
  assert.equal(abgebrochen, 1, 'anhängen bricht nicht ab');
  assert.equal(gesagt.length, 3);
});

// Fehler 2026-12-21: Beim zweiten Fehler lief "Fast! Probier es nochmal." oft noch. Direkt nach cancel()
// verschlucken Safari und Chrome die neue Ansage, und der Hinweis blieb stumm.
pruefe('Vorleser: läuft noch etwas, kommt die neue Ansage nach einer kurzen Pause', () => {
  const gesagt = [];
  let abgebrochen = 0;
  const uhren = [];
  const synth = {
    speaking: false, getVoices: () => [{ lang: 'de-DE' }],
    speak: (u) => { gesagt.push(u.text); synth.speaking = true; },
    cancel: () => { abgebrochen++; synth.speaking = false; },
  };
  class U { constructor(text) { this.text = text; } }
  const v = new Vorleser(synth, U, {
    warte: (f, ms) => { uhren.push({ f, ms }); return uhren.length; },
    halt: (nr) => { uhren[nr - 1].f = null; },
  });

  v.sage({ text: 'Fast! Probier es nochmal.' });
  assert.deepEqual(gesagt, ['Fast! Probier es nochmal.'], 'still: sofort sprechen');
  assert.equal(uhren.length, 0);

  v.sage([{ text: 'Zähl die Punkte!' }]);
  v.haengeAn({ text: 'Erst bis 10: 8 plus 2' });
  assert.equal(abgebrochen, 2);
  assert.deepEqual(gesagt, ['Fast! Probier es nochmal.'], 'noch nicht direkt nach cancel()');
  assert.ok(uhren[0].ms > 0);
  uhren[0].f();
  assert.deepEqual(gesagt.slice(1), ['Zähl die Punkte!', 'Erst bis 10: 8 plus 2']);

  // Schnell hintereinander: nur die letzte Ansage, und stopp() verwirft, was noch wartet
  v.sage({ text: 'Eins' });
  v.sage({ text: 'Zwei' });
  assert.equal(uhren[1].f, null);
  uhren[2].f();
  assert.deepEqual(gesagt.slice(3), ['Zwei']);
  v.sage({ text: 'Drei' });
  v.stopp();
  assert.equal(uhren[3].f, null);
  assert.deepEqual(gesagt.slice(4), []);
});

if (fehler) {
  console.log(`\n${fehler} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nAlle Ansagen in Ordnung.');
