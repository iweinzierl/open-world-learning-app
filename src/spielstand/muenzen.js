// Münzregel (Issue #9), ohne Phaser.
// 1 Münze je gelöste Aufgabe (auch mit Hinweis) plus 1 Münze Bonus je Stern.
// Münzen gibt es nur für fertige Level; abgezogen wird nie etwas.

export const MUENZEN_JE_AUFGABE = 1;
export const BONUS_JE_STERN = 1;

// ergebnis = { dungeon, sterne, aufgaben, ersterVersuch, mitHinweis } aus src/dungeon/level.js
export function muenzenFuer(ergebnis) {
  if (!ergebnis) return { aufgaben: 0, bonus: 0, summe: 0 };
  const aufgaben = Math.max(0, ergebnis.aufgaben | 0) * MUENZEN_JE_AUFGABE;
  const bonus = Math.max(0, Math.min(3, ergebnis.sterne | 0)) * BONUS_JE_STERN;
  return { aufgaben, bonus, summe: aufgaben + bonus };
}
