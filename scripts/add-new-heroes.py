#!/usr/bin/env python3
"""
Extracts portraits, 3x2 modular cutout atlases, and pure-black additive VFX sprites
for Ma Chao (馬超), Zhang Fei (張飛), and Liu Bei (劉備).
"""

import collections
import json
import os
from PIL import Image

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4a34928b-17d3-4a99-a978-0d45db00cf9b"
OUT_CHAR_DIR = os.path.join("public", "assets", "characters")
OUT_UI_DIR = os.path.join("public", "assets", "ui")
OUT_VFX_DIR = os.path.join("public", "assets", "vfx")
os.makedirs(OUT_CHAR_DIR, exist_ok=True)
os.makedirs(OUT_UI_DIR, exist_ok=True)
os.makedirs(OUT_VFX_DIR, exist_ok=True)

PORTRAITS = {
    "portrait_machao.webp": "ur_portrait_machao_1797935718809.jpg",
    "portrait_zhangfei.webp": "ur_portrait_zhangfei_1797935718168.jpg",
    "portrait_liubei.webp": "ur_portrait_liubei_1797935715429.jpg",
}

PART_SHEETS = {
    "ma_chao": "ur_parts_machao_1797935808625.jpg",
    "zhang_fei": "ur_parts_zhangfei_1797935807009.jpg",
    "liu_bei": "ur_parts_liubei_1797935803582.jpg",
}

VFX_SPRITES = {
    "machao_spear_vfx.webp": ("vfx_machao_storm_spear_1797935909836.jpg", 720),
    "zhangfei_roar_vfx.webp": ("vfx_zhangfei_roar_wave_1797935910858.jpg", 640),
    "liubei_swords_vfx.webp": ("vfx_liubei_imperial_swords_1797935905318.jpg", 640),
}


def remove_white_bg_floodfill(im_rgb: Image.Image, thresh: int = 236) -> Image.Image:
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

    for _pass in range(2):
        to_fade = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = pix[x, y]
                if a == 0:
                    continue
                if (
                    pix[x + 1, y][3] == 0
                    or pix[x - 1, y][3] == 0
                    or pix[x, y + 1][3] == 0
                    or pix[x, y - 1][3] == 0
                ):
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
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit_height(im: Image.Image, target_h: int) -> Image.Image:
    if im.height <= 0:
        return im
    scale = target_h / im.height
    return im.resize((max(1, int(round(im.width * scale))), target_h), Image.Resampling.LANCZOS)


def keep_largest_component(rgba: Image.Image) -> Image.Image:
    """Keep only the single largest connected component (e.g. one sword from twin-sword cell)."""
    w, h = rgba.size
    pix = rgba.load()
    visited = [[False] * w for _ in range(h)]
    best = []
    for y in range(h):
        for x in range(w):
            if pix[x, y][3] > 20 and not visited[y][x]:
                pts = []
                q = collections.deque([(x, y)])
                visited[y][x] = True
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and pix[nx, ny][3] > 20:
                            visited[ny][nx] = True
                            q.append((nx, ny))
                if len(pts) > len(best):
                    best = pts
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opix = out.load()
    for cx, cy in best:
        opix[cx, cy] = pix[cx, cy]
    return trim_alpha(out)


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
        im = Image.open(os.path.join(ARTIFACT_DIR, src_name)).convert("RGB").resize((320, 320), Image.Resampling.LANCZOS)
        out_path = os.path.join(OUT_UI_DIR, out_name)
        im.save(out_path, "WEBP", quality=86)
        print(f"Saved portrait {out_path} ({os.path.getsize(out_path)//1024} KB)")


def process_vfx():
    for out_name, (src_name, target_w) in VFX_SPRITES.items():
        im = Image.open(os.path.join(ARTIFACT_DIR, src_name)).convert("RGB")
        pix = im.load()
        w, h = im.size
        for y in range(h):
            for x in range(w):
                r, g, b = pix[x, y]
                if r <= 12 and g <= 12 and b <= 12:
                    pix[x, y] = (0, 0, 0)
        bbox = im.getbbox()
        if bbox:
            x0, y0, x1, y1 = bbox
            pad = 12
            im = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)))
        nh = max(1, int(round(im.height * (target_w / im.width))))
        out_im = im.resize((target_w, nh), Image.Resampling.LANCZOS)
        out_path = os.path.join(OUT_VFX_DIR, out_name)
        out_im.save(out_path, "WEBP", quality=90, method=6)
        print(f"Saved VFX {out_path} ({out_im.size}, {os.path.getsize(out_path)//1024} KB)")


def process_hero_sheet(hero_id: str, src_name: str):
    sheet = Image.open(os.path.join(ARTIFACT_DIR, src_name)).convert("RGB")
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
        if k == "legs":
            pix = clean.load()
            for y in range(clean.height):
                for x in range(clean.width):
                    r, g, b, a = pix[x, y]
                    if a > 0 and r >= 242 and g >= 242 and b >= 242 and (max(r, g, b) - min(r, g, b)) <= 12:
                        pix[x, y] = (0, 0, 0, 0)
            clean = trim_alpha(clean)
        if hero_id == "liu_bei" and k == "weapon":
            clean = keep_largest_component(clean)
        extracted[k] = clean

    front_arm = extracted["arm"]
    back_arm = darken_back_arm(front_arm)

    specs = {
        "ma_chao": {
            "legs": (fit_height(extracted["legs"], 76), (0.50, 0.94)),
            "cape": (fit_height(extracted["cape"], 114), (0.72, 0.14)),
            "torso": (fit_height(extracted["torso"], 84), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 86), (0.54, 0.68)),
            "back_arm": (fit_height(back_arm, 62), (0.48, 0.18)),
            "front_arm": (fit_height(front_arm, 66), (0.48, 0.18)),
            "weapon": (fit_height(extracted["weapon"], 190), (0.52, 0.68)),
        },
        "zhang_fei": {
            "legs": (fit_height(extracted["legs"], 76), (0.50, 0.94)),
            "cape": (fit_height(extracted["cape"], 116), (0.72, 0.14)),
            "torso": (fit_height(extracted["torso"], 86), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 88), (0.52, 0.66)),
            "back_arm": (fit_height(back_arm, 64), (0.48, 0.18)),
            "front_arm": (fit_height(front_arm, 68), (0.48, 0.18)),
            "weapon": (fit_height(extracted["weapon"], 195), (0.52, 0.68)),
        },
        "liu_bei": {
            "legs": (fit_height(extracted["legs"], 76), (0.50, 0.94)),
            "cape": (fit_height(extracted["cape"], 114), (0.72, 0.14)),
            "torso": (fit_height(extracted["torso"], 84), (0.50, 0.86)),
            "head": (fit_height(extracted["head"], 88), (0.54, 0.72)),
            "back_arm": (fit_height(back_arm, 62), (0.48, 0.18)),
            "front_arm": (fit_height(front_arm, 66), (0.48, 0.18)),
            "weapon": (fit_height(extracted["weapon"], 145), (0.68, 0.34)),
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
    atlas_img.save(os.path.join(OUT_CHAR_DIR, png_name), "PNG", optimize=True)
    meta = {
        "meta": {"image": png_name, "size": {"w": atlas_img.width, "h": atlas_img.height}, "scale": 1},
        "frames": frames,
    }
    with open(os.path.join(OUT_CHAR_DIR, json_name), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Packed {png_name} ({atlas_img.width}x{atlas_img.height}, {os.path.getsize(os.path.join(OUT_CHAR_DIR, png_name))//1024} KB)")


def main():
    process_portraits()
    process_vfx()
    for hero_id, src_name in PART_SHEETS.items():
        process_hero_sheet(hero_id, src_name)


if __name__ == "__main__":
    main()
