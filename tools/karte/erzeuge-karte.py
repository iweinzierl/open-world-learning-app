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


def pruefe_erreichbar(karte, orte, begehbar):
    start = orte["start"]["eingang"]
    gesehen = {start}
    schlange = deque([start])
    while schlange:
        x, y = schlange.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) not in gesehen and ist(karte, nx, ny, begehbar, False):
                gesehen.add((nx, ny))
                schlange.append((nx, ny))
    for ort, daten in orte.items():
        if daten["eingang"] not in gesehen:
            fehler(f"Der Ort '{ort}' ist vom Start aus nicht erreichbar.")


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

    tiled = {
        "type": "map", "version": "1.10", "tiledversion": "1.10.2",
        "orientation": "orthogonal", "renderorder": "right-down", "infinite": False,
        "width": BREITE, "height": HOEHE, "tilewidth": KACHEL, "tileheight": KACHEL,
        "nextlayerid": 7, "nextobjectid": len(objekt_liste) + 1,
        "properties": [{"name": "welt", "type": "string", "value": welt["id"]}],
        "tilesets": [{
            "firstgid": 1, "name": "kenney-roguelike-base", "image": SHEET_BILD,
            "imagewidth": 968, "imageheight": 526, "tilewidth": KACHEL, "tileheight": KACHEL,
            "margin": 0, "spacing": 1, "columns": SHEET_SPALTEN,
            "tilecount": SHEET_SPALTEN * SHEET_ZEILEN,
        }],
        "layers": [
            dict(kachel_ebene("boden", boden), id=1),
            dict(kachel_ebene("wege", wege), id=2),
            dict(kachel_ebene("objekte", objekte), id=3),
            dict(kachel_ebene("details", details), id=4),
            dict(kachel_ebene("kollision", kollision, sichtbar=False), id=5),
            {"type": "objectgroup", "id": 6, "name": "orte", "x": 0, "y": 0, "opacity": 1,
             "visible": True, "draworder": "topdown", "objects": objekt_liste},
        ],
    }
    ziel.write_text(json.dumps(tiled, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Karte geschrieben: {ziel.relative_to(REPO)} ({len(objekt_liste)} Orte, alle erreichbar)")


def main():
    gewuenscht = sys.argv[1:] or list(WELTEN)
    for welt_id in gewuenscht:
        if welt_id not in WELTEN:
            fehler(f"Unbekannte Welt '{welt_id}'. Bekannt: {', '.join(WELTEN)}")
        erzeuge(welt_id)


if __name__ == "__main__":
    main()
