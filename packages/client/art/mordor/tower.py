import cv2
import numpy as np
from canvas import CAMERA, LEFT, TALL, TOP, WIDE, blur, rays
from crags import lines

FOOT = 1294.0, 100.0
HALO = 1292.0, 14.0
OUTLINE = [
    [1210, 104], [1222, 84], [1262, 66], [1276, 40], [1279, 4], [1309, 4], [1312, 42], [1328, 68], [1360, 84],
    [1372, 104],
]


def matte():
    x, y = np.meshgrid(np.arange(WIDE) - LEFT, np.arange(TALL) - TOP)
    solid = np.zeros((TALL, WIDE), np.uint8)
    cv2.fillPoly(solid, [np.array(OUTLINE) + [LEFT, TOP]], 1)
    halo = np.hypot((x - HALO[0]) / 58, (y - HALO[1]) / 36)
    soft = np.clip(1.5 - 1.5 * halo, 0, 1)
    return np.maximum(blur(solid.astype(np.float32), 5), soft * soft * (3 - 2 * soft))


def tower(picture, sight):
    alpha = matte()
    rows, columns = np.nonzero(alpha > 0.004)
    area = np.s_[rows.min() : rows.max() + 1, columns.min() : columns.max() + 1]
    x, y = np.meshgrid(np.arange(columns.min(), columns.max() + 1), np.arange(rows.min(), rows.max() + 1))
    foot = round(FOOT[0] + LEFT), round(FOOT[1] + TOP)
    pivot = CAMERA + rays(*np.array(foot)) * sight[foot[::-1]] * 0.985
    level = (CAMERA - pivot) * [1, 0, 1] / np.linalg.norm((CAMERA - pivot) * [1, 0, 1])
    reach = np.minimum(((pivot - CAMERA) @ level) / (rays(x, y) @ level), sight[area] * 0.995)
    looks = np.dstack([picture[area], alpha[area] * 255]).round().clip(0, 255).astype(np.uint8)
    rows, columns = lines(looks.shape[0], 12), lines(looks.shape[1], 12)
    reach = reach[np.ix_(rows, columns)]
    return {"area": area, "rows": rows, "columns": columns, "reach": reach, "order": reach, "pivot": pivot, "size": (3.0, 6.0), "picture": looks}
