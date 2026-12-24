import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeLia, kleideLia, getragenesHaustier, haustierBild, HAUSTIER_TEXTUR } from '../ui/lia.js';
import { teilBild } from '../figur.js';
import { rasterAusTiled } from '../karte/wegsuche.js';
import { winterAn, winterAusTiled } from '../karte/winter.js';
import { orteAusTiled, bestimmeZiel } from '../karte/ziel.js';
import { SPIELBARE_DUNGEONS } from './DungeonSzene.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';
import { erzeugeMuenzzaehler } from '../ui/muenzzaehler.js';
import { geschaffteSterne } from '../spielstand/sterne.js';
import { klang } from '../ui/klang.js';
import { torStand, torSchild, schonGefeiert, merkeGefeiert, WELT_SCHLUESSEL } from '../spielstand/tor.js';
import { vorleser, automatischAn } from '../ui/vorlesen.js';

// So schnell läuft Lia: Millisekunden pro Feld (4 Felder pro Sekunde).
const SCHRITT_MS = 250;
// So hoch hüpft sie bei jedem Schritt (Pixel).
const HUEPFER = 2;
// So lange bleibt das Namensschild eines Ortes stehen.
const SCHILD_MS = 2500;
// Sterne über den Dungeons (Issue #20): geschafft gold, offen grau
const BAUSTELLE_TEXT = 'Hier wird noch gebaut';

// Kann sie hier hinein? Dungeons, die es schon gibt und die nicht mehr im Bau sind.
export const dungeonOffen = (weltOrt) => SPIELBARE_DUNGEONS.has(weltOrt?.lernbereich) && !weltOrt?.baustelle;
const STERN_GOLD = '#f2b600';
const STERN_GRAU = '#b5ad9f';

// Zeigt die Weltkarte. Antippen (oder Klicken) lässt Lia dorthin laufen (Issue #6).
// An der Tür eines spielbaren Dungeons öffnet der Knopf ▶ den Dungeon (Issue #7).
// Über jedem Dungeon zeigen drei Sterne, welche Stufen sie geschafft hat (Issue #20).
// Lia trägt, was sie angezogen hat; ihr Haustier läuft ein Feld hinter ihr (Issue #25). 🎒 öffnet den Kleiderschrank.
// Ein offenes Tor führt in eine andere Welt (Issue #33); Dungeons mit baustelle: true sind noch zu.
// Das Tor zu Welt 2 zeigt, wie viele Sterne noch fehlen, und geht bei 80 % auf, einmal mit Feier (Issue #32).
// Zur Weihnachtszeit (winter in der Welt-JSON, Issue #82) liegt Schnee, ein Schneemann steht im Weg,
// und ein Geschenk mit einer Mütze wartet darauf, dass Lia hinläuft. Zum Ausprobieren: ?winter bzw. ?winter=0.
export class KartenSzene extends Phaser.Scene {
  constructor() {
    super('KartenSzene');
  }

  create({ weltId, ortId = 'start', feld = null }) {
    this.weltId = weltId;
    const daten = INHALTE.welten[weltId];
    const karte = this.make.tilemap({ key: 'karte-' + weltId });
    const tilesetDaten = karte.tilesets[0];
    const tileset = karte.addTilesetImage(
      tilesetDaten.name, 'welt-kacheln', tilesetDaten.tileWidth, tilesetDaten.tileHeight,
      tilesetDaten.tileMargin, tilesetDaten.tileSpacing,
    );
    this.winter = winterAn(daten.welt, { suche: globalThis.location?.search });
    const namen = new Set(karte.layers.map((ebene) => ebene.name));
    for (const ebene of karte.layers) {
      const layer = karte.createLayer(ebene.name, tileset, 0, 0);
      layer.setVisible(this.ebeneSichtbar(ebene.name, namen));
    }
    this.karte = karte;
    this.welt = daten.welt;

    // Wegsuche arbeitet auf den Kartendaten, ohne Phaser; im Winter stehen Schneemann und Geschenk im Weg
    this.raster = rasterAusTiled(daten.karte, { winter: this.winter });
    this.orte = orteAusTiled(daten.karte);
    // Ziele beim Antippen: die Orte und im Winter das Geschenk. Eigene Liste, damit Sterne und Tore es nicht sehen.
    this.ziele = this.orte;
    this.geschenk = null;
    this.oeffnet = false;

    // Lia steht vor ihrem Haus, vor dem Ort, aus dem sie gerade kommt, oder wieder dort, wo sie den Schrank geöffnet hat
    const start = feld && this.raster.imFeld(feld.x, feld.y)
      ? feld
      : (this.orte.find((o) => o.id === ortId) ?? this.orte.find((o) => o.id === 'start')).eingang;
    this.feld = { ...start }; // Feld, auf dem Lia steht oder zu dem sie gerade läuft
    this.weg = [];
    this.laeuft = false;
    this.zielOrt = null;

    const mitte = this.feldMitte(start);
    const spielstand = this.registry.get('spielstand');
    this.figur = erzeugeLia(this, mitte.x, mitte.y, spielstand.aussehen);
    this.figur.setDepth(10);
    this.tierFeld = null; // null: sitzt neben Lia auf ihrem Feld
    this.zeigeHaustier();

    this.zielMarke = this.erzeugeZielMarke();
    this.schild = null;
    if (this.winter) this.zeigeWinter(daten.karte, spielstand);

    this.input.on('pointerdown', (zeiger, getroffen) => {
      if (getroffen.length === 0) this.angetippt(zeiger); // Knöpfe haben Vorrang
    });
    this.muenzzaehler = erzeugeMuenzzaehler(this, spielstand.muenzen);
    // Unten links, damit er oben links die Sterne der Lese-Höhle nicht verdeckt
    erzeugeKnopf(this, 20, 236, 28, 28, '🎒', () => {
      this.scene.start('SchrankSzene', { weltId: this.weltId, feld: { ...this.feld } });
    }, { schrift: 14 }).setDepth(30);
    this.zeigeSterne();
    this.zeigeTore();
    try { globalThis.localStorage?.setItem(WELT_SCHLUESSEL, weltId); } catch { /* egal */ } // Start nach dem Neuladen

    // Neuer Stand vom Server, z. B. von einem anderen Gerät (Issue #22): Münzen und Sterne neu zeichnen
    const neuerStand = () => this.zeigeNeuenStand();
    this.game.events.on('spielstand-neu', neuerStand);
    this.events.once('shutdown', () => this.game.events.off('spielstand-neu', neuerStand));
    this.cameras.main.setBounds(0, 0, karte.widthInPixels, karte.heightInPixels);
    klang().musik(true, this.weltId); // Issue #29, eigene Melodie je Welt (#33)
  }

  // Im Winter Schnee und Tannen statt Wiese und Laubbäumen; die Kollision sieht man nie
  ebeneSichtbar(name, namen) {
    if (name === 'kollision' || name === 'winter-kollision') return false;
    if (name === 'winter-boden' || name === 'winter-objekte') return this.winter;
    if (name === 'objekte') return !(this.winter && namen.has('winter-objekte'));
    return true;
  }

  // Lia steht vor einem Ort oder vor dem Geschenk
  angekommen(ort) {
    if (ort.id === 'geschenk') this.oeffneGeschenk();
    else this.zeigeSchild(ort);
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
    const { ziel, weg, ort } = bestimmeZiel(this.raster, this.ziele, this.feld, { x: feld.x, y: feld.y });
    this.weg = weg;
    this.zielOrt = ort;
    this.versteckeSchild();

    if (weg.length === 0 && !this.laeuft) {
      this.zielMarke.setVisible(false);
      if (ort) this.angekommen(ort);
      return;
    }
    this.zeigeZielMarke(ziel);
    if (!this.laeuft) this.naechsterSchritt();
  }

  naechsterSchritt() {
    const feld = this.weg.shift();
    if (!feld) {
      this.laeuft = false;
      this.haustierSetztSich();
      this.zielMarke.setVisible(false);
      if (this.zielOrt) this.angekommen(this.zielOrt);
      return;
    }
    this.laeuft = true;
    const richtung = feld.x - this.feld.x;
    if (richtung !== 0) for (const teil of this.figur.list) teil.setFlipX(richtung < 0);
    this.folgeHaustier(this.feld);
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

  // ---------- Haustier (Issue #25) ----------

  // Wo das Tier sitzt: auf dem Feld hinter Lia, oder (am Anfang) neben ihr
  tierLage() {
    if (this.tierFeld) return this.feldMitte(this.tierFeld);
    const lia = this.feldMitte(this.feld);
    return { x: lia.x - 9, y: lia.y + 3 };
  }

  zeigeHaustier() {
    this.haustier?.destroy();
    this.haustier = null;
    const tier = getragenesHaustier(this.registry.get('spielstand').aussehen);
    this.haustierId = tier?.id ?? null;
    if (!tier) return;
    const lage = this.tierLage();
    this.haustier = haustierBild(this, lage.x, lage.y + 4, tier).setOrigin(0.5, 1).setScale(0.75).setDepth(9);
  }

  // Ein Schritt hinterher auf das Feld, das Lia gerade verlässt, mit kleinen Hüpfern wie sie
  folgeHaustier(feld) {
    if (!this.haustier) return;
    const von = this.tierLage();
    this.tierFeld = { ...feld };
    const ziel = this.feldMitte(feld);
    // Die Tiere schauen im Bild nach links
    if (ziel.x !== von.x) this.haustier.setFlipX(ziel.x > von.x);
    this.tweens.killTweensOf(this.haustier);
    this.haustier.setScale(0.75);
    this.tweens.add({
      targets: this.haustier,
      x: ziel.x,
      duration: SCHRITT_MS,
      onUpdate: (tween) => {
        const hoehe = Math.round(Math.sin(tween.progress * Math.PI) * HUEPFER);
        this.haustier.y = von.y + 4 + (ziel.y - von.y) * tween.progress - hoehe;
      },
    });
  }

  // Bleibt Lia stehen, setzt es sich: kurz gestaucht
  haustierSetztSich() {
    if (!this.haustier) return;
    this.tweens.add({ targets: this.haustier, scaleY: 0.62, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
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

  // Drei Sterne über jedem spielbaren Dungeon. Eine Stufe, die sie gerade zum ersten Mal
  // geschafft hat (neuerStern aus der DungeonSzene), springt nach kurzer Pause auf.
  zeigeSterne() {
    const spielstand = this.registry.get('spielstand');
    const neu = this.registry.get('neuerStern');
    this.registry.remove('neuerStern');
    const kachel = this.karte.tileWidth;
    this.sternAnzeigen = [];
    for (const ort of this.orte) {
      const weltOrt = this.welt.orte.find((o) => o.id === ort.id);
      if (!dungeonOffen(weltOrt)) continue;
      const lernbereich = weltOrt.lernbereich;
      const geschafft = geschaffteSterne(spielstand, this.weltId, lernbereich);
      const b = ort.bereich;
      const x = Math.round((b.links + b.breite / 2) * kachel);
      const y = Math.max(6, b.oben * kachel - 5);
      const hintergrund = this.add.rectangle(0, 0, 30, 10, 0xfff6dc, 0.85).setStrokeStyle(1, 0x6b4a2b, 0.6);
      const sterne = [1, 2, 3].map((stufe) => this.add.text((stufe - 2) * 9, 0, '★', {
        fontFamily: 'Verdana, sans-serif', fontSize: '9px', color: geschafft.has(stufe) ? STERN_GOLD : STERN_GRAU,
      }).setOrigin(0.5));
      this.add.container(x, y, [hintergrund, ...sterne]).setDepth(8);
      this.sternAnzeigen.push({ lernbereich, sterne });
      const istNeu = neu && neu.welt === this.weltId && neu.dungeon === lernbereich && geschafft.has(neu.sterne);
      if (istNeu) this.neuerStern(sterne[neu.sterne - 1], x + (neu.sterne - 2) * 9, y);
    }
  }

  // Tore mit Sterne-Schwelle: Anzeige "★ 5/8" neben dem Tor; geht es gerade auf, einmal feiern (Issue #32)
  torStandVon(weltOrt) {
    return torStand(this.registry.get('spielstand'), this.weltId, weltOrt, INHALTE.welten);
  }

  zeigeTore() {
    this.torAnzeigen ??= [];
    for (const anzeige of this.torAnzeigen) anzeige.container.destroy();
    this.torAnzeigen = [];
    const kachel = this.karte.tileWidth;
    for (const ort of this.orte) {
      const weltOrt = this.welt.orte.find((o) => o.id === ort.id);
      if (weltOrt?.art !== 'tor' || !weltOrt.sterneProzent) continue;
      const stand = this.torStandVon(weltOrt);
      const b = ort.bereich;
      if (stand.offen) {
        if (!schonGefeiert(globalThis.localStorage, weltOrt.id)) {
          merkeGefeiert(globalThis.localStorage, weltOrt.id);
          this.time.delayedCall(1600, () => this.feiereTor(ort, b)); // nach dem neuen Stern (zeigeSterne)
        }
        continue;
      }
      // Rechts neben dem Tor, damit sie den Weg darunter frei sieht
      const x = (b.links + b.breite) * kachel + 17;
      const y = b.oben * kachel + kachel / 2;
      // Genug Sterne, aber dort wird noch gebaut: voll, mit Baustellenschild
      const zahl = `★ ${Math.min(stand.sterne, stand.noetig)}/${stand.noetig}${stand.genug ? ' 🚧' : ''}`;
      const text = this.add.text(0, 0, zahl, {
        fontFamily: 'Verdana, sans-serif', fontSize: '8px', fontStyle: 'bold', color: '#8a6d00',
      }).setOrigin(0.5);
      const kasten = this.add.rectangle(0, 0, text.width + 6, 11, 0xfff6dc, 0.9).setStrokeStyle(1, 0x6b4a2b, 0.6);
      const container = this.add.container(Math.round(x), Math.round(y), [kasten, text]).setDepth(8);
      this.torAnzeigen.push({ container, id: weltOrt.id });
    }
  }

  feiereTor(ort, b) {
    const kachel = this.karte.tileWidth;
    const x = (b.links + b.breite / 2) * kachel;
    const y = (b.oben + b.hoehe / 2) * kachel;
    klang().spiele('fanfare');
    // Die beiden Torflügel schwingen auf
    for (const seite of [-1, 1]) {
      const fluegel = this.add.rectangle(x + seite * kachel / 2, y, kachel, kachel, 0x8a5a2b)
        .setStrokeStyle(1, 0x3b2a1a).setOrigin(seite < 0 ? 1 : 0, 0.5).setDepth(9);
      fluegel.x = x;
      this.tweens.add({ targets: fluegel, scaleX: 0.1, alpha: 0, duration: 900, ease: 'Quad.easeIn', onComplete: () => fluegel.destroy() });
    }
    this.sternFunken(x, y, 12, 30);
    this.time.delayedCall(500, () => this.zeigeSchild(ort, 'Das Tor ist offen!'));
  }

  // Goldene Sterne fliegen im Kreis auseinander (Tor, Geschenk)
  sternFunken(x, y, anzahl, weite) {
    for (let i = 0; i < anzahl; i++) {
      const winkel = (i / anzahl) * Math.PI * 2;
      const funke = this.add.text(x, y, '★', { fontFamily: 'Verdana, sans-serif', fontSize: '8px', color: STERN_GOLD })
        .setOrigin(0.5).setDepth(21);
      this.tweens.add({
        targets: funke, x: x + Math.cos(winkel) * weite, y: y + Math.sin(winkel) * weite * (22 / 30), alpha: 0,
        delay: 200 + (i % 3) * 80, duration: 900, ease: 'Quad.easeOut', onComplete: () => funke.destroy(),
      });
    }
  }

  // ---------- Winter (Issue #82) ----------

  // Unterkante eines Feldes: Schneemann und Geschenk stehen dort mit Ursprung (0.5, 1)
  feldBoden(feld) {
    const mitte = this.feldMitte(feld);
    return { x: mitte.x, y: mitte.y + this.karte.tileHeight / 2 };
  }

  zeigeWinter(tiled, spielstand) {
    const { grafik, geschenk: inhalt } = this.welt.winter;
    const { schneemann, geschenk } = winterAusTiled(tiled);
    if (schneemann) {
      const unten = this.feldBoden(schneemann);
      this.add.image(unten.x, unten.y, HAUSTIER_TEXTUR, grafik.schneemann).setOrigin(0.5, 1).setDepth(9);
    }
    const artikel = INHALTE.kiosk.artikel.find((a) => a.id === inhalt?.artikel);
    if (!geschenk || !artikel) return;
    const offen = spielstand.hat(artikel.id);
    const unten = this.feldBoden(geschenk.feld);
    const bild = this.add.image(unten.x, unten.y, HAUSTIER_TEXTUR, offen ? grafik.geschenkOffen : grafik.geschenk)
      .setOrigin(0.5, 1).setDepth(9);
    const ziel = {
      id: 'geschenk', titel: inhalt.name, eingang: geschenk.eingang,
      bereich: { links: geschenk.feld.x, oben: geschenk.feld.y, breite: 1, hoehe: 1 },
    };
    this.geschenk = { inhalt, artikel, bild, ziel, offen };
    this.ziele = [...this.orte, ziel];
  }

  // Schild über dem Geschenk; mit automatischem Vorlesen wird es auch gesprochen
  geschenkSchild(titel, text) {
    this.zeigeSchild({ ...this.geschenk.ziel, titel }, text);
    if (automatischAn(globalThis.localStorage)) vorleser(INHALTE.vorlesen).sage({ text: `${titel}. ${text}` });
  }

  async oeffneGeschenk() {
    const geschenk = this.geschenk;
    if (!geschenk || this.oeffnet) return; // läuft schon: doppeltes Tippen nicht zählen
    if (geschenk.offen) {
      this.geschenkSchild(geschenk.inhalt.name, geschenk.inhalt.leer);
      return;
    }
    this.oeffnet = true;
    const ergebnis = await this.registry.get('spielstand').oeffneGeschenk(geschenk.inhalt);
    // Während der Server antwortete, hat sie die Karte verlassen: dann nichts mehr zeichnen
    if (this.geschenk !== geschenk || !this.sys.isActive()) return;
    if (!ergebnis.ok) {
      // Kein Netz: das Geschenk bleibt zu, ohne Fehler und ohne Strafe
      this.oeffnet = false;
      this.geschenkSchild(geschenk.inhalt.name, geschenk.inhalt.spaeter);
      return;
    }
    geschenk.offen = true;
    this.spieleGeschenk(geschenk, ergebnis);
  }

  // Wackeln, aufspringen, die Mütze steigt heraus und fliegt Lia auf den Kopf
  spieleGeschenk(geschenk, ergebnis) {
    const { bild, artikel, inhalt } = geschenk;
    const grafik = this.welt.winter.grafik;
    this.tweens.add({
      targets: bild, angle: { from: -10, to: 10 }, duration: 110, yoyo: true, repeat: 2, ease: 'Sine.easeInOut',
      onComplete: () => {
        bild.setAngle(0).setFrame(grafik.geschenkOffen);
        klang().spiele('fanfare');
        const muetze = teilBild(this, INHALTE.figur, artikel.grafik, bild.x, bild.y - 8).setScale(0.4).setDepth(21);
        this.tweens.add({
          targets: muetze, y: bild.y - 28, scale: 1.6, duration: 500, ease: 'Back.easeOut',
          onComplete: () => this.tweens.add({
            // Der Hut liegt im Bild oben; an der Stelle der Figur sitzt er genau auf ihrem Kopf
            targets: muetze, x: this.figur.x, y: this.figur.y, scale: 1, duration: 450, delay: 250, ease: 'Quad.easeIn',
            onComplete: () => {
              muetze.destroy();
              const spielstand = this.registry.get('spielstand');
              if (!ergebnis.schon) spielstand.zieheAn('hut', artikel.id);
              kleideLia(this, this.figur, spielstand.aussehen);
              this.sternFunken(this.figur.x, this.figur.y - 6, 10, 22);
              klang().spiele('stern');
              this.geschenkSchild(artikel.name, inhalt.satz);
              this.oeffnet = false;
            },
          }),
        });
      },
    });
  }

  zeigeNeuenStand() {
    this.zeigeTore();
    const spielstand = this.registry.get('spielstand');
    // Auf einem anderen Gerät schon geöffnet: hier liegt es dann auch offen da
    if (this.geschenk && !this.geschenk.offen && !this.oeffnet && spielstand.hat(this.geschenk.artikel.id)) {
      this.geschenk.offen = true;
      this.geschenk.bild.setFrame(this.welt.winter.grafik.geschenkOffen);
    }
    this.muenzzaehler.setWert(spielstand.muenzen);
    // Auf einem anderen Gerät umgezogen
    kleideLia(this, this.figur, spielstand.aussehen);
    if ((getragenesHaustier(spielstand.aussehen)?.id ?? null) !== this.haustierId) this.zeigeHaustier();
    for (const { lernbereich, sterne } of this.sternAnzeigen) {
      const geschafft = geschaffteSterne(spielstand, this.weltId, lernbereich);
      sterne.forEach((stern, i) => stern.setColor(geschafft.has(i + 1) ? STERN_GOLD : STERN_GRAU));
    }
  }

  neuerStern(stern, x, y) {
    stern.setColor(STERN_GRAU);
    this.time.delayedCall(500, () => {
      stern.setColor(STERN_GOLD).setScale(0.2);
      klang().spiele('stern');
      this.tweens.add({ targets: stern, scale: 2.2, duration: 260, ease: 'Back.easeOut', yoyo: true, hold: 350 });
      for (let i = 0; i < 6; i++) {
        const winkel = (i / 6) * Math.PI * 2;
        const funke = this.add.text(x, y, '★', { fontFamily: 'Verdana, sans-serif', fontSize: '6px', color: STERN_GOLD })
          .setOrigin(0.5).setDepth(9);
        this.tweens.add({
          targets: funke, x: x + Math.cos(winkel) * 16, y: y + Math.sin(winkel) * 12, alpha: 0,
          delay: 150, duration: 600, ease: 'Quad.easeOut', onComplete: () => funke.destroy(),
        });
      }
    });
  }

  // Namensschild über dem Gebäude, z. B. "Lese-Höhle"
  zeigeSchild(ort, zusatz = null) {
    this.versteckeSchild();
    const breite = this.karte.widthInPixels;
    const kachel = this.karte.tileHeight;
    const weltOrt = this.welt.orte.find((o) => o.id === ort.id);
    const imBau = Boolean(weltOrt?.baustelle);
    const tor = weltOrt?.art === 'tor' ? this.torStandVon(weltOrt) : null; // Issue #32
    const torText = tor && torSchild(tor, INHALTE.welten[weltOrt.ziel]?.welt);
    const unterzeile = zusatz ?? (imBau ? `${BAUSTELLE_TEXT} 🚧` : torText);
    if (torText && !zusatz && automatischAn(globalThis.localStorage)) vorleser(INHALTE.vorlesen).sage({ text: torText });
    const text = this.add.text(0, 0, unterzeile ? `${ort.titel}\n${unterzeile}` : ort.titel, {
      fontFamily: 'Verdana, sans-serif', fontSize: '10px', fontStyle: 'bold', color: '#3b2a1a', align: 'center',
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

    const istKiosk = weltOrt?.art === 'kiosk'; // Issue #23
    const istTor = Boolean(tor?.offen); // Issue #32, #33
    if (dungeonOffen(weltOrt) || istKiosk || istTor) {
      // Knopf ▶ neben dem Schild; das Schild bleibt stehen, bis sie woanders hintippt
      const knopf = erzeugeKnopf(this, kasten.width / 2 + 16, 0, 26, 26, '▶', () => {
        if (istTor) {
          klang().spiele('wusch');
          this.scene.start('KartenSzene', { weltId: weltOrt.ziel, ortId: weltOrt.zielOrt });
          return;
        }
        this.scene.start(istKiosk ? 'KioskSzene' : 'DungeonSzene', { weltId: this.weltId, ortId: ort.id });
      }, { schrift: 13, farben: FARBEN.aktion, radius: 13 });
      this.schild.add(knopf);
      if (this.schild.x + kasten.width / 2 + 36 > breite) this.schild.x = breite - kasten.width / 2 - 36;
      this.tweens.add({ targets: knopf, scale: 1.15, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return;
    }
    const schild = this.schild;
    this.time.delayedCall(unterzeile ? SCHILD_MS * 1.5 : SCHILD_MS, () => { if (this.schild === schild) this.versteckeSchild(); });
  }

  versteckeSchild() {
    if (!this.schild) return;
    this.schild.destroy();
    this.schild = null;
  }
}
