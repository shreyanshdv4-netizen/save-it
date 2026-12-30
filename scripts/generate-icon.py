#!/usr/bin/env python3
"""
Generates Save It's multi-resolution Windows icon (build/icon.ico), high-res PNG
icon (build/icon.png), and the 2x Retina full-bleed split-wave installer assets:

1. build/installerSetup.bmp  (1360x800) — Pre-install personalization canvas
   (Left white panel + curved warm wave + right purple panel with "YOUR NAME"
   crisp white input container and "SELECT EDITION" label)
2. build/installerHero.bmp   (1360x800) — Active installation progress canvas
   (Left white panel + curved warm wave + right purple panel with progress bar
   track and "Now installing...")
3. Custom anti-aliased 2x Retina purple-matched pill button bitmaps:
   - build/tierStandardOn.bmp, build/tierStandardOff.bmp   (150x72)
   - build/tierProOn.bmp,      build/tierProOff.bmp        (150x72)
   - build/tierUltraOn.bmp,    build/tierUltraOff.bmp      (150x72)
   - build/btnStartInstall.bmp                             (476x88)
"""

import math
import os
import struct
import sys
import zlib
from PIL import Image, ImageDraw, ImageFont


def clamp(val: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if val < lo else (hi if val > hi else val)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    outside = math.hypot(max(qx, 0.0), max(qy, 0.0))
    inside = min(max(qx, qy), 0.0)
    return outside + inside - r


def sd_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    denom = bax * bax + bay * bay
    h = 0.0 if denom == 0.0 else clamp((pax * bax + pay * bay) / denom)
    return math.hypot(pax - bax * h, pay - bay * h)


def sample_emblem_rgba(nx: float, ny: float, aa: float) -> tuple[float, float, float, float]:
    """Sample the Save It squircle + sky-blue bookmark chevron emblem in [-1, 1] coords."""
    d_outer = sd_rounded_box(nx, ny, 0.88, 0.88, 0.24)
    alpha_outer = 1.0 - smoothstep(-aa, aa, d_outer)
    if alpha_outer <= 0.001:
        return (0.0, 0.0, 0.0, 0.0)

    t_bg = clamp((ny + 0.88) / 1.76)
    r = 36.0 * (1.0 - t_bg) + 18.0 * t_bg
    g = 22.0 * (1.0 - t_bg) + 14.0 * t_bg
    b = 62.0 * (1.0 - t_bg) + 38.0 * t_bg

    border_band = (1.0 - smoothstep(0.0, 0.045, abs(d_outer + 0.03))) * 0.24
    r += border_band * 155.0
    g += border_band * 185.0
    b += border_band * 245.0

    bm_half_w = 0.37
    bm_top = -0.53
    bm_bot = 0.54
    bm_cy = (bm_top + bm_bot) * 0.5
    bm_hy = (bm_bot - bm_top) * 0.5
    d_bm_box = sd_rounded_box(nx, ny - bm_cy, bm_half_w, bm_hy, 0.09)

    notch_line = (0.26 + abs(nx) * 0.76) - ny
    d_bookmark = max(d_bm_box, -notch_line)

    bm_mask = 1.0 - smoothstep(-aa, aa, d_bookmark)
    if bm_mask > 0.0:
        t_bm = clamp((ny - bm_top) / (bm_bot - bm_top))
        bm_r = 56.0 * (1.0 - t_bm) + 2.0 * t_bm
        bm_g = 189.0 * (1.0 - t_bm) + 132.0 * t_bm
        bm_b = 248.0 * (1.0 - t_bm) + 215.0 * t_bm

        r = r * (1.0 - bm_mask) + bm_r * bm_mask
        g = g * (1.0 - bm_mask) + bm_g * bm_mask
        b = b * (1.0 - bm_mask) + bm_b * bm_mask

        d_chev1 = sd_segment(nx, ny, -0.17, -0.27, -0.02, -0.13)
        d_chev2 = sd_segment(nx, ny, -0.02, -0.13, -0.17, 0.01)
        d_under = sd_segment(nx, ny, 0.04, 0.01, 0.19, 0.01)
        d_glyph = min(d_chev1, d_chev2, d_under) - 0.048
        glyph_mask = (1.0 - smoothstep(-aa, aa, d_glyph)) * bm_mask

        if glyph_mask > 0.0:
            r = r * (1.0 - glyph_mask) + 252.0 * glyph_mask
            g = g * (1.0 - glyph_mask) + 254.0 * glyph_mask
            b = b * (1.0 - glyph_mask) + 255.0 * glyph_mask

    return (
        clamp(r / 255.0) * 255.0,
        clamp(g / 255.0) * 255.0,
        clamp(b / 255.0) * 255.0,
        clamp(alpha_outer),
    )


def render_rgba(size: int) -> bytes:
    buf = bytearray(size * size * 4)
    aa = 2.2 / size

    for y in range(size):
        ny = ((y + 0.5) / size) * 2.0 - 1.0
        for x in range(size):
            nx = ((x + 0.5) / size) * 2.0 - 1.0
            r, g, b, a = sample_emblem_rgba(nx, ny, aa)
            if a <= 0.0:
                continue
            idx = (y * size + x) * 4
            buf[idx] = int(r)
            buf[idx + 1] = int(g)
            buf[idx + 2] = int(b)
            buf[idx + 3] = int(a * 255)

    return bytes(buf)


def load_font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    bold_candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf",
        "/usr/share/fonts/opentype/inter/Inter-Bold.otf",
        "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    regular_candidates = [
        r"C:\Windows\Fonts\segoeui.ttf",
        "/usr/share/fonts/opentype/inter/Inter-Regular.otf",
        "/usr/share/fonts/opentype/inter/Inter-Medium.otf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for path in (bold_candidates if bold else regular_candidates):
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def encode_bmp24(width: int, height: int, rgb_top_down: bytes) -> bytes:
    """Encode top-down RGB24 buffer into standard 24-bit uncompressed Windows BMP (BI_RGB)."""
    row_raw = width * 3
    row_padded = ((row_raw + 3) // 4) * 4
    pad_bytes = b"\x00" * (row_padded - row_raw)
    image_size = row_padded * height
    file_size = 14 + 40 + image_size

    bmp_file_header = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    dib_header = struct.pack(
        "<IIIHHIIIIII",
        40,
        width,
        height,
        1,
        24,
        0,
        image_size,
        2835,
        2835,
        0,
        0,
    )

    pixel_data = bytearray()
    for y in range(height - 1, -1, -1):
        row_start = y * row_raw
        for x in range(width):
            idx = row_start + x * 3
            r = rgb_top_down[idx]
            g = rgb_top_down[idx + 1]
            b = rgb_top_down[idx + 2]
            pixel_data.append(b)
            pixel_data.append(g)
            pixel_data.append(r)
        pixel_data.extend(pad_bytes)

    return bmp_file_header + dib_header + bytes(pixel_data)


def render_split_wave_base(
    width: int = 1360,
    height: int = 800,
    headline_lines: list[str] | None = None,
    sub_lines: list[str] | None = None,
) -> Image.Image:
    """
    Renders the shared 1360x800 split-wave background (white left panel with brand
    lockup + headline + subtext, warm orange->coral->magenta curve, deep plum right panel).
    """
    rgb = bytearray(width * height * 3)
    aa_px = 1.6 / width

    for y in range(height):
        ty = (y + 0.5) / height
        x_purple = 0.456 + 0.145 * ty + 0.135 * (ty ** 2.15)

        if ty < 0.22:
            x_wave = x_purple + 0.02
        else:
            s = (ty - 0.22) / 0.78
            x_wave = (
                (0.456 + 0.145 * 0.22 + 0.135 * (0.22 ** 2.15))
                - 0.022 * math.sin(math.pi * (s ** 0.75))
                + 0.132 * (s ** 1.68)
            )

        s_wave_y = clamp((ty - 0.22) / 0.78)
        row_offset = y * width * 3

        for x in range(width):
            tx = (x + 0.5) / width

            if tx < x_wave - 0.005 and tx < x_purple - 0.005:
                idx = row_offset + x * 3
                rgb[idx] = 255
                rgb[idx + 1] = 255
                rgb[idx + 2] = 255
                continue

            r, g, b = 255.0, 255.0, 255.0

            if ty >= 0.215:
                wave_alpha = smoothstep(x_wave - aa_px, x_wave + aa_px, tx)
                if wave_alpha > 0.0:
                    band_w = max(0.004, x_purple - x_wave)
                    u = clamp((tx - x_wave) / band_w)

                    left_r = 255.0
                    left_g = lerp(164.0, 76.0, s_wave_y * 0.85)
                    left_b = lerp(54.0, 98.0, s_wave_y * 0.85)

                    mid_r = lerp(255.0, 224.0, s_wave_y)
                    mid_g = lerp(58.0, 28.0, s_wave_y)
                    mid_b = lerp(105.0, 126.0, s_wave_y)

                    right_r = lerp(188.0, 122.0, s_wave_y)
                    right_g = lerp(29.0, 22.0, s_wave_y)
                    right_b = lerp(138.0, 128.0, s_wave_y)

                    if u < 0.48:
                        k = u / 0.48
                        wr = lerp(left_r, mid_r, k)
                        wg = lerp(left_g, mid_g, k)
                        wb = lerp(left_b, mid_b, k)
                    else:
                        k = (u - 0.48) / 0.52
                        wr = lerp(mid_r, right_r, k)
                        wg = lerp(mid_g, right_g, k)
                        wb = lerp(mid_b, right_b, k)

                    r = lerp(r, wr, wave_alpha)
                    g = lerp(g, wg, wave_alpha)
                    b = lerp(b, wb, wave_alpha)

            purple_alpha = smoothstep(x_purple - aa_px, x_purple + aa_px, tx)
            if purple_alpha > 0.0:
                px_norm = clamp((tx - 0.45) / 0.55)
                diag = clamp(px_norm * 0.62 + (1.0 - ty) * 0.38)
                bottom_glow = (
                    math.exp(-(((tx - 0.66) ** 2) / 0.08 + ((ty - 0.88) ** 2) / 0.14)) * 0.35
                )

                pr = lerp(94.0, 31.0, diag) + bottom_glow * 46.0
                pg = lerp(22.0, 8.0, diag) + bottom_glow * 10.0
                pb = lerp(114.0, 54.0, diag) + bottom_glow * 44.0

                r = lerp(r, clamp(pr, 0.0, 255.0), purple_alpha)
                g = lerp(g, clamp(pg, 0.0, 255.0), purple_alpha)
                b = lerp(b, clamp(pb, 0.0, 255.0), purple_alpha)

            idx = row_offset + x * 3
            rgb[idx] = int(r)
            rgb[idx + 1] = int(g)
            rgb[idx + 2] = int(b)

    img = Image.frombytes("RGB", (width, height), bytes(rgb)).convert("RGBA")

    # Save It Emblem + Lockup at top-left
    emblem_sz = 72
    emblem_img = Image.frombytes("RGBA", (emblem_sz, emblem_sz), render_rgba(emblem_sz))
    emblem_x, emblem_y = 84, 74
    img.alpha_composite(emblem_img, (emblem_x, emblem_y))

    draw = ImageDraw.Draw(img)
    font_brand_bold = load_font(bold=True, size=36)
    font_brand_reg = load_font(bold=False, size=36)
    brand_text_x = emblem_x + emblem_sz + 18
    brand_text_y = emblem_y + 14
    draw.text((brand_text_x, brand_text_y), "Save It", font=font_brand_bold, fill=(21, 20, 26, 255))
    bold_bbox = draw.textbbox((brand_text_x, brand_text_y), "Save It", font=font_brand_bold)
    draw.text(
        (bold_bbox[2] + 10, brand_text_y),
        "Vault",
        font=font_brand_reg,
        fill=(43, 42, 51, 255),
    )

    font_headline = load_font(bold=True, size=43)
    h_lines = headline_lines or [
        "Optimizing your",
        "library for speed,",
        "privacy, and safety.",
    ]
    hx, hy = 84, 292
    for i, line in enumerate(h_lines):
        draw.text((hx, hy + i * 58), line, font=font_headline, fill=(14, 14, 20, 255))

    font_sub = load_font(bold=False, size=33)
    s_lines = sub_lines or [
        "Save It will be ready in just",
        "a few moments.",
    ]
    sy = 508
    for i, line in enumerate(s_lines):
        draw.text((hx, sy + i * 47), line, font=font_sub, fill=(32, 32, 40, 255))

    return img


# Exact 2x Retina layout coordinates on the 1360x800 canvas (1x = 680x400):
# Right purple panel safe column: x = 796 .. 1272 (width = 476 -> 1x: x=398, w=238)
SETUP_COL_X = 796
SETUP_COL_W = 476

# Name Input rounded white box: x=796..1272, y=224..304 (1x: x=398, y=112, w=238, h=40)
# Inner Win32 EDIT control sits padded inside white box: 1x x=408, y=121, w=218, h=22
NAME_BOX_RECT = (SETUP_COL_X, 224, SETUP_COL_X + SETUP_COL_W, 304)

# Three Edition Cards (Standard, Pro, Ultra):
# Each 150x76 at 2x (75x38 at 1x) with 13px gap (150*3 + 13*2 = 476)
# 2x X coords: 796, 959, 1122 | Y: 392..468
# 1x X coords: 398, 480, 561  | Y: 196, W: 75, H: 38
TIER_W_2X = 150
TIER_H_2X = 76
TIER_Y_2X = 392
TIER_XS_2X = [796, 959, 1122]

# Start Installation CTA Button:
# 2x: x=796, y=532, w=476, h=88 (1x: x=398, y=266, w=238, h=44)
START_BTN_X_2X = 796
START_BTN_Y_2X = 532
START_BTN_W_2X = 476
START_BTN_H_2X = 88


def render_setup_step_and_buttons(base_split_img: Image.Image) -> tuple[Image.Image, dict[str, Image.Image]]:
    """
    Renders Step 1 (Personalize & Choose Edition) inside the right purple panel,
    and extracts seamlessly background-blended 2x button bitmaps for Standard, Pro,
    Ultra (selected/unselected) and Start Installation.
    """
    canvas = base_split_img.copy()
    draw = ImageDraw.Draw(canvas)

    font_header = load_font(bold=True, size=32)
    font_label = load_font(bold=True, size=20)
    font_hint = load_font(bold=False, size=22)

    # Top title inside purple panel
    draw.text(
        (SETUP_COL_X, 112),
        "Personalize your setup",
        font=font_header,
        fill=(255, 255, 255, 255),
    )

    # Section 1: ENTER YOUR NAME
    draw.text(
        (SETUP_COL_X, 184),
        "ENTER YOUR NAME",
        font=font_label,
        fill=(226, 212, 244, 255),
    )

    # Crisp anti-aliased rounded white input container
    draw.rounded_rectangle(
        NAME_BOX_RECT,
        radius=14,
        fill=(255, 255, 255, 255),
        outline=(255, 255, 255, 255),
        width=2,
    )

    # Section 2: SELECT EDITION
    draw.text(
        (SETUP_COL_X, 352),
        "SELECT EDITION",
        font=font_label,
        fill=(226, 212, 244, 255),
    )

    # Subtle helper caption below Start button
    footer_note = "100% offline local vault • Ready in seconds"
    fn_bbox = draw.textbbox((0, 0), footer_note, font=font_hint)
    fn_w = fn_bbox[2] - fn_bbox[0]
    draw.text(
        (SETUP_COL_X + (SETUP_COL_W - fn_w) // 2, 646),
        footer_note,
        font=font_hint,
        fill=(210, 192, 232, 235),
    )

    # Generate each button cropped directly from `canvas` so rounded corners blend seamlessly
    # with the exact purple gradient pixels underneath!
    buttons: dict[str, Image.Image] = {}
    tiers = [
        ("Standard", "Essential", TIER_XS_2X[0]),
        ("Pro", "Power Tools", TIER_XS_2X[1]),
        ("Ultra", "Full Suite", TIER_XS_2X[2]),
    ]

    font_tier_title = load_font(bold=True, size=24)
    font_tier_sub = load_font(bold=False, size=16)

    for tier_name, tier_sub, tx in tiers:
        patch_base = canvas.crop((tx, TIER_Y_2X, tx + TIER_W_2X, TIER_Y_2X + TIER_H_2X)).convert("RGBA")

        # Selected state: Crisp bright azure/cyan accent border + glowing frosted fill + dot indicator
        on_overlay = Image.new("RGBA", (TIER_W_2X, TIER_H_2X), (0, 0, 0, 0))
        d_on = ImageDraw.Draw(on_overlay)
        d_on.rounded_rectangle(
            (1, 1, TIER_W_2X - 2, TIER_H_2X - 2),
            radius=14,
            fill=(0, 144, 237, 235),
            outline=(150, 224, 255, 255),
            width=3,
        )
        tb = d_on.textbbox((0, 0), tier_name, font=font_tier_title)
        tw = tb[2] - tb[0]
        d_on.text(((TIER_W_2X - tw) // 2, 13), tier_name, font=font_tier_title, fill=(255, 255, 255, 255))

        sb = d_on.textbbox((0, 0), tier_sub, font=font_tier_sub)
        sw = sb[2] - sb[0]
        d_on.text(((TIER_W_2X - sw) // 2, 45), tier_sub, font=font_tier_sub, fill=(228, 246, 255, 255))

        img_on = Image.alpha_composite(patch_base, on_overlay).convert("RGB")
        buttons[f"tier{tier_name}On"] = img_on

        # Unselected state: Sleek translucent plum glass pill + crisp subtle violet border
        off_overlay = Image.new("RGBA", (TIER_W_2X, TIER_H_2X), (0, 0, 0, 0))
        d_off = ImageDraw.Draw(off_overlay)
        d_off.rounded_rectangle(
            (1, 1, TIER_W_2X - 2, TIER_H_2X - 2),
            radius=14,
            fill=(255, 255, 255, 28),
            outline=(216, 188, 245, 115),
            width=2,
        )
        d_off.text(((TIER_W_2X - tw) // 2, 13), tier_name, font=font_tier_title, fill=(244, 236, 252, 255))
        d_off.text(((TIER_W_2X - sw) // 2, 45), tier_sub, font=font_tier_sub, fill=(198, 178, 224, 245))

        img_off = Image.alpha_composite(patch_base, off_overlay).convert("RGB")
        buttons[f"tier{tier_name}Off"] = img_off

    # Primary CTA button: "Start Installation ->"
    btn_patch = canvas.crop(
        (
            START_BTN_X_2X,
            START_BTN_Y_2X,
            START_BTN_X_2X + START_BTN_W_2X,
            START_BTN_Y_2X + START_BTN_H_2X,
        )
    ).convert("RGBA")
    cta_overlay = Image.new("RGBA", (START_BTN_W_2X, START_BTN_H_2X), (0, 0, 0, 0))
    d_cta = ImageDraw.Draw(cta_overlay)
    d_cta.rounded_rectangle(
        (1, 1, START_BTN_W_2X - 2, START_BTN_H_2X - 2),
        radius=16,
        fill=(0, 144, 237, 255),
        outline=(115, 208, 255, 255),
        width=2,
    )
    font_cta = load_font(bold=True, size=29)
    cta_label = "Start Installation"
    cb = d_cta.textbbox((0, 0), cta_label, font=font_cta)
    cw = cb[2] - cb[0]
    d_cta.text(
        ((START_BTN_W_2X - cw) // 2, 25),
        cta_label,
        font=font_cta,
        fill=(255, 255, 255, 255),
    )
    buttons["btnStartInstall"] = Image.alpha_composite(btn_patch, cta_overlay).convert("RGB")

    return canvas.convert("RGB"), buttons


def render_installing_hero_image(base_split_img: Image.Image) -> Image.Image:
    """Renders Step 2 (Active progress bar + 'Now installing...') on the right purple panel."""
    img = base_split_img.copy()
    draw = ImageDraw.Draw(img)
    width, height = img.size

    bar_x = round(width * 0.588)
    bar_y = round(height * 0.456)
    bar_w = round(width * 0.340)
    bar_h = round(height * 0.046)

    draw.rectangle(
        [bar_x, bar_y, bar_x + bar_w - 1, bar_y + bar_h - 1],
        fill=(255, 255, 255, 255),
    )

    font_installing = load_font(bold=False, size=31)
    caption = "Now installing..."
    cap_bbox = draw.textbbox((0, 0), caption, font=font_installing)
    cap_w = cap_bbox[2] - cap_bbox[0]
    cap_x = bar_x + (bar_w - cap_w) // 2
    cap_y = bar_y + bar_h + 20
    draw.text((cap_x, cap_y), caption, font=font_installing, fill=(244, 239, 248, 255))

    return img.convert("RGB")


def encode_png(size: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    raw_rows = bytearray()
    stride = size * 4
    for y in range(size):
        raw_rows.append(0)
        raw_rows.extend(rgba[y * stride : (y + 1) * stride])

    compressed = zlib.compress(bytes(raw_rows), 9)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )


def encode_dib(size: int, rgba: bytes) -> bytes:
    header = struct.pack(
        "<IIIHHIIIIII",
        40,
        size,
        size * 2,
        1,
        32,
        0,
        size * size * 4,
        0,
        0,
        0,
        0,
    )

    xor_mask = bytearray(size * size * 4)
    and_row_bytes = ((size + 31) // 32) * 4
    and_mask = bytearray(and_row_bytes * size)

    for y in range(size):
        src_y = size - 1 - y
        for x in range(size):
            s_idx = (src_y * size + x) * 4
            d_idx = (y * size + x) * 4
            r, g, b, a = rgba[s_idx], rgba[s_idx + 1], rgba[s_idx + 2], rgba[s_idx + 3]
            xor_mask[d_idx] = b
            xor_mask[d_idx + 1] = g
            xor_mask[d_idx + 2] = r
            xor_mask[d_idx + 3] = a
            if a == 0:
                byte_idx = y * and_row_bytes + (x // 8)
                bit_idx = 7 - (x % 8)
                and_mask[byte_idx] |= 1 << bit_idx

    return header + bytes(xor_mask) + bytes(and_mask)


def build_ico(sizes: list[int]) -> bytes:
    frames = []
    for sz in sizes:
        rgba = render_rgba(sz)
        payload = encode_png(sz, rgba) if sz >= 256 else encode_dib(sz, rgba)
        frames.append((sz, payload))

    header = struct.pack("<HHH", 0, 1, len(frames))
    offset = 6 + 16 * len(frames)
    directory = bytearray()
    blobs = bytearray()

    for sz, payload in frames:
        w_byte = 0 if sz >= 256 else sz
        h_byte = 0 if sz >= 256 else sz
        directory.extend(
            struct.pack(
                "<BBBBHHII",
                w_byte,
                h_byte,
                0,
                0,
                1,
                32,
                len(payload),
                offset,
            )
        )
        blobs.extend(payload)
        offset += len(payload)

    return header + bytes(directory) + bytes(blobs)


def save_bmp24_image(img: Image.Image, out_path: str) -> int:
    rgb = img.convert("RGB")
    w, h = rgb.size
    data = encode_bmp24(w, h, rgb.tobytes())
    with open(out_path, "wb") as f:
        f.write(data)
    return len(data)


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    build_dir = os.path.join(root, "build")
    public_dir = os.path.join(root, "public")
    os.makedirs(build_dir, exist_ok=True)
    os.makedirs(public_dir, exist_ok=True)

    ico_bytes = build_ico([16, 24, 32, 48, 64, 128, 256])
    with open(os.path.join(build_dir, "icon.ico"), "wb") as f:
        f.write(ico_bytes)

    png_512 = encode_png(512, render_rgba(512))
    with open(os.path.join(build_dir, "icon.png"), "wb") as f:
        f.write(png_512)

    png_64 = encode_png(64, render_rgba(64))
    with open(os.path.join(public_dir, "favicon.png"), "wb") as f:
        f.write(png_64)

    # Step 1 Base (Personalize before installing)
    setup_base = render_split_wave_base(
        1360,
        800,
        headline_lines=[
            "Tailor your vault",
            "for speed, privacy,",
            "and workflow.",
        ],
        sub_lines=[
            "Enter your name and choose",
            "your Save It edition to begin.",
        ],
    )
    setup_canvas, buttons = render_setup_step_and_buttons(setup_base)
    setup_bytes_len = save_bmp24_image(setup_canvas, os.path.join(build_dir, "installerSetup.bmp"))

    for name, b_img in buttons.items():
        save_bmp24_image(b_img, os.path.join(build_dir, f"{name}.bmp"))

    # Step 2 Base (Installing progress)
    install_base = render_split_wave_base(
        1360,
        800,
        headline_lines=[
            "Optimizing your",
            "library for speed,",
            "privacy, and safety.",
        ],
        sub_lines=[
            "Save It will be ready in just",
            "a few moments.",
        ],
    )
    hero_img = render_installing_hero_image(install_base)
    hero_bytes_len = save_bmp24_image(hero_img, os.path.join(build_dir, "installerHero.bmp"))

    # Optional visual preview output of Step 1 (with simulated typed name + Pro selected)
    if len(sys.argv) > 1:
        preview = setup_canvas.copy()
        preview.paste(buttons["tierStandardOff"], (TIER_XS_2X[0], TIER_Y_2X))
        preview.paste(buttons["tierProOn"], (TIER_XS_2X[1], TIER_Y_2X))
        preview.paste(buttons["tierUltraOff"], (TIER_XS_2X[2], TIER_Y_2X))
        preview.paste(buttons["btnStartInstall"], (START_BTN_X_2X, START_BTN_Y_2X))
        pdraw = ImageDraw.Draw(preview)
        font_input = load_font(bold=False, size=28)
        pdraw.text((SETUP_COL_X + 24, 246), "Shreyansh", font=font_input, fill=(18, 20, 28))
        os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
        preview.resize((680, 400), Image.Resampling.LANCZOS).save(sys.argv[1])

    print(
        f"Generated installerSetup.bmp ({setup_bytes_len}B), installerHero.bmp ({hero_bytes_len}B), "
        f"and {len(buttons)} custom button bitmaps."
    )


if __name__ == "__main__":
    main()
