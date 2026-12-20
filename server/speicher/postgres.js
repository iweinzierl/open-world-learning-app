// Speicher in PostgreSQL (Issue #12), gleiche Schnittstelle wie server/speicher/datei.js.
import pg from 'pg';
import { migriere } from './migration.js';

const konto = (r) => ({ id: Number(r.id), name: r.name, rolle: r.rolle });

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

  // Ein Ergebnis in die Bestenliste je Level eintragen
  const trageEin = (v, kontoId, e) => v.query(
    `INSERT INTO level_ergebnis (konto_id, welt, dungeon, sterne, aufgaben, beste_erster_versuch)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (konto_id, welt, dungeon, sterne) DO UPDATE SET
       aufgaben = EXCLUDED.aufgaben,
       beste_erster_versuch = GREATEST(level_ergebnis.beste_erster_versuch, EXCLUDED.beste_erster_versuch),
       anzahl_gespielt = level_ergebnis.anzahl_gespielt + 1,
       aktualisiert_am = now()`,
    [kontoId, e.welt, e.dungeon, e.sterne, e.aufgaben, e.ersterVersuch],
  );

  return {
    pool,

    async kontoAnlegen(name, passwortHash, rolle) {
      try {
        const { rows } = await pool.query(
          'INSERT INTO konto (name, passwort_hash, rolle) VALUES ($1, $2, $3) RETURNING id, name, rolle',
          [name, passwortHash, rolle],
        );
        return konto(rows[0]);
      } catch (fehler) {
        if (fehler.code === '23505') throw Object.assign(new Error(`Konto ${name} gibt es schon`), { code: 'doppelt' });
        throw fehler;
      }
    },

    async kontoNachName(name) {
      const { rows } = await pool.query(
        'SELECT id, name, rolle, passwort_hash FROM konto WHERE lower(name) = lower($1)', [name]);
      return rows[0] ? { ...konto(rows[0]), passwortHash: rows[0].passwort_hash } : null;
    },

    async passwortSetzen(kontoId, passwortHash) {
      await pool.query('UPDATE konto SET passwort_hash = $2 WHERE id = $1', [kontoId, passwortHash]);
    },

    async konten() {
      const { rows } = await pool.query(
        `SELECT k.id, k.name, k.rolle, k.erstellt_am,
           (SELECT count(*) FROM sitzung s WHERE s.konto_id = k.id AND s.ablauf > now())::int AS sitzungen
         FROM konto k ORDER BY k.id`);
      return rows.map((r) => ({ ...konto(r), erstelltAm: r.erstellt_am.toISOString(), sitzungen: r.sitzungen }));
    },

    async sitzungAnlegen(kontoId, tokenHash, ablauf, geraet = null) {
      await pool.query(
        'INSERT INTO sitzung (token_hash, konto_id, ablauf, geraet) VALUES ($1, $2, $3, $4)',
        [tokenHash, kontoId, ablauf, geraet]);
      await pool.query('DELETE FROM sitzung WHERE ablauf <= now()'); // Abgelaufene wegräumen
    },

    async sitzungFinden(tokenHash) {
      const { rows } = await pool.query(
        `SELECT k.id, k.name, k.rolle, s.ablauf, s.zuletzt_genutzt
         FROM sitzung s JOIN konto k ON k.id = s.konto_id
         WHERE s.token_hash = $1 AND s.ablauf > now()`, [tokenHash]);
      const r = rows[0];
      return r ? { konto: konto(r), ablauf: r.ablauf, zuletztGenutzt: r.zuletzt_genutzt } : null;
    },

    async sitzungVerlaengern(tokenHash, ablauf) {
      await pool.query('UPDATE sitzung SET zuletzt_genutzt = now(), ablauf = $2 WHERE token_hash = $1', [tokenHash, ablauf]);
    },

    async sitzungLoeschen(tokenHash) {
      return (await pool.query('DELETE FROM sitzung WHERE token_hash = $1', [tokenHash])).rowCount;
    },

    async sitzungenLoeschen(kontoId) {
      return (await pool.query('DELETE FROM sitzung WHERE konto_id = $1', [kontoId])).rowCount;
    },

    async spielstand(kontoId) {
      const [stand, level, inventar] = await Promise.all([
        pool.query('SELECT muenzen FROM spielstand WHERE konto_id = $1', [kontoId]),
        pool.query(
          `SELECT welt, dungeon, sterne, aufgaben, beste_erster_versuch, anzahl_gespielt, aktualisiert_am
           FROM level_ergebnis WHERE konto_id = $1 ORDER BY welt, dungeon, sterne`,
          [kontoId],
        ),
        pool.query('SELECT artikel, angezogen FROM inventar WHERE konto_id = $1 ORDER BY gekauft_am, artikel', [kontoId]),
      ]);
      return {
        muenzen: stand.rows[0]?.muenzen ?? 0,
        inventar: inventar.rows.map((r) => r.artikel),
        angezogen: inventar.rows.filter((r) => r.angezogen).map((r) => r.artikel),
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
        await trageEin(v, kontoId, m);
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

    // Kaufen im Kiosk (Issue #23): Zeile im Spielstand sperren, damit zwei Tablets nicht gleichzeitig dieselben Münzen ausgeben
    async kaufe(kontoId, artikel, preis) {
      return inTransaktion(async (v) => {
        await v.query('INSERT INTO spielstand (konto_id) VALUES ($1) ON CONFLICT DO NOTHING', [kontoId]);
        const { rows } = await v.query('SELECT muenzen FROM spielstand WHERE konto_id = $1 FOR UPDATE', [kontoId]);
        let muenzen = rows[0].muenzen;
        const ids = async () => (await v.query(
          'SELECT artikel FROM inventar WHERE konto_id = $1 ORDER BY gekauft_am, artikel', [kontoId])).rows.map((r) => r.artikel);
        const schon = await v.query('SELECT 1 FROM inventar WHERE konto_id = $1 AND artikel = $2', [kontoId, artikel]);
        if (schon.rowCount) return { grund: 'schon', muenzen, inventar: await ids() };
        if (muenzen < preis) return { grund: 'zu-wenig', muenzen, inventar: await ids() };
        await v.query('INSERT INTO inventar (konto_id, artikel) VALUES ($1, $2)', [kontoId, artikel]);
        muenzen = (await v.query(
          `UPDATE spielstand SET muenzen = muenzen - $2, aktualisiert_am = now() WHERE konto_id = $1 RETURNING muenzen`,
          [kontoId, preis])).rows[0].muenzen;
        return { grund: 'gekauft', muenzen, inventar: await ids() };
      });
    },

    // Was Lia trägt (Issue #25): genau diese Artikel angezogen, alle anderen aus. Nur Gekauftes.
    async setzeAussehen(kontoId, ids) {
      return inTransaktion(async (v) => {
        const angezogen = async () => (await v.query(
          'SELECT artikel FROM inventar WHERE konto_id = $1 AND angezogen ORDER BY artikel', [kontoId])).rows.map((r) => r.artikel);
        const gekauft = await v.query('SELECT 1 FROM inventar WHERE konto_id = $1 AND artikel = ANY($2) FOR UPDATE', [kontoId, ids]);
        if (gekauft.rowCount !== ids.length) return { ok: false, angezogen: await angezogen() };
        await v.query('UPDATE inventar SET angezogen = (artikel = ANY($2)) WHERE konto_id = $1', [kontoId, ids]);
        return { ok: true, angezogen: await angezogen() };
      });
    },

    // Eltern sehen den Fortschritt ihrer Kinder (Issue #30; Tabelle eltern_kind gibt es seit Migration 001)
    async verbinde(elternId, kindId) {
      await pool.query('INSERT INTO eltern_kind (eltern_id, kind_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [elternId, kindId]);
    },

    async kinderVon(elternId) {
      const { rows } = await pool.query(
        `SELECT k.id, k.name FROM eltern_kind ek JOIN konto k ON k.id = ek.kind_id
         WHERE ek.eltern_id = $1 ORDER BY k.name`, [elternId]);
      return rows.map((r) => ({ id: Number(r.id), name: r.name }));
    },

    // Die letzten Meldungen, neueste zuerst (Eltern-Seite, Issue #22)
    async verlauf(kontoId, anzahl) {
      const { rows } = await pool.query(
        `SELECT welt, dungeon, sterne, aufgaben, erster_versuch, mit_hinweis, muenzen, gemeldet_am
         FROM level_meldung WHERE konto_id = $1 ORDER BY gemeldet_am DESC LIMIT $2`,
        [kontoId, anzahl],
      );
      return rows.map((r) => ({
        welt: r.welt,
        dungeon: r.dungeon,
        sterne: r.sterne,
        aufgaben: r.aufgaben,
        ersterVersuch: r.erster_versuch,
        mitHinweis: r.mit_hinweis,
        muenzen: r.muenzen,
        zeit: r.gemeldet_am.toISOString(),
      }));
    },

    async uebernahme(kontoId, muenzen, ergebnisse) {
      return inTransaktion(async (v) => {
        // Zeile sperren bzw. anlegen; wer zuerst kommt, übernimmt, jeder weitere Versuch ändert nichts
        await v.query('INSERT INTO spielstand (konto_id) VALUES ($1) ON CONFLICT DO NOTHING', [kontoId]);
        const { rows } = await v.query(
          'SELECT muenzen, uebernommen_am FROM spielstand WHERE konto_id = $1 FOR UPDATE', [kontoId]);
        if (rows[0].uebernommen_am) return { muenzen: rows[0].muenzen, neu: false };
        for (const e of ergebnisse) await trageEin(v, kontoId, e);
        const neu = await v.query(
          `UPDATE spielstand SET muenzen = muenzen + $2, uebernommen_am = now(), aktualisiert_am = now()
           WHERE konto_id = $1 RETURNING muenzen`, [kontoId, muenzen]);
        return { muenzen: neu.rows[0].muenzen, neu: true };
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
