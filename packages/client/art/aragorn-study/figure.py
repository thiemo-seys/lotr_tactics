import math

import numpy as np
from sculpt import (
    Box,
    Cone,
    Cut,
    Ellipsoid,
    Keep,
    Moved,
    Noise,
    Offset,
    Shell,
    Slab,
    Sphere,
    Squash,
    Torus,
    Union,
    Warp,
    rotation,
    unit,
    vec,
)

J = {
    'head': vec(0, 0.0, 1.732),
    'neck': vec(0, 0.03, 1.522),
    'shoulder_r': vec(-0.185, 0.02, 1.475),
    'shoulder_l': vec(0.185, 0.02, 1.475),
    'elbow_r': vec(-0.3975, -0.0154, 1.6757),
    'elbow_l': vec(0.33, 0.07, 1.215),
    'grip_r': vec(-0.50, -0.09, 1.99),
    'grip_l': vec(0.42, -0.16, 0.99),
    'hip_r': vec(-0.09, 0.012, 0.93),
    'hip_l': vec(0.09, 0.0, 0.93),
    'knee_r': vec(-0.125, 0.035, 0.51),
    'knee_l': vec(0.125, -0.065, 0.51),
    'ankle_r': vec(-0.16, 0.09, 0.085),
    'ankle_l': vec(0.16, -0.10, 0.085),
}
SWORD = unit((-0.08, -0.16, 1.0))
POLE = vec(0.42, -0.16, 0.0)
YAW = {'r': -14.0, 'l': 8.0}
GRIP_RADIUS = 0.0155

NOISE = Noise(7)

FINGERS = [(0.0285, 0.0094), (0.0095, 0.0097), (-0.0095, 0.0091), (-0.0272, 0.0081)]
CURL = [(0.020, 0.030, 0.0), (0.031, -0.008, 0.0), (0.005, -0.0275, 0.0), (-0.0175, -0.021, 0.0)]
THUMB = [((-0.045, 0.012, 0.031), 0.0125), ((-0.016, -0.005, 0.042), 0.0113), ((0.006, -0.025, 0.037), 0.0102),
         ((0.021, -0.03, 0.027), 0.0092)]
WRIST = vec(-0.088, 0.027, -0.003)


def fist():
    parts = [
        Box((-0.028, 0.028, 0.0), (0.042, 0.0115, 0.037), round=0.009),
        Ellipsoid((-0.03, 0.013, 0.023), (0.028, 0.013, 0.018)),
        Ellipsoid((-0.035, 0.016, -0.027), (0.03, 0.011, 0.013)),
        Squash(Cone((-0.06, 0.027, -0.002), (-0.12, 0.027, -0.004), 0.026, 0.025), (-0.09, 0.027, 0), (1, 0.72, 1.1)),
    ]
    fingers = []
    for z, r in FINGERS:
        points = [vec(x, y, z) for x, y, _ in CURL]
        radii = [r * 1.04, r, r * 0.95, r * 0.88]
        bones = [Cone(a, b, ra, rb) for a, b, ra, rb in zip(points, points[1:], radii, radii[1:])]
        bones.append(Sphere(points[0], r + 0.0016))
        fingers.append(Union(bones, k=0.0025))
    thumb = [Cone(a, b, ra, rb) for (a, ra), (b, rb) in zip(THUMB, THUMB[1:])]
    nails = []
    for z, r in FINGERS:
        tip = vec(*CURL[3][:2], z)
        nails.append(Ellipsoid(tip + vec(-0.003, -0.0045, 0), (0.006, 0.0022, r * 0.72), rotation((0, 0, 1), 30)))
    palm = Union(parts, k=0.008)
    hand = Union([palm, Union(thumb, k=0.003)], k=0.007)
    hand = Union([hand] + fingers, k=0.0035)
    return Union([hand] + nails, k=0.0015)


def hand_frame(grip, axis, elbow, right):
    z = unit(axis)
    reach = np.asarray(grip) - np.asarray(elbow)
    x = unit(reach - np.dot(reach, z) * z)
    y = np.cross(z, x)
    m = np.stack([x, y, z], axis=1)
    if right:
        m = m @ np.diag([1.0, -1.0, 1.0])
    return m, np.asarray(grip, dtype=np.float64)


def wrist(side):
    m, t = hands()[side]
    return m @ WRIST + t


def hands():
    return {
        'r': hand_frame(J['grip_r'], SWORD, J['elbow_r'], True),
        'l': hand_frame(J['grip_l'], (0, 0, 1), J['elbow_l'], False),
    }


def limb(a, b, ra, rb):
    return Cone(a, b, ra, rb)


def arm(side):
    s, e, w = J[f'shoulder_{side}'], J[f'elbow_{side}'], wrist(side)
    return s, e, w


def torso():
    neck = J['neck']
    parts = [
        Ellipsoid((0, 0.012, 1.34), (0.155, 0.108, 0.165)),
        Ellipsoid((0, -0.02, 1.378), (0.162, 0.088, 0.096)),
        Ellipsoid((0, 0.036, 1.35), (0.172, 0.084, 0.14)),
        Ellipsoid((0, 0.0, 1.13), (0.128, 0.095, 0.13)),
        Ellipsoid((0, 0.012, 0.975), (0.158, 0.108, 0.1)),
    ]
    for side, sx in (('r', -1), ('l', 1)):
        sh = J[f'shoulder_{side}']
        parts.append(Cone(neck + vec(0, 0.01, 0.0), sh + vec(-sx * 0.02, 0.008, 0.012), 0.05, 0.04))
        parts.append(Sphere(sh + vec(sx * 0.012, 0.0, -0.01), 0.062))
    return Union(parts, k=0.04)


def arms():
    parts = []
    for side in 'rl':
        s, e, w = arm(side)
        parts.append(Cone(s, e, 0.058, 0.045))
        parts.append(Cone(e, w, 0.046, 0.031))
    return Union(parts, k=0.02)


def legs():
    parts = []
    for side in 'rl':
        h, k, a = J[f'hip_{side}'], J[f'knee_{side}'], J[f'ankle_{side}']
        parts.append(Cone(h, k, 0.088, 0.058))
        parts.append(Cone(k, a, 0.056, 0.037))
        calf = k + (a - k) * 0.28 + vec(0, 0.024, 0)
        parts.append(Ellipsoid(calf, (0.045, 0.048, 0.085)))
    return Union(parts, k=0.03)


def wrinkles(scale, amp, stretch=(1, 1, 1)):
    s = np.asarray(stretch, np.float32)

    def amount(p):
        return amp * NOISE.fbm(p * s * scale, 3)

    return amount


def wedge(top, bottom, x0, half_top, half_bottom, front_y, reach=1.0):
    slope = (half_bottom - half_top) / (top - bottom)
    centre = vec(x0, front_y, (top + bottom) / 2)
    a = Slab(vec(x0 + half_top, 0, top), (1, 0, slope), reach, centre)
    b = Slab(vec(x0 - half_top, 0, top), (-1, 0, slope), reach, centre)
    c = Slab(vec(0, front_y, 0), (0, 1, 0), reach, centre)
    d = Slab(vec(0, 0, bottom), (0, 0, -1), reach, centre)
    e = Slab(vec(0, 0, top), (0, 0, 1), reach, centre)
    return Keep(a, [b, c, d, e])


def skirt_core():
    body = Union([
        Cone((0, 0.008, 1.08), (0, 0.012, 0.93), 0.152, 0.188),
        Cone((0, 0.012, 0.93), (0, 0.0, 0.28), 0.188, 0.305),
    ], k=0.045)
    return Squash(body, (0, 0.01, 0.7), (1.0, 0.8, 1.0))


def skirt_folds(p):
    x, y, z = p[..., 0], p[..., 1] - 0.01, p[..., 2]
    theta = np.arctan2(x, -y)
    depth = np.clip((1.0 - z) / 0.58, 0, 1)
    wave = np.sin(9 * theta + 2.4 * NOISE(p * vec(2, 2, 1.4).astype(np.float32)) + 0.8)
    wave = np.maximum(wave, -0.35) - 0.2
    return -(0.002 + 0.016 * depth) * wave + 0.0025 * NOISE.fbm(p * 22, 2)


def coat():
    upper = Union([Offset(torso(), 0.026), Offset(arms(), 0.014)], k=0.025)
    upper = Warp(upper, wrinkles(16, 0.0035, (1.3, 1.3, 0.8)), 0.006)
    upper = Keep(upper, Slab(vec(0, 0, 1.0), (0, 0, -1), 2.0))
    upper = Cut(upper, [wedge(1.55, 1.09, 0.0, 0.065, 0.004, -0.03)], k=0.002)
    for side in 'rl':
        s, e, w = arm(side)
        along = unit(w - e)
        upper = Cut(upper, [Slab(e + along * 0.065, -along, 0.4)])
    skirt = Warp(skirt_core(), skirt_folds, 0.022)
    skirt = Shell(skirt, 0.0035)
    skirt = Keep(skirt, [Slab(vec(0, 0, 0.42), (0, 0, -1), 2.0), Slab(vec(0, 0, 1.06), (0, 0, 1), 2.0)])
    skirt = Cut(skirt, [wedge(1.05, 0.3, 0.0, 0.012, 0.115, -0.02)], k=0.002)
    collar = Shell(Cone(J['neck'] + vec(0, 0.008, -0.04), J['neck'] + vec(0, 0.022, 0.07), 0.088, 0.078), 0.0045)
    collar = Keep(collar, [Slab(J['neck'] + vec(0, 0, 0.065), (0, -0.3, 1), 0.3)])
    collar = Cut(collar, [wedge(1.62, 1.46, 0.0, 0.042, 0.03, -0.035)], k=0.003)
    return Union([upper, skirt, collar], k=0.01)


def jerkin():
    body = Warp(Offset(torso(), 0.009), wrinkles(20, 0.0015), 0.003)
    return Keep(body, [Slab(vec(0, 0, 0.96), (0, 0, -1), 2.0), Slab(vec(0, 0, 1.56), (0, 0, 1), 2.0)])


def lacing():
    rows = []
    for k in range(6):
        z = 1.44 - k * 0.055
        half = 0.004 + 0.048 * (z - 1.09) / 0.46
        y = front_of_jerkin(z)
        rows.append(Cone(vec(-half, y, z), vec(half, y, z - 0.04), 0.0024))
        rows.append(Cone(vec(half, y, z), vec(-half, y, z - 0.04), 0.0024))
    return Union(rows, k=0.001)


def front_of_jerkin(z):
    rib = 0.012 - 0.105 * math.sqrt(max(0.0, 1 - ((z - 1.34) / 0.165) ** 2))
    chest = -0.02 - 0.084 * math.sqrt(max(0.0, 1 - ((z - 1.378) / 0.094) ** 2))
    belly = 0.0 - 0.095 * math.sqrt(max(0.0, 1 - ((z - 1.13) / 0.13) ** 2))
    return min(rib, chest, belly) - 0.015


def belt():
    band = Offset(Ellipsoid((0, 0.004, 1.06), (0.128, 0.097, 0.11)), 0.031)
    band = Keep(band, [Slab(vec(0, 0, 1.03), (0, 0, -1), 2.0), Slab(vec(0, 0, 1.094), (0, 0, 1), 2.0)])
    return Warp(band, wrinkles(40, 0.0008), 0.002)


def buckle():
    frame = Box((0, -0.131, 1.062), (0.031, 0.006, 0.036), round=0.004)
    hole = Box((0.004, -0.131, 1.062), (0.019, 0.02, 0.026), round=0.003)
    tongue = Box((-0.004, -0.138, 1.062), (0.019, 0.0025, 0.0035), round=0.001)
    return Union([Cut(frame, [hole], k=0.001), tongue], k=0.001)


def sword_belt():
    tilt_top = Slab(vec(0, 0, 1.0), (0.17, 0, 1), 2.0)
    tilt_low = Slab(vec(0, 0, 0.958), (-0.17, 0, -1), 2.0)
    band = Offset(skirt_core(), 0.011)
    return Keep(Warp(band, wrinkles(40, 0.0008), 0.002), [tilt_top, tilt_low])


SCABBARD_TOP, SCABBARD_TIP = vec(0.178, 0.07, 0.955), vec(0.205, 0.44, 0.2)


def scabbard_frame():
    along = unit(SCABBARD_TIP - SCABBARD_TOP)
    across = unit(np.cross(along, (0, 0, 1)))
    return np.stack([across, np.cross(along, across), along], axis=1), float(np.linalg.norm(SCABBARD_TIP - SCABBARD_TOP))


def scabbard():
    turn, size = scabbard_frame()
    body = Squash(Cone((0, 0, 0), (0, 0, size), 0.026, 0.018), (0, 0, 0), (0.55, 1.0, 1.0))
    return Moved(Warp(body, wrinkles(60, 0.0006), 0.002), turn, SCABBARD_TOP)


def scabbard_fittings():
    turn, size = scabbard_frame()
    locket = Cone((0, 0, -0.005), (0, 0, 0.07), 0.03, 0.029)
    chape = Cone((0, 0, size - 0.12), (0, 0, size + 0.012), 0.0215, 0.012)
    band = Cone((0, 0, 0.25), (0, 0, 0.27), 0.0275, 0.0275)
    flat = Squash(Union([locket, chape, band], k=0.002), (0, 0, 0), (0.6, 1.0, 1.0))
    return Moved(flat, turn, SCABBARD_TOP)


def pouch():
    body = Box((-0.17, -0.098, 0.93), (0.042, 0.022, 0.05), rotation((0, 0, 1), -38), round=0.014)
    flap = Box((-0.171, -0.107, 0.962), (0.044, 0.016, 0.022), rotation((0, 0, 1), -38) @ rotation((1, 0, 0), 12),
               round=0.008)
    return Warp(Union([body, flap], k=0.004), wrinkles(45, 0.0012), 0.003)


def trousers():
    thighs = Union([Cone(J[f'hip_{s}'], J[f'knee_{s}'], 0.088, 0.058) for s in 'rl'], k=0.03)
    return Warp(Offset(thighs, 0.008), wrinkles(22, 0.003, (1.4, 1.4, 0.7)), 0.005)


def foot_dir(side):
    return rotation((0, 0, 1), YAW[side]) @ vec(0, -1, 0)


def boot(side):
    k, a = J[f'knee_{side}'], J[f'ankle_{side}']
    f = foot_dir(side)
    across = np.cross(f, (0, 0, 1))
    turn = np.stack([f, across, vec(0, 0, 1)], axis=1)
    top = a + (k - a) * 0.86
    shaft = Cone(a, top, 0.05, 0.064)
    shaft = Union([shaft, Ellipsoid(k + (a - k) * 0.28 + vec(0, 0.024, 0), (0.056, 0.059, 0.09))], k=0.02)
    shaft = Keep(shaft, Slab(top, unit(top - a), 1.0))
    foot = Box(a + f * 0.06 + vec(0, 0, -0.042), (0.105, 0.047, 0.042), turn, round=0.03)
    toe = Ellipsoid(a + f * 0.15 + vec(0, 0, -0.056), (0.068, 0.047, 0.03), turn)
    instep = Ellipsoid(a + f * 0.06 + vec(0, 0, -0.02), (0.07, 0.044, 0.04), turn)
    body = Union([shaft, foot, toe, instep], k=0.03)
    creases = Warp(body, ankle_creases(a), 0.004)
    cuff = Torus(top - unit(top - a) * 0.012, unit(top - a), 0.071, 0.014, squash=(1.0, 0.92))
    return Union([creases, cuff], k=0.006)


def ankle_creases(a):
    def amount(p):
        dz = p[..., 2] - (a[2] + 0.07)
        band = np.exp(-(dz / 0.06) ** 2)
        return -0.0035 * band * np.sin(dz * 160 + 3 * NOISE(p * 30)) + 0.0012 * NOISE.fbm(p * 40, 2)

    return amount


def sole(side):
    a = J[f'ankle_{side}']
    f = foot_dir(side)
    across = np.cross(f, (0, 0, 1))
    turn = np.stack([f, across, vec(0, 0, 1)], axis=1)
    plate = Box(a + f * 0.065 + vec(0, 0, -a[2] + 0.009), (0.135, 0.052, 0.009), turn, round=0.006)
    heel = Box(a + f * -0.025 + vec(0, 0, -a[2] + 0.022), (0.045, 0.047, 0.02), turn, round=0.005)
    return Union([plate, heel], k=0.004)


def straps(side):
    k, a = J[f'knee_{side}'], J[f'ankle_{side}']
    axis = unit(k - a)
    rings = []
    for t, r in ((0.22, 0.059), (0.5, 0.066)):
        c = a + (k - a) * t
        rings.append(Torus(c, axis, r, 0.0045, squash=(1.0, 0.95)))
    return Union(rings)


def strap_buckles(side):
    k, a = J[f'knee_{side}'], J[f'ankle_{side}']
    out = rotation((0, 0, 1), YAW[side]) @ vec(-1.0 if side == 'r' else 1.0, 0, 0)
    parts = []
    for t, r in ((0.22, 0.059), (0.5, 0.066)):
        c = a + (k - a) * t + out * (r + 0.004)
        turn = np.stack([unit(np.cross(out, (0, 0, 1))), out, vec(0, 0, 1)], axis=1)
        parts.append(Cut(Box(c, (0.012, 0.004, 0.011), turn, round=0.002),
                         [Box(c, (0.007, 0.01, 0.006), turn, round=0.001)]))
    return Union(parts)


def bracer(side):
    s, e, w = arm(side)
    along = unit(w - e)
    a, b = e + along * 0.055, w - along * 0.006
    body = Cone(a, b, 0.058, 0.045)
    body = Keep(body, [Slab(a, -along, 0.4), Slab(b, along, 0.4)])
    lips = Union([Torus(a + along * 0.005, along, 0.057, 0.0048), Torus(b - along * 0.005, along, 0.044, 0.0042)])
    return Warp(Union([body, lips], k=0.003), wrinkles(70, 0.0007), 0.002)


def bracer_laces(side):
    s, e, w = arm(side)
    along = unit(w - e)
    out = unit(np.cross(along, (0, 0, 1))) * (1 if side == 'r' else -1)
    a, b = e + along * 0.075, w - along * 0.03
    crosses = []
    n = 5
    for i in range(n):
        p0 = a + (b - a) * (i / n)
        p1 = a + (b - a) * ((i + 1) / n)
        r0 = 0.0575 - 0.012 * (i / n)
        r1 = 0.0575 - 0.012 * ((i + 1) / n)
        crosses.append(Cone(p0 + out * r0 + np.cross(along, out) * 0.012, p1 + out * r1 - np.cross(along, out) * 0.012,
                            0.0018))
        crosses.append(Cone(p0 + out * r0 - np.cross(along, out) * 0.012, p1 + out * r1 + np.cross(along, out) * 0.012,
                            0.0018))
    return Union(crosses)


def components():
    parts = [
        ('coat', coat()),
        ('jerkin', jerkin()),
        ('lacing', lacing()),
        ('belt', belt()),
        ('buckle', buckle()),
        ('sword-belt', sword_belt()),
        ('scabbard', scabbard()),
        ('fittings', scabbard_fittings()),
        ('pouch', pouch()),
        ('trousers', trousers()),
    ]
    for side in 'rl':
        parts += [
            (f'boot-{side}', boot(side)),
            (f'sole-{side}', sole(side)),
            (f'straps-{side}', straps(side)),
            (f'strap-buckles-{side}', strap_buckles(side)),
            (f'bracer-{side}', bracer(side)),
            (f'bracer-laces-{side}', bracer_laces(side)),
        ]
    return parts


def material_of(name):
    for prefix in ('boot', 'sole', 'straps', 'strap-buckles', 'bracer-laces', 'bracer'):
        if name.startswith(prefix):
            return prefix
    return name
