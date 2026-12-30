#!/usr/bin/env python3
"""
Generates Save It's custom multi-resolution Windows icon (build/icon.ico),
high-res PNG icon (build/icon.png), and modern Windows 11-inspired NSIS
setup wizard graphics:
- build/installerSidebar.bmp (164x314, 24-bit uncompressed BI_RGB BMP)
- build/installerHeader.bmp  (150x57,  24-bit uncompressed BI_RGB BMP)
"""

import math
import os
import struct
import zlib


def clamp(val: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if val < lo else (hi if val > hi else val)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = clamp((x - edge0) / (edge1 - edge0))
    return t * t * (3.0 - 2.0 * t)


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
    d_outer = sd_rounded_box(nx, ny, 0.88, 0.88, 0.22)
    alpha_outer = 1.0 - smoothstep(-aa, aa, d_outer)
    if alpha_outer <= 0.001:
        return (0.0, 0.0, 0.0, 0.0)

    t_bg = clamp((ny + 0.88) / 1.76)
    r = 30.0 * (1.0 - t_bg) + 13.0 * t_bg
    g = 41.0 * (1.0 - t_bg) + 19.0 * t_bg
    b = 59.0 * (1.0 - t_bg) + 31.0 * t_bg

    border_band = (1.0 - smoothstep(0.0, 0.045, abs(d_outer + 0.03))) * 0.25
    r += border_band * 140.0
    g += border_band * 195.0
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
        bm_b = 248.0 * (1.0 - t_bm) + 199.0 * t_bm

        r = r * (1.0 - bm_mask) + bm_r * bm_mask
        g = g * (1.0 - bm_mask) + bm_g * bm_mask
        b = b * (1.0 - bm_mask) + bm_b * bm_mask

        d_chev1 = sd_segment(nx, ny, -0.17, -0.27, -0.02, -0.13)
        d_chev2 = sd_segment(nx, ny, -0.02, -0.13, -0.17, 0.01)
        d_under = sd_segment(nx, ny, 0.04, 0.01, 0.19, 0.01)
        d_glyph = min(d_chev1, d_chev2, d_under) - 0.048
        glyph_mask = (1.0 - smoothstep(-aa, aa, d_glyph)) * bm_mask

        if glyph_mask > 0.0:
            r = r * (1.0 - glyph_mask) + 250.0 * glyph_mask
            g = g * (1.0 - glyph_mask) + 253.0 * glyph_mask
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
        0,  # BI_RGB uncompressed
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


def generate_nsis_sidebar_bmp() -> bytes:
    """
    Modern 164x314 dark Mica NSIS Welcome/Finish sidebar panel with ambient sky glow,
    centered Save It emblem, and sleek layered glass card motifs below.
    """
    w, h = 164, 314
    rgb = bytearray(w * h * 3)

    cx, cy = 82.0, 96.0
    emblem_radius = 40.0
    aa_emblem = 1.8 / emblem_radius

    cards = [
        # (center_y, accent_rgb, pill_width)
        (188.0, (251.0, 191.0, 36.0), 46.0),   # Prompt amber card
        (224.0, (52.0, 211.0, 153.0), 54.0),   # Command emerald card
        (260.0, (56.0, 189.0, 248.0), 40.0),   # Code sky card
    ]

    for y in range(h):
        ty = y / (h - 1)
        for x in range(w):
            # Base deep slate gradient (#111827 -> #0B0F17)
            r = 19.0 * (1.0 - ty) + 11.0 * ty
            g = 26.0 * (1.0 - ty) + 15.0 * ty
            b = 39.0 * (1.0 - ty) + 23.0 * ty

            # Soft sky-blue radial ambient light behind emblem
            dist_glow = math.hypot(x - cx, (y - cy) * 0.85)
            glow = math.exp(-(dist_glow * dist_glow) / (2.0 * 58.0 * 58.0)) * 0.24
            r += glow * 32.0
            g += glow * 155.0
            b += glow * 235.0

            # Layered modern glass snippet cards motif in lower half
            for card_y, accent, pill_w in cards:
                d_card = sd_rounded_box(x - cx, y - card_y, 58.0, 13.0, 5.5)
                card_mask = 1.0 - smoothstep(-0.8, 0.8, d_card)
                if card_mask > 0.0:
                    # Subtle elevated slate card fill (#1D2533)
                    r = r * (1.0 - card_mask * 0.88) + 29.0 * (card_mask * 0.88)
                    g = g * (1.0 - card_mask * 0.88) + 37.0 * (card_mask * 0.88)
                    b = b * (1.0 - card_mask * 0.88) + 51.0 * (card_mask * 0.88)

                    # Subtle 1px card border
                    b_mask = (1.0 - smoothstep(0.0, 1.2, abs(d_card + 0.5))) * 0.35
                    r += b_mask * 90.0
                    g += b_mask * 115.0
                    b += b_mask * 145.0

                    # Left colored indicator dot
                    d_dot = math.hypot(x - (cx - 44.0), y - card_y) - 3.2
                    dot_mask = (1.0 - smoothstep(-0.7, 0.7, d_dot)) * card_mask
                    if dot_mask > 0.0:
                        r = r * (1.0 - dot_mask) + accent[0] * dot_mask
                        g = g * (1.0 - dot_mask) + accent[1] * dot_mask
                        b = b * (1.0 - dot_mask) + accent[2] * dot_mask

                    # Clean skeleton text bar inside card
                    bar_cx = cx - 32.0 + pill_w * 0.5
                    d_bar = sd_rounded_box(x - bar_cx, y - (card_y - 2.0), pill_w * 0.5, 2.0, 1.0)
                    bar_mask = (1.0 - smoothstep(-0.6, 0.6, d_bar)) * 0.55 * card_mask
                    if bar_mask > 0.0:
                        r = r * (1.0 - bar_mask) + 215.0 * bar_mask
                        g = g * (1.0 - bar_mask) + 228.0 * bar_mask
                        b = b * (1.0 - bar_mask) + 242.0 * bar_mask

                    d_sub = sd_rounded_box(x - (cx - 16.0), y - (card_y + 4.5), 16.0, 1.4, 0.7)
                    sub_mask = (1.0 - smoothstep(-0.6, 0.6, d_sub)) * 0.25 * card_mask
                    if sub_mask > 0.0:
                        r = r * (1.0 - sub_mask) + 148.0 * sub_mask
                        g = g * (1.0 - sub_mask) + 163.0 * sub_mask
                        b = b * (1.0 - sub_mask) + 184.0 * sub_mask

            # Composite Save It main emblem centered at (cx, cy)
            enx = (x + 0.5 - cx) / emblem_radius
            eny = (y + 0.5 - cy) / emblem_radius
            if abs(enx) <= 1.05 and abs(eny) <= 1.05:
                er, eg, eb, ea = sample_emblem_rgba(enx, eny, aa_emblem)
                if ea > 0.0:
                    r = r * (1.0 - ea) + er * ea
                    g = g * (1.0 - ea) + eg * ea
                    b = b * (1.0 - ea) + eb * ea

            # Crisp 1px right border separating dark sidebar from wizard pane
            if x == w - 1:
                r, g, b = 38.0, 48.0, 66.0

            idx = (y * w + x) * 3
            rgb[idx] = int(clamp(r / 255.0) * 255)
            rgb[idx + 1] = int(clamp(g / 255.0) * 255)
            rgb[idx + 2] = int(clamp(b / 255.0) * 255)

    return encode_bmp24(w, h, bytes(rgb))


def generate_nsis_header_bmp() -> bytes:
    """
    Modern 150x57 white header strip blending seamlessly with NSIS MUI2 interior pages,
    featuring Save It's crisp rounded emblem and subtle sky-blue accent pills.
    """
    w, h = 150, 57
    rgb = bytearray(w * h * 3)

    cx, cy = 118.0, 28.5
    radius = 20.0
    aa = 1.8 / radius

    for y in range(h):
        for x in range(w):
            # Seamless white background matching NSIS MUI2 header area
            r, g, b = 255.0, 255.0, 255.0

            # Subtle modern accent pill trails to the left of the emblem
            d_pill1 = sd_rounded_box(x - 74.0, y - 24.0, 14.0, 2.2, 1.1)
            m_pill1 = (1.0 - smoothstep(-0.7, 0.7, d_pill1)) * 0.35
            if m_pill1 > 0.0:
                r = r * (1.0 - m_pill1) + 14.0 * m_pill1
                g = g * (1.0 - m_pill1) + 165.0 * m_pill1
                b = b * (1.0 - m_pill1) + 233.0 * m_pill1

            d_pill2 = sd_rounded_box(x - 79.0, y - 32.0, 9.0, 2.0, 1.0)
            m_pill2 = (1.0 - smoothstep(-0.7, 0.7, d_pill2)) * 0.22
            if m_pill2 > 0.0:
                r = r * (1.0 - m_pill2) + 100.0 * m_pill2
                g = g * (1.0 - m_pill2) + 116.0 * m_pill2
                b = b * (1.0 - m_pill2) + 139.0 * m_pill2

            enx = (x + 0.5 - cx) / radius
            eny = (y + 0.5 - cy) / radius
            if abs(enx) <= 1.05 and abs(eny) <= 1.05:
                er, eg, eb, ea = sample_emblem_rgba(enx, eny, aa)
                if ea > 0.0:
                    r = r * (1.0 - ea) + er * ea
                    g = g * (1.0 - ea) + eg * ea
                    b = b * (1.0 - ea) + eb * ea

            idx = (y * w + x) * 3
            rgb[idx] = int(clamp(r / 255.0) * 255)
            rgb[idx + 1] = int(clamp(g / 255.0) * 255)
            rgb[idx + 2] = int(clamp(b / 255.0) * 255)

    return encode_bmp24(w, h, bytes(rgb))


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

    sidebar_bmp = generate_nsis_sidebar_bmp()
    sidebar_path = os.path.join(build_dir, "installerSidebar.bmp")
    with open(sidebar_path, "wb") as f:
        f.write(sidebar_bmp)

    header_bmp = generate_nsis_header_bmp()
    header_path = os.path.join(build_dir, "installerHeader.bmp")
    with open(header_path, "wb") as f:
        f.write(header_bmp)

    print(
        f"Generated icon.ico ({len(ico_bytes)}B), installerSidebar.bmp ({len(sidebar_bmp)}B), "
        f"and installerHeader.bmp ({len(header_bmp)}B)"
    )


if __name__ == "__main__":
    main()
