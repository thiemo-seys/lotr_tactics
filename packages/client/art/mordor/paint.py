import os
import sys

import cv2
import numpy as np
import torch
from canvas import WORK, blur
from PIL import Image

STYLE = (
    "Hand-painted digital matte painting for a fantasy game, dark volcanic land seen from high above,"
    " looking down. Many small and middle-sized crags of dark charcoal slate with sharp leaning "
    "points, lighter faces on top, painterly brushwork, fine detail. Thin winding streams of glowing "
    "orange lava. Red smoky haze in the distance. Muted dark brown, black and deep red colours, "
    "orange glow only at the lava. No people, no text, no frame, no building."
)
LAND = (
    "the crags step down from the ledge into a wide dark volcanic plain far below, with small slate "
    "peaks, thin winding lava streams and red smoke, and behind it distant jagged mountains on the "
    "horizon under a dark red cloudy sky"
)
PROMPTS = {
    "left": (
        f"Continue the painting to the left and above without any seam, at the same scale: {LAND}. {STYLE}"
    ),
    "right": (
        f"Continue the painting to the right and above without any seam, at the same scale: {LAND}. {STYLE}"
    ),
    "leftlow": (
        "Continue the painting to the left and below without any seam, at the same scale: a slope of many "
        "dark slate crags and boulders with thin lava streams glowing in the clefts between them, next to "
        f"flat dark cracked rock ground. {STYLE}"
    ),
    "rightlow": (
        "Continue the painting to the right and below without any seam, at the same scale: a slope of many "
        "dark slate crags and boulders with thin lava streams glowing in the clefts between them, next to "
        f"flat dark cracked rock ground. {STYLE}"
    ),
    "top": (
        "Continue the painting upwards without any seam: heavy dark red and black smoke clouds, dim glow "
        f"near the horizon, getting darker towards the top. No sun, no moon. {STYLE}"
    ),
    "bottom": (
        "Continue the painting downwards without any seam: flat dark grey-brown cracked rock ground, matte,"
        f" faint hairline cracks, empty. {STYLE}"
    ),
    "top2": (
        "Fill the plain dark area at the top with sky, without any seam: glowing deep red smoke clouds "
        "rising from the horizon, long soft banks of cloud, turning into dark red and nearly black cloud "
        f"towards the top. Only clouds and smoke, no mountains, no land. {STYLE}"
    ),
    "flankleft": (
        "Fill the plain dark area without any seam: the big dark slate crag to its right continues into it "
        "and ends there in a natural jagged flank of leaning slate slabs, sloping down to the lava plain on"
        f" the left. {STYLE}"
    ),
    "flankright": (
        "Fill the plain dark area without any seam: the big dark slate crag to its left continues into it "
        "and ends there in a natural jagged flank of leaning slate slabs, sloping down to the lava plain on"
        f" the right. {STYLE}"
    ),
    "horizon": (
        "A wide view over a dark volcanic plain far below: ridges of black slate peaks one behind the other"
        " fading into red smoke, thin winding lava streams on the plain, distant jagged mountains, heavy "
        f"dark red clouds above the horizon. {STYLE}"
    ),
    "plain": (
        "Hand-painted digital matte painting for a fantasy game, seen straight from above: a volcanic plain"
        " of dark charcoal slate, broken into slabs and low jagged ridges, with a few thin winding streams "
        "of glowing orange lava in the clefts between them. Even coverage over the whole picture, painterly"
        " brushwork, fine detail. Muted dark brown, black and deep red colours, orange glow only at the "
        "lava. No horizon, no sky, no people, no text, no frame, no building."
    ),
}
FLAT = (24, 22, 34)
STEPS = 4
FEATHER = 9
MODEL = os.environ.get("FLUX_MODEL", "black-forest-labs/FLUX.2-klein-4B")
ENCODED = WORK / "prompts.pt"
pipeline = None


def encode():
    from diffusers import Flux2KleinPipeline

    encoder = Flux2KleinPipeline.from_pretrained(MODEL, transformer=None, vae=None, torch_dtype=torch.bfloat16)
    encoder.to("mps")
    encoded = {}
    with torch.no_grad():
        for name, prompt in PROMPTS.items():
            words = encoder.encode_prompt(prompt=prompt, device="mps", max_sequence_length=512)
            encoded[name] = words[0].cpu()
    torch.save(encoded, ENCODED)


def load():
    from diffusers import Flux2KleinInpaintPipeline, Flux2Transformer2DModel
    from optimum.quanto import freeze, qint8, quantize

    network = Flux2Transformer2DModel.from_pretrained(MODEL, subfolder="transformer", torch_dtype=torch.bfloat16)
    quantize(network, weights=qint8, exclude=["*norm*", "proj_out", "x_embedder"])
    freeze(network)
    return Flux2KleinInpaintPipeline.from_pretrained(
        MODEL, transformer=network, text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16
    ).to("mps")


def as_image(picture):
    return Image.fromarray(cv2.cvtColor(picture, cv2.COLOR_BGR2RGB))


def paint(picture, mask, prompt, seed):
    global pipeline
    pipeline = pipeline or load()
    height, width = mask.shape
    blank = picture.copy()
    blank[mask] = FLAT
    result = pipeline(
        prompt_embeds=torch.load(ENCODED)[prompt].to("mps"),
        image=as_image(blank),
        mask_image=Image.fromarray(mask.astype(np.uint8) * 255),
        height=height,
        width=width,
        strength=1.0,
        num_inference_steps=STEPS,
        guidance_scale=1.0,
        generator=torch.Generator("cpu").manual_seed(seed),
    ).images[0]
    raw = cv2.cvtColor(np.array(result), cv2.COLOR_RGB2BGR)
    torch.mps.empty_cache()
    soft = blur(cv2.dilate(mask.astype(np.float32), np.ones((FEATHER, FEATHER))), FEATHER / 3)
    soft = np.where(mask, 1.0, soft)[..., None]
    return (picture * (1 - soft) + raw * soft).round().clip(0, 255).astype(np.uint8), raw


if __name__ == "__main__" and sys.argv[1:] == ["encode"]:
    encode()
