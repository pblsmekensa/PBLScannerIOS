#!/usr/bin/env python3
"""Jalankan di root proyek Nuxt: python pwa_nuxt.py  (butuh: pip install pillow)"""

import json
from pathlib import Path
from PIL import Image, ImageOps

NAME, COLOR, SOURCE = "PBL Ticket Scanner", "#0F1115", "public/icon.png"
public = Path("public")

src = Image.open(SOURCE).convert("RGBA")
for size in (180, 192, 512):
    # iOS mengisi area transparan dengan hitam, jadi ikon diberi latar
    bg = Image.new("RGBA", (size, size), COLOR)
    fg = ImageOps.contain(src, (size, size))
    bg.alpha_composite(fg, ((size - fg.width) // 2, (size - fg.height) // 2))
    bg.convert("RGB").save(public / f"pwa-{size}.png")

manifest = {
    "name": NAME,
    "short_name": NAME,
    "start_url": "/",
    "display": "standalone",
    "orientation": "portrait",
    "background_color": COLOR,
    "theme_color": COLOR,
    "icons": [
        {"src": f"/pwa-{s}.png", "sizes": f"{s}x{s}", "type": "image/png"}
        for s in (192, 512)
    ],
}
(public / "manifest.webmanifest").write_text(
    json.dumps(manifest, indent=2), encoding="utf-8"
)
print("Selesai: ikon dan manifest ada di public/")
