#!/usr/bin/env python3
"""
Extracts razor-sharp, anti-aliased transparent PNG cutout parts from the
hand-painted 3x2 hero part sheets using border-only flood-fill (preserving
internal white clothing, beards, eyes, and feather fans!) and packs them into
standard PixiJS Texture Atlas PNG + JSON descriptors, plus crisp WebP UR portraits.
"""

import collections
import json
import os
from PIL import Image, ImageDraw

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4a34928b-17d3-4a99-a978-0d45db00cf9b"
OUT_CHAR_DIR = os.path.join("public", "assets", "characters")
OUT_UI_DIR = os.path.join("public", "assets", "ui")
SCRATCH_DIR = os.path.join(ARTIFACT_DIR, "scratch")
os.makedirs(OUT_CHAR_DIR, exist_ok=True)
os.makedirs(OUT_UI_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

PORTRAITS = {
    "portrait_guanyu.webp": "ur_portrait_guanyu_1797818940627.jpg",
    "portrait_huangzhong.webp": "ur_portrait_huangzhong_1797818944582.jpg",
    "portrait_zhuge.webp": "ur_portrait_zhuge_1797818946823.jpg",
}

PART_SHEETS = {
    "guan_yu": "ur_parts_guanyu_1797818948839.jpg",
    "huang_zhong": "ur_parts_huangzhong_1797818952165.jpg",
    "zhuge_liang": "ur_parts_zhuge_1797818953511.jpg",
}


def remove_white_bg_floodfill(im_rgb: Image.Image, thresh: int = 236) -> Image.Image:
    """
    Flood-fill background removal starting ONLY from border pixels so internal
    white elements (white robes, white beard, feather fan, eyes) stay 100% opaque.
    Adds 1px smooth alpha anti-aliasing along the outer ink contour.
    """
    rgba = im_rgb.convert("RGBA")
    w, h = rgba.size
    pix = rgba.load()

    bg = [[False] * w for _ in range(h)]
    q = collections.deque()

    def is_bg_like(r: int, g: int, b: int) -> bool:
        return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b)) <= 22

    # Seed from all 4 borders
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

    # Clear background pixels and softly de-fringe immediate 1px neighbors
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                pix[x, y] = (0, 0, 0, 0)

    # Softly remove bright white halo pixels touching transparent bg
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
                    if lum > 205 and sat < 28:
                        to_fade.append((x, y, 0))
                    elif lum > 165 and sat < 24:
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
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(im.width, x1 + pad)
    y1 = min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1))


def fit_height(im: Image.Image, target_h: int) -> Image.Image:
    if im.height <= 0:
        return im
    scale = target_h / im.height
    nw = max(1, int(round(im.width * scale)))
    return im.resize((nw, target_h), Image.Resampling.LANCZOS)


def split_two_horizontal_components(im: Image.Image):
    """For sheets where bottom-center has two separate arms side by side."""
    w, h = im.size
    pix = im.load()
    col_has = [any(pix[x, y][3] > 20 for y in range(h)) for x in range(w)]
    # Find largest empty gap near middle
    mid_start = int(w * 0.25)
    mid_end = int(w * 0.75)
    gap_cols = [x for x in range(mid_start, mid_end) if not col_has[x]]
    if len(gap_cols) >= 8:
        split_x = gap_cols[len(gap_cols) // 2]
        left = trim_alpha(im.crop((0, 0, split_x, h)))
        right = trim_alpha(im.crop((split_x, 0, w, h)))
        return left, right
    return im, None


def darken_back_arm(im: Image.Image) -> Image.Image:
    out = im.copy()
    pix = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = pix[x, y]
            if a > 0:
                pix[x, y] = (int(r * 0.82), int(g * 0.82), int(b * 0.85), a)
    return out


def process_portraits():
    for out_name, src_name in PORTRAITS.items():
        src = os.path.join(ARTIFACT_DIR, src_name)
        im = Image.open(src).convert("RGB")
        im = im.resize((320, 320), Image.Resampling.LANCZOS)
        out_path = os.path.join(OUT_UI_DIR, out_name)
        im.save(out_path, "WEBP", quality=86)
        print(f"Saved UR portrait {out_path} ({os.path.getsize(out_path)//1024} KB)")


def process_hero_sheet(hero_id: str, src_name: str):
    src = os.path.join(ARTIFACT_DIR, src_name)
    sheet = Image.open(src).convert("RGB")
    sw, sh = sheet.size
    cw, ch = sw // 3, sh // 2

    cells = {
        "head": sheet.crop((0, 0, cw, ch)),
        "torso": sheet.crop((cw, 0, cw * 2, ch)),
        "legs": sheet.crop((cw * 2, 0, sw, ch)),
        "cape": sheet.crop((0, ch, cw, sh)),
        "arm": sheet.crop((cw, ch, cw * 2, sh)),
        "weapon": sheet.crop((cw * 2, ch, sw, sh)),
    }

    extracted = {}
    for k, cell in cells.items():
        clean = trim_alpha(remove_white_bg_floodfill(cell))
        # Clear enclosed pure-white pockets inside bowstring loop or between armored boots
        if k == "legs" or (hero_id == "huang_zhong" and k == "weapon"):
            pix = clean.load()
            for y in range(clean.height):
                for x in range(clean.width):
                    r, g, b, a = pix[x, y]
                    if a > 0 and r >= 242 and g >= 242 and b >= 242 and (max(r, g, b) - min(r, g, b)) <= 12:
                        pix[x, y] = (0, 0, 0, 0)
            clean = trim_alpha(clean)
        extracted[k] = clean

    # Handle single arm vs dual-arm cell
    front_arm, back_arm = split_two_horizontal_components(extracted["arm"])
    if back_arm is None:
        back_arm = darken_back_arm(front_arm)

    # Normalized target pixel heights (2x crispness for 0.50 base scale on 1000x600 map!)
    # Every part stays razor-sharp on HiDPI Retina mobile screens!
    specs = {
        "guan_yu": {
            "legs": (fit_height(extracted["legs"], 76), (0.50, 0.94)),
            "cape": (fit_height(extracted["cape"], 114), (0.72, 0.14)),
            "torso": (fit_height(extracted["torso"], 84), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 86), (0.54, 0.66)),
            "back_arm": (fit_height(back_arm, 62), (0.48, 0.18)),
            "front_arm": (fit_height(front_arm, 66), (0.48, 0.18)),
            "weapon": (fit_height(extracted["weapon"], 195), (0.56, 0.68)),
        },
        "huang_zhong": {
            "legs": (fit_height(extracted["legs"], 74), (0.50, 0.94)),
            "cape": (fit_height(extracted["cape"], 120), (0.58, 0.22)),
            "torso": (fit_height(extracted["torso"], 84), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 86), (0.54, 0.68)),
            "back_arm": (fit_height(back_arm, 64), (0.42, 0.16)),
            "front_arm": (fit_height(front_arm, 66), (0.46, 0.16)),
            "weapon": (fit_height(extracted["weapon"], 124), (0.58, 0.50)),
        },
        "zhuge_liang": {
            "legs": (fit_height(extracted["legs"], 76), (0.50, 0.95)),
            "cape": (fit_height(extracted["cape"], 112), (0.64, 0.14)),
            "torso": (fit_height(extracted["torso"], 82), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 84), (0.52, 0.72)),
            "back_arm": (fit_height(back_arm, 62), (0.28, 0.22)),
            "front_arm": (fit_height(front_arm, 64), (0.28, 0.22)),
            "weapon": (fit_height(extracted["weapon"], 94), (0.26, 0.78)),
        },
    }[hero_id]

    pad = 10
    total_w = sum(im.width + pad for im, _ in specs.values()) + pad
    max_h = max(im.height for im, _ in specs.values()) + pad * 2
    atlas_img = Image.new("RGBA", (total_w, max_h), (0, 0, 0, 0))
    frames = {}
    x = pad
    for slot_name, (im, pivot) in specs.items():
        atlas_img.paste(im, (x, pad), im)
        frames[slot_name] = {
            "frame": {"x": x, "y": pad, "w": im.width, "h": im.height},
            "pivot": {"x": pivot[0], "y": pivot[1]},
        }
        x += im.width + pad

    png_name = f"{hero_id}_cutout.png"
    json_name = f"{hero_id}_cutout.json"
    png_path = os.path.join(OUT_CHAR_DIR, png_name)
    json_path = os.path.join(OUT_CHAR_DIR, json_name)
    atlas_img.save(png_path, "PNG", optimize=True)

    meta = {
        "meta": {
            "image": png_name,
            "size": {"w": atlas_img.width, "h": atlas_img.height},
            "scale": 1,
        },
        "frames": frames,
    }
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Packed {png_name} ({atlas_img.width}x{atlas_img.height}, {os.path.getsize(png_path)//1024} KB)")


def main():
    process_portraits()
    for hero_id, src_name in PART_SHEETS.items():
        process_hero_sheet(hero_id, src_name)


if __name__ == "__main__":
    main()
