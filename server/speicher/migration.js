// Spielt die SQL-Dateien aus server/migrationen/ ein, die noch fehlen (Issue #12).
// Jede Datei in einer eigenen Transaktion; eine Sperre verhindert, dass zwei Pods gleichzeitig migrieren.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const MIGRATIONEN = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrationen');
const SPERRE = 4711_2026; // beliebige, feste Zahl für pg_advisory_lock

export async function migriere(pool, ordner = MIGRATIONEN) {
  const dateien = (await readdir(ordner)).filter((d) => /^\d{3}-.+\.sql$/.test(d)).sort();
  const verbindung = await pool.connect();
  const eingespielt = [];
  try {
    await verbindung.query('SELECT pg_advisory_lock($1)', [SPERRE]);
    await verbindung.query(`CREATE TABLE IF NOT EXISTS schema_migration (
      name text PRIMARY KEY, eingespielt_am timestamptz NOT NULL DEFAULT now())`);
    const { rows } = await verbindung.query('SELECT name FROM schema_migration');
    const fertig = new Set(rows.map((r) => r.name));
    for (const datei of dateien) {
      if (fertig.has(datei)) continue;
      const sql = await readFile(join(ordner, datei), 'utf8');
      try {
        await verbindung.query('BEGIN');
        await verbindung.query(sql);
        await verbindung.query('INSERT INTO schema_migration (name) VALUES ($1)', [datei]);
        await verbindung.query('COMMIT');
        eingespielt.push(datei);
      } catch (fehler) {
        await verbindung.query('ROLLBACK');
        throw new Error(`Migration ${datei} fehlgeschlagen: ${fehler.message}`);
      }
    }
  } finally {
    await verbindung.query('SELECT pg_advisory_unlock($1)', [SPERRE]).catch(() => {});
    verbindung.release();
  }
  return eingespielt;
}
