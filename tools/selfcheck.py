"""The known answers the site checks each model against on every device (src/lib/engine/selfCheck.js).

    ../medai/.venv/bin/python tools/selfcheck.py

Run it after a new model file. Scores a fixed pattern with ONNX Runtime in Python.
"""
import json
import pathlib

import numpy as np
import onnxruntime as ort

ROOT = pathlib.Path(__file__).resolve().parents[1]


def pictures(size):
    y, x, c = np.mgrid[0:size, 0:size, 0:3]
    middle = (x - 112) ** 2 + (y - 112) ** 2 < 2500
    return {"busy": (x * 7 + y * 13 + c * 31 + ((x * y) >> 3)) & 255,
            "spot": np.where(middle, 70 + c * 10 + ((x * 7 + y * 13) & 31), 180 - c * 25 + ((x * 5 + y * 3) & 15))}


TOLERANCE = 0.01
out = {"tolerance": TOLERANCE, "models": {}}
for meta_file in sorted((ROOT / "public" / "models").glob("*.json")):
    meta = json.loads(meta_file.read_text())
    session = ort.InferenceSession(str(meta_file.with_suffix(".onnx")), providers=["CPUExecutionProvider"])

    def score(rgb, wrong=1.0):
        x = ((rgb / 255 - meta["mean"]) / meta["std"]).transpose(2, 0, 1)[None].astype(np.float32)
        return session.run(["probs"], {"image": x * np.float32(wrong)})[0].ravel()

    # Some pictures get "100% sure" whatever happens, and would miss a fault. Keep the most sensitive.
    shift = {k: float(np.abs(score(p) - score(p, 1.05)).max()) for k, p in pictures(meta["imageSize"]).items()}
    best = max(shift, key=shift.get)
    if shift[best] < 2 * TOLERANCE:
        raise SystemExit(f"{meta['run']}: no picture notices a 5% error ({shift}); add a better one here and in selfCheck.js")
    probs = [round(float(p), 6) for p in score(pictures(meta["imageSize"])[best])]
    out["models"][meta["version"]] = {"picture": best, "probs": probs}
    print(meta["run"], meta["version"], best, f"a 5% error moves it by {shift[best]:.3f}", probs)
(ROOT / "src" / "data" / "selfcheck.json").write_text(json.dumps(out, indent=1) + "\n")
