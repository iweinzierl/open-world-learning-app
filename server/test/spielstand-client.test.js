// Spielstand im Spiel gegen den echten Server (Issue #11): Warteschlange, WLAN weg, genau einmal zählen.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeServer } from '../app.js';
import { speicherArten } from './speicher-arten.js';
import { speicherImArbeitsspeicher, Spielstand } from '../../src/spielstand/spielstand.js';
import { ServerSpielstand, erzeugeSpielstand } from '../../src/spielstand/server.js';

const ergebnis = (sterne) => ({ welt: 'welt-1', dungeon: 'rechnen', sterne, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 });

// fetch-Ersatz, der an app.inject weiterreicht; mit netz.an = false gibt es einen Netzfehler
function netzZu(app) {
  const netz = { an: true, anfragen: 0 };
  netz.abrufen = async (url, optionen = {}) => {
    netz.anfragen++;
    if (!netz.an) throw new TypeError('Failed to fetch');
    const r = await app.inject({ method: optionen.method || 'GET', url, payload: optionen.body, headers: optionen.headers });
    return {
      ok: r.statusCode >= 200 && r.statusCode < 300,
      status: r.statusCode,
      headers: { get: (k) => r.headers[k.toLowerCase()] },
      json: async () => r.json(),
    };
  };
  return netz;
}

async function mitServer(art, arbeit, ohneLogin = true) {
  await art.vorbereiten();
  const app = erzeugeServer({ speicher: await art.neu(), ohneLogin });
  try {
    await arbeit(app);
  } finally {
    await app.close();
    await art.aufraeumen();
  }
}

for (const art of speicherArten()) {
  describe(`Speicher: ${art.name}`, { concurrency: false }, () => {
    test('mit Server: Level geht an den Server, Münzen kommen vom Server', async () => {
      await mitServer(art, async (app) => {
        const netz = netzZu(app);
        const stand = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netz.abrufen });
        assert.ok(stand instanceof ServerSpielstand);
        assert.equal(stand.konto.name, 'Test');
        stand.levelGeschafft(ergebnis(3));
        assert.equal(stand.muenzen, 8, 'sofort hochzählen');
        await stand.sende();
        assert.equal(stand.warteschlange.length, 0);
        assert.equal((await app.inject('/api/spielstand')).json().muenzen, 8);
      });
    });

    test('WLAN weg: Ergebnisse warten und kommen genau einmal an', async () => {
      await mitServer(art, async (app) => {
        const netz = netzZu(app);
        const speicher = speicherImArbeitsspeicher();
        const stand = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
        netz.an = false;
        stand.levelGeschafft(ergebnis(1));
        stand.levelGeschafft(ergebnis(2));
        assert.equal(await stand.sende(), false);
        assert.equal(stand.warteschlange.length, 2);
        assert.equal(stand.muenzen, 13);

        // Neustart des Spiels ohne Netz: Warteschlange und Münzen sind noch da
        const nachNeustart = new ServerSpielstand(speicher, { abrufen: netz.abrufen });
        assert.equal(nachNeustart.warteschlange.length, 2);
        assert.equal(nachNeustart.muenzen, 13);

        netz.an = true;
        assert.equal(await nachNeustart.sende(), true);
        assert.equal(await nachNeustart.sende(), true, 'nochmal senden schadet nicht');
        assert.equal((await app.inject('/api/spielstand')).json().muenzen, 13);
        await nachNeustart.laden();
        assert.equal(nachNeustart.muenzen, 13);
      });
    });

    test('Antwort geht verloren: erneutes Senden zählt nicht doppelt', async () => {
      await mitServer(art, async (app) => {
        const netz = netzZu(app);
        const stand = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netz.abrufen });
        // Der Server bekommt die Meldung, aber die Antwort kommt nicht beim Tablet an
        const echt = netz.abrufen;
        let einmal = true;
        netz.abrufen = async (url, o) => {
          const r = await echt(url, o);
          if (o?.method === 'PUT' && einmal) { einmal = false; throw new TypeError('Verbindung abgebrochen'); }
          return r;
        };
        stand.abrufen = netz.abrufen;
        stand.levelGeschafft(ergebnis(2));
        await stand.sende();
        assert.equal(stand.warteschlange.length, 1, 'Meldung bleibt liegen');
        await stand.sende();
        assert.equal(stand.warteschlange.length, 0);
        assert.equal((await app.inject('/api/spielstand')).json().muenzen, 7, 'nur einmal gezählt');
        assert.equal(stand.muenzen, 7);
      });
    });
  });
}

test('ohne Server oder ohne Anmeldung: Spielstand nur auf dem Gerät', async () => {
  const ohneNetz = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: async () => { throw new TypeError('kein Netz'); } });
  assert.ok(ohneNetz instanceof Spielstand && !ohneNetz.mitServer);
  const htmlStattApi = await erzeugeSpielstand(speicherImArbeitsspeicher(), {
    abrufen: async () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new Error('kein JSON'); } }),
  });
  assert.ok(!htmlStattApi.mitServer, 'Vorschau-Server liefert HTML statt API');
  await mitServer(speicherArten()[0], async (app) => {
    const stand = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app).abrufen });
    assert.ok(!stand.mitServer, '401 heißt: nur auf dem Gerät');
  }, false);
});
