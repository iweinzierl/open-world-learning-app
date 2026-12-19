// Prüfung der Erreichbarkeit von außen (Issue #16).
// Die Prüfungen selbst und die Entscheidung, was mit den Issues passiert.
// Die Entscheidung ist eine reine Funktion, damit sie ohne Netz testbar ist.

import tls from 'node:tls';

export const ZEITLIMIT_MS = 10_000;
export const ZERTIFIKAT_MIN_TAGE = 14;
export const LABEL_AUSFALL = 'ausfall';
export const LABEL_ZERTIFIKAT = 'zertifikat';
export const TITEL_AUSFALL = 'Blumental nicht erreichbar';
export const TITEL_ZERTIFIKAT = 'Zertifikat von Blumental läuft bald ab';

const MARKE = /<!-- erster-fehler: (\S+) -->/;

async function holen(url, abrufen) {
  try {
    return await abrufen(url, { signal: AbortSignal.timeout(ZEITLIMIT_MS), redirect: 'manual' });
  } catch (e) {
    const grund = e.name === 'TimeoutError' ? `keine Antwort nach ${ZEITLIMIT_MS / 1000} s` : (e.cause?.code || e.cause?.message || e.message);
    throw new Error(`${url}: ${grund}`);
  }
}

/** Prüft /api/gesund und die Spielseite. Liefert eine Liste von Fehlertexten (leer = alles gut). */
export async function pruefeSeite(basis, abrufen = fetch) {
  const fehler = [];
  try {
    const antwort = await holen(`${basis}/api/gesund`, abrufen);
    const text = await antwort.text();
    let ok = false;
    try { ok = JSON.parse(text).ok === true; } catch { /* kein JSON */ }
    if (antwort.status !== 200 || !ok) fehler.push(`/api/gesund: Status ${antwort.status}, Antwort ${text.slice(0, 200)}`);
  } catch (e) { fehler.push(e.message); }
  try {
    const antwort = await holen(`${basis}/`, abrufen);
    const text = await antwort.text();
    if (antwort.status !== 200) fehler.push(`/: Status ${antwort.status}`);
    else if (!text.includes('Blumental')) fehler.push('/: Seite enthält „Blumental“ nicht');
  } catch (e) { fehler.push(e.message); }
  return fehler;
}

/** Liefert das Ablaufdatum des Zertifikats (Date). Wirft bei Verbindungs- oder Zertifikatsfehlern. */
export function zertifikatGueltigBis(host, port = 443) {
  return new Promise((erfuellt, abgelehnt) => {
    const socket = tls.connect({ host, port, servername: host, timeout: ZEITLIMIT_MS }, () => {
      const zertifikat = socket.getPeerCertificate();
      socket.end();
      if (!zertifikat?.valid_to) abgelehnt(new Error('kein Zertifikat erhalten'));
      else erfuellt(new Date(zertifikat.valid_to));
    });
    socket.on('timeout', () => { socket.destroy(); abgelehnt(new Error(`TLS: keine Antwort nach ${ZEITLIMIT_MS / 1000} s`)); });
    socket.on('error', (e) => abgelehnt(new Error(`TLS: ${e.code || e.message}`)));
  });
}

export function dauerText(ms) {
  const minuten = Math.max(1, Math.round(ms / 60_000));
  if (minuten < 60) return `${minuten} Minuten`;
  const stunden = Math.floor(minuten / 60), rest = minuten % 60;
  return rest ? `${stunden} Std. ${rest} Min.` : `${stunden} Std.`;
}

const zeit = (d) => d.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' });

/**
 * Entscheidet, was zu tun ist.
 * @param {object} lage
 *  - fehler: Fehlertexte dieser Prüfung (leer = erreichbar)
 *  - vorigerLauf: { fehlgeschlagen, start: Date } | null (letzter fertiger Lauf dieses Workflows)
 *  - ausfallIssue: { nummer, body } | null (offenes Issue mit Label ausfall)
 *  - zertifikatTage: Resttage des Zertifikats oder null (nicht prüfbar)
 *  - zertifikatIssue: { nummer } | null (offenes Issue mit Label zertifikat)
 *  - jetzt: Date, adresse: String, laufUrl: String
 * @returns Liste von Aktionen: {art:'oeffnen', label, titel, body} | {art:'schliessen', nummer, kommentar}
 */
export function entscheide({ fehler, vorigerLauf, ausfallIssue, zertifikatTage, zertifikatIssue, jetzt, adresse, laufUrl }) {
  const aktionen = [];
  const fehlerListe = fehler.map((f) => `- ${f}`).join('\n');

  if (fehler.length === 0) {
    if (ausfallIssue) {
      const marke = ausfallIssue.body?.match(MARKE);
      const seit = marke ? new Date(marke[1]) : null;
      const dauer = seit && !Number.isNaN(seit.getTime()) ? ` Der Ausfall dauerte etwa ${dauerText(jetzt - seit)}.` : '';
      aktionen.push({ art: 'schliessen', nummer: ausfallIssue.nummer, kommentar: `Blumental ist seit ${zeit(jetzt)} wieder erreichbar.${dauer}\n\n[Prüflauf](${laufUrl})` });
    }
  } else if (!ausfallIssue && vorigerLauf?.fehlgeschlagen) {
    const seit = vorigerLauf.start;
    aktionen.push({
      art: 'oeffnen', label: LABEL_AUSFALL, titel: TITEL_AUSFALL,
      body: `${adresse} ist bei zwei Prüfungen hintereinander nicht erreichbar, zuerst um ${zeit(seit)}.\n\n`
        + `Letzte Prüfung (${zeit(jetzt)}):\n${fehlerListe}\n\n`
        + `Erste Schritte: \`kubectl -n blumental get pods\` und \`kubectl -n blumental logs deploy/blumental --tail=50\`. `
        + `Mehr in docs/technik/betrieb.md, Abschnitt Monitoring.\n\n`
        + `Sobald Blumental wieder antwortet, schließt die Prüfung dieses Issue selbst.\n\n[Prüflauf](${laufUrl})\n\n<!-- erster-fehler: ${seit.toISOString()} -->`,
    });
  }

  if (zertifikatTage !== null && zertifikatTage !== undefined) {
    if (zertifikatTage < ZERTIFIKAT_MIN_TAGE && !zertifikatIssue) {
      aktionen.push({
        art: 'oeffnen', label: LABEL_ZERTIFIKAT, titel: TITEL_ZERTIFIKAT,
        body: `Das Zertifikat von ${adresse} ist nur noch ${Math.max(0, Math.floor(zertifikatTage))} Tage gültig. `
          + `cert-manager erneuert es normalerweise 30 Tage vor Ablauf, hier hängt also etwas.\n\n`
          + `Nachsehen: \`kubectl -n blumental get certificate\` und \`kubectl -n blumental describe certificate\`.\n\n[Prüflauf](${laufUrl})`,
      });
    } else if (zertifikatTage >= ZERTIFIKAT_MIN_TAGE && zertifikatIssue) {
      aktionen.push({ art: 'schliessen', nummer: zertifikatIssue.nummer, kommentar: `Das Zertifikat ist wieder ${Math.floor(zertifikatTage)} Tage gültig.\n\n[Prüflauf](${laufUrl})` });
    }
  }
  return aktionen;
}
