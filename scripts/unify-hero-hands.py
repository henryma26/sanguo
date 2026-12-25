#!/usr/bin/env python3
"""Redraw every hero's left hand and right hand from one shared set.

Atlas convention, arms hanging in texture space, character facing right:
  front_arm = character's right hand.
  back_arm  = character's left hand.

Every hero shares one painted right fist, mirrored for the left hand.
Armoured heroes share that same fist cast as a gauntlet, mirrored for the left hand.
Gan Ning uses the gauntlet, recoloured to his dark glove.
Archers and Zhuge Liang use the same shared peach fists as the other bare-handed heroes.

Sleeves, pauldrons, and bracers stay. Only the hand below the wrist is replaced.
A few atlases store the near sleeve under the back_arm frame; this script reads
the sleeve each slot currently displays, writes it back onto the matching frame,
and clears the frame-swap overrides so every hero uses the same slot names.
"""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CHAR_DIR = ROOT / "public" / "assets" / "characters"
DATA_DIR = ROOT / "src" / "data" / "characters"
BACKUP_DIR = Path("/tmp/hero-hand-originals")

HEROES = [
    "guan_yu",
    "ma_chao",
    "zhang_fei",
    "liu_bei",
    "zhao_yun",
    "lu_bu",
    "xu_chu",
    "dian_wei",
    "gan_ning",
    "pang_de",
    "wen_chou",
    "yan_liang",
    "zhang_liao",
    "sun_ce",
    "huang_zhong",
    "taishi_ci",
    "zhuge_liang",
]

ARCHER = {"huang_zhong", "taishi_ci"}
STRATEGIST = {"zhuge_liang"}
ARMOR_HANDS = {"lu_bu", "dian_wei", "pang_de", "zhang_liao", "sun_ce", "gan_ning"}


def crop_frame(hero: str, frame: str, char_dir: Path) -> Image.Image:
    atlas = json.loads((char_dir / f"{hero}_cutout.json").read_text())
    sheet = Image.open(char_dir / f"{hero}_cutout.png").convert("RGBA")
    box = atlas["frames"][frame]["frame"]
    return sheet.crop((box["x"], box["y"], box["x"] + box["w"], box["y"] + box["h"]))


def displayed_frame(hero: str, slot: str) -> str:
    data = json.loads((BACKUP_DIR / f"{hero}.json").read_text())
    parts = data.get("visual", {}).get("parts", {})
    return parts.get(slot, {}).get("frame", slot)


def lum(color: tuple[int, ...]) -> float:
    return color[0] * 0.30 + color[1] * 0.50 + color[2] * 0.20


def is_outline(color: tuple[int, ...]) -> bool:
    return color[3] > 24 and lum(color) < 38 and max(color[0], color[1], color[2]) < 58


def clamp_byte(value: float) -> int:
    return max(0, min(255, int(round(value))))


def trim(im: Image.Image) -> Image.Image:
    box = im.getbbox()
    return im if box is None else im.crop(box)


def crop_opaque(im: Image.Image, threshold: int = 24) -> Image.Image:
    """Drop faint fringe rows that would otherwise leave the fist floating above the cuff end."""
    pix = im.load()
    xs: list[int] = []
    ys: list[int] = []
    for y in range(im.height):
        for x in range(im.width):
            if pix[x, y][3] >= threshold:
                xs.append(x)
                ys.append(y)
    if not xs:
        return im
    return im.crop((min(xs), min(ys), max(xs) + 1, max(ys) + 1))


def opaque_rows(im: Image.Image) -> list[list[int]]:
    pix = im.load()
    return [[x for x in range(im.width) if pix[x, y][3] > 24] for y in range(im.height)]


def row_width(xs: list[int]) -> int:
    return 0 if not xs else xs[-1] - xs[0] + 1


def is_skin(color: tuple[int, ...]) -> bool:
    red, green, blue, alpha = color
    if alpha < 24 or is_outline(color):
        return False
    if is_gold_trim(color):
        return False
    return red >= 68 and red >= green + 12 and red >= blue + 18


def is_gold_trim(color: tuple[int, ...]) -> bool:
    """Yellow cuff metal. Peach skin is redder, so green stays well below red."""
    red, green, blue, alpha = color
    if alpha < 24:
        return False
    return red >= 140 and green >= 110 and green >= red - 36 and blue <= green - 36


def is_bright_skin(color: tuple[int, ...]) -> bool:
    """Peach hand paint. Gold sleeve trim is warmer and fails this test."""
    red, green, blue, alpha = color
    if alpha < 24 or is_outline(color) or is_gold_trim(color):
        return False
    return red >= 140 and green >= 90 and red >= green + 18 and red >= blue + 28


def is_hand_tone(color: tuple[int, ...]) -> bool:
    """Hand flesh and finger shadow, excluding gold cuff trim."""
    if is_bright_skin(color):
        return True
    red, green, blue, alpha = color
    if alpha < 24 or is_outline(color):
        return False
    return red >= 80 and green <= 170 and red >= green + 22 and red >= blue + 20


def is_metal(color: tuple[int, ...]) -> bool:
    red, green, blue, alpha = color
    if alpha < 24 or is_outline(color):
        return False
    spread = max(red, green, blue) - min(red, green, blue)
    value = lum(color)
    gray = spread <= 42 and 28 <= value <= 190
    lacquer = red >= 70 and red >= green + 28 and red >= blue + 16 and green <= 88
    gold = red >= 96 and green >= 68 and red >= blue + 18 and green >= blue + 8 and spread <= 90
    return gray or lacquer or gold


def row_center(im: Image.Image, y: int) -> tuple[float, int]:
    xs = opaque_rows(im)[y]
    if not xs:
        return im.width / 2.0, 8
    return (xs[0] + xs[-1]) / 2.0, row_width(xs)


def hand_top_by_color(im: Image.Image, pred) -> int | None:
    pix = im.load()
    y = im.height - 1
    while y > 0 and not any(pix[x, y][3] > 24 for x in range(im.width)):
        y -= 1
    bottom = y
    top = bottom
    misses = 0
    floor = max(1, int(im.height * 0.48))
    while y >= floor:
        xs = [x for x in range(im.width) if pix[x, y][3] > 24]
        if len(xs) < 3:
            y -= 1
            continue
        hits = sum(1 for x in xs if pred(pix[x, y]))
        if hits / len(xs) >= 0.34:
            top = y
            misses = 0
        else:
            misses += 1
            if misses >= 2 and bottom - top >= 8:
                return top
        y -= 1
    if bottom - top >= 8:
        return top
    return None


def lowest_opaque(im: Image.Image) -> int:
    pix = im.load()
    for y in range(im.height - 1, -1, -1):
        if any(pix[x, y][3] > 24 for x in range(im.width)):
            return y
    return im.height - 1


def find_wrist(im: Image.Image, hero: str | None = None) -> tuple[int, float, int]:
    """Return the row where the hand starts, plus its centre and width.

    Bare forearms are the same colour as the fist, so the cut follows the
    narrow wrist pinch just above the wider hand. The search covers the whole
    lower arm so a long fist is not cut through the middle.
    """
    if hero in STRATEGIST:
        skin_top = hand_top_by_color(im, is_skin)
        if skin_top is not None and im.height - skin_top <= 18:
            return skin_top, *row_center(im, skin_top)

    rows = opaque_rows(im)
    lowest = lowest_opaque(im)
    # Fingers taper, so the hand is the widest row just above the tip.
    window_top = max(1, lowest - 11)
    bulge_y = max(range(window_top, lowest + 1), key=lambda y: row_width(rows[y]), default=lowest)
    bulge_w = row_width(rows[bulge_y])
    wrist = max(1, lowest - 13)
    for y in range(bulge_y - 1, max(0, bulge_y - 8), -1):
        width = row_width(rows[y])
        if width >= 3 and bulge_w >= 6 and width <= bulge_w - 2:
            wrist = y
            break
    # Stay inside the hand. A narrow forearm row must not erase the sleeve.
    wrist = max(wrist, lowest - 15)
    wrist = min(wrist, max(1, lowest - 11))
    return wrist, *row_center(im, wrist)


def extract_hand(arm: Image.Image, hero: str | None = None) -> Image.Image:
    wrist_y, _, _ = find_wrist(arm, hero)
    return trim(arm.crop((0, wrist_y, arm.width, arm.height)))


def is_warm_shadow(color: tuple[int, ...]) -> bool:
    red, green, blue, alpha = color
    if alpha < 24 or is_outline(color) or is_skin(color):
        return False
    return red >= 40 and red >= green + 6 and red >= blue + 8


def largest_blob(im: Image.Image) -> Image.Image:
    pix = im.load()
    seen = [[False] * im.width for _ in range(im.height)]
    best: list[tuple[int, int]] = []
    for y in range(im.height):
        for x in range(im.width):
            if seen[y][x] or pix[x, y][3] < 24:
                continue
            stack = [(x, y)]
            seen[y][x] = True
            blob: list[tuple[int, int]] = []
            while stack:
                cx, cy = stack.pop()
                blob.append((cx, cy))
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        nx, ny = cx + ox, cy + oy
                        if 0 <= nx < im.width and 0 <= ny < im.height and not seen[ny][nx] and pix[nx, ny][3] >= 24:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
            if len(blob) > len(best):
                best = blob
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    dest = out.load()
    for x, y in best:
        dest[x, y] = pix[x, y]
    trimmed = trim(out)
    return trimmed if trimmed.getbbox() else im


def fill_holes(im: Image.Image) -> Image.Image:
    """Close pinholes inside the painted hand so the fist reads as one shape."""
    pix = im.load()
    exterior = [[False] * im.width for _ in range(im.height)]
    stack: list[tuple[int, int]] = []
    for x in range(im.width):
        stack.append((x, 0))
        stack.append((x, im.height - 1))
    for y in range(im.height):
        stack.append((0, y))
        stack.append((im.width - 1, y))
    while stack:
        x, y = stack.pop()
        if not (0 <= x < im.width and 0 <= y < im.height) or exterior[y][x]:
            continue
        if pix[x, y][3] >= 24:
            continue
        exterior[y][x] = True
        stack.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    out = im.copy()
    dest = out.load()
    for y in range(im.height):
        for x in range(im.width):
            if pix[x, y][3] >= 24 or exterior[y][x]:
                continue
            sample = None
            for oy in range(max(0, y - 1), min(im.height, y + 2)):
                for ox in range(max(0, x - 1), min(im.width, x + 2)):
                    if pix[ox, oy][3] >= 24:
                        sample = pix[ox, oy]
                        break
                if sample:
                    break
            if sample:
                dest[x, y] = sample
    return out


def mask_hand(im: Image.Image, armored: bool) -> Image.Image:
    """Drop sleeve pixels that sit beside the painted hand."""
    pix = im.load()

    def keep_pixel(color: tuple[int, ...]) -> bool:
        if armored:
            return is_metal(color)
        return is_skin(color) or is_warm_shadow(color)

    keep = [[keep_pixel(pix[x, y]) for x in range(im.width)] for y in range(im.height)]
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    dest = out.load()
    for y in range(im.height):
        for x in range(im.width):
            color = pix[x, y]
            if color[3] < 16:
                continue
            if keep[y][x]:
                dest[x, y] = color
                continue
            if not is_outline(color):
                continue
            near = False
            for oy in range(max(0, y - 1), min(im.height, y + 2)):
                for ox in range(max(0, x - 1), min(im.width, x + 2)):
                    if keep[oy][ox]:
                        near = True
                        break
                if near:
                    break
            if near:
                dest[x, y] = color
    trimmed = trim(out)
    cleaned = largest_blob(fill_holes(trimmed if trimmed.getbbox() else im))
    return cleaned if cleaned.getbbox() else im


def hand_pixels(im: Image.Image) -> list[tuple[int, int, int]]:
    pix = im.load()
    colors: list[tuple[int, int, int]] = []
    for y in range(im.height):
        for x in range(im.width):
            color = pix[x, y]
            if color[3] < 24 or is_outline(color):
                continue
            colors.append((color[0], color[1], color[2]))
    return colors


def percentile_color(colors: list[tuple[int, int, int]], fraction: float) -> tuple[int, int, int]:
    if not colors:
        return (140, 96, 72)
    ordered = sorted(colors, key=lum)
    index = min(len(ordered) - 1, max(0, int(round((len(ordered) - 1) * fraction))))
    return ordered[index]


def lerp_color(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        clamp_byte(a[0] + (b[0] - a[0]) * t),
        clamp_byte(a[1] + (b[1] - a[1]) * t),
        clamp_byte(a[2] + (b[2] - a[2]) * t),
    )


def recolor_to(master: Image.Image, dest: Image.Image) -> Image.Image:
    """Keep the master's painted shading, and move it onto the hero's hand colours."""
    src_colors = hand_pixels(master)
    dst_colors = hand_pixels(dest)
    src_dark = percentile_color(src_colors, 0.18)
    src_mid = percentile_color(src_colors, 0.50)
    src_light = percentile_color(src_colors, 0.84)
    dst_dark = percentile_color(dst_colors, 0.18)
    dst_mid = percentile_color(dst_colors, 0.50)
    dst_light = percentile_color(dst_colors, 0.84)
    src_lo, src_hi = lum(src_dark), max(lum(src_dark) + 1, lum(src_light))

    out = master.copy()
    pix = out.load()
    for y in range(out.height):
        for x in range(out.width):
            red, green, blue, alpha = pix[x, y]
            if alpha < 16:
                continue
            if is_outline((red, green, blue, alpha)):
                pix[x, y] = (
                    clamp_byte(red * 0.55 + dst_dark[0] * 0.12),
                    clamp_byte(green * 0.55 + dst_dark[1] * 0.12),
                    clamp_byte(blue * 0.55 + dst_dark[2] * 0.12),
                    alpha,
                )
                continue
            value = lum((red, green, blue))
            t = max(0.0, min(1.0, (value - src_lo) / (src_hi - src_lo)))
            if t < 0.5:
                mapped = lerp_color(dst_dark, dst_mid, t / 0.5)
            else:
                mapped = lerp_color(dst_mid, dst_light, (t - 0.5) / 0.5)
            # Keep a little of the master's local colour variation.
            pix[x, y] = (
                clamp_byte(mapped[0] * 0.82 + red * 0.18),
                clamp_byte(mapped[1] * 0.82 + green * 0.18),
                clamp_byte(mapped[2] * 0.82 + blue * 0.18),
                alpha,
            )
    return out


def darken(im: Image.Image, amount: float = 0.92) -> Image.Image:
    out = im.copy()
    pix = out.load()
    for y in range(out.height):
        for x in range(out.width):
            red, green, blue, alpha = pix[x, y]
            if alpha > 16:
                pix[x, y] = (
                    clamp_byte(red * amount),
                    clamp_byte(green * amount),
                    clamp_byte(blue * min(1.0, amount + 0.02)),
                    alpha,
                )
    return out


def hand_anchor(hand: Image.Image) -> tuple[float, int]:
    pix = hand.load()
    for y in range(min(4, hand.height)):
        xs = [x for x in range(hand.width) if pix[x, y][3] > 24]
        if len(xs) >= 2:
            return (xs[0] + xs[-1]) / 2.0, row_width(xs)
    return hand.width / 2.0, 8


def open_wrist_cap(hand: Image.Image) -> Image.Image:
    """Keep the painted wrist edge. The fist joins the cuff by overlapping it."""
    return hand


def drop_loose_pixels(canvas: Image.Image, cut: int) -> None:
    """Remove hand fragments that no longer touch the sleeve or the new fist."""
    pix = canvas.load()
    seen: set[tuple[int, int]] = set()
    stack: list[tuple[int, int]] = []
    for y in range(max(0, cut)):
        for x in range(canvas.width):
            if pix[x, y][3] >= 24:
                seen.add((x, y))
                stack.append((x, y))
    while stack:
        x, y = stack.pop()
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                nx, ny = x + ox, y + oy
                if not (0 <= nx < canvas.width and 0 <= ny < canvas.height):
                    continue
                if (nx, ny) in seen or pix[nx, ny][3] < 24:
                    continue
                seen.add((nx, ny))
                stack.append((nx, ny))
    for y in range(max(0, cut), canvas.height):
        for x in range(canvas.width):
            if pix[x, y][3] >= 24 and (x, y) not in seen:
                pix[x, y] = (0, 0, 0, 0)


def seal_join(canvas: Image.Image, source: Image.Image, cut: int) -> None:
    """Fill a one- or two-pixel break between the kept cuff and the new fist."""
    pix = canvas.load()
    src = source.load()
    for x in range(canvas.width):
        src_y = None
        for y in range(min(canvas.height, cut) - 1, max(-1, cut - 8), -1):
            if src[x, y][3] >= 24:
                src_y = y
                break
        if src_y is None:
            continue
        dest_y = None
        for y in range(max(0, cut), canvas.height):
            if pix[x, y][3] >= 24:
                dest_y = y
                break
        if dest_y is None or dest_y - src_y <= 1 or dest_y - src_y > 8:
            continue
        color = src[x, src_y]
        for y in range(src_y + 1, dest_y):
            if pix[x, y][3] < 24:
                pix[x, y] = color


# Shared right fist, painted at the original hero hand size.
# Thumb lobe sits on the left. The left hand is this drawing mirrored.
# Faint fringe pixels are dropped so the fist meets the cuff cleanly.
FIST_PIXELS: tuple[tuple[tuple[int, int, int, int] | None, ...], ...] = (
    (None, None, None, None, None, None, (139, 88, 66, 255), (188, 131, 98, 255), (208, 150, 114, 255), (210, 149, 111, 255), (165, 113, 88, 255), (107, 60, 57, 255), None, None, None, None),
    (None, None, (37, 35, 42, 255), None, (106, 66, 47, 255), (191, 126, 91, 255), (217, 158, 120, 255), (225, 173, 133, 255), (221, 169, 129, 255), (221, 167, 126, 255), (234, 173, 131, 255), (228, 166, 123, 255), (188, 132, 108, 255), (105, 55, 65, 255), None, None),
    (None, (46, 34, 33, 255), (37, 35, 42, 255), (96, 60, 45, 255), (182, 120, 86, 255), (212, 151, 113, 255), (215, 160, 119, 255), (217, 162, 122, 255), (223, 168, 127, 255), (222, 168, 128, 255), (220, 164, 126, 255), (224, 166, 127, 255), (242, 182, 137, 255), (155, 104, 83, 255), None, None),
    ((34, 17, 22, 255), (120, 74, 55, 255), (164, 105, 79, 255), (188, 127, 95, 255), (218, 158, 120, 255), (212, 153, 112, 255), (199, 143, 105, 255), (201, 144, 106, 255), (222, 166, 124, 255), (224, 170, 130, 255), (227, 174, 134, 255), (206, 150, 113, 255), (203, 143, 108, 255), (166, 107, 84, 255), (155, 104, 83, 255), None),
    (None, (130, 80, 66, 255), (164, 108, 81, 255), (179, 123, 91, 255), (194, 136, 100, 255), (215, 159, 119, 255), (203, 147, 109, 255), (211, 155, 116, 255), (219, 161, 120, 255), (225, 170, 128, 255), (229, 173, 132, 255), (145, 97, 73, 255), (131, 80, 63, 255), (179, 114, 89, 255), (117, 67, 61, 255), None),
    (None, (127, 78, 66, 255), (153, 98, 74, 255), (176, 120, 89, 255), (182, 120, 83, 255), (193, 138, 102, 255), (204, 146, 111, 255), (203, 150, 115, 255), (215, 160, 122, 255), (219, 164, 124, 255), (216, 155, 117, 255), (97, 59, 45, 255), (145, 97, 73, 255), (152, 92, 72, 255), (170, 106, 88, 255), None),
    (None, (112, 61, 61, 255), (159, 103, 78, 255), (161, 104, 76, 255), (178, 118, 85, 255), (199, 137, 100, 255), (209, 143, 106, 255), (185, 126, 94, 255), (218, 164, 127, 255), (218, 162, 122, 255), (208, 148, 111, 255), (93, 58, 44, 255), (91, 56, 44, 255), (117, 69, 52, 255), (143, 84, 70, 255), None),
    (None, (87, 39, 51, 255), (158, 99, 76, 255), (168, 108, 81, 255), (168, 109, 83, 255), (191, 134, 98, 255), (221, 156, 112, 255), (166, 109, 78, 255), (201, 147, 110, 255), (214, 154, 114, 255), (182, 121, 88, 255), (150, 97, 74, 255), (111, 69, 53, 255), (117, 70, 54, 255), (117, 69, 52, 255), None),
    (None, None, (133, 82, 65, 255), (170, 110, 83, 255), (189, 125, 95, 255), (181, 124, 92, 255), (235, 173, 130, 255), (166, 110, 80, 255), (118, 74, 54, 255), (129, 81, 59, 255), (143, 89, 67, 255), (159, 104, 77, 255), (149, 95, 71, 255), (118, 70, 55, 255), None, None),
    (None, None, (116, 66, 61, 255), (160, 105, 76, 255), (190, 126, 97, 255), (145, 92, 69, 255), (171, 118, 89, 255), (150, 91, 68, 255), (126, 75, 57, 255), (84, 49, 38, 255), (105, 65, 51, 255), (141, 89, 67, 255), (159, 103, 76, 255), (119, 69, 59, 255), None, None),
    (None, None, (83, 29, 53, 255), (97, 54, 51, 255), (123, 76, 59, 255), (118, 71, 53, 255), (107, 64, 47, 255), (118, 71, 54, 255), (141, 86, 65, 255), (144, 88, 67, 255), (99, 61, 47, 255), (83, 48, 42, 255), (102, 55, 55, 255), None, None, None),
    (None, None, None, None, (97, 54, 51, 255), (84, 46, 46, 255), (89, 49, 46, 255), (115, 67, 56, 255), (84, 46, 40, 255), (106, 56, 53, 255), (113, 62, 58, 255), None, None, None, None, None),
)


def paint_pixels(rows: tuple[tuple[tuple[int, int, int, int] | None, ...], ...]) -> Image.Image:
    height = len(rows)
    width = max(len(row) for row in rows)
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    pix = image.load()
    for y, row in enumerate(rows):
        for x, color in enumerate(row):
            if color is not None:
                pix[x, y] = color
    return crop_opaque(image)


def paint_pole_grip() -> Image.Image:
    """Right hand wrapped on a haft. Thumb sits on the inner side."""
    return paint_pixels(FIST_PIXELS)


def recolor_fist_metal(fist: Image.Image) -> Image.Image:
    """Cast the shared fist as a steel gauntlet, keeping the same silhouette."""
    out = fist.copy()
    pix = out.load()
    values: list[float] = []
    for y in range(out.height):
        for x in range(out.width):
            color = pix[x, y]
            if color[3] >= 24 and lum(color) >= 40:
                values.append(lum(color))
    lo = min(values) if values else 40.0
    hi = max(values) if values else 180.0
    dark = (46, 48, 56)
    mid = (96, 100, 110)
    light = (168, 174, 184)
    for y in range(out.height):
        for x in range(out.width):
            red, green, blue, alpha = pix[x, y]
            if alpha < 24:
                continue
            if lum((red, green, blue)) < 40:
                pix[x, y] = (18, 16, 20, 255)
                continue
            t = max(0.0, min(1.0, (lum((red, green, blue)) - lo) / max(1.0, hi - lo)))
            if t < 0.5:
                mapped = lerp_color(dark, mid, t / 0.5)
            else:
                mapped = lerp_color(mid, light, (t - 0.5) / 0.5)
            pix[x, y] = (*mapped, 255)
    return out


def paint_gauntlet() -> Image.Image:
    """Same right fist cast as a gauntlet, with the thumb still on the left."""
    return recolor_fist_metal(paint_pole_grip())


def paint_draw() -> Image.Image:
    """Right draw hand: the shared fist with two hooked fingers."""
    fist = paint_pole_grip()
    canvas = Image.new("RGBA", (fist.width, fist.height + 3), (0, 0, 0, 0))
    canvas.paste(fist, (0, 0), fist)
    src = fist.load()
    dest = canvas.load()
    # Hook the outer fingers down so the draw hand still reads as a grip.
    for x in range(fist.width // 2 + 1, fist.width - 1):
        ys = [y for y in range(fist.height) if src[x, y][3] >= 24 and lum(src[x, y]) >= 40]
        if not ys:
            continue
        y = max(ys)
        color = src[x, y]
        dest[x, y + 1] = color
        dest[x, y + 2] = (
            clamp_byte(color[0] * 0.72),
            clamp_byte(color[1] * 0.72),
            clamp_byte(color[2] * 0.72),
            255,
        )
        if x in (fist.width // 2 + 2, fist.width - 3):
            dest[x, y + 3] = (42, 24, 16, 255)
    return crop_opaque(canvas)


def paint_fan() -> Image.Image:
    """Right fan grip, thumb on the inner side."""
    return paint_pole_grip()


def paint_open() -> Image.Image:
    """Relaxed right hand. Finger gaps stay inside the same fist mass."""
    hand = paint_pole_grip()
    pix = hand.load()
    gap_a = hand.width // 2 - 1
    gap_b = hand.width // 2 + 2
    for y in range(hand.height - 4, hand.height):
        for x in (gap_a, gap_b):
            if 0 <= x < hand.width and pix[x, y][3] >= 24 and lum(pix[x, y]) >= 40:
                pix[x, y] = (78, 40, 30, 255)
    return hand


def load_masters() -> dict[str, Image.Image]:
    skin = open_wrist_cap(paint_pole_grip())
    armor = open_wrist_cap(paint_gauntlet())
    draw = open_wrist_cap(paint_draw())
    fan = open_wrist_cap(paint_fan())
    opened = open_wrist_cap(paint_open())
    return {
        "skin_right": skin,
        "skin_left": ImageOps.mirror(skin),
        "armor_right": armor,
        "armor_left": ImageOps.mirror(armor),
        "draw_right": draw,
        "bow_left": ImageOps.mirror(skin),
        "fan_right": fan,
        "free_left": ImageOps.mirror(opened),
    }


def master_key(hero: str, back: bool) -> str:
    # Archers and Zhuge Liang share the same peach fist pair as the other
    # bare-handed heroes, so every left hand and right hand stays opposite.
    if hero in ARMOR_HANDS:
        return "armor_left" if back else "armor_right"
    return "skin_left" if back else "skin_right"


def hand_color_samples(hero: str, dest: Image.Image) -> Image.Image:
    """Drop sleeve pixels so the shared hand picks up the hero's own hand colour."""
    if hero in {"sun_ce"}:
        pred = lambda color: is_metal(color) and not is_gold_trim(color) and color[0] >= color[1] + 16
    elif hero == "gan_ning":
        pred = lambda color: is_metal(color) and max(color[0], color[1], color[2]) - min(color[0], color[1], color[2]) <= 42
    elif hero in ARMOR_HANDS:
        pred = is_metal
    elif hero in STRATEGIST:
        pred = is_bright_skin
    else:
        pred = lambda color: (is_skin(color) or is_bright_skin(color) or is_hand_tone(color)) and not is_gold_trim(color)
    cleaned = Image.new("RGBA", dest.size, (0, 0, 0, 0))
    src = dest.load()
    out = cleaned.load()
    kept = 0
    for y in range(dest.height):
        for x in range(dest.width):
            color = src[x, y]
            if pred(color) or is_outline(color):
                out[x, y] = color
                if pred(color):
                    kept += 1
    if kept >= 8:
        return cleaned
    return dest


def hero_palette_source(hero: str) -> Image.Image:
    arm = crop_frame(hero, displayed_frame(hero, "front_arm"), BACKUP_DIR)
    wrist_y, _, _ = find_wrist(arm, hero)
    return hand_color_samples(hero, arm.crop((0, wrist_y, arm.width, arm.height)))


def paint_hand(hero: str, back: bool, masters: dict[str, Image.Image], palette: Image.Image) -> Image.Image:
    master = masters[master_key(hero, back)]
    # One shared drawing. Each hero keeps the hand colour already painted on
    # that arm, so the new fist belongs to the sleeve instead of sitting on it.
    if len(hand_pixels(palette)) < 8:
        return master.copy()
    src_mid = percentile_color(hand_pixels(master), 0.50)
    dst_mid = percentile_color(hand_pixels(palette), 0.50)
    drift = sum(abs(src_mid[i] - dst_mid[i]) for i in range(3))
    if drift < 18:
        return master.copy()
    return recolor_to(master, palette)


def continue_cuff(canvas: Image.Image, source: Image.Image, cut: int, stop_y: int) -> None:
    """Carry the last cuff row down so the new fist meets the sleeve."""
    src_y = cut - 1
    while src_y > 0 and not any(source.getpixel((x, src_y))[3] >= 24 for x in range(source.width)):
        src_y -= 1
    if src_y < 0:
        return
    pix = canvas.load()
    row = [source.getpixel((x, src_y)) for x in range(source.width)]
    for y in range(max(0, cut), min(canvas.height, stop_y)):
        for x, color in enumerate(row):
            if color[3] >= 24:
                pix[x, y] = color


def strategist_hand_pixels(arm: Image.Image) -> set[tuple[int, int]]:
    """Pixels of the painted hand inside the wide robe sleeve."""
    pix = arm.load()
    floor = max(0, arm.height - 18)
    seen: set[tuple[int, int]] = set()
    best: list[tuple[int, int]] = []
    for y in range(floor, arm.height):
        for x in range(arm.width):
            if (x, y) in seen or not (is_hand_tone(pix[x, y]) or is_skin(pix[x, y])):
                continue
            stack = [(x, y)]
            seen.add((x, y))
            blob: list[tuple[int, int]] = []
            while stack:
                cx, cy = stack.pop()
                blob.append((cx, cy))
                for oy in (-1, 0, 1):
                    for ox in (-1, 0, 1):
                        nx, ny = cx + ox, cy + oy
                        if (
                            0 <= nx < arm.width
                            and floor <= ny < arm.height
                            and (nx, ny) not in seen
                            and (is_hand_tone(pix[nx, ny]) or is_skin(pix[nx, ny]))
                        ):
                            seen.add((nx, ny))
                            stack.append((nx, ny))
            if len(blob) > len(best):
                best = blob
    if len(best) < 8:
        return set()

    hand = set(best)
    changed = True
    while changed:
        changed = False
        for x, y in list(hand):
            for oy in (-1, 0, 1):
                for ox in (-1, 0, 1):
                    nx, ny = x + ox, y + oy
                    if not (0 <= nx < arm.width and floor <= ny < arm.height):
                        continue
                    if (nx, ny) in hand:
                        continue
                    color = pix[nx, ny]
                    if color[3] < 24:
                        continue
                    if is_hand_tone(color):
                        hand.add((nx, ny))
                        changed = True
                    elif is_outline(color) and is_hand_tone(pix[x, y]):
                        hand.add((nx, ny))
                        changed = True
    # Keep only outline that still touches hand paint, so the robe edge stays.
    kept: set[tuple[int, int]] = set()
    for x, y in hand:
        color = pix[x, y]
        if not is_outline(color):
            kept.add((x, y))
            continue
        touches_hand = False
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                nx, ny = x + ox, y + oy
                if (nx, ny) in hand and not is_outline(pix[nx, ny]) and pix[nx, ny][3] >= 24:
                    touches_hand = True
        if touches_hand:
            kept.add((x, y))
    return kept


def extract_strategist_hand(arm: Image.Image) -> Image.Image:
    pixels = strategist_hand_pixels(arm)
    out = Image.new("RGBA", arm.size, (0, 0, 0, 0))
    src = arm.load()
    dest = out.load()
    for x, y in pixels:
        dest[x, y] = src[x, y]
    trimmed = trim(fill_holes(out))
    return trimmed if trimmed.getbbox() else mask_hand(extract_hand(arm, "zhuge_liang"), False)


def robe_fill(arm: Image.Image, x: int, y: int, blocked: set[tuple[int, int]]) -> tuple[int, int, int, int] | None:
    orig = arm.load()
    fallback: tuple[int, int, int, int] | None = None
    for radius in range(1, 8):
        for oy in range(-radius, radius + 1):
            for ox in range(-radius, radius + 1):
                nx, ny = x + ox, y + oy
                if not (0 <= nx < arm.width and 0 <= ny < arm.height):
                    continue
                if (nx, ny) in blocked:
                    continue
                neighbor = orig[nx, ny]
                if neighbor[3] < 24:
                    continue
                if is_bright_skin(neighbor) or is_hand_tone(neighbor) or is_skin(neighbor):
                    continue
                # Prefer sleeve cloth. Dark hand shadow would paint the hole back in.
                if lum(neighbor) < 48 or is_outline(neighbor):
                    if fallback is None:
                        fallback = neighbor
                    continue
                return neighbor
    return fallback


def replace_strategist_hand(
    arm: Image.Image,
    hand: Image.Image,
) -> Image.Image:
    """Replace only the peach hand inside the robe. The sleeve stays."""
    pixels = strategist_hand_pixels(arm)
    canvas = arm.copy()
    pix = canvas.load()
    orig = arm.load()
    if pixels:
        xs = [x for x, _ in pixels]
        ys = [y for _, y in pixels]
        left, top, right, bottom = min(xs), min(ys), max(xs), max(ys)
    else:
        left, top, right, bottom = 2, arm.height - 14, min(arm.width - 1, 16), arm.height - 1

    hand = crop_opaque(hand)
    if hand.width > arm.width - 1:
        scale = (arm.width - 1) / hand.width
        hand = hand.resize(
            (arm.width - 1, max(11, int(round(hand.height * scale)))),
            Image.Resampling.NEAREST,
        )
        hand = crop_opaque(hand)

    center = (left + right) / 2.0
    paste_x = int(round(center - hand.width / 2.0))
    paste_x = max(0, min(arm.width - hand.width, paste_x))
    paste_y = min(arm.height - hand.height, max(0, bottom - hand.height + 1))

    # Clear the old hand blob, including peach that the first pass missed.
    fringe = set(pixels)
    floor = max(0, top - 2)
    for y in range(floor, arm.height):
        for x in range(arm.width):
            color = orig[x, y]
            if is_skin(color) or is_hand_tone(color) or is_bright_skin(color):
                if left - 3 <= x <= right + 3:
                    fringe.add((x, y))
    for x, y in list(fringe):
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                nx, ny = x + ox, y + oy
                if not (0 <= nx < arm.width and floor <= ny < arm.height):
                    continue
                neighbor = orig[nx, ny]
                if neighbor[3] < 24:
                    continue
                # Old hand shadow is darker than the robe and sits against the peach.
                shadow = lum(neighbor) < 52 and neighbor[0] < 90 and neighbor[2] < 70
                if is_outline(neighbor) or shadow:
                    fringe.add((nx, ny))
    for x, y in fringe:
        pix[x, y] = (0, 0, 0, 0)

    # Fill holes left by the old hand with the surrounding sleeve.
    for x, y in fringe:
        fill = robe_fill(arm, x, y, fringe)
        if fill is not None:
            pix[x, y] = fill

    canvas.alpha_composite(hand, (paste_x, paste_y))

    # Any peach left beside the new fist is old hand paint. Put the robe back.
    hand_box = {
        (paste_x + x, paste_y + y)
        for y in range(hand.height)
        for x in range(hand.width)
        if hand.getpixel((x, y))[3] >= 24
    }
    for y in range(floor, arm.height):
        for x in range(arm.width):
            if (x, y) in hand_box:
                continue
            color = pix[x, y]
            if is_skin(color) or is_hand_tone(color) or is_bright_skin(color):
                fill = robe_fill(arm, x, y, fringe)
                pix[x, y] = fill if fill is not None else (0, 0, 0, 0)

    robe_samples: list[tuple[int, int, int]] = []
    for y in range(max(0, top - 12), max(1, top)):
        for x in range(arm.width):
            sample = orig[x, y]
            if sample[3] >= 24 and not is_skin(sample) and not is_hand_tone(sample) and lum(sample) >= 48:
                robe_samples.append(sample[:3])

    def near_robe(color: tuple[int, ...]) -> bool:
        return any(
            abs(color[0] - red) + abs(color[1] - green) + abs(color[2] - blue) <= 46
            for red, green, blue in robe_samples
        )

    for y in range(max(0, top), arm.height):
        for x in range(max(0, left - 2), min(arm.width, right + 3)):
            if (x, y) in hand_box:
                continue
            color = pix[x, y]
            if color[3] < 24 or near_robe(color):
                continue
            fill = robe_fill(arm, x, y, fringe | hand_box)
            if fill is not None and near_robe(fill):
                pix[x, y] = fill
            elif y >= bottom - 1:
                pix[x, y] = (0, 0, 0, 0)

    drop_loose_pixels(canvas, max(0, top - 1))
    if canvas.size != arm.size:
        raise RuntimeError(f"strategist hand rebuild changed arm size {arm.size} -> {canvas.size}")
    return canvas


def fit_hand(hand: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Scale the shared fist to the original hand's width and length."""
    target_w = max(12, target_w)
    target_h = max(11, target_h)
    if hand.size == (target_w, target_h):
        return hand
    return hand.resize((target_w, target_h), Image.Resampling.NEAREST)


def replace_hand(
    hero: str,
    arm: Image.Image,
    back: bool,
    masters: dict[str, Image.Image],
    palette: Image.Image,
) -> Image.Image:
    hand = crop_opaque(paint_hand(hero, back, masters, palette))
    if hero in STRATEGIST:
        return replace_strategist_hand(arm, hand)
    if hand.width > arm.width - 1:
        scale = (arm.width - 1) / hand.width
        hand = crop_opaque(
            hand.resize(
                (arm.width - 1, max(11, int(round(hand.height * scale)))),
                Image.Resampling.NEAREST,
            )
        )

    wrist_y, _center_x, _wrist_w = find_wrist(arm, hero)
    lowest = lowest_opaque(arm)
    rows = opaque_rows(arm)

    # Seat the fist under the cuff. The old hand often hung off to one side.
    cuff_x, _cuff_w = row_center(arm, max(0, wrist_y - 1))
    center_x = cuff_x

    canvas = arm.copy()
    pix = canvas.load()
    cut = max(0, wrist_y)
    # Clear the whole original hand. The cuff above the wrist stays.
    for y in range(cut, canvas.height):
        for x in range(canvas.width):
            pix[x, y] = (0, 0, 0, 0)

    # Match the cuff so the grip fills the original hand, then keep the
    # painted thumb and finger gaps with nearest-neighbour scaling.
    cuff_w = row_center(arm, max(0, wrist_y - 1))[1]
    target_w = max(14, min(arm.width - 2, max(hand.width, cuff_w + 3)))
    if target_w != hand.width:
        target_h = max(12, int(round(hand.height * target_w / hand.width)))
        hand = crop_opaque(hand.resize((target_w, target_h), Image.Resampling.NEAREST))
        if hand.width > arm.width - 1:
            hand = crop_opaque(
                hand.resize(
                    (arm.width - 1, max(12, int(round(hand.height * (arm.width - 1) / hand.width)))),
                    Image.Resampling.NEAREST,
                )
            )
    paste_y = lowest - hand.height + 1
    paste_y = max(0, min(paste_y, canvas.height - hand.height))
    paste_x = int(round(center_x - hand.width / 2.0))
    paste_x = max(0, min(canvas.width - hand.width, paste_x))
    canvas.alpha_composite(hand, (paste_x, paste_y))

    # Close the wrist: carry the cuff down until it meets the new hand.
    seal_join(canvas, arm, min(cut, paste_y))
    drop_loose_pixels(canvas, min(cut, paste_y))
    if canvas.size != arm.size:
        raise RuntimeError(f"{hero}: hand rebuild changed arm size {arm.size} -> {canvas.size}")
    if lowest_opaque(canvas) != lowest:
        raise RuntimeError(
            f"{hero}: hand no longer reaches the arm tip {lowest_opaque(canvas)} != {lowest}"
        )
    return canvas


def backup_originals() -> None:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    marker = BACKUP_DIR / "READY"
    if marker.exists():
        return
    for hero in HEROES:
        for suffix in ("_cutout.png", "_cutout.json"):
            shutil.copy2(CHAR_DIR / f"{hero}{suffix}", BACKUP_DIR / f"{hero}{suffix}")
        shutil.copy2(DATA_DIR / f"{hero}.json", BACKUP_DIR / f"{hero}.json")
    shutil.copy2(DATA_DIR / "manifest.json", BACKUP_DIR / "manifest.json")
    marker.write_text("ok\n")


def restore_originals() -> None:
    if not (BACKUP_DIR / "READY").exists():
        raise SystemExit("no original hand backup to restore")
    for hero in HEROES:
        for suffix in ("_cutout.png", "_cutout.json"):
            shutil.copy2(BACKUP_DIR / f"{hero}{suffix}", CHAR_DIR / f"{hero}{suffix}")
        shutil.copy2(BACKUP_DIR / f"{hero}.json", DATA_DIR / f"{hero}.json")
    shutil.copy2(BACKUP_DIR / "manifest.json", DATA_DIR / "manifest.json")


def rebuild_atlas(hero: str, source_dir: Path, dest_dir: Path, masters: dict[str, Image.Image]) -> None:
    atlas = json.loads((source_dir / f"{hero}_cutout.json").read_text())
    sheet = Image.open(source_dir / f"{hero}_cutout.png").convert("RGBA")

    rebuilt: dict[str, Image.Image] = {}
    palette = hero_palette_source(hero)
    for slot, back in (("front_arm", False), ("back_arm", True)):
        frame_name = displayed_frame(hero, slot)
        box = atlas["frames"][frame_name]["frame"]
        arm = sheet.crop((box["x"], box["y"], box["x"] + box["w"], box["y"] + box["h"]))
        rebuilt[slot] = replace_hand(hero, arm, back, masters, palette)
        if rebuilt[slot].height != arm.height:
            raise RuntimeError(f"{hero} {slot}: height {arm.height} -> {rebuilt[slot].height}")

    gap = 8
    new_w = max(sheet.width, max(image.width for image in rebuilt.values()) + gap * 2)
    extra_h = max(image.height for image in rebuilt.values()) + gap * 2
    out = Image.new("RGBA", (new_w, sheet.height + extra_h), (0, 0, 0, 0))
    out.paste(sheet, (0, 0), sheet)

    cleared: set[str] = set()
    for slot in ("front_arm", "back_arm"):
        for frame_name in {slot, displayed_frame(hero, slot)}:
            if frame_name in cleared:
                continue
            old = atlas["frames"][frame_name]["frame"]
            out.paste(Image.new("RGBA", (old["w"], old["h"]), (0, 0, 0, 0)), (old["x"], old["y"]))
            cleared.add(frame_name)

    x = gap
    y = sheet.height + gap
    for slot in ("front_arm", "back_arm"):
        image = rebuilt[slot]
        out.paste(image, (x, y), image)
        atlas["frames"][slot]["frame"] = {"x": x, "y": y, "w": image.width, "h": image.height}
        x += image.width + gap

    atlas["meta"]["size"] = {"w": out.width, "h": out.height}
    out.save(dest_dir / f"{hero}_cutout.png")
    (dest_dir / f"{hero}_cutout.json").write_text(json.dumps(atlas, indent=2) + "\n")
    print(f"{hero}: front {rebuilt['front_arm'].size} back {rebuilt['back_arm'].size}")


def normalize_parts(hero: str) -> None:
    path = DATA_DIR / f"{hero}.json"
    data = json.loads(path.read_text())
    parts = data["visual"].setdefault("parts", {})
    front = dict(parts.get("front_arm") or {})
    front["frame"] = "front_arm"
    front.setdefault("offsetX", 0)
    front.setdefault("offsetY", 0 if hero in ARCHER else -4)
    front.setdefault("scaleX", 1)
    front.setdefault("scaleY", 1)
    parts["front_arm"] = front

    back = parts.get("back_arm")
    if isinstance(back, dict):
        back = dict(back)
        back["frame"] = "back_arm"
        identity = (
            back.get("offsetX", 0) == 0
            and back.get("offsetY", 0) == 0
            and back.get("scaleX", 1) == 1
            and back.get("scaleY", 1) == 1
            and "rotation" not in back
        )
        if identity:
            parts.pop("back_arm", None)
        else:
            parts["back_arm"] = back
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def normalize_manifest() -> None:
    path = DATA_DIR / "manifest.json"
    data = json.loads(path.read_text())
    by_id = {hero: json.loads((DATA_DIR / f"{hero}.json").read_text()) for hero in HEROES}
    for entry in data:
        hero = entry["id"]
        if hero in by_id:
            entry["visual"]["parts"] = by_id[hero]["visual"]["parts"]
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def write_preview(preview_dir: Path, masters: dict[str, Image.Image]) -> None:
    preview_dir.mkdir(parents=True, exist_ok=True)
    for name, image in masters.items():
        image.resize((image.width * 12, image.height * 12), Image.Resampling.NEAREST).save(
            preview_dir / f"master_{name}.png"
        )
    for hero in HEROES:
        atlas = json.loads((BACKUP_DIR / f"{hero}_cutout.json").read_text())
        sheet = Image.open(BACKUP_DIR / f"{hero}_cutout.png").convert("RGBA")
        palette = hero_palette_source(hero)
        for slot, back in (("front_arm", False), ("back_arm", True)):
            frame_name = displayed_frame(hero, slot)
            box = atlas["frames"][frame_name]["frame"]
            arm = sheet.crop((box["x"], box["y"], box["x"] + box["w"], box["y"] + box["h"]))
            rebuilt = replace_hand(hero, arm, back, masters, palette)
            rebuilt.resize((rebuilt.width * 6, rebuilt.height * 6), Image.Resampling.NEAREST).save(
                preview_dir / f"{hero}_{slot}.png"
            )
            hand = rebuilt.crop((0, max(0, rebuilt.height - 18), rebuilt.width, rebuilt.height))
            hand.resize((hand.width * 8, hand.height * 8), Image.Resampling.NEAREST).save(
                preview_dir / f"{hero}_{slot}_hand.png"
            )
            print(f"preview {hero} {slot} {arm.size}->{rebuilt.size}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", type=Path, default=None)
    parser.add_argument("--restore", action="store_true")
    args = parser.parse_args()
    if args.restore:
        restore_originals()
        return
    backup_originals()
    masters = load_masters()
    if args.preview:
        write_preview(args.preview, masters)
        return
    for hero in HEROES:
        rebuild_atlas(hero, BACKUP_DIR, CHAR_DIR, masters)
        normalize_parts(hero)
    normalize_manifest()


if __name__ == "__main__":
    main()
