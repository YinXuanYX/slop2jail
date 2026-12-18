#!/usr/bin/env python3
"""Generate self-hosted PNG PWA icons for FACET using only Python stdlib."""
import math
import os
import struct
import zlib


def write_png(path: str, size: int, maskable: bool = False) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bg = (16, 16, 21, 255)
    lime = (209, 255, 101, 255)
    lav = (178, 154, 255, 255)
    elev = (30, 30, 42, 255)
    cx = cy = size / 2.0
    r_outer = size * (0.34 if maskable else 0.42)
    r_inner = size * (0.20 if maskable else 0.25)

    verts = []
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        verts.append((cx + r_outer * math.cos(a), cy + r_outer * math.sin(a)))

    def point_in_poly(x: float, y: float, poly) -> bool:
        inside = False
        j = len(poly) - 1
        for i in range(len(poly)):
            xi, yi = poly[i]
            xj, yj = poly[j]
            if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi):
                inside = not inside
            j = i
        return inside

    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            dx, dy = px - cx, py - cy
            d = math.hypot(dx, dy)
            if point_in_poly(px, py, verts):
                if d < r_inner * 0.25:
                    col = lime
                elif d > r_outer * 0.80:
                    col = lime if dx >= 0 else lav
                elif dy < 0 and dx >= 0:
                    col = (68, 86, 48, 255)
                elif dy < 0 and dx < 0:
                    col = (64, 54, 98, 255)
                else:
                    col = elev
            else:
                col = bg
            row.extend(col)
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


if __name__ == "__main__":
    write_png("web/public/icons/icon-192.png", 192, False)
    write_png("web/public/icons/icon-512.png", 512, False)
    write_png("web/public/icons/icon-maskable.png", 512, True)
    print("ICONS_OK")
