// Übersicht für die Eltern-Seite (Issue #22), ohne Browser (Tests in Node).
//
//   uebersicht(level, dungeons) -> [{ dungeon, stufen: [{ sterne, gespielt, beste, aufgaben } | null, ...] }]
//   zelleText(stufe)            -> '3× gespielt, bestes: 5 von 5 ohne Fehler' oder '–'
//
// level: wie GET /api/spielstand es liefert ([{ welt, dungeon, sterne, aufgaben, besteErsterVersuch, anzahlGespielt }])

export function uebersicht(level, dungeons, welt = 'welt-1') {
  return dungeons.map((dungeon) => ({
    dungeon,
    stufen: [1, 2, 3].map((sterne) => {
      const l = level.find((e) => (e.welt ?? 'welt-1') === welt && e.dungeon === dungeon && e.sterne === sterne);
      return l ? { sterne, gespielt: l.anzahlGespielt ?? 1, beste: l.besteErsterVersuch ?? 0, aufgaben: l.aufgaben } : null;
    }),
  }));
}

export function zelleText(stufe) {
  if (!stufe) return '–';
  return `${stufe.gespielt}× gespielt, bestes: ${stufe.beste} von ${stufe.aufgaben} ohne Fehler`;
}

// Summen über die Bestenliste: wie oft gespielt und wie viele Stufen schon geschafft
export function levelSummen(level) {
  return {
    gespielt: level.reduce((s, l) => s + (l.anzahlGespielt ?? 1), 0),
    stufen: level.length,
  };
}
