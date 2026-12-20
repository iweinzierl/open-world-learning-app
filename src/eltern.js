// Eltern-Seite (Issue #10, #13, #22, #30).
// Oben der Elternbereich: Anmeldung mit dem Eltern-Konto (eigenes Cookie), Fortschritt je Lernbereich.
// Unten "Dieses Gerät": wer auf dem Tablet angemeldet ist, Schalter, und ohne Server die Liste nur dieses Geräts.
import { Spielstand, browserSpeicher, SPEICHER_SCHLUESSEL } from './spielstand/spielstand.js';
import { SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL, KONTO_SCHLUESSEL, ServerSpielstand, abmelden } from './spielstand/server.js';
import welt1 from '../content/welten/welt-1.json';
import { automatischAn, setzeAutomatisch } from './ui/vorlesen.js';
import { geraeuscheAn, musikAn, setzeGeraeusche, setzeMusik } from './ui/klang.js';
import { uebersicht, zelleText, trendText, wannText, stufenSterne } from './spielstand/uebersicht.js';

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

// Liste der Level: neueste zuerst, wie GET /api/verlauf oder die Ergebnisse auf dem Gerät
function levelTabelle(ergebnisse) {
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
  return tabelle;
}

// ---------- Dieses Gerät ----------

async function zeige() {
  const stand = new Spielstand(browserSpeicher(), mitServer() ? SERVER_SCHLUESSEL : SPEICHER_SCHLUESSEL);
  const warten = wartende();
  document.getElementById('quelle').textContent = mitServer()
    ? 'Das Tablet speichert auf dem Server. Den Fortschritt siehst du oben mit dem Eltern-Konto.'
    : 'Ohne Server: Münzen und Level nur auf diesem Gerät.';
  document.getElementById('wartend').textContent = warten
    ? `${warten} ${warten === 1 ? 'Ergebnis wartet' : 'Ergebnisse warten'} auf diesem Gerät noch auf den Server.`
    : '';
  const liste = document.getElementById('liste');
  liste.replaceChildren();
  document.getElementById('summen').replaceChildren();
  // Mit Server zeigt der Elternbereich alles; die Liste hier gibt es für den Spaß-Test ohne Server (Issue #10)
  if (mitServer()) return;
  const ergebnisse = [...stand.ergebnisse].reverse(); // neueste zuerst
  const z = zusammenfassung(ergebnisse);
  zeigeSummen([
    [stand.muenzen, 'Münzen'],
    [z.level, 'Level geschafft'],
    [`${z.ohneFehlerProzent} %`, 'Aufgaben ohne Fehler'],
    [z.mitHinweis, 'Aufgaben mit Hinweis'],
  ]);
  if (ergebnisse.length === 0) {
    liste.append(element('p', 'Noch kein Level gespielt.', 'leer'));
    return;
  }
  liste.append(levelTabelle(ergebnisse));
}

// ---------- Elternbereich (Issue #30) ----------

const tagFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
const heute = () => tagFormat.format(new Date());
const FARBE = { lesen: '#c77d2e', schreiben: '#5b7fa8', rechnen: '#5e9a3a' };

async function api(url, optionen = {}) {
  const antwort = await fetch(url, { credentials: 'same-origin', ...optionen });
  const daten = await antwort.json().catch(() => ({}));
  return { status: antwort.status, daten };
}

async function zeigeEltern(meldung = '') {
  const anmelden = document.getElementById('eltern-anmelden');
  const bereich = document.getElementById('eltern-bereich');
  document.getElementById('eltern-meldung').textContent = meldung;
  let kinder;
  try {
    kinder = await api('/api/eltern/kinder');
  } catch {
    kinder = { status: 0 };
  }
  if (kinder.status === 401) {
    anmelden.hidden = false;
    bereich.hidden = true;
    return;
  }
  anmelden.hidden = true;
  if (kinder.status !== 200) {
    bereich.hidden = true;
    document.getElementById('eltern-meldung').textContent = 'Der Server antwortet gerade nicht. Bitte später noch einmal versuchen.';
    return;
  }
  bereich.hidden = false;
  document.getElementById('eltern-name').textContent = `Angemeldet als ${kinder.daten.ich.name}.`;
  const wahl = document.getElementById('kind');
  const liste = kinder.daten.kinder;
  wahl.replaceChildren(...liste.map((k) => { const o = element('option', k.name); o.value = String(k.id); return o; }));
  const gemerkt = localStorage.getItem('lernspiel-eltern-kind');
  if (liste.some((k) => String(k.id) === gemerkt)) wahl.value = gemerkt;
  document.getElementById('kind-wahl').hidden = liste.length < 2;
  if (liste.length === 0) {
    document.getElementById('fortschritt').replaceChildren(element('p',
      'Mit diesem Konto ist noch kein Kind verbunden. Auf dem Server: npm run konto -- verbinde <eltern> <kind>', 'leer'));
    return;
  }
  await zeigeFortschritt(Number(wahl.value));
}

async function zeigeFortschritt(kindId) {
  const ziel = document.getElementById('fortschritt');
  const { status, daten } = await api(`/api/eltern/kind/${kindId}/fortschritt`);
  if (status !== 200) {
    ziel.replaceChildren(element('p', 'Der Fortschritt lässt sich gerade nicht laden.', 'leer'));
    return;
  }
  const teile = [];
  teile.push(element('h2', `So kommt ${daten.kind.name} voran`));

  // Eine Karte je Lernbereich
  const karten = element('div', undefined, 'bereiche');
  for (const b of daten.bereiche) {
    const karte = element('div', undefined, 'bereich');
    karte.style.borderTopColor = FARBE[b.dungeon] ?? '#e2d3b5';
    karte.append(element('h3', DUNGEON_NAMEN[b.dungeon] ?? b.dungeon));
    karte.append(element('p', stufenSterne(b.geschafft), 'sterne'));
    karte.append(element('p', b.uebt ? `übt gerade: ${'★'.repeat(b.uebt)}` : 'alle Stufen geschafft', 'klein'));
    const zeilen = [
      ['Level gespielt', `${b.gespielt} (7 Tage: ${b.gespieltWoche})`],
      ['Letzte 10 Level', trendText(b)],
      ['Hinweise gebraucht', b.ohneFehlerLevel ? `${b.mitHinweis}× in den letzten ${b.ohneFehlerLevel} Level` : '–'],
      ['Zuletzt gespielt', wannText(b.zuletzt && tagFormat.format(new Date(b.zuletzt)), heute())],
    ];
    const dl = element('dl');
    for (const [t, w] of zeilen) dl.append(element('dt', t), element('dd', w));
    karte.append(dl);
    karten.append(karte);
  }
  teile.push(karten);

  // Balken der letzten 14 Tage, gestapelt nach Lernbereich
  teile.push(element('h2', 'Die letzten 14 Tage'));
  const hoechstens = Math.max(1, ...daten.tage.map((t) => daten.bereiche.reduce((s, b) => s + t[b.dungeon], 0)));
  const balken = element('div', undefined, 'tage');
  const wochentag = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' });
  for (const t of daten.tage) {
    const spalte = element('div', undefined, 'tag');
    const summe = daten.bereiche.reduce((s, b) => s + t[b.dungeon], 0);
    spalte.title = `${t.tag}: ${summe} Level`;
    const saeule = element('div', undefined, 'saeule');
    for (const b of daten.bereiche) {
      if (!t[b.dungeon]) continue;
      const stueck = element('div');
      stueck.style.height = `${(100 * t[b.dungeon]) / hoechstens}%`;
      stueck.style.background = FARBE[b.dungeon];
      saeule.append(stueck);
    }
    spalte.append(element('span', summe ? String(summe) : '', 'anzahl'), saeule, element('span', wochentag.format(new Date(t.tag)), 'wochentag'));
    balken.append(spalte);
  }
  const legende = element('p', undefined, 'legende');
  for (const b of daten.bereiche) {
    const punkt = element('span', '■ ');
    punkt.style.color = FARBE[b.dungeon];
    legende.append(punkt, `${DUNGEON_NAMEN[b.dungeon]}  `);
  }
  teile.push(balken, legende);

  // Bestes Ergebnis je Stufe und die letzten Level
  const tabelle = element('table');
  const kopf = element('tr');
  for (const text of ['Ort', '★', '★★', '★★★']) kopf.append(element('th', text));
  tabelle.append(kopf);
  for (const zeile of uebersicht(daten.level, Object.keys(DUNGEON_NAMEN))) {
    const tr = element('tr');
    tr.append(element('td', DUNGEON_NAMEN[zeile.dungeon]));
    for (const stufe of zeile.stufen) tr.append(element('td', zelleText(stufe), stufe ? 'geschafft' : undefined));
    tabelle.append(tr);
  }
  teile.push(element('h2', 'Bestes Ergebnis je Stufe'), tabelle);
  teile.push(element('h2', 'Die letzten Level'));
  teile.push(daten.verlauf.length ? levelTabelle(daten.verlauf) : element('p', 'Noch kein Level gespielt.', 'leer'));
  ziel.replaceChildren(...teile);
}

async function elternAnmelden(ereignis) {
  ereignis.preventDefault();
  const form = ereignis.target;
  const knopf = form.querySelector('button');
  knopf.disabled = true;
  try {
    const { status } = await api('/api/eltern/anmelden', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: form.name.value, passwort: form.passwort.value, geraet: 'Eltern-Seite' }),
    });
    form.passwort.value = '';
    if (status === 200) return zeigeEltern();
    zeigeEltern(status === 401 ? 'Name oder Passwort stimmt nicht, oder das ist kein Eltern-Konto.'
      : status === 429 ? 'Zu viele Versuche. Bitte eine Minute warten.'
        : 'Der Server antwortet gerade nicht.');
  } catch {
    zeigeEltern('Der Server antwortet gerade nicht.');
  } finally {
    knopf.disabled = false;
  }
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
  // Elternbereich (Issue #30)
  document.getElementById('eltern-anmelden').addEventListener('submit', elternAnmelden);
  document.getElementById('eltern-abmelden').addEventListener('click', async () => {
    await api('/api/eltern/abmelden', { method: 'POST' }).catch(() => {});
    zeigeEltern('Abgemeldet.');
  });
  document.getElementById('kind').addEventListener('change', (e) => {
    localStorage.setItem('lernspiel-eltern-kind', e.target.value);
    zeigeFortschritt(Number(e.target.value));
  });
  zeigeKonto();
  zeige();
  zeigeEltern();
}
