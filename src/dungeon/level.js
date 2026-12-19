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
    this.gelegt = [];                // Kacheln, die schon im Wort liegen (Nummern, in Reihenfolge)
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

  // Der Buchstabe, der im Wort als Nächstes fehlt (nur bei Kachel-Aufgaben)
  get naechsterBuchstabe() {
    const aufgabe = this.aufgabe;
    return aufgabe?.art === 'kacheln' ? aufgabe.buchstaben[this.gelegt.length] ?? null : null;
  }

  // Eine freie Kachel mit dem nächsten Buchstaben (für den Hinweis)
  get naechsteKachel() {
    const buchstabe = this.naechsterBuchstabe;
    if (buchstabe === null) return -1;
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
    return this.falschGewaehlt.size + this.kachelFehler;
  }

  get ergebnis() {
    if (!this.fertig) return null;
    return {
      dungeon: this.dungeon, sterne: this.sterne, aufgaben: this.anzahl,
      ersterVersuch: this.ersterVersuch, mitHinweis: this.mitHinweis,
    };
  }
}
