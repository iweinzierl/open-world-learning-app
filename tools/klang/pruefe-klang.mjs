// Prüft content/klang.json und die Geräusche (Issue #29): node tools/klang/pruefe-klang.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { frequenz, notenplan, GERAEUSCHE, geraeuscheAn, musikAn, setzeGeraeusche, setzeMusik } from '../../src/ui/klang.js';

const klang = JSON.parse(readFileSync(new URL('../../content/klang.json', import.meta.url)));
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };

assert.equal(Math.round(frequenz('A4')), 440);
assert.equal(Math.round(frequenz('C4')), 262);
assert.equal(Math.round(frequenz('C#5')), 554);
assert.equal(frequenz('-'), null);
assert.throws(() => frequenz('H4'));

const C4 = frequenz('C4');
const C7 = frequenz('C7');
// Die Melodie von Welt 1 und die eigenen Melodien weiterer Welten (Issue #33)
const stuecke = [['welt-1', klang], ...Object.entries(klang.welten ?? {}).map(([id, w]) => [id, { ...klang, ...w }])];
let melodie;
for (const [id, stueck] of stuecke) {
  for (const stimme of ['noten', 'bass']) {
    const liste = stueck[stimme];
    pruefe(Array.isArray(liste) && liste.length > 0, `${id} ${stimme} fehlt`);
    let schlaege = 0;
    for (const [t, s] of liste ?? []) {
      let f;
      try { f = frequenz(t); } catch { pruefe(false, `${id} ${stimme}: unbekannter Ton ${t}`); continue; }
      pruefe(f === null || (f >= C4 - 0.01 && f <= C7 + 0.01), `${id} ${stimme}: ${t} liegt nicht zwischen C4 und C7`);
      pruefe(s > 0 && s <= 8, `${id} ${stimme}: ${t} mit ${s} Schlägen`);
      schlaege += s;
    }
    pruefe(schlaege % 4 === 0, `${id} ${stimme}: ${schlaege} Schläge sind keine ganzen Takte`);
  }
  const m = notenplan(stueck.noten, stueck.tempo);
  const bass = notenplan(stueck.bass, stueck.tempo);
  pruefe(Math.abs(m.laenge - bass.laenge) < 1e-9, `${id}: Bass und Melodie sind verschieden lang`);
  pruefe(stueck.tempo >= 50 && stueck.tempo <= 140, `${id}: Tempo ${stueck.tempo}: ruhig soll es sein`);
  melodie ??= m;
}
pruefe(klang.lautstaerke > 0 && klang.lautstaerke <= 0.15, `Musik-Lautstärke ${klang.lautstaerke}: leise soll sie sein`);

// Jedes Geräusch kurz und nicht zu laut
for (const [name, folge] of Object.entries(GERAEUSCHE)) {
  const dauer = folge.reduce((s, t) => s + t.dauer, 0);
  pruefe(dauer > 0 && dauer <= 1, `Geräusch ${name}: ${dauer.toFixed(2)} s`);
  pruefe(folge.every((t) => t.laut >= 0 && t.laut <= 0.3), `Geräusch ${name}: zu laut`);
}

// Schalter der Eltern-Seite: zuerst an, aus bleibt aus
const speicher = new Map();
const ls = { getItem: (k) => speicher.get(k) ?? null, setItem: (k, v) => speicher.set(k, v) };
assert.equal(geraeuscheAn(ls), true);
assert.equal(musikAn(ls), true);
setzeMusik(ls, false);
assert.equal(musikAn(ls), false);
assert.equal(geraeuscheAn(ls), true);
setzeGeraeusche(ls, false);
assert.equal(geraeuscheAn(ls), false);
setzeMusik(ls, true);
assert.equal(musikAn(ls), true);
assert.equal(geraeuscheAn({ getItem: () => { throw new Error('gesperrt'); } }), true);

if (fehler.length) {
  console.error(`${fehler.length} Fehler im Klang:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Klang: ${Object.keys(GERAEUSCHE).length} Geräusche, ${stuecke.length} Melodien, alles in Ordnung.`);
