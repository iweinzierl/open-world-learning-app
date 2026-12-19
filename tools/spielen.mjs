#!/usr/bin/env node
// Spiel für den Spaß-Test starten (Issue #10):  npm run spielen
// Baut das Spiel, startet es im WLAN und zeigt Adresse und QR-Code fürs Tablet.

import { networkInterfaces } from 'node:os';
import { build, preview } from 'vite';
import { renderUnicodeCompact } from 'uqr';

const PORT = Number(process.env.PORT) || 4173;

// IPv4-Adressen im lokalen Netz (ohne 127.0.0.1)
function adressenImWlan() {
  return Object.values(networkInterfaces()).flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => n.address);
}

console.log('Baue das Spiel …');
await build({ logLevel: 'warn' });

const server = await preview({ preview: { host: true, port: PORT, strictPort: true }, logLevel: 'warn' });
const adressen = adressenImWlan();

console.log('\nDas Spiel läuft.\n');
console.log(`  Auf diesem Rechner:  http://localhost:${PORT}/`);
if (adressen.length === 0) {
  console.log('\n  Kein WLAN gefunden. Auf dem Tablet geht es erst, wenn der Rechner im selben WLAN ist.');
} else {
  for (const ip of adressen) console.log(`  Auf dem Tablet:      http://${ip}:${PORT}/`);
  const haupt = `http://${adressen[0]}:${PORT}/`;
  console.log('\n  QR-Code mit der Tablet-Kamera scannen:\n');
  // Feste Farben (weiß auf schwarz), damit der Code in hellen und dunklen Terminals lesbar ist
  const farbig = (z) => (process.stdout.isTTY ? `\x1b[97;40m${z}\x1b[0m` : z);
  console.log(renderUnicodeCompact(haupt, { border: 2 }).split('\n').map((z) => '    ' + farbig(z)).join('\n'));
  console.log(`\n  Eltern-Seite:        http://${adressen[0]}:${PORT}/eltern.html`);
}
console.log('\n  Tablet und Rechner müssen im selben WLAN sein. Beenden mit Strg+C.\n');

process.on('SIGINT', async () => { await server.close(); process.exit(0); });
