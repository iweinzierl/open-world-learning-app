// Entscheidet, wohin Lia läuft, wenn ein Feld angetippt wird (ohne Phaser).
import { findeWeg, naechsterErreichbarerPunkt } from './wegsuche.js';

const wert = (objekt, name) => objekt.properties?.find((p) => p.name === name)?.value;

// Orte aus der Ebene "orte" der Tiled-Karte: Eingang (Feld vor der Tür) und Gebäudebereich.
export function orteAusTiled(tiled) {
  const ebene = tiled.layers.find((l) => l.name === 'orte');
  return ebene.objects.map((o) => {
    const links = wert(o, 'links_x');
    const oben = wert(o, 'oben_y');
    return {
      id: o.name,
      titel: wert(o, 'titel'),
      eingang: { x: Math.floor(o.x / tiled.tilewidth), y: Math.floor(o.y / tiled.tileheight) },
      bereich: { links, oben, breite: wert(o, 'breite'), hoehe: wert(o, 'hoehe') },
    };
  });
}

function ortAn(orte, feld) {
  return orte.find(({ bereich: b }) => feld.x >= b.links && feld.x < b.links + b.breite
    && feld.y >= b.oben && feld.y < b.oben + b.hoehe) ?? null;
}

// Liefert {ziel, weg, ort}: ort ist gesetzt, wenn ein Gebäude oder das Tor angetippt wurde.
// weg ist die Liste der Felder bis zum Ziel (leer, wenn Lia schon dort steht).
export function bestimmeZiel(raster, orte, start, angetippt) {
  const ort = ortAn(orte, angetippt);
  if (ort) {
    const weg = findeWeg(raster, start, ort.eingang);
    if (weg) return { ziel: ort.eingang, weg, ort };
  }
  if (raster.begehbar(angetippt.x, angetippt.y)) {
    const weg = findeWeg(raster, start, angetippt);
    if (weg) return { ziel: angetippt, weg, ort: null };
  }
  const { feld, weg } = naechsterErreichbarerPunkt(raster, start, angetippt);
  return { ziel: feld, weg, ort: null };
}
