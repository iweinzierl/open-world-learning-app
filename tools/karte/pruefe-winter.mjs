#!/usr/bin/env node
// Prüft den Winter in Blumental (Issue #82): Zeitraum und Texte in welt-1.json, die Mütze im Kiosk-Inhalt,
// die Winter-Ebenen der Karte, Schneemann und Geschenk im Raster.
// Aufruf im Repo-Ordner:  node tools/karte/pruefe-winter.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { istWinter, winterAn, winterAusTiled } from '../../src/karte/winter.js';
import { rasterAusTiled, findeWeg } from '../../src/karte/wegsuche.js';
import { orteAusTiled } from '../../src/karte/ziel.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lade = (pfad) => JSON.parse(readFileSync(join(REPO, pfad), 'utf8'));

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };

const welt1 = lade('content/welten/welt-1.json');
const welt2 = lade('content/welten/welt-2.json');
const kiosk = lade('content/kiosk.json');
const karte1 = lade('content/welten/welt-1-karte.json');
const karte2 = lade('content/welten/welt-2-karte.json');

// Breite von haustiere.png aus dem PNG-Kopf, in Kacheln zu 16 Pixeln mit 1 Pixel Abstand (wie pruefe-kiosk.mjs)
const haustierSpalten = (readFileSync(join(REPO, 'assets/grafik/eigene/haustiere.png')).readUInt32BE(16) + 1) / 17;

// ---------- Inhalte ----------
const winter = welt1.winter;
pruefe(winter, 'welt-1.json: winter fehlt');
const MONAT_TAG = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
for (const feld of ['von', 'bis']) pruefe(MONAT_TAG.test(winter?.[feld] ?? ''), `winter.${feld} muss MM-TT sein: ${winter?.[feld]}`);
const geschenk = winter?.geschenk ?? {};
for (const feld of ['id', 'artikel', 'name', 'satz', 'spaeter', 'leer']) {
  pruefe(typeof geschenk[feld] === 'string' && geschenk[feld].length > 0, `winter.geschenk.${feld} fehlt`);
}
// Sie kennt X und Y noch nicht (dieselbe Regel wie im Kiosk)
for (const feld of ['name', 'satz', 'spaeter', 'leer']) {
  pruefe(!/[xy]/i.test(geschenk[feld] ?? ''), `winter.geschenk.${feld} enthält X oder Y: ${geschenk[feld]}`);
}
const grafik = winter?.grafik ?? {};
for (const feld of ['schneemann', 'geschenk', 'geschenkOffen']) {
  pruefe(Number.isInteger(grafik[feld]) && grafik[feld] >= 0 && grafik[feld] < haustierSpalten,
    `winter.grafik.${feld} (${grafik[feld]}) liegt nicht in haustiere.png (${haustierSpalten} Spalten)`);
}

// ---------- Geschenk-Artikel ----------
const artikel = kiosk.artikel.find((a) => a.id === geschenk.artikel);
pruefe(artikel, `Artikel ${geschenk.artikel} fehlt in content/kiosk.json`);
pruefe(artikel?.geschenk === true && artikel?.art === 'hut' && artikel?.gruppe === 'hut',
  `${geschenk.artikel}: braucht geschenk: true, art und gruppe hut`);
pruefe(artikel && !('welt' in artikel) && !('preis' in artikel), `${geschenk.artikel}: ein Geschenk hat weder welt noch preis`);
pruefe(artikel?.grafik?.bild === 'haustiere' && artikel.grafik.spalte < haustierSpalten,
  `${geschenk.artikel}: Grafik liegt nicht in haustiere.png`);
pruefe(artikel && !Object.values(grafik).includes(artikel.grafik?.spalte), `${geschenk.artikel}: Grafik ist auch Schneemann oder Geschenk`);
// Jeder Geschenk-Artikel gehört zu genau einem Geschenk einer Welt, und die Geschenk-Ids sind eindeutig
const weltGeschenke = [welt1, welt2].map((w) => w.winter?.geschenk).filter(Boolean);
const geschenkIds = weltGeschenke.map((g) => g.id);
pruefe(new Set(geschenkIds).size === geschenkIds.length, `Geschenk-Ids doppelt: ${geschenkIds.join(', ')}`);
for (const a of kiosk.artikel.filter((x) => x.geschenk)) {
  const anzahl = weltGeschenke.filter((g) => g.artikel === a.id).length;
  pruefe(anzahl === 1, `${a.id}: gehört zu ${anzahl} Geschenken, erwartet genau 1`);
}

// ---------- Zeitraum ----------
const tag = (jahr, monat, t) => new Date(jahr, monat - 1, t, 12);
const faelle = [
  [tag(2026, 12, 1), true], [tag(2026, 12, 24), true], [tag(2027, 1, 6), true],
  [tag(2026, 11, 30), false], [tag(2027, 1, 7), false], [tag(2026, 7, 1), false],
];
for (const [datum, erwartet] of faelle) {
  pruefe(istWinter(winter, datum) === erwartet, `istWinter am ${datum.toLocaleDateString('de-DE')}: erwartet ${erwartet}`);
}
pruefe(istWinter({ von: '03-01', bis: '03-31' }, tag(2026, 3, 15)), 'istWinter: Zeitraum ohne Jahreswechsel');
pruefe(!istWinter({ von: '03-01', bis: '03-31' }, tag(2026, 4, 1)), 'istWinter: nach dem Zeitraum');
pruefe(!istWinter(undefined, tag(2026, 12, 24)), 'istWinter ohne Zeitraum sollte false sein');
pruefe(!istWinter({ von: 'Dez', bis: '01-06' }, tag(2026, 12, 24)), 'istWinter mit kaputtem Datum sollte false sein');
pruefe(winterAn(welt1, { datum: tag(2026, 7, 1), suche: '?winter' }), 'winterAn mit ?winter im Juli sollte true sein');
pruefe(winterAn(welt1, { datum: tag(2026, 7, 1), suche: '?welt=2&winter=1' }), 'winterAn mit ?winter=1 sollte true sein');
pruefe(!winterAn(welt1, { datum: tag(2026, 12, 24), suche: '?winter=0' }), 'winterAn mit ?winter=0 am 24.12. sollte false sein');
pruefe(winterAn(welt1, { datum: tag(2026, 12, 24) }), 'winterAn am 24.12. ohne Parameter sollte true sein');
pruefe(!winterAn(welt1, { datum: tag(2026, 7, 1) }), 'winterAn im Juli ohne Parameter sollte false sein');
pruefe(!winterAn(welt2, { datum: tag(2026, 12, 24), suche: '?winter' }), 'winterAn für welt-2 sollte false sein (kein winter-Block)');

// ---------- Karte ----------
const ebene = (karte, name) => karte.layers.find((l) => l.name === name);
for (const name of ['winter-boden', 'winter-objekte', 'winter-kollision']) {
  const e = ebene(karte1, name);
  pruefe(e?.type === 'tilelayer' && e.visible === false, `welt-1-karte.json: Ebene ${name} fehlt oder ist sichtbar`);
  pruefe(!ebene(karte2, name), `welt-2-karte.json: Ebene ${name} sollte es nicht geben`);
}
pruefe(!ebene(karte2, 'winter'), 'welt-2-karte.json: Gruppe winter sollte es nicht geben');
// Reihenfolge: Schnee direkt über dem Boden (unter den Wegen), verschneite Objekte direkt nach den Objekten
const namen = karte1.layers.map((l) => l.name);
pruefe(namen.indexOf('winter-boden') === namen.indexOf('boden') + 1 && namen.indexOf('winter-boden') < namen.indexOf('wege'),
  `welt-1-karte.json: winter-boden muss zwischen boden und wege liegen (${namen.join(', ')})`);
pruefe(namen.indexOf('winter-objekte') === namen.indexOf('objekte') + 1, 'welt-1-karte.json: winter-objekte muss nach objekte liegen');
const gruppe = ebene(karte1, 'winter');
pruefe(gruppe?.type === 'objectgroup', 'welt-1-karte.json: Gruppe winter fehlt');
for (const name of ['schneemann', 'geschenk']) {
  const anzahl = gruppe?.objects.filter((o) => o.name === name).length ?? 0;
  pruefe(anzahl === 1, `welt-1-karte.json: genau ein ${name} erwartet, gefunden ${anzahl}`);
}
const imWinter = winterAusTiled(karte1);
pruefe(imWinter.geschenk?.id === geschenk.id, `Geschenk-Id der Karte (${imWinter.geschenk?.id}) passt nicht zu welt-1.json (${geschenk.id})`);
const leer = winterAusTiled(karte2);
pruefe(leer.schneemann === null && leer.geschenk === null, 'winterAusTiled für welt-2 sollte nichts finden');

// ---------- Winter-Raster ----------
if (imWinter.schneemann && imWinter.geschenk) {
  const { schneemann, geschenk: g } = imWinter;
  const sommer = rasterAusTiled(karte1);
  const kalt = rasterAusTiled(karte1, { winter: true });
  const text = (f) => `(${f.x}|${f.y})`;
  for (const [feld, was] of [[schneemann, 'Schneemann'], [g.feld, 'Geschenk']]) {
    pruefe(!kalt.begehbar(feld.x, feld.y), `${was} ${text(feld)} sollte im Winter gesperrt sein`);
    pruefe(sommer.begehbar(feld.x, feld.y), `${was} ${text(feld)} sollte ohne Winter frei sein`);
  }
  const index = (f) => f.y * karte1.width + f.x;
  pruefe(ebene(karte1, 'winter-boden').data[index(schneemann)] !== 0, `Unter dem Schneemann ${text(schneemann)} liegt kein Schnee`);
  // Das Geschenk liegt auf Wiese: dort ist im Grundraster nichts im Weg, kein Ort und kein Ding
  pruefe(ebene(karte1, 'objekte').data[index(g.feld)] === 0 && ebene(karte1, 'wege').data[index(g.feld)] === 0,
    `Das Geschenk ${text(g.feld)} liegt nicht auf Wiese`);
  pruefe(g.eingang.x === g.feld.x && g.eingang.y === g.feld.y + 1, 'Der Geschenk-Eingang sollte das Feld darunter sein');
  pruefe(kalt.begehbar(g.eingang.x, g.eingang.y), `Geschenk-Eingang ${text(g.eingang)} ist nicht begehbar`);
  const orte = orteAusTiled(karte1);
  const start = orte.find((o) => o.id === 'start').eingang;
  const weg = findeWeg(kalt, start, g.eingang);
  pruefe(weg && weg.length <= 12, `Geschenk vom Start in höchstens 12 Schritten erwartet, es sind ${weg?.length ?? 'keine'}`);
  if (weg) console.log(`  Geschenk: ${weg.length} Schritte von Lias Haus`);
  pruefe(orte.length === 6, `erwartet 6 Orte, gefunden ${orte.length}`);
  for (const ort of orte) pruefe(findeWeg(kalt, start, ort.eingang), `${ort.id} ist im Winter nicht erreichbar`);
  // Kein Ort und kein Eingang liegt unter Schneemann oder Geschenk
  for (const ort of orte) {
    for (const [feld, was] of [[schneemann, 'Schneemann'], [g.feld, 'Geschenk']]) {
      pruefe(ort.eingang.x !== feld.x || ort.eingang.y !== feld.y, `${was} steht vor der Tür von ${ort.id}`);
    }
  }
}

if (fehler.length) {
  console.error(`${fehler.length} Fehler im Winter:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log('Winter: alles in Ordnung.');
