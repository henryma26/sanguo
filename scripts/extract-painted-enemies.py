#!/usr/bin/env python3
"""
Extracts all 6 hand-painted Yellow Turban enemy sprites from the 3x2 sheet
using border flood-fill + clean interior pocket removal, packs them into
`public/assets/enemies/yellow_turban_enemies.png` + `.json`, and saves the
upgraded layout-locked AAA canyon map to `public/assets/maps/stage1_twilight_canyon.webp`.
"""

import collections
import json
import os
from PIL import Image

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4a34928b-17d3-4a99-a978-0d45db00cf9b"
ENEMY_SHEET = os.path.join(ARTIFACT_DIR, "ur_enemies_yellow_turban_1797823522234.jpg")
AAA_MAP = os.path.join(ARTIFACT_DIR, "map_twilight_aaa_unified_1797823523144.jpg")

OUT_ENEMY_DIR = os.path.join("public", "assets", "enemies")
OUT_MAP_PATH = os.path.join("public", "assets", "maps", "stage1_twilight_canyon.webp")
os.makedirs(OUT_ENEMY_DIR, exist_ok=True)


def remove_white_bg_clean(im_rgb: Image.Image, thresh: int = 236, clear_interior_pockets: bool = True) -> Image.Image:
    rgba = im_rgb.convert("RGBA")
    w, h = rgba.size
    pix = rgba.load()

    bg = [[False] * w for _ in range(h)]
    q = collections.deque()

    def is_bg_like(r: int, g: int, b: int) -> bool:
        return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b)) <= 22

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = pix[x, y]
            if is_bg_like(r, g, b) and not bg[y][x]:
                bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = pix[x, y]
            if is_bg_like(r, g, b) and not bg[y][x]:
                bg[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                r, g, b, _ = pix[nx, ny]
                if is_bg_like(r, g, b):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                pix[x, y] = (0, 0, 0, 0)

    # Clear pure-white enclosed gaps (e.g. between legs, under spear arms, between horse legs)
    if clear_interior_pockets:
        for y in range(h):
            for x in range(w):
                r, g, b, a = pix[x, y]
                if a > 0 and r >= 246 and g >= 246 and b >= 246 and (max(r, g, b) - min(r, g, b)) <= 8:
                    pix[x, y] = (0, 0, 0, 0)

    # Softly de-fringe bright white anti-aliased edge pixels touching transparency
    for _pass in range(2):
        to_fade = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = pix[x, y]
                if a == 0:
                    continue
                touches_bg = (
                    pix[x + 1, y][3] == 0
                    or pix[x - 1, y][3] == 0
                    or pix[x, y + 1][3] == 0
                    or pix[x, y - 1][3] == 0
                )
                if touches_bg:
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 212 and sat < 26:
                        to_fade.append((x, y, 0))
                    elif lum > 175 and sat < 22:
                        to_fade.append((x, y, int(a * 0.45)))
        for x, y, na in to_fade:
            r, g, b, _ = pix[x, y]
            pix[x, y] = (r, g, b, na)

    return rgba


def trim_alpha(im: Image.Image, pad: int = 2) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    x0, y0, x1, y1 = bbox
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit_height(im: Image.Image, target_h: int) -> Image.Image:
    scale = target_h / max(1, im.height)
    return im.resize((max(1, int(round(im.width * scale))), target_h), Image.Resampling.LANCZOS)


def main():
    # 1. Save upgraded AAA canyon map (1600x900 crisp WebP)
    map_im = Image.open(AAA_MAP).convert("RGB").resize((1600, 900), Image.Resampling.LANCZOS)
    map_im.save(OUT_MAP_PATH, "WEBP", quality=86)
    print(f"Saved AAA map {OUT_MAP_PATH} ({os.path.getsize(OUT_MAP_PATH)//1024} KB)")

    # 2. Extract all 6 hand-painted enemies from 3x2 grid
    sheet = Image.open(ENEMY_SHEET).convert("RGB")
    sw, sh = sheet.size
    cw, ch = sw // 3, sh // 2

    layout = [
        ("yt_infantry", (0, 0, cw, ch), 124, (0.42, 0.94), True),
        ("yt_shield", (cw, 0, cw * 2, ch), 130, (0.48, 0.94), True),
        ("yt_cavalry", (cw * 2, 0, sw, ch), 144, (0.50, 0.94), True),
        ("yt_elite", (0, ch, cw, sh), 138, (0.44, 0.94), True),
        ("boss_zhangbao", (cw, ch, cw * 2, sh), 152, (0.50, 0.94), False),
        ("boss_zhangjiao", (cw * 2, ch, sw, sh), 158, (0.52, 0.94), False),
    ]

    extracted = []
    for eid, box, target_h, pivot, clear_pockets in layout:
        cell = sheet.crop(box)
        clean = trim_alpha(remove_white_bg_clean(cell, thresh=236, clear_interior_pockets=clear_pockets))
        resized = fit_height(clean, target_h)
        extracted.append((eid, resized, pivot))

    pad = 10
    total_w = sum(im.width + pad for _, im, _ in extracted) + pad
    max_h = max(im.height for _, im, _ in extracted) + pad * 2
    atlas = Image.new("RGBA", (total_w, max_h), (0, 0, 0, 0))
    frames = {}
    x = pad
    for eid, im, pivot in extracted:
        atlas.paste(im, (x, pad), im)
        frames[eid] = {
            "frame": {"x": x, "y": pad, "w": im.width, "h": im.height},
            "pivot": {"x": pivot[0], "y": pivot[1]},
        }
        x += im.width + pad

    png_path = os.path.join(OUT_ENEMY_DIR, "yellow_turban_enemies.png")
    json_path = os.path.join(OUT_ENEMY_DIR, "yellow_turban_enemies.json")
    atlas.save(png_path, "PNG", optimize=True)
    meta = {
        "meta": {
            "image": "yellow_turban_enemies.png",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": 1,
        },
        "frames": frames,
    }
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Packed {png_path} ({atlas.width}x{atlas.height}, {os.path.getsize(png_path)//1024} KB)")


if __name__ == "__main__":
    main()
