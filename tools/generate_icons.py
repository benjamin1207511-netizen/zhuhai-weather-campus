"""Generate the PWA icons for 珠海天气 · 校园版.

Requires Pillow (PIL). Run from the project root:
    python tools/generate_icons.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def rounded_rect(draw: ImageDraw.ImageDraw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def gradient_background(size: int) -> Image.Image:
    """Deep sea-blue gradient with a soft warm glow behind the sun."""
    w = h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    yy /= h
    xx /= w
    t = np.clip(0.58 * yy + 0.30 * xx, 0, 1)
    top = np.array([15, 139, 181], dtype=np.float32)
    bottom = np.array([5, 67, 92], dtype=np.float32)
    rgb = top[None, None, :] * (1 - t[..., None]) + bottom[None, None, :] * t[..., None]

    # Warm glow around the sun.
    cy, cx = 0.33, 0.69
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    glow = np.clip(1 - d / 0.46, 0, 1) ** 2
    rgb = rgb + (np.array([255, 210, 115], dtype=np.float32) - rgb) * (glow[..., None] * 0.28)

    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")


def motif_layer(size: int) -> Image.Image:
    """Transparent layer with sun, cloud and wind lines at 1024 design scale."""
    scale = size / 1024
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    def S(v):
        return int(round(v * scale))

    # Sun and halo.
    draw.ellipse((S(524), S(142), S(866), S(484)), fill=(255, 224, 151, 70))
    draw.ellipse((S(576), S(198), S(824), S(446)), fill=(255, 211, 105, 255))
    draw.ellipse((S(624), S(239), S(790), S(405)), fill=(255, 228, 145, 255))

    # Cloud shadow.
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((S(242), S(486), S(788), S(704)), radius=S(108), fill=(3, 38, 54, 95))
    sd.ellipse((S(334), S(350), S(608), S(624)), fill=(3, 38, 54, 95))
    sd.ellipse((S(472), S(318), S(744), S(590)), fill=(3, 38, 54, 95))
    shadow = shadow.filter(ImageFilter.GaussianBlur(S(26)))
    layer.alpha_composite(shadow)

    # Cloud body.
    draw.rounded_rectangle((S(244), S(462), S(786), S(680)), radius=S(109), fill=(247, 253, 255, 255))
    draw.ellipse((S(334), S(326), S(608), S(600)), fill=(247, 253, 255, 255))
    draw.ellipse((S(472), S(294), S(744), S(566)), fill=(247, 253, 255, 255))

    # Wind / rain lines.
    for y, x2, alpha in ((S(716), S(726), 200), (S(772), S(806), 150), (S(828), S(694), 115)):
        draw.rounded_rectangle((S(394), y, x2, y + S(22)), radius=S(11), fill=(181, 241, 255, alpha))

    return layer


def build(size: int, maskable: bool = False) -> Image.Image:
    bg = gradient_background(size)
    motif = motif_layer(size)
    if maskable:
        # Keep the main shapes inside the maskable safe zone.
        inner = motif.resize((int(size * 0.82), int(size * 0.82)), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        canvas.alpha_composite(inner, ((size - inner.width) // 2, (size - inner.height) // 2))
        motif = canvas
    bg.alpha_composite(motif)
    return bg.convert("RGB")


def main() -> None:
    for name, size, maskable in (
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
        ("favicon-32.png", 32, False),
    ):
        build(size, maskable).save(OUT / name, "PNG", optimize=True)
        print("wrote", OUT / name)


if __name__ == "__main__":
    main()
