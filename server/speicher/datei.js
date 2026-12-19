// Speicher in einer JSON-Datei (Issue #11). In #12 kommt PostgreSQL mit derselben Schnittstelle.
//
//   spielstand(kontoId)                  -> { muenzen, level: [...] }
//   levelGeschafft(kontoId, meldung, m)  -> { muenzen, neu }  (neu=false, wenn die Meldung schon da war)

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const MERKE_MELDUNGEN = 500; // so viele Meldungs-Ids je Konto merken, um Doppelte zu erkennen

function leer() {
  return { version: 1, konten: {} };
}

export async function dateiSpeicher(pfad) {
  let daten = leer();
  try {
    daten = JSON.parse(await readFile(pfad, 'utf8'));
    if (!daten || typeof daten.konten !== 'object') daten = leer();
  } catch (fehler) {
    if (fehler.code !== 'ENOENT') throw new Error(`Spielstand-Datei ${pfad} ist nicht lesbar: ${fehler.message}`);
  }

  // Schreiben nacheinander und über eine Zwischendatei, damit die Datei nie halb geschrieben ist
  let warteschlange = Promise.resolve();
  const speichere = () => {
    warteschlange = warteschlange.then(async () => {
      await mkdir(dirname(pfad), { recursive: true });
      const zwischen = `${pfad}.neu`;
      await writeFile(zwischen, JSON.stringify(daten, null, 1));
      await rename(zwischen, pfad);
    });
    return warteschlange;
  };

  const konto = (id) => {
    const schluessel = String(id);
    daten.konten[schluessel] ??= { muenzen: 0, level: {}, meldungen: [] };
    return daten.konten[schluessel];
  };

  return {
    async spielstand(kontoId) {
      const k = konto(kontoId);
      return { muenzen: k.muenzen, level: Object.values(k.level) };
    },

    async levelGeschafft(kontoId, meldung, muenzenNeu) {
      const k = konto(kontoId);
      if (k.meldungen.includes(meldung.id)) return { muenzen: k.muenzen, neu: false };
      const schluessel = `${meldung.welt}/${meldung.dungeon}/${meldung.sterne}`;
      const alt = k.level[schluessel];
      k.level[schluessel] = {
        welt: meldung.welt,
        dungeon: meldung.dungeon,
        sterne: meldung.sterne,
        aufgaben: meldung.aufgaben,
        besteErsterVersuch: Math.max(alt?.besteErsterVersuch ?? 0, meldung.ersterVersuch),
        anzahlGespielt: (alt?.anzahlGespielt ?? 0) + 1,
        zuletzt: new Date().toISOString(),
      };
      k.muenzen += muenzenNeu;
      k.meldungen.push(meldung.id);
      if (k.meldungen.length > MERKE_MELDUNGEN) k.meldungen.shift();
      await speichere();
      return { muenzen: k.muenzen, neu: true };
    },

    async testkonto() {
      return { id: 1, name: 'Test', rolle: 'kind' };
    },

    async gesund() {
      return true;
    },

    async schliessen() {
      await warteschlange;
    },
  };
}
