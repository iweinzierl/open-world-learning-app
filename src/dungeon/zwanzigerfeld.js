// Zwanzigerfeld als Hinweis beim Rechnen (ohne Phaser).
// 20 Punkte in 2 Reihen zu je 10. Jeder Punkt ist:
//   'erste'  - gehört zur ersten Zahl (blau)
//   'zweite' - wird dazugezählt (orange, nur bei Plus)
//   'weg'    - wird abgezogen (durchgestrichen, nur bei Minus)
//   'leer'   - leerer Platz
// Mit { zehnerWeg: true } (Hinweis "Erst bis 10" beim Zehnerübergang, Issue #19) gibt es dazu:
//   'rest'     - bei Plus: was nach der 10 noch dazukommt (grün)
//   'weg-rest' - bei Minus: was unter der 10 noch weggeht (lila durchgestrichen)

export const PLAETZE = 20;

export function zwanzigerfeld(a, b, op, { zehnerWeg = false } = {}) {
  if (op !== '+' && op !== '-') throw new Error('Unbekannte Rechenart: ' + op);
  const groesste = op === '+' ? a + b : a;
  if (a < 0 || b < 0 || groesste > PLAETZE || (op === '-' && b > a)) {
    throw new Error(`${a} ${op} ${b} passt nicht ins Zwanzigerfeld`);
  }
  const feld = new Array(PLAETZE).fill('leer');
  for (let i = 0; i < a; i++) feld[i] = 'erste';
  if (op === '+') {
    for (let i = a; i < a + b; i++) feld[i] = zehnerWeg && i >= 10 && a < 10 ? 'rest' : 'zweite';
  } else {
    for (let i = a - b; i < a; i++) feld[i] = zehnerWeg && i < 10 && a > 10 ? 'weg-rest' : 'weg';
  }
  return feld;
}
