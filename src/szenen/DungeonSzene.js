import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeLevel, zehnerWeg } from '../aufgaben/aufgaben.js';
import { Level, FEHLER_BIS_HINWEIS } from '../dungeon/level.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';
import { LESESCHRIFT } from '../ui/schrift.js';
import { erzeugeLia, getragenesHaustier, haustierBild } from '../ui/lia.js';
import { zwanzigerfeld } from '../dungeon/zwanzigerfeld.js';
import { erzeugeMuenzzaehler, MUENZ_TEXTUR } from '../ui/muenzzaehler.js';
import { geschaffteSterne } from '../spielstand/sterne.js';
import { silbenWoerter, silbenFarbe, zeilenUmbruch } from '../dungeon/silben.js';
import { vorleser, ansage, loesungsAnsage, sprechbar, automatischAn } from '../ui/vorlesen.js';
import { klang } from '../ui/klang.js';
import { macheZiehbar, zurueck, liegtIn, festlegen, freigeben } from '../ui/ziehen.js';

// Dungeons, die schon spielbar sind
export const SPIELBARE_DUNGEONS = new Set(['rechnen', 'lesen', 'schreiben']);

// Beispielaufgaben auf den Sterne-Knöpfen
const BEISPIELE = {
  rechnen: { 1: '3 + 4', 2: '14 + 3', 3: '8 + 5' },
  lesen: { 1: 'Oma', 2: 'Haus', 3: 'Die Maus' },
  schreiben: { 1: 'H_se', 2: '_ose', 3: 'F i s c h' },
  auftrag: { 1: '🍄 ➜ 🧺', 2: '🍎🍎', 3: '🍁 ➜ 🦊' }, // Pilz-Höhle im Pilzwald (Issue #34)
  diktat: { 1: '🔊 Hut', 2: '🔊 Maus', 3: '🔊 Ball' }, // Baumhaus im Pilzwald (Issue #73)
  mauer: { 1: '🧱 bis 10', 2: '🧱 bis 20', 3: '🧱 über 10' }, // Biber-Damm im Pilzwald (Issue #74)
};

// Pause nach einer richtigen Antwort, bevor die nächste Aufgabe kommt
const PAUSE_RICHTIG_MS = 700;

const KACHEL_SPALTEN = 57; // Kenney Roguelike Base Pack
const kachel = (spalte, zeile) => zeile * KACHEL_SPALTEN + spalte;
const HOLZWAND = kachel(34, 17);
const STEINWAND = kachel(27, 17);
const MUEHLRAD = [[kachel(41, 18), kachel(42, 18)], [kachel(41, 19), kachel(42, 19)]];
// Der Höhleneingang wie auf der Karte (tools/karte/erzeuge-karte.py, Gebäude "L")
// Der Schreib-Turm: graues Dach und Steinwand mit Tür (Gebäude "S"); jede Stelle kann mehrere Ebenen haben
const TURM = [
  [kachel(31, 21), kachel(32, 21), kachel(33, 21)],
  [kachel(31, 23), kachel(32, 23), kachel(33, 23)],
  [[STEINWAND, kachel(41, 1)], [STEINWAND, kachel(33, 2)], [STEINWAND, kachel(41, 1)]],
];
// Das Baumhaus wie auf der Karte von Welt 2: Laubkrone, braunes Dach, Holzwand mit Tür
const BAUMHAUS = [
  [kachel(15, 9), kachel(15, 9), kachel(15, 9)],
  [kachel(24, 21), kachel(25, 21), kachel(26, 21)],
  [kachel(24, 23), kachel(25, 23), kachel(26, 23)],
  [[HOLZWAND, kachel(42, 1)], [HOLZWAND, kachel(32, 0)], [HOLZWAND, kachel(42, 1)]],
];
// Die Biberhütte wie auf der Karte von Welt 2
const BIBERHUETTE = [
  [kachel(24, 23), kachel(25, 23), kachel(26, 23)],
  [[HOLZWAND, kachel(42, 1)], [HOLZWAND, kachel(32, 0)], [HOLZWAND, kachel(42, 1)]],
];
const HOEHLE = [[kachel(54, 21), kachel(55, 21), kachel(56, 21)], [kachel(55, 22), kachel(36, 1), kachel(56, 22)]];

// Jeder Dungeon sieht innen aus wie sein Gebäude auf der Karte
const HINTERGRUND = {
  rechnen: { farbe: 0xe9d8b4, wand: HOLZWAND, bild: MUEHLRAD },
  lesen: { farbe: 0xdcd6ca, wand: STEINWAND, bild: HOEHLE },
  schreiben: { farbe: 0xe4e0d6, wand: STEINWAND, bild: TURM },
  // Pilz-Höhle: bemooste Felsen wie auf der Karte von Welt 2, Waldboden unten (Issue #34)
  auftrag: { farbe: 0xe3ead6, wand: kachel(11, 11), bild: [[kachel(54, 20), kachel(55, 20), kachel(56, 20)], [kachel(55, 22), kachel(36, 1), kachel(56, 22)]] },
  // Baumhaus: warmes Holz innen (Issue #73)
  diktat: { farbe: 0xeedfc2, wand: HOLZWAND, bild: BAUMHAUS },
  // Biber-Damm: Wasserblau, unten Steine im Fluss (Issue #74)
  mauer: { farbe: 0xdcebea, wand: kachel(55, 21), bild: BIBERHUETTE },
};

// Biber-Damm (Issue #74): Mauer links, Hinweis rechts daneben, Holzstücke unten
const MAUER = {
  mitteX: 140, reiheY: [148, 116, 84], stein: 50, steinHoehe: 28, steinAbstand: 54, schrift: 18,
  hinweisX: 300, wegY: 76, feldOben: 100, hinweisY: 136,
  ermutigungY: 172,
  holzY: 210, holzBreite: 44, holzHoehe: 30, holzAbstand: 54, holzMitteX: 214,
};

// Baumhaus (Issue #73): Bild und Hör-Knopf oben, Kästchen für das Wort, unten die Tastatur.
// Die Tastatur steht etwas rechts, damit Lia und ihr Haustier unten links Platz haben.
const DIKTAT = {
  bildY: 80, bildGroesse: 36, hoerX: 34, // Hör-Knopf rechts neben dem Bild
  wortY: 122, feld: 28, feldAbstand: 32, wortGroesse: 24,
  hinweisY: 148,
  tasteY: [172, 204, 236], taste: 36, tasteHoehe: 28, tasteAbstand: 40, tastaturMitteX: 214,
};

// Pilz-Höhle (Issue #34): Auftrag oben, Ziele in der Mitte, Dinge unten zum Ziehen
const AUFTRAG = {
  textY: 78, groesse: 18, maxBreite: 364, zeilenAbstand: 22,
  zielY: 124, zielAbstand: 104, zielGroesse: 34,
  dingGroesse: 26, dingX: [84, 138, 192, 246, 300], dingY: [186, 222],
  fertigX: 352, fertigY: 180, hinweisY: 164,
};

// Lese-Höhle: große Druckschrift, Wörter in einer Zeile, Sätze in höchstens zwei
const LESEN = {
  wort: { groesse: 40, maxBreite: 340 },
  satz: { groesse: 24, maxBreite: 340, zeilenAbstand: 32 },
  y: 98,
};

// Schreib-Turm: Bild oben, darunter das Wort, unten die Buchstaben (Issue #18)
const SCHREIBEN = {
  bildY: 80, bildGroesse: 40,
  wortY: 128, wortGroesse: 34,
  knopfY: 194,
  feld: 30, feldAbstand: 34, // Kästchen für die Kacheln
  kachel: 36, kachelAbstand: 42,
};

const STERN = '★';
const GOLD = '#e0a000';
const ORANGE = '#d9730d';
const zufaellig = (liste) => liste[Math.floor(Math.random() * liste.length)];
const SCHRIFT = 'Verdana, sans-serif';

// Ein Dungeon: Sterne wählen, 5 Aufgaben lösen, "Geschafft!", zurück zur Karte (Issue #7).
// Lob, Lia als Begleiterin und Hinweis mit Zwanzigerfeld nach 2 Fehlern (Issue #8).
// Lese-Höhle mit farbigen Silben, Bildern als Antworten und Silbenbögen als Hinweis (Issue #17).
// Vorlese-Knopf 🔊 und automatisches Vorlesen von Hinweisen und Lob (Issue #21).
// Pilz-Höhle mit Ziehen (Issue #34), Baumhaus mit Buchstaben-Tastatur (Issue #73), Biber-Damm mit Zahlenmauern (Issue #74).
export class DungeonSzene extends Phaser.Scene {
  constructor() {
    super('DungeonSzene');
  }

  create({ weltId, ortId }) {
    this.weltId = weltId;
    this.ortId = ortId;
    const ort = INHALTE.welten[weltId].welt.orte.find((o) => o.id === ortId);
    this.dungeon = ort.lernbereich;
    // Welche Art Spiel: in Welt 1 wie der Lernbereich, im Pilzwald z. B. 'auftrag' (Issue #34)
    this.spiel = ort.spiel ?? ort.lernbereich;
    this.titel = ort.name;
    this.inhalt = []; // alles, was beim Wechsel der Ansicht wieder weg muss

    this.zeichneHintergrund();
    erzeugeKnopf(this, 20, 20, 28, 28, '⌂', () => this.zurKarte(), { schrift: 18 });
    this.add.text(this.scale.width / 2, 20, this.titel, {
      fontFamily: SCHRIFT, fontSize: '16px', fontStyle: 'bold', color: '#3b2a1a',
    }).setOrigin(0.5);

    this.spielstand = this.registry.get('spielstand');
    this.muenzzaehler = erzeugeMuenzzaehler(this, this.spielstand.muenzen);

    // Lia steht unten links und freut sich mit, so angezogen wie auf der Karte; ihr Haustier sitzt daneben (Issue #25)
    this.lia = erzeugeLia(this, 18, 222, this.spielstand.aussehen).setScale(2).setDepth(5);
    const tier = getragenesHaustier(this.spielstand.aussehen);
    this.haustier = tier ? haustierBild(this, 44, 238, tier).setOrigin(0.5, 1).setScale(1.25).setDepth(5) : null;

    // Im Dungeon keine Musik, damit sie sich konzentrieren kann (Issue #29)
    klang().musik(false);
    this.serie = 0;
    this.erzeugeVorleseKnopf();
    this.zeigeSternwahl();
  }

  // ---------- Vorlesen (Issue #21) ----------

  // Lautsprecher neben dem Haus. Ohne deutsche Stimme bleibt er unsichtbar.
  erzeugeVorleseKnopf() {
    this.vorleser = vorleser(INHALTE.vorlesen);
    this.automatisch = automatischAn(globalThis.localStorage);
    const knopf = erzeugeKnopf(this, 54, 20, 28, 28, '🔊', () => this.liesVor(), { schrift: 14 });
    const pruefe = () => {
      this.vorleser.waehleStimme();
      if (knopf.active) knopf.setVisible(this.vorleser.verfuegbar);
    };
    pruefe();
    globalThis.speechSynthesis?.addEventListener?.('voiceschanged', pruefe);
    this.events.once('shutdown', () => {
      globalThis.speechSynthesis?.removeEventListener?.('voiceschanged', pruefe);
      this.vorleser.stopp();
    });
  }

  // Liest vor, was gerade zu tun ist
  liesVor() {
    if (this.ansicht === 'sternwahl') return this.vorleser.sage({ text: INHALTE.vorlesen.sternwahl });
    if (this.ansicht === 'aufgabe') {
      const aufgabe = this.level.aufgabe;
      // Pilz-Höhle: den Auftrag selbst erst nach dem Hinweis, damit sie zuerst selbst liest
      if (aufgabe.art === 'auftrag' && this.level.fehlversuche >= FEHLER_BIS_HINWEIS) return this.vorleser.sage({ text: aufgabe.text });
      return this.vorleser.sage(ansage(aufgabe, INHALTE.vorlesen));
    }
    if (this.ansicht === 'geschafft') return this.vorleser.sage({ text: INHALTE.vorlesen.geschafft });
  }

  // Lob, Hinweise usw. nur, wenn die Eltern das automatische Vorlesen nicht abgeschaltet haben
  // anhaengen: erst zu Ende sprechen lassen, was läuft (z. B. das Wort vor "Geschafft!")
  sageAutomatisch(teile, { anhaengen = false } = {}) {
    if (!this.automatisch) return;
    if (anhaengen) this.vorleser.haengeAn(teile);
    else this.vorleser.sage(teile);
  }

  // ---------- Lia ----------

  liaHuepft() {
    this.tweens.killTweensOf(this.lia);
    this.lia.setY(222).setAngle(0);
    this.tweens.add({ targets: this.lia, y: 212, duration: 130, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    if (this.haustier) {
      this.tweens.killTweensOf(this.haustier);
      this.haustier.setY(238);
      this.tweens.add({ targets: this.haustier, y: 230, delay: 90, duration: 120, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
    }
  }

  liaKopfSchief() {
    this.tweens.killTweensOf(this.lia);
    this.lia.setY(222).setAngle(0);
    this.tweens.add({ targets: this.lia, angle: -12, duration: 220, yoyo: true, hold: 300, ease: 'Sine.easeInOut' });
  }

  // ---------- Effekte ----------

  // Lob steigt über dem Knopf auf und verblasst
  zeigeLob(x, y, nachher = []) {
    const wort = zufaellig(INHALTE.feedback.lob);
    this.sageAutomatisch([{ text: wort }, ...nachher]);
    const lob = this.add.text(x, y, wort, {
      fontFamily: SCHRIFT, fontSize: '22px', fontStyle: 'bold', color: '#3e7d2a',
    }).setOrigin(0.5).setDepth(10).setScale(0.4);
    // springt groß auf, wackelt kurz und steigt dann auf (Issue #29)
    this.tweens.add({ targets: lob, scale: 1.25, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: lob, angle: { from: -7, to: 7 }, duration: 90, yoyo: true, repeat: 2, delay: 200, onComplete: () => lob.setAngle(0) });
    this.tweens.add({
      targets: lob, y: y - 26, alpha: 0, delay: 600, duration: 450, onComplete: () => lob.destroy(),
    });
  }

  // ---------- Klang und Serie (Issue #29) ----------

  // Richtig: Ton, und alle 3 richtigen Antworten in Folge ein größerer Jubel
  richtigGeloest(x, y) {
    klang().spiele('richtig');
    this.serie += 1;
    if (this.serie % 3 === 0) this.time.delayedCall(260, () => this.serienJubel(x, y));
  }

  // Falsch: weicher Ton; die Serie fängt still von vorn an
  falschGetippt() {
    klang().spiele('falsch');
    this.serie = 0;
  }

  // Sterne in Regenbogenfarben, Lia springt mit einer Drehung
  serienJubel(x, y) {
    klang().spiele('serie');
    const farben = ['#e8453c', '#f59a23', '#f2c300', '#4caf50', '#2f8fdc', '#8e5bd6'];
    for (let i = 0; i < 18; i++) {
      const winkel = (i / 18) * Math.PI * 2;
      const stern = this.add.text(x, y, STERN, { fontFamily: SCHRIFT, fontSize: '18px', color: farben[i % farben.length] })
        .setOrigin(0.5).setDepth(11).setScale(0.6);
      this.tweens.add({
        targets: stern, x: x + Math.cos(winkel) * 120, y: y + Math.sin(winkel) * 80, alpha: 0, angle: 180, scale: 1.2,
        duration: 800, ease: 'Quad.easeOut', onComplete: () => stern.destroy(),
      });
    }
    this.tweens.killTweensOf(this.lia);
    this.lia.setY(222).setAngle(0);
    this.tweens.add({ targets: this.lia, y: 198, duration: 220, yoyo: true, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: this.lia, angle: 360, duration: 440, ease: 'Sine.easeInOut', onComplete: () => this.lia.setAngle(0) });
  }

  // Konfetti fällt über den ganzen Bildschirm
  konfetti() {
    const { width, height } = this.scale;
    const farben = [0xe8453c, 0xf59a23, 0xf2c300, 0x4caf50, 0x2f8fdc, 0x8e5bd6, 0xff7ab8];
    for (let i = 0; i < 60; i++) {
      const x = Phaser.Math.Between(4, width - 4);
      const stueck = this.merke(this.add.rectangle(x, -8, 3, 5, farben[i % farben.length]).setDepth(9));
      this.tweens.add({
        targets: stueck, y: height + 8, x: x + Phaser.Math.Between(-30, 30), angle: Phaser.Math.Between(-360, 360),
        delay: Phaser.Math.Between(0, 1200), duration: Phaser.Math.Between(1800, 2800), ease: 'Sine.easeIn',
      });
    }
  }

  // Drei Sterne: Lia tanzt, ihr Haustier hüpft mit
  liaTanzt() {
    this.tweens.killTweensOf(this.lia);
    this.lia.setY(222).setAngle(0);
    this.tweens.add({ targets: this.lia, angle: { from: -14, to: 14 }, duration: 180, yoyo: true, repeat: 3, ease: 'Sine.easeInOut', onComplete: () => this.lia.setAngle(0) });
    this.tweens.add({ targets: this.lia, y: 214, duration: 180, yoyo: true, repeat: 3, ease: 'Quad.easeOut' });
    if (this.haustier) {
      this.tweens.killTweensOf(this.haustier);
      this.haustier.setY(238);
      this.tweens.add({ targets: this.haustier, y: 228, delay: 90, duration: 180, yoyo: true, repeat: 3, ease: 'Quad.easeOut' });
    }
  }

  // Kleine Sterne sprühen aus dem Knopf
  sternenFunken(x, y) {
    for (let i = 0; i < 8; i++) {
      const winkel = (i / 8) * Math.PI * 2;
      const stern = this.add.text(x, y, STERN, { fontFamily: SCHRIFT, fontSize: '14px', color: GOLD })
        .setOrigin(0.5).setDepth(9);
      this.tweens.add({
        targets: stern, x: x + Math.cos(winkel) * 58, y: y + Math.sin(winkel) * 38, alpha: 0, angle: 90,
        duration: 550, ease: 'Quad.easeOut', onComplete: () => stern.destroy(),
      });
    }
  }

  // Sterne regnen über den ganzen Bildschirm
  sternenRegen() {
    const { width, height } = this.scale;
    for (let i = 0; i < 36; i++) {
      const stern = this.merke(this.add.text(Phaser.Math.Between(8, width - 8), -12, STERN, {
        fontFamily: SCHRIFT, fontSize: Phaser.Math.Between(10, 20) + 'px', color: GOLD,
      }).setOrigin(0.5).setDepth(8));
      this.tweens.add({
        targets: stern, y: height + 12, angle: Phaser.Math.Between(-180, 180),
        delay: Phaser.Math.Between(0, 1400), duration: Phaser.Math.Between(1400, 2200), ease: 'Sine.easeIn',
      });
    }
  }

  zeichneHintergrund() {
    const { width, height } = this.scale;
    const { farbe, wand, bild } = HINTERGRUND[this.spiel];
    this.add.rectangle(0, 0, width, height, farbe).setOrigin(0);
    for (let x = 0; x < width; x += 16) {
      this.add.image(x, height - 16, 'welt-einzeln', wand).setOrigin(0);
    }
    // Das Gebäude steht unten rechts auf der Wand
    const links = width - 8 - bild[0].length * 16;
    const oben = height - 16 - bild.length * 16;
    bild.forEach((reihe, dy) => reihe.forEach((teil, dx) => {
      for (const ebene of [teil].flat()) this.add.image(links + dx * 16, oben + dy * 16, 'welt-einzeln', ebene).setOrigin(0);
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
    this.ansicht = 'sternwahl';
    const mitte = this.scale.width / 2;
    this.text(mitte, 56, 'Wie schwer soll es sein?', 16);
    const geschafft = geschaffteSterne(this.spielstand, this.weltId, this.dungeon);
    [1, 2, 3].forEach((sterne, i) => {
      const x = mitte + (i - 1) * 118;
      const knopf = this.merke(erzeugeKnopf(this, x, 130, 104, 96, STERN.repeat(sterne), () => this.starteLevel(sterne), {
        schrift: 24, farben: { ...FARBEN.normal, text: '#e0a000' },
      }));
      knopf.text.setY(-16);
      const beispiel = this.add.text(0, 20, BEISPIELE[this.spiel]?.[sterne] ?? '', {
        fontFamily: this.dungeon === 'rechnen' ? SCHRIFT : LESESCHRIFT, fontSize: '18px', fontStyle: 'bold', color: '#3b2a1a',
      }).setOrigin(0.5);
      if (beispiel.width > 92) beispiel.setScale(92 / beispiel.width);
      knopf.add(beispiel);
      // Schon geschafft: grüner Haken oben rechts (Issue #20)
      if (geschafft.has(sterne)) {
        const haken = this.add.circle(42, -38, 9, 0x8fd16a).setStrokeStyle(1.5, 0x3e7d2a);
        const zeichen = this.add.text(42, -38, '✓', {
          fontFamily: SCHRIFT, fontSize: '12px', fontStyle: 'bold', color: '#1f3d14',
        }).setOrigin(0.5);
        knopf.add([haken, zeichen]);
      }
    });
  }

  // ---------- Aufgaben ----------

  starteLevel(sterne) {
    this.level = new Level(this.dungeon, sterne, erzeugeLevel(this.spiel, sterne, INHALTE.aufgaben));
    this.zeigeAufgabe();
  }

  zeigeAufgabe() {
    this.leere();
    this.ansicht = 'aufgabe';
    // Die erste Aufgabe eines Levels wird von selbst vorgelesen, danach nur mit dem Knopf
    // (Im Baumhaus sagt zeigeDiktat das Wort bei jeder Aufgabe)
    if (this.level.nummer === 0 && this.level.aufgabe.art !== 'diktat') this.sageAutomatisch(ansage(this.level.aufgabe, INHALTE.vorlesen));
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
    this.ermutigung = null;
    this.hinweisText = null;
    this.lueckeText = null;
    this.kachelHinweis = false;
    if (aufgabe.art === 'rechnen') {
      this.aufgabenText = aufgabe.luecke ? this.zeigeRechenLuecke(aufgabe) : this.text(mitte, 100, `${aufgabe.text} = ?`, 40);
      this.antwortKnoepfe = aufgabe.antworten.map((zahl, index) => this.merke(erzeugeKnopf(
        this, mitte + (index - 1) * 112, 182, 96, 60, String(zahl), (knopf) => this.antworte(index, knopf), { schrift: 30 },
      )));
      return;
    }

    if (aufgabe.art === 'luecke') return this.zeigeLuecke(aufgabe);
    if (aufgabe.art === 'auftrag') return this.zeigeAuftrag(aufgabe);
    if (aufgabe.art === 'diktat') return this.zeigeDiktat(aufgabe);
    if (aufgabe.art === 'mauer') return this.zeigeMauer(aufgabe);
    if (aufgabe.art === 'kacheln') return this.zeigeKacheln(aufgabe);

    // Lese-Höhle: Wort oder Satz mit farbigen Silben, darunter drei Bilder zum Antippen
    this.silben = this.zeigeSilben(silbenWoerter(aufgabe), aufgabe.art === 'satz-bild' ? LESEN.satz : LESEN.wort);
    this.antwortKnoepfe = aufgabe.antworten.map((bild, index) => this.merke(erzeugeKnopf(
      this, mitte + (index - 1) * 112, 184, 96, 60, bild, (knopf) => this.antworte(index, knopf), { schrift: 34 },
    )));
  }

  // Schreibt die Wörter mit abwechselnd roten und blauen Silben, zentriert um LESEN.y.
  // Gibt die Lage jeder Silbe zurück (für die Silbenbögen beim Hinweis).
  zeigeSilben(woerter, { groesse, maxBreite, zeilenAbstand = 0 }) {
    const stil = { fontFamily: LESESCHRIFT, fontSize: groesse + 'px', fontStyle: 'bold' };
    const teile = woerter.map((silben) => silben.map((silbe, nr) => this.merke(
      this.add.text(0, 0, silbe, { ...stil, color: silbenFarbe(nr) }).setOrigin(0, 0.5),
    )));
    const breiteVon = (wort) => wort.reduce((summe, t) => summe + t.width, 0);
    const leerzeichen = Math.round(groesse * 0.4);
    const zeilen = zeilenUmbruch(teile.map(breiteVon), leerzeichen, maxBreite);

    // Zu lang für die Zeile (z. B. "Schmetterling"): alles etwas kleiner
    const breiteste = Math.max(...zeilen.map((z) => z.reduce((s, i) => s + breiteVon(teile[i]), 0) + (z.length - 1) * leerzeichen));
    const faktor = Math.min(1, maxBreite / breiteste);
    if (faktor < 1) teile.flat().forEach((t) => t.setScale(faktor));

    const lage = [];
    const mitte = this.scale.width / 2;
    zeilen.forEach((zeile, z) => {
      const y = LESEN.y + (z - (zeilen.length - 1) / 2) * zeilenAbstand;
      const breite = (zeile.reduce((s, i) => s + breiteVon(teile[i]), 0) + (zeile.length - 1) * leerzeichen) * faktor;
      let x = mitte - breite / 2;
      zeile.forEach((i) => {
        for (const t of teile[i]) {
          t.setPosition(Math.round(x), y);
          lage.push({ x, y, breite: t.width * faktor, hoehe: t.height * faktor });
          x += t.width * faktor;
        }
        x += leerzeichen * faktor;
      });
    });
    return lage;
  }

  antworte(index, knopf) {
    // Merken, bevor das Level weiterspringt: danach ist level.aufgabe schon die nächste
    // Aufgabe oder nach der letzten null (dann ging es nicht mehr weiter zu "Geschafft!")
    const aufgabe = this.level.aufgabe;
    if (aufgabe.art === 'kacheln') return this.legeKachel(index, knopf);
    const ergebnis = this.level.antworte(index);
    if (ergebnis === 'schon-gewaehlt') return;
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      knopf.sperre();
      const istBild = aufgabe.art !== 'rechnen';
      this.tweens.add({
        targets: knopf, x: knopf.x + 4, duration: 50, yoyo: true, repeat: 3,
        onComplete: () => {
          knopf.setFarben(FARBEN.falsch);
          // Bilder lassen sich nicht grau färben, deshalb blass
          if (istBild) knopf.text.setAlpha(0.35);
        },
      });
      this.liaKopfSchief();
      this.falschGetippt();
      if (ergebnis === 'falsch') this.zeigeErmutigung();
      else this.zeigeHinweis();
      return;
    }
    // richtig oder fertig
    if (this.lueckeText) {
      this.lueckeText.setText(this.lueckeLoesung);
      this.lueckeText.setColor('#2e6b1f');
    }
    for (const k of this.antwortKnoepfe) k.sperre();
    this.tweens.killTweensOf(knopf);
    knopf.setScale(1);
    knopf.setFarben(FARBEN.richtig);
    this.ermutigung?.destroy();
    this.hinweisText?.destroy();
    this.zeigeLob(knopf.x, knopf.y - 42, loesungsAnsage(aufgabe));
    this.sternenFunken(knopf.x, knopf.y);
    this.liaHuepft();
    this.richtigGeloest(knopf.x, knopf.y);
    this.aktuellerPunkt.setFillStyle(0xf5b800);
    this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    this.time.delayedCall(PAUSE_RICHTIG_MS, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
  }

  // ---------- Schreib-Turm (Issue #18) ----------

  // Großes Bild oben: sagt, welches Wort gemeint ist
  zeigeBild(bild) {
    return this.merke(this.add.text(this.scale.width / 2, SCHREIBEN.bildY, bild, {
      fontFamily: SCHRIFT, fontSize: SCHREIBEN.bildGroesse + 'px',
    }).setOrigin(0.5));
  }

  // Wort mit farbigen Silben; an der Stelle luecke steht ein gelbes Kästchen
  zeigeLuecke(aufgabe) {
    const mitte = this.scale.width / 2;
    this.zeigeBild(aufgabe.bild);
    const stil = { fontFamily: LESESCHRIFT, fontSize: SCHREIBEN.wortGroesse + 'px', fontStyle: 'bold' };
    const teile = [];
    let pos = 0;
    aufgabe.silben.forEach((silbe, nr) => {
      for (const buchstabe of silbe) {
        if (pos === aufgabe.stelle) {
          teile.push({ luecke: true });
        } else {
          const t = teile[teile.length - 1];
          if (t && !t.luecke && t.nr === nr) t.text += buchstabe;
          else teile.push({ text: buchstabe, nr });
        }
        pos++;
      }
    });
    const kasten = Math.round(SCHREIBEN.wortGroesse * 0.75);
    const objekte = teile.map((t) => (t.luecke ? null
      : this.merke(this.add.text(0, 0, t.text, { ...stil, color: silbenFarbe(t.nr) }).setOrigin(0, 0.5))));
    const breiten = teile.map((t, i) => (t.luecke ? kasten + 4 : objekte[i].width));
    let x = mitte - breiten.reduce((a, b) => a + b, 0) / 2;
    const y = SCHREIBEN.wortY;
    teile.forEach((t, i) => {
      if (t.luecke) {
        const mx = x + breiten[i] / 2;
        this.merke(this.add.rectangle(mx, y, kasten, kasten * 1.25, 0xffe27a).setStrokeStyle(2, 0xb08900));
        this.lueckeText = this.merke(this.add.text(mx, y, '', { ...stil, color: '#2e6b1f' }).setOrigin(0.5));
        this.lueckeLoesung = aufgabe.wort[aufgabe.stelle];
      } else {
        objekte[i].setPosition(Math.round(x), y);
      }
      x += breiten[i];
    });
    this.antwortKnoepfe = aufgabe.antworten.map((b, index) => this.merke(erzeugeKnopf(
      this, mitte + (index - 1) * 112, SCHREIBEN.knopfY, 96, 52, b, (knopf) => this.antworte(index, knopf),
      { schrift: 32, schriftart: LESESCHRIFT },
    )));
  }

  // Leere Kästchen für das Wort, darunter die Buchstaben-Kacheln zum Antippen
  zeigeKacheln(aufgabe) {
    const mitte = this.scale.width / 2;
    this.zeigeBild(aufgabe.bild);
    // Silbe je Buchstabe, damit gelegte Buchstaben die Silbenfarbe bekommen
    this.kachelSilbe = (aufgabe.silben ?? [aufgabe.loesung]).flatMap((silbe, nr) => [...silbe].map(() => nr));
    const n = aufgabe.buchstaben.length;
    const { feld, feldAbstand, kachel, kachelAbstand } = SCHREIBEN;
    this.kaestchen = aufgabe.buchstaben.map((_, i) => {
      const x = mitte + (i - (n - 1) / 2) * feldAbstand;
      this.merke(this.add.rectangle(x, SCHREIBEN.wortY, feld, feld * 1.2, 0xfffaf0).setStrokeStyle(2, 0x8a6a4a));
      return { x, y: SCHREIBEN.wortY };
    });
    const k = aufgabe.kacheln.length;
    this.antwortKnoepfe = aufgabe.kacheln.map((b, index) => this.merke(erzeugeKnopf(
      this, mitte + (index - (k - 1) / 2) * kachelAbstand, SCHREIBEN.knopfY, kachel, kachel * 1.15, b,
      (knopf) => this.antworte(index, knopf), { schrift: 26, schriftart: LESESCHRIFT },
    )));
  }

  legeKachel(index, knopf) {
    const level = this.level;
    const stelle = level.gelegt.length;
    const ergebnis = level.antworte(index);
    if (ergebnis === 'schon-gewaehlt') return;
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      // Falsche Kachel wackelt und bleibt liegen; sie könnte später noch gebraucht werden
      const x = knopf.x;
      this.tweens.add({ targets: knopf, x: x + 4, duration: 50, yoyo: true, repeat: 3, onComplete: () => knopf.setX(x) });
      this.liaKopfSchief();
      this.falschGetippt();
      if (ergebnis === 'falsch') this.zeigeErmutigung();
      else this.zeigeHinweis();
      return;
    }
    klang().spiele('klick');
    // Richtiger Buchstabe: fliegt ins nächste Kästchen und bekommt dort die Silbenfarbe
    knopf.sperre();
    this.tweens.killTweensOf(knopf);
    knopf.setScale(1).setDepth(6);
    const ziel = this.kaestchen[stelle];
    const farbe = silbenFarbe(this.kachelSilbe[stelle] ?? 0);
    this.tweens.add({
      targets: knopf, x: ziel.x, y: ziel.y, duration: 220, ease: 'Quad.easeOut',
      onComplete: () => {
        knopf.setVisible(false);
        this.merke(this.add.text(ziel.x, ziel.y, knopf.text.text, {
          fontFamily: LESESCHRIFT, fontSize: SCHREIBEN.wortGroesse * 0.8 + 'px', fontStyle: 'bold', color: farbe,
        }).setOrigin(0.5));
      },
    });
    this.ermutigung?.destroy();
    this.ermutigung = null;
    if (ergebnis === 'buchstabe') {
      if (this.kachelHinweis) this.leuchteNaechsteKachel();
      return;
    }
    // Wort fertig
    for (const k of this.antwortKnoepfe) k.sperre();
    this.hinweisText?.destroy();
    this.time.delayedCall(240, () => {
      this.zeigeLob(this.scale.width / 2, SCHREIBEN.wortY - 30);
      this.sternenFunken(this.scale.width / 2, SCHREIBEN.wortY);
      this.liaHuepft();
      this.richtigGeloest(this.scale.width / 2, SCHREIBEN.wortY);
      this.aktuellerPunkt.setFillStyle(0xf5b800);
      this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    });
    this.time.delayedCall(240 + PAUSE_RICHTIG_MS, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
  }

  // 2. Fehler beim Kachellegen: Hinweistext, und die richtige nächste Kachel leuchtet bis zum Ende des Worts
  zeigeKachelHinweis() {
    this.kachelHinweis = true;
    this.hinweisText?.destroy();
    this.hinweisText = this.text(this.scale.width / 2, 156, INHALTE.feedback.hinweis_schreiben, 13, ORANGE);
    this.leuchteNaechsteKachel();
  }

  leuchteNaechsteKachel() {
    for (const k of this.antwortKnoepfe) {
      if (!k.aktiv) continue;
      this.tweens.killTweensOf(k);
      k.setScale(1).setFarben(FARBEN.normal);
    }
    const knopf = this.antwortKnoepfe[this.level.naechsteKachel];
    if (!knopf) return;
    knopf.setFarben(FARBEN.aktion);
    this.tweens.add({ targets: knopf, scale: 1.1, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // Erster Fehler: freundlicher Satz in Orange
  zeigeErmutigung() {
    this.ermutigung?.destroy();
    const y = this.spiel === 'auftrag' ? AUFTRAG.hinweisY : this.spiel === 'mauer' ? MAUER.ermutigungY : this.spiel === 'diktat' ? DIKTAT.hinweisY : this.dungeon === 'schreiben' ? 156 : 136;
    const satz = zufaellig(INHALTE.feedback.erster_fehler);
    this.sageAutomatisch({ text: satz });
    this.ermutigung = this.text(this.scale.width / 2, y, satz, 13, ORANGE);
  }

  // Zweiter Fehler: Rechnen zeigt das Zwanzigerfeld, Lesen Silbenbögen; die richtige Antwort leuchtet
  zeigeHinweis() {
    this.ermutigung?.destroy();
    this.ermutigung = null;
    const aufgabe = this.level.aufgabe;
    this.sageAutomatisch(this.hinweisAnsage(aufgabe));
    if (aufgabe.art === 'kacheln') return this.zeigeKachelHinweis();
    if (aufgabe.art === 'auftrag') return this.zeigeAuftragsHinweis();
    if (aufgabe.art === 'diktat') return this.zeigeDiktatHinweis();
    if (aufgabe.art === 'mauer') return this.zeigeMauerHinweis();
    if (aufgabe.art === 'rechnen') this.zeigeZwanzigerfeld(aufgabe);
    else if (aufgabe.art === 'luecke') this.hinweisText = this.text(this.scale.width / 2, 156, INHALTE.feedback.hinweis_schreiben, 13, ORANGE);
    else this.zeigeSilbenboegen();

    const richtig = this.antwortKnoepfe[aufgabe.richtig];
    richtig.setFarben(FARBEN.aktion);
    this.tweens.add({ targets: richtig, scale: 1.08, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  hinweisAnsage(aufgabe) {
    const { feedback } = INHALTE;
    if (aufgabe.art === 'rechnen') {
      const weg = this.level.sterne === 3 ? zehnerWeg(aufgabe.a, aufgabe.b, aufgabe.op) : null;
      return [{ text: feedback.hinweis }, ...(weg ? [{ text: 'Erst bis 10: ' + sprechbar(weg.text) }] : [])];
    }
    if (aufgabe.art === 'luecke' || aufgabe.art === 'kacheln') return [{ text: feedback.hinweis_schreiben }];
    if (aufgabe.art === 'auftrag') return [{ text: feedback.hinweis_auftrag }, { text: aufgabe.text }];
    if (aufgabe.art === 'diktat') return [{ text: feedback.hinweis_schreiben }, { text: aufgabe.wort, langsam: true }];
    if (aufgabe.art === 'mauer') {
      const weg = this.level.rechenweg;
      return [{ text: feedback.hinweis_mauer }, ...(weg ? [{ text: sprechbar(weg.text.replace('?', '_')) }] : [])];
    }
    return [{ text: feedback.hinweis_lesen }];
  }

  // Ein Bogen unter jeder Silbe, wie im Heft, dazu "Lies Silbe für Silbe!"
  zeigeSilbenboegen() {
    const grafik = this.merke(this.add.graphics());
    grafik.lineStyle(2, 0x6b4a2b, 1);
    for (const { x, y, breite, hoehe } of this.silben) {
      const unten = y + hoehe * 0.42;
      new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(x + 2, unten),
        new Phaser.Math.Vector2(x + breite / 2, unten + Math.min(12, breite / 3)),
        new Phaser.Math.Vector2(x + breite - 2, unten),
      ).draw(grafik);
    }
    grafik.setAlpha(0);
    this.tweens.add({ targets: grafik, alpha: 1, duration: 250 });
    const letzte = this.silben[this.silben.length - 1];
    this.hinweisText = this.text(this.scale.width / 2, Math.max(142, letzte.y + letzte.hoehe / 2 + 14),
      INHALTE.feedback.hinweis_lesen, 13, ORANGE);
  }

  // Ergänzungsaufgabe (Issue #19): "4 + [ ] = 10" mit gelbem Kästchen; als Container, damit der Hinweis sie verschieben kann
  zeigeRechenLuecke(aufgabe) {
    const stil = { fontFamily: SCHRIFT, fontSize: '40px', fontStyle: 'bold', color: '#3b2a1a' };
    const zeichen = aufgabe.op === '+' ? '+' : '−';
    const links = this.add.text(0, 0, `${aufgabe.a} ${zeichen} `, stil).setOrigin(0, 0.5);
    const rechts = this.add.text(0, 0, ` = ${aufgabe.ergebnis}`, stil).setOrigin(0, 0.5);
    const kasten = 40;
    const breite = links.width + kasten + rechts.width;
    links.setX(-breite / 2);
    const kastenX = -breite / 2 + links.width + kasten / 2;
    const rahmen = this.add.rectangle(kastenX, 0, kasten, 46, 0xffe27a).setStrokeStyle(2, 0xb08900);
    this.lueckeText = this.add.text(kastenX, 0, '', { ...stil, color: '#2e6b1f' }).setOrigin(0.5);
    this.lueckeLoesung = String(aufgabe.b);
    rechts.setX(-breite / 2 + links.width + kasten);
    return this.merke(this.add.container(this.scale.width / 2, 100, [links, rahmen, this.lueckeText, rechts]));
  }

  zeigeZwanzigerfeld(aufgabe) {
    const mitte = this.scale.width / 2;
    this.tweens.add({ targets: this.aufgabenText, y: 76, scale: 0.8, duration: 250 });

    // Beim Zehnerübergang (3 Sterne) zeigt das Feld den Weg über die 10, darunter der Rechenweg
    const weg = this.level.sterne === 3 ? zehnerWeg(aufgabe.a, aufgabe.b, aufgabe.op) : null;
    const feld = zwanzigerfeld(aufgabe.a, aufgabe.b, aufgabe.op, { zehnerWeg: Boolean(weg) });
    if (weg) this.hinweisText = this.text(mitte, 142, `Erst bis 10: ${weg.text}`, 13, ORANGE);
    this.zeichnePunktefeld(mitte, weg ? 114 : 120, feld);
  }

  // Die 20 Punkte in zwei Reihen mit Rahmen, sanft eingeblendet; gibt alle Teile zurück
  zeichnePunktefeld(mitte, oben, feld) {
    const abstand = 11;
    const luecke = 4; // zwischen dem 5. und 6. Punkt, wie im Heft
    const breite = 9 * abstand + luecke;
    const links = mitte - breite / 2;
    const rahmen = this.merke(this.add.rectangle(mitte, oben + abstand / 2, breite + 14, 2 * abstand + 10, 0xffffff)
      .setStrokeStyle(1.5, 0x6b4a2b));
    const punkte = feld.map((art, i) => {
      const spalte = i % 10;
      const x = links + spalte * abstand + (spalte >= 5 ? luecke : 0);
      const y = oben + Math.floor(i / 10) * abstand;
      const farbe = { erste: 0x3d7dd8, zweite: 0xf08a24, rest: 0x4caf50, weg: 0x3d7dd8, 'weg-rest': 0x3d7dd8, leer: 0xffffff }[art];
      const punkt = this.merke(this.add.circle(x, y, 4, farbe).setStrokeStyle(1, 0x6b4a2b));
      if (art === 'weg' || art === 'weg-rest') {
        punkt.setAlpha(0.45);
        const strich = art === 'weg' ? 0xc0392b : 0x8e44ad;
        this.merke(this.add.line(0, 0, x - 4, y + 4, x + 4, y - 4, strich).setOrigin(0).setLineWidth(1.5));
      }
      return punkt;
    });
    // sanft einblenden
    for (const teil of [rahmen, ...punkte]) {
      const ziel = teil.alpha;
      teil.setAlpha(0);
      this.tweens.add({ targets: teil, alpha: ziel, duration: 250 });
    }
    return [rahmen, ...punkte];
  }

  // ---------- Biber-Damm: Zahlenmauern (Issue #74) ----------

  steinLage(i) {
    const { mitteX, reiheY, steinAbstand } = MAUER;
    if (i < 3) return { x: mitteX + (i - 1) * steinAbstand, y: reiheY[0] };
    if (i < 5) return { x: mitteX + (i === 3 ? -0.5 : 0.5) * steinAbstand, y: reiheY[1] };
    return { x: mitteX, y: reiheY[2] };
  }

  zeigeMauer(aufgabe) {
    this.mauerAufgabe = aufgabe;
    this.mauerHinweis = false;
    this.mauerHinweisTeile = [];
    // Steine: volle mit Zahl, leere hell mit gestricheltem Rand
    this.mauerSteine = [0, 1, 2, 3, 4, 5].map((i) => {
      const { x, y } = this.steinLage(i);
      const leer = aufgabe.leer.includes(i);
      const stein = this.merke(this.add.rectangle(x, y, MAUER.stein, MAUER.steinHoehe, leer ? 0xfffaf0 : 0xb7a99a)
        .setStrokeStyle(2, leer ? 0xa08a6a : 0x6b5a4a));
      if (!leer) {
        this.merke(this.add.text(x, y, String(aufgabe.werte[i]), {
          fontFamily: SCHRIFT, fontSize: MAUER.schrift + 'px', fontStyle: 'bold', color: '#2b2118',
        }).setOrigin(0.5));
      }
      return { stein, x, y, leer };
    });

    // Holzstücke zum Ziehen
    const n = aufgabe.holz.length;
    this.mauerHolz = aufgabe.holz.map((zahl, i) => {
      const x = MAUER.holzMitteX + (i - (n - 1) / 2) * MAUER.holzAbstand;
      const { holzBreite: b, holzHoehe: h } = MAUER;
      const grafik = this.add.graphics();
      grafik.fillStyle(0x7a4a24, 1).fillRoundedRect(-b / 2, -h / 2 + 2, b, h, 10);
      grafik.fillStyle(0xc68a52, 1).fillRoundedRect(-b / 2, -h / 2, b, h - 1, 10);
      grafik.lineStyle(1, 0x9a6232, 1).lineBetween(-b / 2 + 8, -4, b / 2 - 8, -4).lineBetween(-b / 2 + 10, 5, b / 2 - 12, 5);
      const text = this.add.text(0, 0, String(zahl), {
        fontFamily: SCHRIFT, fontSize: MAUER.schrift + 'px', fontStyle: 'bold', color: '#fffaf0', stroke: '#5a3418', strokeThickness: 3,
      }).setOrigin(0.5);
      const holz = this.merke(this.add.container(x, MAUER.holzY, [grafik, text]).setSize(b, h).setDepth(6));
      holz.zahl = zahl;
      macheZiehbar(this, holz, () => this.holzAbgelegt(holz));
      return holz;
    });
  }

  holzAbgelegt(holz) {
    const level = this.level;
    const aufgabe = level.aufgabe;
    if (aufgabe?.art !== 'mauer' || aufgabe !== this.mauerAufgabe) return false;
    // Auf welchem leeren Stein liegt es? (etwas großzügig, für kleine Finger)
    const stein = this.mauerSteine.findIndex((s, i) => s.leer && !level.gefuellt.includes(i)
      && Math.abs(holz.x - s.x) <= MAUER.stein / 2 + 8 && Math.abs(holz.y - s.y) <= MAUER.steinHoehe / 2 + 10);
    if (stein < 0) return false;
    const ergebnis = level.setze(stein, holz.zahl);
    if (ergebnis === 'schon-gewaehlt') return false;
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      this.liaKopfSchief();
      this.falschGetippt();
      if (ergebnis === 'falsch') this.zeigeErmutigung();
      else this.zeigeHinweis();
      return false;
    }
    // Passt: das Holz rutscht in den Stein
    klang().spiele('klick');
    festlegen(this, holz);
    const ziel = this.mauerSteine[stein];
    this.tweens.add({ targets: holz, x: ziel.x, y: ziel.y, scale: 1.05, duration: 160, ease: 'Quad.easeOut' });
    ziel.stein.setStrokeStyle(2, 0x3e7d2a);
    this.ermutigung?.destroy();
    this.ermutigung = null;
    if (ergebnis === 'stein') {
      if (this.mauerHinweis) this.zeigeMauerHinweis({ still: true });
      return true;
    }
    // Mauer voll
    for (const h of this.mauerHolz) if (h.input?.enabled) festlegen(this, h);
    this.leereMauerHinweis();
    this.hinweisText?.destroy();
    this.time.delayedCall(200, () => {
      this.zeigeLob(MAUER.mitteX, MAUER.reiheY[2] - 24);
      this.sternenFunken(MAUER.mitteX, MAUER.reiheY[1]);
      this.liaHuepft();
      this.richtigGeloest(MAUER.mitteX, MAUER.reiheY[1]);
      this.aktuellerPunkt.setFillStyle(0xf5b800);
      this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    });
    this.time.delayedCall(200 + PAUSE_RICHTIG_MS + 300, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
    return true;
  }

  leereMauerHinweis() {
    for (const teil of this.mauerHinweisTeile ?? []) teil.destroy();
    this.mauerHinweisTeile = [];
    (this.mauerSteine ?? []).forEach((s, i) => {
      this.tweens.killTweensOf(s.stein);
      s.stein.setScale(1);
      if (s.leer && !this.level.gefuellt.includes(i)) s.stein.setStrokeStyle(2, 0xa08a6a);
    });
  }

  // 2. Fehler: rechts steht eine Rechnung für einen Stein, den sie gerade ausrechnen kann,
  // mit Zwanzigerfeld; der Stein wackelt. Bleibt bis zum Ende der Mauer und geht mit.
  zeigeMauerHinweis({ still = false } = {}) {
    this.mauerHinweis = true;
    this.leereMauerHinweis();
    const weg = this.level.rechenweg;
    if (!weg) return;
    if (still) this.sageAutomatisch([{ text: sprechbar(weg.text.replace('?', '_')) }]);
    const { hinweisX } = MAUER;
    const teile = [
      this.text(hinweisX, MAUER.wegY, weg.text, 18, ORANGE),
      ...this.zeichnePunktefeld(hinweisX, MAUER.feldOben, zwanzigerfeld(weg.a, weg.b, '+')),
      this.text(hinweisX, MAUER.hinweisY, INHALTE.feedback.hinweis_mauer, 12, ORANGE),
    ];
    this.mauerHinweisTeile = teile;
    const stein = this.mauerSteine[weg.stein].stein;
    stein.setStrokeStyle(2.5, 0xd9730d);
    this.tweens.add({ targets: stein, scale: 1.12, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------- Baumhaus: Hör zu und schreib (Issue #73) ----------

  zeigeDiktat(aufgabe) {
    const mitte = this.scale.width / 2;
    const level = this.level;
    // Das Wort ist die Aufgabe: es wird jedes Mal gesagt, auch wenn das automatische Vorlesen aus ist
    const sageWort = () => this.vorleser.sage([{ text: aufgabe.wort, langsam: true }]);
    if (level.nummer === 0) this.vorleser.sage(ansage(aufgabe, INHALTE.vorlesen));
    else sageWort();

    this.merke(this.add.text(mitte - 18, DIKTAT.bildY, aufgabe.bild, {
      fontFamily: SCHRIFT, fontSize: DIKTAT.bildGroesse + 'px',
    }).setOrigin(0.5));
    const hoeren = this.merke(erzeugeKnopf(this, mitte + DIKTAT.hoerX, DIKTAT.bildY, 40, 34, '🔊', sageWort, {
      schrift: 18, farben: FARBEN.aktion,
    }));
    hoeren.setVisible(this.vorleser.verfuegbar);

    // Ein Kästchen je Buchstabe
    const n = aufgabe.buchstaben.length;
    this.diktatFelder = aufgabe.buchstaben.map((_, i) => {
      const x = mitte + (i - (n - 1) / 2) * DIKTAT.feldAbstand;
      this.merke(this.add.rectangle(x, DIKTAT.wortY, DIKTAT.feld, DIKTAT.feld * 1.25, 0xfffaf0).setStrokeStyle(2, 0x8a6a4a));
      return { x, y: DIKTAT.wortY };
    });
    this.diktatHinweis = false;
    this.blasserBuchstabe = null;
    // Merken: nach dem letzten Buchstaben ist level.aufgabe schon das nächste Wort (oder null)
    this.diktatAufgabe = aufgabe;

    // Tastatur: das ABC ohne X und Y, in drei Reihen
    const { taste, tasteHoehe, tasteAbstand, tastaturMitteX } = DIKTAT;
    this.antwortKnoepfe = INHALTE.aufgaben.diktat.tastatur.flatMap((reihe, r) => reihe.map((b, i) => this.merke(erzeugeKnopf(
      this, tastaturMitteX + (i - (reihe.length - 1) / 2) * tasteAbstand, DIKTAT.tasteY[r], taste, tasteHoehe, b,
      (knopf) => this.tippeBuchstabe(b, knopf), { schrift: 20, schriftart: LESESCHRIFT },
    ))));
  }

  // Buchstabe so, wie er im Wort steht: der erste groß (Nomen), die anderen klein
  diktatZeichen(stelle) {
    const b = this.diktatAufgabe.wort[stelle];
    return stelle === 0 ? b.toUpperCase() : b.toLowerCase();
  }

  diktatText(stelle, farbe) {
    const feld = this.diktatFelder[stelle];
    return this.merke(this.add.text(feld.x, feld.y, this.diktatZeichen(stelle), {
      fontFamily: LESESCHRIFT, fontSize: DIKTAT.wortGroesse + 'px', fontStyle: 'bold', color: farbe,
    }).setOrigin(0.5).setDepth(6));
  }

  tippeBuchstabe(buchstabe, knopf) {
    const level = this.level;
    const aufgabe = level.aufgabe;
    if (aufgabe?.art !== 'diktat' || aufgabe !== this.diktatAufgabe) return;
    const stelle = level.gelegt.length;
    const ergebnis = level.tippe(buchstabe);
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      // Der falsche Buchstabe erscheint kurz im Kästchen, wackelt und fällt heraus
      const feld = this.diktatFelder[stelle];
      const falsch = this.merke(this.add.text(feld.x, feld.y, stelle === 0 ? buchstabe.toUpperCase() : buchstabe, {
        fontFamily: LESESCHRIFT, fontSize: DIKTAT.wortGroesse + 'px', fontStyle: 'bold', color: '#c0392b',
      }).setOrigin(0.5).setDepth(7));
      this.blasserBuchstabe?.setVisible(false);
      this.tweens.add({
        targets: falsch, x: feld.x + 3, duration: 50, yoyo: true, repeat: 3,
        onComplete: () => this.tweens.add({
          targets: falsch, y: feld.y + 34, angle: 40, alpha: 0, duration: 380, ease: 'Quad.easeIn',
          onComplete: () => { falsch.destroy(); this.blasserBuchstabe?.setVisible(true); },
        }),
      });
      const x = knopf.x;
      this.tweens.add({ targets: knopf, x: x + 3, duration: 50, yoyo: true, repeat: 3, onComplete: () => knopf.setX(x) });
      this.liaKopfSchief();
      this.falschGetippt();
      if (ergebnis === 'falsch') this.zeigeErmutigung();
      else this.zeigeHinweis();
      return;
    }
    // Richtig: der Buchstabe steht im Kästchen
    klang().spiele('klick');
    this.blasserBuchstabe?.destroy();
    this.blasserBuchstabe = null;
    const text = this.diktatText(stelle, '#3b2a1a').setScale(0.4);
    this.tweens.add({ targets: text, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.ermutigung?.destroy();
    this.ermutigung = null;
    if (ergebnis === 'buchstabe') {
      if (this.diktatHinweis) this.zeigeBlassenBuchstaben();
      return;
    }
    // Wort fertig: alle Buchstaben werden grün
    for (const k of this.antwortKnoepfe) k.sperre();
    this.hinweisText?.destroy();
    const mitte = this.scale.width / 2;
    this.time.delayedCall(180, () => {
      this.diktatFelder.forEach((_, i) => this.diktatText(i, '#2e6b1f'));
      this.zeigeLob(mitte, DIKTAT.wortY - 30, [{ text: aufgabe.wort }]);
      this.sternenFunken(mitte, DIKTAT.wortY);
      this.liaHuepft();
      this.richtigGeloest(mitte, DIKTAT.wortY);
      this.aktuellerPunkt.setFillStyle(0xf5b800);
      this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    });
    this.time.delayedCall(180 + PAUSE_RICHTIG_MS + 300, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
  }

  // 2. Fehler: "Sprich das Wort langsam!", und der nächste richtige Buchstabe steht blass im Kästchen,
  // bis das Wort fertig ist
  zeigeDiktatHinweis() {
    this.diktatHinweis = true;
    this.hinweisText?.destroy();
    this.hinweisText = this.text(this.scale.width / 2, DIKTAT.hinweisY, INHALTE.feedback.hinweis_schreiben, 13, ORANGE);
    this.zeigeBlassenBuchstaben();
  }

  zeigeBlassenBuchstaben() {
    this.blasserBuchstabe?.destroy();
    const stelle = this.level.gelegt.length;
    this.blasserBuchstabe = this.level.naechsterBuchstabe ? this.diktatText(stelle, '#9a8a78').setAlpha(0.45).setDepth(5) : null;
  }

  // ---------- Pilz-Höhle: Lies und tu es (Issue #34) ----------

  zeigeAuftrag(aufgabe) {
    const mitte = this.scale.width / 2;
    // Der Auftrag in Leseschrift, Wort für Wort (damit der Hinweis die wichtigen Wörter färben kann)
    const stil = { fontFamily: LESESCHRIFT, fontSize: AUFTRAG.groesse + 'px', fontStyle: 'bold', color: '#3b2a1a' };
    this.auftragsWoerter = aufgabe.woerter.map((w) => ({ ...w, text: this.merke(this.add.text(0, 0, w.text, stil).setOrigin(0, 0.5)) }));
    const leer = Math.round(AUFTRAG.groesse * 0.35);
    const zeilen = zeilenUmbruch(this.auftragsWoerter.map((w) => w.text.width), leer, AUFTRAG.maxBreite);
    zeilen.forEach((zeile, z) => {
      const y = AUFTRAG.textY + (z - (zeilen.length - 1) / 2) * AUFTRAG.zeilenAbstand;
      const breite = zeile.reduce((summe, i) => summe + this.auftragsWoerter[i].text.width, 0) + (zeile.length - 1) * leer;
      let x = mitte - breite / 2;
      for (const i of zeile) {
        this.auftragsWoerter[i].text.setPosition(Math.round(x), y);
        x += this.auftragsWoerter[i].text.width + leer;
      }
    });

    // Ziele: Korb, Igel, Fuchs; jedes mit einer hellen Fläche, auf die sie die Dinge legt
    const n = aufgabe.ziele.length;
    this.auftragsZiele = aufgabe.ziele.map((ziel, i) => {
      const x = mitte + (i - (n - 1) / 2) * AUFTRAG.zielAbstand;
      const flaeche = this.merke(this.add.ellipse(x, AUFTRAG.zielY + 6, 84, 52, 0xfff6dc, 0.7).setStrokeStyle(1.5, 0x8a7a5a, 0.8));
      const bild = this.merke(this.add.text(x, AUFTRAG.zielY, ziel.bild, { fontSize: AUFTRAG.zielGroesse + 'px' }).setOrigin(0.5));
      return { id: ziel.id, x, flaeche, bild, abgelegt: 0 };
    });

    // Dinge unten, bis zu 5 pro Reihe
    this.auftragsDinge = aufgabe.dinge.map((ding, i) => {
      const reihe = aufgabe.dinge.length > 5 ? Math.floor(i / 5) : 1;
      const spalte = aufgabe.dinge.length > 5 ? i % 5 : i + Math.floor((5 - aufgabe.dinge.length) / 2);
      const bild = this.merke(this.add.text(AUFTRAG.dingX[spalte], AUFTRAG.dingY[reihe] ?? AUFTRAG.dingY[1], ding.bild, {
        fontSize: AUFTRAG.dingGroesse + 'px', padding: { x: 6, y: 6 },
      }).setOrigin(0.5).setDepth(6));
      macheZiehbar(this, bild, () => this.dingAbgelegt(i, bild));
      return bild;
    });

    // Bei Anzahl-Aufträgen sagt sie selbst, wann sie fertig ist
    this.fertigKnopf = aufgabe.zaehlen
      ? this.merke(erzeugeKnopf(this, AUFTRAG.fertigX, AUFTRAG.fertigY, 52, 30, 'Fertig', () => this.auftragFertig(), {
        schrift: 13, farben: FARBEN.aktion,
      }))
      : null;
  }

  // Gibt true zurück, wenn das Ding liegen bleibt
  dingAbgelegt(index, bild) {
    if (this.ansicht !== 'aufgabe' || this.level.aufgabe?.art !== 'auftrag') return false;
    const ziel = this.auftragsZiele.find((z) => liegtIn(bild, z.flaeche));
    if (!ziel) return false; // irgendwo hingelegt: einfach zurück, ohne Fehler
    const aufgabe = this.level.aufgabe;
    const ergebnis = this.level.lege(index, ziel.id);
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      this.auftragFehler(ergebnis);
      return false;
    }
    this.legeAufsZiel(bild, ziel);
    if (ergebnis === 'abgelegt') {
      klang().spiele('klick');
      return true;
    }
    this.auftragGeloest(ergebnis, ziel, aufgabe);
    return true;
  }

  // Das Ding rückt neben das Ziel, etwas kleiner, und bleibt dort
  legeAufsZiel(bild, ziel) {
    festlegen(this, bild);
    const platz = ziel.abgelegt++;
    const x = ziel.x - 26 + (platz % 4) * 17;
    const y = AUFTRAG.zielY + 22 + Math.floor(platz / 4) * 12;
    this.tweens.add({ targets: bild, x, y, scale: 0.7, duration: 180, ease: 'Quad.easeOut' });
    bild.setDepth(7);
  }

  auftragFertig() {
    if (this.ansicht !== 'aufgabe') return;
    const aufgabe = this.level.aufgabe;
    const abgelegt = [...this.level.abgelegt];
    const ergebnis = this.level.fertigGetippt();
    if (ergebnis === 'falsch' || ergebnis === 'hinweis') {
      // Alles kommt zurück, sie legt noch einmal
      for (const i of abgelegt) {
        const bild = this.auftragsDinge[i];
        freigeben(this, bild);
        zurueck(this, bild);
      }
      for (const z of this.auftragsZiele) z.abgelegt = 0;
      this.auftragFehler(ergebnis);
      return;
    }
    this.fertigKnopf.sperre();
    this.fertigKnopf.setFarben(FARBEN.richtig);
    this.auftragGeloest(ergebnis, this.auftragsZiele.find((z) => z.id === aufgabe.soll.ziel), aufgabe);
  }

  auftragFehler(ergebnis) {
    this.liaKopfSchief();
    this.falschGetippt();
    if (ergebnis === 'falsch') this.zeigeErmutigung();
    else this.zeigeHinweis();
  }

  auftragGeloest(ergebnis, ziel, aufgabe) {
    for (const bild of this.auftragsDinge) festlegen(this, bild);
    this.fertigKnopf?.sperre();
    this.ermutigung?.destroy();
    this.hinweisText?.destroy();
    this.tweens.killTweensOf(ziel.bild);
    ziel.bild.setScale(1);
    ziel.flaeche.setFillStyle(0x8fd16a, 0.8);
    this.zeigeLob(ziel.x, AUFTRAG.zielY - 34, loesungsAnsage(aufgabe));
    this.sternenFunken(ziel.x, AUFTRAG.zielY);
    this.liaHuepft();
    this.richtigGeloest(ziel.x, AUFTRAG.zielY);
    this.aktuellerPunkt.setFillStyle(0xf5b800);
    this.tweens.add({ targets: this.aktuellerPunkt, scale: 1.5, duration: 150, yoyo: true });
    // Etwas länger als sonst: sie soll sehen, was im Korb liegt
    this.time.delayedCall(PAUSE_RICHTIG_MS + 300, () => (ergebnis === 'fertig' ? this.zeigeGeschafft() : this.zeigeAufgabe()));
  }

  // Zweiter Fehler: die wichtigen Wörter werden bunt, das richtige Ziel wackelt
  zeigeAuftragsHinweis() {
    const aufgabe = this.level.aufgabe;
    const farben = ['#c0392b', '#2f6fcf'];
    let n = 0;
    for (const w of this.auftragsWoerter) {
      if (!w.wichtig) continue;
      w.text.setColor(farben[n++ % 2]);
      this.tweens.add({ targets: w.text, scale: 1.12, duration: 220, yoyo: true });
    }
    const ziel = this.auftragsZiele.find((z) => z.id === aufgabe.soll.ziel);
    this.tweens.add({ targets: ziel.bild, scale: 1.15, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hinweisText?.destroy();
    this.hinweisText = this.text(this.scale.width / 2, AUFTRAG.hinweisY, INHALTE.feedback.hinweis_auftrag, 13, ORANGE);
  }

  // ---------- Geschafft ----------

  zeigeGeschafft() {
    this.leere();
    this.ansicht = 'geschafft';
    this.sageAutomatisch({ text: INHALTE.vorlesen.geschafft }, { anhaengen: true });
    const mitte = this.scale.width / 2;
    const ergebnis = { welt: this.weltId, ...this.level.ergebnis };
    // Zum ersten Mal geschafft? Dann springt der Stern auf der Karte auf (Issue #20)
    const neu = !geschaffteSterne(this.spielstand, this.weltId, this.dungeon).has(this.level.sterne);
    // Gleich speichern, damit nichts verloren geht, wenn sie schnell weitertippt
    const verdient = this.spielstand.levelGeschafft(ergebnis);
    if (neu) this.registry.set('neuerStern', { welt: this.weltId, dungeon: this.dungeon, sterne: this.level.sterne });
    this.registry.set('letztesErgebnis', ergebnis);

    const titel = this.text(mitte, 64, 'Geschafft!', 36, '#3e7d2a');
    titel.setScale(0.3);
    this.tweens.add({ targets: titel, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.text(mitte, 100, STERN.repeat(this.level.sterne), 22, GOLD);
    this.sternenRegen();
    this.konfetti();
    klang().spiele('fanfare');
    this.liaHuepft();
    if (this.level.sterne === 3) this.time.delayedCall(600, () => { if (this.ansicht === 'geschafft') this.liaTanzt(); });

    // Münzreihe: erst eine Münze je Aufgabe, nach einer Lücke der Bonus mit Stern
    const abstand = 22;
    const luecke = 14;
    const anzahl = verdient.aufgaben + verdient.bonus;
    const breite = (anzahl - 1) * abstand + (verdient.bonus ? luecke : 0);
    const links = mitte - breite / 2;
    const y = 138;
    const muenzen = [];
    for (let i = 0; i < anzahl; i++) {
      const istBonus = i >= verdient.aufgaben;
      const x = links + i * abstand + (istBonus ? luecke : 0);
      const muenze = this.merke(this.add.image(x, y, MUENZ_TEXTUR).setScale(0).setDepth(12));
      this.tweens.add({ targets: muenze, scale: 1.6, delay: 500 + i * 90, duration: 200, ease: 'Back.easeOut' });
      if (istBonus) {
        const stern = this.text(x, y - 15, STERN, 10, GOLD).setAlpha(0);
        this.tweens.add({ targets: stern, alpha: 1, delay: 500 + i * 90, duration: 200 });
      }
      muenzen.push(muenze);
    }
    const plus = this.text(mitte, y + 24, '+' + verdient.summe, 16, '#8a5a00').setAlpha(0);
    this.tweens.add({ targets: plus, alpha: 1, delay: 500 + anzahl * 90, duration: 200 });

    // Danach fliegen die Münzen nacheinander in den Zähler oben rechts
    const ziel = this.muenzzaehler.ziel();
    muenzen.forEach((muenze, i) => {
      this.tweens.add({
        targets: muenze, x: ziel.x, y: ziel.y, scale: 1.5, delay: 1500 + anzahl * 90 + i * 150, duration: 420,
        ease: 'Quad.easeIn', onComplete: () => { muenze.setVisible(false); this.muenzzaehler.plus(1); klang().spiele('muenze'); },
      });
    });

    this.merke(erzeugeKnopf(this, mitte, 206, 150, 40, 'Zur Karte', () => this.zurKarte(), {
      schrift: 18, farben: FARBEN.aktion,
    }));
  }

  zurKarte() {
    this.scene.start('KartenSzene', { weltId: this.weltId, ortId: this.ortId });
  }
}
