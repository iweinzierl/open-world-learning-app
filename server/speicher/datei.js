// Speicher in einer JSON-Datei (Issue #11, Konten und Sitzungen seit #13).
// Für die Entwicklung; im Betrieb PostgreSQL (server/speicher/postgres.js) mit derselben Schnittstelle:
//
//   kontoAnlegen(name, passwortHash, rolle)    -> { id, name, rolle }   (Fehler mit code 'doppelt')
//   kontoNachName(name)                        -> { id, name, rolle, passwortHash } | null
//   passwortSetzen(kontoId, passwortHash)
//   konten()                                   -> [{ id, name, rolle, erstelltAm, sitzungen }]
//   sitzungAnlegen(kontoId, tokenHash, ablauf, geraet)
//   sitzungFinden(tokenHash)                   -> { konto: { id, name, rolle }, ablauf, zuletztGenutzt } | null
//   sitzungVerlaengern(tokenHash, ablauf)
//   sitzungLoeschen(tokenHash) / sitzungenLoeschen(kontoId) -> Anzahl
//   spielstand(kontoId)                        -> { muenzen, level: [...] }
//   levelGeschafft(kontoId, meldung, m)        -> { muenzen, neu }  (neu=false, wenn die Meldung schon da war)
//   verlauf(kontoId, anzahl)                   -> die letzten Meldungen, neueste zuerst (Issue #22)
//   uebernahme(kontoId, muenzen, ergebnisse)   -> { muenzen, neu }  (neu=false, wenn schon übernommen)
//   kaufe(kontoId, artikel, preis)             -> { grund: 'gekauft'|'schon'|'zu-wenig', muenzen, inventar: [ids] } (Issue #23)
//                                                 Geschenke (Issue #82) kommen mit kaufe(kontoId, artikel, 0) ins Inventar
//   spielstand liefert dazu inventar: [ids]
//   setzeAussehen(kontoId, [ids])              -> { ok, angezogen: [ids] }  (ok=false, wenn etwas nicht gekauft ist; Issue #25)
//   spielstand liefert dazu angezogen: [ids]
//   verbinde(elternId, kindId)                 -> Eltern sehen den Fortschritt des Kindes (Issue #30)
//   kinderVon(elternId)                        -> [{ id, name }]
//
// Achtung: Der Server hält die Datei im Arbeitsspeicher. Konten per server/konto.js nur anlegen,
// während der Server nicht läuft, sonst überschreibt er sie beim nächsten Speichern.

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const MERKE_MELDUNGEN = 500; // so viele Meldungs-Ids je Konto merken, um Doppelte zu erkennen
const MERKE_VERLAUF = 100; // so viele Meldungen je Konto für die Eltern-Seite

function leer() {
  return { version: 2, konten: {}, sitzungen: {} };
}

export async function dateiSpeicher(pfad) {
  let daten = leer();
  try {
    daten = JSON.parse(await readFile(pfad, 'utf8'));
    if (!daten || typeof daten.konten !== 'object') daten = leer();
  } catch (fehler) {
    if (fehler.code !== 'ENOENT') throw new Error(`Spielstand-Datei ${pfad} ist nicht lesbar: ${fehler.message}`);
  }
  daten.sitzungen ??= {};
  daten.elternKind ??= []; // [[elternId, kindId], ...] (Issue #30)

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
    const k = daten.konten[schluessel] ??= {};
    k.muenzen ??= 0;
    k.level ??= {};
    k.meldungen ??= [];
    k.verlauf ??= [];
    k.inventar ??= [];
    return k;
  };
  const oeffentlich = (id, k) => ({ id: Number(id), name: k.name, rolle: k.rolle });
  const hex = (puffer) => Buffer.from(puffer).toString('hex');

  // Ein Ergebnis in die Bestenliste je Level eintragen
  const trageEin = (k, e) => {
    const schluessel = `${e.welt}/${e.dungeon}/${e.sterne}`;
    const alt = k.level[schluessel];
    k.level[schluessel] = {
      welt: e.welt,
      dungeon: e.dungeon,
      sterne: e.sterne,
      aufgaben: e.aufgaben,
      besteErsterVersuch: Math.max(alt?.besteErsterVersuch ?? 0, e.ersterVersuch),
      anzahlGespielt: (alt?.anzahlGespielt ?? 0) + 1,
      zuletzt: new Date().toISOString(),
    };
  };

  return {
    async kontoAnlegen(name, passwortHash, rolle) {
      if (await this.kontoNachName(name)) throw Object.assign(new Error(`Konto ${name} gibt es schon`), { code: 'doppelt' });
      const id = Math.max(0, ...Object.keys(daten.konten).map(Number)) + 1;
      const k = konto(id);
      Object.assign(k, { name, passwortHash, rolle, erstelltAm: new Date().toISOString() });
      await speichere();
      return oeffentlich(id, k);
    },

    async kontoNachName(name) {
      const gesucht = name.toLowerCase();
      const treffer = Object.entries(daten.konten).find(([, k]) => k.name?.toLowerCase() === gesucht);
      return treffer ? { ...oeffentlich(...treffer), passwortHash: treffer[1].passwortHash } : null;
    },

    async passwortSetzen(kontoId, passwortHash) {
      konto(kontoId).passwortHash = passwortHash;
      await speichere();
    },

    async verbinde(elternId, kindId) {
      if (!daten.elternKind.some(([e, k]) => e === elternId && k === kindId)) daten.elternKind.push([elternId, kindId]);
      await speichere();
    },

    async kinderVon(elternId) {
      return daten.elternKind
        .filter(([e]) => e === elternId)
        .map(([, k]) => ({ id: k, name: daten.konten[String(k)]?.name }))
        .filter((k) => k.name)
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    },

    async konten() {
      const jetzt = Date.now();
      return Object.entries(daten.konten).filter(([, k]) => k.name).map(([id, k]) => ({
        ...oeffentlich(id, k),
        erstelltAm: k.erstelltAm,
        sitzungen: Object.values(daten.sitzungen).filter((s) => s.kontoId === Number(id) && Date.parse(s.ablauf) > jetzt).length,
      }));
    },

    async sitzungAnlegen(kontoId, tokenHash, ablauf, geraet = null) {
      const jetzt = new Date().toISOString();
      daten.sitzungen[hex(tokenHash)] = { kontoId, erstelltAm: jetzt, zuletztGenutzt: jetzt, ablauf: ablauf.toISOString(), geraet };
      // Abgelaufene Sitzungen bei der Gelegenheit wegräumen
      for (const [h, s] of Object.entries(daten.sitzungen)) if (Date.parse(s.ablauf) <= Date.now()) delete daten.sitzungen[h];
      await speichere();
    },

    async sitzungFinden(tokenHash) {
      const s = daten.sitzungen[hex(tokenHash)];
      const k = s && daten.konten[String(s.kontoId)];
      if (!s || !k?.name || Date.parse(s.ablauf) <= Date.now()) return null;
      return { konto: oeffentlich(s.kontoId, k), ablauf: new Date(s.ablauf), zuletztGenutzt: new Date(s.zuletztGenutzt) };
    },

    async sitzungVerlaengern(tokenHash, ablauf) {
      const s = daten.sitzungen[hex(tokenHash)];
      if (!s) return;
      s.zuletztGenutzt = new Date().toISOString();
      s.ablauf = ablauf.toISOString();
      await speichere();
    },

    async sitzungLoeschen(tokenHash) {
      const da = delete daten.sitzungen[hex(tokenHash)];
      await speichere();
      return da ? 1 : 0;
    },

    async sitzungenLoeschen(kontoId) {
      let anzahl = 0;
      for (const [h, s] of Object.entries(daten.sitzungen)) {
        if (s.kontoId === kontoId) { delete daten.sitzungen[h]; anzahl++; }
      }
      await speichere();
      return anzahl;
    },

    async spielstand(kontoId) {
      const k = konto(kontoId);
      return {
        muenzen: k.muenzen,
        level: Object.values(k.level),
        inventar: k.inventar.map((i) => i.artikel),
        angezogen: k.inventar.filter((i) => i.angezogen).map((i) => i.artikel),
      };
    },

    async setzeAussehen(kontoId, ids) {
      const k = konto(kontoId);
      const angezogen = () => k.inventar.filter((i) => i.angezogen).map((i) => i.artikel);
      if (!ids.every((id) => k.inventar.some((i) => i.artikel === id))) return { ok: false, angezogen: angezogen() };
      for (const i of k.inventar) i.angezogen = ids.includes(i.artikel);
      await speichere();
      return { ok: true, angezogen: angezogen() };
    },

    async levelGeschafft(kontoId, meldung, muenzenNeu) {
      const k = konto(kontoId);
      if (k.meldungen.includes(meldung.id)) return { muenzen: k.muenzen, neu: false };
      trageEin(k, meldung);
      k.muenzen += muenzenNeu;
      k.meldungen.push(meldung.id);
      if (k.meldungen.length > MERKE_MELDUNGEN) k.meldungen.shift();
      const { welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis } = meldung;
      k.verlauf.unshift({ welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis, muenzen: muenzenNeu, zeit: new Date().toISOString() });
      k.verlauf.length = Math.min(k.verlauf.length, MERKE_VERLAUF);
      await speichere();
      return { muenzen: k.muenzen, neu: true };
    },

    async kaufe(kontoId, artikel, preis) {
      const k = konto(kontoId);
      const ids = () => k.inventar.map((i) => i.artikel);
      if (k.inventar.some((i) => i.artikel === artikel)) return { grund: 'schon', muenzen: k.muenzen, inventar: ids() };
      if (k.muenzen < preis) return { grund: 'zu-wenig', muenzen: k.muenzen, inventar: ids() };
      k.muenzen -= preis;
      k.inventar.push({ artikel, gekauftAm: new Date().toISOString(), angezogen: false });
      await speichere();
      return { grund: 'gekauft', muenzen: k.muenzen, inventar: ids() };
    },

    async verlauf(kontoId, anzahl) {
      return konto(kontoId).verlauf.slice(0, anzahl);
    },

    async uebernahme(kontoId, muenzen, ergebnisse) {
      const k = konto(kontoId);
      if (k.uebernommenAm) return { muenzen: k.muenzen, neu: false };
      for (const e of ergebnisse) trageEin(k, e);
      k.muenzen += muenzen;
      k.uebernommenAm = new Date().toISOString();
      await speichere();
      return { muenzen: k.muenzen, neu: true };
    },

    async gesund() {
      return true;
    },

    async schliessen() {
      await warteschlange;
    },
  };
}
