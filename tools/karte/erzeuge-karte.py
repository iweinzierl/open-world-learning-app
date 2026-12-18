#!/usr/bin/env python3
"""Erzeugt die Tiled-Karte von Welt 1 aus der Textskizze.

Aufruf im Repo-Ordner:
    python3 tools/karte/erzeuge-karte.py

Liest  content/welten/welt-1-karte.txt  und  content/welten/welt-1.json
und schreibt  content/welten/welt-1-karte.json  (Tiled-JSON, lädt direkt in Phaser).

Das Script prüft außerdem, dass jeder Ort vom Start aus über begehbare
Felder erreichbar ist, und bricht sonst mit einer Fehlermeldung ab.
Nur Python 3, keine Zusatzpakete.
"""

import json
import sys
from collections import deque
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SKIZZE = REPO / "content/welten/welt-1-karte.txt"
WELT = REPO / "content/welten/welt-1.json"
ZIEL = REPO / "content/welten/welt-1-karte.json"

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


GEBAEUDE = {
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

BEGEHBAR = set(".,=#")
EINFACH = {".", ",", "=", "~", "#", "T", "P", "R", "Z"}


def fehler(text):
    sys.exit("Fehler: " + text)


def lies_skizze():
    zeilen = SKIZZE.read_text(encoding="utf-8").split("\n")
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
            if z not in EINFACH and z not in GEBAEUDE:
                fehler(f"Unbekanntes Zeichen '{z}' in Zeile {y + 1}, Spalte {x + 1}.")
    return karte


def finde_gebaeude(karte):
    gefunden = {}
    for buchstabe, info in GEBAEUDE.items():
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


def baue_ebenen(karte, gebaeude):
    leer = lambda: [0] * (BREITE * HOEHE)
    boden, wege, objekte, details, kollision = leer(), leer(), leer(), leer(), leer()
    for y in range(HOEHE):
        for x in range(BREITE):
            i = y * BREITE + x
            z = karte[y][x]
            if z in "~#":
                boden[i] = gid(*randkachel(karte, x, y, "~#", True, BACH_SPALTE0, BACH_ZEILE0))
            elif z == ",":
                boden[i] = gid(*BLUMEN)
            else:
                boden[i] = gid(*WIESE)
            if z == "=":
                wege[i] = gid(*randkachel(karte, x, y, "=", False, WEG_SPALTE0, WEG_ZEILE0))
            elif z == "#":
                wege[i] = gid(*BRUECKE)
            elif z == "T":
                objekte[i] = gid(*LAUBBAUM)
            elif z == "P":
                objekte[i] = gid(*TANNE)
            elif z == "R":
                objekte[i] = gid(*FELSEN)
            elif z == "Z":
                objekte[i] = gid(*ZAUN)
            if z not in BEGEHBAR:
                kollision[i] = gid(*WIESE)
    for buchstabe, (x0, y0) in gebaeude.items():
        for dy, reihe in enumerate(GEBAEUDE[buchstabe]["kacheln"]):
            for dx, stapel in enumerate(reihe):
                if not stapel:
                    continue
                i = (y0 + dy) * BREITE + (x0 + dx)
                objekte[i] = gid(*stapel[0])
                if len(stapel) > 1:
                    details[i] = gid(*stapel[1])
    return boden, wege, objekte, details, kollision


def eingaenge(karte, gebaeude):
    ergebnis = {}
    for buchstabe, (x0, y0) in gebaeude.items():
        info = GEBAEUDE[buchstabe]
        b, h = info["groesse"]
        tx, ty = x0 + info["tuer_spalte"], y0 + h - 1
        ex, ey = tx, ty + 1
        if not ist(karte, ex, ey, BEGEHBAR, False):
            fehler(f"Vor der Tür von '{buchstabe}' ({info['ort']}) liegt kein begehbares Feld.")
        ergebnis[info["ort"]] = {
            "tuer": (tx, ty), "eingang": (ex, ey), "oben": y0, "links": x0, "groesse": (b, h),
        }
    return ergebnis


def pruefe_erreichbar(karte, orte):
    start = orte["start"]["eingang"]
    gesehen = {start}
    schlange = deque([start])
    while schlange:
        x, y = schlange.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) not in gesehen and ist(karte, nx, ny, BEGEHBAR, False):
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


def main():
    karte = lies_skizze()
    welt = json.loads(WELT.read_text(encoding="utf-8"))
    namen = {o["id"]: o for o in welt["orte"]}
    gebaeude = finde_gebaeude(karte)
    orte = eingaenge(karte, gebaeude)
    pruefe_erreichbar(karte, orte)
    boden, wege, objekte, details, kollision = baue_ebenen(karte, gebaeude)

    objekt_liste = []
    for nummer, (ort, daten) in enumerate(sorted(orte.items()), start=1):
        if ort not in namen:
            fehler(f"Ort '{ort}' fehlt in welt-1.json.")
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
    ZIEL.write_text(json.dumps(tiled, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Karte geschrieben: {ZIEL.relative_to(REPO)} ({len(objekt_liste)} Orte, alle erreichbar)")


if __name__ == "__main__":
    main()
