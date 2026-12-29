#!/usr/bin/env python3
"""Enlarge and sharpen regions of a board photo so small parts, colour bands and solder joints can be read.

Phone photos of a board are usually too small to trace in one piece. Cut them into overlapping tiles, enlarge each one,
and look at the tiles one at a time.

Usage:
  python3 scripts/zoom_photo.py photo.jpg --out crops                    # 2 x 2 overlapping tiles, 4x enlarged
  python3 scripts/zoom_photo.py photo.jpg --grid 3x3 --scale 5 --out crops
  python3 scripts/zoom_photo.py photo.jpg --box 0.55,0.10,0.95,0.50      # one region, as fractions of width/height
  python3 scripts/zoom_photo.py underside.jpg --mirror --out crops       # flip left-right first (see below)
  python3 scripts/zoom_photo.py underside.jpg --rotate 180 --mirror --out crops
  python3 scripts/zoom_photo.py photo.jpg --grid-overlay 31x26 --corners 92,78,371,85,376,318,88,311 --out crops

--mirror / --rotate: a photo of the solder side is a mirror image of the top view, and it may also be turned round,
depending on how the board was flipped over for the photo. Pick the combination that puts a landmark you can see in
both photos (a socket that overhangs the edge, a mounting hole, a corner header) in the same place as in the top photo.
After that, every position you read from the underside is already in top-view coordinates, which is what the project file uses.
Rotation is applied first, then the mirror.

--grid-overlay COLSxROWS with --corners: draws the hole grid over the photo so positions can be read off as
column/row numbers. Run the script once without it, open the "-whole.png" it writes, and read the pixel positions of
the four corner HOLES (not the board corners) from that image, in the order top-left, top-right, bottom-right,
bottom-left. Then run again with those 8 numbers. Column numbers are printed along the top, row letters down the side.
If the circles do not sit on the holes, nudge the corner positions and run again.

Needs Pillow (pip install pillow).
"""
import argparse, os, sys
try:
    from PIL import Image, ImageEnhance, ImageOps, ImageDraw
except ImportError:
    sys.exit('Pillow is missing. Run: pip install pillow')


def row_letter(r):
    s, n = '', r + 1
    while n > 0:
        n -= 1
        s = chr(65 + n % 26) + s
        n //= 26
    return s


def overlay_grid(im, cols, rows, corners):
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = corners           # TL, TR, BR, BL holes
    d = ImageDraw.Draw(im)
    # Project a square onto the four holes. Bilinear interpolation lost over
    # a row in the middle of the oblique component-side photograph.
    ux, uy = bx - cx, by - cy
    vx, vy = dx - cx, dy - cy
    sx, sy = ax - bx + cx - dx, ay - by + cy - dy
    det = ux * vy - uy * vx
    if not det:
        raise ValueError("Use four distinct corners around the grid")
    g, h = (sx * vy - sy * vx) / det, (ux * sy - uy * sx) / det

    def pt(c, r):
        u, v = c / max(1, cols - 1), r / max(1, rows - 1)
        scale = 1 + g * u + h * v
        if scale < 0.001:
            raise ValueError("Use a less oblique view of the board")
        x = (ax + (bx * (1 + g) - ax) * u + (dx * (1 + h) - ax) * v) / scale
        y = (ay + (by * (1 + g) - ay) * u + (dy * (1 + h) - ay) * v) / scale
        return x, y
    rad = max(1.5, abs(bx - ax) / max(1, cols - 1) * 0.16)
    for c in range(cols):
        for r in range(rows):
            x, y = pt(c, r)
            major = (c + 1) % 5 == 0 or (r + 1) % 5 == 0
            d.ellipse([x - rad, y - rad, x + rad, y + rad], outline=(255, 0, 255) if major else (0, 255, 255), width=1)
    for c in range(cols):
        if (c + 1) % 5 == 0 or c == 0:
            x, y = pt(c, -1.2)
            d.text((x - 4, y - 5), str(c + 1), fill=(255, 255, 0))
    for r in range(rows):
        if (r + 1) % 5 == 0 or r == 0:
            x, y = pt(-1.6, r)
            d.text((x - 4, y - 5), row_letter(r), fill=(255, 255, 0))
    return im


def enhance(im, scale, contrast, sharp):
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    im = ImageEnhance.Contrast(im).enhance(contrast)
    return ImageEnhance.Sharpness(im).enhance(sharp)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('photo')
    ap.add_argument('--out', default='crops')
    ap.add_argument('--grid', default='2x2', help='tiles as COLSxROWS (default 2x2)')
    ap.add_argument('--box', help='one region x0,y0,x1,y1 as fractions 0..1 (overrides --grid)')
    ap.add_argument('--scale', type=float, default=4.0)
    ap.add_argument('--overlap', type=float, default=0.15, help='tile overlap as a fraction of the tile (default 0.15)')
    ap.add_argument('--contrast', type=float, default=1.4)
    ap.add_argument('--sharpness', type=float, default=2.0)
    ap.add_argument('--mirror', action='store_true', help='flip left-right (use for underside photos)')
    ap.add_argument('--rotate', type=int, default=0, choices=[0, 90, 180, 270], help='rotate clockwise first')
    ap.add_argument('--grid-overlay', help='draw the hole grid: COLSxROWS, needs --corners')
    ap.add_argument('--corners', help='pixel positions of the four corner holes: x,y of TL, TR, BR, BL')
    a = ap.parse_args()

    im = ImageOps.exif_transpose(Image.open(a.photo)).convert('RGB')
    if a.rotate:
        im = im.rotate(-a.rotate, expand=True)
    if a.mirror:
        im = ImageOps.mirror(im)
    whole_k = min(a.scale, 1600 / max(im.size))               # scale of the "-whole.png" overview; --corners are given in its pixels
    if a.grid_overlay:
        if not a.corners:
            sys.exit('--grid-overlay needs --corners (read them from the -whole.png of a first run)')
        v = [float(x) / whole_k for x in a.corners.split(',')]
        if len(v) != 8:
            sys.exit('--corners needs 8 numbers: x,y of the top-left, top-right, bottom-right and bottom-left holes')
        corners = [(v[i], v[i + 1]) for i in range(0, 8, 2)]
        cols, rows = [int(x) for x in a.grid_overlay.lower().split('x')]
        big = 3 if max(im.size) < 1500 else 1                  # enlarge small photos first so the overlay text is legible
        if big > 1:
            im = im.resize((im.width * big, im.height * big), Image.LANCZOS)
            corners = [(x * big, y * big) for x, y in corners]
            whole_k /= big
        im = overlay_grid(im, cols, rows, corners)

    os.makedirs(a.out, exist_ok=True)
    stem = os.path.splitext(os.path.basename(a.photo))[0] + ('-rot%d' % a.rotate if a.rotate else '') + ('-mirrored' if a.mirror else '')
    W, H = im.size
    made = []
    if a.box:
        x0, y0, x1, y1 = [float(x) for x in a.box.split(',')]
        tiles = [('box', (int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))]
    else:
        gc, gr = [int(x) for x in a.grid.lower().split('x')]
        tw, th = W / gc, H / gr
        tiles = []
        for r in range(gr):
            for c in range(gc):
                x0, y0 = max(0, c * tw - tw * a.overlap), max(0, r * th - th * a.overlap)
                x1, y1 = min(W, (c + 1) * tw + tw * a.overlap), min(H, (r + 1) * th + th * a.overlap)
                tiles.append(('r%dc%d' % (r + 1, c + 1), (int(x0), int(y0), int(x1), int(y1))))
    scale = a.scale
    for name, box in tiles:
        crop = im.crop(box)
        s = min(scale, 2200 / max(crop.size))                  # keep each tile small enough to view comfortably
        out = os.path.join(a.out, '%s-%s.png' % (stem, name))
        enhance(crop, max(1.0, s), a.contrast, a.sharpness).save(out)
        made.append((out, box))
    whole = os.path.join(a.out, stem + '-whole.png')
    enhance(im, whole_k, a.contrast, 1.3).save(whole)
    print('photo %dx%d px%s%s' % (W, H, ' rotated %d' % a.rotate if a.rotate else '', ' mirrored' if a.mirror else ''))
    print('whole view: ' + whole)
    for out, box in made:
        print('%s  <- pixels x %d..%d, y %d..%d' % (out, box[0], box[2], box[1], box[3]))


if __name__ == '__main__':
    main()
