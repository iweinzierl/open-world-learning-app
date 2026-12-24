// Winter-Look zur Weihnachtszeit (Issue #82), ohne Phaser (läuft auch in Node für die Tests).
// Der Zeitraum steht in content/welten/<welt>.json unter winter.von/bis als "MM-TT", einschließlich.
// So verschwindet der Schnee nach Weihnachten von selbst, ohne dass jemand Code ändert.

const MONAT_TAG = /^(\d\d)-(\d\d)$/;

// "12-24" -> 1224, damit sich Tage im Jahr einfach vergleichen lassen; null, wenn es kein Datum ist
function tagZahl(text) {
  const treffer = MONAT_TAG.exec(text ?? '');
  if (!treffer) return null;
  const monat = Number(treffer[1]);
  const tag = Number(treffer[2]);
  if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
  return monat * 100 + tag;
}

// Liegt das (lokale) Datum im Zeitraum? Ist von größer als bis, geht er über den Jahreswechsel.
export function istWinter(zeitraum, datum = new Date()) {
  const von = tagZahl(zeitraum?.von);
  const bis = tagZahl(zeitraum?.bis);
  if (von === null || bis === null) return false;
  const heute = (datum.getMonth() + 1) * 100 + datum.getDate();
  return von <= bis ? heute >= von && heute <= bis : heute >= von || heute <= bis;
}

// Zeigt die Welt gerade ihren Winter? ?winter schaltet ihn zum Ausprobieren an, ?winter=0 aus (wie ?welt=2).
export function winterAn(welt, { datum = new Date(), suche = '' } = {}) {
  if (!welt?.winter) return false;
  const parameter = new URLSearchParams(suche ?? '');
  if (parameter.has('winter')) return parameter.get('winter') !== '0';
  return istWinter(welt.winter, datum);
}

const wert = (objekt, name) => objekt.properties?.find((p) => p.name === name)?.value;

// Schneemann und Geschenk aus der Objektgruppe "winter" der Tiled-Karte, in Kacheln
export function winterAusTiled(tiled) {
  const ebene = tiled.layers.find((l) => l.type === 'objectgroup' && l.name === 'winter');
  const feld = (o) => ({ x: Math.floor(o.x / tiled.tilewidth), y: Math.floor(o.y / tiled.tileheight) });
  const schneemann = ebene?.objects.find((o) => o.name === 'schneemann');
  const geschenk = ebene?.objects.find((o) => o.name === 'geschenk');
  return {
    schneemann: schneemann ? feld(schneemann) : null,
    geschenk: geschenk
      ? { id: wert(geschenk, 'geschenk'), feld: feld(geschenk), eingang: { x: wert(geschenk, 'eingang_x'), y: wert(geschenk, 'eingang_y') } }
      : null,
  };
}
