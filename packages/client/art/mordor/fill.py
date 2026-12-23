import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np


def fill_all(pictures, holes):
    from canvas import WORK

    kinds = ("picture", "hole", "filled")
    names = [[str(WORK / f"{kind}-{k}.png") for kind in kinds] for k in range(len(pictures))]
    for (picture_path, hole_path, _), picture, hole in zip(names, pictures, holes):
        cv2.imwrite(picture_path, picture)
        cv2.imwrite(hole_path, hole.astype(np.uint8) * 255)
    script = str(Path(__file__).resolve())
    subprocess.run([os.environ["LAMA_PYTHON"], script, *sum(names, [])], check=True)
    return [cv2.imread(result_path) for _, _, result_path in names]


def fill(picture, hole):
    return fill_all([picture], [hole])[0]


def run(model, picture_path, hole_path, result_path):
    import torch

    picture = cv2.imread(picture_path)
    mask = cv2.imread(hole_path, 0) > 127
    height, width = mask.shape
    edge = ((0, -height % 8), (0, -width % 8))
    padded = np.pad(picture[..., ::-1], (*edge, (0, 0)), "symmetric").astype(np.float32) / 255
    hidden = np.pad(mask, edge, "symmetric").astype(np.float32)
    with torch.no_grad():
        output = model(torch.from_numpy(padded.copy()).permute(2, 0, 1)[None], torch.from_numpy(hidden)[None, None])
    output = output[0].permute(1, 2, 0).numpy()[:height, :width]
    colours = (np.clip(output, 0, 1) * 255)[..., ::-1]
    cv2.imwrite(result_path, np.where(mask[..., None], colours, picture).astype(np.uint8))


def run_all(paths):
    import torch

    model = torch.jit.load(os.environ["LAMA_MODEL"], map_location="cpu").eval()
    for k in range(0, len(paths), 3):
        run(model, *paths[k : k + 3])


if __name__ == "__main__":
    run_all(sys.argv[1:])
