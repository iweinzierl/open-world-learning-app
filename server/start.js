#!/usr/bin/env node
// Startet den Server:  npm run server   (baut vorher das Spiel)
//
// Umgebungsvariablen:
//   PORT                   Port (Standard 3000)
//   BLUMENTAL_DATEN        Datei für den Spielstand (Standard daten/spielstand.json)
//   BLUMENTAL_OHNE_LOGIN   1 = Testkonto ohne Passwort, nur bis #13 und nur zum Testen
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { erzeugeServer } from './app.js';
import { dateiSpeicher } from './speicher/datei.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;
const datei = resolve(process.env.BLUMENTAL_DATEN || join(REPO, 'daten/spielstand.json'));
const ohneLogin = process.env.BLUMENTAL_OHNE_LOGIN === '1';

const app = erzeugeServer({
  speicher: await dateiSpeicher(datei),
  ohneLogin,
  spielOrdner: join(REPO, 'dist'),
  logger: { level: process.env.LOG_LEVEL || 'info' },
});

await app.listen({ host: '0.0.0.0', port });
app.log.info(`Spielstand in ${datei}`);
if (ohneLogin) app.log.warn('BLUMENTAL_OHNE_LOGIN=1: Testkonto ohne Passwort aktiv. Nicht im Internet betreiben!');
else app.log.warn('Ohne BLUMENTAL_OHNE_LOGIN=1 antwortet die API mit 401, bis das Login (#13) fertig ist.');

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); process.exit(0); });
