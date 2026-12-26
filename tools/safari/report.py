"""Writes tools/parity/safari.json from two runs of drive.swift against the parity server (5190).

    drive http://localhost:5190/tools/parity/index.html 800 600 tools/safari/parity.js /tmp/p > parity.txt
    drive http://localhost:5190/tools/parity/none.html 400 300 tools/safari/accuracy.js /tmp/a > accuracy.txt
    ../medai/.venv/bin/python tools/safari/report.py ../medai parity.txt accuracy.txt
"""
import json
import pathlib
import sys

medai, parity, accuracy = map(pathlib.Path, sys.argv[1:4])
sys.path.insert(0, str(medai.resolve() / "backend/src"))
from data import labels  # noqa: E402
from data.dataset import ISICDataset  # noqa: E402

GROUP = {"mel": "malignant", "bcc": "malignant", "scc": "malignant", "akiec": "indeterminate"}
text = parity.read_text()
run = json.JSONDecoder().raw_decode(text[text.index("{"):])[0]
scores = json.JSONDecoder().raw_decode(accuracy.read_text())[0]
count = {who: {"right": 0, "cancersFlagged": 0, "cancersCalledHarmless": 0} for who in ("safari", "python")}
n = cancers = 0
for record in ISICDataset("pad_ufes_20", "test", target="lesion_type", image_size=224).records:
    row, truth = scores[f"{record['isic_id']}.jpg"], labels.triage_of(record)
    n, cancers = n + 1, cancers + (truth == "malignant")
    python = dict.fromkeys(labels.TRIAGE, 0.0)
    for kind, p in row["python"].items():
        python[GROUP.get(kind, "benign")] += p
    for who, triage in (("safari", row["triage"]), ("python", python)):
        top = max(triage, key=triage.get)
        count[who]["right"] += top == truth
        count[who]["cancersFlagged"] += truth == top == "malignant"
        count[who]["cancersCalledHarmless"] += truth == "malignant" and top == "benign"
out = {k: run[k] for k in ("date", "photos", "sameTopType", "sameVerdict", "maxProbDiff")}
out = {"what": "Safari's engine vs Python, written by tools/safari/report.py", **out, "report": run["report"],
       "phoneTest": {"n": n, "cancers": cancers, **count}}
dest = pathlib.Path(__file__).resolve().parents[1] / "parity/safari.json"
dest.write_text(json.dumps(out, indent=2) + "\n")
print(json.dumps({k: v for k, v in out.items() if k != "report"}, indent=1))
