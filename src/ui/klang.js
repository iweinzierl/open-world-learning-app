// Geräusche und Musik (Issue #29), im Code erzeugt mit der Web Audio API, im 8-Bit-Stil. Keine Audiodateien.
//
//   klang().spiele('richtig')   -> kurzes Geräusch (Namen in GERAEUSCHE)
//   klang().musik(true|false, weltId) -> Spieluhr aus content/klang.json an oder aus (Karte, Kiosk, Schrank: an; Dungeon: aus).
//                                         Jede Welt kann unter welten.<id> eine eigene Melodie haben (Issue #33).
//   klang().entsperre()         -> beim ersten Antippen: Tablets spielen Ton erst nach einer Berührung
//
// Eltern schalten Geräusche und Musik je Gerät auf der Eltern-Seite ab (localStorage).
// Alles oben (Notenrechnung, Schalter) läuft auch ohne Browser, für die Tests in Node.

export const GERAEUSCHE_SCHLUESSEL = 'lernspiel-geraeusche';
export const MUSIK_SCHLUESSEL = 'lernspiel-musik';

const an = (speicher, schluessel) => {
  try {
    return speicher?.getItem(schluessel) !== 'aus';
  } catch {
    return true;
  }
};
export const geraeuscheAn = (speicher) => an(speicher, GERAEUSCHE_SCHLUESSEL);
export const musikAn = (speicher) => an(speicher, MUSIK_SCHLUESSEL);
export const setzeGeraeusche = (speicher, ja) => speicher.setItem(GERAEUSCHE_SCHLUESSEL, ja ? 'an' : 'aus');
export const setzeMusik = (speicher, ja) => speicher.setItem(MUSIK_SCHLUESSEL, ja ? 'an' : 'aus');

// 'A4' -> 440 Hz, 'C#5', 'Bb3'; '-' (Pause) -> null
const HALBTON = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
export function frequenz(ton) {
  if (ton === '-') return null;
  const m = /^([A-G])([#b]?)(\d)$/.exec(ton);
  if (!m) throw new Error(`Unbekannter Ton: ${ton}`);
  const halbtoene = HALBTON[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (halbtoene / 12);
}

// Die Geräusche: Folgen von Tönen. f -> f2 gleitet, welle 'rauschen' ist ein gefiltertes Rauschen.
const ton = (f, dauer, welle = 'square', laut = 0.12, f2 = null) => ({ f, f2, dauer, welle, laut });
export const GERAEUSCHE = {
  richtig: [ton(1047, 0.07), ton(1568, 0.14)],
  falsch: [ton(330, 0.18, 'sine', 0.28, 150)],
  klick: [ton(1400, 0.025, 'square', 0.05)],
  tick: [ton(900, 0.02, 'sine', 0.05)],
  fanfare: [ton(523, 0.09), ton(659, 0.09), ton(784, 0.09), ton(1047, 0.32, 'square', 0.12)],
  muenze: [ton(988, 0.05, 'square', 0.06), ton(1319, 0.12, 'square', 0.06)],
  stern: [ton(1047, 0.05, 'triangle', 0.18), ton(1319, 0.05, 'triangle', 0.18), ton(1568, 0.05, 'triangle', 0.18), ton(2093, 0.2, 'triangle', 0.18)],
  serie: [ton(523, 0.06), ton(659, 0.06), ton(784, 0.06), ton(1047, 0.06), ton(1319, 0.06), ton(1568, 0.22)],
  kasse: [ton(1319, 0.05, 'square', 0.08), ton(1760, 0.08, 'square', 0.08), ton(0, 0.05, 'sine', 0), ton(1319, 0.05, 'square', 0.08), ton(1760, 0.2, 'square', 0.08)],
  wusch: [ton(400, 0.22, 'rauschen', 0.12, 2400)],
};

// Wann jede Note der Melodie anfängt, in Sekunden ab Anfang; dazu die Länge eines Durchgangs
export function notenplan(noten, tempo) {
  const schlag = 60 / tempo;
  let zeit = 0;
  const plan = noten.map(([t, schlaege]) => {
    const note = { f: frequenz(t), start: zeit, dauer: schlaege * schlag };
    zeit += schlaege * schlag;
    return note;
  });
  return { plan, laenge: zeit };
}

const VORAUS = 0.4; // so weit im Voraus werden Musiknoten geplant (Sekunden)

class Klang {
  constructor(daten, speicher = globalThis.localStorage) {
    this.daten = daten;
    this.speicher = speicher;
    this.ctx = null;
    this.musikGewuenscht = false;
    this.musikLaeuft = false;
    this.stueck = null; // Welt, deren Melodie gerade läuft
  }

  // Melodie einer Welt; ohne eigene die aus Welt 1
  stueckDaten(weltId) {
    return { ...this.daten, ...(this.daten.welten?.[weltId] ?? {}) };
  }

  get geraeuscheAn() {
    return geraeuscheAn(this.speicher);
  }

  // Erst bei einer Berührung anlegen: sonst bleibt der Ton auf iPad und Android stumm
  entsperre() {
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return;
    try {
      if (!this.ctx) {
        this.ctx = new AC();
        this.haupt = this.ctx.createGain();
        this.haupt.connect(this.ctx.destination);
        this.musikPegel = this.ctx.createGain();
        this.musikPegel.gain.value = this.daten.lautstaerke;
        this.musikPegel.connect(this.haupt);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (this.musikGewuenscht) this.starteMusik();
    } catch { /* kein Ton: Spiel läuft trotzdem */ }
  }

  // Tablet gesperrt oder Tab im Hintergrund
  pausiere() {
    this.ctx?.suspend?.().catch?.(() => {});
  }

  bereit() {
    return this.ctx && this.ctx.state === 'running';
  }

  spiele(name) {
    const folge = GERAEUSCHE[name];
    if (!folge || !this.geraeuscheAn || !this.bereit()) return;
    let zeit = this.ctx.currentTime + 0.01;
    for (const t of folge) {
      if (t.laut > 0) this.toene(t, zeit, this.haupt);
      zeit += t.dauer;
    }
  }

  toene({ f, f2, dauer, welle, laut }, zeit, ziel) {
    const ctx = this.ctx;
    const pegel = ctx.createGain();
    // kurz ein- und ausblenden, damit nichts knackt
    pegel.gain.setValueAtTime(0, zeit);
    pegel.gain.linearRampToValueAtTime(laut, zeit + 0.005);
    pegel.gain.exponentialRampToValueAtTime(0.0001, zeit + dauer);
    pegel.connect(ziel);
    let quelle;
    if (welle === 'rauschen') {
      const puffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dauer), ctx.sampleRate);
      const werte = puffer.getChannelData(0);
      for (let i = 0; i < werte.length; i++) werte[i] = Math.random() * 2 - 1;
      quelle = ctx.createBufferSource();
      quelle.buffer = puffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.5;
      filter.frequency.setValueAtTime(f, zeit);
      if (f2) filter.frequency.exponentialRampToValueAtTime(f2, zeit + dauer);
      quelle.connect(filter);
      filter.connect(pegel);
    } else {
      quelle = ctx.createOscillator();
      quelle.type = welle;
      quelle.frequency.setValueAtTime(f, zeit);
      if (f2) quelle.frequency.exponentialRampToValueAtTime(f2, zeit + dauer);
      quelle.connect(pegel);
    }
    quelle.start(zeit);
    quelle.stop(zeit + dauer + 0.02);
  }

  musik(ja, weltId = this.gewuenschtesStueck ?? 'welt-1') {
    this.musikGewuenscht = ja;
    if (ja) {
      if (this.musikLaeuft && this.stueck !== weltId) this.stoppeMusik();
      this.gewuenschtesStueck = weltId;
      this.starteMusik();
    } else this.stoppeMusik();
  }

  starteMusik() {
    if (this.musikLaeuft || !musikAn(this.speicher) || !this.ctx) return;
    this.musikLaeuft = true;
    this.stueck = this.gewuenschtesStueck ?? 'welt-1';
    const daten = this.stueckDaten(this.stueck);
    const melodie = notenplan(daten.noten, daten.tempo);
    const bass = notenplan(daten.bass, daten.tempo);
    // Melodie und Bass als eine Liste nach Startzeit; ein Durchgang dauert so lange wie die Melodie
    const noten = [
      ...melodie.plan.map((n) => ({ ...n, welle: 'triangle', laut: 0.9 })),
      ...bass.plan.map((n) => ({ ...n, welle: 'sine', laut: 0.6 })),
    ].filter((n) => n.f).sort((x, y) => x.start - y.start);
    if (!noten.length) return;
    this.musikPegel.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musikPegel.gain.setValueAtTime(this.daten.lautstaerke, this.ctx.currentTime);
    // Nach einem Wechsel der Welt erst beginnen, wenn die schon geplanten Noten verklungen sind
    let anfang = this.ctx.currentTime + VORAUS + 0.1;
    let i = 0;
    const plane = () => {
      // Beim Vorlesen leiser, damit sie die Stimme gut versteht
      const ziel = globalThis.speechSynthesis?.speaking ? this.daten.lautstaerke * 0.3 : this.daten.lautstaerke;
      this.musikPegel.gain.setTargetAtTime(ziel, this.ctx.currentTime, 0.15);
      // War das Tablet gesperrt, nicht alles Verpasste auf einmal nachspielen
      if (anfang + noten[i].start < this.ctx.currentTime - 1) {
        anfang = this.ctx.currentTime + 0.1 - noten[i].start;
      }
      while (anfang + noten[i].start < this.ctx.currentTime + VORAUS) {
        const n = noten[i];
        this.toene({ f: n.f, dauer: Math.min(n.dauer, 1.2), welle: n.welle, laut: n.laut }, anfang + n.start, this.musikPegel);
        i++;
        if (i === noten.length) {
          i = 0;
          anfang += melodie.laenge;
        }
      }
    };
    plane();
    this.uhr = setInterval(plane, 100);
  }

  stoppeMusik() {
    if (!this.musikLaeuft) return;
    this.musikLaeuft = false;
    clearInterval(this.uhr);
    // sanft ausblenden; schon geplante Noten klingen in die Stille
    const jetzt = this.ctx.currentTime;
    this.musikPegel.gain.cancelScheduledValues(jetzt);
    this.musikPegel.gain.setTargetAtTime(0, jetzt, 0.1);
  }
}

let einzig = null;
// Ein Klang für das ganze Spiel (ein AudioContext); daten aus content/klang.json
export function klang(daten) {
  if (!einzig) einzig = new Klang(daten ?? { tempo: 84, lautstaerke: 0, noten: [], bass: [] });
  return einzig;
}
