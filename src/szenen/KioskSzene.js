import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';
import { erzeugeFigur, setzeEbene, teilBild } from '../figur.js';
import { erzeugeLia, kleideLia, getragenesHaustier, haustierBild } from '../ui/lia.js';
import { erzeugeMuenzzaehler, MUENZ_TEXTUR } from '../ui/muenzzaehler.js';
import { vorleser, automatischAn } from '../ui/vorlesen.js';
import { klang } from '../ui/klang.js';

// Der Kiosk (Issue #23): Artikel ansehen, an Lia anprobieren und mit Münzen kaufen. Reiter je Gruppe (Issue #24).
// Kaufen ist ein zweiter Schritt (erst antippen und anprobieren, dann "Kaufen"), damit nichts aus Versehen passiert.
// Mit Server geht Kaufen nur online; ohne Verbindung hat der Kiosk zu (Ingos Wahl).
// Lia kommt so angezogen, wie sie ist; Gekauftes zieht sie gleich an (Issue #25).

const SCHRIFT = 'Verdana, sans-serif';
const DUNKEL = '#3b2a1a';
const ORANGE = '#d9730d';
const GRUEN = '#2e6b1f';

// Reiter oben, darunter das Regal mit höchstens 2 Reihen à 4 Karten (Issue #24)
const LAGE = {
  reiterY: 72, reiterBreite: 70, reiterAbstand: 76,
  karteY: 108, karteBreite: 52, karteHoehe: 46, karteAbstand: 58, reihenAbstand: 50, proReihe: 4, karteMitte: 212,
  nameY: 190, knopfY: 213, balkenY: 216,
  liaX: 50, liaY: 194, tierX: 92, verkaeuferinX: 352, verkaeuferinY: 212,
  thekeY: 230, kasseX: 322,
};

export class KioskSzene extends Phaser.Scene {
  constructor() {
    super('KioskSzene');
  }

  create({ weltId = 'welt-1', ortId = 'kiosk' } = {}) {
    this.weltId = weltId;
    this.ortId = ortId;
    this.kiosk = INHALTE.kiosk;
    this.spielstand = this.registry.get('spielstand');
    this.gewaehlt = null;
    this.gruppe = this.kiosk.gruppen[0].id;
    this.detail = [];
    this.geschlossen = false;

    this.zeichneLaden();
    erzeugeKnopf(this, 20, 20, 28, 28, '⌂', () => this.zurKarte(), { schrift: 18 });
    this.add.text(this.scale.width / 2, 20, 'Kiosk', {
      fontFamily: SCHRIFT, fontSize: '16px', fontStyle: 'bold', color: DUNKEL,
    }).setOrigin(0.5).setDepth(31);
    this.muenzzaehler = erzeugeMuenzzaehler(this, this.spielstand.muenzen);

    // Lia zum Anprobieren links, die Verkäuferin rechts hinter der Theke
    this.lia = erzeugeLia(this, LAGE.liaX, LAGE.liaY, this.spielstand.aussehen).setScale(4).setDepth(12);
    const verkaeuferin = { ...INHALTE.figur, name: 'Verkäuferin', ebenen: this.kiosk.verkaeuferin };
    this.verkaeuferin = erzeugeFigur(this, LAGE.verkaeuferinX, LAGE.verkaeuferinY, verkaeuferin).setScale(3).setDepth(4);

    klang().musik(true, this.weltId); // Issue #29, eigene Melodie je Welt (#33)
    this.erzeugeVorleseKnopf();
    this.zeigeReiter();
    this.zeigeRegal();
    this.probiereAn(null);
    this.sageAutomatisch(this.kiosk.texte.begruessung);

    // Mit Server: erst schauen, ob er da ist, und die Münzen von dort holen
    if (this.spielstand.mitServer) {
      this.spielstand.aktualisiere().then((ok) => {
        if (!this.scene.isActive()) return;
        this.geschlossen = !ok;
        this.muenzzaehler.setWert(this.spielstand.muenzen);
        this.zeigeRegal();
        this.zeigeDetail();
      });
    }
  }

  // ---------- Reiter: Hüte, Kleidung, Tiere ----------

  zeigeReiter() {
    for (const teil of this.reiter ?? []) teil.destroy();
    const gruppen = this.kiosk.gruppen;
    this.reiter = gruppen.map((g, i) => {
      const x = LAGE.karteMitte + (i - (gruppen.length - 1) / 2) * LAGE.reiterAbstand;
      return erzeugeKnopf(this, x, LAGE.reiterY, LAGE.reiterBreite, 22, `${g.zeichen} ${g.name}`, () => this.waehleGruppe(g), {
        schrift: 11, farben: g.id === this.gruppe ? FARBEN.aktion : FARBEN.normal, radius: 6,
      }).setDepth(9);
    });
  }

  waehleGruppe(gruppe) {
    if (gruppe.id === this.gruppe) return;
    this.gruppe = gruppe.id;
    this.gewaehlt = null;
    this.probiereAn(null);
    this.zeigeReiter();
    this.zeigeRegal();
    this.zeigeDetail();
    this.sageAutomatisch(gruppe.name);
  }

  // ---------- Laden ----------

  zeichneLaden() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0xf3e3c3).setOrigin(0);
    // Rot-weiße Markise wie auf der Karte, unten mit Bögen
    const markise = this.add.graphics().setDepth(2);
    const streifen = 16;
    for (let i = 0; i * streifen < width; i++) {
      markise.fillStyle(i % 2 ? 0xfff6dc : 0xd2452f, 1).fillRect(i * streifen, 36, streifen, 16);
      markise.fillCircle(i * streifen + streifen / 2, 52, streifen / 2);
    }
    markise.lineStyle(1, 0x8a2a1a, 0.6).lineBetween(0, 36, width, 36);
    // Theke unten
    const theke = this.add.graphics().setDepth(6);
    theke.fillStyle(0x6b4a2b, 1).fillRect(0, LAGE.thekeY, width, height - LAGE.thekeY);
    theke.fillStyle(0x8a5a2b, 1).fillRect(0, LAGE.thekeY, width, 6);
    theke.fillStyle(0xa8743c, 1).fillRect(0, LAGE.thekeY, width, 2);
    // Kasse auf der Theke
    this.add.rectangle(LAGE.kasseX, LAGE.thekeY - 7, 26, 14, 0x9aa7b0).setStrokeStyle(1.5, 0x4a5560).setDepth(7);
    this.add.rectangle(LAGE.kasseX, LAGE.thekeY - 16, 18, 5, 0x4a5560).setDepth(7);
  }

  // ---------- Regal ----------

  zeigeRegal() {
    for (const teil of this.regal ?? []) teil.destroy();
    this.regal = [];
    this.karten = new Map();
    // Jeder Kiosk hat sein eigenes Angebot (Issue #35); gekauft ist gekauft, in allen Welten
    const artikel = this.kiosk.artikel.filter((a) => a.gruppe === this.gruppe && a.welt === this.weltId);
    artikel.forEach((a, i) => {
      // Volle Reihen zu 4, die letzte Reihe mittig
      const reihe = Math.floor(i / LAGE.proReihe);
      const inReihe = Math.min(LAGE.proReihe, artikel.length - reihe * LAGE.proReihe);
      const spalte = i % LAGE.proReihe;
      const x = LAGE.karteMitte + (spalte - (inReihe - 1) / 2) * LAGE.karteAbstand;
      const y = LAGE.karteY + reihe * LAGE.reihenAbstand;
      const karte = erzeugeKnopf(this, x, y, LAGE.karteBreite, LAGE.karteHoehe, '', () => this.waehle(a), {
        farben: a.id === this.gewaehlt?.id ? FARBEN.aktion : FARBEN.normal,
      });
      // Hüte sitzen oben in ihrer Kachel, Tiere füllen sie ganz: so stehen alle mittig über dem Preis
      const versatz = { hut: 12, haustier: -6 }[a.art] ?? -8;
      karte.add(this.artikelBild(a, 0, versatz).setScale(a.art === 'haustier' ? 2 : 2.5));
      if (this.spielstand.hat(a.id)) {
        const haken = this.add.circle(19, -16, 7, 0x8fd16a).setStrokeStyle(1.5, 0x3e7d2a);
        const zeichen = this.add.text(19, -16, '✓', { fontFamily: SCHRIFT, fontSize: '10px', fontStyle: 'bold', color: '#1f3d14' }).setOrigin(0.5);
        karte.add([haken, zeichen]);
      } else {
        const preis = this.add.text(3, 15, String(a.preis), {
          fontFamily: SCHRIFT, fontSize: '11px', fontStyle: 'bold', color: DUNKEL,
        }).setOrigin(0, 0.5);
        const muenze = this.add.image(-5, 15, MUENZ_TEXTUR).setScale(1);
        // Münze und Preis zusammen mittig, auch bei dreistelligen Preisen (Issue #26)
        const breite = muenze.displayWidth + 2 + preis.width;
        muenze.setX(-breite / 2 + muenze.displayWidth / 2);
        preis.setX(muenze.x + muenze.displayWidth / 2 + 2);
        karte.add([muenze, preis]);
      }
      this.karten.set(a.id, karte);
      this.regal.push(karte);
    });
  }

  // Bild eines Artikels: Haustiere aus dem eigenen Bild, alles andere aus dem Figuren-Spritesheet
  artikelBild(artikel, x, y) {
    if (artikel.art === 'haustier') return haustierBild(this, x, y, artikel);
    return teilBild(this, INHALTE.figur, artikel.grafik, x, y);
  }

  // Anprobieren: Lia trägt, was sie anhat, und dazu den gewählten Artikel (statt des Teils derselben Art).
  // Ein Haustier sitzt neben ihr. null = so, wie sie gekommen ist.
  probiereAn(artikel) {
    kleideLia(this, this.lia, this.spielstand.aussehen);
    this.haustier?.destroy();
    this.haustier = null;
    const tier = artikel?.art === 'haustier' ? artikel : getragenesHaustier(this.spielstand.aussehen);
    if (tier) {
      this.haustier = this.artikelBild(tier, LAGE.tierX, LAGE.liaY + 16).setOrigin(0.5, 1).setScale(3).setDepth(12);
      this.tweens.add({ targets: this.haustier, angle: { from: -5, to: 5 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (artikel && artikel.art !== 'haustier') setzeEbene(this, this.lia, INHALTE.figur, artikel.art, artikel.grafik);
  }

  waehle(artikel) {
    this.gewaehlt = artikel;
    this.probiereAn(artikel);
    klang().spiele('wusch');
    this.tweens.add({ targets: this.lia, y: LAGE.liaY - 6, duration: 120, yoyo: true });
    this.zeigeRegal();
    this.zeigeDetail();
    this.sageAutomatisch(this.ansage());
  }

  // Was der Lautsprecher zum gewählten Artikel sagt
  ansage() {
    const a = this.gewaehlt;
    if (!a) return this.kiosk.texte.begruessung;
    const t = this.kiosk.texte;
    if (this.spielstand.hat(a.id)) return `${a.name}. ${t.gehoert_dir}`;
    const fehlt = a.preis - this.spielstand.muenzen;
    const rest = this.geschlossen ? t.zu : fehlt > 0 ? t.noch.replace('{anzahl}', fehlt) : '';
    return `${a.name}. ${a.preis} Münzen. ${rest}`.trim();
  }

  // ---------- Unter dem Regal: Name, Kaufen oder wie viel noch fehlt ----------

  zeigeDetail() {
    for (const teil of this.detail) teil.destroy();
    this.detail = [];
    const a = this.gewaehlt;
    if (!a) return;
    const mitte = LAGE.karteMitte;
    const t = this.kiosk.texte;
    const text = (y, inhalt, groesse, farbe = DUNKEL) => this.merke(this.add.text(mitte, y, inhalt, {
      fontFamily: SCHRIFT, fontSize: groesse + 'px', fontStyle: 'bold', color: farbe, align: 'center',
      wordWrap: { width: 210 },
    }).setOrigin(0.5).setDepth(8));

    text(LAGE.nameY, a.name, 14);
    if (this.spielstand.hat(a.id)) {
      text(LAGE.knopfY, t.gehoert_dir + ' ✓', 14, GRUEN);
      return;
    }
    if (this.geschlossen) {
      text(LAGE.knopfY, t.zu, 10, ORANGE);
      return;
    }
    const fehlt = a.preis - this.spielstand.muenzen;
    if (fehlt > 0) {
      // Spar-Balken: so viel hat sie schon
      text(LAGE.knopfY - 6, t.noch.replace('{anzahl}', fehlt), 11, ORANGE);
      const breite = 120;
      const anteil = Math.max(0, this.spielstand.muenzen) / a.preis;
      this.merke(this.add.rectangle(mitte, LAGE.balkenY + 4, breite, 10, 0xfff6dc).setStrokeStyle(1.5, 0x8a5a00).setDepth(8));
      this.merke(this.add.rectangle(mitte - breite / 2 + 1, LAGE.balkenY + 4, (breite - 2) * anteil, 8, 0xf5b800).setOrigin(0, 0.5).setDepth(8));
      text(LAGE.balkenY + 4.5, `${this.spielstand.muenzen} von ${a.preis}`, 7);
      return;
    }
    this.kaufKnopf = this.merke(erzeugeKnopf(this, mitte, LAGE.knopfY, 110, 26, t.kaufen, (knopf) => this.kaufe(a, knopf), {
      schrift: 15, farben: FARBEN.richtig,
    }).setDepth(8));
    this.tweens.add({ targets: this.kaufKnopf, scale: 1.06, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  merke(teil) {
    this.detail.push(teil);
    return teil;
  }

  // ---------- Kaufen ----------

  async kaufe(artikel, knopf) {
    knopf.sperre(); // bleibt gesperrt, solange der Server antwortet
    const vorher = this.spielstand.muenzen;
    const ergebnis = await this.spielstand.kaufe(artikel);
    if (!this.scene.isActive()) return;
    if (!ergebnis.ok) {
      if (ergebnis.grund === 'offline') this.geschlossen = true;
      this.muenzzaehler.setWert(this.spielstand.muenzen);
      this.zeigeRegal();
      this.zeigeDetail();
      this.sageAutomatisch(this.ansage());
      return;
    }
    // Gekauftes gleich anziehen (Issue #25, Ingos Wahl)
    if (!ergebnis.schon) this.spielstand.zieheAn(artikel.art, artikel.id);
    klang().spiele('kasse');
    this.bezahlt(vorher, this.spielstand.muenzen);
    this.zeigeRegal();
    this.zeigeDetail();
    this.sageAutomatisch(`${this.kiosk.texte.danke}`);
  }

  // Münzen fliegen aus dem Zähler in die Kasse, der Zähler zählt herunter, Lia hüpft
  bezahlt(vorher, nachher) {
    const start = this.muenzzaehler.ziel();
    const anzahl = Math.min(10, Math.max(1, vorher - nachher));
    const schritt = (vorher - nachher) / anzahl;
    for (let i = 0; i < anzahl; i++) {
      const muenze = this.add.image(start.x, start.y, MUENZ_TEXTUR).setScale(1.5).setDepth(40);
      this.tweens.add({
        targets: muenze, x: LAGE.kasseX, y: LAGE.thekeY - 14, scale: 1, delay: i * 70, duration: 380, ease: 'Quad.easeIn',
        onStart: () => this.muenzzaehler.setWert(Math.round(vorher - schritt * (i + 1))),
        onComplete: () => muenze.destroy(),
      });
    }
    this.time.delayedCall(anzahl * 70 + 400, () => {
      this.muenzzaehler.setWert(nachher);
      this.tweens.add({ targets: this.lia, y: LAGE.liaY - 14, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
      this.funken(LAGE.liaX, LAGE.liaY - 40);
    });
  }

  funken(x, y) {
    for (let i = 0; i < 8; i++) {
      const winkel = (i / 8) * Math.PI * 2;
      const stern = this.add.text(x, y, '★', { fontFamily: SCHRIFT, fontSize: '12px', color: '#e0a000' }).setOrigin(0.5).setDepth(41);
      this.tweens.add({
        targets: stern, x: x + Math.cos(winkel) * 34, y: y + Math.sin(winkel) * 34, alpha: 0, duration: 600,
        onComplete: () => stern.destroy(),
      });
    }
  }

  // ---------- Vorlesen (wie im Dungeon, Issue #21) ----------

  erzeugeVorleseKnopf() {
    this.vorleser = vorleser(INHALTE.vorlesen);
    this.automatisch = automatischAn(globalThis.localStorage);
    const knopf = erzeugeKnopf(this, 54, 20, 28, 28, '🔊', () => this.vorleser.sage({ text: this.ansage() }), { schrift: 14 });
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

  sageAutomatisch(text) {
    if (this.automatisch) this.vorleser.sage({ text });
  }

  zurKarte() {
    this.scene.start('KartenSzene', { weltId: this.weltId, ortId: this.ortId });
  }
}
