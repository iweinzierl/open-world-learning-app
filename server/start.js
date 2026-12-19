#!/usr/bin/env node
// Startet den Server:  npm run server   (baut vorher das Spiel)
//
// Umgebungsvariablen:
//   PORT                     Port (Standard 3000)
//   DATABASE_URL             PostgreSQL, z. B. postgres://blumental:…@postgres-host:5432/blumental
//   BLUMENTAL_DATEN          ohne DATABASE_URL: Datei für den Spielstand (Standard daten/spielstand.json)
//   BLUMENTAL_HINTER_PROXY   1 = hinter dem Ingress: IP und https aus X-Forwarded-* übernehmen (#14)
//
// Konten legt "npm run konto -- anlegen <name>" an (server/konto.js).
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erzeugeServer } from './app.js';
import { speicherAusUmgebung, speicherBeschreibung } from './speicher/waehle.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;

let speicher;
try {
  speicher = await speicherAusUmgebung({ protokoll: (t) => console.log(t) });
} catch (fehler) {
  console.error(`Spielstand-Speicher nicht bereit: ${fehler.message}`);
  process.exit(1); // Kubernetes startet den Pod neu, bis die Datenbank da ist
}

const app = erzeugeServer({
  speicher,
  spielOrdner: join(REPO, 'dist'),
  hinterProxy: process.env.BLUMENTAL_HINTER_PROXY === '1',
  logger: { level: process.env.LOG_LEVEL || 'info' },
});

await app.listen({ host: '0.0.0.0', port });
app.log.info(`Spielstand in ${speicherBeschreibung()}`);
if ((await speicher.konten()).length === 0) {
  app.log.warn('Noch kein Konto angelegt: "npm run konto -- anlegen <name>"');
}
