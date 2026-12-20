// Aufträge für die Pilz-Höhle im Pilzwald (Issue #34): "Lies und tu es". Ohne Phaser, läuft auch in Node.
//
//   erzeugeAuftrag(sterne, auftraege, zufall, schonGenutzt) -> Aufgabe mit art 'auftrag'
//   passt(ding, soll) -> gehört das Ding zum Auftrag?
//
// Eine Aufgabe:
//   { art: 'auftrag', text: 'Lege den roten Apfel in den Korb.', woerter: [{ text, wichtig }],
//     dinge: [{ art, farbe, bild }], ziele: [{ id, bild }], soll: { art, farbe, anzahl, ziel }, zaehlen }
// zaehlen: bei Anzahl-Aufträgen legt sie die Dinge ab und tippt dann auf "Fertig".
// Jeder Auftrag ist eindeutig: Bei "einfach" gibt es die Art nur einmal, bei "farbe" die Farbe der Art nur einmal.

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

const ARTIKEL = { m: 'den', w: 'die', s: 'das' };
// Eigenschaftswort nach dem bestimmten Artikel im Wenfall: den roten Apfel, die rote Nuss, das rote Blatt
const endung = (geschlecht) => (geschlecht === 'm' ? 'en' : 'e');

export function passt(ding, soll) {
  return ding.art === soll.art && (!soll.farbe || ding.farbe === soll.farbe);
}

// Die Wörter des Auftrags; wichtig sind die, auf die es ankommt (Hinweis nach dem 2. Fehler)
function satz(soll, vorlage, ziel, zahlen) {
  const woerter = [{ text: ziel.verb }];
  if (soll.anzahl > 1) {
    woerter.push({ text: zahlen[String(soll.anzahl)], wichtig: true }, { text: vorlage.mehrzahl, wichtig: true });
  } else {
    woerter.push({ text: ARTIKEL[vorlage.geschlecht] });
    if (soll.farbe) woerter.push({ text: soll.farbe + endung(vorlage.geschlecht), wichtig: true });
    woerter.push({ text: vorlage.einzahl, wichtig: true });
  }
  ziel.wohin.forEach((wort, i) => woerter.push({ text: wort, wichtig: i === ziel.wohin.length - 1 }));
  return woerter;
}

const nurDing = ({ art, farbe, bild }) => ({ art, farbe, bild });

function einAuftrag(sterne, daten, zufall) {
  const stufe = daten.stufen[String(sterne)];
  const art = waehle(stufe.arten, zufall);
  const arten = [...new Set(daten.dinge.map((d) => d.art))];
  const vonArt = (a) => daten.dinge.filter((d) => d.art === a);
  const zielId = waehle(stufe.ziele, zufall);
  const ziel = daten.ziele.find((z) => z.id === zielId);

  let soll;
  let vorlage;
  let gesucht; // Dinge der gesuchten Art, die in der Szene liegen
  if (art === 'farbe') {
    // Nur Arten mit mehreren Farben: dann muss sie wirklich auf die Farbe achten
    const a = waehle(arten.filter((x) => vonArt(x).length > 1), zufall);
    vorlage = waehle(vonArt(a), zufall);
    soll = { art: a, farbe: vorlage.farbe, anzahl: 1, ziel: zielId };
    gesucht = vonArt(a); // jede Farbe einmal
  } else if (art === 'anzahl') {
    const a = waehle(arten, zufall);
    vorlage = vonArt(a)[0];
    const anzahl = waehle(stufe.anzahl, zufall);
    soll = { art: a, farbe: null, anzahl, ziel: zielId };
    // Ein oder zwei mehr, als sie braucht: sie muss zählen
    const mehr = 1 + Math.floor(zufall() * 2);
    gesucht = Array.from({ length: anzahl + mehr }, () => waehle(vonArt(a), zufall));
  } else {
    const a = waehle(arten, zufall);
    vorlage = waehle(vonArt(a), zufall);
    soll = { art: a, farbe: null, anzahl: 1, ziel: zielId };
    gesucht = [vorlage];
  }
  const andere = mische(arten.filter((a) => a !== soll.art), zufall).slice(0, stufe.andere)
    .map((a) => waehle(vonArt(a), zufall));
  const dinge = mische([...gesucht, ...andere], zufall);
  const woerter = satz(soll, vorlage, ziel, daten.zahlen);
  return {
    dungeon: 'lesen', sterne, art: 'auftrag',
    text: woerter.map((w) => w.text).join(' '),
    woerter,
    dinge: dinge.map(nurDing),
    ziele: stufe.ziele.map((id) => {
      const z = daten.ziele.find((x) => x.id === id);
      return { id: z.id, bild: z.bild };
    }),
    soll,
    zaehlen: soll.anzahl > 1,
  };
}

export function erzeugeAuftrag(sterne, daten, zufall = Math.random, schonGenutzt = new Set()) {
  for (let versuch = 0; versuch < 50; versuch++) {
    const aufgabe = einAuftrag(sterne, daten, zufall);
    if (schonGenutzt.has(aufgabe.text)) continue;
    schonGenutzt.add(aufgabe.text);
    return aufgabe;
  }
  return einAuftrag(sterne, daten, zufall);
}

export function erzeugeAuftragsLevel(sterne, daten, zufall = Math.random) {
  const schonGenutzt = new Set();
  return Array.from({ length: daten.aufgaben_pro_level || 5 }, () => erzeugeAuftrag(sterne, daten, zufall, schonGenutzt));
}
