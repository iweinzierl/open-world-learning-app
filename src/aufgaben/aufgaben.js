// Erzeugt die Aufgaben für die Dungeons von Welt 1 aus den JSON-Dateien in content/aufgaben/.
// Läuft im Browser und in Node, ohne Abhängigkeiten. Spiel, Vorschau und Prüf-Script nutzen dieselbe Datei.
//
// daten = { woerter, saetze, schreiben, rechnen }  (Inhalt der vier JSON-Dateien)
// erzeugeLevel('lesen' | 'schreiben' | 'rechnen', sterne 1..3, daten, zufall?) -> Liste von Aufgaben
//
// Jede Aufgabe hat eine "art". Auswahl-Aufgaben haben "antworten" (3 Stück) und "richtig" (Index).
// Lese-Aufgaben bringen ihre Silben mit: "wort-bild" in "silben", "satz-bild" je Wort in "woerter".
// Kachel-Aufgaben haben "kacheln", "loesung" und "buchstaben" (die Lösung als Kacheln, erster Buchstabe groß).

const SELBSTLAUTE = new Set(['a', 'e', 'i', 'o', 'u', 'ä', 'ö', 'ü']);

function waehle(liste, zufall) {
  return liste[Math.floor(zufall() * liste.length)];
}

function mische(liste, zufall) {
  const kopie = liste.slice();
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

function zufallsZahl(min, max, zufall) {
  return min + Math.floor(zufall() * (max - min + 1));
}

// Richtige Antwort und falsche Antworten zu einer gemischten Auswahl verbinden
function auswahl(richtig, falsche, zufall) {
  const antworten = mische([richtig, ...falsche], zufall);
  return { antworten, richtig: antworten.indexOf(richtig) };
}

function falscheAus(kandidaten, richtig, anzahl, zufall) {
  const uebrig = mische([...new Set(kandidaten)].filter((k) => k !== richtig), zufall);
  if (uebrig.length < anzahl) throw new Error('Zu wenige falsche Antworten für ' + richtig);
  return uebrig.slice(0, anzahl);
}

function gleicheSchreibung(vorlage, buchstabe) {
  return vorlage === vorlage.toUpperCase() ? buchstabe.toUpperCase() : buchstabe.toLowerCase();
}

// ---------- Lesen ----------

function leseAufgabe(sterne, daten, zufall, schonGenutzt) {
  const n = daten.schreiben.antworten || 3;
  if (sterne === 3) {
    const kandidaten = daten.saetze.saetze.filter((s) => !schonGenutzt.has(s.satz));
    const s = waehle(kandidaten, zufall);
    schonGenutzt.add(s.satz);
    const falsche = falscheAus(daten.saetze.saetze.map((x) => x.bild), s.bild, n - 1, zufall);
    return {
      dungeon: 'lesen', sterne, art: 'satz-bild', text: s.satz, woerter: s.silben,
      ...auswahl(s.bild, falsche, zufall),
    };
  }
  const pool = daten.woerter.woerter.filter((w) => w.sterne === sterne);
  const w = waehle(pool.filter((x) => !schonGenutzt.has(x.wort)), zufall);
  schonGenutzt.add(w.wort);
  const falsche = falscheAus(pool.map((x) => x.bild), w.bild, n - 1, zufall);
  return {
    dungeon: 'lesen', sterne, art: 'wort-bild', text: w.wort, silben: w.silben,
    ...auswahl(w.bild, falsche, zufall),
  };
}

// ---------- Schreiben ----------

function lueckenStellen(wort, art) {
  const klein = wort.toLowerCase();
  const stellen = [];
  if (art === 'luecke-selbstlaut') {
    for (let i = 0; i < klein.length; i++) {
      const davor = SELBSTLAUTE.has(klein[i - 1]);
      const danach = SELBSTLAUTE.has(klein[i + 1]);
      if (SELBSTLAUTE.has(klein[i]) && !davor && !danach) stellen.push(i);
    }
  } else {
    stellen.push(0, wort.length - 1);
  }
  return stellen;
}

function schreibAufgabe(sterne, daten, zufall, schonGenutzt) {
  const regeln = daten.schreiben;
  const stufe = regeln.stufen[String(sterne)];
  const n = regeln.antworten || 3;
  let pool = daten.woerter.woerter.filter((w) => stufe.sterne_woerter.includes(w.sterne));

  if (stufe.art === 'kacheln') {
    pool = pool.filter((w) => w.wort.length >= stufe.laenge_min && w.wort.length <= stufe.laenge_max);
    const w = waehle(pool.filter((x) => !schonGenutzt.has(x.wort)), zufall);
    schonGenutzt.add(w.wort);
    const alle = [...regeln.selbstlaute, ...regeln.mitlaute];
    const extra = [];
    for (let i = 0; i < stufe.falsche_kacheln; i++) extra.push(waehle(alle, zufall));
    const buchstaben = w.wort.split('').map((b, i) => (i === 0 ? b : b.toLowerCase()));
    return {
      dungeon: 'schreiben', sterne, art: 'kacheln', bild: w.bild, loesung: w.wort, silben: w.silben, buchstaben,
      kacheln: mische([...buchstaben, ...extra], zufall),
    };
  }

  pool = pool.filter((w) => w.lautgetreu && lueckenStellen(w.wort, stufe.art).length > 0);
  const w = waehle(pool.filter((x) => !schonGenutzt.has(x.wort)), zufall);
  schonGenutzt.add(w.wort);
  const stelle = waehle(lueckenStellen(w.wort, stufe.art), zufall);
  const richtig = w.wort[stelle];
  const istSelbstlaut = SELBSTLAUTE.has(richtig.toLowerCase());
  const vorrat = (istSelbstlaut ? regeln.selbstlaute : regeln.mitlaute).map((b) => gleicheSchreibung(richtig, b));
  const falsche = falscheAus(vorrat, richtig, n - 1, zufall);
  return {
    dungeon: 'schreiben', sterne, art: 'luecke', bild: w.bild, wort: w.wort, silben: w.silben, stelle,
    anzeige: w.wort.slice(0, stelle) + '_' + w.wort.slice(stelle + 1),
    ...auswahl(richtig, falsche, zufall),
  };
}

// ---------- Rechnen ----------

export function hatZehneruebergang(a, b, op) {
  return op === '+' ? (a % 10) + b > 10 : a % 10 < b;
}

function rechenAufgabe(sterne, daten, zufall, schonGenutzt) {
  const regeln = daten.rechnen;
  const stufe = regeln.stufen[String(sterne)];
  const n = regeln.antworten || 3;
  const zr = stufe.zahlenraum;
  const bMax = stufe.zweiter_hoechstens || (zr === 10 ? 10 : 9);
  for (let versuch = 0; versuch < 10000; versuch++) {
    const op = waehle(stufe.rechenarten, zufall);
    const a = zufallsZahl(stufe.erster_mindestens, zr, zufall);
    const b = zufallsZahl(1, bMax, zufall);
    const ergebnis = op === '+' ? a + b : a - b;
    if (ergebnis < 0 || ergebnis > zr) continue;
    if (stufe.zehneruebergang !== null && hatZehneruebergang(a, b, op) !== stufe.zehneruebergang) continue;
    const text = `${a} ${op === '-' ? '−' : '+'} ${b}`;
    if (schonGenutzt.has(text)) continue;
    schonGenutzt.add(text);
    // Falsche Antworten nah an der richtigen, dazu das Ergebnis der anderen Rechenart
    const anders = op === '+' ? a - b : a + b;
    const kandidaten = [ergebnis + 1, ergebnis - 1, ergebnis + 2, ergebnis - 2, anders]
      .filter((z) => z >= 0 && z <= 20);
    const falsche = falscheAus(kandidaten, ergebnis, n - 1, zufall);
    return { dungeon: 'rechnen', sterne, art: 'rechnen', text, a, b, op, ergebnis, ...auswahl(ergebnis, falsche, zufall) };
  }
  throw new Error('Keine passende Rechenaufgabe für ' + sterne + ' Sterne gefunden');
}

// ---------- Level ----------

const ERZEUGER = { lesen: leseAufgabe, schreiben: schreibAufgabe, rechnen: rechenAufgabe };
const ANZAHL_QUELLE = { lesen: 'schreiben', schreiben: 'schreiben', rechnen: 'rechnen' };

export function erzeugeLevel(dungeon, sterne, daten, zufall = Math.random) {
  const erzeuger = ERZEUGER[dungeon];
  if (!erzeuger) throw new Error('Unbekannter Dungeon: ' + dungeon);
  const anzahl = daten[ANZAHL_QUELLE[dungeon]].aufgaben_pro_level || 5;
  const schonGenutzt = new Set();
  const level = [];
  for (let i = 0; i < anzahl; i++) level.push(erzeuger(sterne, daten, zufall, schonGenutzt));
  return level;
}

export const DUNGEONS = ['lesen', 'schreiben', 'rechnen'];
