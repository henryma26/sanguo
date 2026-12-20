#!/usr/bin/env python3
"""
Generates crisp, bold-ink (#0c0910), 2x supersampled cel-shaded transparent PNG
Cutout Texture Atlases + JSON descriptors for the Three Kingdoms TD heroes:
  - guan_yu_cutout.png / guan_yu_cutout.json
  - huang_zhong_cutout.png / huang_zhong_cutout.json
  - zhuge_liang_cutout.png / zhuge_liang_cutout.json

Design rules (matching user-approved visual direction):
  - Compact 3-head Kingdom-Rush TD proportions
  - Bold #0c0910 ink contours, vivid cel highlights & dark shading
  - Helmets & caps raised cleanly above eyebrows & fierce eyes
  - Guan Yu's crimson face fully visible with lowered slim beard
"""

import json
import os
from PIL import Image, ImageDraw

OUT_DIR = os.path.join("public", "assets", "characters")
os.makedirs(OUT_DIR, exist_ok=True)

INK = (12, 9, 16, 255)
WHITE = (255, 255, 255, 255)
GOLD = (245, 190, 62, 255)
GOLD_HI = (254, 240, 138, 255)
GOLD_SH = (168, 112, 24, 255)
STEEL = (203, 213, 225, 255)
STEEL_HI = (248, 250, 252, 255)
STEEL_SH = (100, 116, 139, 255)


def make_hi_canvas(w: int, h: int):
    img = Image.new("RGBA", (w * 2, h * 2), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def finish_part(img: Image.Image) -> Image.Image:
    return img.resize((img.width // 2, img.height // 2), Image.Resampling.LANCZOS)


def draw_legs(boot_col, trim_col, robe_col):
    img, d = make_hi_canvas(54, 40)
    # Two planted armored boots + lower skirt hem
    # Left boot
    d.rounded_rectangle([14, 34, 42, 74], radius=10, fill=boot_col, outline=INK, width=5)
    d.rounded_rectangle([12, 58, 48, 76], radius=8, fill=boot_col, outline=INK, width=5)
    d.rectangle([16, 46, 40, 54], fill=trim_col, outline=INK, width=3)
    # Right boot
    d.rounded_rectangle([62, 34, 90, 74], radius=10, fill=boot_col, outline=INK, width=5)
    d.rounded_rectangle([60, 58, 98, 76], radius=8, fill=boot_col, outline=INK, width=5)
    d.rectangle([64, 46, 88, 54], fill=trim_col, outline=INK, width=3)
    # Waist skirt plates over thighs
    d.polygon([(16, 12), (92, 12), (98, 44), (10, 44)], fill=robe_col, outline=INK, width=5)
    d.polygon([(46, 12), (62, 12), (66, 48), (42, 48)], fill=trim_col, outline=INK, width=4)
    return finish_part(img)


def draw_cape(main_col, shade_col, edge_col):
    img, d = make_hi_canvas(56, 72)
    pts = [(66, 10), (96, 22), (82, 132), (24, 136), (10, 96), (34, 24)]
    d.polygon(pts, fill=main_col, outline=INK, width=6)
    d.polygon([(52, 22), (76, 30), (62, 122), (34, 118)], fill=shade_col)
    d.line([(24, 134), (82, 130)], fill=edge_col, width=7)
    return finish_part(img)


def draw_torso(armor_col, armor_hi, sash_col, belt_col, style="warrior"):
    img, d = make_hi_canvas(64, 58)
    if style == "strategist":
        # Scholarly white/gold crane robe with wide collar
        d.polygon([(20, 14), (108, 14), (118, 104), (10, 104)], fill=armor_col, outline=INK, width=6)
        # Diagonal robe lapel
        d.line([(36, 14), (86, 84)], fill=INK, width=6)
        d.line([(90, 14), (58, 60)], fill=INK, width=6)
        d.line([(42, 18), (82, 76)], fill=sash_col, width=8)
        # Gold waist belt + jade pendant
        d.rounded_rectangle([18, 76, 110, 96], radius=6, fill=belt_col, outline=INK, width=5)
        d.ellipse([54, 78, 74, 98], fill=armor_hi, outline=INK, width=4)
        # Crane emblem
        d.ellipse([48, 38, 80, 66], fill=armor_hi, outline=INK, width=4)
    else:
        # Armored lamellar breastplate + shoulder pauldrons
        d.rounded_rectangle([18, 16, 110, 102], radius=22, fill=armor_col, outline=INK, width=6)
        # Chest highlight plates
        d.rounded_rectangle([30, 26, 98, 64], radius=12, fill=armor_hi, outline=INK, width=4)
        d.line([(32, 45), (96, 45)], fill=INK, width=4)
        # Center dragon/chest medallion
        d.ellipse([52, 34, 76, 58], fill=GOLD, outline=INK, width=4)
        d.ellipse([58, 40, 70, 52], fill=GOLD_HI)
        # Belt & buckle
        d.rounded_rectangle([16, 74, 112, 96], radius=8, fill=sash_col, outline=INK, width=5)
        d.rounded_rectangle([50, 72, 78, 98], radius=6, fill=belt_col, outline=INK, width=4)
        # Pauldron shoulder cap hints
        d.ellipse([6, 10, 44, 44], fill=GOLD, outline=INK, width=5)
        d.ellipse([84, 10, 122, 44], fill=GOLD, outline=INK, width=5)
    return finish_part(img)


def draw_arm(sleeve_col, cuff_col, skin_col, bracer_col, is_back=False):
    img, d = make_hi_canvas(40, 46)
    # Shoulder/upper sleeve
    d.rounded_rectangle([10, 8, 56, 58], radius=18, fill=sleeve_col, outline=INK, width=5)
    # Bracer / cuff
    d.rounded_rectangle([24, 38, 66, 72], radius=12, fill=bracer_col, outline=INK, width=5)
    d.line([(26, 48), (64, 48)], fill=cuff_col, width=5)
    # Fist
    d.ellipse([44, 52, 74, 82], fill=skin_col, outline=INK, width=5)
    if is_back:
        # Subtle shading tint for far arm
        overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
        img = Image.alpha_composite(img, overlay)
    return finish_part(img)


def draw_guanyu_head():
    img, d = make_hi_canvas(68, 86)
    skin = (205, 86, 72, 255)  # Guan Yu's iconic crimson face
    skin_hi = (232, 118, 102, 255)
    green = (22, 130, 84, 255)
    green_hi = (52, 211, 153, 255)

    # Flowing black long beard starting LOW at jaw (keeps crimson face & mustache clearly visible!)
    d.polygon([(46, 104), (92, 104), (86, 152), (68, 168), (50, 150)], fill=(20, 18, 24, 255), outline=INK, width=5)
    d.line([(60, 112), (60, 154)], fill=(58, 54, 68, 255), width=3)
    d.line([(76, 112), (74, 154)], fill=(58, 54, 68, 255), width=3)

    # Round strong jaw / crimson face
    d.ellipse([30, 44, 108, 116], fill=skin, outline=INK, width=6)
    d.ellipse([44, 52, 92, 92], fill=skin_hi)

    # Raised green silk war turban & golden crest (HIGH above eyebrows!)
    d.rounded_rectangle([26, 18, 110, 56], radius=18, fill=green, outline=INK, width=6)
    d.rounded_rectangle([34, 24, 102, 42], radius=10, fill=green_hi)
    # Gold brow headband sitting cleanly ABOVE brows (y=46..54)
    d.rounded_rectangle([28, 44, 108, 56], radius=5, fill=GOLD, outline=INK, width=4)
    # Top dragon crest
    d.polygon([(58, 4), (78, 4), (84, 28), (52, 28)], fill=GOLD, outline=INK, width=4)
    d.ellipse([60, 10, 76, 24], fill=(220, 38, 38, 255), outline=INK, width=3)
    # Flowing turban ribbons on back
    d.polygon([(26, 36), (6, 60), (16, 74), (34, 52)], fill=green, outline=INK, width=4)

    # Fierce phoenix eyebrows & eyes (100% uncovered below headband!)
    d.line([(46, 66), (66, 72)], fill=INK, width=6)
    d.line([(98, 65), (78, 72)], fill=INK, width=6)
    # Eyes
    d.ellipse([48, 74, 64, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([78, 74, 94, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([54, 76, 62, 84], fill=INK)
    d.ellipse([84, 76, 92, 84], fill=INK)
    # Nose & neat mustache
    d.line([(72, 80), (74, 92)], fill=(138, 42, 34, 255), width=4)
    d.arc([50, 92, 94, 110], start=195, end=345, fill=(20, 18, 24, 255), width=6)
    return finish_part(img)


def draw_guanyu_weapon():
    img, d = make_hi_canvas(54, 136)
    # Long golden/obsidian polearm shaft
    d.line([(28, 256), (44, 74)], fill=INK, width=14)
    d.line([(28, 256), (44, 74)], fill=(161, 98, 7, 255), width=8)
    # Dragon collar hilt
    d.ellipse([30, 62, 62, 92], fill=GOLD, outline=INK, width=5)
    # Red tassel
    d.polygon([(36, 86), (12, 118), (30, 126), (46, 94)], fill=(220, 38, 38, 255), outline=INK, width=4)
    # Iconic Green Dragon Crescent Blade
    blade_pts = [(42, 70), (50, 10), (76, 8), (96, 36), (92, 72), (66, 86), (44, 78)]
    d.polygon(blade_pts, fill=STEEL, outline=INK, width=6)
    # Razor edge highlight + jade dragon spine
    d.polygon([(56, 16), (74, 14), (88, 38), (84, 66), (68, 74)], fill=STEEL_HI)
    d.line([(48, 68), (58, 24)], fill=(16, 185, 129, 255), width=7)
    # Bottom pommel spike
    d.polygon([(20, 250), (36, 252), (26, 268)], fill=GOLD, outline=INK, width=4)
    return finish_part(img)


def draw_huangzhong_head():
    img, d = make_hi_canvas(68, 80)
    skin = (238, 192, 152, 255)
    skin_hi = (250, 214, 180, 255)
    white_hair = (241, 245, 249, 255)
    hair_sh = (148, 163, 184, 255)

    # White veteran beard at chin
    d.polygon([(46, 106), (92, 106), (82, 146), (68, 156), (54, 146)], fill=white_hair, outline=INK, width=5)
    d.line([(62, 114), (64, 146)], fill=hair_sh, width=3)
    d.line([(76, 114), (74, 146)], fill=hair_sh, width=3)

    # Face
    d.ellipse([30, 46, 108, 116], fill=skin, outline=INK, width=6)
    d.ellipse([44, 54, 92, 92], fill=skin_hi)

    # Raised golden archer helmet + crimson plume (HIGH above eyebrows!)
    d.polygon([(58, 2), (82, 6), (96, 26), (52, 28)], fill=(220, 38, 38, 255), outline=INK, width=5)
    d.chord([24, 18, 112, 74], start=180, end=360, fill=GOLD, outline=INK, width=6)
    d.chord([34, 24, 102, 56], start=180, end=360, fill=GOLD_HI)
    # Raised brow rim cleanly above eyes
    d.rounded_rectangle([24, 44, 112, 56], radius=6, fill=GOLD_SH, outline=INK, width=4)
    d.ellipse([60, 32, 78, 48], fill=(239, 68, 68, 255), outline=INK, width=3)

    # Thick white eyebrows & sharp sniper eyes (100% uncovered!)
    d.line([(44, 66), (66, 72)], fill=white_hair, width=7)
    d.line([(98, 66), (78, 72)], fill=white_hair, width=7)
    d.line([(44, 64), (66, 70)], fill=INK, width=3)
    d.line([(98, 64), (78, 70)], fill=INK, width=3)
    d.ellipse([48, 75, 64, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([78, 75, 94, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([55, 77, 63, 84], fill=INK)
    d.ellipse([85, 77, 93, 84], fill=INK)
    # White mustache
    d.arc([48, 94, 92, 112], start=195, end=345, fill=white_hair, width=7)
    return finish_part(img)


def draw_huangzhong_quiver_cape():
    img, d = make_hi_canvas(58, 74)
    # Flowing amber-red archer scarf/cape + back quiver with red-fletched arrows!
    d.polygon([(64, 14), (96, 26), (82, 134), (24, 136), (12, 92), (34, 30)], fill=(180, 38, 38, 255), outline=INK, width=6)
    # Quiver cylinder protruding diagonally behind shoulder
    d.polygon([(18, 28), (44, 18), (64, 78), (38, 88)], fill=(120, 62, 24, 255), outline=INK, width=5)
    d.line([(24, 42), (48, 32)], fill=GOLD, width=6)
    # Red arrow fletchings sticking out
    for ox in (0, 10, 20):
        d.line([(24 + ox, 24), (16 + ox, 4)], fill=GOLD_HI, width=4)
        d.polygon([(12 + ox, 4), (24 + ox, 2), (22 + ox, 16), (10 + ox, 16)], fill=(239, 68, 68, 255), outline=INK, width=3)
    return finish_part(img)


def draw_huangzhong_bow():
    img, d = make_hi_canvas(48, 96)
    # Recurve golden dragon warbow + taut string + fiery golden arrow
    # Bowstring
    d.line([(24, 16), (24, 176)], fill=(254, 243, 199, 255), width=4)
    # Upper & lower recurve bow limbs
    d.arc([-18, 12, 78, 180], start=275, end=85, fill=INK, width=18)
    d.arc([-18, 12, 78, 180], start=275, end=85, fill=GOLD, width=10)
    d.arc([-14, 18, 72, 174], start=282, end=78, fill=GOLD_HI, width=4)
    # Grip
    d.rounded_rectangle([62, 82, 78, 110], radius=4, fill=(185, 28, 28, 255), outline=INK, width=4)
    # Nocked golden arrow
    d.line([(22, 96), (92, 96)], fill=GOLD_HI, width=5)
    d.polygon([(80, 86), (95, 96), (80, 106)], fill=STEEL_HI, outline=INK, width=3)
    return finish_part(img)


def draw_zhuge_head():
    img, d = make_hi_canvas(68, 86)
    skin = (246, 212, 186, 255)
    skin_hi = (255, 232, 212, 255)
    silk = (30, 41, 59, 255)
    silk_hi = (51, 65, 85, 255)

    # Scholarly goatee
    d.polygon([(60, 112), (76, 112), (71, 134), (65, 134)], fill=(28, 25, 36, 255), outline=INK, width=3)

    # Calm handsome strategist face
    d.ellipse([30, 48, 106, 118], fill=skin, outline=INK, width=6)
    d.ellipse([44, 56, 90, 96], fill=skin_hi)

    # Iconic Zhuge Liang tall Daoist silk crown (綸巾) — sits cleanly high above forehead
    d.polygon([(36, 8), (100, 8), (106, 54), (30, 54)], fill=silk, outline=INK, width=6)
    d.polygon([(44, 14), (92, 14), (96, 38), (40, 38)], fill=silk_hi)
    # Gold crane headband & jade pin
    d.rounded_rectangle([28, 44, 108, 56], radius=5, fill=GOLD, outline=INK, width=4)
    d.ellipse([60, 26, 76, 42], fill=(56, 189, 248, 255), outline=INK, width=4)
    # Flowing ribbons on back
    d.polygon([(30, 44), (8, 82), (20, 90), (38, 58)], fill=silk, outline=INK, width=4)

    # Calm wise eyes & brows
    d.line([(46, 68), (64, 70)], fill=INK, width=5)
    d.line([(94, 68), (76, 70)], fill=INK, width=5)
    d.ellipse([48, 75, 64, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([76, 75, 92, 86], fill=WHITE, outline=INK, width=3)
    d.ellipse([54, 77, 62, 84], fill=INK)
    d.ellipse([82, 77, 90, 84], fill=INK)
    # Slight serene smile
    d.arc([58, 96, 80, 106], start=15, end=165, fill=(136, 68, 58, 255), width=4)
    return finish_part(img)


def draw_zhuge_fan():
    img, d = make_hi_canvas(54, 64)
    # Jade handle
    d.line([(16, 114), (36, 74)], fill=INK, width=10)
    d.line([(16, 114), (36, 74)], fill=GOLD, width=5)
    # Luminous white crane feather fan with sky-blue lightning aura tips
    d.pieslice([8, 8, 104, 104], start=205, end=355, fill=(248, 250, 252, 255), outline=INK, width=6)
    d.pieslice([18, 18, 94, 94], start=215, end=345, fill=(224, 242, 254, 255))
    # Feather ribs
    for angle_end in [(34, 22), (56, 14), (78, 22), (92, 42)]:
        d.line([(40, 74), angle_end], fill=(56, 189, 248, 255), width=4)
    d.ellipse([30, 64, 48, 82], fill=GOLD, outline=INK, width=4)
    return finish_part(img)


def pack_atlas(hero_id: str, parts: dict):
    pad = 8
    total_w = sum(im.width + pad for im, _ in parts.values()) + pad
    max_h = max(im.height for im, _ in parts.values()) + pad * 2
    sheet = Image.new("RGBA", (total_w, max_h), (0, 0, 0, 0))
    frames = {}
    x = pad
    for name, (im, pivot) in parts.items():
        sheet.paste(im, (x, pad), im)
        frames[name] = {
            "frame": {"x": x, "y": pad, "w": im.width, "h": im.height},
            "pivot": {"x": pivot[0], "y": pivot[1]},
        }
        x += im.width + pad

    png_name = f"{hero_id}_cutout.png"
    json_name = f"{hero_id}_cutout.json"
    sheet.save(os.path.join(OUT_DIR, png_name), "PNG")
    meta = {
        "meta": {
            "image": png_name,
            "size": {"w": sheet.width, "h": sheet.height},
            "scale": 1,
        },
        "frames": frames,
    }
    with open(os.path.join(OUT_DIR, json_name), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print(f"Generated {png_name} ({sheet.width}x{sheet.height}) + {json_name}")


def main():
    # 1. Guan Yu (polearm)
    pack_atlas(
        "guan_yu",
        {
            "legs": (draw_legs((30, 41, 34, 255), GOLD, (22, 118, 76, 255)), (0.5, 0.94)),
            "cape": (draw_cape((185, 28, 28, 255), (127, 29, 29, 255), GOLD), (0.72, 0.14)),
            "torso": (draw_torso((22, 118, 76, 255), (34, 165, 108, 255), (153, 27, 27, 255), GOLD), (0.5, 0.88)),
            "head": (draw_guanyu_head(), (0.5, 0.72)),
            "back_arm": (draw_arm((20, 96, 62, 255), GOLD, (205, 86, 72, 255), GOLD_SH, True), (0.25, 0.22)),
            "front_arm": (draw_arm((22, 128, 82, 255), GOLD_HI, (205, 86, 72, 255), GOLD, False), (0.32, 0.22)),
            "weapon": (draw_guanyu_weapon(), (0.34, 0.76)),
        },
    )

    # 2. Huang Zhong (archer)
    pack_atlas(
        "huang_zhong",
        {
            "legs": (draw_legs((68, 44, 24, 255), GOLD, (180, 110, 24, 255)), (0.5, 0.94)),
            "cape": (draw_huangzhong_quiver_cape(), (0.72, 0.2)),
            "torso": (draw_torso((194, 120, 22, 255), (245, 178, 48, 255), (153, 27, 27, 255), GOLD_HI), (0.5, 0.88)),
            "head": (draw_huangzhong_head(), (0.5, 0.76)),
            "back_arm": (draw_arm((168, 96, 20, 255), GOLD, (238, 192, 152, 255), GOLD_SH, True), (0.2, 0.35)),
            "front_arm": (draw_arm((208, 128, 24, 255), GOLD_HI, (238, 192, 152, 255), GOLD, False), (0.28, 0.32)),
            "weapon": (draw_huangzhong_bow(), (0.45, 0.5)),
        },
    )

    # 3. Zhuge Liang (strategist)
    pack_atlas(
        "zhuge_liang",
        {
            "legs": (draw_legs((30, 41, 59, 255), (56, 189, 248, 255), (226, 232, 240, 255)), (0.5, 0.95)),
            "cape": (draw_cape((226, 232, 240, 255), (186, 230, 253, 255), GOLD), (0.72, 0.16)),
            "torso": (
                draw_torso((241, 245, 249, 255), (186, 230, 253, 255), (30, 58, 138, 255), GOLD, style="strategist"),
                (0.5, 0.88),
            ),
            "head": (draw_zhuge_head(), (0.5, 0.78)),
            "back_arm": (draw_arm((203, 213, 225, 255), GOLD, (246, 212, 186, 255), (56, 189, 248, 255), True), (0.25, 0.25)),
            "front_arm": (draw_arm((241, 245, 249, 255), GOLD_HI, (246, 212, 186, 255), GOLD, False), (0.3, 0.24)),
            "weapon": (draw_zhuge_fan(), (0.22, 0.76)),
        },
    )


if __name__ == "__main__":
    main()
