#!/usr/bin/env python3
"""
Studio-grade 3x supersampled cel-shaded Cutout Texture Atlas generator for:
  - guan_yu_cutout.png / guan_yu_cutout.json
  - huang_zhong_cutout.png / huang_zhong_cutout.json
  - zhuge_liang_cutout.png / zhuge_liang_cutout.json

Uses true linear/radial gradient shading, metallic specular highlights,
GaussianBlur luminous weapon auras, and crisp bold #0c0910 ink outlines
matching the approved Kingdom-Rush / Three Kingdoms TD art style.
"""

import json
import math
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT_DIR = os.path.join("public", "assets", "characters")
os.makedirs(OUT_DIR, exist_ok=True)

S = 3  # 3x supersampling for razor-sharp anti-aliased ink & gradients
INK = (12, 9, 16, 255)
WHITE = (255, 255, 255, 255)


def px(v: float) -> int:
    return int(round(v * S))


def new_layer(w: int, h: int) -> Image.Image:
    return Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))


def downscale(img: Image.Image) -> Image.Image:
    return img.resize((img.width // S, img.height // S), Image.Resampling.LANCZOS)


def make_vgrad(w: int, h: int, top_rgba, bot_rgba) -> Image.Image:
    """Create a smooth vertical RGBA gradient image."""
    grad = Image.new("RGBA", (1, h))
    gpx = grad.load()
    for y in range(h):
        t = y / max(1, h - 1)
        gpx[0, y] = tuple(int(top_rgba[c] + (bot_rgba[c] - top_rgba[c]) * t) for c in range(4))
    return grad.resize((w, h), Image.Resampling.BILINEAR)


def fill_grad_shape(base: Image.Image, draw_mask_fn, top_rgba, bot_rgba, outline=INK, width=2.2):
    """Fill an arbitrary shape with a vertical gradient and crisp dark ink contour."""
    mask = Image.new("L", base.size, 0)
    md = ImageDraw.Draw(mask)
    draw_mask_fn(md)
    grad = make_vgrad(base.width, base.height, top_rgba, bot_rgba)
    shaped = Image.new("RGBA", base.size, (0, 0, 0, 0))
    shaped.paste(grad, (0, 0), mask)
    base.alpha_composite(shaped)
    if outline and width > 0:
        od = ImageDraw.Draw(base)
        draw_mask_fn(od, outline=outline, width=px(width))


def add_glow(base: Image.Image, draw_glow_fn, color_rgba, blur_radius=6.0):
    """Add soft luminous aura bloom behind/over weapons & magic elements."""
    glow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    draw_glow_fn(gd, color_rgba)
    glow = glow.filter(ImageFilter.GaussianBlur(radius=blur_radius * S))
    base.alpha_composite(glow)


def draw_shaded_legs(boot_top, boot_bot, skirt_top, skirt_bot, trim_top, trim_bot):
    w, h = 48, 34
    img = new_layer(w, h)
    # Left & right planted armored boots
    for bx in (9, 27):
        def boot_fn(d, bx=bx, outline=None, width=0):
            d.rounded_rectangle([px(bx), px(14), px(bx + 12), px(31)], radius=px(4), fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, boot_fn, boot_top, boot_bot, width=2.0)
        d = ImageDraw.Draw(img)
        d.line([(px(bx + 2), px(24)), (px(bx + 10), px(24))], fill=trim_top, width=px(2.0))

    # Tapered armored battle skirt hem
    def skirt_fn(d, outline=None, width=0):
        pts = [(px(10), px(4)), (px(38), px(4)), (px(42), px(23)), (px(6), px(23))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, skirt_fn, skirt_top, skirt_bot, width=2.1)

    # Center armored waist tabard with gold trim
    def tabard_fn(d, outline=None, width=0):
        pts = [(px(20), px(4)), (px(28), px(4)), (px(30), px(25)), (px(24), px(28)), (px(18), px(25))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, tabard_fn, trim_top, trim_bot, width=1.8)
    return downscale(img)


def draw_shaded_cape(top_col, bot_col, trim_col):
    w, h = 54, 68
    img = new_layer(w, h)

    def cape_fn(d, outline=None, width=0):
        pts = [(px(34), px(6)), (px(48), px(12)), (px(42), px(61)), (px(12), px(63)), (px(6), px(42)), (px(18), px(14))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)

    fill_grad_shape(img, cape_fn, top_col, bot_col, width=2.2)
    d = ImageDraw.Draw(img)
    # Soft fold shadow & gold hem
    d.line([(px(26), px(14)), (px(18), px(58))], fill=(10, 6, 12, 95), width=px(2.5))
    d.line([(px(13), px(60)), (px(41), px(58))], fill=trim_col, width=px(2.6))
    return downscale(img)


def draw_shaded_torso(armor_top, armor_bot, plate_top, plate_bot, sash_col, gold_top, gold_bot, style="warrior"):
    w, h = 58, 52
    img = new_layer(w, h)
    if style == "strategist":
        # Flowing ivory-blue Daoist war cloak with navy-gold outer trim
        def outer_fn(d, outline=None, width=0):
            pts = [(px(11), px(8)), (px(47), px(8)), (px(52), px(48)), (px(6), px(48))]
            d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, outer_fn, (30, 41, 59, 255), (15, 23, 42, 255), width=2.2)

        def inner_fn(d, outline=None, width=0):
            pts = [(px(17), px(8)), (px(41), px(8)), (px(44), px(47)), (px(14), px(47))]
            d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, inner_fn, armor_top, armor_bot, width=1.8)

        # Glowing cyan Bagua chest orb
        add_glow(img, lambda gd, c: gd.ellipse([px(21), px(18), px(37), px(34)], fill=c), (56, 189, 248, 170), 3.0)
        d = ImageDraw.Draw(img)
        d.line([(px(18), px(10)), (px(34), px(34))], fill=sash_col, width=px(2.4))
        d.line([(px(40), px(10)), (px(28), px(26))], fill=sash_col, width=px(2.4))
        d.ellipse([px(23), px(20), px(35), px(32)], fill=(224, 242, 254, 255), outline=INK, width=px(1.6))
        d.ellipse([px(26), px(23), px(32), px(29)], fill=(56, 189, 248, 255))
        # Gold silk sash
        def belt_fn(d, outline=None, width=0):
            d.rounded_rectangle([px(12), px(36), px(46), px(43)], radius=px(3), fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, belt_fn, gold_top, gold_bot, width=1.8)
    else:
        # Heroic tapered breastplate
        def body_fn(d, outline=None, width=0):
            pts = [(px(12), px(10)), (px(46), px(10)), (px(43), px(46)), (px(15), px(46))]
            d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, body_fn, armor_top, armor_bot, width=2.2)

        # Sculpted chest plate highlight
        def chest_fn(d, outline=None, width=0):
            d.rounded_rectangle([px(17), px(13), px(41), px(31)], radius=px(6), fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, chest_fn, plate_top, plate_bot, width=1.6)

        # Crimson war sash & golden dragon belt buckle
        d = ImageDraw.Draw(img)
        d.rounded_rectangle([px(13), px(33), px(45), px(42)], radius=px(3), fill=sash_col, outline=INK, width=px(1.8))
        def buckle_fn(d, outline=None, width=0):
            d.ellipse([px(23), px(32), px(35), px(43)], fill=255 if outline is None else None, outline=outline, width=width)
        fill_grad_shape(img, buckle_fn, gold_top, gold_bot, width=1.6)

        # Sculpted golden beast pauldrons on both shoulders
        for sx in (4, 38):
            def pauldron_fn(d, sx=sx, outline=None, width=0):
                d.ellipse([px(sx), px(6), px(sx + 16), px(22)], fill=255 if outline is None else None, outline=outline, width=width)
            fill_grad_shape(img, pauldron_fn, gold_top, gold_bot, width=2.0)
            d = ImageDraw.Draw(img)
            d.arc([px(sx + 2), px(8), px(sx + 14), px(18)], start=200, end=340, fill=(255, 255, 235, 210), width=px(1.6))

    return downscale(img)


def draw_shaded_arm(sleeve_top, sleeve_bot, bracer_top, bracer_bot, skin_col):
    w, h = 34, 36
    img = new_layer(w, h)

    def sleeve_fn(d, outline=None, width=0):
        d.rounded_rectangle([px(4), px(4), px(22), px(22)], radius=px(7), fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, sleeve_fn, sleeve_top, sleeve_bot, width=1.9)

    def bracer_fn(d, outline=None, width=0):
        d.rounded_rectangle([px(11), px(14), px(27), px(28)], radius=px(5), fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, bracer_fn, bracer_top, bracer_bot, width=1.8)

    d = ImageDraw.Draw(img)
    d.ellipse([px(19), px(20), px(31), px(32)], fill=skin_col, outline=INK, width=px(1.9))
    return downscale(img)


def draw_guanyu_head():
    w, h = 54, 68
    img = new_layer(w, h)
    # Flowing dark beard starting cleanly at lower jaw (face 100% uncovered)
    def beard_fn(d, outline=None, width=0):
        pts = [(px(18), px(42)), (px(37), px(42)), (px(34), px(60)), (px(27), px(65)), (px(20), px(60))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, beard_fn, (36, 32, 42, 255), (14, 12, 18, 255), width=2.0)

    # Shaded iconic crimson warrior face
    def face_fn(d, outline=None, width=0):
        d.ellipse([px(12), px(19), px(42), px(46)], fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, face_fn, (228, 108, 90, 255), (186, 66, 54, 255), width=2.1)

    # Raised emerald silk war cap + gold headband cleanly ABOVE eyebrows!
    def cap_fn(d, outline=None, width=0):
        d.chord([px(10), px(8), px(44), px(34)], start=180, end=360, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, cap_fn, (42, 198, 132, 255), (15, 118, 74, 255), width=2.1)

    # Gold brow band + crimson plume crest
    def band_fn(d, outline=None, width=0):
        d.rounded_rectangle([px(11), px(18), px(43), px(23)], radius=px(2.5), fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, band_fn, (254, 240, 138, 255), (202, 138, 4, 255), width=1.6)

    def plume_fn(d, outline=None, width=0):
        pts = [(px(24), px(2)), (px(32), px(4)), (px(35), px(14)), (px(22), px(14))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, plume_fn, (248, 113, 113, 255), (185, 28, 28, 255), width=1.6)

    # Sharp phoenix brows, bright fierce eyes, neat mustache
    d = ImageDraw.Draw(img)
    d.line([(px(17), px(27)), (px(25), px(30))], fill=INK, width=px(2.3))
    d.line([(px(39), px(27)), (px(31), px(30))], fill=INK, width=px(2.3))
    d.ellipse([px(18), px(30), px(25), px(35)], fill=WHITE, outline=INK, width=px(1.3))
    d.ellipse([px(31), px(30), px(38), px(35)], fill=WHITE, outline=INK, width=px(1.3))
    d.ellipse([px(21), px(31), px(24.5), px(34.5)], fill=INK)
    d.ellipse([px(34), px(31), px(37.5), px(34.5)], fill=INK)
    d.arc([px(19), px(37), px(36), px(44)], start=195, end=345, fill=(20, 18, 24, 255), width=px(2.3))
    return downscale(img)


def draw_guanyu_weapon():
    w, h = 60, 118
    img = new_layer(w, h)
    # Soft luminous emerald dragon aura around the Crescent Blade!
    add_glow(
        img,
        lambda gd, c: gd.polygon([(px(26), px(48)), (px(30), px(10)), (px(50), px(12)), (px(56), px(34)), (px(44), px(54))], fill=c),
        (52, 211, 153, 195),
        blur_radius=5.5,
    )
    # Long obsidian/gold polearm shaft
    d = ImageDraw.Draw(img)
    d.line([(px(16), px(110)), (px(32), px(46))], fill=INK, width=px(5.2))
    d.line([(px(16), px(110)), (px(32), px(46))], fill=(180, 120, 28, 255), width=px(2.8))
    # Red silk tassel
    d.polygon([(px(26), px(50)), (px(10), px(64)), (px(20), px(68)), (px(32), px(54))], fill=(220, 38, 38, 255), outline=INK, width=px(1.5))
    # Gold dragon hilt collar
    def hilt_fn(d2, outline=None, width=0):
        d2.ellipse([px(24), px(40), px(38), px(54)], fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, hilt_fn, (254, 240, 138, 255), (180, 114, 14, 255), width=1.8)
    # Iconic glowing Jade-Steel Green Dragon Crescent Blade
    def blade_fn(d2, outline=None, width=0):
        pts = [(px(28), px(44)), (px(32), px(12)), (px(46), px(11)), (px(54), px(28)), (px(50), px(46)), (px(36), px(52))]
        d2.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, blade_fn, (167, 243, 208, 255), (16, 185, 129, 255), width=2.0)
    d = ImageDraw.Draw(img)
    # Razor bright edge specular
    d.line([(px(44), px(14)), (px(51), px(28)), (px(47), px(44))], fill=(240, 253, 244, 235), width=px(2.2))
    return downscale(img)


def draw_huangzhong_head():
    w, h = 54, 64
    img = new_layer(w, h)
    # Veteran silver-white beard
    def beard_fn(d, outline=None, width=0):
        pts = [(px(18), px(40)), (px(36), px(40)), (px(32), px(58)), (px(27), px(61)), (px(22), px(58))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, beard_fn, (248, 250, 252, 255), (180, 194, 212, 255), width=1.9)

    # Shaded warm veteran face
    def face_fn(d, outline=None, width=0):
        d.ellipse([px(13), px(19), px(41), px(45)], fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, face_fn, (248, 210, 174, 255), (218, 166, 126, 255), width=2.0)

    # Raised golden archer helmet + crimson plume (HIGH above brows!)
    def plume_fn(d, outline=None, width=0):
        pts = [(px(24), px(2)), (px(35), px(4)), (px(40), px(14)), (px(22), px(14))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, plume_fn, (248, 113, 113, 255), (185, 28, 28, 255), width=1.6)

    def helm_fn(d, outline=None, width=0):
        d.chord([px(10), px(8), px(44), px(34)], start=180, end=360, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, helm_fn, (254, 240, 138, 255), (202, 138, 4, 255), width=2.1)

    def rim_fn(d, outline=None, width=0):
        d.rounded_rectangle([px(10), px(18), px(44), px(23)], radius=px(2.5), fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, rim_fn, (217, 119, 6, 255), (146, 64, 14, 255), width=1.5)

    # White brows & sharp sniper eyes (100% uncovered)
    d = ImageDraw.Draw(img)
    d.line([(px(16), px(27)), (px(25), px(29.5))], fill=WHITE, width=px(2.6))
    d.line([(px(39), px(27)), (px(30), px(29.5))], fill=WHITE, width=px(2.6))
    d.ellipse([px(18), px(30), px(25), px(35)], fill=WHITE, outline=INK, width=px(1.3))
    d.ellipse([px(31), px(30), px(38), px(35)], fill=WHITE, outline=INK, width=px(1.3))
    d.ellipse([px(21), px(31), px(24.5), px(34.5)], fill=INK)
    d.ellipse([px(34), px(31), px(37.5), px(34.5)], fill=INK)
    d.arc([px(19), px(36), px(35), px(43)], start=195, end=345, fill=WHITE, width=px(2.5))
    return downscale(img)


def draw_huangzhong_quiver_cape():
    w, h = 54, 68
    img = new_layer(w, h)
    # Crimson scarf/cape
    def cape_fn(d, outline=None, width=0):
        pts = [(px(34), px(10)), (px(48), px(16)), (px(42), px(62)), (px(12), px(63)), (px(8), px(42)), (px(18), px(18))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, cape_fn, (220, 38, 38, 255), (127, 29, 29, 255), width=2.1)

    # Leather quiver with gold straps & red-fletched arrows
    def quiv_fn(d, outline=None, width=0):
        pts = [(px(10), px(16)), (px(24), px(12)), (px(34), px(42)), (px(20), px(46))]
        d.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, quiv_fn, (161, 88, 34, 255), (92, 46, 16, 255), width=1.8)
    d = ImageDraw.Draw(img)
    for ox in (0, 5, 10):
        d.line([(px(12 + ox), px(14)), (px(8 + ox), px(4))], fill=(254, 240, 138, 255), width=px(1.6))
        d.polygon([(px(6 + ox), px(4)), (px(12 + ox), px(3)), (px(11 + ox), px(10)), (px(5 + ox), px(10))], fill=(239, 68, 68, 255), outline=INK, width=px(1.2))
    return downscale(img)


def draw_huangzhong_bow():
    w, h = 48, 86
    img = new_layer(w, h)
    # Warm golden bow aura
    add_glow(img, lambda gd, c: gd.arc([px(-10), px(8), px(38), px(78)], start=275, end=85, fill=c, width=px(7)), (251, 191, 36, 175), 4.2)
    d = ImageDraw.Draw(img)
    # Taut luminous string
    d.line([(px(11), px(10)), (px(11), px(76))], fill=(254, 243, 199, 255), width=px(1.6))
    # Sculpted golden phoenix recurve bow
    d.arc([px(-10), px(8), px(38), px(78)], start=274, end=86, fill=INK, width=px(7.4))
    d.arc([px(-10), px(8), px(38), px(78)], start=276, end=84, fill=(245, 158, 11, 255), width=px(4.2))
    d.arc([px(-8), px(11), px(35), px(75)], start=282, end=78, fill=(254, 240, 138, 255), width=px(1.8))
    # Fiery nocked golden arrow
    add_glow(img, lambda gd, c: gd.ellipse([px(32), px(36), px(46), px(50)], fill=c), (253, 224, 71, 210), 3.0)
    d.line([(px(10), px(43)), (px(42), px(43))], fill=(254, 240, 138, 255), width=px(2.0))
    d.polygon([(px(36), px(38)), (px(45), px(43)), (px(36), px(48))], fill=(255, 255, 255, 255), outline=INK, width=px(1.3))
    return downscale(img)


def draw_zhuge_head():
    w, h = 54, 68
    img = new_layer(w, h)
    # Scholarly neat goatee
    d = ImageDraw.Draw(img)
    d.polygon([(px(24), px(47)), (px(30), px(47)), (px(28), px(56)), (px(26), px(56))], fill=(24, 24, 34, 255), outline=INK, width=px(1.2))

    # Serene strategist face
    def face_fn(d2, outline=None, width=0):
        d2.ellipse([px(13), px(21), px(41), px(48)], fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, face_fn, (254, 226, 206, 255), (234, 188, 158, 255), width=2.0)

    # Tall black-navy Daoist crown (綸巾) cleanly raised above brow
    def crown_fn(d2, outline=None, width=0):
        pts = [(px(15), px(5)), (px(39), px(5)), (px(42), px(24)), (px(12), px(24))]
        d2.polygon(pts, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, crown_fn, (51, 65, 85, 255), (15, 23, 42, 255), width=2.0)

    # Gold brow band + luminous cyan jade centerpiece
    def band_fn(d2, outline=None, width=0):
        d2.rounded_rectangle([px(12), px(20), px(42), px(25)], radius=px(2), fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, band_fn, (254, 240, 138, 255), (180, 114, 14, 255), width=1.5)
    add_glow(img, lambda gd, c: gd.ellipse([px(22), px(10), px(32), px(20)], fill=c), (56, 189, 248, 210), 2.5)
    d = ImageDraw.Draw(img)
    d.ellipse([px(24), px(12), px(30), px(18)], fill=(125, 211, 252, 255), outline=INK, width=px(1.3))

    # Calm wise eyes
    d.line([(px(17), px(29)), (px(25), px(30))], fill=INK, width=px(2.0))
    d.line([(px(37), px(29)), (px(29), px(30))], fill=INK, width=px(2.0))
    d.ellipse([px(18), px(31), px(25), px(36)], fill=WHITE, outline=INK, width=px(1.2))
    d.ellipse([px(30), px(31), px(37), px(36)], fill=WHITE, outline=INK, width=px(1.2))
    d.ellipse([px(21), px(32), px(24), px(35)], fill=INK)
    d.ellipse([px(33), px(32), px(36), px(35)], fill=INK)
    return downscale(img)


def draw_zhuge_fan():
    w, h = 48, 56
    img = new_layer(w, h)
    # Radiant sky-blue lightning aura behind the crane feather fan!
    add_glow(img, lambda gd, c: gd.pieslice([px(6), px(6), px(44), px(44)], start=200, end=360, fill=c), (56, 189, 248, 210), 5.0)
    d = ImageDraw.Draw(img)
    # Gold jade handle
    d.line([(px(10), px(50)), (px(20), px(32))], fill=INK, width=px(4.2))
    d.line([(px(10), px(50)), (px(20), px(32))], fill=(250, 204, 21, 255), width=px(2.0))

    # Luminous white-cyan crane feather fan
    def fan_fn(d2, outline=None, width=0):
        d2.pieslice([px(6), px(6), px(44), px(44)], start=205, end=355, fill=255 if outline is None else None, outline=outline, width=width)
    fill_grad_shape(img, fan_fn, (248, 250, 252, 255), (186, 230, 253, 255), width=2.0)
    d = ImageDraw.Draw(img)
    for ex, ey in [(16, 10), (26, 8), (35, 13), (41, 22)]:
        d.line([(px(22), px(32)), (px(ex), px(ey))], fill=(56, 189, 248, 230), width=px(1.6))
    d.ellipse([px(17), px(28), px(25), px(36)], fill=(250, 204, 21, 255), outline=INK, width=px(1.4))
    return downscale(img)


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
    gold_top, gold_bot = (254, 240, 138, 255), (180, 114, 14, 255)

    # 1. Guan Yu (polearm)
    pack_atlas(
        "guan_yu",
        {
            "legs": (draw_shaded_legs((42, 52, 46, 255), (18, 24, 20, 255), (28, 146, 92, 255), (14, 82, 50, 255), gold_top, gold_bot), (0.5, 0.94)),
            "cape": (draw_shaded_cape((220, 38, 38, 255), (127, 29, 29, 255), (250, 204, 21, 255)), (0.72, 0.14)),
            "torso": (draw_shaded_torso((30, 152, 98, 255), (14, 86, 54, 255), (52, 211, 153, 255), (20, 128, 82, 255), (165, 28, 28, 255), gold_top, gold_bot), (0.5, 0.88)),
            "head": (draw_guanyu_head(), (0.5, 0.72)),
            "back_arm": (draw_shaded_arm((24, 118, 76, 255), (14, 72, 46, 255), gold_top, gold_bot, (214, 92, 76, 255)), (0.25, 0.22)),
            "front_arm": (draw_shaded_arm((34, 162, 104, 255), (18, 100, 64, 255), gold_top, gold_bot, (214, 92, 76, 255)), (0.32, 0.22)),
            "weapon": (draw_guanyu_weapon(), (0.34, 0.72)),
        },
    )

    # 2. Huang Zhong (archer)
    pack_atlas(
        "huang_zhong",
        {
            "legs": (draw_shaded_legs((78, 52, 28, 255), (42, 26, 14, 255), (195, 52, 44, 255), (128, 26, 24, 255), gold_top, gold_bot), (0.5, 0.94)),
            "cape": (draw_huangzhong_quiver_cape(), (0.72, 0.2)),
            "torso": (draw_shaded_torso((234, 158, 34, 255), (154, 88, 16, 255), (254, 240, 138, 255), (202, 132, 20, 255), (165, 28, 28, 255), gold_top, gold_bot), (0.5, 0.88)),
            "head": (draw_huangzhong_head(), (0.5, 0.74)),
            "back_arm": (draw_shaded_arm((196, 120, 22, 255), (124, 72, 14, 255), gold_top, gold_bot, (238, 192, 152, 255)), (0.2, 0.35)),
            "front_arm": (draw_shaded_arm((234, 158, 34, 255), (160, 94, 18, 255), gold_top, gold_bot, (238, 192, 152, 255)), (0.28, 0.32)),
            "weapon": (draw_huangzhong_bow(), (0.45, 0.5)),
        },
    )

    # 3. Zhuge Liang (strategist)
    pack_atlas(
        "zhuge_liang",
        {
            "legs": (draw_shaded_legs((30, 41, 59, 255), (15, 23, 42, 255), (241, 245, 249, 255), (186, 230, 253, 255), (56, 189, 248, 255), (14, 116, 144, 255)), (0.5, 0.95)),
            "cape": (draw_shaded_cape((241, 245, 249, 255), (147, 197, 253, 255), (250, 204, 21, 255)), (0.72, 0.16)),
            "torso": (draw_shaded_torso((248, 250, 252, 255), (203, 228, 248, 255), (224, 242, 254, 255), (125, 211, 252, 255), (30, 58, 138, 255), gold_top, gold_bot, style="strategist"), (0.5, 0.88)),
            "head": (draw_zhuge_head(), (0.5, 0.76)),
            "back_arm": (draw_shaded_arm((226, 232, 240, 255), (148, 163, 184, 255), (56, 189, 248, 255), (14, 116, 144, 255), (246, 212, 186, 255)), (0.25, 0.25)),
            "front_arm": (draw_shaded_arm((248, 250, 252, 255), (186, 230, 253, 255), gold_top, gold_bot, (246, 212, 186, 255)), (0.3, 0.24)),
            "weapon": (draw_zhuge_fan(), (0.22, 0.76)),
        },
    )


if __name__ == "__main__":
    main()
