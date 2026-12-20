#!/usr/bin/env node
// Konten verwalten (Issue #13). Es gibt keine Registrierung im Spiel.
//
//   npm run konto -- anlegen <name> [--rolle kind|eltern]   Passwort wird abgefragt
//   npm run konto -- passwort <name>                        neues Passwort, meldet alle Geräte ab
//   npm run konto -- abmelden <name>                        meldet alle Geräte dieses Kontos ab
//   npm run konto -- verbinde <eltern> <kind>               Eltern-Konto sieht den Fortschritt des Kindes (Issue #30)
//   npm run konto -- liste
//
// Speicher wie beim Server: DATABASE_URL oder BLUMENTAL_DATEN. Mit der Datei den Server vorher anhalten.
// Das Passwort kommt vom Terminal (ohne Anzeige) oder, für Skripte, aus stdin.
import { createInterface } from 'node:readline';
import { speicherAusUmgebung, speicherBeschreibung } from './speicher/waehle.js';
import { hashePasswort, PASSWORT_MIN, PASSWORT_MAX } from './passwort.js';

const HILFE = `Aufruf:
  npm run konto -- anlegen <name> [--rolle kind|eltern]
  npm run konto -- passwort <name>
  npm run konto -- abmelden <name>
  npm run konto -- verbinde <eltern> <kind>
  npm run konto -- liste`;

function frage(text, verdeckt) {
  return new Promise((fertig) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    if (verdeckt && process.stdin.isTTY) {
      // Eingabe nicht anzeigen
      rl._writeToOutput = (zeichen) => { if (zeichen.includes(text)) process.stdout.write(zeichen); };
    }
    rl.question(text, (antwort) => {
      rl.close();
      if (verdeckt && process.stdin.isTTY) process.stdout.write('\n');
      fertig(antwort);
    });
  });
}

let stdinZeilen = null;
async function neuesPasswort() {
  if (!process.stdin.isTTY) {
    // aus einer Pipe: erste Zeile ist das Passwort
    stdinZeilen ??= (async () => {
      let text = '';
      for await (const teil of process.stdin) text += teil;
      return text.split(/\r?\n/);
    })();
    const [passwort = ''] = await stdinZeilen;
    return pruefe(passwort);
  }
  const eins = await frage('Passwort: ', true);
  const zwei = await frage('Noch einmal: ', true);
  if (eins !== zwei) throw new Error('Die Passwörter sind verschieden.');
  return pruefe(eins);
}

function pruefe(passwort) {
  if (passwort.length < PASSWORT_MIN) throw new Error(`Das Passwort braucht mindestens ${PASSWORT_MIN} Zeichen.`);
  if (passwort.length > PASSWORT_MAX) throw new Error(`Das Passwort ist zu lang.`);
  return passwort;
}

async function main(argumente) {
  const [befehl, name, ...rest] = argumente;
  if (!befehl || befehl === 'hilfe' || befehl === '--help') { console.log(HILFE); return 0; }
  const speicher = await speicherAusUmgebung();
  try {
    console.log(`Speicher: ${speicherBeschreibung()}`);
    if (befehl === 'liste') {
      const konten = await speicher.konten();
      if (konten.length === 0) console.log('Noch keine Konten.');
      for (const k of konten) console.log(`${String(k.id).padStart(3)}  ${k.name.padEnd(20)} ${k.rolle.padEnd(7)} angemeldete Geräte: ${k.sitzungen}`);
      return 0;
    }
    if (!name) { console.error(HILFE); return 2; }
    const nameSauber = name.trim();
    if (nameSauber.length < 1 || nameSauber.length > 40) throw new Error('Der Name braucht 1 bis 40 Zeichen.');

    if (befehl === 'anlegen') {
      const i = rest.indexOf('--rolle');
      const rolle = i >= 0 ? rest[i + 1] : 'kind';
      if (!['kind', 'eltern'].includes(rolle)) throw new Error('Rolle ist kind oder eltern.');
      if (await speicher.kontoNachName(nameSauber)) throw new Error(`Konto ${nameSauber} gibt es schon.`);
      const konto = await speicher.kontoAnlegen(nameSauber, await hashePasswort(await neuesPasswort()), rolle);
      console.log(`Konto ${konto.name} (${konto.rolle}) angelegt.`);
      return 0;
    }

    const konto = await speicher.kontoNachName(nameSauber);
    if (!konto) throw new Error(`Konto ${nameSauber} gibt es nicht.`);
    if (befehl === 'passwort') {
      await speicher.passwortSetzen(konto.id, await hashePasswort(await neuesPasswort()));
      const ab = await speicher.sitzungenLoeschen(konto.id);
      console.log(`Neues Passwort für ${konto.name} gesetzt, ${ab} Gerät(e) abgemeldet.`);
      return 0;
    }
    if (befehl === 'verbinde') {
      const kind = rest[0] && await speicher.kontoNachName(rest[0].trim());
      if (!kind) throw new Error(`Konto ${rest[0] ?? '(fehlt)'} gibt es nicht.`);
      if (konto.rolle !== 'eltern') throw new Error(`${konto.name} ist kein Eltern-Konto (anlegen mit --rolle eltern).`);
      if (kind.rolle !== 'kind') throw new Error(`${kind.name} ist kein Kind-Konto.`);
      await speicher.verbinde(konto.id, kind.id);
      console.log(`${konto.name} sieht jetzt den Fortschritt von ${kind.name}.`);
      return 0;
    }
    if (befehl === 'abmelden') {
      const ab = await speicher.sitzungenLoeschen(konto.id);
      console.log(`${konto.name}: ${ab} Gerät(e) abgemeldet.`);
      return 0;
    }
    console.error(HILFE);
    return 2;
  } finally {
    await speicher.schliessen();
  }
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (fehler) {
  console.error(fehler.message);
  process.exitCode = 1;
}
