import figure
import numpy as np
from sculpt import Cone, Cut, Ellipsoid, Keep, Noise, Offset, Shell, Slab, Squash, Torus, Union, Warp, unit, vec

NOISE = Noise(13)
AXIS = vec(0, 0.06, 0.0)
FOLDS = 15.0
EDGE = (vec(0, -0.015, 1.5), (-0.22, -1.0, -0.18))
HEM = 0.3


def theta(p):
    return np.arctan2(p[..., 0] - AXIS[0], p[..., 1] - AXIS[1])


def folds(p):
    depth = np.clip((1.36 - p[..., 2]) / 1.0, 0, 1) ** 0.8
    phase = 2.2 * NOISE(p * vec(1.6, 1.6, 0.7).astype(np.float32))
    wave = np.sin(FOLDS * theta(p) + phase + 0.5)
    wave = np.maximum(wave, -0.4) - 0.1
    ripple = np.sin(2.1 * FOLDS * theta(p) + 1.7 * phase + 2.0)
    return -(0.003 + 0.036 * depth) * wave - 0.008 * depth * ripple + 0.0025 * NOISE.fbm(p * 16, 2)


def fold_slope(p):
    depth = np.clip((1.36 - p[..., 2]) / 1.0, 0, 1) ** 0.8
    radius = np.maximum(np.hypot(p[..., 0] - AXIS[0], p[..., 1] - AXIS[1]), 0.08)
    phase = 2.2 * NOISE(p * vec(1.6, 1.6, 0.7).astype(np.float32))
    turn = FOLDS * theta(p) + phase + 0.5
    wave = np.where(np.sin(turn) > -0.4, FOLDS * np.cos(turn), 0.0)
    ripple = 2.1 * FOLDS * np.cos(2.1 * FOLDS * theta(p) + 1.7 * phase + 2.0)
    return (((0.003 + 0.036 * depth) * wave + 0.008 * depth * ripple) / radius) ** 2


def hem(p):
    phase = 2.2 * NOISE(p * vec(1.6, 1.6, 0.7).astype(np.float32))
    return 0.03 * np.sin(FOLDS * theta(p) + phase + 0.5) + 0.016 * NOISE(p * 6)


def core():
    cap = Keep(Offset(figure.torso(), 0.034), Slab(vec(0, 0, 1.3), (0, 0, -1), 2.0))
    drape = Union([
        Cone((0, 0.07, 1.38), (0, 0.07, 0.95), 0.17, 0.25),
        Cone((0, 0.07, 0.95), (0, 0.06, 0.2), 0.25, 0.33),
    ], k=0.06)
    drape = Squash(drape, (0, 0.07, 0.8), (1.0, 0.7, 1.0))
    tent = Offset(figure.scabbard(), 0.035)
    return Union([cap, drape, tent], k=0.07)


def draped():
    return Warp(core(), folds, 0.06, slope=fold_slope)


def right_arm():
    s, e, w = figure.arm('r')
    return Union([Cone(s, e, 0.075), Cone(e, w, 0.06)], k=0.01)


def neck_hole():
    neck = figure.J['neck']
    return Cone(neck + vec(0, 0.005, -0.09), neck + vec(0, 0.02, 0.25), 0.088, 0.1)


def cloak(thickness=0.0042):
    sheet = Shell(draped(), thickness)
    bottom = Warp(Slab(vec(0, 0, HEM), (0, 0, -1), 2.0), hem, 0.05)
    sheet = Keep(sheet, [Slab(EDGE[0], unit(EDGE[1]), 2.0), bottom])
    return Cut(sheet, [right_arm(), neck_hole()], k=0.004)


def cowl():
    neck = figure.J['neck']
    ring = Torus(neck + vec(0, 0.03, -0.052), unit((0, -0.3, 1)), 0.118, 0.034, squash=(1.0, 0.75))
    ring = Warp(ring, lambda p: 0.007 * np.sin(13 * theta(p) + 3 * NOISE(p * 9)) + 0.002 * NOISE.fbm(p * 30, 2),
                0.012)
    front = Slab(neck + vec(0, -0.03, 0), (0, -1, 0.2), 0.5)
    return Keep(ring, [front], k=0.01)


def flap():
    outer = Warp(Offset(draped(), 0.028), lambda p: 0.007 * NOISE.fbm(p * 11, 3), 0.012)
    neck = figure.J['neck']
    region = Ellipsoid(neck + vec(0, 0.14, -0.18), (0.15, 0.3, 0.22))
    left = Slab(neck + vec(0, 0, -0.39), unit((0.75, 0, -1)), 1.0)
    right = Slab(neck + vec(0, 0, -0.39), unit((-0.75, 0, -1)), 1.0)
    top = Slab(neck + vec(0, 0, -0.03), (0, 0, 1), 1.0)
    bag = Keep(outer, [region, left, right, top], k=0.03)
    return Cut(bag, [Offset(draped(), 0.006)], k=0.006)


def hood():
    return Cut(Union([cowl(), flap()], k=0.016), [right_arm()], k=0.004)
