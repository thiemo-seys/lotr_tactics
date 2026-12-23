import cv2
import numpy as np
from canvas import LEFT, ORIGINAL, SOURCES, TALL, TOP, WIDE, WORK, folded, grow, spread
from fill import fill


def main():
    picture = folded(cv2.imread(str(SOURCES / "wide.webp")))
    cutout = np.zeros((TALL, WIDE), bool)
    cutout[ORIGINAL] = cv2.imread(str(SOURCES / "cutout.png"), 0) > 127
    hole = grow(cutout, 9)
    bare = picture.copy()
    bare[ORIGINAL] = fill(picture[ORIGINAL], hole[ORIGINAL])
    depth = np.load(WORK / "depth.npy")
    sky = np.median(depth[TOP : TOP + 8, LEFT + 600 : LEFT + 1000])
    logs = -np.log(np.maximum(spread(depth - sky, ~hole), 0.05))
    np.savez(WORK / "relief.npz", picture=picture, bare=bare, cutout=cutout, logs=logs.astype(np.float32))


if __name__ == "__main__":
    main()
