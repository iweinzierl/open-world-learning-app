// Speicher in PostgreSQL (Issue #12), gleiche Schnittstelle wie server/speicher/datei.js.
import pg from 'pg';
import { migriere } from './migration.js';

const TESTKONTO_NAME = 'Test';
const KEIN_LOGIN = '!kein-login'; // kein gültiger Argon2-Hash: mit diesem Konto kann sich niemand anmelden

export async function postgresSpeicher(url, { protokoll = () => {} } = {}) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 5000,
    application_name: 'blumental',
  });
  // Verlorene Verbindungen im Leerlauf nicht zum Absturz werden lassen
  pool.on('error', (fehler) => protokoll(`PostgreSQL: ${fehler.message}`));

  try {
    const neu = await migriere(pool);
    if (neu.length) protokoll(`Migrationen eingespielt: ${neu.join(', ')}`);
  } catch (fehler) {
    await pool.end();
    throw fehler;
  }

  // Mehrere Befehle in einer Transaktion
  async function inTransaktion(arbeit) {
    const v = await pool.connect();
    try {
      await v.query('BEGIN');
      const ergebnis = await arbeit(v);
      await v.query('COMMIT');
      return ergebnis;
    } catch (fehler) {
      await v.query('ROLLBACK').catch(() => {});
      throw fehler;
    } finally {
      v.release();
    }
  }

  return {
    pool,

    async testkonto() {
      const { rows } = await pool.query(
        `INSERT INTO konto (name, passwort_hash, rolle) VALUES ($1, $2, 'kind')
         ON CONFLICT ((lower(name))) DO UPDATE SET name = konto.name
         RETURNING id, name, rolle`,
        [TESTKONTO_NAME, KEIN_LOGIN],
      );
      return { id: Number(rows[0].id), name: rows[0].name, rolle: rows[0].rolle };
    },

    async spielstand(kontoId) {
      const [stand, level] = await Promise.all([
        pool.query('SELECT muenzen FROM spielstand WHERE konto_id = $1', [kontoId]),
        pool.query(
          `SELECT welt, dungeon, sterne, aufgaben, beste_erster_versuch, anzahl_gespielt, aktualisiert_am
           FROM level_ergebnis WHERE konto_id = $1 ORDER BY welt, dungeon, sterne`,
          [kontoId],
        ),
      ]);
      return {
        muenzen: stand.rows[0]?.muenzen ?? 0,
        level: level.rows.map((r) => ({
          welt: r.welt,
          dungeon: r.dungeon,
          sterne: r.sterne,
          aufgaben: r.aufgaben,
          besteErsterVersuch: r.beste_erster_versuch,
          anzahlGespielt: r.anzahl_gespielt,
          zuletzt: r.aktualisiert_am.toISOString(),
        })),
      };
    },

    async levelGeschafft(kontoId, m, muenzenNeu) {
      return inTransaktion(async (v) => {
        // 1. Meldung eintragen; gibt es die Id schon, ist sie doppelt
        const eingetragen = await v.query(
          `INSERT INTO level_meldung (konto_id, meldung_id, welt, dungeon, sterne, aufgaben, erster_versuch, mit_hinweis, muenzen)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT DO NOTHING RETURNING 1`,
          [kontoId, m.id, m.welt, m.dungeon, m.sterne, m.aufgaben, m.ersterVersuch, m.mitHinweis, muenzenNeu],
        );
        if (eingetragen.rowCount === 0) {
          const { rows } = await v.query('SELECT muenzen FROM spielstand WHERE konto_id = $1', [kontoId]);
          return { muenzen: rows[0]?.muenzen ?? 0, neu: false };
        }
        // 2. Bestes Ergebnis und Anzahl
        await v.query(
          `INSERT INTO level_ergebnis (konto_id, welt, dungeon, sterne, aufgaben, beste_erster_versuch)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (konto_id, welt, dungeon, sterne) DO UPDATE SET
             aufgaben = EXCLUDED.aufgaben,
             beste_erster_versuch = GREATEST(level_ergebnis.beste_erster_versuch, EXCLUDED.beste_erster_versuch),
             anzahl_gespielt = level_ergebnis.anzahl_gespielt + 1,
             aktualisiert_am = now()`,
          [kontoId, m.welt, m.dungeon, m.sterne, m.aufgaben, m.ersterVersuch],
        );
        // 3. Münzen
        const { rows } = await v.query(
          `INSERT INTO spielstand (konto_id, muenzen) VALUES ($1, $2)
           ON CONFLICT (konto_id) DO UPDATE SET muenzen = spielstand.muenzen + EXCLUDED.muenzen, aktualisiert_am = now()
           RETURNING muenzen`,
          [kontoId, muenzenNeu],
        );
        return { muenzen: rows[0].muenzen, neu: true };
      });
    },

    async gesund() {
      await pool.query('SELECT 1');
      return true;
    },

    async schliessen() {
      await pool.end();
    },
  };
}
