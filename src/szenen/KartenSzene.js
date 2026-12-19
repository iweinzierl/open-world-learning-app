import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeFigur } from '../figur.js';
import { rasterAusTiled } from '../karte/wegsuche.js';
import { orteAusTiled, bestimmeZiel } from '../karte/ziel.js';
import { SPIELBARE_DUNGEONS } from './DungeonSzene.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';
import { erzeugeMuenzzaehler } from '../ui/muenzzaehler.js';

// So schnell läuft Lia: Millisekunden pro Feld (4 Felder pro Sekunde).
const SCHRITT_MS = 250;
// So hoch hüpft sie bei jedem Schritt (Pixel).
const HUEPFER = 2;
// So lange bleibt das Namensschild eines Ortes stehen.
const SCHILD_MS = 2500;

// Zeigt die Weltkarte. Antippen (oder Klicken) lässt Lia dorthin laufen (Issue #6).
// An der Tür eines spielbaren Dungeons öffnet der Knopf ▶ den Dungeon (Issue #7).
export class KartenSzene extends Phaser.Scene {
  constructor() {
    super('KartenSzene');
  }

  create({ weltId, ortId = 'start' }) {
    this.weltId = weltId;
    const daten = INHALTE.welten[weltId];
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
    this.karte = karte;
    this.welt = daten.welt;

    // Wegsuche arbeitet auf den Kartendaten, ohne Phaser
    this.raster = rasterAusTiled(daten.karte);
    this.orte = orteAusTiled(daten.karte);

    // Lia steht vor ihrem Haus oder vor dem Ort, aus dem sie gerade kommt
    const start = (this.orte.find((o) => o.id === ortId) ?? this.orte.find((o) => o.id === 'start')).eingang;
    this.feld = { ...start }; // Feld, auf dem Lia steht oder zu dem sie gerade läuft
    this.weg = [];
    this.laeuft = false;
    this.zielOrt = null;

    const mitte = this.feldMitte(start);
    this.figur = erzeugeFigur(this, mitte.x, mitte.y, INHALTE.figur);
    this.figur.setDepth(10);

    this.zielMarke = this.erzeugeZielMarke();
    this.schild = null;

    this.input.on('pointerdown', (zeiger, getroffen) => {
      if (getroffen.length === 0) this.angetippt(zeiger); // Knöpfe haben Vorrang
    });
    this.muenzzaehler = erzeugeMuenzzaehler(this, this.registry.get('spielstand').muenzen);
    this.cameras.main.setBounds(0, 0, karte.widthInPixels, karte.heightInPixels);
  }

  feldMitte(feld) {
    return {
      x: feld.x * this.karte.tileWidth + this.karte.tileWidth / 2,
      y: feld.y * this.karte.tileHeight + this.karte.tileHeight / 2,
    };
  }

  angetippt(zeiger) {
    const feld = this.karte.worldToTileXY(zeiger.worldX, zeiger.worldY);
    if (!this.raster.imFeld(feld.x, feld.y)) return;

    // Läuft Lia gerade, plant sie ab dem Feld, auf das sie zuläuft, neu.
    const { ziel, weg, ort } = bestimmeZiel(this.raster, this.orte, this.feld, { x: feld.x, y: feld.y });
    this.weg = weg;
    this.zielOrt = ort;
    this.versteckeSchild();

    if (weg.length === 0 && !this.laeuft) {
      this.zielMarke.setVisible(false);
      if (ort) this.zeigeSchild(ort);
      return;
    }
    this.zeigeZielMarke(ziel);
    if (!this.laeuft) this.naechsterSchritt();
  }

  naechsterSchritt() {
    const feld = this.weg.shift();
    if (!feld) {
      this.laeuft = false;
      this.zielMarke.setVisible(false);
      if (this.zielOrt) this.zeigeSchild(this.zielOrt);
      return;
    }
    this.laeuft = true;
    const richtung = feld.x - this.feld.x;
    if (richtung !== 0) for (const teil of this.figur.list) teil.setFlipX(richtung < 0);
    this.feld = feld;
    const mitte = this.feldMitte(feld);
    this.tweens.add({
      targets: this.figur,
      x: mitte.x,
      y: mitte.y,
      duration: SCHRITT_MS,
      onUpdate: (tween) => {
        const hoehe = -Math.round(Math.sin(tween.progress * Math.PI) * HUEPFER);
        for (const teil of this.figur.list) teil.y = hoehe;
      },
      onComplete: () => this.naechsterSchritt(),
    });
  }

  erzeugeZielMarke() {
    const marke = this.add.container(0, 0).setDepth(5).setVisible(false);
    const ring = this.add.ellipse(0, 4, 12, 6).setStrokeStyle(1.5, 0xfff2a8);
    const punkt = this.add.ellipse(0, 4, 4, 2, 0xfff2a8);
    marke.add([ring, punkt]);
    this.tweens.add({
      targets: ring, scaleX: 0.6, scaleY: 0.6, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });
    return marke;
  }

  zeigeZielMarke(feld) {
    const mitte = this.feldMitte(feld);
    this.zielMarke.setPosition(mitte.x, mitte.y).setVisible(true);
  }

  // Namensschild über dem Gebäude, z. B. "Lese-Höhle"
  zeigeSchild(ort) {
    this.versteckeSchild();
    const breite = this.karte.widthInPixels;
    const kachel = this.karte.tileHeight;
    const text = this.add.text(0, 0, ort.titel, {
      fontFamily: 'Verdana, sans-serif', fontSize: '10px', fontStyle: 'bold', color: '#3b2a1a',
    }).setOrigin(0.5);
    const rand = 4;
    const kasten = this.add.rectangle(0, 0, text.width + 2 * rand, text.height + rand, 0xfff6dc)
      .setStrokeStyle(1, 0x3b2a1a);
    const b = ort.bereich;
    let x = (b.links + b.breite / 2) * this.karte.tileWidth;
    let y = b.oben * kachel - kasten.height / 2 - 1;
    // Am Kartenrand (z. B. Tor ganz oben) kommt das Schild unter das Gebäude.
    if (y - kasten.height / 2 < 0) y = (b.oben + b.hoehe) * kachel + kachel + kasten.height / 2;
    x = Phaser.Math.Clamp(x, kasten.width / 2 + 1, breite - kasten.width / 2 - 1);
    this.schild = this.add.container(Math.round(x), Math.round(y), [kasten, text]).setDepth(20);
    this.schild.setScale(0.6);
    this.tweens.add({ targets: this.schild, scale: 1, duration: 180, ease: 'Back.easeOut' });

    const lernbereich = this.welt.orte.find((o) => o.id === ort.id)?.lernbereich;
    if (SPIELBARE_DUNGEONS.has(lernbereich)) {
      // Knopf ▶ neben dem Schild; das Schild bleibt stehen, bis sie woanders hintippt
      const knopf = erzeugeKnopf(this, kasten.width / 2 + 16, 0, 26, 26, '▶', () => {
        this.scene.start('DungeonSzene', { weltId: this.weltId, ortId: ort.id });
      }, { schrift: 13, farben: FARBEN.aktion, radius: 13 });
      this.schild.add(knopf);
      if (this.schild.x + kasten.width / 2 + 36 > breite) this.schild.x = breite - kasten.width / 2 - 36;
      this.tweens.add({ targets: knopf, scale: 1.15, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return;
    }
    const schild = this.schild;
    this.time.delayedCall(SCHILD_MS, () => { if (this.schild === schild) this.versteckeSchild(); });
  }

  versteckeSchild() {
    if (!this.schild) return;
    this.schild.destroy();
    this.schild = null;
  }
}
