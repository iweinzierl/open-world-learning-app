// Wie viele Aufgaben ein Level hat, je Dungeon (Issue #22).
// Eine Stelle für Spiel (src/aufgaben/aufgaben.js) und Server (server/regeln.js), damit beide dasselbe zählen.
// daten: die Inhalte aus content/aufgaben/ ({ schreiben, rechnen, ... })

// Die Lese-Höhle hat keine eigene Regeldatei und zählt wie der Schreib-Turm
export const ANZAHL_QUELLE = { lesen: 'schreiben', schreiben: 'schreiben', rechnen: 'rechnen' };

export function aufgabenProLevel(dungeon, daten) {
  const quelle = ANZAHL_QUELLE[dungeon];
  if (!quelle) return undefined;
  return daten[quelle]?.aufgaben_pro_level || 5;
}
