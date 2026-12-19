#!/usr/bin/env node
// Startet den Server:  npm run server   (baut vorher das Spiel)
//
// Umgebungsvariablen:
//   PORT                   Port (Standard 3000)
//   DATABASE_URL           PostgreSQL, z. B. postgres://blumental:…@postgres-host:5432/blumental
//   BLUMENTAL_DATEN        ohne DATABASE_URL: Datei für den Spielstand (Standard daten/spielstand.json)
//   BLUMENTAL_OHNE_LOGIN   1 = Testkonto ohne Passwort, nur bis #13 und nur zum Testen
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { erzeugeServer } from './app.js';
import { dateiSpeicher } from './speicher/datei.js';
import { postgresSpeicher } from './speicher/postgres.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;
const datei = resolve(process.env.BLUMENTAL_DATEN || join(REPO, 'daten/spielstand.json'));
const ohneLogin = process.env.BLUMENTAL_OHNE_LOGIN === '1';

// Mit DATABASE_URL in PostgreSQL (Issue #12), sonst in einer Datei (Entwicklung)
let speicher;
try {
  speicher = process.env.DATABASE_URL
    ? await postgresSpeicher(process.env.DATABASE_URL, { protokoll: (t) => console.log(t) })
    : await dateiSpeicher(datei);
} catch (fehler) {
  console.error(`Spielstand-Speicher nicht bereit: ${fehler.message}`);
  process.exit(1); // Kubernetes startet den Pod neu, bis die Datenbank da ist
}

const app = erzeugeServer({
  speicher,
  ohneLogin,
  spielOrdner: join(REPO, 'dist'),
  logger: { level: process.env.LOG_LEVEL || 'info' },
});

await app.listen({ host: '0.0.0.0', port });
app.log.info(process.env.DATABASE_URL ? 'Spielstand in PostgreSQL' : `Spielstand in ${datei}`);
if (ohneLogin) app.log.warn('BLUMENTAL_OHNE_LOGIN=1: Testkonto ohne Passwort aktiv. Nicht im Internet betreiben!');
else app.log.warn('Ohne BLUMENTAL_OHNE_LOGIN=1 antwortet die API mit 401, bis das Login (#13) fertig ist.');

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); process.exit(0); });
