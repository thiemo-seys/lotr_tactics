import os
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
PUBLIC = Path(os.environ.get("MORDOR_PUBLIC", HERE.parents[1] / "public"))
SOURCES = HERE / "sources"
WORK = Path(os.environ.get("MORDOR_WORK", "/tmp/mordor-arena"))
WORK.mkdir(parents=True, exist_ok=True)

WIDTH, HEIGHT = 1585, 992
LEFT, TOP, WIDE, TALL = 512, 256, 2608, 1440
RIGHT, BOTTOM = LEFT + WIDTH, TOP + HEIGHT
PAINTED_ROWS = 1200
ORIGINAL = np.s_[TOP:BOTTOM, LEFT:RIGHT]

CAMERA = np.array([0, 16.8, 17.4])
AIM = np.array([0, 0, 1.1])
FOV = 36.44
VIEW = (2000, 976)
SHOWN = 1.54 / (VIEW[0] / VIEW[1])
FOCAL = VIEW[1] / 2 / np.tan(np.radians(FOV / 2))
FORWARD = (AIM - CAMERA) / np.linalg.norm(AIM - CAMERA)
UP = np.cross(np.array([1, 0, 0]), FORWARD)

FLOOR = -0.03
RIM = -11.9
MIRROR = 11.0
DOME = np.array([0, 2.0, MIRROR])


def rays(x, y):
    across = (np.asarray(x, float) - LEFT + 0.5) / WIDTH * VIEW[0] - VIEW[0] / 2
    down = (np.asarray(y, float) - TOP + 0.5) / HEIGHT / SHOWN * VIEW[1]
    return FORWARD + (across / FOCAL)[..., None] * np.array([1, 0, 0]) + ((VIEW[1] / 2 - down) / FOCAL)[..., None] * UP


def project(points):
    away = points - CAMERA
    depth = away @ FORWARD
    x = (away[..., 0] / np.maximum(depth, 1) * FOCAL + VIEW[0] / 2) / VIEW[0] * WIDTH + LEFT - 0.5
    y = (VIEW[1] / 2 - (away @ UP) / np.maximum(depth, 1) * FOCAL) / VIEW[1] * SHOWN * HEIGHT + TOP - 0.5
    return x.astype(np.float32), y.astype(np.float32), depth


def polygon(*corners):
    mask = np.zeros((TALL, WIDE), np.uint8)
    cv2.fillPoly(mask, [np.array(corners, int) + [LEFT, TOP]], 1)
    return mask > 0


def blur(picture, spread):
    return cv2.GaussianBlur(picture, (0, 0), spread)


def grow(mask, size):
    return cv2.dilate(mask.astype(np.uint8), np.ones((size, size))) > 0


def spread(values, known):
    values = np.where(known, values, 0).astype(np.float64)
    weights = known.astype(np.float64)
    levels = [(values, weights)]
    while min(levels[-1][0].shape) > 2:
        a, b = levels[-1]
        odd = ((0, a.shape[0] % 2), (0, a.shape[1] % 2))
        a, b = np.pad(a, odd), np.pad(b, odd)

        def halve(x):
            return x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]

        total = halve(b)
        levels.append((np.where(total > 0, halve(a * b) / np.maximum(total, 1e-9), 0), np.minimum(total, 1)))
    filled = levels[-1][0]
    for a, b in reversed(levels[:-1]):
        filled = a * b + cv2.resize(filled, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR) * (1 - b)
    for _ in range(60):
        filled[~known] = blur(filled, 3)[~known]
    return filled


def spread_colours(picture, known):
    return np.stack([spread(picture[..., k].astype(float), known) for k in range(3)], -1)


def folded(picture):
    tall = np.zeros((TALL, WIDE, 3), np.uint8)
    tall[:PAINTED_ROWS] = picture[:PAINTED_ROWS]
    tall[PAINTED_ROWS:] = picture[PAINTED_ROWS - 1 : 2 * PAINTED_ROWS - TALL - 1 : -1]
    return tall


def save_skin(name, picture, quality):
    cv2.imwrite(str(PUBLIC / "arena-skins" / f"mordor-{name}.webp"), picture, [cv2.IMWRITE_WEBP_QUALITY, quality])
