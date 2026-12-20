// Ablauf eines Levels im Dungeon, ohne Phaser (läuft auch in Node für die Tests).
// Ein Level besteht aus den Aufgaben von erzeugeLevel() (src/aufgaben/aufgaben.js).
//
//   const level = new Level('rechnen', 2, aufgaben);
//   level.aufgabe            -> aktuelle Aufgabe
//   level.antworte(index)    -> 'richtig' | 'falsch' | 'hinweis' | 'fertig' | 'schon-gewaehlt' | 'buchstabe'
//                               ('hinweis' = falsch, und zwar der zweite Fehler bei dieser Aufgabe)
//   level.ergebnis           -> { dungeon, sterne, aufgaben, ersterVersuch, mitHinweis } nach der letzten Aufgabe
//
// Auswahl-Aufgaben: index ist die Nummer der Antwort (antworten[index]).
// Kachel-Aufgaben (Schreib-Turm, Issue #18): index ist die Nummer der Kachel (kacheln[index]).
// Passt die Kachel an die nächste freie Stelle, liefert antworte 'buchstabe', beim letzten
// Buchstaben 'richtig' bzw. 'fertig'. Fehler zählen für das ganze Wort.
//
// Aufträge der Pilz-Höhle (Issue #34): level.lege(ding, ziel) statt antworte.
//   'abgelegt'  -> passt, bei Anzahl-Aufträgen fehlt noch "Fertig"
//   'richtig' | 'fertig' -> Auftrag erledigt (ohne Zählen gleich beim Ablegen)
//   'falsch' | 'hinweis' -> falsches Ding oder falsches Ziel, das Ding springt zurück
// level.fertigGetippt() prüft bei Anzahl-Aufträgen die Zahl; falsch: alle abgelegten Dinge kommen zurück.
//
// Diktat im Baumhaus (Issue #73): level.tippe('h') statt antworte, Buchstabe für Buchstabe.
//   'buchstabe' -> richtig, das Wort ist noch nicht fertig; 'richtig' | 'fertig' beim letzten Buchstaben
//   'falsch' | 'hinweis' -> falscher Buchstabe; Fehler zählen wie beim Kachellegen für das ganze Wort
//
// Zahlenmauern im Biber-Damm (Issue #74): level.setze(stein, zahl) legt ein Holzstück auf einen leeren Stein.
//   'stein' -> passt, es sind noch Steine leer; 'richtig' | 'fertig' -> Mauer voll
//   'falsch' | 'hinweis' -> falsche Zahl; 'schon-gewaehlt' -> der Stein ist nicht leer
// level.rechenweg -> Rechnung für einen Stein, der sich gerade ausrechnen lässt (Hinweis)
import { passt } from '../aufgaben/auftraege.js';
import { rechenweg } from '../aufgaben/mauern.js';

// Ab so vielen Fehlversuchen bei einer Aufgabe gibt es einen Hinweis
export const FEHLER_BIS_HINWEIS = 2;

export class Level {
  constructor(dungeon, sterne, aufgaben) {
    if (!aufgaben.length) throw new Error('Ein Level braucht Aufgaben.');
    this.dungeon = dungeon;
    this.sterne = sterne;
    this.aufgaben = aufgaben;
    this.nummer = 0;            // Index der aktuellen Aufgabe
    this.ersterVersuch = 0;     // Aufgaben, die ohne Fehler gelöst wurden
    this.mitHinweis = 0;        // Aufgaben, bei denen es einen Hinweis gab
    this.fertig = false;
    this.neueAufgabe();
  }

  neueAufgabe() {
    this.falschGewaehlt = new Set(); // falsche Antworten der aktuellen Aufgabe
    this.kachelFehler = 0;           // falsch angetippte Kacheln im aktuellen Wort
    this.gelegt = [];                // Kacheln, die schon im Wort liegen (Nummern, in Reihenfolge; beim Diktat die Buchstaben)
    this.abgelegt = [];              // Dinge, die beim Auftrag schon am Ziel liegen (Nummern)
    this.auftragFehler = 0;
    this.gefuellt = [];              // Steine der Zahlenmauer, die schon ein Holzstück haben
    this.mauerFehler = 0;
  }

  get aufgabe() {
    return this.fertig ? null : this.aufgaben[this.nummer];
  }

  get anzahl() {
    return this.aufgaben.length;
  }

  // Wählt Antwort (bzw. Kachel) Nummer index der aktuellen Aufgabe.
  antworte(index) {
    if (this.fertig) throw new Error('Das Level ist schon fertig.');
    const aufgabe = this.aufgabe;
    if (aufgabe.art === 'kacheln') return this.legeKachel(index);
    if (aufgabe.art === 'auftrag') throw new Error('Aufträge gehen mit lege(ding, ziel).');
    if (aufgabe.art === 'diktat') throw new Error('Diktat geht mit tippe(buchstabe).');
    if (aufgabe.art === 'mauer') throw new Error('Zahlenmauern gehen mit setze(stein, zahl).');
    if (!Number.isInteger(index) || index < 0 || index >= aufgabe.antworten.length) {
      throw new Error('Ungültige Antwort: ' + index);
    }
    if (this.falschGewaehlt.has(index)) return 'schon-gewaehlt';
    if (index !== aufgabe.richtig) {
      this.falschGewaehlt.add(index);
      return this.fehlversuche === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
    }
    return this.geloest();
  }

  legeKachel(index) {
    const aufgabe = this.aufgabe;
    if (!Number.isInteger(index) || index < 0 || index >= aufgabe.kacheln.length) {
      throw new Error('Ungültige Kachel: ' + index);
    }
    if (this.gelegt.includes(index)) return 'schon-gewaehlt';
    if (aufgabe.kacheln[index] !== this.naechsterBuchstabe) {
      this.kachelFehler++;
      return this.kachelFehler === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
    }
    this.gelegt.push(index);
    return this.gelegt.length < aufgabe.buchstaben.length ? 'buchstabe' : this.geloest();
  }

  tippe(buchstabe) {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'diktat') throw new Error('tippe() gibt es nur beim Diktat.');
    if (typeof buchstabe !== 'string' || buchstabe.length !== 1) throw new Error('Ungültiger Buchstabe: ' + buchstabe);
    if (buchstabe.toLowerCase() !== this.naechsterBuchstabe) {
      this.kachelFehler++;
      return this.kachelFehler === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
    }
    this.gelegt.push(buchstabe.toLowerCase());
    return this.gelegt.length < aufgabe.buchstaben.length ? 'buchstabe' : this.geloest();
  }

  setze(stein, zahl) {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'mauer') throw new Error('setze() gibt es nur bei Zahlenmauern.');
    if (!aufgabe.leer.includes(stein) || this.gefuellt.includes(stein)) return 'schon-gewaehlt';
    if (zahl !== aufgabe.werte[stein]) {
      this.mauerFehler++;
      return this.fehlversuche === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
    }
    this.gefuellt.push(stein);
    return this.gefuellt.length < aufgabe.leer.length ? 'stein' : this.geloest();
  }

  // Steine der Mauer, deren Zahl man sieht
  get bekannteSteine() {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'mauer') return [];
    return [0, 1, 2, 3, 4, 5].filter((i) => !aufgabe.leer.includes(i) || this.gefuellt.includes(i));
  }

  get rechenweg() {
    const aufgabe = this.aufgabe;
    return aufgabe?.art === 'mauer' ? rechenweg(aufgabe.werte, this.bekannteSteine) : null;
  }

  lege(ding, ziel) {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'auftrag') throw new Error('lege() gibt es nur bei Aufträgen.');
    if (!Number.isInteger(ding) || ding < 0 || ding >= aufgabe.dinge.length) throw new Error('Ungültiges Ding: ' + ding);
    if (this.abgelegt.includes(ding)) return 'schon-gewaehlt';
    if (ziel !== aufgabe.soll.ziel || !passt(aufgabe.dinge[ding], aufgabe.soll)) return this.auftragFalsch();
    this.abgelegt.push(ding);
    return aufgabe.zaehlen ? 'abgelegt' : this.geloest();
  }

  fertigGetippt() {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'auftrag' || !aufgabe.zaehlen) throw new Error('Fertig gibt es nur bei Anzahl-Aufträgen.');
    if (this.abgelegt.length === aufgabe.soll.anzahl) return this.geloest();
    this.abgelegt = [];
    return this.auftragFalsch();
  }

  auftragFalsch() {
    this.auftragFehler++;
    return this.fehlversuche === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
  }

  // Dinge, die zum Auftrag passen und noch nicht am Ziel liegen (für den Hinweis)
  get passendeDinge() {
    const aufgabe = this.aufgabe;
    if (aufgabe?.art !== 'auftrag') return [];
    return aufgabe.dinge.map((d, i) => i).filter((i) => !this.abgelegt.includes(i) && passt(aufgabe.dinge[i], aufgabe.soll));
  }

  // Der Buchstabe, der im Wort als Nächstes fehlt (Kachel-Aufgaben und Diktat)
  get naechsterBuchstabe() {
    const aufgabe = this.aufgabe;
    return aufgabe?.art === 'kacheln' || aufgabe?.art === 'diktat' ? aufgabe.buchstaben[this.gelegt.length] ?? null : null;
  }

  // Eine freie Kachel mit dem nächsten Buchstaben (für den Hinweis)
  get naechsteKachel() {
    const buchstabe = this.naechsterBuchstabe;
    if (buchstabe === null || this.aufgabe.art !== 'kacheln') return -1;
    return this.aufgabe.kacheln.findIndex((k, i) => k === buchstabe && !this.gelegt.includes(i));
  }

  geloest() {
    if (this.fehlversuche === 0) this.ersterVersuch++;
    if (this.fehlversuche >= FEHLER_BIS_HINWEIS) this.mitHinweis++;
    this.nummer++;
    this.neueAufgabe();
    if (this.nummer >= this.aufgaben.length) {
      this.fertig = true;
      return 'fertig';
    }
    return 'richtig';
  }

  // Fehlversuche bei der aktuellen Aufgabe
  get fehlversuche() {
    return this.falschGewaehlt.size + this.kachelFehler + this.auftragFehler + this.mauerFehler;
  }

  get ergebnis() {
    if (!this.fertig) return null;
    return {
      dungeon: this.dungeon, sterne: this.sterne, aufgaben: this.anzahl,
      ersterVersuch: this.ersterVersuch, mitHinweis: this.mitHinweis,
    };
  }
}
