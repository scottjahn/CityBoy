# Generates the CityBoy app icons (run: python tools/make_icons.py)
import math, os
from PIL import Image, ImageDraw, ImageFilter

S = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def art(full_bleed):
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    # night-to-fire sky gradient
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=lerp((20, 24, 31), (120, 48, 30), t ** 1.6))
    # explosion glow
    glow = Image.new('L', (S, S), 0)
    ImageDraw.Draw(glow).ellipse([300, 180, 760, 640], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    im = Image.composite(Image.new('RGB', (S, S), (255, 150, 60)), im, glow)
    d = ImageDraw.Draw(im)
    # fireball
    for r, c in [(190, (255, 120, 40)), (140, (255, 180, 70)), (85, (255, 236, 160))]:
        d.ellipse([530 - r, 400 - r, 530 + r, 400 + r], fill=c)
    # isometric skyline: (x center, width, height, face colour)
    blds = [(150, 150, 360, (70, 86, 110)), (300, 130, 520, (86, 104, 132)), (430, 120, 300, (64, 78, 100)),
            (700, 140, 440, (80, 98, 124)), (860, 150, 330, (68, 84, 108))]
    base = 900
    for cx, w, h, col in blds:
        hw = w // 2; dz = w // 4
        left = [(cx - hw, base - h), (cx, base - h + dz), (cx, base + dz), (cx - hw, base)]
        right = [(cx, base - h + dz), (cx + hw, base - h), (cx + hw, base), (cx, base + dz)]
        top = [(cx - hw, base - h), (cx, base - h - dz), (cx + hw, base - h), (cx, base - h + dz)]
        d.polygon(left, fill=col)
        d.polygon(right, fill=lerp(col, (0, 0, 0), 0.35))
        d.polygon(top, fill=lerp(col, (255, 255, 255), 0.25))
        # lit windows
        for wy in range(base - h + dz + 30, base - 20, 46):
            for k in range(2):
                wx = cx - hw + 18 + k * (hw // 2)
                off = (wx - (cx - hw)) // 2
                c = (255, 214, 120) if (wx + wy) % 3 else (60, 70, 90)
                d.polygon([(wx, wy + off), (wx + 22, wy + off + 11), (wx + 22, wy + off + 37), (wx, wy + off + 26)], fill=c)
    # rubble ground
    d.rectangle([0, base + 40, S, S], fill=(36, 34, 38))
    # falling debris
    for i in range(14):
        a = i * 2.4
        x = 530 + math.cos(a) * (230 + (i * 37) % 120)
        y = 400 + math.sin(a) * (200 + (i * 53) % 90)
        s = 14 + (i * 7) % 18
        d.rectangle([x - s, y - s, x + s, y + s], fill=(60, 52, 48))
    if not full_bleed:
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=200, fill=255)
        bg = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        bg.paste(im, (0, 0), mask)
        return bg
    return im

os.makedirs(OUT, exist_ok=True)
a = art(False); m = art(True)
for n in (192, 512):
    a.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, f'icon-{n}.png'))
    m.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, f'maskable-{n}.png'))
m.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, 'apple-touch-icon.png'))
print('ok')
