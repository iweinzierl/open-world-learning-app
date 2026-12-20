// Baumhaus im Pilzwald: "Hör zu und schreib" (Issue #73).
// Lia sagt ein Wort, das Bild ist zu sehen, und sie schreibt es Buchstabe für Buchstabe auf der Tastatur.
//
// erzeugeDiktatLevel(sterne, daten, zufall) -> 5 Aufgaben, kein Wort doppelt
// Aufgabe: { dungeon: 'schreiben', sterne, art: 'diktat', wort, bild, buchstaben: ['h', 'u', 't'] }
// buchstaben sind klein, so wie auf der Tastatur; das Wort zeigt den ersten Buchstaben groß.

function mische(liste, zufall) {
  const kopie = liste.slice();
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

export function diktatAufgabe(sterne, eintrag) {
  return {
    dungeon: 'schreiben', sterne, art: 'diktat',
    wort: eintrag.wort, bild: eintrag.bild, buchstaben: [...eintrag.wort.toLowerCase()],
  };
}

export function erzeugeDiktatLevel(sterne, daten, zufall = Math.random) {
  const woerter = daten.stufen[String(sterne)];
  if (!woerter) throw new Error('Keine Diktat-Wörter für ' + sterne + ' Sterne');
  const anzahl = daten.aufgaben_pro_level || 5;
  if (woerter.length < anzahl) throw new Error('Zu wenige Diktat-Wörter für ' + sterne + ' Sterne');
  return mische(woerter, zufall).slice(0, anzahl).map((w) => diktatAufgabe(sterne, w));
}
