# Elternbereich (Issue #30)

Die Eltern-Seite `/eltern.html` hat oben den **Elternbereich**. Dort melden sich Eltern mit ihrem eigenen Konto an. Das Tablet bleibt dabei als Kind angemeldet, beide Anmeldungen haben ein eigenes Cookie.

![Anmeldung im Elternbereich](elternbereich-anmelden.png)

Nach der Anmeldung zeigt die Seite für das verbundene Kind:

- **Eine Karte je Lernbereich** (Lese-Höhle, Schreib-Turm, Rechen-Mühle): welche Stufen geschafft sind, welche gerade geübt wird, wie viele Level gespielt wurden (insgesamt und in den letzten 7 Tagen), wie viel Prozent der Aufgaben in den letzten 10 Level ohne Fehler waren (mit Pfeil ↑/↓, sobald es 10 ältere Level zum Vergleich gibt), wie oft ein Hinweis nötig war und wann zuletzt gespielt wurde.
- **Die letzten 14 Tage** als Balken, gestapelt nach Lernbereich.
- **Bestes Ergebnis je Stufe** und **die letzten Level** wie bisher.

Mit mehreren verbundenen Kindern erscheint eine Auswahl; die Seite merkt sich das zuletzt gewählte Kind.

![Fortschritt je Lernbereich](elternbereich.png)

Unten unter **Dieses Gerät** stehen wie bisher die Anmeldung des Tablets, die Schalter für Vorlesen, Geräusche und Musik und das Zurücksetzen. Ohne Server (Spaß-Test mit `npm run spielen`) zeigt dieser Teil die Level nur dieses Geräts.

## Einrichten

Auf dem Server (siehe [Betrieb](../technik/betrieb.md#konten-anlegen)):

```sh
node server/konto.js anlegen Mama --rolle eltern
node server/konto.js verbinde Mama Lia
```

Schwierigkeit je einzelner Aufgabe (welche Wörter oder Rechnungen schwer fallen) kommt später; dafür speichert das Spiel heute noch keine Einzelaufgaben.
