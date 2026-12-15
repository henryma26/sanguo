import base64
import io
import json
import os
from collections import deque
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4a34928b-17d3-4a99-a978-0d45db00cf9b"
REPO_DIR = "/home/antigravity/henryma26/sanguo"
OUT_ASSETS = os.path.join(REPO_DIR, "public", "assets")
OUT_TS = os.path.join(REPO_DIR, "src", "assets", "spriteData.ts")
SCRATCH_CHECK = os.path.join(ARTIFACT_DIR, "scratch", "hd_v33_atlas_check.png")

os.makedirs(OUT_ASSETS, exist_ok=True)
os.makedirs(os.path.dirname(OUT_TS), exist_ok=True)
os.makedirs(os.path.dirname(SCRATCH_CHECK), exist_ok=True)

WORLD_MAP_IMG = os.path.join(ARTIFACT_DIR, "kr_world_map_1797172281525.jpg")
MAP_ZHUOJUN_IMG = os.path.join(ARTIFACT_DIR, "kr_zhuojun_map_1797168447388.jpg")
MAP_GUANDU_IMG = os.path.join(ARTIFACT_DIR, "kr_map_guandu_1797172281997.jpg")
MAP_CHIBI_IMG = os.path.join(ARTIFACT_DIR, "kr_map_chibi_1797172287545.jpg")

BLDG_IMG = os.path.join(ARTIFACT_DIR, "kr_buildings_sheet_1797168450524.jpg")
SIEGE_OUTPOST_IMG = os.path.join(ARTIFACT_DIR, "kr_siege_outposts_sheet_1797299425827.jpg")
SHU_IMG = os.path.join(ARTIFACT_DIR, "kr_shu_units_sheet_1797168451221.jpg")
HEROES2_IMG = os.path.join(ARTIFACT_DIR, "kr_wei_wu_heroes_sheet_1797172289985.jpg")
ENEMY_IMG = os.path.join(ARTIFACT_DIR, "kr_enemy_units_sheet_1797168470137.jpg")
RALLY_IMG = os.path.join(ARTIFACT_DIR, "kr_rally_scroll_1797168504894.jpg")


def polish_hd_rgb(im: Image.Image, sharpness: float = 1.22, color: float = 1.09, contrast: float = 1.05) -> Image.Image:
    out = ImageEnhance.Color(im).enhance(color)
    out = ImageEnhance.Contrast(out).enhance(contrast)
    out = ImageEnhance.Sharpness(out).enhance(sharpness)
    return out


def polish_hd_rgba(im: Image.Image) -> Image.Image:
    """Sharpen & enrich RGB channels while keeping alpha razor-clean"""
    r, g, b, a = im.split()
    rgb = Image.merge("RGB", (r, g, b))
    rgb = ImageEnhance.Color(rgb).enhance(1.08)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.05)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=0.8, percent=85, threshold=3))
    rr, gg, bb = rgb.split()
    return Image.merge("RGBA", (rr, gg, bb, a))


def remove_white_bg(img_rgb: Image.Image, remove_interior_white_holes: bool = True, glow_mode: bool = False) -> Image.Image:
    rgba = img_rgb.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg_pixel(r: int, g: int, b: int) -> bool:
        mn = min(r, g, b)
        mx = max(r, g, b)
        sat = mx - mn
        if glow_mode:
            return mn > 234 and sat < 22
        return mn > 224 and sat < 28

    visited = [[False] * w for _ in range(h)]
    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg_pixel(r, g, b):
                visited[y][x] = True
                bg[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_bg_pixel(r, g, b):
                    visited[y][x] = True
                    bg[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg_pixel(r, g, b):
                    visited[ny][nx] = True
                    bg[ny][nx] = True
                    q.append((nx, ny))

    if remove_interior_white_holes and not glow_mode:
        hole_vis = [[False] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if bg[y][x] or hole_vis[y][x]:
                    continue
                r, g, b, _ = px[x, y]
                if min(r, g, b) > 240 and (max(r, g, b) - min(r, g, b)) < 14:
                    comp = []
                    hq: deque[tuple[int, int]] = deque([(x, y)])
                    hole_vis[y][x] = True
                    while hq:
                        cx, cy = hq.popleft()
                        comp.append((cx, cy))
                        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx] and not hole_vis[ny][nx]:
                                nr, ng, nb, _ = px[nx, ny]
                                if min(nr, ng, nb) > 234 and (max(nr, ng, nb) - min(nr, ng, nb)) < 18:
                                    hole_vis[ny][nx] = True
                                    hq.append((nx, ny))
                    if len(comp) >= 45:
                        for cx, cy in comp:
                            bg[cy][cx] = True

    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                px[x, y] = (0, 0, 0, 0)

    if glow_mode:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                mn = min(r, g, b)
                mx = max(r, g, b)
                sat = mx - mn
                if mn > 205 and sat < 55:
                    alpha = int(max(0, min(255, (238 - mn) * 7.5)))
                    px[x, y] = (r, g, b, alpha)
    else:
        to_soften = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if bg[y][x]:
                    continue
                touches_bg = bg[y - 1][x] or bg[y + 1][x] or bg[y][x - 1] or bg[y][x + 1]
                if touches_bg:
                    r, g, b, _ = px[x, y]
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum > 170 and sat < 35:
                        alpha = int(max(0, min(255, (235 - lum) * 3.6)))
                        to_soften.append((x, y, max(0, r - 45), max(0, g - 45), max(0, b - 45), alpha))
        for x, y, r, g, b, a in to_soften:
            px[x, y] = (r, g, b, a)

    bbox = rgba.getbbox()
    if bbox:
        pad = 2
        rgba = rgba.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))
    return rgba


def split_grid_2x3(path: str):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    cw, ch = w // 3, h // 2
    cells = []
    for row in range(2):
        for col in range(3):
            box = (col * cw, row * ch, (col + 1) * cw if col < 2 else w, (row + 1) * ch if row < 1 else h)
            cells.append(im.crop(box))
    return cells


def extract_6_components(path: str) -> list[Image.Image]:
    im = Image.open(path).convert("RGB")
    full_rgba = remove_white_bg(im, remove_interior_white_holes=True, glow_mode=False)
    w, h = full_rgba.size
    px = full_rgba.load()

    sw, sh = (w + 1) // 2, (h + 1) // 2
    mask = [[False] * sw for _ in range(sh)]
    for y in range(h):
        sy = y // 2
        for x in range(w):
            if px[x, y][3] > 20:
                mask[sy][x // 2] = True

    vis = [[False] * sw for _ in range(sh)]
    comps = []
    for sy in range(sh):
        for sx in range(sw):
            if not mask[sy][sx] or vis[sy][sx]:
                continue
            q: deque[tuple[int, int]] = deque([(sx, sy)])
            vis[sy][sx] = True
            pts = []
            minx = maxx = sx
            miny = maxy = sy
            while q:
                cx, cy = q.popleft()
                pts.append((cx, cy))
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        if dx == 0 and dy == 0:
                            continue
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < sw and 0 <= ny < sh and mask[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            q.append((nx, ny))
            if len(pts) >= 500:
                comps.append((pts, minx, miny, maxx, maxy))

    comps.sort(key=lambda c: len(c[0]), reverse=True)
    comps = comps[:6]
    mid_y = sh / 2.0
    comps.sort(key=lambda c: (0 if (c[2] + c[4]) / 2.0 < mid_y else 1, (c[1] + c[3]) / 2.0))

    results = []
    for pts, minx, miny, maxx, maxy in comps:
        pt_set = set(pts)
        x0 = max(0, minx * 2 - 2)
        y0 = max(0, miny * 2 - 2)
        x1 = min(w, (maxx + 1) * 2 + 2)
        y1 = min(h, (maxy + 1) * 2 + 2)
        out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        opx = out.load()
        for y in range(y0, y1):
            sy = y // 2
            for x in range(x0, x1):
                if (x // 2, sy) in pt_set:
                    opx[x - x0, y - y0] = px[x, y]
        bbox = out.getbbox()
        if bbox:
            out = out.crop((max(0, bbox[0] - 2), max(0, bbox[1] - 2), min(out.width, bbox[2] + 2), min(out.height, bbox[3] + 2)))
        results.append(out)
    return results


def resize_max(im: Image.Image, max_dim: int) -> Image.Image:
    w, h = im.size
    scale = min(1.0, max_dim / max(w, h))
    resized = im.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.Resampling.LANCZOS)
    return polish_hd_rgba(resized) if resized.mode == "RGBA" else polish_hd_rgb(resized)


def make_portrait(sprite_rgba: Image.Image, size: int = 128, focus_top: float = 0.04, zoom_frac: float = 0.65, x_bias: float = 0.5) -> Image.Image:
    w, h = sprite_rgba.size
    side = max(24, int(min(w, h) * zoom_frac))
    cx = int(w * x_bias)
    y0 = int(h * focus_top)
    x0 = max(0, min(w - side, cx - side // 2))
    y0 = max(0, min(h - side, y0))
    return polish_hd_rgba(sprite_rgba.crop((x0, y0, x0 + side, y0 + side)).resize((size, size), Image.Resampling.LANCZOS))


def to_webp_data_url(im: Image.Image, quality: int = 90) -> tuple[str, bytes]:
    buf = io.BytesIO()
    im.save(buf, format="WEBP", quality=quality, method=6)
    raw = buf.getvalue()
    return f"data:image/webp;base64,{base64.b64encode(raw).decode('ascii')}", raw


extracted = {}

# 1. Native Full-Resolution HD World Map & 3 Biome Battlefield Maps (1344x756 -> crisp HD!)
extracted["map_world"] = (polish_hd_rgb(Image.open(WORLD_MAP_IMG).convert("RGB"), 1.24, 1.08, 1.05), 88)
extracted["map_zhuojun"] = (polish_hd_rgb(Image.open(MAP_ZHUOJUN_IMG).convert("RGB"), 1.26, 1.10, 1.06), 88)
extracted["map_guandu"] = (polish_hd_rgb(Image.open(MAP_GUANDU_IMG).convert("RGB"), 1.26, 1.09, 1.06), 88)
extracted["map_chibi"] = (polish_hd_rgb(Image.open(MAP_CHIBI_IMG).convert("RGB"), 1.26, 1.12, 1.06), 88)

# 2. Core Buildings (Retina HD!)
bldg_names = [
    ("shu_camp", 340, True),
    ("enemy_camp", 340, True),
    ("granary", 280, True),
    ("shu_tower", 240, True),
    ("enemy_tower", 240, True),
    ("catapult", 230, True),
]
for cell, (name, max_dim, holes) in zip(split_grid_2x3(BLDG_IMG), bldg_names):
    extracted[name] = (resize_max(remove_white_bg(cell, remove_interior_white_holes=holes), max_dim), 90)

# 2b. NEW v3.3 Hand-Painted Siege Engines & Forward Outposts + Carved Stone Build Pad!
siege_outpost_names = [
    ("ram", 260, True),
    ("siege_tower", 260, True),
    ("outpost_barracks", 290, True),
    ("outpost_medic", 250, True),
    ("build_pad", 250, True),
    ("outpost_catapult", 250, True),
]
siege_full = {}
for cell, (name, max_dim, holes) in zip(split_grid_2x3(SIEGE_OUTPOST_IMG), siege_outpost_names):
    sp = remove_white_bg(cell, remove_interior_white_holes=holes)
    siege_full[name] = sp
    extracted[name] = (resize_max(sp, max_dim), 90)

extracted["portrait_ram"] = (make_portrait(siege_full["ram"], size=128, focus_top=0.05, zoom_frac=0.92, x_bias=0.52), 88)
extracted["portrait_siege_tower"] = (make_portrait(siege_full["siege_tower"], size=128, focus_top=0.04, zoom_frac=0.88, x_bias=0.50), 88)

# 3. Core 4 Troops + Guan Yu + Zhang Fei (Retina HD!)
shu_names = [
    ("shield", 180),
    ("spear", 186),
    ("cavalry", 210),
    ("archer", 182),
    ("guanyu", 256),
    ("zhangfei", 256),
]
full_sprites = {}
shu_comps = extract_6_components(SHU_IMG)
assert len(shu_comps) == 6
for sp, (name, max_dim) in zip(shu_comps, shu_names):
    full_sprites[name] = sp
    extracted[name] = (resize_max(sp, max_dim), 90)

# 4. Wei, Wu, Zhao Yun & Lu Bu Heroes (Retina HD!)
h2_names = [
    ("caocao", 248),
    ("xiahou", 248),
    ("sunce", 256),
    ("zhouyu", 248),
    ("zhaoyun", 256),
    ("lvbu", 266),
]
h2_comps = extract_6_components(HEROES2_IMG)
assert len(h2_comps) == 6
for sp, (name, max_dim) in zip(h2_comps, h2_names):
    full_sprites[name] = sp
    extracted[name] = (resize_max(sp, max_dim), 90)

# Portraits for all 4 troops + 8 heroes (crisp 128px Retina portraits!)
portrait_cfg = {
    "shield": (0.04, 0.72, 0.45),
    "spear": (0.04, 0.68, 0.43),
    "cavalry": (0.04, 0.66, 0.56),
    "archer": (0.04, 0.70, 0.44),
    "guanyu": (0.02, 0.54, 0.42),
    "zhangfei": (0.03, 0.54, 0.56),
    "caocao": (0.04, 0.54, 0.44),
    "xiahou": (0.04, 0.54, 0.46),
    "sunce": (0.04, 0.56, 0.50),
    "zhouyu": (0.04, 0.54, 0.42),
    "zhaoyun": (0.04, 0.54, 0.45),
    "lvbu": (0.14, 0.50, 0.56),
}
for name, (top_f, zf, xb) in portrait_cfg.items():
    extracted[f"portrait_{name}"] = (make_portrait(full_sprites[name], size=128, focus_top=top_f, zoom_frac=zf, x_bias=xb), 88)

# 5. Enemy Units & Fire Scroll (Retina HD!)
enemy_names = [
    ("yellow_turban", 180, False),
    ("yellow_archer", 182, False),
    ("yellow_cavalry", 210, False),
    ("dengmao", 244, False),
    ("chengyuanzhi", 256, False),
    ("tactic_fire", 140, True),
]
for cell, (name, max_dim, is_glow) in zip(split_grid_2x3(ENEMY_IMG), enemy_names):
    sp = remove_white_bg(cell, remove_interior_white_holes=not is_glow, glow_mode=is_glow)
    extracted[name] = (resize_max(sp, max_dim), 90)

# 6. Emerald Rally Scroll (Retina HD!)
rally_im = Image.open(RALLY_IMG).convert("RGB")
extracted["tactic_rally"] = (resize_max(remove_white_bg(rally_im, remove_interior_white_holes=False, glow_mode=True), 140), 90)

data_urls = {}
total_bytes = 0
for key, (im, q) in extracted.items():
    url, raw = to_webp_data_url(im, quality=q)
    data_urls[key] = url
    total_bytes += len(raw)
    with open(os.path.join(OUT_ASSETS, f"{key}.webp"), "wb") as f:
        f.write(raw)
    print(f"  {key:22s} {im.size[0]:4d}x{im.size[1]:<4d}  {len(raw)/1024:6.1f} KB")

print(f"TOTAL HD WEBP ASSET PAYLOAD: {total_bytes/1024:.1f} KB ({len(extracted)} sprites)")

ts_lines = [
    "// Auto-generated by scripts/extract_sprites.py — HD Retina Three Kingdoms Kingdom Rush WebP Sprite Atlas (v3.3)",
    "export const SPRITE_DATA_URLS = " + json.dumps(data_urls, ensure_ascii=False, indent=2) + " as const;",
    "export type SpriteKey = keyof typeof SPRITE_DATA_URLS;",
]
with open(OUT_TS, "w", encoding="utf-8") as f:
    f.write("\n".join(ts_lines) + "\n")

# Save check sheet for the 6 newly extracted siege/outpost sprites
new_keys = ["ram", "siege_tower", "outpost_barracks", "outpost_medic", "build_pad", "outpost_catapult",
            "portrait_ram", "portrait_siege_tower"]
cell_s = 190
check_im = Image.new("RGBA", (4 * cell_s, 2 * cell_s), (102, 134, 65, 255))
draw = ImageDraw.Draw(check_im)
for idx, k in enumerate(new_keys):
    r_idx, c_idx = divmod(idx, 4)
    im = extracted[k][0].convert("RGBA")
    thumb = resize_max(im, cell_s - 28)
    check_im.alpha_composite(thumb, (c_idx * cell_s + (cell_s - thumb.size[0]) // 2, r_idx * cell_s + (cell_s - thumb.size[1]) // 2 - 8))
    draw.text((c_idx * cell_s + 8, (r_idx + 1) * cell_s - 18), k, fill=(255, 255, 220, 255))
check_im.save(SCRATCH_CHECK)
print("Saved HD v3.3 check sheet:", SCRATCH_CHECK)

