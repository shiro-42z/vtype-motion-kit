"""Retype the pink wordmark beside the four registration marks on the crown card."""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def prepare(source, font_path, destination, wordmark="VirtuaReal", lines=None):
    with Image.open(source) as source_image:
        plate = source_image.convert("RGB")
    if plate.size != (113, 28):
        raise ValueError(f"Expected the 113 × 28 reference footer, got {plate.size}")

    # Both are blank columns beside the two-line lettering. Interpolating each
    # scanline retains the tinted paper without carrying over the old strokes.
    left, right = 80, 110
    for y in range(5, 17):
        start, end = plate.getpixel((left, y)), plate.getpixel((right, y))
        for x in range(left + 1, right):
            fraction = (x - left) / (right - left)
            plate.putpixel((x, y), tuple(round(a + (b - a) * fraction) for a, b in zip(start, end)))

    # Render above delivery density so fine counters survive the
    # 1080-wide output. The 113 × 28 scene rectangle and icon positions match.
    scale = 4
    plate = plate.resize((plate.width * scale, plate.height * scale), Image.Resampling.BICUBIC)
    font = ImageFont.truetype(str(font_path), 64)
    font.set_variation_by_axes([700])
    if lines:
        # In the original mark the shorter lower line is centred under the upper.
        lettering = [(lines[0], 82, 6, 26, 4.5), (lines[1], 86, 11.5, 18, 4.5)]
    else:
        lettering = [(wordmark, 79, 7.5, 31, 7)]
    for text, x, y, w, h in lettering:
        bounds = font.getbbox(text)
        mask = Image.new("L", (bounds[2] - bounds[0], bounds[3] - bounds[1]))
        ImageDraw.Draw(mask).text((-bounds[0], -bounds[1]), text, fill=255, font=font)
        mask = mask.crop(mask.getbbox()).resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
        plate.paste((196, 128, 191), (round(x * scale), round(y * scale)), mask)

    destination.parent.mkdir(parents=True, exist_ok=True)
    plate.save(destination)
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("font", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--lines", nargs=2, metavar=("UPPER", "LOWER"))
    args = parser.parse_args()
    prepare(args.source, args.font, args.destination, lines=args.lines)
