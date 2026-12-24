#!/usr/bin/env node
// Prüft Wegsuche und Zielwahl auf den Karten von Welt 1 (Issue #6) und Welt 2 (Issue #33),
// Welt 1 auch im Winter mit Schneemann und Geschenk im Weg (Issue #82).
// Aufruf im Repo-Ordner:  node tools/karte/pruefe-wegsuche.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { rasterAusTiled, erzeugeRaster, findeWeg, erreichbareFelder } from '../../src/karte/wegsuche.js';
import { orteAusTiled, bestimmeZiel } from '../../src/karte/ziel.js';
import { winterAusTiled } from '../../src/karte/winter.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const lade = (pfad) => JSON.parse(readFileSync(join(REPO, pfad), 'utf8'));

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const gleich = (a, b) => a.x === b.x && a.y === b.y;
const text = (f) => `(${f.x}|${f.y})`;

// Ein Weg ist gültig, wenn jeder Schritt genau ein Feld weit geht und nur begehbare Felder betritt.
function pruefeWeg(raster, weg, von, beschreibung) {
  let vorher = von;
  for (const feld of weg) {
    const schritt = Math.abs(feld.x - vorher.x) + Math.abs(feld.y - vorher.y);
    pruefe(schritt === 1, `${beschreibung}: Sprung von ${text(vorher)} nach ${text(feld)}`);
    pruefe(raster.begehbar(feld.x, feld.y), `${beschreibung}: ${text(feld)} ist nicht begehbar`);
    vorher = feld;
  }
}

function pruefeWelt(weltId, { winter = false } = {}) {
  const tiled = lade(`content/welten/${weltId}-karte.json`);
  const welt = lade(`content/welten/${weltId}.json`);
  const raster = rasterAusTiled(tiled, { winter });
  const orte = orteAusTiled(tiled);
  const start = orte.find((o) => o.id === 'start').eingang;
  // Wie KartenSzene: im Winter ist das Geschenk ein weiteres Ziel beim Antippen, aber kein Ort
  const geschenk = winter ? winterAusTiled(tiled).geschenk : null;
  pruefe(!winter || geschenk, `${weltId}: im Winter fehlt das Geschenk`);
  const ziele = geschenk
    ? [...orte, { id: 'geschenk', eingang: geschenk.eingang, bereich: { links: geschenk.feld.x, oben: geschenk.feld.y, breite: 1, hoehe: 1 } }]
    : orte;
  if (winter) weltId = `${weltId} (Winter)`;
  pruefe(tiled.properties?.find((p) => p.name === 'welt')?.value === welt.id, `${weltId}: Karte gehört zu einer anderen Welt`);
  // Jedes Tor nennt eine Welt und einen Ort dort, an dem Lia ankommt
  for (const tor of welt.orte.filter((o) => o.art === 'tor')) {
    const ziel = lade(`content/welten/${tor.ziel}.json`);
    pruefe(ziel.orte.some((o) => o.id === tor.zielOrt), `${weltId} ${tor.id}: Ankunft ${tor.zielOrt} fehlt in ${tor.ziel}`);
  }
  // ---------- Orte ----------
  pruefe(orte.length === 6, `${weltId}: erwartet 6 Orte, gefunden ${orte.length}`);
  const erreichbar = erreichbareFelder(raster, start);
  for (const ort of orte) {
    pruefe(Number.isInteger(ort.bereich.links) && ort.bereich.breite > 0 && ort.bereich.hoehe > 0,
      `${weltId} ${ort.id}: Bereich fehlt in der Karte (Generator neu laufen lassen)`);
    pruefe(raster.begehbar(ort.eingang.x, ort.eingang.y), `${weltId} ${ort.id}: Eingang ist nicht begehbar`);
    const weg = findeWeg(raster, start, ort.eingang);
    pruefe(weg !== null, `${weltId} ${ort.id}: vom Start aus nicht erreichbar`);
    if (weg) {
      pruefeWeg(raster, weg, start, `Weg zu ${ort.id}`);
      console.log(`  ${weltId} ${ort.titel.padEnd(14)} ${String(weg.length).padStart(2)} Schritte`);
    }
  }
  // Jedes Feld eines Gebäudes (und das Geschenk) führt zu seinem Eingang
  for (const ort of ziele) {
    const b = ort.bereich;
    for (let y = b.oben; y < b.oben + b.hoehe; y++) {
      for (let x = b.links; x < b.links + b.breite; x++) {
        const z = bestimmeZiel(raster, ziele, start, { x, y });
        pruefe(z.ort?.id === ort.id && gleich(z.ziel, ort.eingang),
          `${weltId}: Antippen von ${text({ x, y })} sollte zu ${ort.id} führen`);
      }
    }
  }

  // ---------- Jedes Feld der Karte antippen ----------
  let gebaeude = 0;
  let umgeleitet = 0;
  for (let y = 0; y < raster.hoehe; y++) {
    for (let x = 0; x < raster.breite; x++) {
      const z = bestimmeZiel(raster, ziele, start, { x, y });
      const beschreibung = `${weltId}: Antippen ${text({ x, y })}`;
      pruefe(z.weg !== null, `${beschreibung}: kein Weg`);
      pruefeWeg(raster, z.weg, start, beschreibung);
      const ende = z.weg.length ? z.weg[z.weg.length - 1] : start;
      pruefe(gleich(ende, z.ziel), `${beschreibung}: Weg endet nicht am Ziel`);
      const kuerzest = erreichbar.get(z.ziel.y * 10000 + z.ziel.x)?.schritte;
      pruefe(z.weg.length === kuerzest, `${beschreibung}: Weg ist nicht der kürzeste`);
      if (z.ort) gebaeude++;
      else if (!gleich(z.ziel, { x, y })) umgeleitet++;
      if (!z.ort && raster.begehbar(x, y) && erreichbar.has(y * 10000 + x)) {
        pruefe(gleich(z.ziel, { x, y }), `${beschreibung}: freies Feld, aber anderes Ziel`);
      }
    }
  }
  console.log(`  ${weltId}: ${raster.breite * raster.hoehe} Felder angetippt: ${gebaeude} führen zu einem Ort, `
    + `${umgeleitet} zum nächsten erreichbaren Feld.`);
  return { raster, orte, start };
}

const { raster, orte, start } = pruefeWelt('welt-1');
pruefeWelt('welt-1', { winter: true });
pruefeWelt('welt-2');

// ---------- Einzelfälle ----------
const fall = (angetippt, erwartet, beschreibung) => {
  const z = bestimmeZiel(raster, orte, start, angetippt);
  pruefe(gleich(z.ziel, erwartet), `${beschreibung}: Ziel ${text(z.ziel)}, erwartet ${text(erwartet)}`);
};
fall(start, start, 'Antippen des eigenen Feldes');
pruefe(bestimmeZiel(raster, orte, start, start).weg.length === 0, 'Eigenes Feld: Weg sollte leer sein');
fall({ x: 16, y: 4 }, { x: 15, y: 4 }, 'Bach neben der Wiese');
fall({ x: 0, y: 0 }, { x: 1, y: 1 }, 'Baum in der Ecke');

// Abgeschnittenes Feld: Weg ist null, Zielwahl nimmt das nächste erreichbare Feld
const mini = erzeugeRaster(3, 1, [false, true, false]);
pruefe(findeWeg(mini, { x: 0, y: 0 }, { x: 2, y: 0 }) === null, 'Abgeschnittenes Ziel sollte null liefern');

if (fehler.length) {
  console.error(`\n${fehler.length} Fehler:`);
  for (const f of fehler.slice(0, 30)) console.error('  - ' + f);
  process.exit(1);
}
console.log('Wegsuche: alles in Ordnung.');
