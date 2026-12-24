# Zeichnet die Haustiere für den Kiosk (Issue #24, Waldtiere und Pilzhut #35): python3 tools/grafik/zeichne-haustiere.py
# Dazu Weihnachtsmann-Mütze, Schneemann und Geschenk für den Winter in Blumental (Issue #82).
# Neue Bilder immer hinten anhängen: Die Spalten stehen in content/kiosk.json und content/welten/*.json.
# Ergebnis: assets/grafik/eigene/haustiere.png, 16x16 Pixel je Tier mit 1 Pixel Abstand wie das Kenney-Paket.
# Selbst gezeichnet, gleiche Lizenz wie das Spiel. Zeichen: siehe FARBEN; "." ist durchsichtig.
from pathlib import Path
from PIL import Image

TIERE = {
    'katze': [
        '................',
        '................',
        '..o..o..........',
        '..oooo..........',
        '..okok.......o..',
        '..oooo.......o..',
        '..owwo......oo..',
        '...oo......oo...',
        '...oooooooooo...',
        '...oooooooooo...',
        '...ooooooooo....',
        '...oo.oo.oo.oo..',
        '...oo.oo.oo.oo..',
        '................',
        '................',
        '................',
    ],
    'hund': [
        '................',
        '................',
        '................',
        '.bb..bb.........',
        '.bbbbbb.........',
        '..bkbk......b...',
        '..bbbb......b...',
        '..bbnb.....bb...',
        '...bbbbbbbbbb...',
        '...bbbbbbbbbb...',
        '...bbbbbbbbbb...',
        '...bb.bb.bb.bb..',
        '...bb.bb.bb.bb..',
        '................',
        '................',
        '................',
    ],
    'hase': [
        '................',
        '...w..w.........',
        '...w..w.........',
        '...w..w.........',
        '...wwww.........',
        '...wkwkw........',
        '...wwpww........',
        '....www.........',
        '...wwwwwww......',
        '..wwwwwwwwww....',
        '..wwwwwwwwwww...',
        '..wwwwwwwwwwww..',
        '...ww.ww..ww....',
        '................',
        '................',
        '................',
    ],
    'eichhoernchen': [
        '................',
        '................',
        '..e.e.......ee..',
        '..eeee.....eeee.',
        '..ekek....eeeee.',
        '..eeee....eeeee.',
        '..eenee...eeee..',
        '...eeee...eee...',
        '...eeeeee.ee....',
        '...eeeeeeeee....',
        '...ehheeeeee....',
        '...ehheeeee.....',
        '...ee.ee.ee.....',
        '................',
        '................',
        '................',
    ],
    'igel': [
        '................',
        '................',
        '................',
        '................',
        '.......g.g.g....',
        '.....g.ggggg.g..',
        '....gggggggggg..',
        '...hhgggggggggg.',
        '..hkhhggggggggg.',
        '.nhhhhggggggggg.',
        '..hhhhhggggggg..',
        '...hh..hh..hh...',
        '................',
        '................',
        '................',
        '................',
    ],
    'eule': [
        '................',
        '................',
        '...u........u...',
        '...uu......uu...',
        '...uuuuuuuuuu...',
        '...uccuuuuccu...',
        '...ckccuucckc...',
        '...uccuaauccu...',
        '...uuuuaauuuu...',
        '...uuhhhhhhuu...',
        '...uuhuhhuhuu...',
        '...uuhhhhhhuu...',
        '....uuuuuuuu....',
        '.....a....a.....',
        '................',
        '................',
    ],
    # Kein Tier: der Pilzhut für Lia (Issue #35). Er sitzt wie die Hüte aus dem Kenney-Paket oben auf dem Kopf.
    'pilzhut': [
        '......rrrr......',
        '....rrwwrrrr....',
        '...rrrrrrwwrr...',
        '..rwwrrrrrrrwr..',
        '.rrrrrrwwrrrrrr.',
        '...hh......hh...',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
    ],
    # Winter in Blumental (Issue #82). Die Mütze sitzt oben auf dem Kopf wie der Pilzhut, die Bommel hängt rechts.
    'weihnachtsmuetze': [
        '...........ww...',
        '.........rrww...',
        '.......rrrr.....',
        '.....rrrrrrr....',
        '....rrrrrrrr....',
        '...wwwwwwwwww...',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
    ],
    'schneemann': [
        '................',
        '......wwww......',
        '.....wwwwww.....',
        '.....wkwwkw.....',
        '.....wwwwaaa....',
        '......wwww......',
        '.b..wwwwwwww..b.',
        '..b.wwwkwwww.b..',
        '...bwwwwwwwwb...',
        '....wwwkwwww....',
        '...wwwwwwwwww...',
        '..wwwwwkwwwwww..',
        '..wwwwwwwwwwww..',
        '..wwwwwwwwwwww..',
        '...wwwwwwwwww...',
        '................',
    ],
    'geschenk': [
        '................',
        '................',
        '................',
        '................',
        '....qqq..qqq....',
        '....q.qqqq.q....',
        '.....qqqqqq.....',
        '..rrrrrqqrrrrr..',
        '..rrrrrqqrrrrr..',
        '...rrrrqqrrrr...',
        '...rrrrqqrrrr...',
        '...qqqqqqqqqq...',
        '...rrrrqqrrrr...',
        '...rrrrqqrrrr...',
        '...rrrrqqrrrr...',
        '................',
    ],
    # Offen und leer, der Deckel liegt schräg daneben
    'geschenk-offen': [
        '................',
        '................',
        '................',
        '.............q..',
        '...........rrqr.',
        '.........rrrqrr.',
        '.......rrrrqrr..',
        '................',
        '...rrrrqqrrrr...',
        '...rnnnnnnnnr...',
        '...rrrrqqrrrr...',
        '...qqqqqqqqqq...',
        '...rrrrqqrrrr...',
        '...rrrrqqrrrr...',
        '...rrrrqqrrrr...',
        '................',
    ],
}

FARBEN = {
    'o': (230, 140, 50, 255),   # orange (Katze)
    'w': (245, 245, 240, 255),  # weiß (Hase)
    'b': (150, 100, 60, 255),   # braun (Hund)
    'n': (60, 40, 30, 255),     # Nase
    'k': (40, 30, 25, 255),     # Augen
    'p': (240, 150, 170, 255),  # rosa Nase
    'e': (205, 115, 50, 255),   # rotbraun (Eichhörnchen)
    'g': (115, 88, 66, 255),    # Stacheln (Igel)
    'h': (232, 208, 172, 255),  # hell (Bauch, Gesicht)
    'u': (150, 105, 70, 255),   # braun (Eule)
    'c': (246, 236, 204, 255),  # creme (Augenringe)
    'a': (240, 160, 40, 255),   # orange (Schnabel, Füße)
    'r': (215, 55, 45, 255),    # rot (Pilzhut, Mütze, Geschenk)
    'q': (240, 200, 40, 255),   # gold (Schleife am Geschenk)
}
RAND = (90, 60, 40, 255)  # dunkler Umriss wie bei Kenney


def zeichne(zeilen):
    bild = Image.new('RGBA', (16, 16))
    for y, zeile in enumerate(zeilen):
        for x, zeichen in enumerate(zeile):
            if zeichen in FARBEN:
                bild.putpixel((x, y), FARBEN[zeichen])
    umriss = bild.copy()
    for y in range(16):
        for x in range(16):
            if bild.getpixel((x, y))[3]:
                continue
            nachbarn = [(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            if any(0 <= nx < 16 and 0 <= ny < 16 and bild.getpixel((nx, ny))[3] and bild.getpixel((nx, ny)) != FARBEN['k']
                   for nx, ny in nachbarn):
                umriss.putpixel((x, y), RAND)
    return umriss


def main():
    namen = list(TIERE)
    blatt = Image.new('RGBA', (len(namen) * 17 - 1, 16))
    for i, name in enumerate(namen):
        blatt.alpha_composite(zeichne(TIERE[name]), (i * 17, 0))
    ziel = Path(__file__).resolve().parents[2] / 'assets/grafik/eigene/haustiere.png'
    ziel.parent.mkdir(parents=True, exist_ok=True)
    blatt.save(ziel)
    print(f'{ziel}: ' + ', '.join(f'{n} = Spalte {i}' for i, n in enumerate(namen)))


if __name__ == '__main__':
    main()
