// Fortschritt je Lernbereich für die Eltern (Issue #30), ohne Datenbank (Tests in Node).
//
//   fortschritt(level, verlauf, { dungeons, jetzt, tage }) -> { bereiche: [...], tage: [...] }
//
// level:   Bestenliste wie in GET /api/spielstand ([{ welt, dungeon, sterne, anzahlGespielt, ... }])
// verlauf: die letzten Meldungen, neueste zuerst ([{ dungeon, aufgaben, ersterVersuch, mitHinweis, zeit }])

export const ZEITZONE = 'Europe/Berlin';
const TAG_MS = 24 * 60 * 60 * 1000;
const FENSTER = 10; // so viele Level zählen für "ohne Fehler" und den Trend
const TREND_SCHWELLE = 5; // Prozentpunkte, ab denen der Pfeil hoch oder runter zeigt

// 'YYYY-MM-DD' in deutscher Zeit
const tagFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: ZEITZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export const tagVon = (zeit) => tagFormat.format(new Date(zeit));

function ohneFehler(meldungen) {
  const aufgaben = meldungen.reduce((s, m) => s + (m.aufgaben || 0), 0);
  if (!aufgaben) return null;
  return Math.round((100 * meldungen.reduce((s, m) => s + (m.ersterVersuch || 0), 0)) / aufgaben);
}

export function fortschritt(level, verlauf, { dungeons, jetzt = new Date(), tage = 14, welt = 'welt-1' } = {}) {
  const bereiche = dungeons.map((dungeon) => {
    const stufen = level.filter((l) => (l.welt ?? 'welt-1') === welt && l.dungeon === dungeon).map((l) => l.sterne);
    const geschafft = [1, 2, 3].filter((s) => stufen.includes(s));
    // Sie übt die leichteste Stufe, die noch fehlt; alle drei geschafft: null
    const uebt = [1, 2, 3].find((s) => !geschafft.includes(s)) ?? null;
    const gespielt = level.filter((l) => l.dungeon === dungeon).reduce((s, l) => s + (l.anzahlGespielt ?? 1), 0);
    const eigene = verlauf.filter((m) => m.dungeon === dungeon);
    const letzte = eigene.slice(0, FENSTER);
    const davor = eigene.slice(FENSTER, 2 * FENSTER);
    const jetztProzent = ohneFehler(letzte);
    const vorherProzent = davor.length >= 3 ? ohneFehler(davor) : null;
    let trend = null;
    if (jetztProzent !== null && vorherProzent !== null) {
      const d = jetztProzent - vorherProzent;
      trend = d >= TREND_SCHWELLE ? 'hoch' : d <= -TREND_SCHWELLE ? 'runter' : 'gleich';
    }
    return {
      dungeon,
      geschafft,
      uebt,
      gespielt,
      gespieltWoche: eigene.filter((m) => jetzt - new Date(m.zeit) < 7 * TAG_MS).length,
      ohneFehler: jetztProzent,
      ohneFehlerLevel: letzte.length,
      vorher: vorherProzent,
      trend,
      mitHinweis: letzte.reduce((s, m) => s + (m.mitHinweis || 0), 0),
      zuletzt: eigene[0]?.zeit ?? null,
    };
  });

  // Level je Tag der letzten `tage` Tage, ältester zuerst
  const tagListe = [];
  for (let i = tage - 1; i >= 0; i--) {
    const tag = tagVon(new Date(jetzt.getTime() - i * TAG_MS));
    if (!tagListe.some((t) => t.tag === tag)) tagListe.push({ tag, ...Object.fromEntries(dungeons.map((d) => [d, 0])) });
  }
  for (const m of verlauf) {
    const eintrag = tagListe.find((t) => t.tag === tagVon(m.zeit));
    if (eintrag && m.dungeon in eintrag) eintrag[m.dungeon] += 1;
  }
  return { bereiche, tage: tagListe };
}
