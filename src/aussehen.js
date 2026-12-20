// Was Lia trägt (Issue #25), ohne Phaser: je Art höchstens ein gekaufter Artikel.
//   aussehen = { hut: 'hut-lila' | null, oberteil: ... | null, haustier: 'katze' | null }

export const ARTEN = ['hut', 'oberteil', 'haustier'];

export function leeresAussehen() {
  return { hut: null, oberteil: null, haustier: null };
}

// Nur Ids, die sie gekauft hat; alles andere wird zu null
export function bereinigeAussehen(aussehen, inventar = []) {
  const sauber = leeresAussehen();
  if (!aussehen || typeof aussehen !== 'object') return sauber;
  for (const art of ARTEN) {
    const id = aussehen[art];
    if (typeof id === 'string' && inventar.includes(id)) sauber[art] = id;
  }
  return sauber;
}

const finde = (artikelListe, id, art) => artikelListe.find((a) => a.id === id && a.art === art) ?? null;

// Figur aus content/figur.json mit Hut und Oberteil aus dem Aussehen
export function figurMitAussehen(figur, aussehen, artikelListe) {
  const ebenen = { ...figur.ebenen };
  for (const art of ['hut', 'oberteil']) {
    const artikel = finde(artikelListe, aussehen?.[art], art);
    if (artikel) ebenen[art] = artikel.grafik;
  }
  return { ...figur, ebenen };
}

export function haustierVon(aussehen, artikelListe) {
  return finde(artikelListe, aussehen?.haustier, 'haustier');
}
