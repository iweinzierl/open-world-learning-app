// Bindet Inhalte und Grafiken aus content/ und assets/ ein. Vite baut sie mit in das Spiel.
import figur from '../content/figur.json';
import feedback from '../content/feedback.json';
import vorlesen from '../content/vorlesen.json';
import kiosk from '../content/kiosk.json';
import klang from '../content/klang.json';
import welt1 from '../content/welten/welt-1.json';
import karteWelt1 from '../content/welten/welt-1-karte.json';
import welt2 from '../content/welten/welt-2.json';
import karteWelt2 from '../content/welten/welt-2-karte.json';
import woerter from '../content/aufgaben/woerter.json';
import saetze from '../content/aufgaben/saetze.json';
import schreiben from '../content/aufgaben/schreiben.json';
import rechnen from '../content/aufgaben/rechnen.json';
import auftraege from '../content/aufgaben/auftraege.json';
import diktat from '../content/aufgaben/diktat.json';
import mauern from '../content/aufgaben/mauern.json';
import figurenBild from '../assets/grafik/kenney-roguelike-characters/roguelikeChar_transparent.png';
import weltBild from '../assets/grafik/kenney-roguelike-base/roguelikeSheet_transparent.png';
import haustiereBild from '../assets/grafik/eigene/haustiere.png';

export const INHALTE = {
  figur,
  feedback,
  vorlesen,
  kiosk,
  klang,
  welten: {
    'welt-1': { welt: welt1, karte: karteWelt1 },
    'welt-2': { welt: welt2, karte: karteWelt2 }, // Pilzwald (Issue #33)
  },
  aufgaben: { woerter, saetze, schreiben, rechnen, auftraege, diktat, mauern },
};

export const BILDER = {
  figuren: figurenBild,
  welt: weltBild,
  haustiere: haustiereBild, // selbst gezeichnet, tools/grafik/zeichne-haustiere.py (Issue #24)
};
