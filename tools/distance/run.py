"""How far away is the camera? Two things for the site, learned and measured on PAD-UFES-20 phone photos.

    python tools/distance/run.py scores OUT.npz --split val [--part 0/2]   # the model on moved photos
    python tools/distance/run.py fit TRAIN.npz... --val VAL.npz...         # -> src/data/distance.json

Nearer is imitated by keeping the middle of a photo, further by shrinking it into plain skin of its
own colour (shaded, or flat with a hard edge), into skin from its own corners, into its own mirror image, or into its edges drawn outward;
that last kind is never learned from, only measured. None shows what distance does
to focus, and the live camera was not tested with real distances.
Run with the medai virtual environment; the photos and the .onnx are not in this repository.
"""
import argparse, json, pathlib, sys, zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

SITE = pathlib.Path(__file__).resolve().parents[2]
PAD = SITE.parent / "medai" / "data" / "pad_ufes_20"
MODEL = SITE / "public" / "models" / "pad_ft_effb0_phoneaug"
META = json.loads(MODEL.with_suffix(".json").read_text())
VIEWS = ["x1", "x0.85", "x0.55", "x0.4", "skin1.5", "skin2", "skin3", "mirror2", "flat2", "flat3", "own2", "own3", "edge2"]
MIDDLE = 0.55  # the share of the photo's middle that is looked at a second time
RISK = {"benign": 0, "indeterminate": 1, "malignant": 2}
BIL = Image.BILINEAR


def view(im, name, rng):
    side = im.width
    if name[0] == "x":
        c = side * float(name[1:])
        a, b = round((side - c) / 2), round((side + c) / 2)
        return im.crop((a, a, b, b))
    how, k = name.rstrip("0123456789."), float(name.lstrip("abcdefghijklmnopqrstuvwxyz"))
    n = round(480 / k)
    p, small = 480 - n, np.asarray(im.resize((n, n), BIL))
    at = slice(p // 2, p // 2 + n)
    if how == "flat":
        out = np.asarray(im.resize((480, 480), BIL))[6, 6] + rng.normal(0, 1, (480, 480, 1)) * rng.uniform(1, 9)
        if rng.random() < 0.5:  # coarser grain
            g = int(rng.integers(2, 6))
            out += np.kron(rng.normal(0, rng.uniform(2, 8), (480 // g + 1,) * 2), np.ones((g, g)))[:480, :480, None]
        out[at, at] = small
        return Image.fromarray(np.clip(out, 0, 255).astype("uint8"))
    if how == "own":  # the calmest corner of the photo, mirrored over and over
        whole, c = np.asarray(im.resize((480, 480), BIL)), 100
        corner = min((whole[y:y + c, x:x + c] for y in (0, 480 - c) for x in (0, 480 - c)), key=lambda q: q.std())
        out = np.pad(corner, ((0, 480 - c), (0, 480 - c), (0, 0)), mode="symmetric").copy()
        ramp = np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * rng.uniform(0.02, 0.15))
        fade = np.clip(np.minimum.outer(ramp, ramp), 0, 1)[..., None]
        out[at, at] = small * fade + out[at, at] * (1 - fade)
        return Image.fromarray(out)
    if how != "skin":
        w = (p // 2, p - p // 2)
        return Image.fromarray(np.pad(small, (w, w, (0, 0)), mode="edge" if how == "edge" else "symmetric"))
    whole = np.asarray(im.resize((480, 480), BIL))
    ring = np.concatenate([x.reshape(-1, 3) for x in (whole[:24], whole[-24:], whole[:, :24], whole[:, -24:])])
    shade = np.asarray(Image.fromarray((rng.random((5, 5)) * 255).astype("uint8")).resize((480, 480), Image.BICUBIC), float)[..., None] / 255 - 0.5
    skin = np.median(ring, 0) + shade * 36 + rng.normal(0, 5, (480, 480, 1))
    ramp = np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * 0.12)
    fade = np.clip(np.minimum.outer(ramp, ramp), 0, 1)[..., None]
    out = skin.copy()
    out[at, at] = small * fade + skin[at, at] * (1 - fade)
    return Image.fromarray(np.clip(out, 0, 255).astype("uint8"))


def scores(a):
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.intra_op_num_threads = 1
    s = ort.InferenceSession(str(MODEL.with_suffix(".onnx")), o, providers=["CPUExecutionProvider"])
    names = [x.name for x in s.get_outputs()]
    risk = np.array([RISK[g] for g in META["triage"]])
    records = {r["isic_id"]: r for r in json.loads((PAD / "metadata.json").read_text())}
    ids = sorted(i for i, v in json.loads((PAD / "splits.json").read_text())["assignment"].items() if v == a.split)
    ids = ids[::2] if a.split == "train" else ids  # half is plenty for 403 numbers
    k, of = map(int, a.part.split("/"))
    ids = ids[k::of]

    def one(i):
        im = Image.open(PAD / "images" / f"{i}.jpg").convert("RGB")
        w = min(im.size)
        l, t = (im.width - w) // 2, (im.height - w) // 2
        im = im.crop((l, t, l + w, t + w))
        im.thumbnail((900, 900))
        rng = np.random.default_rng(zlib.crc32(i.encode()))
        F, T = [], []
        for name in VIEWS:
            def see(z):
                z = z.resize((255, 255), BIL).crop((16, 16, 240, 240))
                z = (np.asarray(z, np.float32) / 255 - np.float32(META["mean"])) / np.float32(META["std"])
                return dict(zip(names, s.run(None, {"image": z.transpose(2, 0, 1)[None]})))
            v = view(im, name, rng)
            r = see(v)
            c = v.width * MIDDLE
            m = r if a.split == "train" else see(v.crop(tuple(round(x) for x in ((v.width - c) / 2,) * 2 + ((v.width + c) / 2,) * 2)))  # only measured
            F.append(np.r_[r["cams"].reshape(-1, 224, 224)[:, 16::32, 16::32].ravel(), r["probs"].ravel(), r["skin"].ravel(), r["ood"].ravel() / 1000])
            T.append([[x["probs"].ravel()[risk == g].sum() for g in range(3)] for x in (r, m)])
        return F, T

    sys.path.insert(0, str(SITE.parent / "medai-work2" / "backend" / "src"))
    from data import labels
    with ThreadPoolExecutor(2) as ex:
        got = list(ex.map(one, ids))
    np.savez(a.out, F=np.float32([g[0] for g in got]), T=np.float32([g[1] for g in got]), y=[RISK[labels.triage_of(records[i])] for i in ids])


def fit(a):
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler
    join = lambda files, k: np.concatenate([np.load(f)[k] for f in files])
    F, V, T, y = join(a.train, "F"), join(a.val, "F"), join(a.val, "T"), join(a.val, "y")
    J = VIEWS.index
    out = {"model": META["version"], "middle": MIDDLE}
    found = {"n": {"fit": len(F), "measured": len(V)}, "flagged": {}}
    groups = {"ok": ["x1", "x0.85"], "near": ["x0.4"], "far": ["skin2", "skin3", "mirror2", "flat2", "flat3", "own2", "own3"]}
    for name in ("near", "far"):
        part = lambda g: np.concatenate([F[:, J(v)] for v in groups[g]])
        neg, pos = np.concatenate([part(g) for g in groups if g != name]), part(name)
        sc = StandardScaler().fit(np.r_[neg, pos])
        lr = LogisticRegression(C=0.002, max_iter=3000, class_weight="balanced").fit(sc.transform(np.r_[neg, pos]), np.r_[np.zeros(len(neg)), np.ones(len(pos))])
        w = lr.coef_[0] / sc.scale_
        b = float(lr.intercept_[0] - (sc.mean_ * w).sum())
        cut = float(np.quantile(V[:, J("x1")] @ w + b, 0.95))  # 5% of good photos are wrongly told to move
        out[name] = {"weights": [float(f"{x:.5g}") for x in w], "bias": round(b - cut, 5)}
        found["flagged"][name] = {v: round(float((V[:, J(v)] @ w + b > cut).mean()), 3) for v in VIEWS}
    def told(t, guard):
        ok = (t[:, 0].argmax(1) == 0) & (t[:, 0, 0] >= 0.8)  # the site's rule when this was measured; it needs 0.95 now
        return ok & (t[:, 1, 1:].sum(1) < 0.5) if guard else ok
    found["told_harmless"] = {v: {k: {g: f"{int(told(T[:, J(v)], on)[y == c].sum())} of {int((y == c).sum())}" for g, c in (("cancers", 2), ("precancers", 1), ("harmless", 0))}
                                  for k, on in (("one look", False), ("with the middle", True))} for v in VIEWS}
    print(json.dumps(found, indent=1))
    if a.write:
        (SITE / "src/data/distance.json").write_text(json.dumps(out) + "\n")
        (pathlib.Path(__file__).parent / "result.json").write_text(json.dumps(found, indent=1) + "\n")


ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
sub = ap.add_subparsers(required=True)
p = sub.add_parser("scores"); p.add_argument("out"); p.add_argument("--split", default="val"); p.add_argument("--part", default="0/1"); p.set_defaults(do=scores)
p = sub.add_parser("fit"); p.add_argument("train", nargs="+"); p.add_argument("--val", nargs="+", required=True); p.add_argument("--write", action="store_true"); p.set_defaults(do=fit)
a = ap.parse_args()
a.do(a)
