// Setzt die Spielfigur aus den Ebenen in content/figur.json zusammen.
// Jede Ebene (Körper, Hose, Oberteil, Haare, Hut ...) ist ein eigenes Bild im Container,
// damit Kiosk-Artikel später einfach als weitere Ebene dazukommen.

export const FIGUREN_TEXTUR = 'figuren';

function bildNummer(teil, spalten) {
  return teil.zeile * spalten + teil.spalte;
}

export function erzeugeFigur(szene, x, y, figur) {
  const textur = szene.textures.get(FIGUREN_TEXTUR);
  const schritt = figur.spritesheet.kachel + figur.spritesheet.abstand;
  const spalten = Math.floor((textur.getSourceImage().width + figur.spritesheet.abstand) / schritt);
  const container = szene.add.container(x, y);
  for (const name of figur.reihenfolge) {
    const teil = figur.ebenen[name];
    if (!teil) continue;
    const bild = szene.add.image(0, 0, FIGUREN_TEXTUR, bildNummer(teil, spalten));
    bild.setName(name);
    container.add(bild);
  }
  container.setName(figur.name);
  container.setSize(figur.spritesheet.kachel, figur.spritesheet.kachel);
  return container;
}

