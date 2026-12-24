#!/usr/bin/env node
// Prüft Münzregel und Spielstand (Issue #9).
// Aufruf im Repo-Ordner:  node tools/spielstand/pruefe-spielstand.mjs

import { muenzenFuer } from '../../src/spielstand/muenzen.js';
import { Spielstand, speicherImArbeitsspeicher, SPEICHER_SCHLUESSEL, bereinige } from '../../src/spielstand/spielstand.js';
import { geschaffteSterne } from '../../src/spielstand/sterne.js';
import { uebersicht, zelleText, levelSummen, trendText, wannText, stufenSterne } from '../../src/spielstand/uebersicht.js';

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };
const ergebnis = (sterne, extra = {}) => ({ dungeon: 'rechnen', sterne, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0, ...extra });

// ---------- Münzregel ----------
for (const [sterne, summe] of [[1, 6], [2, 7], [3, 8]]) {
  const m = muenzenFuer(ergebnis(sterne));
  pruefe(m.aufgaben === 5 && m.bonus === sterne && m.summe === summe, `${sterne} Sterne: ${JSON.stringify(m)}, erwartet ${summe}`);
}
const mitHilfe = muenzenFuer(ergebnis(2, { ersterVersuch: 0, mitHinweis: 5 }));
pruefe(mitHilfe.summe === 7, 'Aufgaben mit Hinweis sollten genauso zählen');
pruefe(muenzenFuer(null).summe === 0, 'Kein Ergebnis (Abbruch) sollte 0 Münzen bringen');
pruefe(muenzenFuer({ sterne: -3, aufgaben: -5 }).summe === 0, 'Nie negative Münzen');

// ---------- Spielstand ----------
const speicher = speicherImArbeitsspeicher();
const stand = new Spielstand(speicher);
pruefe(stand.muenzen === 0, 'Neuer Spielstand sollte 0 Münzen haben');
stand.levelGeschafft(ergebnis(1));
stand.levelGeschafft(ergebnis(3));
pruefe(stand.muenzen === 14, `Nach 6 + 8 Münzen: ${stand.muenzen}`);
const wieder = new Spielstand(speicher);
pruefe(wieder.muenzen === 14 && wieder.ergebnisse.length === 2, 'Spielstand sollte nach Neuladen erhalten sein');
pruefe(wieder.ergebnisse[1].muenzen === 8 && wieder.ergebnisse[1].zeit, 'Ergebnis sollte Münzen und Zeit enthalten');

// Kaputte Daten
for (const kaputt of ['{nicht json', '"text"', '{"muenzen":"viel"}', '{"muenzen":-7}', 'null', '[]']) {
  const s = new Spielstand(speicherImArbeitsspeicher({ [SPEICHER_SCHLUESSEL]: kaputt }));
  pruefe(s.muenzen === 0 && Array.isArray(s.ergebnisse), `Kaputte Daten ${kaputt} nicht abgefangen`);
}
pruefe(bereinige({ muenzen: 12.7 }).muenzen === 12, 'Münzen sollten ganze Zahlen sein');

// Speicher, der beim Schreiben scheitert
const voll = { lesen: () => null, schreiben: () => { throw new Error('voll'); } };
const ohneSpeicher = new Spielstand(voll);
ohneSpeicher.levelGeschafft(ergebnis(2));
pruefe(ohneSpeicher.muenzen === 7, 'Ohne Speicher sollte das Spiel trotzdem zählen');

// Viele Level: Liste bleibt begrenzt, Münzen steigen nur
const viele = new Spielstand(speicherImArbeitsspeicher());
let vorher = 0;
for (let i = 0; i < 300; i++) {
  viele.levelGeschafft(ergebnis((i % 3) + 1));
  pruefe(viele.muenzen > vorher, 'Münzen dürfen nie sinken');
  vorher = viele.muenzen;
}
pruefe(viele.ergebnisse.length === 200, `Ergebnisliste sollte begrenzt sein: ${viele.ergebnisse.length}`);
pruefe(viele.muenzen === 100 * (6 + 7 + 8), `300 Level: ${viele.muenzen} Münzen`);

// ---------- Geschaffte Sterne (Issue #20) ----------
const sterneVon = (stand, dungeon = 'rechnen', welt = 'welt-1') => [...geschaffteSterne(stand, welt, dungeon)].sort().join(',');
const lokal = new Spielstand(speicherImArbeitsspeicher());
pruefe(sterneVon(lokal) === '', 'Neuer Spielstand: noch keine Sterne');
lokal.levelGeschafft({ ...ergebnis(1), welt: 'welt-1' });
lokal.levelGeschafft({ ...ergebnis(3), welt: 'welt-1' });
lokal.levelGeschafft({ ...ergebnis(3), welt: 'welt-1' });
pruefe(sterneVon(lokal) === '1,3', `Lokal: Sterne ${sterneVon(lokal)} statt 1,3`);
pruefe(sterneVon(lokal, 'lesen') === '', 'Andere Dungeons zählen nicht mit');
pruefe(sterneVon(lokal, 'rechnen', 'welt-2') === '', 'Andere Welten zählen nicht mit');
// Ältere Ergebnisse ohne Welt gehören zu Welt 1
pruefe(sterneVon({ daten: { ergebnisse: [{ dungeon: 'rechnen', sterne: 2 }] } }) === '2', 'Ergebnis ohne Welt sollte zu Welt 1 zählen');
// Server-Level plus noch nicht gesendete Ergebnisse
const mitServer = { daten: { level: [{ welt: 'welt-1', dungeon: 'rechnen', sterne: 2 }, { welt: 'welt-1', dungeon: 'lesen', sterne: 1 }],
  ergebnisse: [{ welt: 'welt-1', dungeon: 'rechnen', sterne: 3 }] } };
pruefe(sterneVon(mitServer) === '2,3' && sterneVon(mitServer, 'lesen') === '1', 'Server und Gerät zusammen');
// Server-Level überstehen das Neuladen (offline)
const gespeichert = speicherImArbeitsspeicher({ [SPEICHER_SCHLUESSEL]: JSON.stringify({ muenzen: 9, ergebnisse: [], level: mitServer.daten.level }) });
pruefe(sterneVon(new Spielstand(gespeichert)) === '2', 'Server-Level sollten nach Neuladen erhalten bleiben');
// Unsinn wird ignoriert
pruefe(sterneVon({ daten: { level: [null, { dungeon: 'rechnen', sterne: 7 }, { dungeon: 'rechnen', sterne: '2' }], ergebnisse: 'kaputt' } }) === '2', 'Kaputte Einträge sollten ignoriert werden');

// ---------- Übersicht für die Eltern-Seite (Issue #22) ----------
const serverLevel = [
  { welt: 'welt-1', dungeon: 'lesen', sterne: 1, aufgaben: 5, besteErsterVersuch: 5, anzahlGespielt: 3 },
  { welt: 'welt-1', dungeon: 'rechnen', sterne: 3, aufgaben: 5, besteErsterVersuch: 2, anzahlGespielt: 1 },
  { welt: 'welt-2', dungeon: 'lesen', sterne: 2, aufgaben: 5, besteErsterVersuch: 1, anzahlGespielt: 1 },
];
const tabelle = uebersicht(serverLevel, ['lesen', 'schreiben', 'rechnen']);
pruefe(tabelle.map((z) => z.dungeon).join() === 'lesen,schreiben,rechnen', 'Übersicht: Reihenfolge der Dungeons');
pruefe(zelleText(tabelle[0].stufen[0]) === '3× gespielt, bestes: 5 von 5 ohne Fehler', `Übersicht: ${zelleText(tabelle[0].stufen[0])}`);
pruefe(tabelle[0].stufen[1] === null, 'Übersicht: andere Welt zählt nicht');
pruefe(zelleText(tabelle[1].stufen[0]) === '–', 'Übersicht: nicht gespielt ist –');
pruefe(tabelle[2].stufen[2]?.beste === 2, 'Übersicht: Rechnen 3 Sterne');
const summenL = levelSummen(serverLevel.slice(0, 2));
pruefe(summenL.gespielt === 4 && summenL.stufen === 2, `Summen: ${JSON.stringify(summenL)}`);

// ---------- Fortschritt je Lernbereich (Issue #30) ----------
pruefe(trendText({ ohneFehler: 80, trend: 'hoch' }) === '80 % ohne Fehler ↑', 'Trend hoch');
pruefe(trendText({ ohneFehler: 60, trend: null }) === '60 % ohne Fehler', 'ohne Trend');
pruefe(trendText({ ohneFehler: null }) === 'noch nicht gespielt', 'nicht gespielt');
pruefe(wannText('2026-12-20', '2026-12-20') === 'heute', 'heute');
pruefe(wannText('2026-12-19', '2026-12-20') === 'gestern', 'gestern');
pruefe(wannText('2026-11-30', '2026-12-20') === 'vor 20 Tagen', 'vor Tagen');
pruefe(wannText(null, '2026-12-20') === 'noch nie', 'noch nie');
pruefe(stufenSterne([1, 3]) === '★☆★', 'Sterne');

// ---------- Geschenk (Issue #82) ----------
{
  const geschenk = { id: 'geschenk-welt-1', artikel: 'weihnachtsmuetze' };
  const gSpeicher = speicherImArbeitsspeicher();
  const g = new Spielstand(gSpeicher);
  g.levelGeschafft(ergebnis(3));
  const vorher = g.muenzen;
  const erstes = await g.oeffneGeschenk(geschenk);
  pruefe(erstes.ok === true && !erstes.schon, `Geschenk: erstes Öffnen ${JSON.stringify(erstes)}`);
  pruefe(g.hat('weihnachtsmuetze'), 'Geschenk: Mütze sollte im Inventar sein');
  pruefe(g.muenzen === vorher, `Geschenk: Münzen sollten gleich bleiben (${vorher} -> ${g.muenzen})`);
  const zweites = await g.oeffneGeschenk(geschenk);
  pruefe(zweites.ok === true && zweites.schon === true, `Geschenk: zweites Öffnen ${JSON.stringify(zweites)}`);
  pruefe(g.inventar.filter((i) => i === 'weihnachtsmuetze').length === 1, 'Geschenk: Mütze nur einmal im Inventar');
  pruefe(g.zieheAn('hut', 'weihnachtsmuetze') && g.aussehen.hut === 'weihnachtsmuetze', 'Geschenk: Mütze lässt sich aufsetzen');
  const wieder = bereinige(JSON.parse(gSpeicher.lesen(SPEICHER_SCHLUESSEL)));
  pruefe(wieder.inventar.includes('weihnachtsmuetze') && wieder.aussehen.hut === 'weihnachtsmuetze',
    'Geschenk: nach bereinige sind Mütze und Aussehen noch da');
}

if (fehler.length) {
  console.error(`${fehler.length} Fehler:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log('Münzen und Spielstand: alles in Ordnung.');
