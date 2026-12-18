import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeLevel } from '../aufgaben/aufgaben.js';
import { Level } from '../dungeon/level.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';

// Dungeons, die schon spielbar sind (Lese-Höhle und Schreib-Turm folgen in Phase 2).
export const SPIELBARE_DUNGEONS = new Set(['rechnen']);

// Beispielaufgaben auf den Sterne-Knöpfen
const BEISPIELE = {
  rechnen: { 1: '3 + 4', 2: '14 + 3', 3: '8 + 5' },
};

// Pause nach einer richtigen Antwort, bevor die nächste Aufgabe kommt
const PAUSE_RICHTIG_MS = 700;

const KACHEL_SPALTEN = 57; // Kenney Roguelike Base Pack
const kachel = (spalte, zeile) => zeile * KACHEL_SPALTEN + spalte;
const HOLZWAND = kachel(34, 17);
const MUEHLRAD = [[kachel(41, 18), kachel(42, 18)], [kachel(41, 19), kachel(42, 19)]];

const STERN = '★';
const SCHRIFT = 'Verdana, sans-serif';

// Ein Dungeon: Sterne wählen, 5 Aufgaben lösen, "Geschafft!", zurück zur Karte (Issue #7).
export class DungeonSzene extends Phaser.Scene {
  constructor() {
    super('DungeonSzene');
  }

  create({ weltId, ortId }) {
    this.weltId = weltId;
    this.ortId = ortId;
    const ort = INHALTE.welten[weltId].welt.orte.find((o) => o.id === ortId);
    this.dungeon = ort.lernbereich;
    this.titel = ort.name;
    this.inhalt = []; // alles, was beim Wechsel der Ansicht wieder weg muss

    this.zeichneHintergrund();
    erzeugeKnopf(this, 20, 20, 28, 28, '⌂', () => this.zurKarte(), { schrift: 18 });
    this.add.text(this.scale.width / 2, 20, this.titel, {
      fontFamily: SCHRIFT, fontSize: '16px', fontStyle: 'bold', color: '#3b2a1a',
    }).setOrigin(0.5);

    this.zeigeSternwahl();
  }

  zeichneHintergrund() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0xe9d8b4).setOrigin(0);
    for (let x = 0; x < width; x += 16) {
      this.add.image(x, height - 16, 'welt-einzeln', HOLZWAND).setOrigin(0);
    }
    MUEHLRAD.forEach((reihe, dy) => reihe.forEach((bild, dx) => {
      this.add.image(width - 40 + dx * 16, height - 48 + dy * 16, 'welt-einzeln', bild).setOrigin(0);
    }));
  }

  leere() {
    for (const teil of this.inhalt) teil.destroy();
    this.inhalt = [];
  }

  merke(...teile) {
    this.inhalt.push(...teile);
    return teile[0];
  }

  text(x, y, inhalt, groesse, farbe = '#3b2a1a') {
    return this.merke(this.add.text(x, y, inhalt, {
      fontFamily: SCHRIFT, fontSize: groesse + 'px', fontStyle: 'bold', color: farbe, align: 'center',
    }).setOrigin(0.5));
  }

  // ---------- Sterne wählen ----------

  zeigeSternwahl() {
    this.leere();
    const mitte = this.scale.width / 2;
    this.text(mitte, 56, 'Wie schwer soll es sein?', 16);
    [1, 2, 3].forEach((sterne, i) => {
      const x = mitte + (i - 1) * 118;
      const knopf = this.merke(erzeugeKnopf(this, x, 130, 104, 96, STERN.repeat(sterne), () => this.starteLevel(sterne), {
        schrift: 24, farben: { ...FARBEN.normal, text: '#e0a000' },
      }));
      knopf.text.setY(-16);
      const beispiel = this.add.text(0, 20, BEISPIELE[this.dungeon]?.[sterne] ?? '', {
        fontFamily: SCHRIFT, fontSize: '18px', fontStyle: 'bold', color: '#3b2a1a',
      }).setOrigin(0.5);
      knopf.add(beispiel);
    });
  }

  // ---------- Aufgaben ----------

  starteLevel(sterne) {
    this.level = new Level(this.dungeon, sterne, erzeugeLevel(this.dungeon, sterne, INHALTE.aufgaben));
    this.zeigeAufgabe();
  }

  zeigeAufgabe() {
    this.leere();
    const { width } = this.scale;
    const mitte = width / 2;
    const level = this.level;

    // Fortschritt: ein Punkt je Aufgabe, gelöste sind gefüllt
    for (let i = 0; i < level.anzahl; i++) {
      const x = mitte + (i - (level.anzahl - 1) / 2) * 18;
      const punkt = this.merke(this.add.circle(x, 46, 6, i < level.nummer ? 0xf5b800 : 0xfff6dc));
      punkt.setStrokeStyle(1.5, 0x8a5a00);
      if (i === level.nummer) this.aktuellerPunkt = punkt;
    }

    const aufgabe = level.aufgabe;
    this.text(mitte, 100, `${aufgabe.text} = ?`, 40);

    this.antwortKnoepfe = aufgabe.antworten.map((zahl, index) => this.merke(erzeugeKnopf(
      this, mitte + (index - 1) * 112, 182, 96, 60, String(zahl), (knopf) => this.antworte(index, knopf), { schrift: 30 },
    )));
  }

  antworte(index, knopf) {
    const ergebnis = this.level.antworte(index);
    if (ergebnis === 'schon-gewaehlt') return;
    if (ergebnis === 'falsch') {
      knopf.sperre();
      this.tweens.add({
        targets: knopf, x: knopf.x + 4, duration: 50, yoyo: true, repeat: 3,
        onComplete: () => knopf.setFarben(FARBEN.falsch),
      });
      return;
    }
    // richtig oder fertig
    for (const k of this.antwortKnoepfe) k.sperre();
    knopf.setFarben(FARBEN.richtig);
    this.aktuellerPunkt.setFillStyle(0xf5b800);
    this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    this.time.delayedCall(PAUSE_RICHTIG_MS, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
  }

  // ---------- Geschafft ----------

  zeigeGeschafft() {
    this.leere();
    const mitte = this.scale.width / 2;
    const titel = this.text(mitte, 80, 'Geschafft!', 40, '#3e7d2a');
    titel.setScale(0.3);
    this.tweens.add({ targets: titel, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.text(mitte, 130, STERN.repeat(this.level.sterne), 28, '#e0a000');
    this.merke(erzeugeKnopf(this, mitte, 190, 150, 44, 'Zur Karte', () => this.zurKarte(), {
      schrift: 18, farben: FARBEN.aktion,
    }));
    // Für Münzen (#9) und Speichern (Phase 1b)
    this.registry.set('letztesErgebnis', this.level.ergebnis);
  }

  zurKarte() {
    this.scene.start('KartenSzene', { weltId: this.weltId, ortId: this.ortId });
  }
}
