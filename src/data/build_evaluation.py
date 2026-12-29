"""Copy the figures the site quotes out of medai's results files, so none is typed by hand.

    python src/data/build_evaluation.py <medai checkout>
"""
import json, pathlib, subprocess, sys

ev = pathlib.Path(sys.argv[1]) / "results/eval"
load = lambda n: json.loads((ev / n).read_text())  # noqa: E731
run = "pad_ft_effb0_phoneaug"
t, c = load(f"{run}__pad_ufes_20_test__triage.json"), load(f"{run}__pad_ufes_20_calibration.json")
f, x, b = load(f"{run}__fitzpatrick17k.json"), load(f"{run}__nonlesion_catch.json"), load("browser_export.json")
g = load(f"{run}__skin_gate.json")
tone = load(f"{run}__skin_gate_by_tone.json")["fitzpatrick17k_by_band"]
kinds = load(f"{run}__pad_ufes_20_test__by_type.json")["by_type"]
again = load(f"{run}__pad_ufes_20_test__retake.json")
sisters = load("pad_cv_effb0_pooled__by_type.json")["by_type"]["melanoma"]  # every melanoma, tested once by a model that never saw it
how = load(f"{run}__pad_ufes_20_test__subgroups.json")["slices"]["diagnosis_method"]["histopathology"]
h = load(f"{run}__harmless_bar.json")  # the site's rule: "harmless" needs a higher score than other answers
now = h["test"][f"{h['bar']:.2f}"]
# Photos from other clinics (MILK10k), under the site's whole rule. Pinned: the file is on a branch, not yet on medai's main.
# The bar was chosen on the 4,115; the 1,029 were kept aside and scored once with it, so the site quotes those.
COMMIT = "72a2b6e"
m = json.loads(subprocess.check_output(["git", "-C", sys.argv[1], "show", f"{COMMIT}:results/eval/{run}__bar_095_heldout.json"]))
aside, chosen = m["milk10k_heldout_1029"], m["milk10k_train_4115"]
settings = {"clinic": load(f"{run}__wrong_setting.json"), "phone": load("ham_effb0_colab__wrong_setting.json")}
folds = [load(f"pad_cv_effb0_f{k}__pad_cv_f{k}_test__triage.json") for k in range(5)]
out = {
    "source": "medai results/eval, copied by src/data/build_evaluation.py",
    "phone": {
        "run": run, "n": t["n"], "accuracy": t["accuracy"], "accuracyCi": t["bootstrap_95ci"]["overall"]["accuracy"],
        "macroF1": t["macro_f1"], "malignantRecall": t["per_class"]["malignant"]["recall"],
        "malignantRecallCi": t["bootstrap_95ci"]["per_class_recall"]["malignant"],
        "malignantPrecision": t["per_class"]["malignant"]["precision"],
        "groups": t["class_names"], "confusion": t["confusion_matrix"],
        "threshold": c["threshold"], "answered": now["answered"] / now["n"],
        "accuracyAnswered": now["answered_right"] / now["answered"],
        "malignantCaughtOrReferred": now["cancers_flagged_or_unanswered"] / now["n_cancers"],
        "reliability": c["reliability_test"]["after"],
    },
    "harmlessBar": {"bar": h["bar"], **{name: {
        "nPhotos": rows[f"{h['bar']:.2f}"]["n"], "nCancers": rows[f"{h['bar']:.2f}"]["n_cancers"], "nHarmless": rows[f"{h['bar']:.2f}"]["n_harmless"],
        **{when: {"cancers": rows[k]["cancers_told_harmless"], "preCancers": rows[k]["pre_cancers_told_harmless"], "sent": rows[k]["harmless_sent_to_doctor"]}
           for when, k in (("before", f"{h['threshold']:.2f}"), ("after", f"{h['bar']:.2f}"))}}
        for name, rows in (("validation", h["val"]), ("test", h["test"]))}},
    "cancerTypes": [{"type": k, "n": v["n"], "flagged": v["called"]["malignant"]} for k, v in kinds.items() if v["group"] == "malignant"],
    "melanomaFolds": {"n": sisters["n"], "calledHarmless": sisters["called"]["benign"], "saidSo": sisters["answered_harmless"]},
    "otherClinics": {"commit": COMMIT, "n": aside["n"],
                     **{k: {"n": v["n"], "harmless": v["harmless"]["count"], "unsure": v["unsure"]["count"]} for k, v in aside[str(h["bar"])].items()},
                     "chosenOn": {"n": chosen["n"], "melanomas": chosen["0.8"]["melanomas"]["n"],
                                  "before": chosen["0.8"]["melanomas"]["harmless"]["count"], "after": chosen[str(h["bar"])]["melanomas"]["harmless"]["count"]}},
    # Which test answers came from a biopsy. The rest were diagnosed by experts from the photo.
    "biopsied": {"n": how["n"], "cancers": how["n_malignant"], "preCancers": how["class_support"]["indeterminate"],
                 "preCancersCalled": dict(zip(t["class_names"], how["confusion_matrix"][1]))},
    "retake": {"retakes": again["n"] * again["retakes_each"], "changed": again["one_look"]["retakes_changed"],
               "swapped": again["one_look"]["retakes_swapped_harmless_and_cancer"]},
    "crossValidation": {"n": sum(x["n"] for x in folds), "accuracy": [x["accuracy"] for x in folds],
                        "malignantRecall": [x["per_class"]["malignant"]["recall"] for x in folds]},
    "skinTone": [{"group": g, "nMalignant": v["n_malignant"], "malignantRecall": v["malignant_recall"]}
                 for g, v in f["by_group"].items()],
    "textures": {"n": x["dtd_textures"]["n"], "answered": x["dtd_textures"]["answered"]},
    "skinCheck": {"skinAccepted": g["test"]["skin_accepted"], "nSkin": g["n"]["skin_test"],
                  "texturesRejected": g["test"]["held_out_textures_rejected"], "nTextures": g["n"]["textures_test"],
                  "wronglyDoubted": {k: 1 - v["share_accepted"] for k, v in tone.items()}},
    "wrongSetting": {
        **{k: {"n": v["test"][k]["photos"], "noticed": v["test"][k]["flagged"]} for k, v in settings.items()},
        "elsewhere": {"n": settings["clinic"]["extra"]["photos"], "noticed": settings["clinic"]["extra"]["flagged"]},
    },
    "browser": b["runs"],
    "safariCheck": json.loads((pathlib.Path(__file__).parents[2] / "tools/parity/safari.json").read_text()),
    "browserCheck": json.loads((pathlib.Path(__file__).parents[2] / "tools/parity/result.json").read_text()),
}
dest = pathlib.Path(__file__).with_name("evaluation.json")
dest.write_text(json.dumps(out, indent=2) + "\n")
# How often answers were right by how many of the closest cases agreed, counted under the same rule.
known = pathlib.Path(__file__).with_name("cases.json")
cases = json.loads(known.read_text())
assert cases["model"] == h["model_file"], "the closest cases and the harmless bar come from different model files"
cases["byAgreement"], cases["nTest"] = h["test_by_agreement"], now["answered"]
known.write_text(json.dumps(cases, separators=(",", ":")) + "\n")
print(json.dumps(out)[:1800])
