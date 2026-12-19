// Leseschrift Andika (SIL Open Font License, für Leseanfänger gemacht), Issue #17.
// Die Dateien liegen im Repo, das Spiel braucht also kein Internet dafür.
import andika400 from '../../assets/schrift/andika/andika-400.woff2';
import andika700 from '../../assets/schrift/andika/andika-700.woff2';

export const LESESCHRIFT = 'Andika, Verdana, sans-serif';

// Lädt die Schrift, bevor Phaser Texte zeichnet. Klappt das nicht, bleibt es bei Verdana.
export async function ladeLeseschrift() {
  if (typeof FontFace === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([[andika400, '400'], [andika700, '700']].map(async ([url, weight]) => {
      const schrift = new FontFace('Andika', `url(${url})`, { weight });
      await schrift.load();
      document.fonts.add(schrift);
    }));
  } catch (e) {
    console.warn('Leseschrift nicht geladen, nehme Verdana.', e);
  }
}
