// Eltern-Seite für den Spaß-Test (Issue #10): zeigt den Spielstand auf diesem Gerät.
// Seit #13 auch, wer angemeldet ist, mit Knopf zum Abmelden.
import { Spielstand, browserSpeicher, SPEICHER_SCHLUESSEL } from './spielstand/spielstand.js';
import { SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL, KONTO_SCHLUESSEL, ServerSpielstand, abmelden } from './spielstand/server.js';
import welt1 from '../content/welten/welt-1.json';
import { automatischAn, setzeAutomatisch } from './ui/vorlesen.js';
import { geraeuscheAn, musikAn, setzeGeraeusche, setzeMusik } from './ui/klang.js';
import { uebersicht, zelleText, levelSummen } from './spielstand/uebersicht.js';

const DUNGEON_NAMEN = Object.fromEntries(welt1.orte.filter((o) => o.lernbereich).map((o) => [o.lernbereich, o.name]));

const element = (tag, text, klasse) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
};

export function zusammenfassung(ergebnisse) {
  const aufgaben = ergebnisse.reduce((s, e) => s + (e.aufgaben || 0), 0);
  const ohneFehler = ergebnisse.reduce((s, e) => s + (e.ersterVersuch || 0), 0);
  const mitHinweis = ergebnisse.reduce((s, e) => s + (e.mitHinweis || 0), 0);
  return {
    level: ergebnisse.length,
    aufgaben,
    ohneFehlerProzent: aufgaben ? Math.round((100 * ohneFehler) / aufgaben) : 0,
    mitHinweis,
  };
}

// Mit Server (Issue #11) liegt hier eine Kopie des Stands vom Server, sonst der Stand nur dieses Geräts
const mitServer = () => localStorage.getItem(SERVER_SCHLUESSEL) !== null;

function angemeldetesKonto() {
  try {
    return JSON.parse(localStorage.getItem(KONTO_SCHLUESSEL) || 'null');
  } catch {
    return null;
  }
}

function zeigeKonto(meldung = '') {
  const konto = angemeldetesKonto();
  document.getElementById('konto').textContent = konto
    ? `Dieses Tablet ist angemeldet als ${konto.name}.`
    : 'Dieses Tablet ist nicht angemeldet.';
  document.getElementById('abmelden').hidden = !konto;
  document.getElementById('konto-meldung').textContent = meldung;
}

async function tabletAbmelden() {
  const knopf = document.getElementById('abmelden');
  knopf.disabled = true;
  try {
    // Erst alles senden, was noch wartet, damit keine Münzen verloren gehen
    const stand = new ServerSpielstand(browserSpeicher());
    await stand.sende();
    const offen = stand.warteschlange.length;
    if (offen > 0) {
      zeigeKonto(`Es warten noch ${offen} Ergebnisse auf den Server. Bitte WLAN prüfen und dann abmelden.`);
      return;
    }
    await abmelden({}, browserSpeicher());
    zeigeKonto('Abgemeldet. Beim nächsten Start fragt das Spiel wieder nach Name und Passwort.');
    zeige();
  } catch {
    zeigeKonto('Der Server antwortet gerade nicht. Bitte später noch einmal versuchen.');
  } finally {
    knopf.disabled = false;
  }
}

// Stand vom Server holen (Issue #22); null, wenn das Tablet nicht angemeldet ist oder der Server nicht antwortet
async function serverStand() {
  if (!mitServer() || !angemeldetesKonto()) return null;
  try {
    const [stand, verlauf] = await Promise.all(['/api/spielstand', '/api/verlauf?anzahl=30'].map(async (url) => {
      const antwort = await fetch(url, { credentials: 'same-origin' });
      if (!antwort.ok) throw new Error(url + ': ' + antwort.status);
      return antwort.json();
    }));
    return { muenzen: stand.muenzen, level: stand.level ?? [], verlauf: verlauf.verlauf ?? [] };
  } catch {
    return null;
  }
}

function wartende() {
  try {
    return JSON.parse(localStorage.getItem(WARTESCHLANGE_SCHLUESSEL) || '[]').length;
  } catch {
    return 0;
  }
}

function zeigeSummen(werte) {
  const summen = document.getElementById('summen');
  summen.replaceChildren();
  for (const [wert, text] of werte) {
    const kasten = element('div', undefined, 'summe');
    kasten.append(element('b', String(wert)), element('span', text));
    summen.append(kasten);
  }
}

// Tabelle Dungeon × Sterne mit dem besten Ergebnis je Stufe
function zeigeUebersicht(level) {
  const ziel = document.getElementById('uebersicht');
  ziel.replaceChildren();
  if (!level) return;
  const tabelle = element('table');
  const kopf = element('tr');
  for (const text of ['Ort', '★', '★★', '★★★']) kopf.append(element('th', text));
  tabelle.append(kopf);
  for (const zeile of uebersicht(level, Object.keys(DUNGEON_NAMEN))) {
    const tr = element('tr');
    tr.append(element('td', DUNGEON_NAMEN[zeile.dungeon]));
    for (const stufe of zeile.stufen) tr.append(element('td', zelleText(stufe), stufe ? 'geschafft' : undefined));
    tabelle.append(tr);
  }
  ziel.append(element('h2', 'Stand auf dem Server'), tabelle);
}

async function zeige() {
  const server = await serverStand();
  const stand = new Spielstand(browserSpeicher(), mitServer() ? SERVER_SCHLUESSEL : SPEICHER_SCHLUESSEL);
  const warten = wartende();
  document.getElementById('quelle').textContent = server
    ? 'Stand vom Server, gleich auf jedem Gerät.'
    : mitServer()
      ? 'Der Server antwortet gerade nicht: Münzen und Liste von diesem Gerät.'
      : 'Alles nur auf diesem Gerät gespeichert.';
  document.getElementById('wartend').textContent = warten
    ? `${warten} ${warten === 1 ? 'Ergebnis wartet' : 'Ergebnisse warten'} auf diesem Gerät noch auf den Server.`
    : '';

  const ergebnisse = server ? server.verlauf : [...stand.ergebnisse].reverse(); // neueste zuerst
  const z = zusammenfassung(ergebnisse);
  if (server) {
    const s = levelSummen(server.level);
    zeigeSummen([
      [server.muenzen, 'Münzen'],
      [s.gespielt, 'Level geschafft'],
      [`${s.stufen} von ${Object.keys(DUNGEON_NAMEN).length * 3}`, 'Stufen mit Stern'],
      [`${z.ohneFehlerProzent} %`, 'ohne Fehler (letzte 30 Level)'],
    ]);
  } else {
    zeigeSummen([
      [stand.muenzen, 'Münzen'],
      [z.level, 'Level geschafft'],
      [`${z.ohneFehlerProzent} %`, 'Aufgaben ohne Fehler'],
      [z.mitHinweis, 'Aufgaben mit Hinweis'],
    ]);
  }
  zeigeUebersicht(server?.level);

  const liste = document.getElementById('liste');
  liste.replaceChildren();
  if (server && ergebnisse.length) liste.append(element('h2', 'Die letzten Level'));
  if (ergebnisse.length === 0) {
    liste.append(element('p', 'Noch kein Level gespielt.', 'leer'));
    return;
  }
  const tabelle = element('table');
  const kopf = element('tr');
  for (const [text, zahl] of [['Wann', false], ['Ort', false], ['Sterne', false], ['Ohne Fehler', true], ['Mit Hinweis', true], ['Münzen', true]]) {
    kopf.append(element('th', text, zahl ? 'zahl' : undefined));
  }
  tabelle.append(kopf);
  const datum = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  for (const e of ergebnisse) {
    const zeile = element('tr');
    const zeit = e.zeit ? datum.format(new Date(e.zeit)) : '–';
    zeile.append(
      element('td', zeit),
      element('td', DUNGEON_NAMEN[e.dungeon] ?? String(e.dungeon ?? '–')),
      element('td', '★'.repeat(Math.max(0, Math.min(3, e.sterne | 0)))),
      element('td', `${e.ersterVersuch ?? 0} von ${e.aufgaben ?? 0}`, 'zahl'),
      element('td', String(e.mitHinweis ?? 0), 'zahl'),
      element('td', String(e.muenzen ?? 0), 'zahl'),
    );
    tabelle.append(zeile);
  }
  liste.append(tabelle);
}

if (typeof document !== 'undefined') {
  document.getElementById('zuruecksetzen').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm('Alle Münzen und Ergebnisse auf diesem Gerät löschen?')) return;
    // Löscht nur die Daten auf diesem Gerät; der Stand auf dem Server bleibt
    for (const schluessel of [SPEICHER_SCHLUESSEL, SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL]) localStorage.removeItem(schluessel);
    zeige();
  });
  document.getElementById('abmelden').addEventListener('click', tabletAbmelden);
  // Schalter fürs automatische Vorlesen (Issue #21), gilt nur für dieses Gerät
  const vorlesen = document.getElementById('automatisch-vorlesen');
  vorlesen.checked = automatischAn(localStorage);
  vorlesen.addEventListener('change', () => setzeAutomatisch(localStorage, vorlesen.checked));
  // Geräusche und Musik (Issue #29), ebenfalls nur für dieses Gerät
  const geraeusche = document.getElementById('geraeusche');
  geraeusche.checked = geraeuscheAn(localStorage);
  geraeusche.addEventListener('change', () => setzeGeraeusche(localStorage, geraeusche.checked));
  const musik = document.getElementById('musik');
  musik.checked = musikAn(localStorage);
  musik.addEventListener('change', () => setzeMusik(localStorage, musik.checked));
  zeigeKonto();
  zeige();
}
