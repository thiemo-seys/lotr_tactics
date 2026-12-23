import cv2
import numpy as np
from canvas import CAMERA, SOURCES, TALL, WIDE, blur, grow, rays, spread
from fill import fill_all
from scipy import ndimage

LEAN = np.tan(np.radians(20))
MARGIN = 10
EDGE = 3
CELLS = 12
LABELS = cv2.imread(str(SOURCES / "crags.png"), 0)
LAST_ROW = 1200
ROW = np.arange(TALL)[:, None]


def seen_width(distance):
    return distance / 1175


def outline(label):
    mask = LABELS == label
    mask[LAST_ROW:] = False
    count, parts, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=4)
    return np.isin(parts, [k for k in range(1, count) if stats[k, 4] > max(120, 0.05 * mask.sum())])


def foot(mask):
    rows, columns = np.nonzero(mask)
    bottom = np.percentile(rows, 97)
    low = rows > bottom - 0.25 * (bottom - rows.min())
    below = np.zeros(mask.shape, bool)
    below[6:] = mask[:-6]
    below &= ~mask
    covered = (LABELS[below & (np.arange(TALL)[:, None] > bottom - 0.4 * (bottom - rows.min()))] > 0).mean()
    return np.median(columns[low]), bottom, covered


def crags(bare, logs, reach):
    found = []
    anywhere = np.zeros((TALL, WIDE), bool)
    for label in range(1, LABELS.max() + 1):
        mask = outline(label)
        if mask.sum() < 300:
            continue
        anywhere |= mask
        x, y, covered = foot(mask)
        found.append({"mask": mask, "x": x, "y": y, "covered": covered, "height": np.ptp(np.nonzero(mask)[0])})
    found.sort(key=lambda crag: -crag["y"])
    nearer = np.zeros((TALL, WIDE), np.float32)
    taken = np.zeros((TALL, WIDE), bool)
    for crag in found:
        crag["mask"] = (crag["mask"] | (grow(crag["mask"], EDGE) & anywhere)) & ~taken
        taken |= crag["mask"]
        shaped(crag, logs, reach, nearer)
    gaps = [with_gap(crag, bare) for crag in found]
    for crag, (small, hole), filled in zip(found, gaps, fill_all(*zip(*gaps))):
        crag["picture"] = painted(crag, bare, filled)
    return found


def shaped(crag, logs, reach, nearer):
    mask, column = crag["mask"], round(crag["x"])
    row = min(crag["y"] + 0.15 * crag["height"] * crag["covered"], LAST_ROW - 1)
    deeper = round(0.3 * crag["height"])
    below = cv2.dilate(mask.astype(np.uint8), np.ones((deeper + 1, 1)), anchor=(0, deeper)) > 0
    hidden = (below | grow(mask, 15)) & ((nearer > 0) | (ROW >= LAST_ROW)) & ~mask
    whole = mask | hidden
    distance = float(reach[round(row), column])
    pivot = CAMERA + rays(np.array(crag["x"]), np.array(row)) * min(distance, 74.0)
    away = CAMERA - pivot
    level = np.array([away[0], 0, away[2]]) / np.hypot(away[0], away[2])
    top, bottom, left, right = bounds(whole)
    area = np.s_[top:bottom, left:right]
    x, y = np.meshgrid(np.arange(left, right), np.arange(top, bottom))
    sight = rays(x, y)
    inside = whole[area]
    unit = seen_width(np.linalg.norm(away))
    edge = cv2.distanceTransform(np.pad(inside, 1).astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1]
    deepest = edge.max()
    round_ = np.sqrt(np.clip(edge / deepest, 0, 1)) * min(deepest * unit * 0.8, 1.8)
    slope = np.stack([x[mask[area]], y[mask[area]], np.ones(mask.sum())], -1).astype(float)
    known = logs[area][mask[area]]
    plane = np.linalg.lstsq(slope[::5], known[::5], rcond=None)[0]
    detail = -(logs[area] - (plane[0] * x + plane[1] * y + plane[2])) * np.linalg.norm(away)
    limit = min(deepest * unit * 0.5, 1.0)
    detail = spread(np.clip(detail, -limit, limit), cv2.erode(mask[area].astype(np.uint8), np.ones((5, 5))) > 0)
    step = int(np.clip(min(inside.shape) / CELLS, 3, 14))
    bulge = blur((spread(round_, inside) + detail).astype(np.float32), max(step / 2, 2.5))
    reached = ((pivot - CAMERA) @ level + (pivot[1] - CAMERA[1]) * LEAN + bulge) / (sight @ level + sight[..., 1] * LEAN)
    window = np.ones((2 * step + 1, 2 * step + 1))
    ordered = np.minimum(reached, cv2.erode(np.where(mask[area], reach[area], 1e3), window) * 0.998)
    ordered = np.maximum(ordered, cv2.dilate(nearer[area], window) * 1.003)
    rows, columns = lines(inside.shape[0], step), lines(inside.shape[1], step)
    corners, order = (values[np.ix_(rows, columns)] for values in (reached, ordered))
    least, most = (within(order, rows, columns, pick) for pick in (np.minimum, np.maximum))
    nearer[mask] = np.maximum(nearer[mask], most[mask[area]])
    seen_rows, seen_columns = np.nonzero(mask)
    size = np.percentile(np.abs(seen_columns - crag["x"]), 95) * unit, (row - seen_rows.min()) * unit
    crag |= {"whole": whole, "area": area, "reach": corners, "order": order, "rows": rows, "columns": columns}
    crag |= {"least": least, "pivot": pivot, "size": size, "level": level}


def lines(length, step):
    return np.unique(np.append(np.arange(0, length - 1, step), length - 1))


def within(corners, rows, columns, pick):
    cells = pick(pick(corners[:-1, :-1], corners[1:, 1:]), pick(corners[1:, :-1], corners[:-1, 1:]))
    cells = np.repeat(np.repeat(cells, np.diff(rows), 0), np.diff(columns), 1)
    return np.pad(cells, ((0, 1), (0, 1)), "edge")


def bounds(mask):
    rows, columns = np.nonzero(mask)
    return (
        max(rows.min() - MARGIN, 0), min(rows.max() + MARGIN + 1, TALL),
        max(columns.min() - MARGIN, 0), min(columns.max() + MARGIN + 1, WIDE),
    )


def with_gap(crag, bare):
    area = crag["area"]
    known = inner(crag)
    near = cv2.dilate(known.astype(np.uint8), np.ones((41, 41))) > 0
    scale = min(1, 420 / max(known.shape))
    crag["picture"] = np.where(near[..., None], bare[area], mirrored(bare[area], known))
    small = cv2.resize(crag["picture"], None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    hole, far = (cv2.resize((~kept).astype(np.uint8), small.shape[1::-1], interpolation=cv2.INTER_NEAREST) > 0 for kept in (known, near))
    return small, hole & ~far


def mirrored(picture, known):
    blue, _, red = np.moveaxis(cv2.GaussianBlur(picture, (0, 0), 2).astype(int), -1, 0)
    dark = known & (red - blue < np.percentile((red - blue)[known], 60))
    known = cv2.morphologyEx(dark.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))) > 0 if dark.sum() > 400 else known
    distance, edge = ndimage.distance_transform_edt(~known, return_indices=True)
    edge = np.moveaxis(edge, 0, -1)
    deepest = 1.2 * ndimage.distance_transform_edt(known).max()
    back = np.abs((distance + deepest) % (2 * deepest) - deepest) / np.maximum(distance, 1)
    out = (np.stack(np.indices(known.shape), -1) - edge) * back[..., None]
    spots = edge
    for share in (0.15, 0.3, 0.5, 0.75, 1.0):
        further = np.clip((edge - out * share).round().astype(int), 0, np.array(known.shape) - 1)
        spots = np.where(known[further[..., 0], further[..., 1]][..., None], further, spots)
    return picture[spots[..., 0], spots[..., 1]]


def inner(crag):
    return cv2.erode(crag["mask"][crag["area"]].astype(np.uint8), np.ones((3, 3))) > 0


def painted(crag, bare, filled):
    area = crag["area"]
    known = inner(crag)
    near = blur((cv2.dilate(known.astype(np.uint8), np.ones((25, 25))) > 0).astype(np.float32), 5)[..., None]
    filled = cv2.resize(filled, known.shape[::-1], interpolation=cv2.INTER_CUBIC) * near + crag["picture"] * (1 - near)
    colours = np.where(known[..., None], bare[area], filled)
    alpha = blur((crag["whole"][area] * hidden_fade(crag, area)).astype(np.float32), 0.8) * 255
    return np.dstack([colours, alpha]).round().clip(0, 255).astype(np.uint8)


def hidden_fade(crag, area):
    away = cv2.distanceTransform((~crag["mask"][area]).astype(np.uint8), cv2.DIST_L2, 5)
    reach = max(0.3 * crag["height"], 12)
    return np.clip(1.6 - 1.6 * away / reach, 0, 1)
