import cv2
import numpy as np
import torch
from canvas import SOURCES, WORK, folded
from transformers import AutoModelForDepthEstimation

MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
SIZES = (770, 1022)
MEAN, DEVIATION = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]

picture = cv2.cvtColor(folded(cv2.imread(str(SOURCES / "wide.webp"))), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
height, width = picture.shape[:2]
model = AutoModelForDepthEstimation.from_pretrained(MODEL).to("mps").eval()
total = np.zeros((height, width), np.float32)
for size in SIZES:
    small = cv2.resize(picture, (round(width * size / height / 14) * 14, size), interpolation=cv2.INTER_AREA)
    small = ((small - MEAN) / DEVIATION).transpose(2, 0, 1)[None]
    with torch.no_grad():
        guess = model(torch.tensor(small, dtype=torch.float32, device="mps")).predicted_depth[0]
    total += cv2.resize(guess.float().cpu().numpy(), (width, height), interpolation=cv2.INTER_CUBIC) / len(SIZES)
np.save(WORK / "depth.npy", total.astype(np.float64))
