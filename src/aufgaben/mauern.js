// Zahlenmauern für den Biber-Damm im Pilzwald (Issue #74).
//
// Steine einer Mauer, von unten links nach oben gezählt:
//          [5]
//       [3]   [4]
//    [0]   [1]   [2]
// Jeder Stein ist die Summe der zwei darunter: 3 = 0 + 1, 4 = 1 + 2, 5 = 3 + 4.
//
// erzeugeMauerLevel(sterne, daten, zufall) -> 5 Mauern, keine doppelt
// Aufgabe: { dungeon: 'rechnen', sterne, art: 'mauer', werte: [6 Zahlen], leer: [Nummern der leeren Steine], holz: [Zahlen] }
// rechenweg(werte, bekannt) -> eine Rechnung, mit der sich gerade ein leerer Stein finden lässt (für den Hinweis)
import { hatZehneruebergang } from './aufgaben.js';

export const BEZIEHUNGEN = [[3, 0, 1], [4, 1, 2], [5, 3, 4]]; // [oben, links, rechts]
export const UNTEN = [0, 1, 2];

export function werteAus(unten) {
  const [a, b, c] = unten;
  return [a, b, c, a + b, b + c, a + b + b + c];
}

// Welche leeren Steine lassen sich nacheinander ausrechnen? Gibt die Reihenfolge zurück (oder null)
export function loesungsweg(leer) {
  const bekannt = new Set([0, 1, 2, 3, 4, 5].filter((i) => !leer.includes(i)));
  const weg = [];
  let weiter = true;
  while (weiter) {
    weiter = false;
    for (const [o, l, r] of BEZIEHUNGEN) {
      const fehlt = [o, l, r].filter((i) => !bekannt.has(i));
      if (fehlt.length === 1) {
        bekannt.add(fehlt[0]);
        weg.push(fehlt[0]);
        weiter = true;
      }
    }
  }
  return bekannt.size === 6 ? weg : null;
}

// Rechnung für den nächsten Stein, der sich aus den bekannten ausrechnen lässt.
// { stein, a, b, op: '+', text } mit a + b = Wert; text ist z. B. '7 + 5 = ?' oder '7 + ? = 12'
export function rechenweg(werte, bekannt) {
  const istBekannt = (i) => bekannt.includes(i);
  for (const [o, l, r] of BEZIEHUNGEN) {
    const fehlt = [o, l, r].filter((i) => !istBekannt(i));
    if (fehlt.length !== 1) continue;
    const stein = fehlt[0];
    if (stein === o) return { stein, a: werte[l], b: werte[r], op: '+', text: `${werte[l]} + ${werte[r]} = ?` };
    const anderer = stein === l ? r : l;
    return { stein, a: werte[anderer], b: werte[stein], op: '+', text: `${werte[anderer]} + ? = ${werte[o]}` };
  }
  return null;
}

function mische(liste, zufall) {
  const kopie = liste.slice();
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

const zahl = (min, max, zufall) => min + Math.floor(zufall() * (max - min + 1));

// Alle Möglichkeiten, n von 6 Steinen leer zu lassen
function auswahlen(n) {
  const ergebnis = [];
  for (let maske = 0; maske < 64; maske++) {
    const leer = [0, 1, 2, 3, 4, 5].filter((i) => maske & (1 << i));
    if (leer.length === n) ergebnis.push(leer);
  }
  return ergebnis;
}

// Muss man für die leeren Steine über die 10 rechnen?
export function mitZehneruebergang(werte, leer) {
  return BEZIEHUNGEN.some(([o, l, r]) => [o, l, r].some((i) => leer.includes(i)) && hatZehneruebergang(werte[l], werte[r], '+'));
}

function falschesHolz(werte, leer, anzahl, max, zufall) {
  const richtig = new Set(leer.map((i) => werte[i]));
  const nah = new Set();
  for (const w of richtig) for (const d of [-2, -1, 1, 2, 10, -10]) nah.add(w + d);
  const kandidaten = mische([...nah].filter((z) => z >= 1 && z <= max && !richtig.has(z)), zufall);
  return kandidaten.slice(0, anzahl);
}

export function erzeugeMauer(sterne, regel, extraHolz, zufall = Math.random) {
  const { zahlenraum, oben_mindestens: obenMin = 1, luecken, unten_luecken: untenLuecken, zehneruebergang } = regel;
  const moegliche = auswahlen(luecken).filter((leer) => untenLuecken.includes(leer.filter((i) => i < 3).length) && loesungsweg(leer));
  for (let versuch = 0; versuch < 10000; versuch++) {
    const unten = [zahl(1, 9, zufall), zahl(1, 9, zufall), zahl(1, 9, zufall)];
    const werte = werteAus(unten);
    if (werte[5] > zahlenraum || werte[5] < obenMin) continue;
    const leer = moegliche[Math.floor(zufall() * moegliche.length)];
    const zehner = mitZehneruebergang(werte, leer);
    if (zehneruebergang === true && !zehner) continue;
    if (zehneruebergang === false && zehner) continue;
    const holz = mische([...leer.map((i) => werte[i]), ...falschesHolz(werte, leer, extraHolz, zahlenraum, zufall)], zufall);
    return { dungeon: 'rechnen', sterne, art: 'mauer', werte, leer, holz };
  }
  throw new Error('Keine Zahlenmauer gefunden für ' + sterne + ' Sterne');
}

export function erzeugeMauerLevel(sterne, daten, zufall = Math.random) {
  const regel = daten.stufen[String(sterne)];
  if (!regel) throw new Error('Keine Zahlenmauern für ' + sterne + ' Sterne');
  const anzahl = daten.aufgaben_pro_level || 5;
  const mauern = [];
  const schon = new Set();
  while (mauern.length < anzahl) {
    const m = erzeugeMauer(sterne, regel, daten.extra_holz ?? 2, zufall);
    const schluessel = m.werte.join(',') + '|' + m.leer.join(',');
    if (schon.has(schluessel)) continue;
    schon.add(schluessel);
    mauern.push(m);
  }
  return mauern;
}
