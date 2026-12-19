-- Erste Migration (Issue #12), aus dem Entwurf des Datenmodells in Issue #5.
-- Änderungen gegenüber dem Entwurf: level_ergebnis zählt "ohne Fehler" statt "richtige",
-- erstmals_geloest entfällt (jede Wiederholung zählt), neu ist level_meldung.
-- Gespeichert wird nur, was das Spiel braucht: keine E-Mail, kein Geburtsdatum, keine IP-Adressen.

CREATE TABLE konto (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            text        NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    passwort_hash   text        NOT NULL,                 -- Argon2id (#13), nie das Passwort selbst
    rolle           text        NOT NULL CHECK (rolle IN ('kind', 'eltern')),
    erstellt_am     timestamptz NOT NULL DEFAULT now()
);
-- Namen ohne Rücksicht auf Groß- und Kleinschreibung eindeutig ("Lia" = "lia")
CREATE UNIQUE INDEX konto_name_eindeutig ON konto (lower(name));

-- Eltern sehen den Fortschritt ihrer Kinder (#30)
CREATE TABLE eltern_kind (
    eltern_id   bigint NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    kind_id     bigint NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    PRIMARY KEY (eltern_id, kind_id)
);

-- Angemeldet bleiben (#13): Das Tablet hält ein zufälliges Token im Cookie, hier steht nur dessen SHA-256-Hash.
CREATE TABLE sitzung (
    token_hash        bytea       PRIMARY KEY,
    konto_id          bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    erstellt_am       timestamptz NOT NULL DEFAULT now(),
    zuletzt_genutzt   timestamptz NOT NULL DEFAULT now(),
    ablauf            timestamptz NOT NULL,
    geraet            text CHECK (length(geraet) <= 60)    -- z. B. "Tablet Kinderzimmer", zur Übersicht
);
CREATE INDEX sitzung_konto ON sitzung (konto_id);

CREATE TABLE spielstand (
    konto_id         bigint      PRIMARY KEY REFERENCES konto (id) ON DELETE CASCADE,
    muenzen          integer     NOT NULL DEFAULT 0 CHECK (muenzen >= 0),
    aktualisiert_am  timestamptz NOT NULL DEFAULT now()
);

-- Bestes Ergebnis je Level (Welt, Dungeon, Sternestufe)
CREATE TABLE level_ergebnis (
    konto_id              bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    welt                  text        NOT NULL,
    dungeon               text        NOT NULL CHECK (dungeon IN ('lesen', 'schreiben', 'rechnen')),
    sterne                smallint    NOT NULL CHECK (sterne BETWEEN 1 AND 3),
    aufgaben              smallint    NOT NULL CHECK (aufgaben > 0),
    beste_erster_versuch  smallint    NOT NULL CHECK (beste_erster_versuch >= 0),
    anzahl_gespielt       integer     NOT NULL DEFAULT 1 CHECK (anzahl_gespielt > 0),
    aktualisiert_am       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (konto_id, welt, dungeon, sterne),
    CHECK (beste_erster_versuch <= aufgaben)
);

-- Jedes geschaffte Level einzeln. Die Id kommt aus dem Spiel: Eine doppelte Meldung zählt nur einmal.
CREATE TABLE level_meldung (
    konto_id        bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    meldung_id      text        NOT NULL CHECK (length(meldung_id) BETWEEN 8 AND 64),
    welt            text        NOT NULL,
    dungeon         text        NOT NULL CHECK (dungeon IN ('lesen', 'schreiben', 'rechnen')),
    sterne          smallint    NOT NULL CHECK (sterne BETWEEN 1 AND 3),
    aufgaben        smallint    NOT NULL CHECK (aufgaben > 0),
    erster_versuch  smallint    NOT NULL CHECK (erster_versuch >= 0),
    mit_hinweis     smallint    NOT NULL CHECK (mit_hinweis >= 0),
    muenzen         smallint    NOT NULL CHECK (muenzen >= 0),
    gemeldet_am     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (konto_id, meldung_id),
    CHECK (erster_versuch + mit_hinweis <= aufgaben)
);
CREATE INDEX level_meldung_zeit ON level_meldung (konto_id, gemeldet_am DESC);

-- Gekaufte Kiosk-Artikel (ab Phase 3)
CREATE TABLE inventar (
    konto_id     bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    artikel      text        NOT NULL,                     -- Id aus content/kiosk.json
    gekauft_am   timestamptz NOT NULL DEFAULT now(),
    angezogen    boolean     NOT NULL DEFAULT false,
    PRIMARY KEY (konto_id, artikel)
);
