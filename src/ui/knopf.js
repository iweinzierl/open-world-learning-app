// Großer, runder Knopf zum Antippen: abgerundetes Rechteck mit Text in der Mitte.
// knopf.setFarben({ fuellung, rand, text }) färbt ihn um, knopf.sperre() macht ihn untätig.

import { klang } from './klang.js';

export const FARBEN = {
  normal: { fuellung: 0xfff6dc, rand: 0x6b4a2b, text: '#3b2a1a' },
  richtig: { fuellung: 0x8fd16a, rand: 0x3e7d2a, text: '#1f3d14' },
  falsch: { fuellung: 0xc9c2b6, rand: 0x8d867a, text: '#7a7368' },
  aktion: { fuellung: 0xf5b800, rand: 0x8a5a00, text: '#3b2a1a' },
};

export function erzeugeKnopf(szene, x, y, breite, hoehe, beschriftung, beiAntippen, optionen = {}) {
  const { schrift = 24, farben = FARBEN.normal, radius = 8, schriftart = 'Verdana, sans-serif' } = optionen;
  const grafik = szene.add.graphics();
  const text = szene.add.text(0, 0, beschriftung, {
    fontFamily: schriftart, fontSize: schrift + 'px', fontStyle: 'bold', color: farben.text, align: 'center',
  }).setOrigin(0.5);
  const knopf = szene.add.container(x, y, [grafik, text]);
  knopf.setSize(breite, hoehe);
  knopf.text = text;

  knopf.setFarben = (f) => {
    grafik.clear();
    grafik.fillStyle(f.rand, 1).fillRoundedRect(-breite / 2, -hoehe / 2 + 2, breite, hoehe, radius);
    grafik.fillStyle(f.fuellung, 1).fillRoundedRect(-breite / 2, -hoehe / 2, breite, hoehe - 1, radius);
    grafik.lineStyle(1.5, f.rand, 1).strokeRoundedRect(-breite / 2, -hoehe / 2, breite, hoehe - 1, radius);
    text.setColor(f.text);
    return knopf;
  };
  knopf.setFarben(farben);

  knopf.setInteractive({ useHandCursor: true });
  knopf.on('pointerdown', () => {
    if (!knopf.aktiv) return;
    szene.tweens.add({ targets: knopf, scale: 0.94, duration: 60, yoyo: true });
    klang().spiele('tick');
    beiAntippen(knopf);
  });
  knopf.aktiv = true;
  knopf.sperre = () => { knopf.aktiv = false; knopf.disableInteractive(); return knopf; };
  return knopf;
}
