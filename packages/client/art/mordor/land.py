import cv2
import numpy as np
from canvas import CAMERA, FLOOR, LEFT, RIM, TALL, TOP, WIDE, rays
from fill import fill
from scipy import ndimage

CELL = 0.25
WEST, NORTH, EAST, SOUTH = -92, -92, 92, 24
ACROSS, ALONG = np.arange(WEST, EAST + CELL / 2, CELL), np.arange(NORTH, SOUTH + CELL / 2, CELL)
LEDGE = [
    [565, 49], [470, 110], [435, 140], [405, 185], [435, 250], [385, 300], [350, 400], [305, 480], [290, 535],
    [270, 600], [205, 690], [175, 760], [185, 830], [200, 900], [170, 1100], [170, 1500], [1450, 1500], [1450, 1100],
    [1445, 900], [1470, 800], [1415, 715], [1365, 620], [1305, 560], [1225, 520], [1230, 470], [1240, 335],
    [1200, 300], [1170, 240], [1145, 165], [1080, 112], [940, 49],
]
SMALL = 4


def on_floor(x, y):
    direction = rays(np.asarray(x, float) + LEFT, np.asarray(y, float) + TOP)
    return CAMERA + direction * ((FLOOR - CAMERA[1]) / direction[..., 1])[..., None]


def smooth(share):
    share = np.clip(share, 0, 1)
    return share * share * (3 - 2 * share)


def cells(points):
    return np.stack([(points[..., 0] - WEST) / CELL, (points[..., 2] - NORTH) / CELL], -1)


def terrain(feet):
    ledge = np.zeros((len(ALONG), len(ACROSS)), np.uint8)
    cv2.fillPoly(ledge, [cells(on_floor(*np.array(LEDGE).T)).round().astype(int)], 1)
    for foot in feet:
        cv2.circle(ledge, cells(foot).round().astype(int), round(1.1 / CELL), 1, -1)
    out = cv2.distanceTransform(1 - ledge, cv2.DIST_L2, 5) * CELL
    x, z = np.meshgrid(ACROSS, ALONG)
    away = np.stack([z - CAMERA[2], x - CAMERA[0]]) / np.hypot(x - CAMERA[0], z - CAMERA[2])
    back = np.clip((np.stack(np.gradient(ndimage.gaussian_filter(out, 3), CELL)) * away).sum(0), 0, 1)
    bank = -1.7 * smooth(out / (1.1 + 2.3 * smooth(back * 1.4))) - 0.05 * out - 9 * smooth((out - 20) / 28)
    cliff = -1.7 * smooth(out / 1.1) + (RIM + 1.7) * smooth((out - 0.6) / 7)
    height = bank + (cliff - bank) * smooth((-z - 9) / 7)
    rough = np.random.default_rng(4).normal(size=(2, *height.shape))
    waves = sum(ndimage.gaussian_filter(noise, size / CELL) * size / CELL * tall for noise, size, tall in zip(rough, (2.2, 0.8), (1.6, 0.5)))
    height = np.maximum(height, RIM) + waves * smooth((out - 1) / 8)
    return ndimage.gaussian_filter(height, 1.2) * (1 - ledge) + FLOOR


def rim(step):
    corners = on_floor(*np.array(LEDGE).T)
    corners = corners[corners[:, 2] < 10]
    order = np.argsort(np.arctan2(corners[:, 0], -corners[:, 2]))
    line = corners[order]
    lengths = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
    marks = np.arange(step / 2, lengths[-1], step)
    spots = np.stack([np.interp(marks, lengths, line[:, k]) for k in range(3)], -1)
    along = np.gradient(spots, axis=0)
    outward = np.stack([along[:, 2], along[:, 1] * 0, -along[:, 0]], -1)
    outward /= np.linalg.norm(outward, axis=1, keepdims=True)
    return zip(spots, outward * np.sign((outward * spots).sum(-1, keepdims=True)))


def height_at(height, points):
    column, row = np.moveaxis(cells(points), -1, 0)
    return ndimage.map_coordinates(height, [row, column], order=1, mode="nearest")


def sight(height):
    x, y = np.meshgrid(np.arange(0, WIDE, SMALL) + SMALL / 2 - 0.5, np.arange(0, TALL, SMALL) + SMALL / 2 - 0.5)
    direction = rays(x, y)
    reach = np.full(x.shape, 1e3)
    last = np.full(x.shape, 1.0)
    for t in np.geomspace(6, 110, 500):
        points = CAMERA + direction * t
        gap = points[..., 1] - height_at(height, points)
        met = (gap <= 0) & (reach > 999)
        reach[met] = t - (t * 0.0058) * (-gap / np.maximum(last - gap, 1e-6))[met]
        last = gap
    return cv2.resize(reach.astype(np.float32), (WIDE, TALL), interpolation=cv2.INTER_LINEAR)


def seen(height, x, z):
    points = np.stack([x, height_at(height, np.stack([x, x, z], -1)), z], -1)
    way = CAMERA - points
    shown = np.ones(x.shape)
    for share in np.linspace(0.01, 0.75, 220):
        between = points + way * share
        shown = np.minimum(shown, (between[..., 1] - height_at(height, between) + 0.25) / 0.25)
    slope = np.stack(np.gradient(height, CELL), -1)
    steep = [height_at(ndimage.gaussian_filter(slope[..., k], 1), points) for k in (0, 1)]
    normal = np.stack([-steep[1], np.ones(x.shape), -steep[0]], -1)
    toward = (normal * way).sum(-1) / np.linalg.norm(normal, axis=-1) / np.linalg.norm(way, axis=-1)
    return points, np.clip(shown, 0, 1), np.clip((toward - 0.12) / 0.2, 0, 1)


def emptied(picture, hidden):
    small = cv2.resize(picture, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    hole = cv2.resize(hidden.astype(np.uint8), small.shape[1::-1], interpolation=cv2.INTER_AREA) > 0
    whole = cv2.resize(fill(small, hole), (WIDE, TALL), interpolation=cv2.INTER_CUBIC)
    picture = np.where(hidden[..., None], whole, picture)
    known = 255 * np.exp(-cv2.distanceTransform(hidden.astype(np.uint8), cv2.DIST_L2, 5) / 45)
    return np.dstack([picture, known]).round().clip(0, 255).astype(np.uint8)
