// Lia so, wie sie angezogen ist (Issue #25), und ihr Haustier. Für Karte, Dungeon, Kiosk und Kleiderschrank.
import { INHALTE } from '../inhalte.js';
import { erzeugeFigur, setzeEbene } from '../figur.js';
import { figurMitAussehen, haustierVon } from '../aussehen.js';

export const HAUSTIER_TEXTUR = 'haustiere';

const angezogen = (aussehen) => figurMitAussehen(INHALTE.figur, aussehen, INHALTE.kiosk.artikel);

export function erzeugeLia(szene, x, y, aussehen) {
  return erzeugeFigur(szene, x, y, angezogen(aussehen));
}

// Hut und Oberteil neu setzen, z. B. nach dem Umziehen; flipX bleibt, wie es war
export function kleideLia(szene, lia, aussehen) {
  const figur = angezogen(aussehen);
  const gespiegelt = lia.list[0]?.flipX ?? false;
  for (const ebene of ['hut', 'oberteil']) setzeEbene(szene, lia, figur, ebene, figur.ebenen[ebene]);
  for (const teil of lia.list) teil.setFlipX(gespiegelt);
}

export function getragenesHaustier(aussehen) {
  return haustierVon(aussehen, INHALTE.kiosk.artikel);
}

export function haustierBild(szene, x, y, artikel) {
  return szene.add.image(x, y, HAUSTIER_TEXTUR, artikel.grafik.spalte);
}
