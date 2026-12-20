// Setzt die Spielfigur aus den Ebenen in content/figur.json zusammen.
// Jede Ebene (Körper, Hose, Oberteil, Haare, Hut ...) ist ein eigenes Bild im Container,
// damit Kiosk-Artikel später einfach als weitere Ebene dazukommen.

export const FIGUREN_TEXTUR = 'figuren';

function bildNummer(teil, spalten) {
  return teil.zeile * spalten + teil.spalte;
}

function spaltenIm(szene, figur) {
  const textur = szene.textures.get(FIGUREN_TEXTUR);
  const schritt = figur.spritesheet.kachel + figur.spritesheet.abstand;
  return Math.floor((textur.getSourceImage().width + figur.spritesheet.abstand) / schritt);
}

// Bildnummer eines Teils (z. B. eines Kiosk-Artikels) im Figuren-Spritesheet
export function figurenBild(szene, figur, teil) {
  return bildNummer(teil, spaltenIm(szene, figur));
}

// Ein Teil der Figur als Bild. Meist aus dem Figuren-Spritesheet; teil.bild nennt ein anderes
// (z. B. 'haustiere' für den selbst gezeichneten Pilzhut, Issue #35), dort zählt nur die Spalte.
export function teilBild(szene, figur, teil, x = 0, y = 0) {
  if (teil.bild) return szene.add.image(x, y, teil.bild, teil.spalte);
  return szene.add.image(x, y, FIGUREN_TEXTUR, figurenBild(szene, figur, teil));
}

// Setzt eine Ebene neu (teil = { spalte, zeile }) oder nimmt sie weg (teil = null), z. B. zum Anprobieren im Kiosk.
// Die Ebenen bleiben in der Reihenfolge aus figur.reihenfolge.
export function setzeEbene(szene, container, figur, name, teil) {
  container.getByName(name)?.destroy();
  if (!teil) return;
  const bild = teilBild(szene, figur, teil).setName(name);
  const rang = figur.reihenfolge.indexOf(name);
  const nachher = container.list.findIndex((b) => figur.reihenfolge.indexOf(b.name) > rang);
  if (nachher === -1) container.add(bild);
  else container.addAt(bild, nachher);
}

export function erzeugeFigur(szene, x, y, figur) {
  const container = szene.add.container(x, y);
  for (const name of figur.reihenfolge) {
    const teil = figur.ebenen[name];
    if (!teil) continue;
    const bild = teilBild(szene, figur, teil);
    bild.setName(name);
    container.add(bild);
  }
  container.setName(figur.name);
  container.setSize(figur.spritesheet.kachel, figur.spritesheet.kachel);
  return container;
}

