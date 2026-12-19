// Anmeldeseite (Issue #13): ein HTML-Formular über dem Spiel, damit Tastatur und Passwort-Manager
// des Tablets funktionieren. Füllt meist ein Elternteil einmal aus, danach bleibt das Tablet angemeldet.

const TEXTE = {
  falsch: 'Name oder Passwort stimmt nicht.',
  warten: 'Zu viele Versuche. Bitte eine Minute warten.',
  netz: 'Der Server antwortet gerade nicht. Bitte WLAN prüfen und noch einmal versuchen.',
};

// Kurzer Name fürs Gerät, nur zur Übersicht im Konto (kein Fingerabdruck)
export function geraetName(ua = globalThis.navigator?.userAgent || '') {
  if (/iPad|Macintosh.*Mobile/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet';
  if (/iPhone/.test(ua)) return 'iPhone';
  return 'Browser';
}

// Zeigt die Seite, bis versuche(name, passwort, geraet) ein Konto liefert; gibt das Konto zurück.
export function zeigeAnmeldung(versuche, dokument = document) {
  return new Promise((fertig) => {
    const seite = dokument.createElement('div');
    seite.id = 'anmeldung';
    seite.innerHTML = `
      <form autocomplete="on">
        <img src="icons/icon-192.png" alt="" width="96" height="96">
        <h1>Blumental</h1>
        <label>Name <input name="name" autocomplete="username" autocapitalize="words" autocorrect="off" spellcheck="false" required maxlength="40"></label>
        <label>Passwort <input name="passwort" type="password" autocomplete="current-password" required maxlength="200"></label>
        <p class="fehler" role="alert" hidden></p>
        <button type="submit">Anmelden</button>
      </form>`;
    dokument.body.append(seite);
    const formular = seite.querySelector('form');
    const fehler = seite.querySelector('.fehler');
    const knopf = seite.querySelector('button');
    formular.name.focus();

    formular.addEventListener('submit', async (ereignis) => {
      ereignis.preventDefault();
      knopf.disabled = true; // nur während die Anfrage läuft
      fehler.hidden = true;
      const ergebnis = await versuche(formular.name.value.trim(), formular.passwort.value, geraetName());
      knopf.disabled = false;
      if (ergebnis.ok) {
        seite.remove();
        fertig(ergebnis.konto);
        return;
      }
      fehler.textContent = TEXTE[ergebnis.grund] ?? TEXTE.netz;
      fehler.hidden = false;
      if (ergebnis.grund === 'falsch') {
        formular.passwort.value = '';
        formular.passwort.focus();
      }
    });
  });
}
