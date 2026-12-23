import numpy as np
from canvas import CAMERA, FLOOR, LEFT, TALL, TOP, WIDE, rays


def ray(x, y):
    return rays(np.array(x + LEFT), np.array(y + TOP))


def box(x0, y0, x1, y1):
    mask = np.zeros((TALL, WIDE), bool)
    mask[TOP + y0 : TOP + y1, LEFT + x0 : LEFT + x1] = True
    return mask


def on_floor(x, y):
    direction = ray(x, y)
    return CAMERA + direction * (FLOOR - CAMERA[1]) / direction[1]


def between(a, b):
    along = b - a
    normal = np.array([-along[2], 0, along[0]])
    return normal / np.linalg.norm(normal)


def with_level_bar(foot, a, b):
    best = None
    for angle in np.radians(np.arange(-80, 81, 0.5)):
        normal = np.array([-np.sin(angle), 0, np.cos(angle)])
        heights = []
        for end in (a, b):
            direction = ray(*end)
            heights.append(CAMERA[1] + direction[1] * (((foot - CAMERA) @ normal) / (direction @ normal)))
        tilt = abs(heights[0] - heights[1])
        if best is None or tilt < best[0]:
            best = (tilt, normal)
    return best[1]


def standing(area, a, b):
    foot = on_floor(*a)
    return box(*area), foot, between(foot, on_floor(*b)), 0.0


LEFT_POLE = on_floor(155, 492)
LEFT_NORMAL = with_level_bar(LEFT_POLE, (170, 228), (250, 212))
RIGHT_POLES = on_floor(1243, 503), on_floor(1355, 524)
RIGHT_MIDDLE = (RIGHT_POLES[0] + RIGHT_POLES[1]) / 2

PIECES = [
    (box(120, 140, 262, 430), LEFT_POLE, LEFT_NORMAL, 1.0),
    (box(140, 400, 172, 520), LEFT_POLE, LEFT_NORMAL, 1.0),
    (box(60, 320, 165, 500), LEFT_POLE, between(on_floor(95, 470), LEFT_POLE), 0.0),
    standing((165, 425, 300, 545), (165, 498), (283, 527)),
    standing((240, 225, 320, 310), (258, 302), (302, 290)),
    standing((1290, 205, 1350, 256), (1300, 250), (1340, 270)),
    standing((1364, 360, 1445, 424), (1375, 427), (1412, 442)),
    (box(1361, 400, 1480, 540), RIGHT_POLES[1], between(RIGHT_POLES[1], on_floor(1450, 472)), 0.0),
    (box(1215, 240, 1361, 545), RIGHT_MIDDLE, between(*RIGHT_POLES), 1.0),
]
SIDES = [np.s_[TOP + 132 : TOP + 553, LEFT + 52 : LEFT + 328], np.s_[TOP + 197 : TOP + 553, LEFT + 1207 : LEFT + 1488]]
BANNERS = box(188, 215, 246, 425) | box(1270, 300, 1332, 490)
FENCES = [
    [(155, 492), (165, 498), (283, 527)], [(258, 302), (302, 290)], [(1300, 250), (1340, 270)],
    [(1375, 427), (1412, 442)], [(1243, 503), (1355, 524), (1450, 472)],
]
FEET = np.concatenate(
    [on_floor(*a) + (on_floor(*b) - on_floor(*a)) * np.linspace(0, 1, 9)[:, None] for posts in FENCES for a, b in zip(posts, posts[1:])]
)
