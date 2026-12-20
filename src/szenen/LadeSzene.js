import Phaser from 'phaser';
import { INHALTE, BILDER } from '../inhalte.js';
import { FIGUREN_TEXTUR } from '../figur.js';
import { erzeugeMuenzTextur } from '../ui/muenzzaehler.js';
import { Spielstand, browserSpeicher } from '../spielstand/spielstand.js';
import { startWelt, WELT_SCHLUESSEL } from '../spielstand/tor.js';

// Lädt Grafiken und Karte und zeigt dabei einen Ladebalken.
export class LadeSzene extends Phaser.Scene {
  constructor() {
    super('LadeSzene');
  }

  preload() {
    const { width, height } = this.scale;
    const rahmen = this.add.rectangle(width / 2, height / 2, 202, 14).setStrokeStyle(2, 0xffffff);
    const balken = this.add.rectangle(width / 2 - 99, height / 2, 0, 10, 0x7cc242).setOrigin(0, 0.5);
    this.load.on('progress', (anteil) => { balken.width = 198 * anteil; });
    this.load.once('complete', () => { rahmen.destroy(); balken.destroy(); });

    const figur = INHALTE.figur.spritesheet;
    this.load.spritesheet(FIGUREN_TEXTUR, BILDER.figuren, {
      frameWidth: figur.kachel, frameHeight: figur.kachel, spacing: figur.abstand,
    });
    this.load.image('welt-kacheln', BILDER.welt);
    this.load.spritesheet('haustiere', BILDER.haustiere, { frameWidth: 16, frameHeight: 16, spacing: 1 });
    // Dieselben Kacheln einzeln, für Bilder außerhalb der Karte (z. B. im Dungeon)
    this.load.spritesheet('welt-einzeln', BILDER.welt, { frameWidth: 16, frameHeight: 16, spacing: 1 });
    for (const [id, { karte }] of Object.entries(INHALTE.welten)) {
      this.load.tilemapTiledJSON('karte-' + id, karte);
    }
  }

  create() {
    erzeugeMuenzTextur(this);
    // Ein Spielstand für das ganze Spiel; main.js legt ihn an (Server oder Browser)
    if (!this.registry.has('spielstand')) this.registry.set('spielstand', new Spielstand(browserSpeicher()));
    // ?welt=2 zum Ausprobieren, sonst die Welt vom letzten Mal, wenn das Tor dorthin offen ist (Issue #32, #33)
    let gespeichert = null;
    try { gespeichert = globalThis.localStorage?.getItem(WELT_SCHLUESSEL); } catch { /* egal */ }
    const weltId = startWelt({
      suche: globalThis.location?.search, gespeichert, spielstand: this.registry.get('spielstand'), welten: INHALTE.welten,
    });
    this.scene.start('KartenSzene', { weltId });
  }
}
