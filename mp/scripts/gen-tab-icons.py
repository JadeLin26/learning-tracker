"""Generate the 6 tabBar PNG icons for the mini-program.

Outputs 81x81 PNGs to ../static/. Two colors:
- inactive (#9ca3af)
- active   (#111111)

Three icons:
- home    (simple house outline)
- add     (circled plus)
- profile (head + shoulders silhouette)

Run from mp/ root:  py scripts/gen-tab-icons.py
"""

from pathlib import Path
from PIL import Image, ImageDraw

SIZE = 81
OUT_DIR = Path(__file__).resolve().parent.parent / "static"
OUT_DIR.mkdir(parents=True, exist_ok=True)

COLOR_INACTIVE = (156, 163, 175, 255)   # #9ca3af
COLOR_ACTIVE = (17, 17, 17, 255)        # #111111

STROKE = 5  # outline width


def new_canvas() -> Image.Image:
    return Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))


def draw_home(draw: ImageDraw.ImageDraw, color):
    # Roof triangle + body rectangle + door rectangle.
    # Coordinates are in 0..81 space.
    cx = SIZE / 2
    roof_top = (cx, 14)
    roof_left = (10, 38)
    roof_right = (71, 38)
    # Roof
    draw.polygon([roof_top, roof_left, roof_right], outline=color, width=STROKE)
    # Body (rectangle below roof)
    draw.rectangle([(16, 38), (65, 70)], outline=color, width=STROKE)
    # Door
    draw.rectangle([(34, 52), (47, 70)], outline=color, width=STROKE)


def draw_add(draw: ImageDraw.ImageDraw, color):
    # Circle outline + plus sign in the middle.
    cx, cy = SIZE / 2, SIZE / 2
    r = 30
    draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], outline=color, width=STROKE)
    # Plus sign
    arm = 14
    draw.line([(cx - arm, cy), (cx + arm, cy)], fill=color, width=STROKE)
    draw.line([(cx, cy - arm), (cx, cy + arm)], fill=color, width=STROKE)


def draw_profile(draw: ImageDraw.ImageDraw, color):
    # Head (circle) + shoulders (arc).
    cx = SIZE / 2
    # Head
    head_r = 13
    head_cy = 25
    draw.ellipse(
        [(cx - head_r, head_cy - head_r), (cx + head_r, head_cy + head_r)],
        outline=color, width=STROKE,
    )
    # Shoulders: a half-circle that opens upward (chord at y=72), drawn as an arc.
    # Use a wide ellipse to look like rounded shoulders.
    draw.arc([(10, 44), (71, 88)], start=180, end=360, fill=color, width=STROKE)


def render(draw_fn, color, out_path: Path):
    img = new_canvas()
    draw = ImageDraw.Draw(img)
    draw_fn(draw, color)
    img.save(out_path, "PNG", optimize=True)


def main():
    plans = [
        ("home", draw_home),
        ("add", draw_add),
        ("profile", draw_profile),
    ]
    for name, fn in plans:
        render(fn, COLOR_INACTIVE, OUT_DIR / f"tab-{name}.png")
        render(fn, COLOR_ACTIVE, OUT_DIR / f"tab-{name}-active.png")
        print(f"  {name}: tab-{name}.png + tab-{name}-active.png")

    print(f"\nGenerated 6 PNGs at: {OUT_DIR}")
    for p in sorted(OUT_DIR.glob("tab-*.png")):
        print(f"  {p.name}  {p.stat().st_size}B")


if __name__ == "__main__":
    main()
