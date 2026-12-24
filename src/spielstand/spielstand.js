// Spielstand: Münzen und Level-Ergebnisse (Issue #9), ohne Phaser.
// Phase 1 speichert im Browser (localStorage). In Phase 1b (#11) kommt ein Speicher
// dazu, der die API nutzt; der Rest des Spiels bleibt gleich.
//
//   const stand = new Spielstand(browserSpeicher());
//   stand.muenzen                      -> aktuelle Münzen
//   stand.levelGeschafft(ergebnis)     -> { aufgaben, bonus, summe } und speichert
//   stand.inventar                     -> Ids der gekauften Kiosk-Artikel (Issue #23)
//   await stand.kaufe(artikel)         -> { ok: true } oder { ok: false, grund: 'zu-wenig' | 'offline' }
//   stand.aussehen                     -> { hut, oberteil, haustier }, was Lia trägt (Issue #25)
//   stand.zieheAn(art, id | null)      -> zieht an oder aus, auch ohne Netz
//   await stand.oeffneGeschenk(g)      -> { ok: true, schon? } oder { ok: false, grund: 'offline' }; g aus winter.geschenk
//                                         einer Welt, der Artikel kommt ohne Münzen ins Inventar (Issue #82)

import { muenzenFuer } from './muenzen.js';
import { ARTEN, leeresAussehen, bereinigeAussehen } from '../aussehen.js';

export const SPEICHER_SCHLUESSEL = 'lernspiel-spielstand';
const VERSION = 1;
const MAX_ERGEBNISSE = 200; // nur die letzten Ergebnisse behalten

function leererStand() {
  return { version: VERSION, muenzen: 0, ergebnisse: [], inventar: [], aussehen: leeresAussehen() };
}

// Prüft gelesene Daten und repariert, was kaputt ist, statt abzustürzen.
export function bereinige(daten) {
  const stand = leererStand();
  if (!daten || typeof daten !== 'object') return stand;
  const muenzen = Number(daten.muenzen);
  stand.muenzen = Number.isFinite(muenzen) && muenzen > 0 ? Math.floor(muenzen) : 0;
  if (Array.isArray(daten.ergebnisse)) {
    stand.ergebnisse = daten.ergebnisse.filter((e) => e && typeof e === 'object').slice(-MAX_ERGEBNISSE);
  }
  // Vom Server: geschaffte Level je Welt, Dungeon und Sternestufe (bleibt offline für die Sterne erhalten, Issue #20)
  if (Array.isArray(daten.level)) {
    stand.level = daten.level.filter((l) => l && typeof l === 'object' && typeof l.dungeon === 'string');
  }
  // Gekaufte Kiosk-Artikel (Issue #23)
  if (Array.isArray(daten.inventar)) stand.inventar = [...new Set(daten.inventar.filter((i) => typeof i === 'string'))];
  else stand.inventar = [];
  // Was sie trägt (Issue #25); aussehenOffen: noch nicht an den Server geschickt
  stand.aussehen = bereinigeAussehen(daten.aussehen, stand.inventar);
  if (daten.aussehenOffen === true) stand.aussehenOffen = true;
  return stand;
}

export class Spielstand {
  constructor(speicher, schluessel = SPEICHER_SCHLUESSEL) {
    this.speicher = speicher;
    this.schluessel = schluessel;
    this.daten = bereinige(this.lies());
  }

  // Ohne Server: alles bleibt auf diesem Gerät
  get mitServer() {
    return false;
  }

  lies() {
    try {
      const text = this.speicher.lesen(this.schluessel);
      return text ? JSON.parse(text) : null;
    } catch {
      return null; // kaputte Daten: neu anfangen
    }
  }

  speichere() {
    try {
      this.speicher.schreiben(this.schluessel, JSON.stringify(this.daten));
    } catch {
      // z. B. privates Fenster ohne Speicher: Spiel läuft trotzdem weiter
    }
  }

  get muenzen() {
    return this.daten.muenzen;
  }

  get ergebnisse() {
    return this.daten.ergebnisse;
  }

  get inventar() {
    return this.daten.inventar;
  }

  get aussehen() {
    return this.daten.aussehen;
  }

  // Anziehen (id) oder ausziehen (null). Nur Gekauftes; false, wenn es nicht geht.
  zieheAn(art, id) {
    if (!ARTEN.includes(art)) return false;
    if (id !== null && !this.hat(id)) return false;
    this.daten.aussehen = { ...this.daten.aussehen, [art]: id };
    this.speichere();
    return true;
  }

  hat(artikelId) {
    return this.daten.inventar.includes(artikelId);
  }

  // Im Kiosk kaufen (Issue #23). Ohne Server nur auf diesem Gerät; ServerSpielstand fragt den Server.
  async kaufe(artikel) {
    if (this.hat(artikel.id)) return { ok: true, schon: true };
    if (this.daten.muenzen < artikel.preis) return { ok: false, grund: 'zu-wenig' };
    this.daten.muenzen -= artikel.preis;
    this.daten.inventar.push(artikel.id);
    this.speichere();
    return { ok: true };
  }

  // Ein Geschenk öffnen (Issue #82): der Artikel kommt einmal ins Inventar, Münzen bleiben gleich.
  // Ohne Server nur auf diesem Gerät; ServerSpielstand fragt den Server.
  async oeffneGeschenk(geschenk) {
    if (this.hat(geschenk.artikel)) return { ok: true, schon: true };
    this.daten.inventar.push(geschenk.artikel);
    this.speichere();
    return { ok: true };
  }

  // Ein Level ist fertig: Münzen gutschreiben und Ergebnis merken.
  levelGeschafft(ergebnis, zeit = new Date()) {
    const verdient = muenzenFuer(ergebnis);
    this.daten.muenzen += verdient.summe;
    this.daten.ergebnisse.push({ ...ergebnis, muenzen: verdient.summe, zeit: zeit.toISOString() });
    if (this.daten.ergebnisse.length > MAX_ERGEBNISSE) this.daten.ergebnisse.shift();
    this.speichere();
    return verdient;
  }
}

// Speicher im Browser; ohne localStorage (z. B. in Node) nur im Arbeitsspeicher.
export function browserSpeicher() {
  try {
    const ls = globalThis.localStorage;
    if (ls) return { lesen: (k) => ls.getItem(k), schreiben: (k, v) => ls.setItem(k, v), entfernen: (k) => ls.removeItem(k) };
  } catch { /* gesperrt */ }
  return speicherImArbeitsspeicher();
}

export function speicherImArbeitsspeicher(anfang = {}) {
  const werte = { ...anfang };
  return { lesen: (k) => werte[k] ?? null, schreiben: (k, v) => { werte[k] = v; }, entfernen: (k) => { delete werte[k]; }, werte };
}
