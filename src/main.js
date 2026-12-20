import Phaser from 'phaser';
import { LadeSzene } from './szenen/LadeSzene.js';
import { KartenSzene } from './szenen/KartenSzene.js';
import { DungeonSzene } from './szenen/DungeonSzene.js';
import { KioskSzene } from './szenen/KioskSzene.js';
import { SchrankSzene } from './szenen/SchrankSzene.js';
import { browserSpeicher } from './spielstand/spielstand.js';
import { erzeugeSpielstand } from './spielstand/server.js';
import { zeigeAnmeldung } from './anmeldung.js';
import { ladeLeseschrift } from './ui/schrift.js';
import { klang } from './ui/klang.js';
import { INHALTE } from './inhalte.js';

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
  scene: [LadeSzene, KartenSzene, DungeonSzene, KioskSzene, SchrankSzene],
};

// Spielstand vom Server, wenn einer da ist (Issue #11), sonst nur auf diesem Gerät.
// Ist das Tablet noch nicht angemeldet, kommt erst die Anmeldeseite (Issue #13).
const [spielstand] = await Promise.all([
  erzeugeSpielstand(browserSpeicher(), { anmeldung: zeigeAnmeldung }),
  ladeLeseschrift(), // Andika für die Lese-Höhle (Issue #17)
]);

// Geräusche und Musik (Issue #29): Tablets spielen Ton erst nach einer Berührung
klang(INHALTE.klang);
document.addEventListener('pointerdown', () => klang().entsperre(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') klang().pausiere(); });

const spiel = new Phaser.Game(config);
spiel.registry.set('spielstand', spielstand);

// Liegengebliebene Ergebnisse nachschicken, sobald das WLAN wieder da ist, und sonst jede Minute
if (spielstand.mitServer) {
  window.addEventListener('online', () => spielstand.sende());
  setInterval(() => spielstand.sende(), 60000);
  // Tablet entsperrt oder Tab wieder offen (Issue #22): Stand vom Server holen, aber nicht mitten im Level
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !spiel.scene.isActive('KartenSzene')) return;
    if (await spielstand.aktualisiere()) spiel.events.emit('spielstand-neu');
  });
}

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
if (import.meta.env.DEV) {
  window.spiel = spiel;
  window.klang = klang();
}
