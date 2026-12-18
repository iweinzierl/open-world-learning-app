import Phaser from 'phaser';
import { LadeSzene } from './szenen/LadeSzene.js';
import { KartenSzene } from './szenen/KartenSzene.js';
import { DungeonSzene } from './szenen/DungeonSzene.js';

// Die Spielfläche ist so groß wie die Karte (24 x 16 Kacheln à 16 Pixel)
// und wird auf den Bildschirm hochskaliert, mit scharfen Pixeln.
const config = {
  type: Phaser.AUTO,
  parent: 'spiel',
  width: 384,
  height: 256,
  backgroundColor: '#2d3b2d',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  scene: [LadeSzene, KartenSzene, DungeonSzene],
};

const spiel = new Phaser.Game(config);

// Zum Ausprobieren in der Browser-Konsole
if (import.meta.env.DEV) window.spiel = spiel;
