// Ablauf eines Levels im Dungeon, ohne Phaser (läuft auch in Node für die Tests).
// Ein Level besteht aus den Aufgaben von erzeugeLevel() (src/aufgaben/aufgaben.js).
//
//   const level = new Level('rechnen', 2, aufgaben);
//   level.aufgabe            -> aktuelle Aufgabe
//   level.antworte(index)    -> 'richtig' | 'falsch' | 'hinweis' | 'fertig' | 'schon-gewaehlt'
//                               ('hinweis' = falsch, und zwar der zweite Fehler bei dieser Aufgabe)
//   level.ergebnis           -> { dungeon, sterne, aufgaben, ersterVersuch, mitHinweis } nach der letzten Aufgabe

// Ab so vielen Fehlversuchen bei einer Aufgabe gibt es einen Hinweis
export const FEHLER_BIS_HINWEIS = 2;

export class Level {
  constructor(dungeon, sterne, aufgaben) {
    if (!aufgaben.length) throw new Error('Ein Level braucht Aufgaben.');
    this.dungeon = dungeon;
    this.sterne = sterne;
    this.aufgaben = aufgaben;
    this.nummer = 0;            // Index der aktuellen Aufgabe
    this.falschGewaehlt = new Set(); // falsche Antworten der aktuellen Aufgabe
    this.ersterVersuch = 0;     // Aufgaben, die ohne Fehler gelöst wurden
    this.mitHinweis = 0;        // Aufgaben, bei denen es einen Hinweis gab
    this.fertig = false;
  }

  get aufgabe() {
    return this.fertig ? null : this.aufgaben[this.nummer];
  }

  get anzahl() {
    return this.aufgaben.length;
  }

  // Wählt Antwort Nummer index der aktuellen Aufgabe.
  antworte(index) {
    if (this.fertig) throw new Error('Das Level ist schon fertig.');
    const aufgabe = this.aufgabe;
    if (!Number.isInteger(index) || index < 0 || index >= aufgabe.antworten.length) {
      throw new Error('Ungültige Antwort: ' + index);
    }
    if (this.falschGewaehlt.has(index)) return 'schon-gewaehlt';
    if (index !== aufgabe.richtig) {
      this.falschGewaehlt.add(index);
      return this.fehlversuche === FEHLER_BIS_HINWEIS ? 'hinweis' : 'falsch';
    }
    if (this.fehlversuche === 0) this.ersterVersuch++;
    if (this.fehlversuche >= FEHLER_BIS_HINWEIS) this.mitHinweis++;
    this.falschGewaehlt = new Set();
    this.nummer++;
    if (this.nummer >= this.aufgaben.length) {
      this.fertig = true;
      return 'fertig';
    }
    return 'richtig';
  }

  // Fehlversuche bei der aktuellen Aufgabe
  get fehlversuche() {
    return this.falschGewaehlt.size;
  }

  get ergebnis() {
    if (!this.fertig) return null;
    return {
      dungeon: this.dungeon, sterne: this.sterne, aufgaben: this.anzahl,
      ersterVersuch: this.ersterVersuch, mitHinweis: this.mitHinweis,
    };
  }
}
