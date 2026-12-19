#!/usr/bin/env node
// Läuft im Workflow .github/workflows/pruefung.yml (Issue #16).
// Prüft die Seite von außen, öffnet oder schließt Issues und endet mit Code 1,
// wenn die Seite nicht erreichbar war. So ist der Lauf im Actions-Tab rot, und der
// nächste Lauf erkennt daran „zweimal hintereinander“.
//
// Umgebung: ADRESSE (z. B. https://learning.die-weinzierls.com), GITHUB_TOKEN,
// GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_SERVER_URL, ZUWEISEN (GitHub-Name, optional).

import { pruefeSeite, zertifikatGueltigBis, entscheide, LABEL_AUSFALL, LABEL_ZERTIFIKAT } from './pruefung.mjs';

const { ADRESSE, GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_SERVER_URL = 'https://github.com', ZUWEISEN } = process.env;
if (!ADRESSE || !GITHUB_TOKEN || !GITHUB_REPOSITORY || !GITHUB_RUN_ID) {
  console.error('ADRESSE, GITHUB_TOKEN, GITHUB_REPOSITORY und GITHUB_RUN_ID müssen gesetzt sein.');
  process.exit(2);
}
const adresse = ADRESSE.replace(/\/+$/, '');
const api = `https://api.github.com/repos/${GITHUB_REPOSITORY}`;

async function github(pfad, { methode = 'GET', daten } = {}) {
  const antwort = await fetch(pfad.startsWith('http') ? pfad : `${api}${pfad}`, {
    method: methode,
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(daten ? { 'content-type': 'application/json' } : {}) },
    body: daten ? JSON.stringify(daten) : undefined,
  });
  if (!antwort.ok) throw Object.assign(new Error(`GitHub ${methode} ${pfad}: ${antwort.status} ${await antwort.text()}`), { status: antwort.status });
  return antwort.status === 204 ? null : antwort.json();
}

async function offenesIssue(label) {
  const liste = await github(`/issues?state=open&labels=${encodeURIComponent(label)}&per_page=1`);
  return liste[0] ? { nummer: liste[0].number, body: liste[0].body || '' } : null;
}

async function vorigerLauf() {
  const lauf = await github(`/actions/runs/${GITHUB_RUN_ID}`);
  const liste = await github(`/actions/workflows/${lauf.workflow_id}/runs?status=completed&per_page=10`);
  const vorher = liste.workflow_runs.find((r) => r.id !== lauf.id && ['success', 'failure'].includes(r.conclusion));
  return vorher ? { fehlgeschlagen: vorher.conclusion === 'failure', start: new Date(vorher.run_started_at || vorher.created_at) } : null;
}

async function labelSicherstellen(name) {
  const farbe = name === LABEL_AUSFALL ? 'd73a4a' : 'fbca04';
  try { await github('/labels', { methode: 'POST', daten: { name, color: farbe } }); } catch (e) { if (e.status !== 422) throw e; }
}

const jetzt = new Date();
const host = new URL(adresse).hostname;
const fehler = await pruefeSeite(adresse);

let zertifikatTage = null;
if (adresse.startsWith('https://')) {
  try {
    const bis = await zertifikatGueltigBis(host);
    zertifikatTage = (bis - jetzt) / 86_400_000;
    console.log(`Zertifikat gültig bis ${bis.toISOString()} (${Math.floor(zertifikatTage)} Tage)`);
  } catch (e) {
    // Nicht erreichbar oder ungültig: Das deckt schon die Seitenprüfung ab.
    console.log(`Zertifikat nicht prüfbar: ${e.message}`);
  }
}

const aktionen = entscheide({
  fehler, jetzt, adresse, zertifikatTage,
  vorigerLauf: fehler.length ? await vorigerLauf() : null,
  ausfallIssue: await offenesIssue(LABEL_AUSFALL),
  zertifikatIssue: await offenesIssue(LABEL_ZERTIFIKAT),
  laufUrl: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`,
});

for (const a of aktionen) {
  if (a.art === 'oeffnen') {
    await labelSicherstellen(a.label);
    const issue = await github('/issues', { methode: 'POST', daten: { title: a.titel, body: a.body, labels: [a.label], ...(ZUWEISEN ? { assignees: [ZUWEISEN] } : {}) } });
    console.log(`Issue #${issue.number} geöffnet: ${a.titel}`);
  } else {
    await github(`/issues/${a.nummer}/comments`, { methode: 'POST', daten: { body: a.kommentar } });
    await github(`/issues/${a.nummer}`, { methode: 'PATCH', daten: { state: 'closed', state_reason: 'completed' } });
    console.log(`Issue #${a.nummer} geschlossen`);
  }
}

if (fehler.length) {
  for (const f of fehler) console.log(`::error::${f}`);
  process.exit(1);
}
console.log(`${adresse} ist erreichbar.`);
