import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeFigur } from '../figur.js';

// Zeigt die Weltkarte und setzt die Figur vor ihr Haus. Laufen kommt mit Issue #6.
export class KartenSzene extends Phaser.Scene {
  constructor() {
    super('KartenSzene');
  }

  create({ weltId }) {
    const karte = this.make.tilemap({ key: 'karte-' + weltId });
    const tilesetDaten = karte.tilesets[0];
    const tileset = karte.addTilesetImage(
      tilesetDaten.name, 'welt-kacheln', tilesetDaten.tileWidth, tilesetDaten.tileHeight,
      tilesetDaten.tileMargin, tilesetDaten.tileSpacing,
    );
    for (const ebene of karte.layers) {
      const layer = karte.createLayer(ebene.name, tileset, 0, 0);
      if (ebene.name === 'kollision') layer.setVisible(false);
    }

    // Orte merken (für Laufen und Dungeons in späteren Issues)
    this.orte = new Map(karte.getObjectLayer('orte').objects.map((o) => [o.name, o]));
    this.kollision = karte.getLayer('kollision');

    const start = this.orte.get('start');
    this.figur = erzeugeFigur(this, start.x, start.y, INHALTE.figur);

    this.welt = INHALTE.welten[weltId].welt;
    this.cameras.main.setBounds(0, 0, karte.widthInPixels, karte.heightInPixels);
  }
}
