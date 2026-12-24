// Spielstand mit Server (Issue #11, Anmeldung seit #13), ohne Phaser.
// Hält eine Kopie im Browser, damit das Spiel auch bei kurz fehlendem WLAN weiterläuft.
// Geschaffte Level kommen in eine Warteschlange und gehen von dort an den Server,
// jede Meldung mit eigener Id: Der Server zählt sie auch bei Wiederholung nur einmal.

import { Spielstand, bereinige, SPEICHER_SCHLUESSEL } from './spielstand.js';
import { muenzenFuer } from './muenzen.js';
import { bereinigeAussehen } from '../aussehen.js';

export const SERVER_SCHLUESSEL = 'lernspiel-spielstand-server';
export const WARTESCHLANGE_SCHLUESSEL = 'lernspiel-warteschlange';
export const KONTO_SCHLUESSEL = 'lernspiel-konto'; // angemeldetes Konto, damit das Spiel auch ohne Netz starten kann
export const UEBERNOMMEN_SCHLUESSEL = 'lernspiel-spielstand-uebernommen'; // Sicherung nach der Übernahme

const ZEITLIMIT_MS = 8000;

// Zufällige Id; crypto.randomUUID gibt es ohne HTTPS nicht, getRandomValues schon
export function neueId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function mitZeitlimit(abrufen, url, optionen = {}, ms = ZEITLIMIT_MS) {
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), ms);
  try {
    return await abrufen(url, { ...optionen, signal: abbruch.signal, credentials: 'same-origin' });
  } finally {
    clearTimeout(uhr);
  }
}

export class ServerSpielstand extends Spielstand {
  constructor(speicher, { abrufen = globalThis.fetch?.bind(globalThis), basis = '' } = {}) {
    super(speicher, SERVER_SCHLUESSEL);
    this.abrufen = abrufen;
    this.basis = basis;
    this.sendet = null;
  }

  get mitServer() {
    return true;
  }

  get warteschlange() {
    try {
      const liste = JSON.parse(this.speicher.lesen(WARTESCHLANGE_SCHLUESSEL) || '[]');
      return Array.isArray(liste) ? liste : [];
    } catch {
      return [];
    }
  }

  set warteschlange(liste) {
    try {
      this.speicher.schreiben(WARTESCHLANGE_SCHLUESSEL, JSON.stringify(liste));
    } catch { /* kein Speicher: dann nur im Arbeitsspeicher nicht möglich, Meldung geht beim Neuladen verloren */ }
  }

  // Münzen der Meldungen, die der Server noch nicht kennt
  offeneMuenzen() {
    return this.warteschlange.reduce((s, m) => s + muenzenFuer(m).summe, 0);
  }

  // Stand vom Server holen; der Server ist die Wahrheit, dazu kommen noch nicht gesendete Level
  async laden() {
    const antwort = await mitZeitlimit(this.abrufen, `${this.basis}/api/spielstand`);
    if (!antwort.ok) throw new Error(`Spielstand: ${antwort.status}`);
    const stand = await antwort.json();
    const bisher = bereinige(this.daten);
    const inventar = bereinige({ inventar: stand.inventar }).inventar;
    this.daten = {
      ...bisher,
      muenzen: Math.max(0, stand.muenzen | 0) + this.offeneMuenzen(),
      level: stand.level ?? [],
      inventar,
      // Hat sie hier umgezogen und das ist noch nicht beim Server, gilt das von hier (zuletzt eingestellt)
      aussehen: bereinigeAussehen(bisher.aussehenOffen ? bisher.aussehen : stand.aussehen, inventar),
    };
    this.speichere();
    return this.daten;
  }

  levelGeschafft(ergebnis, zeit = new Date()) {
    const verdient = super.levelGeschafft(ergebnis, zeit);
    const { welt = 'welt-1', dungeon, sterne, aufgaben, ersterVersuch = 0, mitHinweis = 0 } = ergebnis;
    this.warteschlange = [...this.warteschlange, { id: neueId(), welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis }];
    this.sende().catch(() => { /* später noch einmal */ });
    return verdient;
  }

  // Wenn das Spiel wieder sichtbar wird (Issue #22): erst Wartendes senden, dann den Stand vom Server holen,
  // damit Münzen und Sterne von einem anderen Gerät auch hier ankommen. true, wenn neu geladen wurde.
  aktualisiere() {
    if (this.aktualisiert) return this.aktualisiert;
    this.aktualisiert = (async () => {
      await null;
      try {
        if (!(await this.sende())) return false;
        // Kam während des Sendens etwas Neues dazu, lieber beim nächsten Mal laden
        if (this.warteschlange.length) return false;
        await this.laden();
        return true;
      } catch {
        return false;
      } finally {
        this.aktualisiert = null;
      }
    })();
    return this.aktualisiert;
  }

  // Kaufen geht nur mit Server (Issue #23, Ingos Wahl): erst alles Wartende senden, damit die Münzen dort stimmen.
  async kaufe(artikel) {
    try {
      if (!(await this.sende()) || this.warteschlange.length) return { ok: false, grund: 'offline' };
      const antwort = await mitZeitlimit(this.abrufen, `${this.basis}/api/kauf`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ artikel: artikel.id }),
      });
      if (!istJson(antwort) || (!antwort.ok && antwort.status !== 409)) return { ok: false, grund: 'offline' };
      const daten = await antwort.json();
      this.daten.muenzen = Math.max(0, daten.muenzen | 0) + this.offeneMuenzen();
      this.daten.inventar = bereinige({ inventar: daten.inventar }).inventar;
      this.daten.aussehen = bereinigeAussehen(this.daten.aussehen, this.daten.inventar);
      this.speichere();
      if (antwort.status === 409) return { ok: false, grund: 'zu-wenig' };
      return { ok: true, schon: !daten.gekauft };
    } catch {
      return { ok: false, grund: 'offline' };
    }
  }

  // Geschenk öffnen (Issue #82): nur mit Server, wie der Kiosk. Es geht nicht um Münzen,
  // darum muss die Warteschlange vorher nicht raus. Der Server gibt den Artikel je Konto nur einmal.
  async oeffneGeschenk(geschenk) {
    try {
      const antwort = await mitZeitlimit(this.abrufen, `${this.basis}/api/geschenk`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ geschenk: geschenk.id }),
      });
      if (!istJson(antwort) || !antwort.ok) return { ok: false, grund: 'offline' };
      const daten = await antwort.json();
      this.daten.inventar = bereinige({ inventar: daten.inventar }).inventar;
      this.daten.aussehen = bereinigeAussehen(this.daten.aussehen, this.daten.inventar);
      this.speichere();
      return { ok: true, schon: !daten.geoeffnet };
    } catch {
      return { ok: false, grund: 'offline' };
    }
  }

  // Umziehen geht auch ohne Netz (Issue #25, Ingos Wahl): hier merken, später an den Server
  zieheAn(art, id) {
    if (!super.zieheAn(art, id)) return false;
    this.daten.aussehenOffen = true;
    this.speichere();
    this.sende().catch(() => { /* später noch einmal */ });
    return true;
  }

  // Das zuletzt eingestellte Aussehen an den Server; true, wenn nichts mehr offen ist
  async sendeAussehen() {
    while (this.daten.aussehenOffen) {
      const gesendet = JSON.stringify(this.daten.aussehen);
      const antwort = await mitZeitlimit(this.abrufen, `${this.basis}/api/aussehen`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: gesendet,
      });
      if (antwort.status >= 500 || antwort.status === 401 || !istJson(antwort)) return false;
      const daten = await antwort.json();
      // Während des Sendens nochmal umgezogen: dann gleich das Neue hinterher
      if (JSON.stringify(this.daten.aussehen) !== gesendet) continue;
      // 400/409 (z. B. auf einem anderen Gerät nie gekauft): nicht endlos wiederholen, der Server gilt
      if (daten.aussehen) this.daten.aussehen = bereinigeAussehen(daten.aussehen, this.daten.inventar);
      delete this.daten.aussehenOffen;
      this.speichere();
    }
    return true;
  }

  // Schickt die Warteschlange der Reihe nach. Bei Netzfehlern bleibt der Rest liegen.
  sende() {
    if (this.sendet) return this.sendet;
    this.sendet = (async () => {
      // Erst nach der Zuweisung loslegen, sonst setzt finally this.sendet zu früh zurück
      await null;
      try {
        for (;;) {
          const [meldung] = this.warteschlange;
          if (!meldung) return await this.sendeAussehen();
          const { id, welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis } = meldung;
          const antwort = await mitZeitlimit(this.abrufen, `${this.basis}/api/level/${encodeURIComponent(welt)}/${encodeURIComponent(dungeon)}/${sterne}`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id, aufgaben, ersterVersuch, mitHinweis }),
          });
          if (antwort.status === 400) {
            // Der Server lehnt die Meldung ab (z. B. nach einer Regeländerung): nicht endlos wiederholen
            this.warteschlange = this.warteschlange.filter((m) => m.id !== id);
            continue;
          }
          if (!antwort.ok) return false; // 401, 5xx: später noch einmal
          const daten = await antwort.json();
          this.warteschlange = this.warteschlange.filter((m) => m.id !== id);
          this.daten.muenzen = Math.max(0, daten.muenzen | 0) + this.offeneMuenzen();
          this.speichere();
        }
      } catch {
        return false; // kein Netz: später noch einmal
      } finally {
        this.sendet = null;
      }
    })();
    return this.sendet;
  }
}

const istJson = (antwort) => (antwort.headers?.get?.('content-type') || '').includes('application/json');

function liesKonto(speicher) {
  try {
    const konto = JSON.parse(speicher.lesen(KONTO_SCHLUESSEL) || 'null');
    return konto && Number.isInteger(konto.id) && typeof konto.name === 'string' ? konto : null;
  } catch {
    return null;
  }
}

const entferne = (speicher, schluessel) => {
  try {
    if (speicher.entfernen) speicher.entfernen(schluessel);
    else speicher.schreiben(schluessel, '');
  } catch { /* kein Speicher */ }
};

// Alles vom Konto auf diesem Gerät vergessen (Abmelden, anderes Konto)
export function vergissKonto(speicher) {
  for (const s of [KONTO_SCHLUESSEL, SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL]) entferne(speicher, s);
}

// Name und Passwort an den Server: { ok: true, konto } oder { ok: false, grund: 'falsch' | 'warten' | 'netz' }
export async function anmelden({ abrufen = globalThis.fetch?.bind(globalThis), basis = '' }, name, passwort, geraet) {
  try {
    const antwort = await mitZeitlimit(abrufen, `${basis}/api/anmelden`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, passwort, ...(geraet && { geraet: geraet.slice(0, 60) }) }),
    });
    if (antwort.ok) return { ok: true, konto: await antwort.json() };
    if (antwort.status === 429) return { ok: false, grund: 'warten' };
    if (antwort.status === 401 || antwort.status === 400) return { ok: false, grund: 'falsch' };
    return { ok: false, grund: 'netz' };
  } catch {
    return { ok: false, grund: 'netz' };
  }
}

export async function abmelden({ abrufen = globalThis.fetch?.bind(globalThis), basis = '' }, speicher) {
  const antwort = await mitZeitlimit(abrufen, `${basis}/api/abmelden`, { method: 'POST' });
  if (!antwort.ok) throw new Error(`Abmelden: ${antwort.status}`);
  vergissKonto(speicher);
}

// Münzen, die auf diesem Gerät ohne Server gesammelt wurden, einmal ins Konto (Issue #13).
// Danach liegt der alte Stand nur noch als Sicherung unter UEBERNOMMEN_SCHLUESSEL.
export async function uebernimmBrowserStand(speicher, { abrufen = globalThis.fetch?.bind(globalThis), basis = '' } = {}) {
  const text = speicher.lesen(SPEICHER_SCHLUESSEL);
  if (!text) return null;
  const alt = new Spielstand(speicher);
  const ganz = (z) => Number.isInteger(z) && z >= 0;
  const ergebnisse = alt.ergebnisse
    .map(({ welt = 'welt-1', dungeon, sterne, aufgaben, ersterVersuch = 0, mitHinweis = 0 }) => ({ welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis }))
    .filter((e) => typeof e.welt === 'string' && typeof e.dungeon === 'string' && [1, 2, 3].includes(e.sterne)
      && ganz(e.aufgaben) && ganz(e.ersterVersuch) && ganz(e.mitHinweis));
  let antwort = null;
  if (alt.muenzen > 0 || ergebnisse.length > 0) {
    antwort = await mitZeitlimit(abrufen, `${basis}/api/uebernahme`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ muenzen: alt.muenzen, ergebnisse }),
    });
    // 5xx oder 401: beim nächsten Start noch einmal. 400 heißt: passt nicht, dann nicht endlos wiederholen.
    if (!antwort.ok && antwort.status !== 400) return null;
  }
  // Die Liste der gespielten Level für die Elternseite mitnehmen
  if (antwort?.ok) {
    const kopie = new Spielstand(speicher, SERVER_SCHLUESSEL);
    kopie.daten.ergebnisse = [...alt.ergebnisse, ...kopie.daten.ergebnisse].slice(-200);
    kopie.speichere();
  }
  speicher.schreiben(UEBERNOMMEN_SCHLUESSEL, text);
  entferne(speicher, SPEICHER_SCHLUESSEL);
  return antwort?.ok ? antwort.json() : null;
}

// Wählt beim Start:
//  - Server antwortet und wir sind angemeldet: Spielstand vom Server
//  - Server sagt 401: mit anmeldung() die Anmeldeseite zeigen (ohne anmeldung: nur dieses Gerät)
//  - Server nicht erreichbar, Tablet war schon angemeldet: weiter mit der Kopie, Ergebnisse warten
//  - sonst: nur dieses Gerät (z. B. npm run spielen ohne Server)
// anmeldung(versuche) zeigt die Anmeldeseite; versuche(name, passwort) liefert das Ergebnis von anmelden().
export async function erzeugeSpielstand(speicher, { abrufen = globalThis.fetch?.bind(globalThis), basis = '', anmeldung = null } = {}) {
  const gemerkt = liesKonto(speicher);
  let konto = null;
  if (abrufen) {
    try {
      const antwort = await mitZeitlimit(abrufen, `${basis}/api/ich`, {}, 2500);
      if (istJson(antwort) && antwort.ok) konto = await antwort.json();
      else if (istJson(antwort) && antwort.status === 401) {
        if (!anmeldung) return new Spielstand(speicher);
        konto = await anmeldung((name, passwort, geraet) => anmelden({ abrufen, basis }, name, passwort, geraet));
      }
    } catch { /* kein Server */ }
  }

  if (konto) {
    // Ein anderes Konto als vorher: dessen Kopie und Warteschlange gehören nicht in dieses Konto
    if (gemerkt && gemerkt.id !== konto.id) vergissKonto(speicher);
    speicher.schreiben(KONTO_SCHLUESSEL, JSON.stringify({ id: konto.id, name: konto.name, rolle: konto.rolle }));
    try {
      await uebernimmBrowserStand(speicher, { abrufen, basis });
    } catch { /* beim nächsten Start noch einmal */ }
    const stand = new ServerSpielstand(speicher, { abrufen, basis });
    stand.konto = konto;
    try {
      await stand.sende();
      await stand.laden();
    } catch { /* Server gerade weg: mit der Kopie im Browser weiter */ }
    return stand;
  }
  if (gemerkt) {
    const stand = new ServerSpielstand(speicher, { abrufen, basis });
    stand.konto = gemerkt;
    return stand;
  }
  return new Spielstand(speicher);
}
