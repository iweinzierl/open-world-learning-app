// Tore zwischen den Welten (Issue #32, #33), ohne Phaser.
//
//   torStand(spielstand, 'welt-1', tor, welten) -> { sterne, gesamt, noetig, fehlen, genug, bereit, offen }
//   startWelt({ suche, gespeichert, spielstand, welten }) -> 'welt-1' | 'welt-2' | ...
//
// welten ist INHALTE.welten: { 'welt-1': { welt }, 'welt-2': { welt } }.
// Ein Tor mit sterneProzent öffnet sich, wenn so viele Sterne der eigenen Welt geschafft sind
// und die Zielwelt bereit ist (bereit: false, solange dort noch gebaut wird).
// Ein Tor ohne sterneProzent (z. B. zurück nach Blumental) ist immer offen.
import { geschaffteSterne } from './sterne.js';

export const WELT_SCHLUESSEL = 'lernspiel-welt'; // in welcher Welt sie zuletzt war (nur dieses Gerät)
export const GEFEIERT_SCHLUESSEL = 'lernspiel-tor-gefeiert'; // Tore, deren Öffnen schon gefeiert wurde

// Dungeons einer Welt, in denen man Sterne holen kann
export function sternDungeons(welt) {
  return (welt?.orte ?? []).filter((o) => o.art === 'dungeon' && o.lernbereich && !o.baustelle).map((o) => o.lernbereich);
}

export function sterneInWelt(spielstand, weltId, welt) {
  return sternDungeons(welt).reduce((summe, d) => summe + geschaffteSterne(spielstand, weltId, d).size, 0);
}

export function torStand(spielstand, weltId, tor, welten) {
  const ziel = welten?.[tor?.ziel]?.welt;
  const bereit = Boolean(ziel) && ziel.bereit !== false;
  if (!tor?.sterneProzent) {
    return { sterne: 0, gesamt: 0, noetig: 0, fehlen: 0, genug: true, bereit, offen: bereit };
  }
  const welt = welten?.[weltId]?.welt;
  const gesamt = 3 * sternDungeons(welt).length;
  const noetig = Math.ceil((gesamt * tor.sterneProzent) / 100);
  const sterne = sterneInWelt(spielstand, weltId, welt);
  const genug = sterne >= noetig;
  return { sterne, gesamt, noetig, fehlen: Math.max(0, noetig - sterne), genug, bereit, offen: genug && bereit };
}

// Kann sie die Welt von Blumental aus über ein offenes Tor erreichen?
export function erreichbar(spielstand, weltId, welten, start = 'welt-1') {
  if (weltId === start) return true;
  const tore = (welten?.[start]?.welt?.orte ?? []).filter((o) => o.art === 'tor' && o.ziel === weltId);
  return tore.some((tor) => torStand(spielstand, start, tor, welten).offen);
}

// Mit ?welt=2 beginnt das Spiel im Pilzwald (zum Ausprobieren). Sonst in der Welt, in der sie zuletzt war,
// aber nur, wenn das Tor dorthin offen ist; sonst in Blumental.
export function startWelt({ suche = '', gespeichert = null, spielstand = null, welten = {} } = {}) {
  const nummer = new URLSearchParams(suche ?? '').get('welt');
  if (nummer && welten[`welt-${nummer}`]) return `welt-${nummer}`;
  if (gespeichert && welten[gespeichert] && erreichbar(spielstand, gespeichert, welten)) return gespeichert;
  return 'welt-1';
}

// Text auf dem Schild am geschlossenen Tor; Kinder lesen ihn, also kurz und ohne X und Y
export function torSchild(stand, zielWelt) {
  if (stand.offen) return null;
  if (!stand.genug) return `Noch ${stand.fehlen} ${stand.fehlen === 1 ? 'Stern' : 'Sterne'}, dann geht das Tor auf.`;
  return zielWelt?.baustelleText ?? 'Dort wird noch gebaut.';
}

function liesListe(speicher, schluessel) {
  try {
    const liste = JSON.parse(speicher?.getItem(schluessel) ?? '[]');
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

export function schonGefeiert(speicher, torId) {
  return liesListe(speicher, GEFEIERT_SCHLUESSEL).includes(torId);
}

export function merkeGefeiert(speicher, torId) {
  const liste = liesListe(speicher, GEFEIERT_SCHLUESSEL);
  if (liste.includes(torId)) return;
  try {
    speicher?.setItem(GEFEIERT_SCHLUESSEL, JSON.stringify([...liste, torId]));
  } catch { /* privater Modus: dann wird eben noch einmal gefeiert */ }
}
