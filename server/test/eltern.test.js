// Elternbereich (Issue #30): eigene Anmeldung, nur verbundene Kinder, Fortschritt je Lernbereich.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeServer } from '../app.js';
import { hashePasswort } from '../passwort.js';
import { fortschritt, tagVon } from '../fortschritt.js';
import { speicherArten, angemeldet } from './speicher-arten.js';

const DUNGEONS = ['lesen', 'schreiben', 'rechnen'];
let zaehler = 0;
const melde = (wer, pfad, ersterVersuch = 5, mitHinweis = 0) => wer.inject({
  method: 'PUT', url: `/api/level/welt-1/${pfad}`,
  payload: { id: `eltern-${zaehler++}`, aufgaben: 5, ersterVersuch, mitHinweis },
});

// Eltern-Cookie wie im Browser mitschicken
const elternAnmelden = async (app, name, passwort) => {
  const r = await app.inject({ method: 'POST', url: '/api/eltern/anmelden', payload: { name, passwort } });
  const keks = r.cookies.find((c) => c.name === 'eltern-sitzung');
  return { r, inject: (o) => app.inject({ ...(typeof o === 'string' ? { url: o } : o), cookies: keks ? { 'eltern-sitzung': keks.value } : {} }) };
};

for (const art of speicherArten()) {
  describe(`Elternbereich: ${art.name}`, { concurrency: false }, () => {
    test('Eltern melden sich eigen an, sehen nur verbundene Kinder, Kind-Konten kommen nicht hinein', async () => {
      await art.vorbereiten();
      const speicher = await art.neu();
      const app = erzeugeServer({ speicher });
      try {
        const lia = await angemeldet(app, speicher); // Kind "Lia", Tablet-Cookie
        const ben = await speicher.kontoAnlegen('Ben', await hashePasswort('geheim1'), 'kind');
        const mama = await speicher.kontoAnlegen('Mama', await hashePasswort('geheim2'), 'eltern');
        const ich = (await lia.inject('/api/ich')).json();
        await speicher.verbinde(mama.id, ich.id);
        await speicher.verbinde(mama.id, ich.id); // doppelt schadet nicht

        // Kind-Konto auf der Eltern-Seite: wie ein falsches Passwort
        assert.equal((await elternAnmelden(app, 'Lia', 'geheim1')).r.statusCode, 401);
        assert.equal((await elternAnmelden(app, 'Mama', 'falsch')).r.statusCode, 401);
        // Das Tablet-Cookie des Kindes zählt unter /api/eltern/ nicht
        assert.equal((await lia.inject('/api/eltern/kinder')).statusCode, 401);

        const eltern = await elternAnmelden(app, 'mama', 'geheim2');
        assert.equal(eltern.r.statusCode, 200, eltern.r.body);
        assert.equal(eltern.r.json().rolle, 'eltern');
        const kinder = (await eltern.inject('/api/eltern/kinder')).json();
        assert.deepEqual(kinder, { ich: { id: mama.id, name: 'Mama' }, kinder: [{ id: ich.id, name: 'Lia' }] });

        // Das Tablet bleibt als Lia angemeldet
        assert.equal((await lia.inject('/api/ich')).json().name, 'Lia');

        // Fortschritt: Lia spielt, Ben nicht verbunden
        await melde(lia, 'lesen/1', 5);
        await melde(lia, 'lesen/2', 3, 2);
        await melde(lia, 'rechnen/1', 4, 1);
        const f = await eltern.inject(`/api/eltern/kind/${ich.id}/fortschritt`);
        assert.equal(f.statusCode, 200, f.body);
        const daten = f.json();
        assert.equal(daten.kind.name, 'Lia');
        assert.equal(daten.muenzen, 6 + 7 + 6);
        const lesen = daten.bereiche.find((b) => b.dungeon === 'lesen');
        assert.deepEqual(lesen.geschafft, [1, 2]);
        assert.equal(lesen.uebt, 3);
        assert.equal(lesen.gespielt, 2);
        assert.equal(lesen.gespieltWoche, 2);
        assert.equal(lesen.ohneFehler, 80);
        assert.equal(lesen.mitHinweis, 2);
        const schreiben = daten.bereiche.find((b) => b.dungeon === 'schreiben');
        assert.equal(schreiben.gespielt, 0);
        assert.equal(schreiben.ohneFehler, null);
        assert.equal(schreiben.zuletzt, null);
        assert.equal(daten.tage.length, 14);
        assert.equal(daten.tage.at(-1).lesen, 2);
        assert.equal(daten.tage.at(-1).rechnen, 1);
        assert.equal(daten.verlauf.length, 3);

        assert.equal((await eltern.inject(`/api/eltern/kind/${ben.id}/fortschritt`)).statusCode, 403);
        assert.equal((await eltern.inject('/api/eltern/kind/abc/fortschritt')).statusCode, 400);

        // Abmelden der Eltern lässt das Tablet in Ruhe
        await eltern.inject({ method: 'POST', url: '/api/eltern/abmelden' });
        assert.equal((await eltern.inject('/api/eltern/kinder')).statusCode, 401);
        assert.equal((await lia.inject('/api/ich')).statusCode, 200);
      } finally {
        await app.close();
        await art.aufraeumen();
      }
    });
  });
}

test('Fortschritt: Trend aus den letzten 10 gegen die 10 davor, Stufen und Tage', () => {
  const jetzt = new Date('2026-12-20T18:00:00Z');
  const vor = (tage) => new Date(jetzt.getTime() - tage * 86400000).toISOString();
  // neueste zuerst: 10 gute Level, davor 10 schwächere
  const verlauf = [
    ...Array.from({ length: 10 }, (_, i) => ({ dungeon: 'rechnen', aufgaben: 5, ersterVersuch: 5, mitHinweis: 0, zeit: vor(i * 0.5) })),
    ...Array.from({ length: 10 }, (_, i) => ({ dungeon: 'rechnen', aufgaben: 5, ersterVersuch: 3, mitHinweis: 1, zeit: vor(8 + i) })),
  ];
  const level = [{ welt: 'welt-1', dungeon: 'rechnen', sterne: 1, anzahlGespielt: 15 }, { welt: 'welt-1', dungeon: 'rechnen', sterne: 3, anzahlGespielt: 5 }];
  const { bereiche, tage } = fortschritt(level, verlauf, { dungeons: DUNGEONS, jetzt });
  const r = bereiche.find((b) => b.dungeon === 'rechnen');
  assert.deepEqual(r.geschafft, [1, 3]);
  assert.equal(r.uebt, 2);
  assert.equal(r.gespielt, 20);
  assert.equal(r.ohneFehler, 100);
  assert.equal(r.vorher, 60);
  assert.equal(r.trend, 'hoch');
  assert.equal(r.mitHinweis, 0);
  assert.equal(r.gespieltWoche, 10);
  assert.equal(tage.length, 14);
  assert.equal(tage.at(-1).tag, '2026-12-20');
  assert.equal(tage.reduce((s, t) => s + t.rechnen, 0), 10 + 6, '10 in den letzten 5 Tagen, 6 der älteren liegen noch in 14 Tagen');
  // Zu wenig Level davor: kein Trend
  const kurz = fortschritt(level, verlauf.slice(0, 12), { dungeons: DUNGEONS, jetzt }).bereiche.find((b) => b.dungeon === 'rechnen');
  assert.equal(kurz.trend, null);
  // Alles geschafft: übt nichts mehr; deutsche Tagesgrenze
  const alle = fortschritt([1, 2, 3].map((s) => ({ dungeon: 'lesen', sterne: s })), [], { dungeons: DUNGEONS, jetzt });
  assert.equal(alle.bereiche[0].uebt, null);
  assert.equal(tagVon('2026-12-20T23:30:00Z'), '2026-12-21');
});
