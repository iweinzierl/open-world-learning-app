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

// Kindersicher tippen (Issue #10): kein Menü bei langem Drücken, kein Zoom durch Doppeltippen oder zwei Finger
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari: Zoom mit zwei Fingern
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// Beim ersten Antippen in den Vollbildmodus, wo der Browser das kann (z. B. Chrome auf Android).
// Als Web-App vom Home-Bildschirm läuft das Spiel ohnehin im Vollbild.
const alsWebApp = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
const vollbild = () => {
  const el = document.documentElement;
  if (!alsWebApp && !document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => { /* nicht erlaubt: weiter ohne */ });
  }
};
if (!import.meta.env.DEV) document.addEventListener('pointerup', vollbild, { once: true });

// Zum Ausprobieren in der Browser-Konsole
if (import.meta.env.DEV) window.spiel = spiel;
