// Wegsuche auf der Weltkarte, ohne Phaser (läuft auch in Node für die Tests).
// Ein Feld ist {x, y} in Kacheln. Lia läuft nur waagerecht und senkrecht.

const RICHTUNGEN = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Baut aus der Tiled-Karte ein Raster: blockiert ist jedes Feld der Ebene "kollision" mit Kachel.
// Im Winter (Issue #82) gilt "winter-kollision", dort sind zusätzlich Schneemann und Geschenk im Weg.
export function rasterAusTiled(tiled, { winter = false } = {}) {
  const winterEbene = winter ? tiled.layers.find((l) => l.name === 'winter-kollision') : null;
  const ebene = winterEbene ?? tiled.layers.find((l) => l.name === 'kollision');
  if (!ebene) throw new Error('Die Karte hat keine Ebene "kollision".');
  return erzeugeRaster(tiled.width, tiled.height, ebene.data.map((gid) => gid !== 0));
}

export function erzeugeRaster(breite, hoehe, blockiert) {
  return {
    breite,
    hoehe,
    imFeld: (x, y) => x >= 0 && y >= 0 && x < breite && y < hoehe,
    begehbar(x, y) {
      return this.imFeld(x, y) && !blockiert[y * breite + x];
    },
  };
}

const schluessel = (x, y) => y * 10000 + x;

// Breitensuche ab start. Liefert für jedes erreichbare Feld den Vorgänger und die Schrittzahl.
export function erreichbareFelder(raster, start) {
  const info = new Map([[schluessel(start.x, start.y), { feld: start, vorher: null, schritte: 0 }]]);
  const schlange = [start];
  for (let i = 0; i < schlange.length; i++) {
    const feld = schlange[i];
    const schritte = info.get(schluessel(feld.x, feld.y)).schritte + 1;
    for (const [dx, dy] of RICHTUNGEN) {
      const x = feld.x + dx;
      const y = feld.y + dy;
      const k = schluessel(x, y);
      if (info.has(k) || !raster.begehbar(x, y)) continue;
      const neu = { x, y };
      info.set(k, { feld: neu, vorher: feld, schritte });
      schlange.push(neu);
    }
  }
  return info;
}

function wegAus(info, ziel) {
  const weg = [];
  let eintrag = info.get(schluessel(ziel.x, ziel.y));
  while (eintrag && eintrag.vorher) {
    weg.push(eintrag.feld);
    eintrag = info.get(schluessel(eintrag.vorher.x, eintrag.vorher.y));
  }
  return weg.reverse();
}

// Kürzester Weg von start nach ziel: Liste der Felder ohne start, mit ziel.
// Leere Liste, wenn start == ziel; null, wenn ziel nicht erreichbar ist.
export function findeWeg(raster, start, ziel) {
  const info = erreichbareFelder(raster, start);
  if (!info.has(schluessel(ziel.x, ziel.y))) return null;
  return wegAus(info, ziel);
}

// Das erreichbare Feld, das dem Wunschfeld am nächsten liegt (Luftlinie),
// bei Gleichstand das mit dem kürzeren Weg. Liefert {feld, weg}.
export function naechsterErreichbarerPunkt(raster, start, wunsch) {
  const info = erreichbareFelder(raster, start);
  let bestes = null;
  for (const eintrag of info.values()) {
    const { x, y } = eintrag.feld;
    const abstand = (x - wunsch.x) ** 2 + (y - wunsch.y) ** 2;
    if (!bestes || abstand < bestes.abstand
      || (abstand === bestes.abstand && eintrag.schritte < bestes.schritte)) {
      bestes = { abstand, schritte: eintrag.schritte, feld: eintrag.feld };
    }
  }
  return { feld: bestes.feld, weg: wegAus(info, bestes.feld) };
}
