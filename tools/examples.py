"""Makes the three front-page examples: real photos from the PAD-UFES-20 test split, real results.

    ../medai/.venv/bin/python tools/examples.py ../medai

Writes public/samples/{name}_{photo.jpg,heat.png} and src/data/examples.json. The photo is cut to
the square the model saw, so it lines up with the heatmap.
"""
import base64
import json
import pathlib
import sys

medai, site = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(medai / "backend/src"))
import torch  # noqa: E402
from PIL import Image  # noqa: E402

from demo.api import predict_json  # noqa: E402
from demo.inference import load_run  # noqa: E402

run = load_run(medai / "results/runs/pad_ft_effb0_phoneaug", torch.device("cpu"))
out = {}
for name in ("melanoma", "mole", "carcinoma"):
    photo = Image.open(site / f"public/samples/example_{name}.jpg").convert("RGB")
    r = predict_json(run, None, photo, run.threshold, 0.5)
    side = min(photo.size) * 224 / 255  # Resize(255) + CenterCrop(224)
    x, y = (photo.width - side) / 2, (photo.height - side) / 2
    photo.resize((720, 720), Image.LANCZOS, box=(x, y, x + side, y + side)).save(
        site / f"public/samples/{name}_photo.jpg", quality=88)
    (site / f"public/samples/{name}_heat.png").write_bytes(base64.b64decode(r["heatUrl"].split(",")[1]))
    out[name] = {"predicted": r["predicted"], "triage": {k: round(v, 3) for k, v in r["triage"].items()}}
(site / "src/data/examples.json").write_text(json.dumps(out, indent=2) + "\n")
print(json.dumps(out, indent=1))
