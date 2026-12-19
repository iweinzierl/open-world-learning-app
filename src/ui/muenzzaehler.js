// Münzzähler oben rechts (Issue #9): goldene Münze und Zahl auf einem hellen Schild.

export const MUENZ_TEXTUR = 'muenze';

// Zeichnet die Münze einmal als Textur (12 x 12 Pixel), damit kein Bild nötig ist.
export function erzeugeMuenzTextur(szene) {
  if (szene.textures.exists(MUENZ_TEXTUR)) return;
  const g = szene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x8a5a00, 1).fillCircle(6, 6, 6);     // Rand
  g.fillStyle(0xf5b800, 1).fillCircle(6, 6, 5);     // Münze
  g.fillStyle(0xffd84a, 1).fillCircle(6, 6, 3.5);   // Prägung
  g.fillStyle(0xfff3b0, 1).fillRect(3, 3, 2, 2);    // Glanz
  g.generateTexture(MUENZ_TEXTUR, 12, 12);
  g.destroy();
}

export function erzeugeMuenzzaehler(szene, anfang) {
  const rechts = szene.scale.width - 6;
  const zaehler = szene.add.container(0, 0).setDepth(30);
  const hintergrund = szene.add.graphics();
  const muenze = szene.add.image(0, 0, MUENZ_TEXTUR).setScale(1.5);
  const text = szene.add.text(0, 0, '', {
    fontFamily: 'Verdana, sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#3b2a1a',
  }).setOrigin(0, 0.5);
  zaehler.add([hintergrund, muenze, text]);
  zaehler.wert = anfang;

  // Breite passt sich der Zahl an, rechte Kante bleibt stehen
  const zeichne = () => {
    text.setText(String(zaehler.wert));
    const breite = 14 + 18 + text.width + 8;
    const links = rechts - breite;
    hintergrund.clear();
    hintergrund.fillStyle(0x6b4a2b, 1).fillRoundedRect(links, 5, breite, 22, 11);
    hintergrund.fillStyle(0xfff6dc, 1).fillRoundedRect(links, 4, breite, 21, 11);
    muenze.setPosition(links + 14, 15);
    text.setPosition(links + 26, 15);
  };
  zeichne();

  zaehler.setWert = (wert) => { zaehler.wert = wert; zeichne(); };
  zaehler.plus = (anzahl = 1) => {
    zaehler.wert += anzahl;
    zeichne();
    szene.tweens.killTweensOf(muenze);
    muenze.setScale(1.5);
    szene.tweens.add({ targets: muenze, scale: 2, duration: 80, yoyo: true });
  };
  // Wohin fliegende Münzen sollen
  zaehler.ziel = () => ({ x: muenze.x, y: muenze.y });
  return zaehler;
}
