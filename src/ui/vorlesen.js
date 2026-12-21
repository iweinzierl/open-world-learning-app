// Vorlesen mit der Web Speech API auf Deutsch (Issue #21).
//
//   ansage(aufgabe, texte)    -> Teile zum Vorlesen für eine Aufgabe, z. B. [{ text: 'Welcher Buchstabe fehlt?' }, { text: 'Hose', langsam: true }]
//   sprechbar(text)           -> Text mit Rechenzeichen in Wörtern: '8 + _ = 11' -> '8 plus wie viel ist 11'
//   new Vorleser(synth, ...)  -> spricht Teile; ohne deutsche Stimme ist vorleser.verfuegbar false
//
// Die Ansagetexte stehen in content/vorlesen.json. Die Funktionen oben laufen ohne Browser (Tests in Node).

export const AUTOMATISCH_SCHLUESSEL = 'lernspiel-automatisch-vorlesen';

export function sprechbar(text) {
  return String(text)
    .replace(/_/g, ' wie viel ')
    .replace(/\+/g, ' plus ')
    .replace(/[−-]/g, ' minus ')
    .replace(/=/g, ' ist ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Was der Lautsprecher-Knopf zu einer Aufgabe sagt. Lese-Aufgaben verraten das Wort nicht.
export function ansage(aufgabe, texte) {
  switch (aufgabe.art) {
    case 'rechnen':
      return [{ text: sprechbar(aufgabe.text) + (aufgabe.luecke ? '?' : '.') }];
    case 'luecke':
      return [{ text: texte.schreiben_luecke }, { text: aufgabe.wort, langsam: true }];
    case 'kacheln':
      return [{ text: texte.schreiben_kacheln }, { text: aufgabe.loesung, langsam: true }];
    case 'mauer':
      return [{ text: texte.rechnen_mauer }];
    case 'diktat':
      return [{ text: texte.schreiben_diktat }, { text: aufgabe.wort, langsam: true }];
    case 'wort-bild':
      return [{ text: texte.lesen_wort }];
    case 'satz-bild':
      return [{ text: texte.lesen_satz }];
    case 'auftrag':
      return [{ text: texte.lesen_auftrag }];
    default:
      return [];
  }
}

// Nach der richtigen Antwort in der Lese-Höhle: jetzt darf das Wort (oder der Satz) vorgelesen werden
export function loesungsAnsage(aufgabe) {
  if (aufgabe?.art === 'wort-bild' || aufgabe?.art === 'satz-bild' || aufgabe?.art === 'auftrag') return [{ text: aufgabe.text }];
  return [];
}

// Automatisch vorlesen ist an, solange die Eltern es nicht abgeschaltet haben
export function automatischAn(speicher) {
  try {
    return speicher?.getItem(AUTOMATISCH_SCHLUESSEL) !== 'aus';
  } catch {
    return true;
  }
}

export function setzeAutomatisch(speicher, an) {
  speicher.setItem(AUTOMATISCH_SCHLUESSEL, an ? 'an' : 'aus');
}

const deutsch = (stimme) => /^de([-_]|$)/i.test(stimme.lang);

export class Vorleser {
  // synth: window.speechSynthesis, Utterance: window.SpeechSynthesisUtterance (in Tests Attrappen)
  // warte/halt: setTimeout/clearTimeout (in Tests eine Attrappe), pause: Millisekunden nach einem Abbruch
  constructor(synth, Utterance, {
    tempo = 0.85, tempoWort = 0.6, pause = 150,
    warte = (f, ms) => setTimeout(f, ms), halt = (uhr) => clearTimeout(uhr),
  } = {}) {
    this.synth = synth;
    this.Utterance = Utterance;
    this.pause = pause;
    this.warte = warte;
    this.halt = halt;
    this.uhr = null;
    this.wartend = [];
    this.laufend = new Set();
    this.tempo = tempo;
    this.tempoWort = tempoWort;
    this.stimme = null;
    this.waehleStimme();
    // Chrome lädt die Stimmen erst später
    synth?.addEventListener?.('voiceschanged', () => this.waehleStimme());
  }

  waehleStimme() {
    const stimmen = this.synth?.getVoices?.() ?? [];
    this.stimme = stimmen.find((s) => s.lang === 'de-DE' && s.localService)
      ?? stimmen.find((s) => s.lang === 'de-DE')
      ?? stimmen.find(deutsch)
      ?? null;
  }

  get verfuegbar() {
    return Boolean(this.synth && this.Utterance && this.stimme);
  }

  // Bricht eine laufende Ansage ab und spricht die Teile nacheinander.
  // Lief gerade noch etwas (z. B. "Fast! Probier es nochmal." beim zweiten Fehler), kommt das Neue erst
  // nach einer kurzen Pause: Safari auf dem iPad und Chrome verschlucken sonst oft, was direkt nach
  // cancel() kommt, und der Hinweis blieb stumm.
  sage(teile) {
    if (!this.verfuegbar) return false;
    const lief = Boolean(this.synth.speaking || this.synth.pending || this.uhr);
    this.stopp();
    if (!lief) return this.sprich(teile);
    this.wartend = [teile].flat();
    this.uhr = this.warte(() => {
      this.uhr = null;
      const wartend = this.wartend;
      this.wartend = [];
      this.sprich(wartend);
    }, this.pause);
    return true;
  }

  // Spricht nach dem, was gerade läuft (z. B. erst "Super!", dann das Wort)
  haengeAn(teile) {
    if (!this.verfuegbar) return false;
    if (this.uhr) {
      this.wartend.push(...[teile].flat());
      return true;
    }
    return this.sprich(teile);
  }

  sprich(teile) {
    // Safari bleibt nach cancel() manchmal angehalten stehen
    this.synth.resume?.();
    for (const teil of [teile].flat()) {
      if (!teil?.text) continue;
      const u = new this.Utterance(teil.text);
      u.lang = 'de-DE';
      u.voice = this.stimme;
      u.rate = teil.langsam ? this.tempoWort : this.tempo;
      // Festhalten, bis sie zu Ende ist: Chrome bricht sonst Ansagen ab, die schon aufgeräumt wurden
      this.laufend.add(u);
      u.onend = u.onerror = () => this.laufend.delete(u);
      this.synth.speak(u);
    }
    return true;
  }

  stopp() {
    if (!this.verfuegbar) return;
    if (this.uhr) this.halt(this.uhr);
    this.uhr = null;
    this.wartend = [];
    this.laufend.clear();
    this.synth.cancel();
  }
}

// Ein Vorleser für das ganze Spiel
let einziger = null;
export function vorleser(texte = {}) {
  if (!einziger) {
    const fenster = typeof window === 'undefined' ? {} : window;
    einziger = new Vorleser(fenster.speechSynthesis, fenster.SpeechSynthesisUtterance, {
      tempo: texte.tempo, tempoWort: texte.tempo_wort,
    });
  }
  return einziger;
}
