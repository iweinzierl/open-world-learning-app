// Fastify-Server für Blumental (Issue #11): liefert das Spiel aus und stellt die API bereit.
// Siehe docs/technik/api.md.
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { muenzenFuer } from '../src/spielstand/muenzen.js';
import { WELTEN, aufgabenProLevel } from './regeln.js';

// Bis zum richtigen Login (#13): ein festes Testkonto, nur mit BLUMENTAL_OHNE_LOGIN=1
export const TESTKONTO = Object.freeze({ id: 1, name: 'Lia', rolle: 'kind' });

const fehler = (antwort, code, text, meldung) => antwort.code(code).send({ fehler: text, ...(meldung && { meldung }) });

export function erzeugeServer({ speicher, ohneLogin = false, spielOrdner = null, logger = false }) {
  const app = Fastify({
    logger,
    bodyLimit: 16 * 1024,
    // Unbekannte Felder ablehnen statt still entfernen
    ajv: { customOptions: { removeAdditional: false } },
  });

  // ---------- Anmeldung (vorläufig) ----------
  app.decorateRequest('konto', null);
  app.addHook('preHandler', async (anfrage, antwort) => {
    if (!anfrage.url.startsWith('/api/') || anfrage.url === '/api/gesund') return;
    if (!ohneLogin) return fehler(antwort, 401, 'anmeldung');
    anfrage.konto = TESTKONTO;
  });

  // ---------- Endpunkte ----------
  app.get('/api/gesund', async (anfrage, antwort) => {
    try {
      await speicher.gesund();
      return { ok: true };
    } catch {
      return antwort.code(503).send({ ok: false });
    }
  });

  app.get('/api/ich', async (anfrage) => anfrage.konto);

  app.get('/api/spielstand', async (anfrage) => {
    const stand = await speicher.spielstand(anfrage.konto.id);
    return { muenzen: stand.muenzen, level: stand.level, inventar: [] };
  });

  const zahl = { type: 'integer', minimum: 0, maximum: 100 };
  app.put('/api/level/:welt/:dungeon/:sterne', {
    schema: {
      params: {
        type: 'object',
        required: ['welt', 'dungeon', 'sterne'],
        properties: {
          welt: { type: 'string', maxLength: 40 },
          dungeon: { type: 'string', maxLength: 40 },
          sterne: { type: 'integer', minimum: 1, maximum: 3 },
        },
      },
      body: {
        type: 'object',
        required: ['id', 'aufgaben', 'ersterVersuch', 'mitHinweis'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 8, maxLength: 64, pattern: '^[A-Za-z0-9-]+$' },
          aufgaben: zahl,
          ersterVersuch: zahl,
          mitHinweis: zahl,
        },
      },
    },
  }, async (anfrage, antwort) => {
    const { welt, dungeon, sterne } = anfrage.params;
    const { id, aufgaben, ersterVersuch, mitHinweis } = anfrage.body;
    if (!WELTEN.has(welt)) return fehler(antwort, 400, 'ungueltig', `Unbekannte Welt: ${welt}`);
    if (!WELTEN.get(welt).has(dungeon)) return fehler(antwort, 400, 'ungueltig', `Unbekannter Dungeon: ${dungeon}`);
    if (aufgaben !== aufgabenProLevel(dungeon)) {
      return fehler(antwort, 400, 'ungueltig', `Ein Level hat ${aufgabenProLevel(dungeon)} Aufgaben, nicht ${aufgaben}`);
    }
    if (ersterVersuch + mitHinweis > aufgaben) {
      return fehler(antwort, 400, 'ungueltig', 'ersterVersuch und mitHinweis sind zusammen mehr als die Aufgaben');
    }
    // Die Münzen rechnet nur der Server, mit derselben Regel wie das Spiel
    const { summe } = muenzenFuer({ dungeon, sterne, aufgaben, ersterVersuch, mitHinweis });
    const ergebnis = await speicher.levelGeschafft(anfrage.konto.id, {
      id, welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis,
    }, summe);
    return { muenzenNeu: ergebnis.neu ? summe : 0, muenzen: ergebnis.muenzen, doppelt: !ergebnis.neu };
  });

  // Unbekannte API-Pfade: JSON statt der Spielseite
  app.setNotFoundHandler((anfrage, antwort) => {
    if (anfrage.url.startsWith('/api/')) return fehler(antwort, 404, 'unbekannt');
    return antwort.code(404).type('text/plain; charset=utf-8').send('Nicht gefunden');
  });

  // Fehler der Schema-Prüfung einheitlich als 400 { fehler: 'ungueltig' }
  app.setErrorHandler((err, anfrage, antwort) => {
    if (err.validation) return fehler(antwort, 400, 'ungueltig', err.message);
    if (err.statusCode && err.statusCode < 500) return fehler(antwort, err.statusCode, 'anfrage', err.message);
    anfrage.log.error(err);
    return fehler(antwort, 500, 'server');
  });

  // ---------- Spiel ausliefern ----------
  if (spielOrdner) {
    if (!existsSync(spielOrdner)) throw new Error(`Spiel-Ordner ${spielOrdner} fehlt. Erst "npm run build" ausführen.`);
    app.register(fastifyStatic, {
      root: spielOrdner,
      // index.html nie zwischenspeichern, damit ein neues Spiel sofort ankommt; Dateien mit Hash lange
      setHeaders: (antwort, pfad) => {
        antwort.header('Cache-Control', /[\\/]assets[\\/]/.test(pfad) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }

  app.addHook('onClose', async () => speicher.schliessen?.());
  return app;
}
