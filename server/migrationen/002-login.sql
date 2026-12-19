-- Login (Issue #13): Münzen aus dem Browser höchstens einmal je Konto übernehmen.
ALTER TABLE spielstand ADD COLUMN uebernommen_am timestamptz;

-- Das Testkonto ohne Passwort aus #12 gibt es nicht mehr
DELETE FROM konto WHERE passwort_hash = '!kein-login';
