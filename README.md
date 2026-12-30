# SpotScope: the website

Photograph a skin spot and see what it most likely is, why the model thinks so, and what to do
next. The trained model runs **on the visitor's own device**, so the photo is never uploaded.

Final-year project at MLR Institute of Technology. A first check, not a diagnosis.

## Run it

```bash
npm install
npm run dev        # http://localhost:5180
```

### Publish it

Live at https://praneethnarne.github.io/medai-mockup/. To update it, commit, then run `sh tools/publish.sh`.
It runs every test, builds here, checks the build in a real Chrome, adds it to the `gh-pages` branch and
checks the live site too. Don't let a host build from this branch: it would have no models.

To undo a release, `sh tools/rollback.sh` lists the published versions and `sh tools/rollback.sh <version>`
puts one back. `/version.json` says which source commit and models are live.

### Get the model files

The two `.onnx` files (11 MB each) are **not on the source branches**, because their weights come partly from
photos licensed CC BY-NC. Without them the site still opens, but it says "Simulation" on every
screen and its results are made up. To get the published ones, run `sh tools/get-models.sh`.

To make them again, from a `medai` checkout that has the trained runs:

```bash
# needs medai PRs 72 and 74 merged
python backend/src/eval/export_browser.py --runs pad_ft_effb0_phoneaug ham_effb0_colab \
  --collections pad_ufes_20 ham10000 --out ../medai-mockup/public/models
# needs medai PR 82: the known cases, and the output that places a photo among them
python backend/src/eval/similar_cases.py \
  --onnx ../medai-mockup/public/models/pad_ft_effb0_phoneaug.onnx --site ../medai-mockup
# needs medai PR 85: each model notices a photo of the other kind.
# This changes the version: copy the phone model's new one into src/data/cases.json and src/data/inside.json
python backend/src/eval/wrong_setting.py --write \
  --onnx ../medai-mockup/public/models/pad_ft_effb0_phoneaug.onnx
python backend/src/eval/wrong_setting.py --write --model-for clinic \
  --onnx ../medai-mockup/public/models/ham_effb0_colab.onnx
# then, here: the known answers each device must get right before the model may be used
python tools/selfcheck.py
```

Tested in Chrome and in Safari's engine on a Mac (`tools/safari/drive.swift`). Not on a real phone, and not in Firefox.

## What it does

- **Answers, or says it can't.** No answer when the score is too low, the photo is unlike anything
  in training, or it is blank. If a photo may not be skin, a caution is shown beside the result: that
  check wrongly doubts darker skin more often, so it never hides an answer.
- **Notices the wrong setting.** A clinic magnifier photo sent as a phone photo, or the other way
  round, gets a warning and a one-press recheck with the right model.
- **Shows why, in 3D.** The photo rises where the model looked (Grad-CAM for the actual prediction).
- **Compares it with real cases.** The five closest of 243 photos with a known diagnosis, and a 3D map
  of them all at `/cases`. They explain the answer or add doubt to it, and never change the advice.
  When most of the five disagree, answers were right far less often, and the page says so.
- **Opens the model up.** `/inside` follows a photo through the network in 3D, with its real signals
  at five stages. After a new model file, run `../medai/.venv/bin/python tools/inside.py ../medai`.
- **Says what to do.** When the likeliest type, the risk group and the reported symptoms disagree,
  the most cautious one sets the advice (`src/lib/triage.js`).
- **Remembers where it is.** Turn a 3D body and tap the place; saved spots show as pins on it, most
  serious first. Without WebGL, flat versions are used.
- **Helps with the photo.** "Take a photo" opens a camera with a circle, which is what the photo keeps (cut to the square round it), and a small ring in it for the spot. It says what to change (light, focus, too close, too far) and the shutter waits until it looks right (not for "too dark" or "too far", which are wrong more often on darker skin); after 8 seconds the photo can be taken anyway. If the browser can't use the camera, it offers the phone's own camera app.
  It needs https or localhost, so it won't show on a phone opening `http://<this computer>:5180`.
- **Follows a spot over time**, with a slider between two photos and a calendar reminder. An earlier
  warning is never cancelled by a milder newer photo.
- **Prints a one-page summary** for a doctor.
- **Works offline** once the model is on the device: open Check a spot or the talk once (production build only).
  After the first check it also fetches the model for the other photo type (11 MB more, not on data saver), so a recheck works offline.
- **Talk mode** at `/present`: the project as slides, with the live model and the 3D views. Arrow keys, space or a clicker; F for full screen.
- **Shows its own test results**, weak spots included, on `/about`.

Scans stay in the tab only (reopening a closed tab can bring them back) unless "Keep my scans on this device" is on. They can be saved
to a file and added on another device (`src/lib/backup.js`), encrypted if you give a password.

## Safety and privacy, enforced and tested

- **The photo stays on the device.** Nothing in the code sends it. As a second lock, the published build tells
  the browser to refuse requests to other addresses (`POLICY` in `vite.config.js`), from the page and from the
  worker that runs the model. It therefore can't use a model server; a plain `npm run build` can. What this
  doesn't stop: a link that opens another page with data in its address, or changed code in `sw.js`.
- **The model proves itself first.** On each device it scores a known picture. If the scores are off
  by more than 0.01 from the same file in Python, it gives no answers there (`src/lib/engine/selfCheck.js`).
- **Every result says what made it:** the model file's fingerprint and the site's commit, under
  Technical details and on the page for the doctor.

## Where things are

| | |
|---|---|
| `src/lib/engine/` | The model, photo preparation and answer rules, run in a Web Worker |
| `src/lib/triage.js` | The safety rules. Tested in `tests/` |
| `src/lib/bodyShape.js` | The 3D body, shaped in code. `npm run body` rewrites `src/assets/body.bin` |
| `src/lib/cases.js` | The closest known cases. `src/data/cases.json` and `src/assets/cases.webp` are made by `medai` |
| `src/components/*Scene.js` | The three 3D scenes (three.js), loaded only when shown |
| `src/lib/store.js` | Scans and tracked spots |
| `src/lib/predict.js` | Chooses the source: a connected server, this device, or the simulation |
| `src/lib/mockPredict.js` | The only file that makes results up |
| `src/data/conditions.js` | Care advice. No drug names or doses, enforced by a test |
| `src/data/evaluation.json` | Figures shown on the site, copied from `medai` by `build_evaluation.py` |
| `tools/parity/` | Compares the browser with Python, photo by photo |

## Check it

```bash
npm test              # the parts
npm run build:pages   # the site as published
npm run check         # the whole of it in a real Chrome: every page, a scan, privacy, offline
```

GitHub runs all of this on every push (`.github/workflows/site.yml`).

After changing the model or anything in `src/lib/engine/`, repeat the browser comparison: make a
folder with `tools/parity/reference.py`, start the dev server with `PARITY_DIR` set to it, open
`/tools/parity/index.html`, and save the JSON it shows as `tools/parity/result.json`. Then refresh the
figures with `python src/data/build_evaluation.py ../medai` (needs medai PRs 72 and 75 merged, and its branch `non-spots-table` fetched).

## Using a model server instead

Start `python backend/src/demo/app.py --run pad_ft_effb0_phoneaug` in `medai`, then paste its address
under "Model server" on the scan page. Photos are then sent to that server. A link with `?api=<address>`
asks first. The published site has this turned off.

## Known limits

- There are no accounts. The old sign-in and sign-up addresses go to the front page.
- The camera's photo is only the middle 58% of the camera's picture, so that small spots don't end up too small. Someone who fills the whole circle with a spot instead of the small ring gets the view called "x0.55" in `tools/distance/result.json`: on 308 validation photos, 1 of 136 cancers and 3 of 99 pre-cancers were called harmless there (none in the photos as taken), and 34 instead of 44 of 73 harmless spots (counted when "harmless" needed 80%; it needs 95% now, which is stricter).
- On photos from other clinics (MILK10k) the phone model does much worse than on its own source: the accuracy page gives the figures (medai `results/eval/pad_ft_effb0_phoneaug__bar_095_heldout.json`, commit 72a2b6e). They come from Python with the site's two rules for "harmless", not from the browser.
- The camera opens on a real phone. Its advice on distance was learned from photos made to look nearer or further, not from real distances: it misses more than half of the photos that are too close and some that are too far, and about 1 in 20 good views is told to move (`tools/distance/result.json`).
- "Move closer" appears more often on darker skin: on 28.5% of SCIN photos of skin types V-VI and 21.8% of types I-II. Seen from nearer, 38.0% and 21.6% of those still get it (medai `results/eval/far_check_by_tone.json`), so it only advises. The blur, brightness and "too close" limits show no such gap.
- On a first visit the shutter also waits for the model to download, for 8 seconds at most.
- From too far away the model overlooks cancers. A "harmless" must therefore also hold for the middle of the photo, for chosen photos too. That stops most of these mistakes, not all, and turns some rightly harmless answers into "not sure".
- It flags fewer cancers on darker skin, and it can't judge whether a spot has changed.
- Some pictures that aren't skin still get an answer.

Photos: PAD-UFES-20, Federal University of Espírito Santo (CC BY); HAM10000 (CC BY-NC).
