-- Entwurf des Datenmodells für Blumental (PostgreSQL 16 oder neuer).
-- Grundlage für Issue #12; dort wird daraus die erste Migration.
--
-- Anlegen auf dem Host (einmalig, als postgres):
--   CREATE ROLE blumental LOGIN PASSWORD '...';
--   CREATE DATABASE blumental OWNER blumental;

CREATE TABLE konto (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            text        NOT NULL,
    passwort_hash   text        NOT NULL,                 -- Argon2id, nie das Passwort selbst
    rolle           text        NOT NULL CHECK (rolle IN ('kind', 'eltern')),
    erstellt_am     timestamptz NOT NULL DEFAULT now()
);
-- Namen ohne Rücksicht auf Groß- und Kleinschreibung eindeutig ("Lia" = "lia")
CREATE UNIQUE INDEX konto_name_eindeutig ON konto (lower(name));

-- Eltern sehen den Fortschritt ihrer Kinder (Issue #30)
CREATE TABLE eltern_kind (
    eltern_id   bigint NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    kind_id     bigint NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    PRIMARY KEY (eltern_id, kind_id)
);

-- Angemeldet bleiben: das Tablet hält ein zufälliges Token im Cookie,
-- hier steht nur dessen SHA-256-Hash.
CREATE TABLE sitzung (
    token_hash        bytea       PRIMARY KEY,
    konto_id          bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    erstellt_am       timestamptz NOT NULL DEFAULT now(),
    zuletzt_genutzt   timestamptz NOT NULL DEFAULT now(),
    ablauf            timestamptz NOT NULL,
    geraet            text                                  -- z. B. "Tablet Kinderzimmer", zur Übersicht
);
CREATE INDEX sitzung_konto ON sitzung (konto_id);

CREATE TABLE spielstand (
    konto_id         bigint      PRIMARY KEY REFERENCES konto (id) ON DELETE CASCADE,
    muenzen          integer     NOT NULL DEFAULT 0 CHECK (muenzen >= 0),
    aktualisiert_am  timestamptz NOT NULL DEFAULT now()
);

-- Bestes Ergebnis je Level (Welt, Dungeon, Sternestufe)
CREATE TABLE level_ergebnis (
    konto_id          bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    welt              text        NOT NULL,                -- z. B. 'welt-1'
    dungeon           text        NOT NULL CHECK (dungeon IN ('lesen', 'schreiben', 'rechnen')),
    sterne            smallint    NOT NULL CHECK (sterne BETWEEN 1 AND 3),
    beste_richtige    smallint    NOT NULL CHECK (beste_richtige >= 0),
    aufgaben          smallint    NOT NULL CHECK (aufgaben > 0),
    anzahl_gespielt   integer     NOT NULL DEFAULT 1 CHECK (anzahl_gespielt > 0),
    erstmals_geloest  timestamptz,                         -- für die Münzregel: nur beim ersten Lösen?
    aktualisiert_am   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (konto_id, welt, dungeon, sterne),
    CHECK (beste_richtige <= aufgaben)
);

-- Gekaufte Kiosk-Artikel (ab Phase 3)
CREATE TABLE inventar (
    konto_id     bigint      NOT NULL REFERENCES konto (id) ON DELETE CASCADE,
    artikel      text        NOT NULL,                     -- Id aus content/kiosk.json
    gekauft_am   timestamptz NOT NULL DEFAULT now(),
    angezogen    boolean     NOT NULL DEFAULT false,
    PRIMARY KEY (konto_id, artikel)
);
