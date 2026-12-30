#!/usr/bin/env python3
"""
Generates Save It's multi-resolution Windows icon (build/icon.ico), high-res PNG
icon (build/icon.png), and the 2x Retina full-bleed single-window installer
canvas (build/installerHero.bmp, 1360x800 24-bit BMP) modeled directly after
the modern split-wave single-screen installer layout.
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


def render_firefox_style_hero_image(width: int = 1360, height: int = 800) -> Image.Image:
    """
    Renders the full-bleed split-wave installer canvas at 2x Retina resolution (1360x800):
    - Pure white left panel with Save It brand lockup, bold 3-line headline, and 2-line subtext
    - Sweeping warm orange -> coral-pink -> magenta curved ribbon emerging cleanly beneath
      the deep plum-violet diagonal right panel
    - Crisp white progress bar track placeholder + centered "Now installing..." caption
    """
    rgb = bytearray(width * height * 3)
    aa_px = 1.6 / width

    for y in range(height):
        ty = (y + 0.5) / height

        # Inner boundary where deep plum-violet right panel begins
        x_purple = 0.456 + 0.145 * ty + 0.135 * (ty ** 2.15)

        # Outer boundary where warm coral-orange curved wave meets the white left side
        if ty < 0.22:
            x_wave = x_purple + 0.02  # Tucked cleanly behind purple panel above ty=0.22
        else:
            s = (ty - 0.22) / 0.78
            # Smooth convex leftward belly peaking around ty=0.45 then sweeping down-right to 0.625
            x_wave = (
                (0.456 + 0.145 * 0.22 + 0.135 * (0.22 ** 2.15))
                - 0.022 * math.sin(math.pi * (s ** 0.75))
                + 0.132 * (s ** 1.68)
            )

        # Precompute vertical gradient factors for the warm wave & plum panel
        s_wave_y = clamp((ty - 0.22) / 0.78)

        row_offset = y * width * 3
        for x in range(width):
            tx = (x + 0.5) / width

            # Fast path for pure white left side
            if tx < x_wave - 0.005 and tx < x_purple - 0.005:
                idx = row_offset + x * 3
                rgb[idx] = 255
                rgb[idx + 1] = 255
                rgb[idx + 2] = 255
                continue

            # Start with pure white base
            r, g, b = 255.0, 255.0, 255.0

            # 1. Warm Orange -> Coral-Pink -> Magenta Ribbon Layer (for tx >= x_wave)
            if ty >= 0.215:
                wave_alpha = smoothstep(x_wave - aa_px, x_wave + aa_px, tx)
                if wave_alpha > 0.0:
                    band_w = max(0.004, x_purple - x_wave)
                    # Horizontal progress across the ribbon (0 at white edge -> 1 at purple edge)
                    u = clamp((tx - x_wave) / band_w)

                    # Left edge warm golden-orange (#FFA23A -> #FF5E4D down the curve)
                    left_r = lerp(255.0, 255.0, s_wave_y)
                    left_g = lerp(164.0, 76.0, s_wave_y * 0.85)
                    left_b = lerp(54.0, 98.0, s_wave_y * 0.85)

                    # Mid coral-rose (#FF3B6B -> #E31C79)
                    mid_r = lerp(255.0, 224.0, s_wave_y)
                    mid_g = lerp(58.0, 28.0, s_wave_y)
                    mid_b = lerp(105.0, 126.0, s_wave_y)

                    # Inner edge rich magenta-plum (#B81D8C -> #7D187E)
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

            # 2. Main Deep Plum-Violet Right Panel (for tx >= x_purple)
            purple_alpha = smoothstep(x_purple - aa_px, x_purple + aa_px, tx)
            if purple_alpha > 0.0:
                # Normalized position inside right purple region
                px_norm = clamp((tx - 0.45) / 0.55)
                # Rich warm violet glow near bottom-left of purple panel (#6A1B7A),
                # transitioning smoothly to deep aubergine (#230738) toward top-right
                diag = clamp(px_norm * 0.62 + (1.0 - ty) * 0.38)
                bottom_glow = math.exp(-(((tx - 0.66) ** 2) / 0.08 + ((ty - 0.88) ** 2) / 0.14)) * 0.35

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

    # 3. Composite crisp Save It Emblem at top-left (matching Firefox logo position)
    emblem_sz = 72
    emblem_img = Image.frombytes("RGBA", (emblem_sz, emblem_sz), render_rgba(emblem_sz))
    emblem_x = 84
    emblem_y = 74
    img.alpha_composite(emblem_img, (emblem_x, emblem_y))

    draw = ImageDraw.Draw(img)

    # 4. Brand Lockup Text: "Save It" (Bold) + " Vault" (Regular)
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

    # 5. Main 3-Line Bold Headline on Left White Panel
    font_headline = load_font(bold=True, size=43)
    headline_lines = [
        "Optimizing your",
        "library for speed,",
        "privacy, and safety.",
    ]
    hx = 84
    hy = 292
    line_step = 58
    for i, line in enumerate(headline_lines):
        draw.text((hx, hy + i * line_step), line, font=font_headline, fill=(14, 14, 20, 255))

    # 6. Lower 2-Line Subtext
    font_sub = load_font(bold=False, size=33)
    sub_lines = [
        "Save It will be ready in just",
        "a few moments.",
    ]
    sy = 508
    sub_step = 47
    for i, line in enumerate(sub_lines):
        draw.text((hx, sy + i * sub_step), line, font=font_sub, fill=(32, 32, 40, 255))

    # 7. Progress bar track rectangle & centered "Now installing..." label on Right Panel
    # Exact proportional match with build/installer.nsh:
    # barX = 0.588 * W, barY = 0.456 * H, barW = 0.340 * W, barH = 0.046 * H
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


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    build_dir = os.path.join(root, "build")
    public_dir = os.path.join(root, "public")
    os.makedirs(build_dir, exist_ok=True)
    os.makedirs(public_dir, exist_ok=True)

    ico_bytes = build_ico([16, 24, 32, 48, 64, 128, 256])
    ico_path = os.path.join(build_dir, "icon.ico")
    with open(ico_path, "wb") as f:
        f.write(ico_bytes)

    png_512 = encode_png(512, render_rgba(512))
    png_path = os.path.join(build_dir, "icon.png")
    with open(png_path, "wb") as f:
        f.write(png_512)

    png_64 = encode_png(64, render_rgba(64))
    with open(os.path.join(public_dir, "favicon.png"), "wb") as f:
        f.write(png_64)

    hero_img = render_firefox_style_hero_image(1360, 800)
    hero_bmp_bytes = encode_bmp24(1360, 800, hero_img.tobytes())
    hero_bmp_path = os.path.join(build_dir, "installerHero.bmp")
    with open(hero_bmp_path, "wb") as f:
        f.write(hero_bmp_bytes)

    # Optional preview output path (e.g. python3 scripts/generate-icon.py /path/to/preview.png)
    if len(sys.argv) > 1:
        preview = hero_img.copy()
        pdraw = ImageDraw.Draw(preview)
        bx = round(1360 * 0.588)
        by = round(800 * 0.456)
        bw = round(1360 * 0.340)
        bh = round(800 * 0.046)
        pdraw.rectangle([bx, by, bx + round(bw * 0.30), by + bh - 1], fill=(0, 144, 237))
        os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
        preview.resize((680, 400), Image.Resampling.LANCZOS).save(sys.argv[1])

    print(
        f"Generated icon.ico ({len(ico_bytes)}B) and installerHero.bmp ({len(hero_bmp_bytes)}B)"
    )


if __name__ == "__main__":
    main()
