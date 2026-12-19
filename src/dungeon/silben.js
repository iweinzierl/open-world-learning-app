// Silben farbig anzeigen in der Lese-Höhle (Issue #17), ohne Phaser (läuft auch in Node für die Tests).
//
//   silbenWoerter(aufgabe)                       -> [['Ba', 'na', 'ne']] oder für Sätze [['Die'], ['Maus'], …]
//   silbenFarbe(nr)                              -> Farbe der Silbe Nummer nr im Wort (0 = erste)
//   zeilenUmbruch(breiten, leerzeichen, max)     -> Wörter auf Zeilen verteilt, z. B. [[0, 1, 2], [3, 4]]

// Rot und blau im Wechsel, wie in tools/aufgaben-vorschau.html. Jedes Wort fängt wieder mit Rot an,
// damit sie sieht, wo ein Wort beginnt.
export const SILBEN_FARBEN = ['#c0392b', '#2c6fbb'];

export function silbenFarbe(nr) {
  return SILBEN_FARBEN[nr % SILBEN_FARBEN.length];
}

// Die Wörter einer Lese-Aufgabe, jedes als Liste seiner Silben
export function silbenWoerter(aufgabe) {
  if (aufgabe.art === 'wort-bild') return [aufgabe.silben];
  if (aufgabe.art === 'satz-bild') return aufgabe.woerter;
  throw new Error('Keine Lese-Aufgabe: ' + aufgabe.art);
}

// Verteilt Wörter mit den Breiten breiten auf Zeilen, die höchstens maxBreite breit sind.
// Ein Wort wird nie getrennt; ist es allein schon zu breit, steht es allein in seiner Zeile.
export function zeilenUmbruch(breiten, leerzeichen, maxBreite) {
  const zeilen = [];
  let zeile = [];
  let breite = 0;
  breiten.forEach((b, i) => {
    const neu = zeile.length ? breite + leerzeichen + b : b;
    if (zeile.length && neu > maxBreite) {
      zeilen.push(zeile);
      zeile = [i];
      breite = b;
    } else {
      zeile.push(i);
      breite = neu;
    }
  });
  if (zeile.length) zeilen.push(zeile);
  return zeilen;
}
