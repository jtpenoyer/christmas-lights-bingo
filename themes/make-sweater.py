#!/usr/bin/env python3
"""Generate themes/sweater-knit.png — a cream Fair Isle tile matching refs/sweater-ref.jpg."""
from pathlib import Path
from PIL import Image

W = 128
BG, RED, GRN = (255, 248, 231), (224, 22, 28), (10, 112, 42)
HERE = Path(__file__).resolve().parent

def new_rows(h):
    return [[BG] * W for _ in range(h)]

def setp(rows, x, y, c):
    if 0 <= y < len(rows):
        rows[y][x % W] = c

def blit(rows, sprite, x0, y0):
    cmap = {'#': RED, 'g': GRN, 'R': RED, 'G': GRN}
    for dy, line in enumerate(sprite):
        for dx, ch in enumerate(line):
            if ch in cmap:
                setp(rows, x0 + dx, y0 + dy, cmap[ch])

TREE = [
    "......g......",
    ".....ggg.....",
    "....ggggg....",
    "....ggggg....",
    "...ggggggg...",
    "...ggggggg...",
    "..ggggggggg..",
    "..ggggggggg..",
    ".ggggggggggg.",
    ".ggggggggggg.",
    "ggggggggggggg",
    "......g......",
    "......g......",
]
PLUS5 = ["..#..", "..#..", "#####", "..#..", "..#.."]
PLUS3 = [".#.", "###", ".#."]
SNOW_A = [
    ".......#.......",
    "......#.#......",
    "...#..#.#..#...",
    "....#.#.#.#....",
    "..#..##.##..#..",
    "...#..#.#..#...",
    ".#.#.#####.#.#.",
    "#...#######...#",
    ".#.#.#####.#.#.",
    "...#..#.#..#...",
    "..#..##.##..#..",
    "....#.#.#.#....",
    "...#..#.#..#...",
    "......#.#......",
    ".......#.......",
]
SNOW_B = [
    ".......#.......",
    "......###......",
    "...#..###..#...",
    "..##.##.##.##..",
    "...###.#.###...",
    ".#..#.....#..#.",
    "###.###.###.###",
    "#.###.#.#.###.#",
    "###.###.###.###",
    ".#..#.....#..#.",
    "...###.#.###...",
    "..##.##.##.##..",
    "...#..###..#...",
    "......###......",
    ".......#.......",
]
ZIG8 = ["..##....", ".##..##.", "##....##", ".##..##.", "..##...."]
PLUS_CHAIN = [".#.#", "####", ".#.#"]
SANTA_S = [
    ".........####.........",
    "........######........",
    "........######........",
    ".......########.......",
    "......##########......",
    "######################",
    "######################",
    ".####################.",
    "..##################..",
    "g.g................g..",
    "g...................g.",
    "....................g.",
]
DEER_S = [
    "........#.#.......",
    ".......#.#.#......",
    ".........###......",
    "........#####.....",
    ".......######.#...",
    "...###########....",
    "..#############...",
    "..#############...",
    ".####....#####....",
    "##......#....#....",
    "#......#......#...",
    "......#........#..",
]
BELL = [
    ".....###...",
    ".....###...",
    "...#####...",
    "...#####...",
    "..#######..",
    "..#######..",
    ".#########.",
    ".#########.",
    "..#######..",
    ".....#.....",
]
# pad bells to consistent width
BELL = [l.ljust(11, '.')[:11] for l in BELL]
HOLLY = [
    ".ggg...ggg...",
    "ggggg.ggggg..",
    ".ggg.#.ggg...",
    "..#..ggg..#..",
    "....ggggg....",
    "....ggggg....",
    ".....ggg.....",
    "......g......",
]

def checker_band(rows, y0, height=2, block=2):
    for y in range(y0, y0 + height):
        by = (y - y0) // block
        for x in range(W):
            bx = x // block
            setp(rows, x, y, RED if (bx + by) % 2 == 0 else GRN)

def dotted_green(rows, y0):
    for x in range(0, W, 2):
        setp(rows, x, y0, GRN)

def stamp_unit(rows, y0, unit):
    for dy, line in enumerate(unit):
        for x in range(0, W, len(line)):
            blit(rows, [line], x, y0 + dy)
    return len(unit)

def tree_row(rows, y0):
    cell, tw = 16, len(TREE[0])
    for i in range(8):
        blit(rows, TREE, i * cell + (cell - tw) // 2, y0)
        blit(rows, PLUS5, ((i + 1) * cell) % W - 2, y0 + 1)
    return len(TREE)

def snow_row(rows, y0):
    for i in range(8):
        sprite = SNOW_A if i % 2 == 0 else SNOW_B
        blit(rows, sprite, i * 16 + (16 - 15) // 2, y0)
    return 15

def plus_fillers(rows, y):
    for i in range(8):
        blit(rows, PLUS3, i * 16 + 15, y)

def sleigh_row(rows, y0):
    deer_y = y0 + 2
    for copy in (0, 64):
        blit(rows, SANTA_S, copy + 0, y0)
        blit(rows, DEER_S, copy + 26, deer_y)
        blit(rows, DEER_S, copy + 46, deer_y)
        ry = y0 + 5
        for x in range(copy + 21, copy + 31):
            setp(rows, x, ry, GRN)
        for x in range(copy + 41, copy + 51):
            setp(rows, x, ry, GRN)
    return max(len(SANTA_S), (deer_y - y0) + len(DEER_S))

def bell_row(rows, y0):
    hw, hh = len(HOLLY[0]), len(HOLLY)
    bw, bh = len(BELL[0]), len(BELL)
    h = max(hh, bh)
    for i in range(4):
        x0 = i * 32
        blit(rows, HOLLY, x0 + (16 - hw) // 2, y0 + (h - hh) // 2)
        blit(rows, BELL, x0 + 16 + (16 - bw) // 2, y0 + (h - bh) // 2)
    return h

def build():
    rows = []
    def gap(n=2):
        rows.extend(new_rows(n))
    def add(n):
        start = len(rows)
        rows.extend(new_rows(n))
        return start

    y = add(2); checker_band(rows, y, height=2, block=2)
    gap(3)
    y = add(13); tree_row(rows, y)
    gap(3)
    y = add(1); dotted_green(rows, y)
    gap(1)
    y = add(3); stamp_unit(rows, y, PLUS_CHAIN)
    gap(1)
    y = add(1); dotted_green(rows, y)
    gap(3)
    y = add(16); sleigh_row(rows, y)
    gap(3)
    y = add(5); stamp_unit(rows, y, ZIG8)
    gap(2)
    y = add(3); plus_fillers(rows, y)
    y = add(15); snow_row(rows, y)
    y = add(3); plus_fillers(rows, y)
    gap(2)
    y = add(2); checker_band(rows, y, height=2, block=2)
    gap(3)
    y = add(13); tree_row(rows, y)
    gap(3)
    y = add(1); dotted_green(rows, y)
    gap(1)
    y = add(3); stamp_unit(rows, y, PLUS_CHAIN)
    gap(1)
    y = add(1); dotted_green(rows, y)
    gap(3)
    y = add(13); bell_row(rows, y)
    gap(3)
    y = add(5); stamp_unit(rows, y, ZIG8)
    gap(2)
    y = add(3); plus_fillers(rows, y)
    y = add(15); snow_row(rows, y)
    y = add(3); plus_fillers(rows, y)
    gap(2)

    H = len(rows)
    im = Image.new('RGB', (W, H), BG)
    px = im.load()
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            px[x, y] = c
    return im

if __name__ == '__main__':
    im = build()
    out = HERE / 'sweater-knit.png'
    # 2x nearest-neighbor so CSS pixels stay crisp at background-size 256x(2H)
    scaled = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
    scaled.save(out, optimize=True)
    print(f'wrote {out} {scaled.size[0]}x{scaled.size[1]} from {im.size[0]}x{im.size[1]} stitches')
