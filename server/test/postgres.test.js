// Nur für PostgreSQL (Issue #12): Migrationen, gleichzeitige Meldungen, Datenbank weg.
// Läuft nur mit BLUMENTAL_TEST_DATENBANK, sonst übersprungen.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { erzeugeServer } from '../app.js';
import { postgresSpeicher } from '../speicher/postgres.js';
import { migriere, MIGRATIONEN } from '../speicher/migration.js';
import { TEST_DATENBANK, leereDatenbank, angemeldet } from './speicher-arten.js';

const melde = (app, pfad, body) => app.inject({
  method: 'PUT', url: `/api/level/${pfad}`, payload: body, headers: { 'content-type': 'application/json' },
});

describe('PostgreSQL', { skip: !TEST_DATENBANK && 'BLUMENTAL_TEST_DATENBANK ist nicht gesetzt', concurrency: false }, () => {
  beforeEach(() => leereDatenbank());

  test('Migrationen laufen einmal, ein zweiter Start ändert nichts', async () => {
    const eins = await postgresSpeicher(TEST_DATENBANK);
    const { rows } = await eins.pool.query('SELECT name FROM schema_migration ORDER BY name');
    assert.deepEqual(rows.map((r) => r.name), ['001-start.sql', '002-login.sql']);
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
      for (const d of ['001-start.sql', '002-login.sql']) await copyFile(join(MIGRATIONEN, d), join(ordner, d));
      await writeFile(join(ordner, '003-kaputt.sql'), 'CREATE TABLE halb (id int); SELECT gibt_es_nicht();');
      await assert.rejects(migriere(speicher.pool, ordner), /003-kaputt.sql/);
      const { rows } = await speicher.pool.query("SELECT to_regclass('halb') AS t");
      assert.equal(rows[0].t, null, 'keine halbe Tabelle');
    } finally {
      await speicher.schliessen();
      await rm(ordner, { recursive: true, force: true });
    }
  });

  test('dieselbe Meldung gleichzeitig zehnmal: zählt genau einmal', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher });
    try {
      const lia = await angemeldet(app, speicher);
      const m = { id: 'gleichzeitig-1', aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 };
      const antworten = await Promise.all(Array.from({ length: 10 }, () => melde(lia, 'welt-1/rechnen/3', m)));
      assert.ok(antworten.every((r) => r.statusCode === 200));
      assert.equal(antworten.filter((r) => !r.json().doppelt).length, 1);
      const stand = (await lia.inject('/api/spielstand')).json();
      assert.equal(stand.muenzen, 8);
      assert.equal(stand.level[0].anzahlGespielt, 1);
    } finally {
      await app.close();
    }
  });

  test('Übernahme gleichzeitig von zwei Tablets: zählt einmal', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher });
    try {
      const lia = await angemeldet(app, speicher);
      const body = { muenzen: 8, ergebnisse: [{ welt: 'welt-1', dungeon: 'rechnen', sterne: 3, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 }] };
      const antworten = await Promise.all([1, 2, 3].map(() => lia.inject({ method: 'POST', url: '/api/uebernahme', payload: body })));
      assert.equal(antworten.filter((r) => r.json().doppelt === false).length, 1);
      assert.equal((await lia.inject('/api/spielstand')).json().muenzen, 8);
    } finally {
      await app.close();
    }
  });

  test('Kiosk: zwei Tablets kaufen gleichzeitig, die Münzen reichen nur für einen Kauf', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher });
    try {
      const lia = await angemeldet(app, speicher);
      for (const [i, sterne] of [1, 2, 3].entries()) {
        await melde(lia, `welt-1/rechnen/${sterne}`, { id: `kauf-vorher-${i}`, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 });
      }
      // 21 Münzen: Lila (20) oder Orange (15), aber nicht beides
      const antworten = await Promise.all(['hut-lila', 'hut-orange', 'hut-lila', 'hut-orange'].map((artikel) =>
        lia.inject({ method: 'POST', url: '/api/kauf', payload: { artikel } })));
      const gekauft = antworten.filter((r) => r.statusCode === 200 && r.json().gekauft);
      assert.equal(gekauft.length, 1, antworten.map((r) => r.body).join('\n'));
      const stand = (await lia.inject('/api/spielstand')).json();
      assert.equal(stand.inventar.length, 1);
      assert.equal(stand.muenzen, stand.inventar[0] === 'hut-lila' ? 1 : 6);
    } finally {
      await app.close();
    }
  });

  test('Migration 002 entfernt das alte Testkonto aus #12', async () => {
    const ordner = await mkdtemp(join(tmpdir(), 'blumental-migration-'));
    const pool = new pg.Pool({ connectionString: TEST_DATENBANK });
    try {
      // Stand nach #12: nur Migration 001 und das Testkonto
      await copyFile(join(MIGRATIONEN, '001-start.sql'), join(ordner, '001-start.sql'));
      await migriere(pool, ordner);
      await pool.query("INSERT INTO konto (name, passwort_hash, rolle) VALUES ('Test', '!kein-login', 'kind')");
      assert.deepEqual(await migriere(pool), ['002-login.sql']);
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM konto');
      assert.equal(rows[0].n, 0);
    } finally {
      await pool.end();
      await rm(ordner, { recursive: true, force: true });
    }
  });

  test('verschiedene Meldungen gleichzeitig: keine geht verloren', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher });
    try {
      const lia = await angemeldet(app, speicher);
      const antworten = await Promise.all(Array.from({ length: 10 }, (_, i) => melde(lia, 'welt-1/rechnen/1',
        { id: `parallel-${i}-abc`, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 })));
      assert.ok(antworten.every((r) => r.statusCode === 200), antworten.map((r) => r.body).join());
      assert.equal((await lia.inject('/api/spielstand')).json().muenzen, 60);
    } finally {
      await app.close();
    }
  });

  test('Datenbank weg: gesund meldet 503, Meldungen werden nicht bestätigt', async () => {
    const speicher = await postgresSpeicher(TEST_DATENBANK);
    const app = erzeugeServer({ speicher });
    try {
      const lia = await angemeldet(app, speicher);
      assert.equal((await lia.inject('/api/ich')).statusCode, 200);
      // alle Verbindungen dieses Servers kappen und keine neuen erlauben: wie ein Ausfall
      await speicher.pool.end();
      const gesund = await app.inject('/api/gesund');
      assert.equal(gesund.statusCode, 503);
      const r = await melde(lia, 'welt-1/rechnen/1', { id: 'ohne-db-123', aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 });
      assert.ok(r.statusCode >= 500, `Statt ${r.statusCode}: Das Spiel muss die Meldung behalten`);
      const anmelden = await app.inject({ method: 'POST', url: '/api/anmelden', payload: { name: 'Lia', passwort: 'geheim1' } });
      assert.equal(anmelden.statusCode, 500, 'Datenbank weg ist kein falsches Passwort');
    } finally {
      speicher.schliessen = async () => {}; // Pool ist schon zu
      await app.close();
    }
  });
});
