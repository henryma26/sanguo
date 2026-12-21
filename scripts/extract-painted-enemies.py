#!/usr/bin/env python3
"""
Extracts 4-frame hand-painted walk/gallop cycles for all 6 Yellow Turban enemies
from their 4x1 horizontal animation strips using 2D connected-component clustering
(so diagonally overlapping spear tips, axe heads, horse tails, and floating magic
wisps are NEVER clipped across vertical cuts!), packs all 24 frames into
`public/assets/enemies/yellow_turban_enemies.png` + `yellow_turban_enemies.json`.
"""

import collections
import json
import os
from PIL import Image

ARTIFACT_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/4a34928b-17d3-4a99-a978-0d45db00cf9b"
OUT_ENEMY_DIR = os.path.join("public", "assets", "enemies")
os.makedirs(OUT_ENEMY_DIR, exist_ok=True)

WALK_SHEETS = [
    ("yt_infantry", "walk4_yt_infantry_1797871312617.jpg", 124, True),
    ("yt_shield", "walk4_yt_shield_1797871311262.jpg", 130, True),
    ("yt_cavalry", "walk4_yt_cavalry_1797871324735.jpg", 140, True),
    ("yt_elite", "walk4_yt_elite_1797871322912.jpg", 136, True),
    ("boss_zhangbao", "walk4_boss_zhangbao_1797871316034.jpg", 152, False),
    ("boss_zhangjiao", "walk4_boss_zhangjiao_1797871325445.jpg", 158, False),
]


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

    if clear_interior_pockets:
        for y in range(h):
            for x in range(w):
                r, g, b, a = pix[x, y]
                if a > 0 and r >= 246 and g >= 246 and b >= 246 and (max(r, g, b) - min(r, g, b)) <= 8:
                    pix[x, y] = (0, 0, 0, 0)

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


def extract_frames_by_connected_components(rgba: Image.Image, expected: int = 4) -> list[Image.Image]:
    """
    Find all 2D connected components, identify the 4 main character bodies,
    assign detached wisps/particles (area >= 40 px) to their nearest body centroid
    using horizontal center distance, and crop each frame cleanly with ZERO overlap!
    """
    w, h = rgba.size
    pix = rgba.load()
    visited = [[False] * w for _ in range(h)]
    comps = []

    for y in range(h):
        for x in range(w):
            if pix[x, y][3] > 20 and not visited[y][x]:
                pts = []
                q = collections.deque([(x, y)])
                visited[y][x] = True
                minx = maxx = x
                miny = maxy = y
                sumx = 0.0
                while q:
                    cx, cy = q.popleft()
                    pts.append((cx, cy))
                    sumx += cx
                    if cx < minx:
                        minx = cx
                    if cx > maxx:
                        maxx = cx
                    if cy < miny:
                        miny = cy
                    if cy > maxy:
                        maxy = cy
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and pix[nx, ny][3] > 20:
                            visited[ny][nx] = True
                            q.append((nx, ny))
                if len(pts) >= 40:
                    comps.append({
                        "pts": pts,
                        "area": len(pts),
                        "cx": sumx / len(pts),
                        "bbox": (minx, miny, maxx, maxy),
                    })

    # The 4 largest connected components are the 4 character bodies
    comps.sort(key=lambda c: c["area"], reverse=True)
    if len(comps) < expected:
        raise RuntimeError(f"Expected at least {expected} components, found {len(comps)}")

    bodies = sorted(comps[:expected], key=lambda c: c["cx"])
    groups = [[b] for b in bodies]
    body_centers = [b["cx"] for b in bodies]

    # Attach any smaller detached wisps/aura pieces to the nearest character body
    for extra in comps[expected:]:
        best_idx = min(range(expected), key=lambda i: abs(extra["cx"] - body_centers[i]))
        groups[best_idx].append(extra)

    frames = []
    for grp in groups:
        minx = min(c["bbox"][0] for c in grp)
        miny = min(c["bbox"][1] for c in grp)
        maxx = max(c["bbox"][2] for c in grp)
        maxy = max(c["bbox"][3] for c in grp)
        pad = 2
        fw = maxx - minx + 1 + pad * 2
        fh = maxy - miny + 1 + pad * 2
        out = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        opix = out.load()
        for c in grp:
            for cx, cy in c["pts"]:
                opix[cx - minx + pad, cy - miny + pad] = pix[cx, cy]
        frames.append(out)
    return frames


def compute_foot_pivot_x(im: Image.Image) -> float:
    """Compute normalized X anchor from the lower 30% (legs/boots) center of mass."""
    alpha = im.getchannel("A")
    w, h = im.size
    y0 = int(h * 0.68)
    total = 0.0
    xs = 0.0
    pix = alpha.load()
    for y in range(y0, h):
        for x in range(w):
            a = pix[x, y]
            if a > 32:
                total += a
                xs += x * a
    if total < 1:
        return 0.5
    return round(max(0.28, min(0.72, (xs / total) / max(1, w))), 3)


def main():
    rows_data = []
    pad = 8

    for eid, filename, target_h, clear_pockets in WALK_SHEETS:
        src = os.path.join(ARTIFACT_DIR, filename)
        sheet_rgb = Image.open(src).convert("RGB")
        cleaned_strip = remove_white_bg_clean(sheet_rgb, thresh=236, clear_interior_pockets=clear_pockets)
        raw_frames = extract_frames_by_connected_components(cleaned_strip, expected=4)

        heights = sorted(im.height for im in raw_frames)
        ref_h = (heights[1] + heights[2]) / 2.0
        scale = target_h / max(1.0, ref_h)

        row_frames = []
        for idx, im in enumerate(raw_frames):
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
            px = compute_foot_pivot_x(resized)
            row_frames.append((f"{eid}_{idx}", resized, (px, 0.94)))
        rows_data.append((eid, row_frames))
        print(f"Extracted {eid}: 4 clean frames ({', '.join(f'{im.width}x{im.height}' for _, im, _ in row_frames)})")

    row_widths = [sum(im.width + pad for _, im, _ in rframes) + pad for _, rframes in rows_data]
    row_heights = [max(im.height for _, im, _ in rframes) + pad for _, rframes in rows_data]
    total_w = max(row_widths)
    total_h = sum(row_heights) + pad

    atlas = Image.new("RGBA", (total_w, total_h), (0, 0, 0, 0))
    frames = {}
    y = pad
    for (eid, rframes), rh in zip(rows_data, row_heights):
        x = pad
        for idx, (fname, im, pivot) in enumerate(rframes):
            atlas.paste(im, (x, y), im)
            entry = {
                "frame": {"x": x, "y": y, "w": im.width, "h": im.height},
                "pivot": {"x": pivot[0], "y": pivot[1]},
            }
            frames[fname] = entry
            if idx == 0:
                frames[eid] = entry
            x += im.width + pad
        y += rh

    png_path = os.path.join(OUT_ENEMY_DIR, "yellow_turban_enemies.png")
    json_path = os.path.join(OUT_ENEMY_DIR, "yellow_turban_enemies.json")
    atlas.save(png_path, "PNG", optimize=True)
    meta = {
        "meta": {
            "image": "yellow_turban_enemies.png",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": 1,
            "walkFrames": 4,
        },
        "frames": frames,
    }
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Packed {png_path} ({atlas.width}x{atlas.height}, {os.path.getsize(png_path)//1024} KB)")


if __name__ == "__main__":
    main()
