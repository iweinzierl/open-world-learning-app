// Welche Sternestufen eines Dungeons schon geschafft sind (Issue #20), ohne Phaser.
// Quellen: die Level vom Server (daten.level) und die Ergebnisse auf diesem Gerät
// (daten.ergebnisse, darin auch die noch nicht gesendeten). So stimmen die Sterne mit Konto,
// offline und im lokalen Modus.
//
//   geschaffteSterne(spielstand, 'welt-1', 'rechnen')  -> Set {1, 3}

const STANDARD_WELT = 'welt-1'; // ältere Ergebnisse ohne Welt stammen aus Welt 1

export function geschaffteSterne(spielstand, welt, dungeon) {
  const daten = spielstand?.daten ?? spielstand ?? {};
  const sterne = new Set();
  for (const quelle of [daten.level, daten.ergebnisse]) {
    if (!Array.isArray(quelle)) continue;
    for (const e of quelle) {
      if (!e || e.dungeon !== dungeon || (e.welt ?? STANDARD_WELT) !== welt) continue;
      const s = Number(e.sterne);
      if (Number.isInteger(s) && s >= 1 && s <= 3) sterne.add(s);
    }
  }
  return sterne;
}
