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
for (const stimme of ['noten', 'bass']) {
  const liste = klang[stimme];
  pruefe(Array.isArray(liste) && liste.length > 0, `${stimme} fehlt`);
  let schlaege = 0;
  for (const [t, s] of liste ?? []) {
    let f;
    try { f = frequenz(t); } catch { pruefe(false, `${stimme}: unbekannter Ton ${t}`); continue; }
    pruefe(f === null || (f >= C4 - 0.01 && f <= C7 + 0.01), `${stimme}: ${t} liegt nicht zwischen C4 und C7`);
    pruefe(s > 0 && s <= 8, `${stimme}: ${t} mit ${s} Schlägen`);
    schlaege += s;
  }
  pruefe(schlaege % 4 === 0, `${stimme}: ${schlaege} Schläge sind keine ganzen Takte`);
}
const melodie = notenplan(klang.noten, klang.tempo);
const bass = notenplan(klang.bass, klang.tempo);
pruefe(Math.abs(melodie.laenge - bass.laenge) < 1e-9, 'Bass und Melodie sind verschieden lang');
pruefe(klang.tempo >= 50 && klang.tempo <= 140, `Tempo ${klang.tempo}: ruhig soll es sein`);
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
console.log(`Klang: ${Object.keys(GERAEUSCHE).length} Geräusche, Melodie ${melodie.laenge.toFixed(1)} s, alles in Ordnung.`);
