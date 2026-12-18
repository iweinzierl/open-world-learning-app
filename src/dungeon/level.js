// Ablauf eines Levels im Dungeon, ohne Phaser (läuft auch in Node für die Tests).
// Ein Level besteht aus den Aufgaben von erzeugeLevel() (src/aufgaben/aufgaben.js).
//
//   const level = new Level('rechnen', 2, aufgaben);
//   level.aufgabe            -> aktuelle Aufgabe
//   level.antworte(index)    -> 'richtig' | 'falsch' | 'fertig' | 'schon-gewaehlt'
//   level.ergebnis           -> { dungeon, sterne, aufgaben, ersterVersuch } nach der letzten Aufgabe

export class Level {
  constructor(dungeon, sterne, aufgaben) {
    if (!aufgaben.length) throw new Error('Ein Level braucht Aufgaben.');
    this.dungeon = dungeon;
    this.sterne = sterne;
    this.aufgaben = aufgaben;
    this.nummer = 0;            // Index der aktuellen Aufgabe
    this.falschGewaehlt = new Set(); // falsche Antworten der aktuellen Aufgabe
    this.ersterVersuch = 0;     // Aufgaben, die ohne Fehler gelöst wurden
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
      return 'falsch';
    }
    if (this.falschGewaehlt.size === 0) this.ersterVersuch++;
    this.falschGewaehlt = new Set();
    this.nummer++;
    if (this.nummer >= this.aufgaben.length) {
      this.fertig = true;
      return 'fertig';
    }
    return 'richtig';
  }

  get ergebnis() {
    if (!this.fertig) return null;
    return { dungeon: this.dungeon, sterne: this.sterne, aufgaben: this.anzahl, ersterVersuch: this.ersterVersuch };
  }
}
