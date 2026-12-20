# Tor zu Welt 2 (Issue #32)

Blumental hat 9 Sterne (3 Dungeons × 3 Stufen). Das Tor oben im Zaun öffnet sich ab **8 Sternen** (80 %, aufgerundet, `"sterneProzent": 80` in `welt-1.json`).

- Neben dem Tor steht immer der Stand, z. B. „★ 5/8“. Tippt sie das Tor an, sagt das Schild, wie viele Sterne noch fehlen. Mit automatischem Vorlesen wird das auch gesprochen.
- Solange die Dungeons im Pilzwald noch im Bau sind, bleibt das Tor auch mit 8 Sternen zu (`"bereit": false` in `welt-2.json`). Dann zeigt es „★ 8/8 🚧“ und „Der Pilzwald wird noch gebaut.“ Mit Issue #34 wird `bereit` auf `true` gestellt.
- Geht das Tor auf, gibt es einmal je Gerät eine kleine Feier: Fanfare, Torflügel, Funken und das Schild „Das Tor ist offen!“ mit ▶ (`lernspiel-tor-gefeiert`).
- Die Sterne kommen aus dem Spielstand (vom Server und vom Gerät), wie die Sterne an den Eingängen.
- Das Spiel startet in der Welt, in der sie zuletzt war (`lernspiel-welt`), aber nur, wenn das Tor dorthin offen ist. `?welt=2` bleibt zum Ausprobieren.

![Tor noch zu](tor-noch-zu.png)

![Tor geht auf](tor-offen.png)

Logik ohne Phaser: `src/spielstand/tor.js`, geprüft von `tools/spielstand/pruefe-tor.mjs` (in `npm test`).
