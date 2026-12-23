import cv2
import numpy as np
from canvas import (
    BOTTOM,
    LEFT,
    ORIGINAL,
    PAINTED_ROWS,
    PUBLIC,
    RIGHT,
    SOURCES,
    TALL,
    TOP,
    WIDE,
    WORK,
    blur,
)
from fill import fill

ROUGH = WORK / "rough.png"
TILES = [
    ("left", 1, (0, 0, 960, 768), (0, 0, 960, 768)),
    ("right", 1, (1648, 0, 960, 768), (1648, 0, WIDE, 768)),
    ("top", 1, (880, 0, 848, 512), (880, 0, 1728, 512)),
    ("leftlow", 1, (0, 608, 896, 832), (0, 768, 896, TALL)),
    ("rightlow", 1, (1712, 608, 896, 832), (1712, 768, WIDE, TALL)),
    ("bottom", 1, (816, 928, 976, 512), (816, BOTTOM, 1792, TALL)),
    ("top", 2, (768, 0, 1072, 512), (930, 0, 1680, TOP)),
    ("leftlow", 2, (0, 496, 896, 704), (0, 720, LEFT, 1200)),
    ("right", 2, (1648, 0, 960, 768), (1648, 0, WIDE, 768)),
    ("rightlow", 2, (1712, 496, 896, 704), (RIGHT, 700, WIDE, 1200)),
    ("top2", 4, (768, 0, 1072, 512), (930, 0, 1680, TOP)),
    ("top2", 4, (1424, 0, 1024, 512), (1540, 0, 2370, TOP)),
    ("flankleft", 5, (160, 96, 768, 640), (290, 200, LEFT, 640)),
    ("flankright", 5, (1712, 96, 768, 640), (RIGHT, 200, 2290, 640)),
]
SEAM = 34


def rough():
    from paint import paint

    original = cv2.imread(str(PUBLIC / "key-art" / "mordor.webp"))
    margins = TOP, TALL - BOTTOM, LEFT, WIDE - RIGHT
    picture = cv2.copyMakeBorder(original, *margins, cv2.BORDER_REFLECT_101)
    fixed = np.zeros((TALL, WIDE), bool)
    fixed[ORIGINAL] = True
    for prompt, seed, (x, y, width, height), (x0, y0, x1, y1) in TILES:
        new = np.zeros_like(fixed)
        new[y0:y1, x0:x1] = True
        tile = np.s_[y : y + height, x : x + width]
        picture[tile] = paint(picture[tile], (new & ~fixed)[tile], prompt, seed)[0]
        cv2.imwrite(str(ROUGH), picture)


def level_upright(picture, x, y0, y1, reach):
    before = picture[y0:y1, x - 14 : x - 3].mean(1, keepdims=True)
    after = picture[y0:y1, x + 3 : x + 14].mean(1, keepdims=True)
    step = blur((after - before).reshape(-1, 1, 3), 16).reshape(-1, 1, 3) / 2
    k = np.arange(-reach, reach)[None, :, None]
    picture[y0:y1, x - reach : x + reach] += np.where(k < 0, step * (1 + k / reach), -step * (1 - k / reach))


def level_flat(picture, y, x0, x1, reach):
    turned = picture.transpose(1, 0, 2)
    level_upright(turned, y, x0, x1, reach)


def toned(picture):
    blue, green, red = (picture[..., k] for k in range(3))
    fire = np.clip((red - np.maximum(blue, green) - 25) / 60, 0, 1)
    land = np.clip((np.arange(TALL)[:, None] - 200) / 120, 0, 1)
    light = 0.2 * blue + 0.5 * green + 0.3 * red
    dim = 1 - 0.42 * np.clip((light - 30) / 90, 0, 1) * (1 - fire) * land
    tints = ((0.93, 0.35), (0.96, 0.35), (1.1, 0.35))
    grey = np.stack([light * a + (picture[..., k] - light) * b for k, (a, b) in enumerate(tints)], -1)
    share = ((1 - fire) * land)[..., None]
    return picture * (1 - share) + grey * dim[..., None] * share


def match_edges(picture):
    width = RIGHT - LEFT
    outer = picture[TOP - 22 : TOP - 4, LEFT:RIGHT].mean(0, keepdims=True)
    inner = picture[TOP + 2 : TOP + 18, LEFT:RIGHT].mean(0, keepdims=True)
    away = np.arange(TOP)[::-1][:, None, None]
    ends = np.clip(np.minimum(np.arange(width), np.arange(width)[::-1]) / 60, 0, 1)[None, :, None]
    picture[:TOP, LEFT:RIGHT] += np.clip(blur(inner - outer, 45), -70, 70) * ends * np.exp(-away / 60)
    start = np.clip(np.arange(PAINTED_ROWS - TOP) / 60, 0, 1)[:, None, None]
    rows = np.s_[TOP:PAINTED_ROWS]
    sides = [
        (np.s_[LEFT - 22 : LEFT - 4], np.s_[LEFT + 2 : LEFT + 18], np.s_[:LEFT], np.arange(LEFT)[::-1]),
        (np.s_[RIGHT + 4 : RIGHT + 22], np.s_[RIGHT - 18 : RIGHT - 2], np.s_[RIGHT:], np.arange(WIDE - RIGHT)),
    ]
    for outside, inside, side, away in sides:
        step = picture[rows, inside].mean(1, keepdims=True) - picture[rows, outside].mean(1, keepdims=True)
        picture[rows, side] += np.clip(blur(step, 30), -70, 70) * start * np.exp(-away[None, :, None] / 60)


def heal(picture, area, hole):
    mask = np.zeros((TALL, WIDE), bool)
    mask[hole[1] : hole[3], hole[0] : hole[2]] = True
    window = np.s_[area[1] : area[3], area[0] : area[2]]
    picture[window] = fill(picture[window].copy(), mask[window])


def finished():
    original = cv2.imread(str(PUBLIC / "key-art" / "mordor.webp"))
    picture = cv2.imread(str(ROUGH)).astype(np.float32)
    for x, reach in ((930, 150), (1540, 150), (2370, 110)):
        level_upright(picture, x, 0, TOP, reach)
    level_upright(picture, 290, 200, 640, 70)
    level_upright(picture, 2290, 200, 640, 70)
    flats = (200, 290, LEFT, 50), (200, RIGHT, 2290, 50), (640, 290, LEFT, 40), (640, RIGHT, 2290, 40)
    for y, x0, x1, reach in (*flats, (720, 0, LEFT, 60), (700, RIGHT, WIDE, 60)):
        level_flat(picture, y, x0, x1, reach)
    outside = np.ones((TALL, WIDE), np.uint8)
    outside[ORIGINAL] = 0
    away = np.clip(cv2.distanceTransform(outside, cv2.DIST_L2, 5) / 70, 0, 1)[..., None]
    picture = np.clip(picture * (1 - away) + toned(picture) * away, 0, 255).astype(np.uint8)
    picture[ORIGINAL] = original
    picture = picture.astype(np.float32)
    match_edges(picture)
    picture = picture.clip(0, 255).astype(np.uint8)
    end = PAINTED_ROWS
    heal(picture, (LEFT - 250, 20, RIGHT + 250, TOP + 330), (LEFT - SEAM, TOP - SEAM, RIGHT + SEAM, TOP + 5))
    heal(picture, (LEFT - 330, TOP - 120, LEFT + 330, end), (LEFT - SEAM - 4, TOP - SEAM, LEFT + 5, end))
    heal(picture, (RIGHT - 330, TOP - 120, RIGHT + 330, end), (RIGHT - 5, TOP - SEAM, RIGHT + SEAM + 4, end))
    heal(picture, (RIGHT + 20, 440, WIDE, 960), (RIGHT + SEAM + 4, 691, WIDE, 709))
    heal(picture, (0, 460, LEFT, 980), (0, 711, LEFT - SEAM - 4, 729))
    return picture[:end]


if __name__ == "__main__":
    if not ROUGH.exists():
        rough()
    cv2.imwrite(str(SOURCES / "wide.webp"), finished(), [cv2.IMWRITE_WEBP_QUALITY, 101])
