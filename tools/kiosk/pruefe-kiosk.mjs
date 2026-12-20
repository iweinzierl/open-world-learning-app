// Prüft content/kiosk.json (Issue #23): node tools/kiosk/pruefe-kiosk.mjs
import { readFileSync } from 'node:fs';

const lies = (pfad) => JSON.parse(readFileSync(new URL('../../' + pfad, import.meta.url)));
const kiosk = lies('content/kiosk.json');
const figur = lies('content/figur.json');
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };

// Breite und Höhe eines PNG aus dem Kopf der Datei, in Kacheln zu 16 Pixeln mit 1 Pixel Abstand
const kacheln = (pfad) => {
  const kopf = readFileSync(new URL('../../' + pfad, import.meta.url));
  return { spalten: (kopf.readUInt32BE(16) + 1) / 17, zeilen: (kopf.readUInt32BE(20) + 1) / 17 };
};
const BILDER = {
  figuren: kacheln(figur.spritesheet.datei),
  haustiere: kacheln('assets/grafik/eigene/haustiere.png'),
};
const gruppen = new Set(kiosk.gruppen.map((g) => g.id));
// Preisstufen (Issue #26): ganze Münzen, von klein nach groß steigend
const stufen = Object.values(kiosk.preisstufen ?? {});
pruefe(stufen.length >= 2, 'preisstufen fehlen');
pruefe(stufen.every((p, i) => Number.isInteger(p) && p > 0 && p <= 500 && (i === 0 || p > stufen[i - 1])),
  `Preisstufen müssen ganze Zahlen sein und steigen: ${stufen.join(', ')}`);
const grafiken = new Set();
const ids = new Set();
for (const a of kiosk.artikel) {
  pruefe(/^[a-z0-9-]{2,60}$/.test(a.id), `Id ${a.id}: nur a-z, 0-9 und -`);
  pruefe(!ids.has(a.id), `Id ${a.id} doppelt`);
  ids.add(a.id);
  pruefe(typeof a.name === 'string' && a.name.length > 0, `${a.id}: Name fehlt`);
  pruefe(figur.reihenfolge.includes(a.art) || a.art === 'haustier', `${a.id}: Art ${a.art} ist keine Ebene der Figur`);
  pruefe(gruppen.has(a.gruppe), `${a.id}: unbekannte Gruppe ${a.gruppe}`);
  const bild = a.grafik?.bild ?? 'figuren';
  pruefe((a.art === 'haustier') === (bild === 'haustiere'), `${a.id}: Haustiere kommen aus haustiere.png, alles andere aus dem Figuren-Bild`);
  const grenzen = BILDER[bild];
  pruefe(grenzen && a.grafik.spalte >= 0 && a.grafik.spalte < grenzen.spalten && a.grafik.zeile >= 0 && a.grafik.zeile < grenzen.zeilen,
    `${a.id}: Grafik ${bild} ${a.grafik?.spalte}/${a.grafik?.zeile} liegt nicht im Bild`);
  const schluessel = `${bild}/${a.grafik?.spalte}/${a.grafik?.zeile}`;
  pruefe(!grafiken.has(schluessel), `${a.id}: Grafik ${schluessel} gibt es schon`);
  grafiken.add(schluessel);
  // Lias eigenes Oberteil zu verkaufen wäre seltsam
  pruefe(!(a.art in figur.ebenen) || JSON.stringify(figur.ebenen[a.art]) !== JSON.stringify(a.grafik), `${a.id}: trägt Lia schon`);
  pruefe(stufen.includes(a.preis), `${a.id}: Preis ${a.preis} ist keine der Preisstufen (${stufen.join(', ')})`);
  pruefe(Number.isInteger(a.grafik?.spalte) && Number.isInteger(a.grafik?.zeile), `${a.id}: Grafik fehlt`);
}
pruefe(kiosk.artikel.length >= 10 && kiosk.artikel.length <= 15, `10 bis 15 Artikel (Issue #24), es sind ${kiosk.artikel.length}`);
for (const g of gruppen) {
  const anzahl = kiosk.artikel.filter((a) => a.gruppe === g).length;
  pruefe(anzahl >= 1 && anzahl <= 8, `Gruppe ${g}: ${anzahl} Artikel, passen 1 bis 8 ins Regal`);
}
// Sie kennt X und Y noch nicht
const texte = [...Object.values(kiosk.texte), ...Object.values(kiosk.schrank ?? {}), ...kiosk.artikel.map((a) => a.name), ...kiosk.gruppen.map((g) => g.name)];
for (const t of texte) pruefe(!/[xy]/i.test(t), `Text mit X oder Y: ${t}`);
pruefe(kiosk.texte.noch.includes('{anzahl}'), 'texte.noch braucht {anzahl}');
// Kleiderschrank (Issue #25): alle Texte da, und jede Gruppe hat genau eine Art (ein Reiter = eine Sache an Lia)
for (const t of ['titel', 'leer', 'ohne', 'angezogen', 'ausgezogen', 'begruessung']) pruefe(kiosk.schrank?.[t], `schrank.${t} fehlt`);
for (const g of gruppen) {
  const arten = new Set(kiosk.artikel.filter((a) => a.gruppe === g).map((a) => a.art));
  pruefe(arten.size === 1, `Gruppe ${g}: Artikel mit verschiedenen Arten (${[...arten].join(', ')})`);
}
for (const ebene of figur.reihenfolge) pruefe(ebene in kiosk.verkaeuferin, `Verkäuferin: Ebene ${ebene} fehlt`);

if (fehler.length) {
  console.error(`${fehler.length} Fehler in content/kiosk.json:`);
  for (const f of fehler) console.error('  - ' + f);
  process.exit(1);
}
// Jede Stufe wird genutzt, sonst ist sie überflüssig
for (const [name, preis] of Object.entries(kiosk.preisstufen ?? {})) {
  pruefe(kiosk.artikel.some((a) => a.preis === preis), `Preisstufe ${name} (${preis}) hat keinen Artikel`);
}
console.log(`Kiosk: ${kiosk.artikel.length} Artikel, alles in Ordnung.`);
