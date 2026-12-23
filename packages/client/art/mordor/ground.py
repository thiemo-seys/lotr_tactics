import cv2
import numpy as np
from canvas import SOURCES, save_skin

SIZE = 1024


def painted_plain():
    from paint import paint

    return paint(np.zeros((SIZE, SIZE, 3), np.uint8), np.ones((SIZE, SIZE), bool), "plain", 5)[1]


def plain(picture):
    last = SIZE - 1
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    sway = 70 * np.sin(np.pi * x / last) * np.sin(np.pi * y / last)
    x, y = x + sway * np.sin(y / 90 + 1), y + sway * np.sin(x / 110)
    picture = picture.astype(np.float32)
    picture = cv2.remap(picture, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101).clip(0, 255)
    blue, green, red = (picture[..., k] for k in range(3))
    fire = np.clip((red - np.maximum(blue, green) - 30) / 70, 0, 1)[..., None]
    light = (0.2 * blue + 0.5 * green + 0.3 * red)[..., None]
    rock = (light - 14).clip(2) * np.array([0.60, 0.62, 0.76])
    return (rock * (1 - fire) + picture * fire).clip(0, 255).astype(np.uint8)


if __name__ == "__main__":
    path = SOURCES / "plain.webp"
    if not path.exists():
        cv2.imwrite(str(path), painted_plain(), [cv2.IMWRITE_WEBP_QUALITY, 101])
    save_skin("basin", plain(cv2.imread(str(path))), 92)
