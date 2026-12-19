#!/usr/bin/env node
// Prüft die Entscheidungen der Erreichbarkeitsprüfung (Issue #16), ohne Netz.
// Aufruf im Repo-Ordner:  node tools/pruefung/pruefe-pruefung.mjs

import { entscheide, pruefeSeite, dauerText, LABEL_AUSFALL, LABEL_ZERTIFIKAT } from './pruefung.mjs';

const fehler = [];
const pruefe = (bedingung, text) => { if (!bedingung) fehler.push(text); };

const jetzt = new Date('2026-12-20T12:00:00Z');
const basis = { fehler: [], vorigerLauf: null, ausfallIssue: null, zertifikatTage: 80, zertifikatIssue: null, jetzt, adresse: 'https://beispiel.test', laufUrl: 'https://github.com/x/y/actions/runs/1' };
const lage = (extra) => entscheide({ ...basis, ...extra });
const vorhin = new Date('2026-12-20T06:00:00Z');

// Alles gut: nichts tun
pruefe(lage({}).length === 0, 'Alles erreichbar sollte nichts tun');

// Erster Fehler: noch kein Alarm
pruefe(lage({ fehler: ['weg'], vorigerLauf: { fehlgeschlagen: false, start: vorhin } }).length === 0, 'Ein einzelner Aussetzer sollte kein Issue öffnen');
pruefe(lage({ fehler: ['weg'], vorigerLauf: null }).length === 0, 'Ohne vorigen Lauf sollte kein Issue entstehen');

// Zweiter Fehler: Issue öffnen
const auf = lage({ fehler: ['/api/gesund: Status 503'], vorigerLauf: { fehlgeschlagen: true, start: vorhin } });
pruefe(auf.length === 1 && auf[0].art === 'oeffnen' && auf[0].label === LABEL_AUSFALL, `Zweiter Fehler sollte ein Ausfall-Issue öffnen: ${JSON.stringify(auf)}`);
pruefe(auf[0]?.body.includes('Status 503') && auf[0]?.body.includes(`<!-- erster-fehler: ${vorhin.toISOString()} -->`), 'Issue sollte Fehler und Zeitpunkt des ersten Fehlers enthalten');

// Dauerausfall: kein zweites Issue
pruefe(lage({ fehler: ['weg'], vorigerLauf: { fehlgeschlagen: true, start: vorhin }, ausfallIssue: { nummer: 7, body: '' } }).length === 0, 'Bei offenem Issue sollte kein zweites entstehen');

// Wieder da: schließen mit Dauer
const zu = lage({ ausfallIssue: { nummer: 7, body: `text\n<!-- erster-fehler: ${vorhin.toISOString()} -->` } });
pruefe(zu.length === 1 && zu[0].art === 'schliessen' && zu[0].nummer === 7, 'Erreichbar mit offenem Issue sollte es schließen');
pruefe(zu[0]?.kommentar.includes('6 Std.'), `Kommentar sollte die Dauer nennen: ${zu[0]?.kommentar}`);
const zuOhneMarke = lage({ ausfallIssue: { nummer: 7, body: 'von Hand angelegt' } });
pruefe(zuOhneMarke[0]?.art === 'schliessen' && !zuOhneMarke[0].kommentar.includes('dauerte'), 'Ohne Marke schließen, aber ohne Dauer');

// Zertifikat
const bald = lage({ zertifikatTage: 9.5 });
pruefe(bald.length === 1 && bald[0].label === LABEL_ZERTIFIKAT && bald[0].body.includes('9 Tage'), `Zertifikat < 14 Tage sollte ein Issue öffnen: ${JSON.stringify(bald)}`);
pruefe(lage({ zertifikatTage: 9.5, zertifikatIssue: { nummer: 8 } }).length === 0, 'Zertifikat-Issue nur einmal');
pruefe(lage({ zertifikatTage: 89, zertifikatIssue: { nummer: 8 } })[0]?.art === 'schliessen', 'Erneuertes Zertifikat sollte das Issue schließen');
pruefe(lage({ zertifikatTage: null }).length === 0, 'Nicht prüfbares Zertifikat sollte nichts tun');

// Dauer
pruefe(dauerText(5 * 60_000) === '5 Minuten' && dauerText(125 * 60_000) === '2 Std. 5 Min.' && dauerText(120 * 60_000) === '2 Std.', 'Dauertexte');

// Seitenprüfung mit nachgebautem fetch
const antwort = (status, text) => ({ status, text: async () => text });
const netz = (gesund, seite) => async (url) => {
  const a = url.endsWith('/api/gesund') ? gesund : seite;
  if (a instanceof Error) throw a;
  return a;
};
const gut = await pruefeSeite('https://x', netz(antwort(200, '{"ok":true}'), antwort(200, '<title>Blumental</title>')));
pruefe(gut.length === 0, `Gesunde Seite sollte keine Fehler haben: ${gut}`);
const krank = await pruefeSeite('https://x', netz(antwort(503, '{"ok":false}'), antwort(200, 'Blumental')));
pruefe(krank.length === 1 && krank[0].includes('503'), `503 sollte gemeldet werden: ${krank}`);
const falsch = await pruefeSeite('https://x', netz(antwort(200, '{"ok":true}'), antwort(200, 'Default backend')));
pruefe(falsch.length === 1 && falsch[0].includes('Blumental'), `Falsche Seite sollte gemeldet werden: ${falsch}`);
const weg = await pruefeSeite('https://x', netz(Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }), Object.assign(new Error('x'), { name: 'TimeoutError' })));
pruefe(weg.length === 2 && weg[0].includes('ENOTFOUND') && weg[1].includes('10 s'), `Netzfehler sollten lesbar sein: ${weg}`);

if (fehler.length) {
  console.error(`Erreichbarkeitsprüfung: ${fehler.length} Fehler`);
  for (const f of fehler) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('Erreichbarkeitsprüfung: alle Fälle ok');
