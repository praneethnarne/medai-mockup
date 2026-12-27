"""Pillow's own answer for a few awkward sizes, for tests/image.test.js.  python tests/make_resize_fixture.py"""
import json, pathlib
import numpy as np
from PIL import Image
from torchvision import transforms as T

cases = []
for i, (w, h) in enumerate([(300, 256), (61, 90), (255, 255), (640, 201)]):
    # a cheap formula both languages can compute, so the input needs no storing
    yy, xx = np.mgrid[0:h, 0:w]
    a = np.stack([(xx * 7 + yy * 3 + k * 50) ^ (xx * yy >> k) for k in range(3)], -1).astype(np.uint8)
    out = np.asarray(T.CenterCrop(224)(T.Resize(255)(Image.fromarray(a))))
    cases.append({"w": w, "h": h, "sum": int(out.sum()), "sample": out.reshape(-1)[::997].tolist()})
pathlib.Path(__file__).with_name("resize.json").write_text(json.dumps(cases))
