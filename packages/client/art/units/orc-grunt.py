import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import HEX_SPACING, Body, Keys, arc, fit, sole_lift, sweep_dir
from kit import (
    BOOTS,
    CLOTH,
    LEATHER,
    WOOD,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Clip, Rig, hold, joint

SKIN = 0x75705F
IRON = 0x5D6166
EDGE = 0x8E9296
JERKIN = 0x3E342C
BONE = 0xD5CAA8
GLARE = 0xB49A4C
RED = 0x9A2A1E
PUPIL = 0x1E1612

M = {}

SCALE = 0.92


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        jerkin=material('jerkin', JERKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        edge=material('edge', EDGE, roughness=0.45, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        bone=material('bone', BONE, roughness=0.7),
        eyes=material('eyes', GLARE, roughness=0.6),
        paint=material('paint', RED, roughness=0.8),
        pupils=material('pupils', PUPIL, roughness=0.6),
        trim=trim_material(),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


PIVOT = V(0, 0.03, 0.46)
LEAN = 14
MID = V(0, 0.04, 0.6)
CURL = 24
CURL_SPAN = 0.22


def hunched(p):
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


def shrink(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = SCALE * v.co


def bend(root, end, upper, lower, pole):
    root, end, pole = Vector(root), Vector(end), Vector(pole)
    axis = end - root
    reach = min(axis.length, upper + lower - 1e-3)
    axis.normalize()
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    out = math.sqrt(max(upper * upper - along * along, 0.0))
    side = pole - root
    side = (side - side.dot(axis) * axis).normalized()
    return root + along * axis + out * side


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.1, 0.06, 0.47), V(-0.225, 0.0, 0.27), V(-0.19, 0.1, 0.1), -24
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.1, 0.0, 0.47), V(0.225, -0.11, 0.28), V(0.18, -0.07, 0.1), 16

BOOT_RINGS = [
    (0.0, [(0.085, -0.02), (0.072, 0.085), (0.056, -0.16)]),
    (0.06, [(0.085, -0.01), (0.074, 0.08), (0.048, -0.12)]),
    (0.15, [(0.072, 0.0), (0.064, 0.07), (0.054, -0.05)]),
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(6)))
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.088), (1.1, 0.07)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, [(-0.1, 0.062), (1.3, 0.055)], M['skin'])
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.14, 0.03))


TORSO = [
    (0.36, 0.165, 0.13, 0.03),
    (0.45, 0.185, 0.145, 0.03),
    (0.53, 0.19, 0.15, 0.03),
    (0.68, 0.245, 0.175, 0.03),
    (0.84, 0.25, 0.17, 0.05),
    (0.94, 0.14, 0.125, 0.01),
]
TORSO_BANDS = [0, 1, 2, 2, 2]
INSIDE_BELT = (0.49, 0.172, 0.134, 0.03)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    mats = [M['cloth'], M['leather'], M['jerkin'], M['skin']]

    def inside(c):
        return V(0, 0.03, min(max(c.z, 0.4), 0.9))

    with bone('hips'):
        verts, faces, bands = loft(rings[:3])
        part('breeches', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[3:])
        face_mats = [2] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))
        face_mats.append(3)
        part('jerkin', verts, faces, mats, face_mats, inside=inside)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def cowl():
    collar_z = [0.95, 0.99, 1.01, 0.99, 0.95, 0.9, 0.88, 0.9]
    collar = ellipse(0, 0.0, 0, 0.16, 0.15, 8, 0, collar_z)
    dome = ellipse(0, 0.02, 0, 0.27, 0.205, 8, 0, [z - 0.06 for z in collar_z])
    shoulder_z = [0.84, 0.82, 0.8, 0.82, 0.84, 0.83, 0.82, 0.83]
    shoulder = ellipse(0, 0.03, 0, 0.3, 0.22, 8, 0, shoulder_z)
    hem_drop = [0.05, 0.09, 0.11, 0.09, 0.05, 0.06, 0.08, 0.06]
    hem = ellipse(0, 0.03, 0, 0.295, 0.225, 8, 0, [z - d for z, d in zip(shoulder_z, hem_drop)])
    verts, faces, _ = loft([hem, shoulder, dome, collar])
    drops = [0.08, 0.12, 0.09, 0.13, 0.08, 0.1, 0.12, 0.09]
    for i in range(8):
        a, b = hem[i], hem[(i + 1) % 8]
        mid = (a + b) / 2
        out = V(mid.x, mid.y - 0.03, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drops[i]))
        faces.append((i, (i + 1) % 8, len(verts) - 1))
    part('cowl', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 0.82) - 0.1))


HEAD = V(0, -0.29, 0.865)
HEAD_SCALE = 1.12

SKULL = [
    (0.0, (0.132, -0.03), (0.08, 0.055), 0.07, (0.116, -0.158), -0.2),
    (0.075, (0.15, -0.005), (0.105, 0.09), 0.115, (0.128, -0.15), -0.182),
    (0.165, (0.142, 0.005), (0.11, 0.105), 0.135, (0.118, -0.115), -0.152),
    (0.245, (0.118, 0.015), (0.092, 0.105), 0.13, (0.088, -0.08), -0.1),
]
CROWN = (0, 0.02, 0.36)


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


NECK = V(0, 0.065, 0.01)


def head():
    with bone('head'):
        features()
        cap()
    joint('neck', HEAD + NECK)
    joint('crown', h(*CROWN))


def features():
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, _ = loft(rings)
    apex = len(verts)
    verts.append(h(0, 0.03, 0.3))
    last = 3 * 8
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    faces.append(tuple(range(8)))
    part('skull', verts, faces, M['skin'], inside=h(0, -0.03, 0.14))

    def front(band):
        tris = []
        for i in (4, 5, 6, 7):
            a, b = rings[band][i], rings[band][(i + 1) % 8]
            c, d = rings[band + 1][(i + 1) % 8], rings[band + 1][i]
            tris += [(a, b, c), (a, c, d)]
        return tris

    face, jaw = front(1), front(0)

    def on(tris, x, z, lift):
        p = h(x, 0, z)
        return V(p.x, on_surface(tris, p.x, p.z) - lift, p.z)

    for s in (-1, 1):
        corners = [on(face, x, z, 0.006) for x, z in ((s * 0.03, 0.127), (s * 0.1, 0.152), (s * 0.07, 0.114))]
        part(f'eye-{s}', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    verts = [h(0, -0.156, 0.138), h(0, -0.218, 0.095), h(0.046, -0.165, 0.086), h(-0.046, -0.165, 0.086),
             h(0, -0.178, 0.076)]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['skin'], inside=h(0, -0.14, 0.1))

    outline = [(0.096, 0.042), (0.04, 0.066), (-0.04, 0.066), (-0.096, 0.042), (-0.04, 0.05), (0.04, 0.05)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['pupils'], outward=V(0, -1, 0))

    for s in (-1, 1):
        x = s * 0.085
        base = on(jaw, x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        verts = [h(x - 0.026, y + 0.008, 0.018), h(x + 0.026, y + 0.008, 0.018), h(x, y + 0.038, 0.014),
                 h(x + s * 0.03, y - 0.045, 0.15)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, y + 0.01, 0.05))

    for s in (-1, 1):
        verts = [h(s * 0.128, -0.035, 0.1), h(s * 0.122, 0.07, 0.12), h(s * 0.125, 0.02, 0.2),
                 h(s * 0.3, 0.12, 0.25)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.15))


def cap():
    rim = ellipse(0, 0.0, 0, 0.152, 0.16, 8, 22.5)
    rim = [h(p.x, p.y, 0.205 + 0.05 * max(p.y, 0) / 0.16) for p in rim]
    middle = [h(p.x, p.y + 0.01, 0.285) for p in ellipse(0, 0, 0, 0.125, 0.13, 8, 22.5)]
    verts, faces, _ = loft([rim, middle])
    verts.append(h(*CROWN))
    faces += [(8 + i, 8 + (i + 1) % 8, 16) for i in range(8)]
    part('cap', verts, faces, M['iron'], inside=h(0, 0.0, 0.22))
    top, foot = h(0, -0.168, 0.215), h(0, -0.21, 0.1)
    down = (foot - top).normalized()
    box('nose-guard', top.lerp(foot, 0.5), [down, V(1, 0, 0), down.cross(V(1, 0, 0))],
        (0.5 * (foot - top).length, 0.022, 0.009), M['iron'], 0.6)


FLAP_TOP = V(0, -0.142, 0.47)
FLAP_KNEE, FLAP_OUT = 0.34, 0.03
EYE_AT = V(0, 0, 0.39)


def flaps():
    columns = (-0.12, 0.0, 0.12)
    hems = {'front': (0.18, 0.2, 0.17), 'back': (0.22, 0.19, 0.23)}
    with bone('hips'):
        for name, sign, top_y, top_z in (('front', -1, FLAP_TOP.y, FLAP_TOP.z), ('back', 1, 0.19, 0.52)):
            top = [V(x, top_y, top_z) for x in columns]
            mid = [V(0.95 * x, top_y + sign * FLAP_OUT, FLAP_KNEE) for x in columns]
            bottom = [V(0.86 * x, top_y + sign * FLAP_OUT, z) for x, z in zip(columns, hems[name])]
            verts, faces, _ = loft([top, mid, bottom], closed=False)
            part(f'tabard-{name}', verts, faces, M['team'], outward=V(0, sign, 0))

        def on_flap(x, z, lift):
            return V(x, FLAP_TOP.y - FLAP_OUT * (FLAP_TOP.z - z) / (FLAP_TOP.z - FLAP_KNEE) - lift, z)

        verts = [on_flap(x, EYE_AT.z + z, 0.004) for x, z in ((-0.06, 0), (0, 0.032), (0.06, 0), (0, -0.032))]
        part('red-eye', verts, [(0, 1, 2, 3)], M['paint'], outward=V(0, -1, 0))
        verts = [on_flap(x, EYE_AT.z + z, 0.007) for x, z in ((0, 0.026), (0.009, 0), (0, -0.026), (-0.009, 0))]
        part('red-eye-pupil', verts, [(0, 1, 2, 3)], M['pupils'], outward=V(0, -1, 0))
        out = V(0, -1, -0.17).normalized()
        up = V(0, -0.17, 1).normalized()
        box('buckle', V(0, -0.15, 0.478), [out, V(1, 0, 0), up], (0.014, 0.034, 0.028), M['trim'], 0.75)


R_FIST = V(-0.38, -0.26, 0.66)
HAFT = V(-0.1, -0.25, 1.0).normalized()
BLADE_OUT = V(-0.9, -0.44, 0).normalized()
HAFT_LENGTH = 0.52
BLADE = [
    ((0.0, 0.07), 0.016), ((0.13, 0.11), 0.004), ((0.15, 0.04), 0.004), ((0.12, 0.0), 0.004),
    ((0.14, -0.06), 0.004), ((0.0, -0.04), 0.016),
]


def axe_parts():
    grip = R_FIST
    along = HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)
    tube('haft', grip - 0.12 * along, grip + HAFT_LENGTH * along, [(0, 0.024), (1, 0.022)], M['wood'], n=5)
    tube('band', grip + 0.3 * along, grip + 0.36 * along, [(0, 0.028), (1, 0.028)], M['trim'], n=5)
    eye = grip + (HAFT_LENGTH - 0.08) * along

    def at(u, v, w):
        return eye + u * out + v * along + w * across

    verts = [at(u, v, s * t) for (u, v), t in BLADE for s in (1, -1)]
    n = len(BLADE)
    front = tuple(2 * k for k in range(n))
    back = tuple(2 * k + 1 for k in range(n))
    walls = [(2 * k, 2 * ((k + 1) % n), 2 * ((k + 1) % n) + 1, 2 * k + 1) for k in range(n)]
    faces = wind(verts, [front], outward=across) + wind(verts, [back], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.06 * out)
    mats = [0, 0] + [1 if 0 < k < n - 2 else 0 for k in range(n)]
    part('axe-head', verts, faces, [M['iron'], M['edge']], mats)
    cone('spike', eye - 0.01 * out + 0.01 * along, eye - 0.09 * out + 0.03 * along, 0.024, M['iron'], n=4, back=None)
    return eye


def axe():
    with bone('hand_r'):
        eye = axe_parts()
    out = (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized()
    hold('r', R_FIST, eye, eye + 0.2 * out)


UPPER_ARM, FOREARM = 0.27, 0.28


def arm(side, shoulder, fist, pole, fist_up):
    reach = (fist - shoulder).normalized()
    wrist_at = fist - 0.05 * reach
    elbow = bend(shoulder, wrist_at, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.072), (1.08, 0.06)], M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.058), (0.4, 0.066), (1.0, 0.06)],
             [M['skin'], M['leather']], [0, 1])
    ahead = (fist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.048, 0.052, 0.052), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    left, right = hunched(V(0.225, 0.04, 0.79)), hunched(V(-0.225, 0.04, 0.79))
    arm('right', right, R_FIST, right + V(-0.2, 0.15, -0.3), HAFT)
    arm('left', left, V(0.3, -0.3, 0.46), left + V(0.25, 0.1, -0.1), V(0, -1, 0))


STRIDE_FRAMES = 24


def low_run(rig, *, bound=False):
    b = Body(rig)
    contact = (5 if bound else 6) / STRIDE_FRAMES

    def boot(s, phase):
        ankle = rig.joint('ankle_' + s)
        pitch = 0
        height = 0
        reach = HEX_SPACING * contact / 2
        if phase < contact:
            y = HEX_SPACING * phase - reach
        else:
            u = (phase - contact) / (1 - contact)
            y = reach * (1 - 2 * u * u * (3 - 2 * u))
            lift = math.sin(math.pi * u)
            pitch = lift * (34 * math.cos(math.pi * u) + 13)
            height = lift * (0.16 if bound else 0.135) + sole_lift(rig, s, pitch)
        return V(b.sign(s) * 0.136, y + 0.015, ankle.z + height), V(pitch, 0, 0)

    def pose(f):
        phase = (f + 2) / STRIDE_FRAMES
        stride_angle = math.tau * (phase - contact / 2)
        low = math.cos(2 * stride_angle)
        weight = math.cos(stride_angle)
        twist = math.sin(stride_angle)
        ch = {}
        for s, offset in [('l', 0), ('r', 0.5)]:
            ch[f'foot_{s}_at'], ch[f'foot_{s}'] = boot(s, (phase + offset) % 1)
            ch[f'knee_{s}'] = V(0.25 * b.sign(s), -1, 0)
        ch['hips_at'] = V(0.023 * weight, 0, -0.052 - (0.069 if bound else 0.028) * low)
        ch['hips'] = V(1, -3 * weight, 8 * twist)
        ch['spine'] = V((9 if bound else 5) + 3 * low, 5 * weight, -19 * twist)
        ch['head'] = V(-5 - 2 * low, -2 * weight, 9 * twist)
        pump = math.sin(stride_angle - 0.35)
        ch.update(b.arm('l', b.wrist('l', 0.03, -0.46 * pump, 0.09 + 0.1 * pump), elbow=(0.6, 0.5, -0.6)))
        if bound:
            ch.update(b.arm('r', b.wrist('r', 0.16, 0.34 * pump, 0.16 - 0.1 * pump), b.tip(-26 - 18 * pump)))
        else:
            ch.update(b.arm('r', b.wrist('r', 0.02, 0.15 * pump, 0.06 - 0.05 * low), b.tip(-8 - 7 * pump)))
        return ch

    return Clip(STRIDE_FRAMES, pose, loop=True)


def axe_strike(rig, *, sweep=False):
    b = Body(rig)
    hit = rig.timing.strike
    k = Keys()
    k.key(0, **b.still())
    k.key(0, hips_at=V(0, 0, -0.04), spine=V(5, 0, 0), head=V(-4, 0, 0), hand_r_world=1.0)

    def axe(frame, ease, wrist, angles):
        aim, face = sweep_dir(*angles) if sweep else arc(*angles)
        k.key(frame, ease, **b.arm('r', V(*wrist), rig.aim('r', aim, face), (0.8, 0.4, -0.5)))

    def stance(frame, shift, lean, twist, guard):
        k.key(frame, hips_at=V(*shift), hips=V(0, 0, twist * 0.35), spine=V(lean, 0, twist * 0.65),
              head=V(-0.65 * lean, 0, -0.75 * twist), **b.arm('l', b.wrist('l', 0.08, guard, 0.1)))

    stance(hit - 3, (-0.055, 0.045, -0.09 if sweep else -0.05), 4 if sweep else -10, -32, -0.29)
    stance(hit, (0.04, -0.075, -0.085), 12, 32 if sweep else 18, 0.35)
    stance(hit + 3, (0.045, -0.09, -0.10), 15, 41 if sweep else 23, 0.42)
    stance(hit + 8, (0.02, -0.045, -0.065), 7, 18, 0.1)
    if sweep:
        axe(hit - 3, 'linear', (-0.43, 0.18, 0.68), (165, 42))
        axe(hit - 2, 'in', (-0.54, -0.05, 0.73), (198, 29))
        axe(hit - 1, 'in', (-0.43, -0.45, 0.76), (234, 17))
        axe(hit, 'in', (-0.09, -0.70, 0.68), (277, 1))
        axe(hit + 1, 'out', (0.05, -0.57, 0.61), (318, -38))
        axe(hit + 2, 'out', (0.11, -0.58, 0.52), (339, -39))
        axe(hit + 5, 'out', (0.12, -0.57, 0.51), (340, -41))
        axe(hit + 10, 'smooth', (-0.28, -0.38, 0.53), (249, 19))
    else:
        axe(hit - 3, 'linear', (-0.46, 0.09, 1.01), (-58, 12))
        axe(hit - 2, 'in', (-0.39, -0.13, 1.07), (-22, -4))
        axe(hit - 1, 'in', (-0.35, -0.53, 1.01), (43, 5))
        axe(hit, 'in', (-0.16, -0.72, 0.68), (92, 12))
        axe(hit + 2, 'out', (-0.12, -0.69, 0.49), (112, 14))
        axe(hit + 5, 'smooth', (-0.14, -0.66, 0.51), (106, 13))
        axe(hit + 10, 'smooth', (-0.38, -0.45, 0.68), (47, -6))
    k.key(hit - 1, foot_l_at=b.rest['foot_l_at'] + V(0, -0.065, 0.07))
    k.key(hit, 'in', foot_l_at=b.rest['foot_l_at'] + V(0, -0.13, 0))
    k.key(hit + 6, foot_l_at=b.rest['foot_l_at'] + V(0, -0.13, 0))
    k.key(hit + 9, foot_l_at=b.rest['foot_l_at'] + V(0, -0.07, 0.05))
    k.key(hit + 12, foot_l_at=b.rest['foot_l_at'])
    k.key(hit + 15, **b.still())
    k.key(hit + 15, hand_r_world=1.0)
    return Clip(hit + 15, k, marks={'strike': hit})


CLIPS = fit({
    'idle': ('ready', {'seconds': 2.0, 'crouch': 0.06}),
    'move': low_run,
    'attack': axe_strike,
    'stun': ('dazed', {}),
    'death': ('knees', {}),
    'victory': ('raise', {'out': 0.3}),
}, between=True)


def build():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    with bone('spine'):
        cowl()
    hunch(new_objects(before))
    head()
    flaps()
    axe()
    arms()
    shrink(bpy.context.scene.objects)
    return Rig(clips=CLIPS)


def main():
    finish('orc-grunt', rig=build())


if __name__ == '__main__':
    main()
