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

// ---------- Fortschritt je Lernbereich (Issue #30) ----------

// Pfeil zum Trend aus GET /api/eltern/kind/:id/fortschritt
export function trendText(bereich) {
  if (bereich.ohneFehler === null) return 'noch nicht gespielt';
  const pfeil = { hoch: ' ↑', runter: ' ↓', gleich: ' →' }[bereich.trend] ?? '';
  return `${bereich.ohneFehler} % ohne Fehler${pfeil}`;
}

// "heute", "gestern", "vor 3 Tagen", nach deutschen Kalendertagen (tag: 'YYYY-MM-DD')
export function wannText(tag, heute) {
  if (!tag) return 'noch nie';
  const tage = Math.round((Date.parse(heute) - Date.parse(tag)) / 86400000);
  if (tage <= 0) return 'heute';
  if (tage === 1) return 'gestern';
  return `vor ${tage} Tagen`;
}

// ★★☆ für die geschafften Stufen
export const stufenSterne = (geschafft) => [1, 2, 3].map((s) => (geschafft.includes(s) ? '★' : '☆')).join('');
