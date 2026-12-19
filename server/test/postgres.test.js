// Nur für PostgreSQL (Issue #12): Migrationen, gleichzeitige Meldungen, Datenbank weg.
// Läuft nur mit BLUMENTAL_TEST_DATENBANK, sonst übersprungen.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { erzeugeServer } from '../app.js';
import { postgresSpeicher } from '../speicher/postgres.js';
import { migriere, MIGRATIONEN } from '../speicher/migration.js';
import { TEST_DATENBANK, leereDatenbank } from './speicher-arten.js';

const melde = (app, pfad, body) => app.inject({
  method: 'PUT', url: `/api/level/${pfad}`, payload: body, headers: { 'content-type': 'application/json' },
});

describe('PostgreSQL', { skip: !TEST_DATENBANK && 'BLUMENTAL_TEST_DATENBANK ist nicht gesetzt', concurrency: false }, () => {
  beforeEach(() => leereDatenbank());

  test('Migrationen laufen einmal, ein zweiter Start ändert nichts', async () => {
    const eins = await postgresSpeicher(TEST_DATENBANK);
    const { rows } = await eins.pool.query('SELECT name FROM schema_migration ORDER BY name');
    assert.deepEqual(rows.map((r) => r.name), ['001-start.sql']);
    assert.deepEqual(await migriere(eins.pool), [], 'nichts mehr zu tun');
    await eins.schliessen();
    // zwei Server starten gleichzeitig (z. B. zwei Pods): die Sperre hält sie auseinander
    const [a, b] = await Promise.all([postgresSpeicher(TEST_DATENBANK), postgresSpeicher(TEST_DATENBANK)]);
    await a.schliessen();
    await b.schliessen();
  });

  test('eine kaputte Migration wird ganz zurückgerollt', async () => {
    const ordner = await mkdtemp(join(tmpdir(), 'blumental-migration-'));
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    try {
      await copyFile(join(MIGRATIONEN, '001-start.sql'), join(ordner, '001-start.sql'));
      await writeFile(join(ordner, '002-kaputt.sql'), 'CREATE TABLE halb (id int); SELECT gibt_es_nicht();');
      await assert.rejects(migriere(speicher.pool, ordner), /002-kaputt.sql/);
      const { rows } = await speicher.pool.query("SELECT to_regclass('halb') AS t");
      assert.equal(rows[0].t, null, 'keine halbe Tabelle');
    } finally {
      await speicher.schliessen();
      await rm(ordner, { recursive: true, force: true });
    }
  });

  test('dieselbe Meldung gleichzeitig zehnmal: zählt genau einmal', async () => {
    const app = erzeugeServer({ speicher: await postgresSpeicher(TEST_DATENBANK), ohneLogin: true });
    try {
      const m = { id: 'gleichzeitig-1', aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 };
      const antworten = await Promise.all(Array.from({ length: 10 }, () => melde(app, 'welt-1/rechnen/3', m)));
      assert.ok(antworten.every((r) => r.statusCode === 200));
      assert.equal(antworten.filter((r) => !r.json().doppelt).length, 1);
      const stand = (await app.inject('/api/spielstand')).json();
      assert.equal(stand.muenzen, 8);
      assert.equal(stand.level[0].anzahlGespielt, 1);
    } finally {
      await app.close();
    }
  });

  test('verschiedene Meldungen gleichzeitig: keine geht verloren', async () => {
    const app = erzeugeServer({ speicher: await postgresSpeicher(TEST_DATENBANK), ohneLogin: true });
    try {
      const antworten = await Promise.all(Array.from({ length: 10 }, (_, i) => melde(app, 'welt-1/rechnen/1',
        { id: `parallel-${i}-abc`, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 })));
      assert.ok(antworten.every((r) => r.statusCode === 200), antworten.map((r) => r.body).join());
      assert.equal((await app.inject('/api/spielstand')).json().muenzen, 60);
    } finally {
      await app.close();
    }
  });

  test('Datenbank weg: gesund meldet 503, Meldungen werden nicht bestätigt', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher, ohneLogin: true });
    try {
      assert.equal((await app.inject('/api/ich')).statusCode, 200);
      // alle Verbindungen dieses Servers kappen und keine neuen erlauben: wie ein Ausfall
      await speicher.pool.end();
      const gesund = await app.inject('/api/gesund');
      assert.equal(gesund.statusCode, 503);
      const r = await melde(app, 'welt-1/rechnen/1', { id: 'ohne-db-123', aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 });
      assert.ok(r.statusCode >= 500, `Statt ${r.statusCode}: Das Spiel muss die Meldung behalten`);
    } finally {
      speicher.schliessen = async () => {}; // Pool ist schon zu
      await app.close();
    }
  });
});
