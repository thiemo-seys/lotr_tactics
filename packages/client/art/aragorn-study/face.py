import numpy as np
from sculpt import Cone, Cut, Ellipsoid, Keep, Slab, Sphere, Torus, Union, rotation, vec

EYE_X, EYE_Y, EYE_Z, EYE_R = 0.032, -0.0735, 0.0, 0.0122


def eye_centre(side):
    return vec(side * EYE_X, EYE_Y, EYE_Z)


def pair(make):
    return [make(-1), make(1)]


def cranium():
    return Union([
        Ellipsoid((0, 0.006, 0.026), (0.0765, 0.099, 0.092)),
        Ellipsoid((0, -0.05, 0.056), (0.066, 0.043, 0.058)),
        *pair(lambda s: Ellipsoid((s * 0.045, 0.03, 0.03), (0.032, 0.055, 0.065))),
    ], k=0.02)


def brow():
    return Union([
        Ellipsoid((0, -0.0815, 0.021), (0.05, 0.016, 0.0112)),
        Sphere((0, -0.0875, 0.0145), 0.0092),
        *pair(lambda s: Ellipsoid((s * 0.049, -0.0705, 0.0185), (0.015, 0.012, 0.0088))),
    ], k=0.012)


def orbit(side):
    c = eye_centre(side)
    return Ellipsoid(c + vec(0, -0.0065, 0.0015), (0.0185, 0.012, 0.0138), rotation((0, 1, 0), side * -6))


def lids(side):
    c = eye_centre(side)
    tilt = rotation((0, 1, 0), side * -5)
    slot = Ellipsoid(c + vec(side * 0.0008, -0.006, 0.0), (0.0152, 0.02, 0.0049), tilt)
    cap = Keep(Sphere(c, EYE_R + 0.0017), Slab(c + vec(0, 0.002, 0), (0, 1, 0)))
    return Cut(cap, [slot], k=0.0012)


def lid_crease(side):
    c = eye_centre(side)
    ring = Torus(c + vec(0, -0.0045, 0.0012), (0, 1, 0.12), 0.0142, 0.0014, squash=(1.0, 0.78))
    return Keep(ring, Slab(c + vec(0, 0, 0.0062), (0, 0, -1)))


def under_eye(side):
    c = eye_centre(side)
    return Ellipsoid(c + vec(side * 0.002, -0.0082, -0.0115), (0.011, 0.0034, 0.0034), rotation((0, 1, 0), side * 8))


def cheeks():
    return Union([
        *pair(lambda s: Ellipsoid((s * 0.047, -0.066, -0.018), (0.014, 0.012, 0.011), rotation((0, 0, 1), s * 20))),
        *pair(lambda s: Cone((s * 0.054, -0.056, -0.017), (s * 0.066, -0.014, -0.013), 0.0055, 0.0045)),
        *pair(lambda s: Ellipsoid((s * 0.033, -0.08, -0.031), (0.0175, 0.012, 0.017), rotation((0, 0, 1), s * 12))),
    ], k=0.016)


def nose():
    return Union([
        Cone((0, -0.0895, 0.004), (0, -0.1075, -0.027), 0.006, 0.0082),
        Sphere((0, -0.0985, -0.0105), 0.0062),
        Ellipsoid((0, -0.1075, -0.0345), (0.0102, 0.0088, 0.0088)),
        *pair(lambda s: Cone((s * 0.0065, -0.088, -0.004), (s * 0.0105, -0.0925, -0.034), 0.0058, 0.0062)),
        *pair(lambda s: Ellipsoid((s * 0.0118, -0.0955, -0.0405), (0.0074, 0.0088, 0.0064),
                                  rotation((0, 0, 1), s * -25))),
    ], k=0.006)


def nostrils():
    return pair(lambda s: Ellipsoid((s * 0.0062, -0.0975, -0.0466), (0.0027, 0.0046, 0.0019),
                                    rotation((0, 0, 1), s * 20)))


def mouth():
    return Union([
        Ellipsoid((0, -0.072, -0.06), (0.034, 0.028, 0.028)),
        Ellipsoid((0, -0.0925, -0.0614), (0.0205, 0.0062, 0.0047)),
        Ellipsoid((0, -0.0895, -0.0722), (0.0175, 0.0068, 0.0048)),
        Ellipsoid((0, -0.081, -0.103), (0.0205, 0.0155, 0.017)),
    ], k=0.012)


def mouth_cuts():
    return [
        Ellipsoid((0, -0.0975, -0.0668), (0.0232, 0.012, 0.00105)),
        *pair(lambda s: Sphere((s * 0.021, -0.087, -0.0668), 0.0026)),
        *pair(lambda s: Cone((s * 0.0165, -0.094, -0.044), (s * 0.026, -0.087, -0.065), 0.0022, 0.0016)),
    ]


def jaw():
    return Union([
        *pair(lambda s: Cone((s * 0.0615, 0.0, -0.024), (s * 0.0505, -0.008, -0.08), 0.0105, 0.0115)),
        *pair(lambda s: Cone((s * 0.0505, -0.008, -0.08), (s * 0.02, -0.07, -0.106), 0.0115, 0.0136)),
        Ellipsoid((0, -0.04, -0.058), (0.054, 0.054, 0.05)),
    ], k=0.017)


def neck():
    return Union([
        Cone((0, 0.012, -0.03), (0, 0.03, -0.21), 0.057, 0.064),
        *pair(lambda s: Cone((s * 0.056, 0.016, -0.034), (s * 0.024, -0.018, -0.175), 0.011, 0.008)),
    ], k=0.024)


def ears():
    def ear(s):
        turn = rotation((0, 0, 1), s * 18) @ rotation((1, 0, 0), -14)
        shell = Ellipsoid((s * 0.0795, 0.01, -0.008), (0.0072, 0.0185, 0.0305), turn)
        bowl = Ellipsoid((s * 0.0855, 0.006, -0.011), (0.0052, 0.0105, 0.0135), turn)
        return Cut(shell, [bowl], k=0.003)

    return pair(ear)


def temples():
    return pair(lambda s: Ellipsoid((s * 0.0745, -0.05, 0.034), (0.009, 0.017, 0.017)))


def hollows():
    return pair(lambda s: Ellipsoid((s * 0.057, -0.05, -0.048), (0.01, 0.012, 0.016)))


def head():
    skull = Union([cranium(), brow(), cheeks(), jaw(), neck()], k=0.014)
    skull = Union([skull, *ears()], k=0.004)
    face = Union([skull, mouth()], k=0.012)
    face = Union([face, nose()], k=0.005)
    face = Cut(face, temples() + hollows(), k=0.018)
    face = Cut(face, pair(orbit), k=0.007)
    face = Union([face, *pair(lids), *pair(under_eye)], k=0.0035)
    face = Cut(face, pair(lid_crease), k=0.0016)
    face = Cut(face, nostrils(), k=0.0016)
    return Cut(face, mouth_cuts(), k=0.0014)


def eyeball(side):
    c = eye_centre(side)
    return Union([Sphere(c, EYE_R), Sphere(c + vec(0, -0.0052, 0), 0.0079)], k=0.0018)


def landmarks():
    return {
        'eyes': [eye_centre(-1), eye_centre(1)],
        'nose_tip': vec(0, -0.126, -0.035),
        'chin': vec(0, -0.1, -0.12),
        'crown': vec(0, 0.0, 0.118),
        'mouth': vec(0, -0.104, -0.067),
    }


def frame(neck_base, tilt=0.0, turn=0.0):
    m = rotation((0, 0, 1), turn) @ rotation((1, 0, 0), tilt)
    return m, np.asarray(neck_base, dtype=np.float64) - m @ vec(0, 0.03, -0.21)
