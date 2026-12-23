import cv2
import glb
import numpy as np
from canvas import CAMERA, DOME, MIRROR, PUBLIC, TOP, WORK, blur, grow, project, rays, save_skin
from crags import LABELS, LAST_ROW, ROW, crags, lines
from land import emptied, height_at, rim, seen, sight, terrain
from pieces import BANNERS, FEET, PIECES, SIDES
from scipy import ndimage
from scipy.spatial import Delaunay
from tower import matte, tower

ATLAS = 4096
THIN = 4
SLICES = 5
FLAT = 8
relief = np.load(WORK / "relief.npz")
PICTURE, BARE, CUTOUT, LOGS = (relief[name] for name in ("picture", "bare", "cutout", "logs"))


def quads(index):
    return np.stack([index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]], -1)


def triangles(corners):
    return np.concatenate([corners[..., [0, 1, 2]].reshape(-1, 3), corners[..., [0, 2, 3]].reshape(-1, 3)])


def mesh(points, extras, chosen=None):
    shape = points.shape[:2]
    corners = quads(np.arange(shape[0] * shape[1]).reshape(shape))
    used, faces = np.unique(triangles(corners if chosen is None else corners[chosen]), return_inverse=True)
    flat = {"f": faces.reshape(-1, 3)}
    for key, values in ({"v": points} | extras).items():
        size = np.shape(values)[-1]
        flat[key] = np.broadcast_to(values, (*shape, size)).reshape(-1, size)[used]
    return flat


def joined(name, parts, **more):
    start, faces = 0, []
    for part in parts:
        faces.append(part["f"] + start)
        start += len(part["v"])
    keys = [key for key in parts[0] if key != "f"]
    print(name, sum(len(f) for f in faces))
    whole = {key: np.concatenate([part[key] for part in parts]) for key in keys}
    return {"name": name, "material": name, "f": np.concatenate(faces)} | whole | more


def packed(pictures):
    order = sorted(range(len(pictures)), key=lambda k: -pictures[k].shape[0])
    places, x, y, tall = {}, 0, 0, 0
    for k in order:
        height, width = (side // 4 * 4 + 8 for side in pictures[k].shape[:2])
        if x + width > ATLAS:
            x, y, tall = 0, y + tall, 0
        places[k] = y, x
        x, tall = x + width, max(tall, height)
    sheet = np.zeros((-(-(y + tall) // 256) * 256, ATLAS, 4), np.uint8)
    for k, (top, left) in places.items():
        height, width = pictures[k].shape[:2]
        sheet[top : top + height, left : left + width] = pictures[k]
    return sheet, places


def facing(pivot):
    away = CAMERA - pivot
    level = np.hypot(away[0], away[2])
    return away[[0, 2]] / level, np.arctan2(away[1], level)


def copied(part, pivot, scale, flip):
    source, wide = part["pivot"][0, :3], part["pivot"][0, 3]
    (east, south), before = facing(source)
    (new_east, new_south), after = facing(pivot)
    x, y, z = (part["v"] - source).T * scale
    near, aside, lift = x * east + z * south, (z * east - x * south) * flip, after - before
    toward, up = near * np.cos(lift) - y * np.sin(lift), near * np.sin(lift) + y * np.cos(lift)
    turned = np.stack([new_east * toward - new_south * aside, up, new_south * toward + new_east * aside], -1)
    size = np.stack([part["size"][:, 0] * scale, part["size"][:, 1] * 0 + 2, *(part["size"].T[2:] * 0)], -1)
    return part | {"v": pivot + turned, "pivot": np.broadcast_to([*pivot, wide * scale], (len(x), 4)), "size": size}


def covered(solid, rows, columns):
    solid = cv2.dilate(solid.astype(np.uint8), np.ones((3, 3)))
    return np.add.reduceat(np.add.reduceat(solid, rows[:-1], 0, dtype=int), columns[:-1], 1) > 0


def on_sheet(x, y, place, sheet):
    return np.stack([(x + place[1] + 0.5) / sheet.shape[1], (y + place[0] + 0.5) / sheet.shape[0]], -1)


def stands(pivot, wide, tall, turn, reach, order):
    pull = np.clip(order / reach - 1, -0.99, 0.99) * glb.REACH
    size = np.stack([np.full(reach.shape, tall), np.full(reach.shape, turn), pull, np.zeros(reach.shape)], -1)
    return {"pivot": np.array([*pivot, wide]), "size": size}


def standing(thing, place, sheet):
    rows, columns = thing["rows"], thing["columns"]
    x, y = np.meshgrid(columns, rows)
    top, left = thing["area"][0].start, thing["area"][1].start
    points = CAMERA + rays(x + left, y + top) * thing["reach"][..., None]
    extras = {"uv": on_sheet(x, y, place, sheet)} | stands(thing["pivot"], *thing["size"], 1, thing["reach"], thing["order"])
    return mesh(points, extras, covered(thing["picture"][..., 3] > 2, rows, columns))


def grey(thing):
    blue, _, red = thing["picture"][thing["picture"][..., 3] > 200][:, :3].mean(0)
    return red - blue < 17


def rim_rocks(height, things):
    fit = [k for k, thing in enumerate(things[:-1]) if thing["size"][1] > 2 and np.linalg.norm(CAMERA - thing["pivot"]) < 28 and grey(thing)]
    dice = np.random.default_rng(11)
    for k, (spot, outward) in enumerate(rim(1.7)):
        if np.hypot(*(FEET - spot)[:, [0, 2]].T).min() < 1.2:
            continue
        pick = fit[k * 7 % len(fit)]
        tall = dice.uniform(1.7, 2.6)
        pivot = spot + outward * dice.uniform(0.7, 1.4)
        pivot[1] = height_at(height, pivot[None])[0] - 0.4
        yield pick, pivot, tall / things[pick]["size"][1], dice.choice([-1, 1])


def thin(limit, sheet, places):
    red = (PICTURE[..., 2].astype(int) > 85) & (PICTURE[..., 1] < 75) & (PICTURE[..., 0] < 75) & CUTOUT & BANNERS
    red = cv2.morphologyEx(red.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15))).astype(np.float32)
    cloth = blur(red, 2)
    window = np.ones((2 * THIN + 1, 2 * THIN + 1))
    left = CUTOUT.copy()
    slices = []
    for area, point, normal, turn in PIECES:
        area = area & left
        left &= ~area
        side, place = next((side, place) for side, place in zip(SIDES, places) if area[side].any())
        nearest = cv2.erode(np.where(area, limit, 1e3), window)
        rows, columns = lines(area[side].shape[0], THIN), lines(area[side].shape[1], THIN)
        x, y = np.meshgrid(columns, rows)
        across, down = x + side[1].start, y + side[0].start
        sights, here = rays(across, down), (down, across)
        normal = normal if normal @ (CAMERA - point) > 0 else -normal
        plane = ((point - CAMERA) @ normal) / (sights @ normal)
        reach = np.where((plane > 0) & (plane < 60), plane, 60)
        order = np.minimum(reach, nearest[here] * 0.997)
        loose = cloth[here] * np.clip((down - TOP - (225 if point[0] < 0 else 320)) / 170, 0, 1)
        chosen = covered(area[side], rows, columns)
        for k in range(SLICES):
            depth = k / (SLICES - 1)
            shade = np.stack([0.6 * depth * (cloth[here] < 0.5), loose], -1)
            points = CAMERA + sights * (reach * (1 + depth * 0.008))[..., None]
            extras = {"uv": on_sheet(x, y, place, sheet), "uv1": shade} | stands(point, 1.5, 5, turn, reach, order)
            slices.append(mesh(points, extras, chosen))
    return joined("thin", slices)


def spaced(near, far, step, growth):
    marks = list(np.arange(0, near + step / 2, step))
    while marks[-1] < far:
        step *= growth
        marks.append(marks[-1] + step)
    return np.array(marks)


def needed(fields, limits):
    rows, columns = np.indices(fields[0].shape)
    kept = (rows % FLAT == 0) & (columns % FLAT == 0)
    step = FLAT
    while step > 1:
        half = step // 2
        rough = np.zeros(kept.shape, bool)
        for field, limit in zip(fields, limits):
            guess = ndimage.map_coordinates(field[::step, ::step], [rows / step, columns / step], order=1)
            rough |= np.abs(field - guess) > limit
        blocks = np.add.reduceat(np.add.reduceat(rough, np.arange(0, len(rough) - 1, step), 0, dtype=int), np.arange(0, rough.shape[1] - 1, step), 1) > 0
        inside = np.zeros(kept.shape, bool)
        inside[:-1, :-1] = np.repeat(np.repeat(blocks, step, 0), step, 1)
        inside = cv2.dilate(inside.astype(np.uint8), np.ones((2, 2)), anchor=(1, 1)) > 0
        kept |= inside & (rows % half == 0) & (columns % half == 0)
        step = half
    return kept


def whole_blocks(marks):
    return marks[: (len(marks) - 1) // FLAT * FLAT + 1]


def land(height):
    east = whole_blocks(spaced(30, 96, 0.4, 1.06))
    north = whole_blocks(spaced(32, 106, 0.4, 1.06))
    x, z = np.meshgrid(np.concatenate([-east[:0:-1], east]), MIRROR - north[::-1])
    points, shown, toward = seen(height, x, z)
    far = np.linalg.norm(points - CAMERA, axis=-1)
    kept = needed([points[..., 1], shown, toward], [0.02 + far * 0.0015, 0.12, 0.2])
    flat = {"f": Delaunay(np.argwhere(kept)).simplices, "v": points[kept], "uv": np.stack([shown, toward], -1)[kept]}
    return joined("land", [flat]), points


def lava(points, empty):
    x, y, _ = project(points)
    blue, green, red = (cv2.remap(empty[..., k], x, y, cv2.INTER_LINEAR).astype(int) for k in range(3))
    known = cv2.remap(empty[..., 3], x, y, cv2.INTER_LINEAR) > 200
    hot = known & (red > 190) & (green > 65) & (red - blue > 120) & (np.abs(points[..., 0]) < 34) & (points[..., 2] > -34)
    chosen = hot[:-1, :-1] | hot[1:, 1:]
    return joined("lava", [mesh(points + [0, 0.05, 0], {}, chosen)])


def horizon():
    azimuth, elevation = np.meshgrid(np.linspace(-np.pi, np.pi, 65), np.radians(np.linspace(-70, 20, 25)))
    level = np.cos(elevation)
    points = DOME + 81.5 * np.stack([np.sin(azimuth) * level, np.sin(elevation), -np.cos(azimuth) * level], -1)
    uv = np.stack([(azimuth + np.pi) / (2 * np.pi), (np.radians(20) - elevation) / np.radians(90)], -1)
    return joined("far", [mesh(points, {"uv": uv})], once=True)


def main():
    height = terrain(FEET)
    reach = sight(height)
    stones = crags(BARE, LOGS, reach)
    eye = tower(PICTURE, reach)
    things = [*stones, eye]
    cut = np.dstack([PICTURE, blur(CUTOUT.astype(np.uint8) * 255, 0.9)])
    sheet, places = packed([*(thing["picture"] for thing in things), *(cut[side] for side in SIDES)])
    near = [thing["pivot"][2] > MIRROR - 1.5 for thing in things]
    *parts, eye = (standing(thing, places[k], sheet) for k, thing in enumerate(things))
    both = joined("crags", [part for part, close in zip(parts, near) if not close])
    single = joined("crags", [part for part, close in zip(parts, near) if close], once=True) | {"name": "crags-near"}
    edge = joined("crags", [copied(parts[k], *spot) for k, *spot in rim_rocks(height, things)], once=True) | {"name": "crags-rim"}
    limit = reach.copy()
    for stone in stones:
        inside = stone["mask"][stone["area"]]
        limit[stone["mask"]] = np.minimum(limit[stone["mask"]], stone["least"][inside])
    hidden = grow((LABELS > 0) & (ROW < LAST_ROW), 3) | (matte() > 0.02)
    empty = emptied(BARE, hidden)
    ground, points = land(height)
    meshes = [ground, both, single, edge, thin(limit, sheet, [places[len(things)], places[len(things) + 1]]), lava(points, empty), horizon(), joined("tower", [eye])]
    glb.write(PUBLIC / "arenas" / "mordor.glb", meshes, MIRROR)
    save_skin("land", empty, 94)
    save_skin("crags", sheet, 93)


if __name__ == "__main__":
    main()
