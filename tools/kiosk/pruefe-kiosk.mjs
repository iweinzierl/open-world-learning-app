// Prüft content/kiosk.json (Issue #23): node tools/kiosk/pruefe-kiosk.mjs
import { readFileSync } from 'node:fs';

const lies = (pfad) => JSON.parse(readFileSync(new URL('../../' + pfad, import.meta.url)));
const kiosk = lies('content/kiosk.json');
const figur = lies('content/figur.json');
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };

const ids = new Set();
for (const a of kiosk.artikel) {
  pruefe(/^[a-z0-9-]{2,60}$/.test(a.id), `Id ${a.id}: nur a-z, 0-9 und -`);
  pruefe(!ids.has(a.id), `Id ${a.id} doppelt`);
  ids.add(a.id);
  pruefe(typeof a.name === 'string' && a.name.length > 0, `${a.id}: Name fehlt`);
  pruefe(figur.reihenfolge.includes(a.art), `${a.id}: Art ${a.art} ist keine Ebene der Figur`);
  pruefe(Number.isInteger(a.preis) && a.preis > 0 && a.preis <= 500, `${a.id}: Preis ${a.preis}`);
  pruefe(Number.isInteger(a.grafik?.spalte) && Number.isInteger(a.grafik?.zeile), `${a.id}: Grafik fehlt`);
}
pruefe(kiosk.artikel.length >= 3, 'Mindestens 3 Artikel');
// Sie kennt X und Y noch nicht
const texte = [...Object.values(kiosk.texte), ...kiosk.artikel.map((a) => a.name)];
for (const t of texte) pruefe(!/[xy]/i.test(t), `Text mit X oder Y: ${t}`);
pruefe(kiosk.texte.noch.includes('{anzahl}'), 'texte.noch braucht {anzahl}');
for (const ebene of figur.reihenfolge) pruefe(ebene in kiosk.verkaeuferin, `Verkäuferin: Ebene ${ebene} fehlt`);

if (fehler.length) {
  console.error(`${fehler.length} Fehler in content/kiosk.json:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
console.log(`Kiosk: ${kiosk.artikel.length} Artikel, alles in Ordnung.`);
