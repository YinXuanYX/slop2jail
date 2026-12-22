#!/usr/bin/env python3
"""Bake the wood grain used by the studio pages (podium, header rail, sign-in).

Mirrors wood() in web/src/components/tabletop/tabletopTextures.ts so the 2D pages
and the 3D desk share one timber. Deterministic: rerun it to get the same files.

    python scripts/gen_textures.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "assets"
W, H, SS = 1024, 512, 2


def grain(base: str, light: str, dark: str, strength: float) -> Image.Image:
    rng = random.Random(5)
    img = Image.new("RGBA", (W * SS, H * SS), base)
    for i in range(900):
        y = rng.random() * (H + 18) - 9
        start = rng.random() * 1600 - 675
        end = start + rng.random() * 700 + 80
        scale = math.sin(y * 0.094) * 4
        color = light if rng.random() < 0.5 else dark
        alpha = int(255 * rng.random() * strength)
        width = 4 if i < 90 else 0.6 + rng.random() * 1.1
        points = []
        x = start
        while x < end:
            wave = scale * math.sin(x * 0.012 + y * 0.004) + math.sin(x * 0.036 + y * 0.16)
            points.append((x * SS, (y + wave) * SS))
            x += 12
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        # Drawing each stroke wrapped keeps the tile seamless.
        pen = ImageDraw.Draw(layer)
        for dx in (-W * SS, 0, W * SS):
            pen.line([(px + dx, py) for px, py in points], fill=color + f"{alpha:02x}", width=round(width * SS))
        box = layer.getbbox()
        if box:
            img.alpha_composite(layer.crop(box), dest=box[:2])
    return img.convert("RGB").resize((W, H), Image.LANCZOS)


if __name__ == "__main__":
    grain("#3a261f", "#ffce90", "#1a0d08", 0.16).save(OUT / "walnut.webp", quality=72, method=6)
    grain("#dabc98", "#fff1d8", "#7a4a24", 0.12).save(OUT / "maple.webp", quality=72, method=6)
