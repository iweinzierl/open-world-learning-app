// Fastify-Server für Blumental (Issue #11): liefert das Spiel aus und stellt die API bereit.
// Siehe docs/technik/api.md.
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import { existsSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { muenzenFuer } from '../src/spielstand/muenzen.js';
import { WELTEN, KIOSK, GESCHENKE, aufgabenProLevel } from './regeln.js';
import { pruefePasswort, PASSWORT_MAX } from './passwort.js';
import { fortschritt } from './fortschritt.js';

// Angemeldet bleiben (Issue #13): zufälliges Token im Cookie, in der Datenbank nur sein SHA-256-Hash
export const COOKIE = 'sitzung';
// Eltern melden sich auf der Eltern-Seite mit eigenem Cookie an (Issue #30): das Tablet bleibt als Kind angemeldet
export const ELTERN_COOKIE = 'eltern-sitzung';
const GUELTIG_MS = 365 * 24 * 60 * 60 * 1000; // 1 Jahr, bei Nutzung verlängert
const VERLAENGERN_NACH_MS = 24 * 60 * 60 * 1000; // höchstens einmal am Tag in die Datenbank schreiben
export const tokenHash = (token) => createHash('sha256').update(token).digest();
const OHNE_ANMELDUNG = new Set(['/api/gesund', '/api/anmelden', '/api/abmelden', '/api/eltern/anmelden', '/api/eltern/abmelden']);

const MAX_ERGEBNISSE = 200; // so viele Ergebnisse merkt sich das Spiel im Browser
const MAX_UEBERNAHME = 20000;

// Angezogene Artikel-Ids -> { hut, oberteil, haustier } (Issue #25)
function aussehenAus(ids = []) {
  const aussehen = { hut: null, oberteil: null, haustier: null };
  for (const id of ids) {
    const art = KIOSK.get(id)?.art;
    if (art in aussehen) aussehen[art] = id;
  }
  return aussehen;
}

const fehler = (antwort, code, text, meldung) => antwort.code(code).send({ fehler: text, ...(meldung && { meldung }) });

export function erzeugeServer({ speicher, spielOrdner = null, logger = false, hinterProxy = false, anmeldeVersuche = 10 }) {
  const app = Fastify({
    logger,
    // Hinter dem Ingress (#14): echte IP und https aus X-Forwarded-*, für Raten-Schutz und Secure-Cookie
    trustProxy: hinterProxy,
    bodyLimit: 16 * 1024,
    // Unbekannte Felder ablehnen statt still entfernen
    ajv: { customOptions: { removeAdditional: false } },
  });

  // ---------- Anmeldung ----------
  app.register(fastifyCookie);
  app.register(fastifyRateLimit, { global: false });

  const setzeCookie = (anfrage, antwort, token, ablauf, name = COOKIE) => antwort.setCookie(name, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: anfrage.protocol === 'https',
    path: '/',
    expires: ablauf,
  });

  app.decorateRequest('konto', null);
  app.addHook('preHandler', async (anfrage, antwort) => {
    const pfad = anfrage.url.split('?')[0];
    if (!pfad.startsWith('/api/') || OHNE_ANMELDUNG.has(pfad)) return;
    // Unter /api/eltern/ gilt nur die Eltern-Sitzung, und nur für Konten mit Rolle eltern
    const fuerEltern = pfad.startsWith('/api/eltern/');
    const name = fuerEltern ? ELTERN_COOKIE : COOKIE;
    const token = anfrage.cookies[name];
    const sitzung = token && await speicher.sitzungFinden(tokenHash(token));
    if (!sitzung || (fuerEltern && sitzung.konto.rolle !== 'eltern')) return fehler(antwort, 401, 'anmeldung');
    anfrage.konto = sitzung.konto;
    // Bei Nutzung verlängern, damit das Tablet angemeldet bleibt
    if (Date.now() - sitzung.zuletztGenutzt.getTime() > VERLAENGERN_NACH_MS) {
      const ablauf = new Date(Date.now() + GUELTIG_MS);
      await speicher.sitzungVerlaengern(tokenHash(token), ablauf);
      setzeCookie(anfrage, antwort, token, ablauf, name);
    }
  });

  // In einem eigenen Bereich, damit der Raten-Schutz schon geladen ist, wenn die Route entsteht
  app.register(async (bereich) => {
    const anmeldeSchema = {
      config: { rateLimit: { max: anmeldeVersuche, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          required: ['name', 'passwort'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 40 },
            passwort: { type: 'string', minLength: 1, maxLength: PASSWORT_MAX },
            geraet: { type: 'string', maxLength: 60 },
          },
        },
      },
    };
    const melde = (cookie, nurEltern) => async (anfrage, antwort) => {
      const { name, passwort, geraet = null } = anfrage.body;
      const konto = await speicher.kontoNachName(name.trim());
      // Falscher Name, falsches Passwort und (auf der Eltern-Seite) ein Kind-Konto sehen gleich aus
      const passt = await pruefePasswort(konto?.passwortHash, passwort);
      if (!passt || (nurEltern && konto.rolle !== 'eltern')) return fehler(antwort, 401, 'anmeldung');
      const token = randomBytes(32).toString('base64url');
      const ablauf = new Date(Date.now() + GUELTIG_MS);
      await speicher.sitzungAnlegen(konto.id, tokenHash(token), ablauf, geraet);
      setzeCookie(anfrage, antwort, token, ablauf, cookie);
      return { id: konto.id, name: konto.name, rolle: konto.rolle };
    };
    bereich.post('/api/anmelden', anmeldeSchema, melde(COOKIE, false));
    bereich.post('/api/eltern/anmelden', anmeldeSchema, melde(ELTERN_COOKIE, true));
  });

  for (const [pfad, cookie] of [['/api/abmelden', COOKIE], ['/api/eltern/abmelden', ELTERN_COOKIE]]) {
    app.post(pfad, async (anfrage, antwort) => {
      const token = anfrage.cookies[cookie];
      if (token) await speicher.sitzungLoeschen(tokenHash(token));
      antwort.clearCookie(cookie, { path: '/' });
      return { ok: true };
    });
  }

  // ---------- Eltern (Issue #30) ----------
  app.get('/api/eltern/kinder', async (anfrage) => ({
    ich: { id: anfrage.konto.id, name: anfrage.konto.name },
    kinder: await speicher.kinderVon(anfrage.konto.id),
  }));

  app.get('/api/eltern/kind/:id/fortschritt', {
    schema: { params: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 } } } },
  }, async (anfrage, antwort) => {
    const kind = (await speicher.kinderVon(anfrage.konto.id)).find((k) => k.id === anfrage.params.id);
    if (!kind) return fehler(antwort, 403, 'verboten', 'Dieses Kind ist nicht mit deinem Konto verbunden');
    const [stand, verlauf] = await Promise.all([speicher.spielstand(kind.id), speicher.verlauf(kind.id, 100)]);
    const dungeons = [...WELTEN.get('welt-1')];
    return {
      kind,
      muenzen: stand.muenzen,
      ...fortschritt(stand.level, verlauf, { dungeons }),
      level: stand.level,
      verlauf: verlauf.slice(0, 30),
    };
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
    return { muenzen: stand.muenzen, level: stand.level, inventar: stand.inventar, aussehen: aussehenAus(stand.angezogen) };
  });

  // Was Lia trägt (Issue #25): je Art ein gekaufter Artikel oder null
  const artikelOderNull = { type: ['string', 'null'], maxLength: 60 };
  app.put('/api/aussehen', {
    schema: {
      body: {
        type: 'object',
        required: ['hut', 'oberteil', 'haustier'],
        additionalProperties: false,
        properties: { hut: artikelOderNull, oberteil: artikelOderNull, haustier: artikelOderNull },
      },
    },
  }, async (anfrage, antwort) => {
    const ids = [];
    for (const art of ['hut', 'oberteil', 'haustier']) {
      const id = anfrage.body[art];
      if (id === null) continue;
      if (KIOSK.get(id)?.art !== art) return fehler(antwort, 400, 'ungueltig', `${id} ist kein Artikel der Art ${art}`);
      ids.push(id);
    }
    const ergebnis = await speicher.setzeAussehen(anfrage.konto.id, ids);
    if (!ergebnis.ok) {
      return antwort.code(409).send({ fehler: 'nicht-gekauft', meldung: 'Nur Gekauftes kann sie anziehen', aussehen: aussehenAus(ergebnis.angezogen) });
    }
    return { aussehen: aussehenAus(ergebnis.angezogen) };
  });

  // Die letzten geschafften Level, neueste zuerst (Eltern-Seite, Issue #22)
  app.get('/api/verlauf', {
    schema: { querystring: { type: 'object', properties: { anzahl: { type: 'integer', minimum: 1, maximum: 100, default: 30 } } } },
  }, async (anfrage) => ({ verlauf: await speicher.verlauf(anfrage.konto.id, anfrage.query.anzahl) }));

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

  // Münzen, die auf diesem Tablet ohne Server gesammelt wurden, einmal ins Konto übernehmen
  app.post('/api/uebernahme', {
    schema: {
      body: {
        type: 'object',
        required: ['muenzen', 'ergebnisse'],
        additionalProperties: false,
        properties: {
          muenzen: { type: 'integer', minimum: 0, maximum: MAX_UEBERNAHME },
          ergebnisse: {
            type: 'array',
            maxItems: MAX_ERGEBNISSE,
            items: {
              type: 'object',
              required: ['welt', 'dungeon', 'sterne', 'aufgaben', 'ersterVersuch', 'mitHinweis'],
              properties: {
                welt: { type: 'string', maxLength: 40 },
                dungeon: { type: 'string', maxLength: 40 },
                sterne: { type: 'integer', minimum: 1, maximum: 3 },
                aufgaben: zahl,
                ersterVersuch: zahl,
                mitHinweis: zahl,
              },
            },
          },
        },
      },
    },
  }, async (anfrage, antwort) => {
    const { muenzen } = anfrage.body;
    // Nur Ergebnisse, die es so geben kann; Unbekanntes wird übersprungen
    const ergebnisse = anfrage.body.ergebnisse
      .filter((e) => WELTEN.get(e.welt)?.has(e.dungeon) && e.aufgaben === aufgabenProLevel(e.dungeon)
        && e.ersterVersuch + e.mitHinweis <= e.aufgaben)
      .map(({ welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis }) => ({ welt, dungeon, sterne, aufgaben, ersterVersuch, mitHinweis }));
    // Die Münzen müssen zu den Ergebnissen passen. Das Spiel merkt sich nur die letzten 200, bei einer vollen Liste
    // kann es also mehr Münzen geben, dann gilt nur die feste Obergrenze.
    const moeglich = ergebnisse.reduce((s, e) => s + muenzenFuer(e).summe, 0);
    if (anfrage.body.ergebnisse.length < MAX_ERGEBNISSE && muenzen > moeglich) {
      return fehler(antwort, 400, 'ungueltig', `${muenzen} Münzen passen nicht zu den Ergebnissen (höchstens ${moeglich})`);
    }
    const ergebnis = await speicher.uebernahme(anfrage.konto.id, muenzen, ergebnisse);
    return { muenzenNeu: ergebnis.neu ? muenzen : 0, muenzen: ergebnis.muenzen, doppelt: !ergebnis.neu };
  });

  // Im Kiosk kaufen (Issue #23): Münzen reichen? Schon gekauft? Beides prüft der Speicher in einer Transaktion.
  app.post('/api/kauf', {
    schema: {
      body: {
        type: 'object',
        required: ['artikel'],
        additionalProperties: false,
        properties: { artikel: { type: 'string', maxLength: 60 } },
      },
    },
  }, async (anfrage, antwort) => {
    const artikel = KIOSK.get(anfrage.body.artikel);
    if (!artikel) return fehler(antwort, 400, 'ungueltig', `Unbekannter Artikel: ${anfrage.body.artikel}`);
    // Geschenk-Artikel (Issue #82) haben keinen Preis und kommen nur über /api/geschenk
    if (artikel.geschenk) return fehler(antwort, 400, 'ungueltig', `${artikel.name} gibt es nur als Geschenk`);
    const ergebnis = await speicher.kaufe(anfrage.konto.id, artikel.id, artikel.preis);
    if (ergebnis.grund === 'zu-wenig') {
      return antwort.code(409).send({ fehler: 'zu-wenig', meldung: `${artikel.name} kostet ${artikel.preis} Münzen`, muenzen: ergebnis.muenzen, inventar: ergebnis.inventar });
    }
    // Schon gekauft (z. B. zweimal getippt oder auf einem anderen Gerät): kein Fehler, es kostet nur nichts mehr
    return { gekauft: ergebnis.grund !== 'schon', muenzen: ergebnis.muenzen, inventar: ergebnis.inventar };
  });

  // Geschenk öffnen (Issue #82): je Konto einmal der Artikel aus winter.geschenk einer Welt, ohne Münzen.
  // Dafür reicht kaufe() mit Preis 0: Es prüft "schon im Inventar" in derselben Transaktion wie beim Kauf.
  app.post('/api/geschenk', {
    schema: {
      body: {
        type: 'object',
        required: ['geschenk'],
        additionalProperties: false,
        properties: { geschenk: { type: 'string', maxLength: 60 } },
      },
    },
  }, async (anfrage, antwort) => {
    const artikel = KIOSK.get(GESCHENKE.get(anfrage.body.geschenk));
    if (!artikel?.geschenk) return fehler(antwort, 400, 'ungueltig', `Unbekanntes Geschenk: ${anfrage.body.geschenk}`);
    const ergebnis = await speicher.kaufe(anfrage.konto.id, artikel.id, 0);
    return { geoeffnet: ergebnis.grund === 'gekauft', inventar: ergebnis.inventar };
  });

  // Unbekannte API-Pfade: JSON statt der Spielseite
  app.setNotFoundHandler((anfrage, antwort) => {
    if (anfrage.url.startsWith('/api/')) return fehler(antwort, 404, 'unbekannt');
    return antwort.code(404).type('text/plain; charset=utf-8').send('Nicht gefunden');
  });

  // Fehler der Schema-Prüfung einheitlich als 400 { fehler: 'ungueltig' }
  app.setErrorHandler((err, anfrage, antwort) => {
    if (err.validation) return fehler(antwort, 400, 'ungueltig', err.message);
    if (err.statusCode === 429) return fehler(antwort, 429, 'warten', 'Zu viele Versuche, bitte eine Minute warten');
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
