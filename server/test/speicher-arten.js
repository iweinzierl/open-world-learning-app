// Beide Speicher für die Tests (Issue #12): immer die Datei, PostgreSQL nur mit BLUMENTAL_TEST_DATENBANK.
// Achtung: Die Test-Datenbank wird vor jedem Test komplett geleert.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { dateiSpeicher } from '../speicher/datei.js';
import { postgresSpeicher } from '../speicher/postgres.js';
import { hashePasswort } from '../passwort.js';

export const TEST_DATENBANK = process.env.BLUMENTAL_TEST_DATENBANK || '';

export async function leereDatenbank(url = TEST_DATENBANK) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('SET client_min_messages = warning');
    await client.query('DROP SCHEMA public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }
}

// Jede Art: { name, neu() -> leerer Speicher, wieder() -> derselbe Speicher noch einmal geöffnet, aufraeumen() }
export function speicherArten() {
  const arten = [{
    name: 'Datei',
    async vorbereiten() {
      this.ordner = await mkdtemp(join(tmpdir(), 'blumental-'));
      this.datei = join(this.ordner, 'spielstand.json');
    },
    neu() { return dateiSpeicher(this.datei); },
    wieder() { return dateiSpeicher(this.datei); },
    async aufraeumen() { await rm(this.ordner, { recursive: true, force: true }); },
  }];
  if (TEST_DATENBANK) {
    arten.push({
      name: 'PostgreSQL',
      async vorbereiten() { await leereDatenbank(); },
      neu() { return postgresSpeicher(TEST_DATENBANK); },
      wieder() { return postgresSpeicher(TEST_DATENBANK); },
      async aufraeumen() {},
    });
  }
  return arten;
}

// Legt ein Konto an, meldet es an und gibt einen inject() zurück, der das Cookie mitschickt
export async function angemeldet(app, speicher, { name = 'Lia', passwort = 'geheim1', rolle = 'kind', token = null } = {}) {
  if (!token) {
    if (!(await speicher.kontoNachName(name))) await speicher.kontoAnlegen(name, await hashePasswort(passwort), rolle);
    const r = await app.inject({ method: 'POST', url: '/api/anmelden', payload: { name, passwort } });
    if (r.statusCode !== 200) throw new Error(`Anmelden: ${r.statusCode} ${r.body}`);
    token = r.cookies.find((c) => c.name === 'sitzung').value;
  }
  return {
    token,
    inject(o) {
      const optionen = typeof o === 'string' ? { url: o } : o;
      return app.inject({ ...optionen, headers: { ...optionen.headers, cookie: `sitzung=${token}` } });
    },
  };
}
