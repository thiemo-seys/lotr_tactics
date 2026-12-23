import cv2
import numpy as np
from canvas import DOME, PUBLIC, SOURCES, TALL, WIDE, blur, project, save_skin, spread_colours
from land import sight, terrain
from pieces import FEET

ROUND_WIDTH, ROUND_HEIGHT = 6144, 1536
DEGREE = ROUND_WIDTH / 360
HIGHEST = 20


def column(azimuth):
    return int((azimuth + 180) * DEGREE)


def row(elevation):
    return int((HIGHEST - elevation) * DEGREE)


MARGIN = 30
FIRST, LAST = column(-90) - MARGIN, column(90) + MARGIN
UPPER, LOWER = row(6), row(6) + 768
BAND = np.s_[UPPER:LOWER, FIRST:LAST]


def sketched():
    land = cv2.imread(str(PUBLIC / "arena-skins" / "mordor-land.webp"), cv2.IMREAD_UNCHANGED)
    azimuth = np.radians((np.arange(ROUND_WIDTH) + 0.5) / DEGREE - 180)
    elevation = np.radians(HIGHEST - (np.arange(ROUND_HEIGHT) + 0.5) / DEGREE)
    a, e = np.meshgrid(azimuth, elevation)
    x, y, depth = project(DOME + 80 * np.stack([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)], -1))
    inside = (depth > 1) & (np.abs(a) < np.pi / 2) & (x > 2) & (x < WIDE - 3) & (y > 2) & (y < TALL - 3)
    far = cv2.erode((sight(terrain(FEET)) > 62).astype(np.float32), np.ones((5, 5)))
    known = inside & (cv2.remap(far, x, y, cv2.INTER_LINEAR) > 0.95)
    band = np.zeros((ROUND_HEIGHT, ROUND_WIDTH, 3), np.uint8)
    band[known] = cv2.remap(land[..., :3], x, y, cv2.INTER_CUBIC)[known]
    fortress = ((a - np.radians(26.6)) / np.radians(6)) ** 2 + ((e - np.radians(-17.5)) / np.radians(4)) ** 2 < 1
    known &= ~fortress & (e > np.radians(-27))
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))
    smooth = cv2.morphologyEx(known.astype(np.uint8), cv2.MORPH_CLOSE, disc)
    known = cv2.erode(cv2.morphologyEx(smooth, cv2.MORPH_OPEN, disc), np.ones((9, 9))) > 0
    gaps = known & (band.sum(-1) == 0)
    band[gaps] = spread_colours(band, known & ~gaps)[gaps].clip(0, 255).astype(np.uint8)
    return band, known


def widened():
    from paint import paint

    band, known = sketched()
    for start in (LAST - 1024, FIRST):
        tile = np.s_[UPPER:LOWER, start : start + 1024]
        fresh = ~known[tile]
        mixed, raw = paint(band[tile], fresh, "horizon", 3)
        share = np.clip(cv2.distanceTransform((~fresh).astype(np.uint8), cv2.DIST_L2, 5) / 46, 0, 1)[..., None]
        band[tile] = (raw * (1 - share) + mixed * share).astype(np.uint8)
        known[tile] = True
    return np.dstack([band, known.astype(np.uint8) * 255])[BAND]


def toned(picture, elevation):
    blue, green, red = (picture[..., k] for k in range(3))
    fire = np.clip((red - np.maximum(blue, green) - 25) / 60, 0, 1)
    light = 0.2 * blue + 0.5 * green + 0.3 * red
    land = np.clip((-10 - elevation) / 8, 0, 1)
    tints = ((0.92, 0.3), (0.95, 0.3), (1.16, 0.4))
    grey = np.stack([light * a + (picture[..., k] - light) * b for k, (a, b) in enumerate(tints)], -1)
    grey = grey * (1 - 0.5 * np.clip((light - 26) / 90, 0, 1))[..., None]
    share = ((1 - fire) * land)[..., None]
    picture = picture * (1 - share) + grey * share
    haze = (np.exp(-(((elevation + 17) / 7) ** 2)) * 0.35)[..., None]
    return picture * (1 - haze) + (picture * 0.6 + np.array([14, 18, 58.0]) * 0.8) * haze


def skin(source):
    known = source[..., 3] > 0
    picture = source[..., :3].astype(np.float32)
    near = np.clip(cv2.distanceTransform(known.astype(np.uint8), cv2.DIST_L2, 5) / 12, 0, 1)[..., None]
    picture = picture * near + spread_colours(picture, known) * (1 - near)
    picture = toned(picture, HIGHEST - np.arange(UPPER, LOWER)[:, None] / DEGREE)
    picture = np.concatenate(
        [np.repeat(picture[:1], UPPER, 0), picture, np.repeat(picture[-1:], ROUND_HEIGHT - LOWER, 0)]
    )
    elevation = (HIGHEST - np.arange(ROUND_HEIGHT) / DEGREE)[:, None, None]
    above, below = np.clip(elevation / 8, 0, 1), np.clip((-30 - elevation) / 9, 0, 1)
    picture = blur(picture.astype(np.float32), 0.6)
    picture = picture * (1 - above) + np.array([10, 9, 22.0]) * above
    picture = picture * (1 - below) + np.array([9, 9, 17.0]) * below
    left, right = np.split(picture[:, MARGIN:-MARGIN], 2, 1)
    whole = np.concatenate([left[:, ::-1], left, right, right[:, ::-1]], 1)
    return whole.clip(0, 255).astype(np.uint8)


if __name__ == "__main__":
    path = SOURCES / "horizon.webp"
    if not path.exists():
        cv2.imwrite(str(path), widened(), [cv2.IMWRITE_WEBP_QUALITY, 101])
    save_skin("far", skin(cv2.imread(str(path), cv2.IMREAD_UNCHANGED)), 93)
