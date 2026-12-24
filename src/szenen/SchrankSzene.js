import Phaser from 'phaser';
import { INHALTE } from '../inhalte.js';
import { erzeugeKnopf, FARBEN } from '../ui/knopf.js';
import { teilBild } from '../figur.js';
import { erzeugeLia, kleideLia, getragenesHaustier, haustierBild } from '../ui/lia.js';
import { vorleser, automatischAn } from '../ui/vorlesen.js';
import { klang } from '../ui/klang.js';

// Der Kleiderschrank (Issue #25): umziehen mit allem, was sie gekauft hat. Reiter wie im Kiosk.
// Ein Tipp zieht an, ein zweiter Tipp auf dasselbe zieht wieder aus; "Ohne" steht immer vorn.
// Umziehen geht auch ohne Netz, der Spielstand schickt es später (Ingos Wahl).

const SCHRIFT = 'Verdana, sans-serif';
const DUNKEL = '#3b2a1a';
const GRUEN = '#2e6b1f';

// Wie im Kiosk: Reiter oben, darunter höchstens 2 Reihen à 4 Karten, Lia groß links
const LAGE = {
  reiterY: 72, reiterBreite: 70, reiterAbstand: 76,
  karteY: 108, karteBreite: 52, karteHoehe: 46, karteAbstand: 58, reihenAbstand: 50, proReihe: 4, karteMitte: 234,
  nameY: 210, liaX: 50, liaY: 194, tierX: 92, bodenY: 230,
};
// Mehr als 8 Karten (Sachen aus beiden Kiosken, Issue #35): kleinere Karten, 6 pro Reihe
const KOMPAKT = { karteBreite: 42, karteHoehe: 40, karteAbstand: 46, reihenAbstand: 46, proReihe: 6, bild: 2, haken: [15, -14] };
// Mehr als 12 Karten (dazu die Mütze aus dem Geschenk, Issue #82): 3 Reihen zu 6. Die unterste Reihe
// endet bei y 192, vor dem Namen (nameY 210); 6 Karten reichen von x 121 bis 347, in der Schranktür (120 bis 348).
const KLEIN = { karteBreite: 36, karteHoehe: 32, karteAbstand: 38, reihenAbstand: 34, proReihe: 6, bild: 1.8, haken: [13, -11] };
const NORMAL = { karteBreite: LAGE.karteBreite, karteHoehe: LAGE.karteHoehe, karteAbstand: LAGE.karteAbstand, reihenAbstand: LAGE.reihenAbstand, proReihe: LAGE.proReihe, bild: 2.5, haken: [19, -16] };

export class SchrankSzene extends Phaser.Scene {
  constructor() {
    super('SchrankSzene');
  }

  create({ weltId = 'welt-1', feld = null } = {}) {
    this.weltId = weltId;
    this.feld = feld;
    this.kiosk = INHALTE.kiosk;
    this.texte = this.kiosk.schrank;
    this.spielstand = this.registry.get('spielstand');
    this.gruppe = this.kiosk.gruppen[0].id;
    this.letzteAnsage = this.texte.begruessung;

    this.zeichneZimmer();
    erzeugeKnopf(this, 20, 20, 28, 28, '⌂', () => this.zurKarte(), { schrift: 18 });
    this.add.text(this.scale.width / 2, 20, this.texte.titel, {
      fontFamily: SCHRIFT, fontSize: '16px', fontStyle: 'bold', color: DUNKEL,
    }).setOrigin(0.5).setDepth(31);

    this.lia = erzeugeLia(this, LAGE.liaX, LAGE.liaY, this.spielstand.aussehen).setScale(4).setDepth(12);
    this.zeigeHaustier();
    klang().musik(true, this.weltId); // Issue #29, eigene Melodie je Welt (#33)
    this.erzeugeVorleseKnopf();
    this.zeigeReiter();
    this.zeigeFach();
    this.sageAutomatisch(this.texte.begruessung);
  }

  zeichneZimmer() {
    const { width, height } = this.scale;
    this.add.rectangle(0, 0, width, height, 0xeedcbc).setOrigin(0);
    // Der Schrank hinter dem Fach
    const holz = this.add.graphics().setDepth(1);
    holz.fillStyle(0xb57f45, 1).fillRoundedRect(112, 40, 244, 186, 6);
    holz.fillStyle(0xf6ead2, 1).fillRect(120, 58, 228, 160);
    holz.fillStyle(0x8a5a2b, 1).fillRect(112, 40, 244, 12);
    holz.lineStyle(1.5, 0x6b4a2b, 1).strokeRoundedRect(112, 40, 244, 186, 6);
    // Boden
    holz.fillStyle(0x9b6b3a, 1).fillRect(0, LAGE.bodenY, width, height - LAGE.bodenY);
    holz.fillStyle(0xb57f45, 1).fillRect(0, LAGE.bodenY, width, 3);
  }

  artDerGruppe(gruppe = this.gruppe) {
    return this.kiosk.artikel.find((a) => a.gruppe === gruppe)?.art;
  }

  // ---------- Reiter ----------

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
    this.zeigeReiter();
    this.zeigeFach();
    this.sage(gruppe.name);
  }

  // ---------- Fach: "Ohne" und die gekauften Sachen der Gruppe ----------

  zeigeFach() {
    for (const teil of this.fach ?? []) teil.destroy();
    this.fach = [];
    const art = this.artDerGruppe();
    const getragen = this.spielstand.aussehen[art];
    const gekauft = this.kiosk.artikel.filter((a) => a.gruppe === this.gruppe && this.spielstand.hat(a.id));

    if (gekauft.length === 0) {
      this.fach.push(this.add.text(LAGE.karteMitte, LAGE.karteY + 40, this.texte.leer, {
        fontFamily: SCHRIFT, fontSize: '13px', fontStyle: 'bold', color: DUNKEL, align: 'center', wordWrap: { width: 200 },
      }).setOrigin(0.5).setDepth(8));
      return;
    }

    const karten = [null, ...gekauft]; // null = "Ohne"
    const L = karten.length > 12 ? KLEIN : karten.length > 8 ? KOMPAKT : NORMAL;
    karten.forEach((a, i) => {
      const reihe = Math.floor(i / L.proReihe);
      const inReihe = Math.min(L.proReihe, karten.length - reihe * L.proReihe);
      const spalte = i % L.proReihe;
      const x = LAGE.karteMitte + (spalte - (inReihe - 1) / 2) * L.karteAbstand;
      const y = LAGE.karteY + reihe * L.reihenAbstand;
      const an = (a?.id ?? null) === getragen;
      const karte = erzeugeKnopf(this, x, y, L.karteBreite, L.karteHoehe, a ? '' : this.texte.ohne, () => this.tippe(art, a), {
        schrift: 12, farben: an ? FARBEN.aktion : FARBEN.normal,
      }).setDepth(8);
      if (a) {
        const versatz = ({ hut: 12, haustier: 0 }[a.art] ?? -2) * (L.bild / 2.5);
        karte.add(this.artikelBild(a, 0, versatz).setScale(a.art === 'haustier' ? L.bild * 0.8 : L.bild));
      }
      if (an) {
        const [hx, hy] = L.haken;
        const haken = this.add.circle(hx, hy, 7, 0x8fd16a).setStrokeStyle(1.5, 0x3e7d2a);
        const zeichen = this.add.text(hx, hy, '✓', { fontFamily: SCHRIFT, fontSize: '10px', fontStyle: 'bold', color: '#1f3d14' }).setOrigin(0.5);
        karte.add([haken, zeichen]);
      }
      this.fach.push(karte);
    });

    // Name dessen, was sie in diesem Reiter trägt
    const traegt = gekauft.find((a) => a.id === getragen);
    this.fach.push(this.add.text(LAGE.karteMitte, LAGE.nameY, traegt ? `${traegt.name} ✓` : '', {
      fontFamily: SCHRIFT, fontSize: '14px', fontStyle: 'bold', color: GRUEN, align: 'center',
    }).setOrigin(0.5).setDepth(8));
  }

  artikelBild(artikel, x, y) {
    if (artikel.art === 'haustier') return haustierBild(this, x, y, artikel);
    return teilBild(this, INHALTE.figur, artikel.grafik, x, y);
  }

  // Antippen: anziehen; dasselbe nochmal oder "Ohne": ausziehen
  tippe(art, artikel) {
    const getragen = this.kiosk.artikel.find((a) => a.id === this.spielstand.aussehen[art]) ?? null;
    const ausziehen = !artikel || artikel.id === getragen?.id;
    if (ausziehen && !getragen) return; // "Ohne", und sie trägt schon nichts
    this.spielstand.zieheAn(art, ausziehen ? null : artikel.id);
    kleideLia(this, this.lia, this.spielstand.aussehen);
    this.zeigeHaustier();
    klang().spiele('wusch');
    this.tweens.add({ targets: this.lia, y: LAGE.liaY - 8, duration: 120, yoyo: true });
    this.zeigeFach();
    this.sage(ausziehen ? `${getragen.name} ${this.texte.ausgezogen}` : `${artikel.name} ${this.texte.angezogen}`);
  }

  zeigeHaustier() {
    this.haustier?.destroy();
    this.haustier = null;
    const tier = getragenesHaustier(this.spielstand.aussehen);
    if (!tier) return;
    this.haustier = haustierBild(this, LAGE.tierX, LAGE.liaY + 16, tier).setOrigin(0.5, 1).setScale(3).setDepth(12);
    this.tweens.add({ targets: this.haustier, angle: { from: -5, to: 5 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // ---------- Vorlesen (wie im Kiosk) ----------

  erzeugeVorleseKnopf() {
    this.vorleser = vorleser(INHALTE.vorlesen);
    this.automatisch = automatischAn(globalThis.localStorage);
    const knopf = erzeugeKnopf(this, 54, 20, 28, 28, '🔊', () => this.vorleser.sage({ text: this.letzteAnsage }), { schrift: 14 });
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

  sage(text) {
    this.letzteAnsage = text;
    this.sageAutomatisch(text);
  }

  sageAutomatisch(text) {
    if (this.automatisch) this.vorleser.sage({ text });
  }

  zurKarte() {
    this.scene.start('KartenSzene', { weltId: this.weltId, feld: this.feld });
  }
}
