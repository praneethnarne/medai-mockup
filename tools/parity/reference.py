"""What the Python model says about a set of photos, for tools/parity/index.html to compare with.

    <medai>/.venv/bin/python tools/parity/reference.py --medai <medai checkout> --out <folder>

Copies the photos into <folder> next to reference.json: the whole PAD-UFES-20 test split for the
phone model, a seeded sample of the HAM10000 test split for the dermatoscope model, and awkward
versions of a few (stored sideways with a rotation tag, 12 megapixels, PNG, very wide).
"""
import argparse, json, pathlib, random, shutil, sys

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--medai", type=pathlib.Path, required=True)
ap.add_argument("--out", type=pathlib.Path, required=True)
ap.add_argument("--n-derm", type=int, default=100)
a = ap.parse_args()
sys.path.insert(0, str(a.medai / "backend/src"))

import numpy as np  # noqa: E402
import onnxruntime as ort  # noqa: E402
import torch  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402
from demo.api import CODE  # noqa: E402
from demo.inference import _forward, load_run, preprocess  # noqa: E402
from data.labels import triage_of_type  # noqa: E402

a.out.mkdir(parents=True, exist_ok=True)
rows = []

# The closest known cases, found in Python from the site's own model file and case list.
site = pathlib.Path(__file__).resolve().parents[2]
known = json.loads((site / "src/data/cases.json").read_text())
near = np.array([c["near"] for c in known["cases"]])
near /= np.linalg.norm(near, axis=1, keepdims=True)
placer = ort.InferenceSession(str(site / "public/models/pad_ft_effb0_phoneaug.onnx"), providers=["CPUExecutionProvider"])


def closest(x):
    v = placer.run(["case"], {"image": x.reshape(1, *x.shape[-3:]).numpy()})[0][0][: known["dims"]]
    return [int(i) for i in np.argsort(-(near @ (v / np.linalg.norm(v))), kind="stable")[: known["k"]]]


def add(run, model, path, kind):
    with Image.open(path) as im:
        x, view = preprocess(ImageOps.exif_transpose(im).convert("RGB"))
    p, alien, score = _forward(run, x)
    tri = {}
    for n, v in zip(run.class_names, p):
        tri[triage_of_type(n)] = tri.get(triage_of_type(n), 0.0) + float(v)
    status = "answer" if max(tri.values()) >= run.threshold else "unsure"
    if alien and float(p.max()) < 0.5:
        status = "unfamiliar"
    rows.append({"file": path.name, "model": model, "kind": kind, "status": status, "ood": score,
                 "closest": closest(x) if model == "phone" else None,
                 "probs": {CODE[n]: float(v) for n, v in zip(run.class_names, p)}})


def split(collection):
    s = json.loads((a.medai / f"data/{collection}/splits.json").read_text())["assignment"]
    return sorted(i for i, v in s.items() if v == "test")


cpu = torch.device("cpu")
phone = load_run(a.medai / "results/runs/pad_ft_effb0_phoneaug", cpu)
derm = load_run(a.medai / "results/runs/ham_effb0_colab", cpu)
pad = split("pad_ufes_20")
for i in pad:
    dst = a.out / f"{i}.jpg"
    shutil.copyfile(a.medai / f"data/pad_ufes_20/images/{i}.jpg", dst)
    add(phone, "phone", dst, "phone test photo")
for i in random.Random(0).sample(split("ham10000"), a.n_derm):
    dst = a.out / f"{i}.jpg"
    shutil.copyfile(a.medai / f"data/ham10000/images/{i}.jpg", dst)
    add(derm, "dermatoscope", dst, "dermatoscope test photo")
for i in random.Random(1).sample(pad, 5):
    im = Image.open(a.out / f"{i}.jpg").convert("RGB")
    ex = Image.Exif(); ex[0x0112] = 6
    im.rotate(90, expand=True).save(a.out / f"{i}_sideways.jpg", exif=ex, quality=95)
    im.resize((4000, 3000), Image.BICUBIC).save(a.out / f"{i}_12mp.jpg", quality=92)
    im.save(a.out / f"{i}_png.png")
    im.resize((1600, 500), Image.BICUBIC).save(a.out / f"{i}_wide.jpg", quality=95)
    for k in ("sideways.jpg", "12mp.jpg", "png.png", "wide.jpg"):
        add(phone, "phone", a.out / f"{i}_{k}", k.split(".")[0])
(a.out / "reference.json").write_text(json.dumps(rows))
print(len(rows), "photos")
