"""The model's real inner signals for the three example photos, for the /inside page.

    ../medai/.venv/bin/python tools/inside.py ../medai

Writes public/samples/{name}_inside.webp (one row per layer, 16 small pictures each) and
src/data/inside.json. Reads the same model file the website runs. In the early layers the 16
shown are those that vary most across the three photos; in the last, the 16 that added most to
the answer. Each picture is scaled to its own darkest and brightest value.
"""
import json
import pathlib
import re
import sys

medai, site = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(medai / "backend/src"))
import numpy as np  # noqa: E402
import onnx  # noqa: E402
import onnxruntime as ort  # noqa: E402
from onnx import numpy_helper  # noqa: E402
from PIL import Image  # noqa: E402

from demo.inference import preprocess  # noqa: E402

NAMES, SHOW, TILE = ("melanoma", "mole", "carcinoma"), 16, 112
LAYERS = (0, 2, 3, 5, 8)
RAMP = np.array([[8, 12, 18], [12, 74, 84], [45, 212, 191], [253, 224, 120], [255, 252, 235]], float)

path = site / "public/models/pad_ft_effb0_phoneaug.onnx"
meta = json.loads(path.with_suffix(".json").read_text())
model = onnx.load(str(path))
last = {}
for node in model.graph.node:
    for o in node.output:
        if m := re.match(r"/features/features\.(\d+)/", o):
            last[int(m[1])] = o
for i in LAYERS:
    model.graph.output.append(onnx.helper.make_tensor_value_info(last[i], onnx.TensorProto.FLOAT, None))
weight = next(numpy_helper.to_array(i) for i in model.graph.initializer if i.name.startswith("linear.weight")).astype(float)
session = ort.InferenceSession(model.SerializeToString(), providers=["CPUExecutionProvider"])


def colour(a):
    a = (a - a.min()) / max(a.max() - a.min(), 1e-9) * (len(RAMP) - 1)
    i = np.minimum(a.astype(int), len(RAMP) - 2)
    return (RAMP[i] + (RAMP[i + 1] - RAMP[i]) * (a - i)[..., None]).astype(np.uint8)


signals, probs = {}, {}
for name in NAMES:
    with Image.open(site / f"public/samples/example_{name}.jpg") as im:
        x, _ = preprocess(im.convert("RGB"))
    out = session.run(["probs"] + [last[i] for i in LAYERS], {"image": x.reshape(1, *x.shape[-3:]).numpy()})
    probs[name], signals[name] = out[0][0], [o[0] for o in out[1:]]

data = {"model": meta["version"], "show": SHOW, "tile": TILE, "layers": [], "photos": {}}
for k, _ in enumerate(LAYERS):
    data["layers"].append({"signals": int(signals["mole"][k].shape[0]), "size": int(signals["mole"][k].shape[1])})
for name in NAMES:
    top = int(probs[name].argmax())
    sheet = Image.new("RGB", (SHOW * TILE, len(LAYERS) * TILE))
    for k, _ in enumerate(LAYERS):
        act = signals[name][k]
        if k < len(LAYERS) - 1:
            value = np.mean([signals[n][k].std((1, 2)) / (np.abs(signals[n][k]).mean() + 1e-9) for n in NAMES], 0)
        else:
            value = weight[top] * act.mean((1, 2))
        for col, c in enumerate(np.argsort(-value)[:SHOW]):
            sheet.paste(Image.fromarray(colour(act[c])).resize((TILE, TILE), Image.NEAREST), (col * TILE, k * TILE))
    sheet.save(site / f"public/samples/{name}_inside.webp", quality=82, method=6)
    data["photos"][name] = {"predicted": meta["classes"][top],
                            "scores": {c: round(float(p), 4) for c, p in zip(meta["classes"], probs[name])}}
(site / "src/data/inside.json").write_text(json.dumps(data, indent=2) + "\n")
print(json.dumps(data["layers"]), {n: (v["predicted"], max(v["scores"].values())) for n, v in data["photos"].items()})
