#!/usr/bin/env python3
"""Erzeugt die Tiled-Karten der Welten aus ihren Textskizzen.

Aufruf im Repo-Ordner:
    python3 tools/karte/erzeuge-karte.py            # alle Welten
    python3 tools/karte/erzeuge-karte.py welt-2     # nur eine

Liest  content/welten/<welt>-karte.txt  und  content/welten/<welt>.json
und schreibt  content/welten/<welt>-karte.json  (Tiled-JSON, lädt direkt in Phaser).
Welt 1 ist Blumental, Welt 2 der Pilzwald (Issue #33). Jede Welt hat unten
in WELTEN ihre eigene Legende: Boden, Wasser, Weg, Dinge und Gebäude.

Das Script prüft außerdem, dass jeder Ort vom Start aus über begehbare
Felder erreichbar ist, und bricht sonst mit einer Fehlermeldung ab.

Gibt es  content/welten/<welt>-winter.txt  (Issue #82), kommen unsichtbare Winter-Ebenen
dazu: Schnee, verschneite Bäume, eine Kollision mit Schneemann und Geschenk und die
Objektgruppe "winter". Das Spiel zeigt sie nur im Zeitraum aus <welt>.json.
Nur Python 3, keine Zusatzpakete.
"""

import json
import sys
from collections import deque
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]

BREITE, HOEHE = 24, 16
KACHEL = 16

# Spritesheet: Kenney Roguelike Base Pack, 57 Spalten x 31 Zeilen, 1 Pixel Abstand
SHEET_BILD = "../../assets/grafik/kenney-roguelike-base/roguelikeSheet_transparent.png"
SHEET_SPALTEN, SHEET_ZEILEN = 57, 31


def gid(spalte, zeile):
    """Tiled-Kachelnummer (1-basiert) für Spalte/Zeile im Spritesheet."""
    return zeile * SHEET_SPALTEN + spalte + 1


# Einzelne Kacheln (Spalte, Zeile im Spritesheet)
WIESE = (5, 0)
BLUMEN = (3, 7)
BRUECKE = (1, 26)
LAUBBAUM = (13, 9)
TANNE = (16, 9)
FELSEN = (54, 19)
ZAUN = (48, 23)
# Bach: 3x3-Satz mit Ufer (Spalten 2-4, Zeilen 0-2)
BACH_SPALTE0, BACH_ZEILE0 = 2, 0
# Sandweg: 3x3-Satz mit Rand (Spalten 7-9, Zeilen 9-11)
WEG_SPALTE0, WEG_ZEILE0 = 7, 9
# Schnee (Issue #82): heller 3x3-Satz mit abgerundetem Rand (Spalten 44-46, Zeilen 25-27).
# Nachgesehen im Blatt: die Mitte (45, 26) ist ganz deckend hellgrau-weiß (227, 227, 227),
# die Randkacheln sind an ihrer Außenseite durchsichtig, dort scheint die Wiese durch.
SCHNEE_SPALTE0, SCHNEE_ZEILE0 = 44, 25

# Gebäude: Zeilen von oben nach unten; jede Kachel ist eine Liste von Ebenen
# (unten zuerst). None = nichts zeichnen. Die Tür liegt unten in der Mitte.
HOLZWAND = (34, 17)
STEINWAND = (27, 17)
DACH_BRAUN = [(24, 21), (25, 21), (26, 21)], [(24, 23), (25, 23), (26, 23)]
DACH_GRAU = [(31, 21), (32, 21), (33, 21)], [(31, 23), (32, 23), (33, 23)]
HOLZTUER = (32, 0)
STEINTUER = (33, 2)
FENSTER_HOLZ = (42, 1)
FENSTER_STEIN = (41, 1)


def dach(teile):
    return [[[k]] for k in teile[0]], [[[k]] for k in teile[1]]


def _haus():
    oben, unten = dach(DACH_BRAUN)
    return [
        [k[0] for k in oben],
        [k[0] for k in unten],
        [[HOLZWAND, FENSTER_HOLZ], [HOLZWAND, HOLZTUER], [HOLZWAND, FENSTER_HOLZ]],
    ]


def _turm():
    oben, unten = dach(DACH_GRAU)
    return [
        [k[0] for k in oben],
        [k[0] for k in unten],
        [[STEINWAND], [STEINWAND, FENSTER_STEIN], [STEINWAND]],
        [[STEINWAND, FENSTER_STEIN], [STEINWAND, STEINTUER], [STEINWAND, FENSTER_STEIN]],
    ]


def _muehle():
    oben, unten = dach(DACH_BRAUN)
    return [
        [None, None] + [k[0] for k in oben],
        [[(41, 18)], [(42, 18)]] + [k[0] for k in unten],
        [[(41, 19)], [(42, 19)], [HOLZWAND, FENSTER_HOLZ], [HOLZWAND, HOLZTUER], [HOLZWAND, FENSTER_HOLZ]],
    ]


GEBAEUDE_WELT_1 = {
    "H": {"ort": "start", "groesse": (3, 3), "kacheln": _haus(), "tuer_spalte": 1},
    "K": {
        "ort": "kiosk",
        "groesse": (3, 2),
        "kacheln": [
            [[(10, 2)], [(10, 2)], [(10, 2)]],
            [[(10, 4)], [(11, 4)], [(12, 4)]],
        ],
        "tuer_spalte": 1,
    },
    "L": {
        "ort": "dungeon-lesen",
        "groesse": (3, 2),
        "kacheln": [
            [[(54, 21)], [(55, 21)], [(56, 21)]],
            [[(55, 22)], [(36, 1)], [(56, 22)]],
        ],
        "tuer_spalte": 1,
    },
    "S": {"ort": "dungeon-schreiben", "groesse": (3, 4), "kacheln": _turm(), "tuer_spalte": 1},
    "M": {"ort": "dungeon-rechnen", "groesse": (5, 3), "kacheln": _muehle(), "tuer_spalte": 3},
    "G": {
        "ort": "tor-welt-2",
        "groesse": (2, 1),
        "kacheln": [[[(45, 23)], [(46, 23)]]],
        "tuer_spalte": 0,
    },
}

# ---------- Welt 2: Pilzwald (Issue #33) ----------
WALDBODEN = (11, 11)
LAUB = (0, 18)
BLATT = (43, 23)
PILZ = (48, 6)
HERBSTBAUM = (14, 10)
GRUENER_BAUM = (13, 10)
WALDTANNE = (18, 10)
BRAUNER_FELS = (54, 19)
STEIN_IM_WASSER = (55, 21)
BIBERSTAMM = (53, 18)
# Heller Waldweg: 3x3-Satz mit Rand (Spalten 7-9, Zeilen 21-23)
WALDWEG_SPALTE0, WALDWEG_ZEILE0 = 7, 21


def _baumhaus():
    oben, unten = dach(DACH_BRAUN)
    krone = (15, 9)
    return [
        [[krone], [krone], [krone]],
        [k[0] for k in oben],
        [k[0] for k in unten],
        [[HOLZWAND, FENSTER_HOLZ], [HOLZWAND, HOLZTUER], [HOLZWAND, FENSTER_HOLZ]],
    ]


GEBAEUDE_WELT_2 = {
    "H": {
        "ort": "start",
        "groesse": (2, 2),
        "kacheln": [[[(48, 10)], [(49, 10)]], [[(48, 11)], [(49, 11)]]],
        "tuer_spalte": 0,
    },
    "K": {
        "ort": "kiosk",
        "groesse": (3, 2),
        "kacheln": [
            [[(11, 2)], [(11, 2)], [(11, 2)]],
            [[(10, 4)], [(11, 4)], [(12, 4)]],
        ],
        "tuer_spalte": 1,
    },
    "L": {
        "ort": "dungeon-lesen",
        "groesse": (3, 2),
        "kacheln": [
            [[(54, 20)], [(55, 20)], [(56, 20)]],
            [[(55, 22)], [(36, 1)], [(56, 22)]],
        ],
        "tuer_spalte": 1,
    },
    "S": {"ort": "dungeon-schreiben", "groesse": (3, 4), "kacheln": _baumhaus(), "tuer_spalte": 1},
    "M": {
        "ort": "dungeon-rechnen",
        "groesse": (3, 2),
        "kacheln": [
            [[(24, 23)], [(25, 23)], [(26, 23)]],
            [[HOLZWAND, FENSTER_HOLZ], [HOLZWAND, HOLZTUER], [HOLZWAND, FENSTER_HOLZ]],
        ],
        "tuer_spalte": 1,
    },
    "G": {
        "ort": "tor-welt-1",
        "groesse": (2, 1),
        "kacheln": [[[(45, 23)], [(46, 23)]]],
        "tuer_spalte": 0,
    },
}

# Legende je Welt.
#   boden:     Kachel für alle Felder ohne eigenen Boden
#   bodenarten: Zeichen mit anderem Boden (z. B. Blumen, Laub)
#   wasser:    Zeichen auf Wasser (Ufer wird passend gewählt), Satz-Ursprung im Spritesheet;
#              wasser_ohne_ufer: stattdessen überall dieselbe Wasserkachel
#   weg:       Zeichen und Satz-Ursprung des Weges, bruecke: Zeichen und Kachel
#   deko:      begehbare Dinge auf dem Boden (Pilze, Blätter)
#   dinge:     nicht begehbare Dinge (Bäume, Felsen, Zaun, Steine im Fluss)
#   winter_baeume: im Schnee (<welt>-winter.txt) wird aus diesen Dingen ein anderes (Issue #82)
WELTEN = {
    "welt-1": {
        "boden": WIESE,
        "bodenarten": {",": BLUMEN},
        "wasser": ("~#", (BACH_SPALTE0, BACH_ZEILE0)),
        "weg": ("=", (WEG_SPALTE0, WEG_ZEILE0)),
        "bruecke": ("#", BRUECKE),
        "deko": {},
        "dinge": {"T": LAUBBAUM, "P": TANNE, "R": FELSEN, "Z": ZAUN},
        "gebaeude": GEBAEUDE_WELT_1,
        # Im Schnee (Issue #82) werden Laubbäume zu Tannen
        "winter_baeume": {"T": TANNE},
    },
    "welt-2": {
        "boden": WALDBODEN,
        "bodenarten": {",": LAUB},
        "wasser": ("~#oD", (BACH_SPALTE0, BACH_ZEILE0)),
        "wasser_ohne_ufer": (0, 0),  # das Ufer der Bach-Kacheln ist hellgrün und passt nicht zum Waldboden
        "weg": ("=", (WALDWEG_SPALTE0, WALDWEG_ZEILE0)),
        "bruecke": ("#", BRUECKE),
        "deko": {"m": PILZ, "l": BLATT},
        "dinge": {
            "T": HERBSTBAUM, "U": GRUENER_BAUM, "P": WALDTANNE, "R": BRAUNER_FELS, "Z": ZAUN,
            "o": STEIN_IM_WASSER, "D": BIBERSTAMM,
        },
        "gebaeude": GEBAEUDE_WELT_2,
    },
}


def begehbar_fuer(legende):
    """Wiese/Boden, Bodenarten, Deko, Weg und Brücke sind begehbar."""
    return set(".") | set(legende["bodenarten"]) | set(legende["deko"]) | set(legende["weg"][0]) | set(legende["bruecke"][0])


def einfach_fuer(legende):
    return begehbar_fuer(legende) | set(legende["wasser"][0]) | set(legende["dinge"])


def fehler(text):
    sys.exit("Fehler: " + text)


def lies_skizze(skizze, legende):
    einfach = einfach_fuer(legende)
    gebaeude = legende["gebaeude"]
    zeilen = skizze.read_text(encoding="utf-8").split("\n")
    karte = []
    for zeile in zeilen:
        if zeile.strip() == "---":
            break
        karte.append(zeile)
    if len(karte) != HOEHE:
        fehler(f"Die Skizze hat {len(karte)} Zeilen, erwartet sind {HOEHE}.")
    for y, zeile in enumerate(karte):
        if len(zeile) != BREITE:
            fehler(f"Zeile {y + 1} hat {len(zeile)} Zeichen, erwartet sind {BREITE}.")
        for x, z in enumerate(zeile):
            if z not in einfach and z not in gebaeude:
                fehler(f"Unbekanntes Zeichen '{z}' in Zeile {y + 1}, Spalte {x + 1}.")
    return karte


def finde_gebaeude(karte, legende):
    gefunden = {}
    for buchstabe, info in legende["gebaeude"].items():
        felder = [(x, y) for y in range(HOEHE) for x in range(BREITE) if karte[y][x] == buchstabe]
        if not felder:
            fehler(f"Ort '{buchstabe}' ({info['ort']}) fehlt in der Skizze.")
        x0 = min(x for x, _ in felder)
        y0 = min(y for _, y in felder)
        b, h = info["groesse"]
        erwartet = {(x0 + dx, y0 + dy) for dx in range(b) for dy in range(h)}
        if set(felder) != erwartet:
            fehler(f"Ort '{buchstabe}' muss genau ein Block von {b} x {h} Feldern sein.")
        gefunden[buchstabe] = (x0, y0)
    return gefunden


def ist(karte, x, y, zeichen, rand):
    if not (0 <= x < BREITE and 0 <= y < HOEHE):
        return rand
    return karte[y][x] in zeichen


def randkachel(karte, x, y, zeichen, rand, spalte0, zeile0):
    """Wählt aus einem 3x3-Satz die passende Rand- oder Mittelkachel."""
    links = ist(karte, x - 1, y, zeichen, rand)
    rechts = ist(karte, x + 1, y, zeichen, rand)
    oben = ist(karte, x, y - 1, zeichen, rand)
    unten = ist(karte, x, y + 1, zeichen, rand)
    dx = 1 if links == rechts else (0 if not links else 2)
    dy = 1 if oben == unten else (0 if not oben else 2)
    return (spalte0 + dx, zeile0 + dy)


def baue_ebenen(karte, gebaeude, legende):
    leer = lambda: [0] * (BREITE * HOEHE)
    boden, wege, objekte, details, kollision = leer(), leer(), leer(), leer(), leer()
    wasser, (wasser_spalte0, wasser_zeile0) = legende["wasser"]
    weg, (weg_spalte0, weg_zeile0) = legende["weg"]
    bruecke, bruecke_kachel = legende["bruecke"]
    begehbar = begehbar_fuer(legende)
    for y in range(HOEHE):
        for x in range(BREITE):
            i = y * BREITE + x
            z = karte[y][x]
            if z in wasser and legende.get("wasser_ohne_ufer"):
                boden[i] = gid(*legende["wasser_ohne_ufer"])
            elif z in wasser:
                boden[i] = gid(*randkachel(karte, x, y, wasser, True, wasser_spalte0, wasser_zeile0))
            elif z in legende["bodenarten"]:
                boden[i] = gid(*legende["bodenarten"][z])
            else:
                boden[i] = gid(*legende["boden"])
            if z in weg:
                wege[i] = gid(*randkachel(karte, x, y, weg, False, weg_spalte0, weg_zeile0))
            elif z in bruecke:
                wege[i] = gid(*bruecke_kachel)
            elif z in legende["deko"]:
                wege[i] = gid(*legende["deko"][z])
            elif z in legende["dinge"]:
                objekte[i] = gid(*legende["dinge"][z])
            if z not in begehbar:
                kollision[i] = gid(*WIESE)
    for buchstabe, (x0, y0) in gebaeude.items():
        for dy, reihe in enumerate(legende["gebaeude"][buchstabe]["kacheln"]):
            for dx, stapel in enumerate(reihe):
                if not stapel:
                    continue
                i = (y0 + dy) * BREITE + (x0 + dx)
                objekte[i] = gid(*stapel[0])
                if len(stapel) > 1:
                    details[i] = gid(*stapel[1])
    return boden, wege, objekte, details, kollision


def eingaenge(karte, gebaeude, legende):
    ergebnis = {}
    begehbar = begehbar_fuer(legende)
    for buchstabe, (x0, y0) in gebaeude.items():
        info = legende["gebaeude"][buchstabe]
        b, h = info["groesse"]
        tx, ty = x0 + info["tuer_spalte"], y0 + h - 1
        ex, ey = tx, ty + 1
        if not ist(karte, ex, ey, begehbar, False):
            fehler(f"Vor der Tür von '{buchstabe}' ({info['ort']}) liegt kein begehbares Feld.")
        ergebnis[info["ort"]] = {
            "tuer": (tx, ty), "eingang": (ex, ey), "oben": y0, "links": x0, "groesse": (b, h),
        }
    return ergebnis


def pruefe_erreichbar(karte, orte, begehbar, gesperrt=frozenset(), weitere=None, wann=""):
    """Alle Orte (und weitere Ziele) vom Start aus erreichbar; gesperrt: zusätzlich blockierte Felder."""
    start = orte["start"]["eingang"]
    gesehen = {start}
    schlange = deque([start])
    while schlange:
        x, y = schlange.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) not in gesehen and (nx, ny) not in gesperrt and ist(karte, nx, ny, begehbar, False):
                gesehen.add((nx, ny))
                schlange.append((nx, ny))
    ziele = {ort: daten["eingang"] for ort, daten in orte.items()}
    ziele.update(weitere or {})
    for ziel, feld in ziele.items():
        if feld not in gesehen:
            fehler(f"Der Ort '{ziel}' ist vom Start aus nicht erreichbar{wann}.")


# ---------- Winter (Issue #82) ----------
WINTER_ZEICHEN = ".*sg"


def lies_winter(datei, karte, legende, orte):
    """Liest die Schnee-Skizze und prüft sie gegen die Karte. Liefert (schnee, schneemann, geschenk):
    schnee ist die Menge der verschneiten Felder, die beiden anderen sind Felder (x, y)."""
    zeilen = []
    for zeile in datei.read_text(encoding="utf-8").split("\n"):
        if zeile.strip() == "---":
            break
        zeilen.append(zeile)
    name = datei.name
    if len(zeilen) != HOEHE:
        fehler(f"{name} hat {len(zeilen)} Zeilen, erwartet sind {HOEHE}.")
    for y, zeile in enumerate(zeilen):
        if len(zeile) != BREITE:
            fehler(f"{name}: Zeile {y + 1} hat {len(zeile)} Zeichen, erwartet sind {BREITE}.")
        for x, z in enumerate(zeile):
            if z not in WINTER_ZEICHEN:
                fehler(f"{name}: unbekanntes Zeichen '{z}' in Zeile {y + 1}, Spalte {x + 1}.")
    felder = {z: [(x, y) for y in range(HOEHE) for x in range(BREITE) if zeilen[y][x] == z] for z in "sg"}
    for z, was in (("s", "Schneemann"), ("g", "Geschenk")):
        if len(felder[z]) != 1:
            fehler(f"{name}: genau ein '{z}' ({was}) erwartet, gefunden {len(felder[z])}.")
    schneemann, geschenk = felder["s"][0], felder["g"][0]

    verboten = set(legende["wasser"][0]) | set(legende["bruecke"][0]) | set(legende["gebaeude"])
    wiese = set(".") | set(legende["bodenarten"])
    eingang_felder = {daten["eingang"] for daten in orte.values()}
    for y in range(HOEHE):
        for x in range(BREITE):
            if zeilen[y][x] != "." and karte[y][x] in verboten:
                fehler(f"{name}: '{zeilen[y][x]}' in Zeile {y + 1}, Spalte {x + 1} liegt auf Bach, Brücke oder Gebäude.")
    for (x, y), was in ((schneemann, "Schneemann"), (geschenk, "Geschenk")):
        if karte[y][x] not in wiese:
            fehler(f"{name}: {was} in Zeile {y + 1}, Spalte {x + 1} muss auf Wiese oder Blumen stehen.")
        if (x, y) in eingang_felder:
            fehler(f"{name}: {was} in Zeile {y + 1}, Spalte {x + 1} steht vor der Tür eines Ortes.")

    nachbarn = lambda x, y: ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))
    sx, sy = schneemann
    if not any(ist(zeilen, nx, ny, "*", False) for nx, ny in nachbarn(sx, sy)):
        fehler(f"{name}: neben dem Schneemann (Zeile {sy + 1}, Spalte {sx + 1}) liegt kein Schnee.")
    gx, gy = geschenk
    if (gx, gy + 1) == schneemann or not ist(karte, gx, gy + 1, begehbar_fuer(legende), False):
        fehler(f"{name}: unter dem Geschenk (Zeile {gy + 2}, Spalte {gx + 1}) liegt kein begehbares Feld.")

    schnee = {(x, y) for y in range(HOEHE) for x in range(BREITE) if zeilen[y][x] in "*s"}
    # Das Geschenk liegt nur im Schnee, wenn daneben Schnee liegt; allein auf der Wiese
    # sähe ein einzelnes Schneefeld darunter wie ein Kasten aus.
    if any(f in schnee for f in nachbarn(gx, gy)):
        schnee.add(geschenk)
    return schnee, schneemann, geschenk


def baue_winter(karte, legende, schnee, schneemann, geschenk, objekte, kollision):
    """Ebenen für den Winter: Schneeboden, Objekte mit verschneiten Bäumen, Kollision mit Schneemann und Geschenk."""
    raster = ["".join("*" if (x, y) in schnee else "." for x in range(BREITE)) for y in range(HOEHE)]
    winter_boden = [0] * (BREITE * HOEHE)
    winter_objekte = list(objekte)
    winter_kollision = list(kollision)
    baeume = legende.get("winter_baeume", {})
    for x, y in schnee:
        i = y * BREITE + x
        winter_boden[i] = gid(*randkachel(raster, x, y, "*", False, SCHNEE_SPALTE0, SCHNEE_ZEILE0))
        if karte[y][x] in baeume:
            winter_objekte[i] = gid(*baeume[karte[y][x]])
    for x, y in (schneemann, geschenk):
        winter_kollision[y * BREITE + x] = gid(*WIESE)
    return winter_boden, winter_objekte, winter_kollision


def punkt(nummer, name, feld, eigenschaften=()):
    x, y = feld
    return {
        "id": nummer, "name": name, "type": name,
        "x": x * KACHEL + KACHEL // 2, "y": y * KACHEL + KACHEL // 2,
        "width": 0, "height": 0, "point": True, "rotation": 0, "visible": True,
        "properties": list(eigenschaften),
    }


def kachel_ebene(name, daten, sichtbar=True):
    return {
        "type": "tilelayer", "name": name, "x": 0, "y": 0,
        "width": BREITE, "height": HOEHE, "opacity": 1, "visible": sichtbar,
        "data": daten,
    }


def erzeuge(welt_id):
    legende = WELTEN[welt_id]
    skizze = REPO / f"content/welten/{welt_id}-karte.txt"
    ziel = REPO / f"content/welten/{welt_id}-karte.json"
    karte = lies_skizze(skizze, legende)
    welt = json.loads((REPO / f"content/welten/{welt_id}.json").read_text(encoding="utf-8"))
    namen = {o["id"]: o for o in welt["orte"]}
    gebaeude = finde_gebaeude(karte, legende)
    orte = eingaenge(karte, gebaeude, legende)
    pruefe_erreichbar(karte, orte, begehbar_fuer(legende))
    boden, wege, objekte, details, kollision = baue_ebenen(karte, gebaeude, legende)
    winter_datei = REPO / f"content/welten/{welt_id}-winter.txt"
    winter = None
    if winter_datei.exists():
        if not welt.get("winter", {}).get("geschenk"):
            fehler(f"{welt_id}.json braucht winter.geschenk, weil es {winter_datei.name} gibt.")
        schnee, schneemann, geschenk = lies_winter(winter_datei, karte, legende, orte)
        eingang = (geschenk[0], geschenk[1] + 1)
        pruefe_erreichbar(karte, orte, begehbar_fuer(legende), gesperrt={schneemann, geschenk},
                          weitere={"geschenk": eingang}, wann=" (im Winter)")
        winter = (schnee, schneemann, geschenk, eingang)

    objekt_liste = []
    for nummer, (ort, daten) in enumerate(sorted(orte.items()), start=1):
        if ort not in namen:
            fehler(f"Ort '{ort}' fehlt in {welt_id}.json.")
        ex, ey = daten["eingang"]
        tx, ty = daten["tuer"]
        objekt_liste.append({
            "id": nummer, "name": ort, "type": namen[ort]["art"],
            "x": ex * KACHEL + KACHEL // 2, "y": ey * KACHEL + KACHEL // 2,
            "width": 0, "height": 0, "point": True, "rotation": 0, "visible": True,
            "properties": [
                {"name": "titel", "type": "string", "value": namen[ort]["name"]},
                {"name": "tuer_x", "type": "int", "value": tx},
                {"name": "tuer_y", "type": "int", "value": ty},
                {"name": "oben_y", "type": "int", "value": daten["oben"]},
                # Bereich des Gebäudes in Kacheln: Antippen dort führt zur Tür
                {"name": "links_x", "type": "int", "value": daten["links"]},
                {"name": "breite", "type": "int", "value": daten["groesse"][0]},
                {"name": "hoehe", "type": "int", "value": daten["groesse"][1]},
            ],
        })

    ebenen = [
        dict(kachel_ebene("boden", boden), id=1),
        dict(kachel_ebene("wege", wege), id=2),
        dict(kachel_ebene("objekte", objekte), id=3),
        dict(kachel_ebene("details", details), id=4),
        dict(kachel_ebene("kollision", kollision, sichtbar=False), id=5),
        {"type": "objectgroup", "id": 6, "name": "orte", "x": 0, "y": 0, "opacity": 1,
         "visible": True, "draworder": "topdown", "objects": objekt_liste},
    ]
    naechste_ebene, naechstes_objekt = 7, len(objekt_liste) + 1
    if winter:
        schnee, schneemann, geschenk, eingang = winter
        winter_boden, winter_objekte, winter_kollision = baue_winter(
            karte, legende, schnee, schneemann, geschenk, objekte, kollision)
        # Alle unsichtbar, damit tools/karte-vorschau.html die Karte wie bisher zeigt; das Spiel schaltet sie an.
        # Phaser zeichnet in der Reihenfolge der Liste: Schnee direkt über dem Boden, unter den Wegen.
        ebenen.insert(1, dict(kachel_ebene("winter-boden", winter_boden, sichtbar=False), id=7))
        ebenen.insert(4, dict(kachel_ebene("winter-objekte", winter_objekte, sichtbar=False), id=8))
        ebenen.insert(7, dict(kachel_ebene("winter-kollision", winter_kollision, sichtbar=False), id=9))
        n = naechstes_objekt
        ebenen.append({
            "type": "objectgroup", "id": 10, "name": "winter", "x": 0, "y": 0, "opacity": 1,
            "visible": False, "draworder": "topdown", "objects": [
                punkt(n, "schneemann", schneemann),
                punkt(n + 1, "geschenk", geschenk, [
                    {"name": "geschenk", "type": "string", "value": welt["winter"]["geschenk"]["id"]},
                    {"name": "eingang_x", "type": "int", "value": eingang[0]},
                    {"name": "eingang_y", "type": "int", "value": eingang[1]},
                ]),
            ],
        })
        naechste_ebene, naechstes_objekt = 11, n + 2

    tiled = {
        "type": "map", "version": "1.10", "tiledversion": "1.10.2",
        "orientation": "orthogonal", "renderorder": "right-down", "infinite": False,
        "width": BREITE, "height": HOEHE, "tilewidth": KACHEL, "tileheight": KACHEL,
        "nextlayerid": naechste_ebene, "nextobjectid": naechstes_objekt,
        "properties": [{"name": "welt", "type": "string", "value": welt["id"]}],
        "tilesets": [{
            "firstgid": 1, "name": "kenney-roguelike-base", "image": SHEET_BILD,
            "imagewidth": 968, "imageheight": 526, "tilewidth": KACHEL, "tileheight": KACHEL,
            "margin": 0, "spacing": 1, "columns": SHEET_SPALTEN,
            "tilecount": SHEET_SPALTEN * SHEET_ZEILEN,
        }],
        "layers": ebenen,
    }
    ziel.write_text(json.dumps(tiled, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    extra = ", Winter mit Schneemann und Geschenk" if winter else ""
    print(f"Karte geschrieben: {ziel.relative_to(REPO)} ({len(objekt_liste)} Orte, alle erreichbar{extra})")


def main():
    gewuenscht = sys.argv[1:] or list(WELTEN)
    for welt_id in gewuenscht:
        if welt_id not in WELTEN:
            fehler(f"Unbekannte Welt '{welt_id}'. Bekannt: {', '.join(WELTEN)}")
        erzeuge(welt_id)


if __name__ == "__main__":
    main()
