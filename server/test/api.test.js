// Tests der API (Issue #11, #12) mit Fastifys inject(), ohne echten Port.
// Jeder Test läuft mit dem Datei-Speicher und, wenn BLUMENTAL_TEST_DATENBANK gesetzt ist, mit PostgreSQL.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { erzeugeServer } from '../app.js';
import { dateiSpeicher } from '../speicher/datei.js';
import { speicherArten } from './speicher-arten.js';

// Der Speicher, mit dem ein Test gerade läuft: außerhalb der describe-Blöcke die Datei
let art;
const [DATEI] = speicherArten();
beforeEach(() => { art = DATEI; });

async function mitServer(optionen, arbeit) {
  await art.vorbereiten();
  const app = erzeugeServer({ speicher: await art.neu(), ohneLogin: true, ...optionen });
  try {
    await arbeit(app);
  } finally {
    await app.close();
    await art.aufraeumen();
  }
}

let zaehler = 0;
const meldung = (extra = {}) => ({ id: `test-${Date.now()}-${zaehler++}`, aufgaben: 5, ersterVersuch: 4, mitHinweis: 1, ...extra });
const melde = (app, pfad, body) => app.inject({
  method: 'PUT', url: `/api/level/${pfad}`, payload: body, headers: { 'content-type': 'application/json' },
});

for (const a of speicherArten()) {
  describe(`Speicher: ${a.name}`, { concurrency: false }, () => {
    beforeEach(() => { art = a; });

    test('gesund antwortet immer, auch ohne Anmeldung', async () => {
      await mitServer({ ohneLogin: false }, async (app) => {
        const r = await app.inject('/api/gesund');
        assert.equal(r.statusCode, 200);
        assert.deepEqual(r.json(), { ok: true });
      });
    });

    test('ohne Testkonto gibt es 401', async () => {
      await mitServer({ ohneLogin: false }, async (app) => {
        for (const url of ['/api/ich', '/api/spielstand']) {
          const r = await app.inject(url);
          assert.equal(r.statusCode, 401, url);
          assert.equal(r.json().fehler, 'anmeldung');
        }
        assert.equal((await melde(app, 'welt-1/rechnen/1', meldung())).statusCode, 401);
      });
    });

    test('ich liefert das Testkonto', async () => {
      await mitServer({}, async (app) => {
        const ich = (await app.inject('/api/ich')).json();
        assert.equal(ich.name, 'Test');
        assert.equal(ich.rolle, 'kind');
        assert.ok(Number.isInteger(ich.id));
      });
    });

    test('Level melden: Münzen je Sternestufe, Spielstand zählt mit', async () => {
      await mitServer({}, async (app) => {
        let summe = 0;
        for (const [sterne, erwartet] of [[1, 6], [2, 7], [3, 8], [3, 8]]) {
          const r = await melde(app, `welt-1/rechnen/${sterne}`, meldung());
          assert.equal(r.statusCode, 200, r.body);
          summe += erwartet;
          assert.deepEqual(r.json(), { muenzenNeu: erwartet, muenzen: summe, doppelt: false });
        }
        const stand = (await app.inject('/api/spielstand')).json();
        assert.equal(stand.muenzen, 29);
        const drei = stand.level.find((l) => l.sterne === 3);
        assert.equal(drei.anzahlGespielt, 2);
        assert.equal(drei.besteErsterVersuch, 4);
        assert.deepEqual(stand.inventar, []);
      });
    });

    test('dieselbe Meldung zweimal zählt nur einmal', async () => {
      await mitServer({}, async (app) => {
        const m = meldung();
        assert.equal((await melde(app, 'welt-1/rechnen/2', m)).json().muenzen, 7);
        const zweit = (await melde(app, 'welt-1/rechnen/2', m)).json();
        assert.deepEqual(zweit, { muenzenNeu: 0, muenzen: 7, doppelt: true });
      });
    });

    test('ungültige Meldungen ergeben 400', async () => {
      await mitServer({}, async (app) => {
        const faelle = [
          ['welt-9/rechnen/1', meldung()],
          ['welt-1/kochen/1', meldung()],
          ['welt-1/rechnen/0', meldung()],
          ['welt-1/rechnen/4', meldung()],
          ['welt-1/rechnen/zwei', meldung()],
          ['welt-1/rechnen/1', meldung({ aufgaben: 6 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: 4, mitHinweis: 2 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: -1 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: 2.5 })],
          ['welt-1/rechnen/1', meldung({ muenzen: 1000 })],
          ['welt-1/rechnen/1', { aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 }],
          ['welt-1/rechnen/1', meldung({ id: 'x' })],
          ['welt-1/rechnen/1', 'kein json'],
        ];
        for (const [pfad, body] of faelle) {
          const r = await melde(app, pfad, body);
          assert.equal(r.statusCode, 400, `${pfad} ${JSON.stringify(body)} -> ${r.statusCode} ${r.body}`);
        }
        assert.equal((await app.inject('/api/spielstand')).json().muenzen, 0, 'nichts darf gezählt werden');
      });
    });

    test('Spielstand übersteht einen Neustart', async () => {
      await art.vorbereiten();
      try {
        const eins = erzeugeServer({ speicher: await art.neu(), ohneLogin: true });
        await melde(eins, 'welt-1/rechnen/3', meldung());
        await eins.close();
        const zwei = erzeugeServer({ speicher: await art.wieder(), ohneLogin: true });
        assert.equal((await zwei.inject('/api/spielstand')).json().muenzen, 8);
        await zwei.close();
      } finally {
        await art.aufraeumen();
      }
    });
  });
}

test('kaputte Spielstand-Datei bricht den Start ab statt Daten zu überschreiben', async () => {
  const ordner = await mkdtemp(join(tmpdir(), 'blumental-'));
  const datei = join(ordner, 'spielstand.json');
  try {
    await writeFile(datei, '{ kaputt');
    await assert.rejects(dateiSpeicher(datei), /nicht lesbar/);
  } finally {
    await rm(ordner, { recursive: true, force: true });
  }
});

test('unbekannte API-Pfade ergeben 404 als JSON', async () => {
  await mitServer({}, async (app) => {
    const r = await app.inject('/api/gibtsnicht');
    assert.equal(r.statusCode, 404);
    assert.equal(r.json().fehler, 'unbekannt');
  });
});

test('liefert das Spiel aus: index.html ohne Cache, Dateien mit Hash lange', async () => {
  const spiel = await mkdtemp(join(tmpdir(), 'blumental-spiel-'));
  try {
    await writeFile(join(spiel, 'index.html'), '<!DOCTYPE html><title>Blumental</title>');
    await mkdir(join(spiel, 'assets'));
    await writeFile(join(spiel, 'assets', 'spiel-abc123.js'), 'console.log(1)');
    await mitServer({ spielOrdner: spiel }, async (app) => {
      const start = await app.inject('/');
      assert.equal(start.statusCode, 200);
      assert.match(start.body, /Blumental/);
      assert.equal(start.headers['cache-control'], 'no-cache');
      const datei = await app.inject('/assets/spiel-abc123.js');
      assert.equal(datei.statusCode, 200);
      assert.match(datei.headers['cache-control'], /immutable/);
      assert.equal((await app.inject('/gibtsnicht.html')).statusCode, 404);
    });
  } finally {
    await rm(spiel, { recursive: true, force: true });
  }
});
