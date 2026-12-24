// Tests der API (Issue #11, #12, #13) mit Fastifys inject(), ohne echten Port.
// Jeder Test läuft mit dem Datei-Speicher und, wenn BLUMENTAL_TEST_DATENBANK gesetzt ist, mit PostgreSQL.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { erzeugeServer, tokenHash } from '../app.js';
import { hashePasswort } from '../passwort.js';
import { dateiSpeicher } from '../speicher/datei.js';
import { speicherArten, angemeldet } from './speicher-arten.js';

// Der Speicher, mit dem ein Test gerade läuft: außerhalb der describe-Blöcke die Datei
let art;
const [DATEI] = speicherArten();
beforeEach(() => { art = DATEI; });

// arbeit(client, app, speicher): client schickt das Cookie eines angemeldeten Kontos mit
async function mitServer({ anmelden = true, ...optionen }, arbeit) {
  await art.vorbereiten();
  const speicher = await art.neu();
  const app = erzeugeServer({ speicher, ...optionen });
  try {
    await arbeit(anmelden ? await angemeldet(app, speicher) : app, app, speicher);
  } finally {
    await app.close();
    await art.aufraeumen();
  }
}

let zaehler = 0;
const meldung = (extra = {}) => ({ id: `test-${Date.now()}-${zaehler++}`, aufgaben: 5, ersterVersuch: 4, mitHinweis: 1, ...extra });
const anmelden = (app, body, headers = {}) => app.inject({ method: 'POST', url: '/api/anmelden', payload: body, headers });
const uebernimm = (client, body) => client.inject({ method: 'POST', url: '/api/uebernahme', payload: body });
const melde = (app, pfad, body) => app.inject({
  method: 'PUT', url: `/api/level/${pfad}`, payload: body, headers: { 'content-type': 'application/json' },
});

for (const a of speicherArten()) {
  describe(`Speicher: ${a.name}`, { concurrency: false }, () => {
    beforeEach(() => { art = a; });

    test('gesund antwortet immer, auch ohne Anmeldung', async () => {
      await mitServer({ anmelden: false }, async (app) => {
        const r = await app.inject('/api/gesund');
        assert.equal(r.statusCode, 200);
        assert.deepEqual(r.json(), { ok: true });
      });
    });

    test('ohne Anmeldung gibt es 401', async () => {
      await mitServer({ anmelden: false }, async (app) => {
        for (const url of ['/api/ich', '/api/spielstand']) {
          const r = await app.inject(url);
          assert.equal(r.statusCode, 401, url);
          assert.equal(r.json().fehler, 'anmeldung');
        }
        assert.equal((await melde(app, 'welt-1/rechnen/1', meldung())).statusCode, 401);
      });
    });

    test('ich liefert das angemeldete Konto', async () => {
      await mitServer({}, async (app) => {
        const ich = (await app.inject('/api/ich')).json();
        assert.equal(ich.name, 'Lia');
        assert.equal(ich.rolle, 'kind');
        assert.ok(Number.isInteger(ich.id));
      });
    });

    test('Level melden: Münzen je Sternestufe, Spielstand zählt mit', async () => {
      await mitServer({}, async (app) => {
        let summe = 0;
        for (const [sterne, erwartet] of [[1, 6], [2, 7], [3, 8], [3, 8]]) {
          const r = await melde(app, `welt-1/rechnen/${sterne}`, meldung());
          assert.equal(r.statusCode, 200, r.body);
          summe += erwartet;
          assert.deepEqual(r.json(), { muenzenNeu: erwartet, muenzen: summe, doppelt: false });
        }
        const stand = (await app.inject('/api/spielstand')).json();
        assert.equal(stand.muenzen, 29);
        const drei = stand.level.find((l) => l.sterne === 3);
        assert.equal(drei.anzahlGespielt, 2);
        assert.equal(drei.besteErsterVersuch, 4);
        assert.deepEqual(stand.inventar, []);
      });
    });

    test('alle drei Dungeons: Münzen, Sterne und Verlauf kommen an (Issue #22)', async () => {
      await mitServer({}, async (app) => {
        const gemeldet = [
          ['lesen', 1, { ersterVersuch: 5, mitHinweis: 0 }, 6],
          ['schreiben', 2, { ersterVersuch: 3, mitHinweis: 2 }, 7],
          ['rechnen', 3, { ersterVersuch: 0, mitHinweis: 5 }, 8],
          ['lesen', 1, { ersterVersuch: 2, mitHinweis: 1 }, 6],
        ];
        let summe = 0;
        for (const [dungeon, sterne, werte, muenzen] of gemeldet) {
          const r = await melde(app, `welt-1/${dungeon}/${sterne}`, meldung(werte));
          assert.equal(r.statusCode, 200, `${dungeon}: ${r.body}`);
          summe += muenzen;
          assert.equal(r.json().muenzen, summe, dungeon);
        }
        const stand = (await app.inject('/api/spielstand')).json();
        assert.equal(stand.muenzen, 27);
        const stufen = stand.level.map((l) => `${l.dungeon}/${l.sterne}`).sort();
        assert.deepEqual(stufen, ['lesen/1', 'rechnen/3', 'schreiben/2']);
        const lesen = stand.level.find((l) => l.dungeon === 'lesen');
        assert.equal(lesen.anzahlGespielt, 2);
        assert.equal(lesen.besteErsterVersuch, 5, 'das beste Ergebnis bleibt');

        const verlauf = (await app.inject('/api/verlauf')).json().verlauf;
        assert.equal(verlauf.length, 4);
        assert.deepEqual(verlauf.map((v) => v.dungeon), ['lesen', 'rechnen', 'schreiben', 'lesen'], 'neueste zuerst');
        assert.deepEqual(
          { ...verlauf[1], zeit: undefined },
          { welt: 'welt-1', dungeon: 'rechnen', sterne: 3, aufgaben: 5, ersterVersuch: 0, mitHinweis: 5, muenzen: 8, zeit: undefined },
        );
        assert.ok(!Number.isNaN(Date.parse(verlauf[0].zeit)));
        assert.equal((await app.inject('/api/verlauf?anzahl=2')).json().verlauf.length, 2);
        assert.equal((await app.inject('/api/verlauf?anzahl=500')).statusCode, 400);
      });
    });

    test('Verlauf: doppelte Meldung erscheint nur einmal, ohne Anmeldung 401', async () => {
      await mitServer({}, async (client, app) => {
        const m = meldung();
        await melde(client, 'welt-1/schreiben/1', m);
        await melde(client, 'welt-1/schreiben/1', m);
        assert.equal((await client.inject('/api/verlauf')).json().verlauf.length, 1);
        assert.equal((await app.inject('/api/verlauf')).statusCode, 401);
      });
    });

    test('Kiosk: kaufen zieht den Preis vom Server ab, zweimal kostet nichts, zu wenig gibt 409 (Issue #23)', async () => {
      await mitServer({}, async (app) => {
        const kauf = (artikel) => app.inject({ method: 'POST', url: '/api/kauf', payload: { artikel } });
        // 5 Level mit 3 Sternen = 40 Münzen
        for (let i = 0; i < 5; i++) await melde(app, 'welt-1/lesen/3', meldung());
        assert.deepEqual((await app.inject('/api/spielstand')).json().inventar, []);

        const zuTeuer = await kauf('hut-gruen'); // 100
        assert.equal(zuTeuer.statusCode, 409);
        assert.equal(zuTeuer.json().fehler, 'zu-wenig');
        assert.equal(zuTeuer.json().muenzen, 40);

        const r = await kauf('hut-orange'); // 40
        assert.equal(r.statusCode, 200, r.body);
        assert.deepEqual(r.json(), { gekauft: true, muenzen: 0, inventar: ['hut-orange'] });
        const nochmal = await kauf('hut-orange');
        assert.deepEqual(nochmal.json(), { gekauft: false, muenzen: 0, inventar: ['hut-orange'] });

        const stand = (await app.inject('/api/spielstand')).json();
        assert.equal(stand.muenzen, 0);
        assert.deepEqual(stand.inventar, ['hut-orange']);
        // Weiterspielen zählt wieder hoch
        assert.equal((await melde(app, 'welt-1/rechnen/1', meldung())).json().muenzen, 6);
      });
    });

    test('Kiosk: unbekannter Artikel, Preis vom Tablet und ohne Anmeldung werden abgelehnt', async () => {
      await mitServer({}, async (client, app) => {
        const kauf = (payload, wer = client) => wer.inject({ method: 'POST', url: '/api/kauf', payload });
        assert.equal((await kauf({ artikel: 'goldkrone' })).statusCode, 400);
        assert.equal((await kauf({ artikel: 'hut-orange', preis: 0 })).statusCode, 400);
        assert.equal((await kauf({})).statusCode, 400);
        assert.equal((await kauf({ artikel: 'hut-orange' }, app)).statusCode, 401);
      });
    });

    test('Geschenk: die Mütze genau einmal je Konto, ohne Münzen, nicht kaufbar (Issue #82)', async () => {
      await mitServer({}, async (client, app) => {
        const oeffne = (payload, wer = client) => wer.inject({ method: 'POST', url: '/api/geschenk', payload });
        const setze = (hut) => client.inject({ method: 'PUT', url: '/api/aussehen', payload: { hut, oberteil: null, haustier: null } });
        for (let i = 0; i < 2; i++) await melde(client, 'welt-1/lesen/3', meldung()); // 16
        // Vor dem Öffnen kann sie die Mütze nicht aufsetzen
        assert.equal((await setze('weihnachtsmuetze')).statusCode, 409);

        const erstes = await oeffne({ geschenk: 'geschenk-welt-1' });
        assert.equal(erstes.statusCode, 200, erstes.body);
        assert.deepEqual(erstes.json(), { geoeffnet: true, inventar: ['weihnachtsmuetze'] });
        const zweites = await oeffne({ geschenk: 'geschenk-welt-1' });
        assert.deepEqual(zweites.json(), { geoeffnet: false, inventar: ['weihnachtsmuetze'] });
        const stand = (await client.inject('/api/spielstand')).json();
        assert.equal(stand.muenzen, 16);
        assert.deepEqual(stand.inventar, ['weihnachtsmuetze']);

        // Nur bekannte Geschenk-Ids, keine Artikel-Id vom Tablet, keine zusätzlichen Felder
        assert.equal((await oeffne({ geschenk: 'geschenk-welt-9' })).statusCode, 400);
        assert.equal((await oeffne({ geschenk: 'weihnachtsmuetze' })).statusCode, 400);
        assert.equal((await oeffne({ geschenk: 'geschenk-welt-1', artikel: 'hut-gruen' })).statusCode, 400);
        assert.equal((await oeffne({})).statusCode, 400);
        assert.equal((await oeffne({ geschenk: 'geschenk-welt-1' }, app)).statusCode, 401);
        // Im Kiosk gibt es sie nicht: ohne Preis wäre der Kauf sonst umsonst
        const kauf = await client.inject({ method: 'POST', url: '/api/kauf', payload: { artikel: 'weihnachtsmuetze' } });
        assert.equal(kauf.statusCode, 400);
        assert.equal((await client.inject('/api/spielstand')).json().muenzen, 16);

        const an = await setze('weihnachtsmuetze');
        assert.equal(an.statusCode, 200, an.body);
        assert.equal(an.json().aussehen.hut, 'weihnachtsmuetze');
      });
    });

    test('Geschenk: ein Kauf vorher ändert nichts an den Münzen (Issue #82)', async () => {
      await mitServer({}, async (client) => {
        const kauf = await client.inject({ method: 'POST', url: '/api/kauf', payload: { artikel: 'weihnachtsmuetze' } });
        assert.equal(kauf.statusCode, 400);
        assert.deepEqual((await client.inject('/api/spielstand')).json().inventar, []);
      });
    });

    test('Aussehen: nur Gekauftes der passenden Art, zweites Gerät sieht es (Issue #25)', async () => {
      await mitServer({}, async (client, app) => {
        const setze = (payload, wer = client) => wer.inject({ method: 'PUT', url: '/api/aussehen', payload });
        const ohne = { hut: null, oberteil: null, haustier: null };
        assert.deepEqual((await client.inject('/api/spielstand')).json().aussehen, ohne);
        for (let i = 0; i < 5; i++) await melde(client, 'welt-1/lesen/3', meldung()); // 40
        await client.inject({ method: 'POST', url: '/api/kauf', payload: { artikel: 'hut-orange' } });

        // Nicht gekauft: 409, nichts ändert sich
        const nichtGekauft = await setze({ ...ohne, oberteil: 'hemd-gruen' });
        assert.equal(nichtGekauft.statusCode, 409);
        assert.equal(nichtGekauft.json().fehler, 'nicht-gekauft');
        assert.deepEqual(nichtGekauft.json().aussehen, ohne);
        // Falsche Art, unbekannt, fehlende oder zusätzliche Felder: 400
        assert.equal((await setze({ ...ohne, oberteil: 'hut-orange' })).statusCode, 400);
        assert.equal((await setze({ ...ohne, hut: 'goldkrone' })).statusCode, 400);
        assert.equal((await setze({ hut: 'hut-orange' })).statusCode, 400);
        assert.equal((await setze({ ...ohne, schuhe: null })).statusCode, 400);
        assert.equal((await setze(ohne, app)).statusCode, 401);

        const an = await setze({ ...ohne, hut: 'hut-orange' });
        assert.equal(an.statusCode, 200, an.body);
        assert.deepEqual(an.json().aussehen, { ...ohne, hut: 'hut-orange' });
        assert.deepEqual((await client.inject('/api/spielstand')).json().aussehen, { ...ohne, hut: 'hut-orange' });
        // Wieder ausziehen
        assert.deepEqual((await setze(ohne)).json().aussehen, ohne);
        assert.deepEqual((await client.inject('/api/spielstand')).json().aussehen, ohne);
      });
    });

    test('dieselbe Meldung zweimal zählt nur einmal', async () => {
      await mitServer({}, async (app) => {
        const m = meldung();
        assert.equal((await melde(app, 'welt-1/rechnen/2', m)).json().muenzen, 7);
        const zweit = (await melde(app, 'welt-1/rechnen/2', m)).json();
        assert.deepEqual(zweit, { muenzenNeu: 0, muenzen: 7, doppelt: true });
      });
    });

    test('Welt 2 (Pilzwald) kennt der Server, ihre Sterne zählen getrennt (Issue #33)', async () => {
      await mitServer({}, async (app) => {
        assert.equal((await melde(app, 'welt-1/rechnen/1', meldung())).json().muenzen, 6);
        assert.equal((await melde(app, 'welt-2/rechnen/1', meldung())).json().muenzen, 12);
        const level = (await app.inject('/api/spielstand')).json().level;
        assert.deepEqual(level.map((l) => l.welt).sort(), ['welt-1', 'welt-2']);
      });
    });

    test('ungültige Meldungen ergeben 400', async () => {
      await mitServer({}, async (app) => {
        const faelle = [
          ['welt-9/rechnen/1', meldung()],
          ['welt-1/kochen/1', meldung()],
          ['welt-1/rechnen/0', meldung()],
          ['welt-1/rechnen/4', meldung()],
          ['welt-1/rechnen/zwei', meldung()],
          ['welt-1/rechnen/1', meldung({ aufgaben: 6 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: 4, mitHinweis: 2 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: -1 })],
          ['welt-1/rechnen/1', meldung({ ersterVersuch: 2.5 })],
          ['welt-1/rechnen/1', meldung({ muenzen: 1000 })],
          ['welt-1/rechnen/1', { aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 }],
          ['welt-1/rechnen/1', meldung({ id: 'x' })],
          ['welt-1/rechnen/1', 'kein json'],
        ];
        for (const [pfad, body] of faelle) {
          const r = await melde(app, pfad, body);
          assert.equal(r.statusCode, 400, `${pfad} ${JSON.stringify(body)} -> ${r.statusCode} ${r.body}`);
        }
        assert.equal((await app.inject('/api/spielstand')).json().muenzen, 0, 'nichts darf gezählt werden');
      });
    });

    test('anmelden: richtiges Passwort gibt ein Cookie, Name ohne Groß- und Kleinschreibung', async () => {
      await mitServer({ anmelden: false }, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const r = await anmelden(app, { name: ' lia ', passwort: 'geheim1', geraet: 'Tablet' });
        assert.equal(r.statusCode, 200, r.body);
        assert.deepEqual(Object.keys(r.json()).sort(), ['id', 'name', 'rolle']);
        assert.equal(r.json().name, 'Lia');
        const keks = r.cookies.find((c) => c.name === 'sitzung');
        assert.ok(keks.value.length >= 40);
        assert.equal(keks.httpOnly, true);
        assert.equal(keks.sameSite, 'Lax');
        assert.equal(keks.path, '/');
        assert.ok(!keks.secure, 'ohne https kein Secure, sonst geht es im WLAN zu Hause nicht');
        assert.ok(keks.expires.getTime() - Date.now() > 360 * 24 * 3600 * 1000, 'gilt ein Jahr');
        const ich = await app.inject({ url: '/api/ich', headers: { cookie: `sitzung=${keks.value}` } });
        assert.equal(ich.json().name, 'Lia');
        // Weder Passwort noch Token stehen im Klartext im Speicher
        assert.match((await speicher.kontoNachName('Lia')).passwortHash, /^\$argon2id\$/);
        assert.ok(await speicher.sitzungFinden(tokenHash(keks.value)));
        assert.equal(await speicher.sitzungFinden(Buffer.from(keks.value)), null);
      });
    });

    test('anmelden: falscher Name und falsches Passwort sehen gleich aus', async () => {
      await mitServer({ anmelden: false }, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const falsch = await anmelden(app, { name: 'Lia', passwort: 'geheim2' });
        const unbekannt = await anmelden(app, { name: 'Niemand', passwort: 'geheim1' });
        for (const r of [falsch, unbekannt]) {
          assert.equal(r.statusCode, 401);
          assert.deepEqual(r.json(), { fehler: 'anmeldung' });
          assert.equal(r.cookies.length, 0);
        }
        assert.equal((await anmelden(app, { name: 'Lia' })).statusCode, 400);
      });
    });

    test('anmelden: nach zu vielen Versuchen kommt 429', async () => {
      await mitServer({ anmelden: false, anmeldeVersuche: 3 }, async (app) => {
        for (let i = 0; i < 3; i++) assert.equal((await anmelden(app, { name: 'Lia', passwort: 'raten' + i })).statusCode, 401);
        const r = await anmelden(app, { name: 'Lia', passwort: 'raten' });
        assert.equal(r.statusCode, 429);
        assert.equal(r.json().fehler, 'warten');
        assert.equal((await app.inject('/api/gesund')).statusCode, 200, 'andere Endpunkte sind nicht begrenzt');
      });
    });

    test('hinter dem Ingress mit https ist das Cookie Secure', async () => {
      await mitServer({ anmelden: false, hinterProxy: true }, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const r = await anmelden(app, { name: 'Lia', passwort: 'geheim1' }, { 'x-forwarded-proto': 'https' });
        assert.equal(r.cookies[0].secure, true);
      });
    });

    test('abmelden: danach gilt das Cookie nicht mehr', async () => {
      await mitServer({}, async (lia, app) => {
        const r = await lia.inject({ method: 'POST', url: '/api/abmelden' });
        assert.equal(r.statusCode, 200);
        assert.equal(r.cookies.find((c) => c.name === 'sitzung').value, '');
        assert.equal((await lia.inject('/api/ich')).statusCode, 401);
        assert.equal((await app.inject({ method: 'POST', url: '/api/abmelden' })).statusCode, 200, 'auch ohne Cookie');
      });
    });

    test('abgelaufene oder unbekannte Sitzung gibt 401', async () => {
      await mitServer({}, async (lia, app, speicher) => {
        const ich = (await lia.inject('/api/ich')).json();
        await speicher.sitzungAnlegen(ich.id, tokenHash('alt'), new Date(Date.now() - 1000));
        for (const token of ['alt', 'ausgedacht']) {
          assert.equal((await app.inject({ url: '/api/ich', headers: { cookie: `sitzung=${token}` } })).statusCode, 401);
        }
      });
    });

    test('Sitzung wird bei Nutzung verlängert, höchstens einmal am Tag', async () => {
      await mitServer({ anmelden: false }, async (app, _, speicher) => {
        await speicher.kontoAnlegen('Lia', await hashePasswort('geheim1'), 'kind');
        const token = (await anmelden(app, { name: 'Lia', passwort: 'geheim1' })).cookies[0].value;
        const frag = () => app.inject({ url: '/api/ich', headers: { cookie: `sitzung=${token}` } });
        assert.equal((await frag()).cookies.length, 0, 'gerade erst angemeldet: nichts zu tun');
        // So tun, als wäre die letzte Nutzung zwei Tage her
        const finden = speicher.sitzungFinden;
        speicher.sitzungFinden = async (h) => ({ ...(await finden.call(speicher, h)), zuletztGenutzt: new Date(Date.now() - 2 * 86400000) });
        const r = await frag();
        assert.equal(r.statusCode, 200);
        assert.ok(r.cookies[0].expires.getTime() - Date.now() > 360 * 86400000);
        speicher.sitzungFinden = finden;
        const s = await speicher.sitzungFinden(tokenHash(token));
        assert.ok(Date.now() - s.zuletztGenutzt.getTime() < 60000);
      });
    });

    test('Übernahme der Browser-Münzen: einmal je Konto', async () => {
      await mitServer({}, async (lia) => {
        const ergebnisse = [
          { welt: 'welt-1', dungeon: 'rechnen', sterne: 3, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 },
          { welt: 'welt-1', dungeon: 'rechnen', sterne: 1, aufgaben: 5, ersterVersuch: 3, mitHinweis: 2 },
          { welt: 'welt-9', dungeon: 'rechnen', sterne: 1, aufgaben: 5, ersterVersuch: 5, mitHinweis: 0 },
        ];
        const zuViel = await uebernimm(lia, { muenzen: 15, ergebnisse });
        assert.equal(zuViel.statusCode, 400, 'höchstens 8 + 6 aus den gültigen Ergebnissen');
        const r = await uebernimm(lia, { muenzen: 14, ergebnisse });
        assert.deepEqual(r.json(), { muenzenNeu: 14, muenzen: 14, doppelt: false });
        const stand = (await lia.inject('/api/spielstand')).json();
        assert.equal(stand.level.length, 2, 'unbekannte Welt übersprungen');
        const zweit = await uebernimm(lia, { muenzen: 14, ergebnisse });
        assert.deepEqual(zweit.json(), { muenzenNeu: 0, muenzen: 14, doppelt: true });
        assert.equal((await melde(lia, 'welt-1/rechnen/2', meldung())).json().muenzen, 21);
        assert.equal((await uebernimm(lia, { muenzen: 1, ergebnisse: [], extra: 1 })).statusCode, 400);
      });
    });

    test('Spielstand übersteht einen Neustart', async () => {
      await art.vorbereiten();
      try {
        const speicherEins = await art.neu();
        const eins = erzeugeServer({ speicher: speicherEins });
        const lia = await angemeldet(eins, speicherEins);
        await melde(lia, 'welt-1/rechnen/3', meldung());
        await eins.close();
        // Neustart: Spielstand und Anmeldung sind noch da
        const speicherZwei = await art.wieder();
        const zwei = erzeugeServer({ speicher: speicherZwei });
        const nochAngemeldet = await angemeldet(zwei, speicherZwei, { token: lia.token });
        assert.equal((await nochAngemeldet.inject('/api/spielstand')).json().muenzen, 8);
        await zwei.close();
      } finally {
        await art.aufraeumen();
      }
    });
  });
}

test('kaputte Spielstand-Datei bricht den Start ab statt Daten zu überschreiben', async () => {
  const ordner = await mkdtemp(join(tmpdir(), 'blumental-'));
  const datei = join(ordner, 'spielstand.json');
  try {
    await writeFile(datei, '{ kaputt');
    await assert.rejects(dateiSpeicher(datei), /nicht lesbar/);
  } finally {
    await rm(ordner, { recursive: true, force: true });
  }
});

test('unbekannte API-Pfade ergeben 404 als JSON', async () => {
  await mitServer({}, async (app) => {
    const r = await app.inject('/api/gibtsnicht');
    assert.equal(r.statusCode, 404);
    assert.equal(r.json().fehler, 'unbekannt');
  });
});

test('liefert das Spiel aus: index.html ohne Cache, Dateien mit Hash lange', async () => {
  const spiel = await mkdtemp(join(tmpdir(), 'blumental-spiel-'));
  try {
    await writeFile(join(spiel, 'index.html'), '<!DOCTYPE html><title>Blumental</title>');
    await mkdir(join(spiel, 'assets'));
    await writeFile(join(spiel, 'assets', 'spiel-abc123.js'), 'console.log(1)');
    await mitServer({ spielOrdner: spiel }, async (app) => {
      const start = await app.inject('/');
      assert.equal(start.statusCode, 200);
      assert.match(start.body, /Blumental/);
      assert.equal(start.headers['cache-control'], 'no-cache');
      const datei = await app.inject('/assets/spiel-abc123.js');
      assert.equal(datei.statusCode, 200);
      assert.match(datei.headers['cache-control'], /immutable/);
      assert.equal((await app.inject('/gibtsnicht.html')).statusCode, 404);
    });
  } finally {
    await rm(spiel, { recursive: true, force: true });
  }
});
