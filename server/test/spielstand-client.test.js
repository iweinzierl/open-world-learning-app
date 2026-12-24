// Spielstand im Spiel gegen den echten Server (Issue #11, #13): Anmeldung, Warteschlange, WLAN weg, genau einmal zählen.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { erzeugeServer } from '../app.js';
import { speicherArten, angemeldet } from './speicher-arten.js';
import { hashePasswort } from '../passwort.js';
import { speicherImArbeitsspeicher, Spielstand, SPEICHER_SCHLUESSEL } from '../../src/spielstand/spielstand.js';
import {
  ServerSpielstand, erzeugeSpielstand, abmelden, KONTO_SCHLUESSEL, SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL, UEBERNOMMEN_SCHLUESSEL,
} from '../../src/spielstand/server.js';

const ergebnis = (sterne) => ({ welt: 'welt-1', dungeon: 'rechnen', sterne, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 });

// fetch-Ersatz, der an app.inject weiterreicht, mit Cookie wie im Browser; mit netz.an = false gibt es einen Netzfehler
function netzZu(app, token = null) {
  const netz = { an: true, anfragen: 0, token };
  netz.abrufen = async (url, optionen = {}) => {
    netz.anfragen++;
    if (!netz.an) throw new TypeError('Failed to fetch');
    const headers = { ...optionen.headers, ...(netz.token && { cookie: `sitzung=${netz.token}` }) };
    const r = await app.inject({ method: optionen.method || 'GET', url, payload: optionen.body, headers });
    const keks = r.cookies.find((c) => c.name === 'sitzung');
    if (keks) netz.token = keks.value || null;
    return {
      ok: r.statusCode >= 200 && r.statusCode < 300,
      status: r.statusCode,
      headers: { get: (k) => r.headers[k.toLowerCase()] },
      json: async () => r.json(),
    };
  };
  return netz;
}

// arbeit(app, token, speicher): token gehört zu einem angemeldeten Konto "Lia" (ohne anmelden: null)
async function mitServer(art, arbeit, anmelden = true) {
  await art.vorbereiten();
  const speicher = await art.neu();
  const app = erzeugeServer({ speicher });
  try {
    const token = anmelden ? (await angemeldet(app, speicher)).token : null;
    await arbeit(app, token, speicher);
  } finally {
    await app.close();
    await art.aufraeumen();
  }
}

const standAufServer = async (app, token) => (await app.inject({ url: '/api/spielstand', headers: { cookie: `sitzung=${token}` } })).json();

// Anmeldeseite ohne Browser: probiert die Passwörter der Reihe nach
const tippt = (name, ...passwoerter) => {
  const versuche = [];
  const anmeldung = async (versuche_) => {
    for (const p of passwoerter) {
      const r = await versuche_(name, p, 'Test-Tablet');
      versuche.push(r);
      if (r.ok) return r.konto;
    }
    throw new Error('nicht angemeldet');
  };
  return { anmeldung, versuche };
};

for (const art of speicherArten()) {
  describe(`Speicher: ${art.name}`, { concurrency: false }, () => {
    test('mit Server: Level geht an den Server, Münzen kommen vom Server', async () => {
      await mitServer(art, async (app, token) => {
        const netz = netzZu(app, token);
        const stand = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netz.abrufen });
        assert.ok(stand instanceof ServerSpielstand);
        assert.equal(stand.konto.name, 'Lia');
        stand.levelGeschafft(ergebnis(3));
        assert.equal(stand.muenzen, 8, 'sofort hochzählen');
        await stand.sende();
        assert.equal(stand.warteschlange.length, 0);
        assert.equal((await standAufServer(app, token)).muenzen, 8);
      });
    });

    test('WLAN weg: Ergebnisse warten und kommen genau einmal an', async () => {
      await mitServer(art, async (app, token) => {
        const netz = netzZu(app, token);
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
        assert.equal((await standAufServer(app, token)).muenzen, 13);
        await nachNeustart.laden();
        assert.equal(nachNeustart.muenzen, 13);
      });
    });

    test('Antwort geht verloren: erneutes Senden zählt nicht doppelt', async () => {
      await mitServer(art, async (app, token) => {
        const netz = netzZu(app, token);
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
        assert.equal((await standAufServer(app, token)).muenzen, 7, 'nur einmal gezählt');
        assert.equal(stand.muenzen, 7);
      });
    });

    test('Anmeldeseite: erst falsch, dann richtig; danach gemerkt', async () => {
      await mitServer(art, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const netz = netzZu(app);
        const geraet = speicherImArbeitsspeicher();
        const { anmeldung, versuche } = tippt('Lia', 'falsch', 'geheim1');
        const stand = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen, anmeldung });
        assert.deepEqual(versuche.map((v) => v.ok ? 'ok' : v.grund), ['falsch', 'ok']);
        assert.ok(stand.mitServer);
        assert.equal(stand.konto.name, 'Lia');
        assert.equal(JSON.parse(geraet.lesen(KONTO_SCHLUESSEL)).name, 'Lia');
        // Nächster Start: angemeldet, keine Anmeldeseite
        const nochmal = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen, anmeldung: () => assert.fail('Anmeldeseite') });
        assert.equal(nochmal.konto.name, 'Lia');
      }, false);
    });

    test('erstes Anmelden: Münzen aus dem Browser ziehen einmal ins Konto um', async () => {
      await mitServer(art, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const geraet = speicherImArbeitsspeicher();
        const vorher = new Spielstand(geraet); // so hat sie bisher ohne Server gespielt
        vorher.levelGeschafft({ dungeon: 'rechnen', sterne: 3, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 }); // alt, ohne welt
        vorher.levelGeschafft(ergebnis(1));
        assert.equal(vorher.muenzen, 14);
        const netz = netzZu(app);
        const stand = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen, anmeldung: tippt('lia', 'geheim1').anmeldung });
        assert.equal(stand.muenzen, 14, 'dieselbe Zahl wie vorher');
        assert.equal(geraet.lesen(SPEICHER_SCHLUESSEL), null);
        assert.ok(geraet.lesen(UEBERNOMMEN_SCHLUESSEL), 'Sicherung bleibt');
        assert.equal(stand.ergebnisse.length, 2, 'Liste für die Elternseite kommt mit');
        const server = (await app.inject({ url: '/api/spielstand', headers: { cookie: `sitzung=${netz.token}` } })).json();
        assert.equal(server.muenzen, 14);
        assert.equal(server.level.length, 2);
        // Spielt jemand auf einem zweiten Gerät ohne Server und meldet sich dann an: nicht noch einmal
        const zweites = speicherImArbeitsspeicher();
        new Spielstand(zweites).levelGeschafft(ergebnis(2));
        const netz2 = netzZu(app);
        const stand2 = await erzeugeSpielstand(zweites, { abrufen: netz2.abrufen, anmeldung: tippt('Lia', 'geheim1').anmeldung });
        assert.equal(stand2.muenzen, 14);
        assert.equal(zweites.lesen(SPEICHER_SCHLUESSEL), null, 'nicht bei jedem Start wieder versuchen');
      }, false);
    });

    test('angemeldet, aber beim Start kein WLAN: weiter mit dem letzten Stand', async () => {
      await mitServer(art, async (app, token) => {
        const netz = netzZu(app, token);
        const geraet = speicherImArbeitsspeicher();
        const stand = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen });
        stand.levelGeschafft(ergebnis(3));
        await stand.sende();
        netz.an = false;
        const ohneNetz = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen, anmeldung: () => assert.fail('Anmeldeseite') });
        assert.ok(ohneNetz.mitServer, 'nicht in den reinen Browser-Speicher');
        assert.equal(ohneNetz.muenzen, 8);
        ohneNetz.levelGeschafft(ergebnis(1));
        assert.equal(ohneNetz.warteschlange.length, 1);
        netz.an = true;
        await ohneNetz.sende();
        assert.equal((await app.inject({ url: '/api/spielstand', headers: { cookie: `sitzung=${token}` } })).json().muenzen, 14);
      });
    });

    test('anderes Konto auf demselben Tablet: nichts vom vorigen Konto zählt mit', async () => {
      await mitServer(art, async (app, token, speicher) => {
        await speicher.kontoAnlegen('Ben', await hashePasswort('geheim2'), 'kind');
        const geraet = speicherImArbeitsspeicher();
        const netz = netzZu(app, token);
        const lia = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen });
        netz.an = false;
        lia.levelGeschafft(ergebnis(3)); // wartet, weil kein Netz
        netz.an = true;
        netz.token = null; // z. B. auf dem Server abgemeldet
        const ben = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen, anmeldung: tippt('Ben', 'geheim2').anmeldung });
        assert.equal(ben.konto.name, 'Ben');
        assert.equal(ben.muenzen, 0);
        assert.equal(ben.warteschlange.length, 0);
      });
    });

    test('abmelden: Cookie und alles vom Konto auf dem Gerät sind weg', async () => {
      await mitServer(art, async (app, token) => {
        const geraet = speicherImArbeitsspeicher();
        const netz = netzZu(app, token);
        const stand = await erzeugeSpielstand(geraet, { abrufen: netz.abrufen });
        stand.levelGeschafft(ergebnis(1));
        await stand.sende();
        await abmelden({ abrufen: netz.abrufen }, geraet);
        for (const s of [KONTO_SCHLUESSEL, SERVER_SCHLUESSEL, WARTESCHLANGE_SCHLUESSEL]) assert.equal(geraet.lesen(s), null, s);
        assert.equal((await app.inject({ url: '/api/ich', headers: { cookie: `sitzung=${token}` } })).statusCode, 401);
        assert.equal(netz.token, null);
      });
    });
  });
}

for (const art of speicherArten()) {
  test(`zweites Gerät: aktualisiere holt Münzen und Sterne vom Server (Issue #22, ${art.name})`, async () => {
    await mitServer(art, async (app, token) => {
      const tablet = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app, token).abrufen });
      const handyNetz = netzZu(app, token);
      const handy = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: handyNetz.abrufen });
      assert.equal(handy.muenzen, 0);

      // Auf dem Tablet in allen drei Dungeons ein Level
      for (const [dungeon, sterne] of [['lesen', 1], ['schreiben', 2], ['rechnen', 3]]) {
        tablet.levelGeschafft({ ...ergebnis(sterne), dungeon });
      }
      await tablet.sende();
      assert.equal(tablet.muenzen, 21);

      // Das Handy wacht auf
      assert.equal(await handy.aktualisiere(), true);
      assert.equal(handy.muenzen, 21);
      const stufen = handy.daten.level.map((l) => `${l.dungeon}/${l.sterne}`).sort();
      assert.deepEqual(stufen, ['lesen/1', 'rechnen/3', 'schreiben/2']);

      // Ohne Netz: nichts kaputt, Stand bleibt
      handyNetz.an = false;
      assert.equal(await handy.aktualisiere(), false);
      assert.equal(handy.muenzen, 21);

      // Wartet auf dem Handy etwas, wird es zuerst gesendet und danach mitgezählt
      handy.levelGeschafft({ ...ergebnis(1), dungeon: 'lesen' });
      assert.equal(handy.muenzen, 27);
      handyNetz.an = true;
      assert.equal(await handy.aktualisiere(), true);
      assert.equal(handy.warteschlange.length, 0);
      assert.equal(handy.muenzen, 27);
      assert.equal((await standAufServer(app, token)).muenzen, 27);
    });
  });
}

for (const art of speicherArten()) {
  test(`Geschenk: öffnen geht über den Server, einmal, ohne Netz nicht (Issue #82, ${art.name})`, async () => {
    await mitServer(art, async (app, token) => {
      const netz = netzZu(app, token);
      const speicher = speicherImArbeitsspeicher();
      const stand = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
      const geschenk = { id: 'geschenk-welt-1', artikel: 'weihnachtsmuetze' };
      stand.levelGeschafft(ergebnis(3)); // 8
      await stand.sende();

      // WLAN weg: das Geschenk bleibt zu, das Inventar bleibt, wie es war
      netz.an = false;
      assert.deepEqual(await stand.oeffneGeschenk(geschenk), { ok: false, grund: 'offline' });
      assert.deepEqual(stand.inventar, []);

      netz.an = true;
      assert.deepEqual(await stand.oeffneGeschenk(geschenk), { ok: true, schon: false });
      assert.deepEqual(stand.inventar, ['weihnachtsmuetze']);
      assert.equal(stand.muenzen, 8);
      assert.deepEqual(await stand.oeffneGeschenk(geschenk), { ok: true, schon: true });
      assert.equal(stand.zieheAn('hut', 'weihnachtsmuetze'), true);
      await stand.sende();
      const server = await standAufServer(app, token);
      assert.equal(server.muenzen, 8);
      assert.deepEqual(server.inventar, ['weihnachtsmuetze']);
      assert.equal(server.aussehen.hut, 'weihnachtsmuetze');

      // Ein anderes Gerät hat die Mütze auch, das Geschenk dort ist schon offen
      const anderes = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app, token).abrufen });
      assert.deepEqual(anderes.inventar, ['weihnachtsmuetze']);
      assert.equal(anderes.aussehen.hut, 'weihnachtsmuetze');
      assert.deepEqual(await anderes.oeffneGeschenk(geschenk), { ok: true, schon: true });
    });
  });

  test(`Kiosk: kaufen geht über den Server, ohne Netz nicht (Issue #23, ${art.name})`, async () => {
    await mitServer(art, async (app, token) => {
      const netz = netzZu(app, token);
      const speicher = speicherImArbeitsspeicher();
      const stand = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
      const hut = { id: 'hut-orange', preis: 40 };
      const teuer = { id: 'hut-gruen', preis: 100 };
      stand.levelGeschafft({ ...ergebnis(3), dungeon: 'lesen' }); // 8
      assert.deepEqual(await stand.kaufe(hut), { ok: false, grund: 'zu-wenig' }, 'Ergebnis wird erst gesendet');
      assert.equal(stand.muenzen, 8);
      for (let i = 0; i < 4; i++) stand.levelGeschafft(ergebnis(3)); // 40

      // WLAN weg: der Kiosk hat zu, nichts wird abgezogen, die Ergebnisse warten weiter
      netz.an = false;
      assert.deepEqual(await stand.kaufe(hut), { ok: false, grund: 'offline' });
      assert.equal(stand.muenzen, 40);
      assert.equal(stand.warteschlange.length, 4);

      netz.an = true;
      assert.deepEqual(await stand.kaufe(hut), { ok: true, schon: false });
      assert.equal(stand.muenzen, 0);
      assert.deepEqual(stand.inventar, ['hut-orange']);
      assert.equal(stand.warteschlange.length, 0);
      assert.deepEqual(await stand.kaufe(teuer), { ok: false, grund: 'zu-wenig' });
      assert.deepEqual(await stand.kaufe(hut), { ok: true, schon: true });
      assert.equal(stand.muenzen, 0);

      // Nach dem Neustart kommt das Inventar vom Server, auch auf einem anderen Gerät
      const neu = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
      assert.deepEqual(neu.inventar, ['hut-orange']);
      const anderes = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app, token).abrufen });
      assert.deepEqual(anderes.inventar, ['hut-orange']);
      assert.equal(anderes.muenzen, 0);
    });
  });
}

for (const art of speicherArten()) {
  test(`Aussehen: umziehen auch ohne Netz, später gesendet, zweites Gerät sieht es (Issue #25, ${art.name})`, async () => {
    await mitServer(art, async (app, token) => {
      const netz = netzZu(app, token);
      const speicher = speicherImArbeitsspeicher();
      const stand = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
      for (let i = 0; i < 13; i++) stand.levelGeschafft(ergebnis(3)); // 104
      assert.equal((await stand.kaufe({ id: 'hut-orange', preis: 40 })).ok, true);
      assert.equal((await stand.kaufe({ id: 'hemd-gruen', preis: 60 })).ok, true);
      const ohne = { hut: null, oberteil: null, haustier: null };
      assert.deepEqual(stand.aussehen, ohne);

      // Nicht Gekauftes oder unbekannte Art geht nicht
      assert.equal(stand.zieheAn('haustier', 'katze'), false);
      assert.equal(stand.zieheAn('schuhe', 'hut-orange'), false);

      assert.equal(stand.zieheAn('hut', 'hut-orange'), true);
      await stand.sende();
      assert.deepEqual((await standAufServer(app, token)).aussehen, { ...ohne, hut: 'hut-orange' });

      // WLAN weg: umziehen geht trotzdem, auch nach dem Neuladen bleibt es
      netz.an = false;
      assert.equal(stand.zieheAn('oberteil', 'hemd-gruen'), true);
      assert.equal(stand.zieheAn('hut', null), true);
      assert.equal(await stand.sende(), false);
      const nachNeuladen = await erzeugeSpielstand(speicher, { abrufen: netz.abrufen });
      assert.deepEqual(nachNeuladen.aussehen, { ...ohne, oberteil: 'hemd-gruen' });
      assert.deepEqual((await standAufServer(app, token)).aussehen, { ...ohne, hut: 'hut-orange' }, 'Server hat noch das Alte');

      // WLAN wieder da: Laden überschreibt das Offene nicht, es wird zuerst gesendet (zuletzt eingestellt gilt)
      netz.an = true;
      assert.equal(await nachNeuladen.aktualisiere(), true);
      assert.deepEqual(nachNeuladen.aussehen, { ...ohne, oberteil: 'hemd-gruen' });
      assert.equal(nachNeuladen.daten.aussehenOffen, undefined);
      assert.deepEqual((await standAufServer(app, token)).aussehen, { ...ohne, oberteil: 'hemd-gruen' });

      // Ein anderes Gerät sieht Lia genauso
      const anderes = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app, token).abrufen });
      assert.deepEqual(anderes.aussehen, { ...ohne, oberteil: 'hemd-gruen' });
    });
  });
}

test('Aussehen ohne Server: bleibt auf dem Gerät, nur Gekauftes', async () => {
  const speicher = speicherImArbeitsspeicher();
  const stand = new Spielstand(speicher);
  for (const s of [1, 2, 3]) stand.levelGeschafft(ergebnis(s));
  await stand.kaufe({ id: 'katze', preis: 20 });
  assert.equal(stand.zieheAn('hut', 'hut-orange'), false);
  assert.equal(stand.zieheAn('haustier', 'katze'), true);
  assert.deepEqual(new Spielstand(speicher).aussehen, { hut: null, oberteil: null, haustier: 'katze' });
  // Kaputte Daten: nicht Gekauftes fällt weg
  speicher.schreiben(SPEICHER_SCHLUESSEL, JSON.stringify({ muenzen: 3, inventar: [], aussehen: { hut: 'hut-lila', haustier: 5 } }));
  assert.deepEqual(new Spielstand(speicher).aussehen, { hut: null, oberteil: null, haustier: null });
});

test('Kiosk ohne Server: kaufen nur auf dem Gerät', async () => {
  const speicher = speicherImArbeitsspeicher();
  const stand = new Spielstand(speicher);
  stand.levelGeschafft(ergebnis(3));
  stand.levelGeschafft(ergebnis(3));
  assert.deepEqual(await stand.kaufe({ id: 'hut-gruen', preis: 30 }), { ok: false, grund: 'zu-wenig' });
  assert.deepEqual(await stand.kaufe({ id: 'hut-orange', preis: 15 }), { ok: true });
  assert.equal(stand.muenzen, 1);
  assert.deepEqual(new Spielstand(speicher).inventar, ['hut-orange'], 'bleibt nach dem Neuladen');
});

test('ohne Server oder ohne Anmeldung: Spielstand nur auf dem Gerät', async () => {
  const ohneNetz = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: async () => { throw new TypeError('kein Netz'); } });
  assert.ok(ohneNetz instanceof Spielstand && !ohneNetz.mitServer);
  const htmlStattApi = await erzeugeSpielstand(speicherImArbeitsspeicher(), {
    abrufen: async () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new Error('kein JSON'); } }),
  });
  assert.ok(!htmlStattApi.mitServer, 'Vorschau-Server liefert HTML statt API');
  await mitServer(speicherArten()[0], async (app, token) => {
    const stand = await erzeugeSpielstand(speicherImArbeitsspeicher(), { abrufen: netzZu(app, token).abrufen });
    assert.ok(!stand.mitServer, '401 heißt: nur auf dem Gerät');
  }, false);
});
