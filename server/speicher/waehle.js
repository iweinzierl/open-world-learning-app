// Welcher Speicher? Mit DATABASE_URL PostgreSQL (Issue #12), sonst eine JSON-Datei (Entwicklung).
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { dateiSpeicher } from './datei.js';
import { postgresSpeicher } from './postgres.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function speicherBeschreibung(umgebung = process.env) {
  return umgebung.DATABASE_URL ? 'PostgreSQL' : resolve(umgebung.BLUMENTAL_DATEN || join(REPO, 'daten/spielstand.json'));
}

export function speicherAusUmgebung({ protokoll = () => {}, umgebung = process.env } = {}) {
  return umgebung.DATABASE_URL
    ? postgresSpeicher(umgebung.DATABASE_URL, { protokoll })
    : dateiSpeicher(speicherBeschreibung(umgebung));
}
