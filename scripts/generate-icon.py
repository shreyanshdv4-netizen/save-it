#!/usr/bin/env python3
"""
Generates Save It's custom multi-resolution Windows icon (build/icon.ico)
and high-res PNG icon (build/icon.png) with zero third-party dependencies.

Design:
- Rounded Windows 11 squircle vault tile in deep slate-navy (#0F172A -> #1E293B)
  with a crisp sky-blue (#0EA5E9 / #38BDF8) bookmark ribbon & code chevron accent.
- Multi-resolution .ico containing 16x16, 32x32, 48x48, 64x64, 128x128 (32-bit DIB)
  and 256x256 (PNG) frames so both rcedit and NSIS makensis validate cleanly.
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


def render_rgba(size: int) -> bytes:
    """Render an anti-aliased RGBA image of (size x size) normalized to [-1, 1]."""
    buf = bytearray(size * size * 4)
    aa = 2.2 / size

    for y in range(size):
        # Normalized coordinate [-1, 1], top=-1, bottom=+1
        ny = ((y + 0.5) / size) * 2.0 - 1.0
        for x in range(size):
            nx = ((x + 0.5) / size) * 2.0 - 1.0

            # Outer rounded squircle tile
            d_outer = sd_rounded_box(nx, ny, 0.88, 0.88, 0.22)
            alpha_outer = 1.0 - smoothstep(-aa, aa, d_outer)
            if alpha_outer <= 0.001:
                continue

            # Subtle vertical background gradient (#1E293B top -> #0D131F bottom)
            t_bg = clamp((ny + 0.88) / 1.76)
            r = 30.0 * (1.0 - t_bg) + 13.0 * t_bg
            g = 41.0 * (1.0 - t_bg) + 19.0 * t_bg
            b = 59.0 * (1.0 - t_bg) + 31.0 * t_bg

            # Subtle inner border highlight
            border_band = (1.0 - smoothstep(0.0, 0.045, abs(d_outer + 0.03))) * 0.22
            r += border_band * 140.0
            g += border_band * 195.0
            b += border_band * 245.0

            # Bookmark ribbon silhouette in center
            # Box from x in [-0.36, 0.36], y in [-0.52, 0.54] with V-notch cut at bottom
            bm_half_w = 0.37
            bm_top = -0.53
            bm_bot = 0.54
            bm_cy = (bm_top + bm_bot) * 0.5
            bm_hy = (bm_bot - bm_top) * 0.5
            d_bm_box = sd_rounded_box(nx, ny - bm_cy, bm_half_w, bm_hy, 0.09)

            # Bottom V-notch cutout centered at (0, bm_bot) rising up to y = 0.25
            # Inside notch when ny > 0.25 + abs(nx) * 0.78
            notch_line = (0.26 + abs(nx) * 0.76) - ny
            d_bookmark = max(d_bm_box, -notch_line)

            bm_mask = 1.0 - smoothstep(-aa, aa, d_bookmark)
            if bm_mask > 0.0:
                # Sky-blue Windows 11 Fluent accent gradient (#38BDF8 -> #0284C7)
                t_bm = clamp((ny - bm_top) / (bm_bot - bm_top))
                bm_r = 56.0 * (1.0 - t_bm) + 2.0 * t_bm
                bm_g = 189.0 * (1.0 - t_bm) + 132.0 * t_bm
                bm_b = 248.0 * (1.0 - t_bm) + 199.0 * t_bm

                r = r * (1.0 - bm_mask) + bm_r * bm_mask
                g = g * (1.0 - bm_mask) + bm_g * bm_mask
                b = b * (1.0 - bm_mask) + bm_b * bm_mask

                # Crisp white terminal/prompt chevron ">_" inside upper bookmark body
                d_chev1 = sd_segment(nx, ny, -0.17, -0.27, -0.02, -0.13)
                d_chev2 = sd_segment(nx, ny, -0.02, -0.13, -0.17, 0.01)
                d_under = sd_segment(nx, ny, 0.04, 0.01, 0.19, 0.01)
                d_glyph = min(d_chev1, d_chev2, d_under) - 0.048
                glyph_mask = (1.0 - smoothstep(-aa, aa, d_glyph)) * bm_mask

                if glyph_mask > 0.0:
                    r = r * (1.0 - glyph_mask) + 250.0 * glyph_mask
                    g = g * (1.0 - glyph_mask) + 253.0 * glyph_mask
                    b = b * (1.0 - glyph_mask) + 255.0 * glyph_mask

            idx = (y * size + x) * 4
            buf[idx] = int(clamp(r / 255.0) * 255)
            buf[idx + 1] = int(clamp(g / 255.0) * 255)
            buf[idx + 2] = int(clamp(b / 255.0) * 255)
            buf[idx + 3] = int(clamp(alpha_outer) * 255)

    return bytes(buf)


def encode_png(size: int, rgba: bytes) -> bytes:
    """Encode RGBA buffer as standard 32-bit PNG."""
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    raw_rows = bytearray()
    stride = size * 4
    for y in range(size):
        raw_rows.append(0)  # Filter type 0 (None)
        raw_rows.extend(rgba[y * stride : (y + 1) * stride])

    compressed = zlib.compress(bytes(raw_rows), 9)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )


def encode_dib(size: int, rgba: bytes) -> bytes:
    """Encode RGBA buffer as 32-bit bottom-up BGRA BITMAPINFOHEADER + XOR + AND mask for .ico."""
    # BITMAPINFOHEADER: 40 bytes, height is doubled (size * 2) to account for XOR + AND mask
    header = struct.pack(
        "<IIIHHIIIIII",
        40,             # biSize
        size,           # biWidth
        size * 2,       # biHeight (XOR + AND)
        1,              # biPlanes
        32,             # biBitCount
        0,              # biCompression (BI_RGB)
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
        # Bottom-up row order in DIB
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
        # Per Microsoft Vista+ ICO spec: 256x256 stored as PNG, smaller frames stored as 32-bit DIB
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
                0,      # bColorCount
                0,      # bReserved
                1,      # wPlanes
                32,     # wBitCount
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

    print(f"Generated {ico_path} ({len(ico_bytes)} bytes) and {png_path} ({len(png_512)} bytes)")


if __name__ == "__main__":
    main()
