import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Layout from "../components/Layout.jsx";
import BodyMap from "../components/BodyMap.jsx";
import CameraGuide, { cameraAvailable, onTouch } from "../components/CameraGuide.jsx";
import { REGIONS } from "../data/bodyRegions.js";
import AnalysingState from "../components/AnalysingState.jsx";
import ServerSettings from "../components/ServerSettings.jsx";
import SymptomPicker from "../components/SymptomPicker.jsx";
import { LOCKED } from "../lib/build.js";
import { getOfferedServer, runPrediction, setServerUrl } from "../lib/predict.js";
import { preloadModel } from "../lib/onDevice.js";
import useEngine from "../lib/useLive.js";
import { keepOriginal, placeSpot, saveScan, useStore } from "../lib/store.js";
import { BASE } from "../lib/base.js";

// Phone photos from the PAD-UFES-20 test split (ISIC_2173198, ISIC_6388655, ISIC_1174207), CC BY,
// Federal University of Espírito Santo. The model never trained on them.
const EXAMPLES = [
  [`${BASE}samples/example_mole.jpg`, "Mole"],
  [`${BASE}samples/example_melanoma.jpg`, "Melanoma"],
  [`${BASE}samples/example_carcinoma.jpg`, "Carcinoma"],
];

function Card({ title, hint, children }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function Detect() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { spots, scans } = useStore();
  const spot = spots.find((s) => s.id === params.get("spot"));
  const previous = spot && scans.find((s) => s.spotId === spot.id);

  const inputRef = useRef(null);
  const cameraApp = useRef(null);
  const here = useRef(true); // still on this page?
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const [file, setFile] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [source, setSource] = useState("phone");
  const [regionChoice, setRegion] = useState(null);
  const [aiming, setAiming] = useState(false);
  const [point, setPoint] = useState(null); // the exact place tapped on the 3D body
  const [symptoms, setSymptoms] = useState({});
  const [forceLow, setForceLow] = useState(false);
  const [error, setError] = useState(null);
  const [offered, setOffered] = useState(getOfferedServer);
  const { mode, serverUrl } = useEngine();
  const region = spot?.region ?? regionChoice;

  // Fetch the model while the visitor is still choosing a photo.
  useEffect(() => {
    if (mode !== "device") return undefined;
    let alive = true;
    preloadModel(source, (v) => alive && setProgress(v))
      .then(() => alive && setProgress(1))
      .catch(() => alive && setProgress(null)); // analysing tries again and reports any problem
    return () => {
      alive = false;
    };
  }, [mode, source]);

  useEffect(() => () => imageUrl && URL.revokeObjectURL(imageUrl), [imageUrl]);

  function accept(next) {
    if (!next) return;
    if (!next.type.startsWith("image/")) {
      setError("That file isn't an image. Choose a JPG or PNG.");
      return;
    }
    setError(null);
    setFile(next);
    setImageUrl(URL.createObjectURL(next));
  }

  // Paste a screenshot or copied photo anywhere on the page.
  useEffect(() => {
    const onPaste = (e) => accept([...(e.clipboardData?.files ?? [])][0]);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  async function useExample(url) {
    try {
      const blob = await (await fetch(url)).blob();
      accept(new File([blob], url.split("/").pop(), { type: blob.type }));
      setSource("phone");
    } catch {
      setError("The example could not be loaded.");
    }
  }

  async function analyse() {
    if (!file) return;
    setError(null);
    setBusy(true);
    window.scrollTo(0, 0);
    try {
      const [result] = await Promise.all([
        runPrediction(file, { source, forceLowConfidence: forceLow, onProgress: setProgress }),
        new Promise((r) => setTimeout(r, 1800)), // long enough to read what is happening
      ]);
      Object.assign(result, { region, point: spot?.region ? (spot.point ?? null) : point, symptoms, spotId: spot?.id ?? null });
      if (!result.photoUrl && !result.cropUrl) result.photoUrl = await toDataUrl(file);
      await saveScan(result);
      keepOriginal(result.id, file);
      if (spot && !spot.region && region) await placeSpot(spot.id, region, point ?? null);
      if (here.current) navigate(`/result/${result.id}`); // otherwise it waits in Your scans
    } catch (e) {
      setBusy(false);
      setError(
        mode === "server"
          ? `The model server did not answer (${e?.message ?? "unknown error"}). Check its address below.`
          : (e?.message ?? "Something went wrong. Please try again."),
      );
    }
  }

  if (busy) {
    return (
      <Layout>
        <AnalysingState imageUrl={imageUrl} progress={mode === "device" ? progress : null} mode={mode} />
      </Layout>
    );
  }

  return (
    <Layout wide>
      <h1 className="text-3xl font-bold tracking-tight">{spot ? `New photo of ${spot.name}` : "Check a skin spot"}</h1>
      <p className="mt-2 text-base text-muted">
        {
          {
            device: "One photo of one spot. It's checked on this device and never uploaded.",
            server: `One photo of one spot. It will be sent to ${hostOf(serverUrl)}.`,
            simulation: "One photo of one spot.",
          }[mode]
        }
      </p>

      {offered && (
        <div className="mt-5 rounded-xl border border-prompt/30 bg-prompt-wash p-4" role="alert">
          <p className="font-semibold text-prompt">This link wants to use another model server</p>
          <p className="mt-1 text-sm">
            Your photos would be sent to <b className="break-all">{hostOf(offered)}</b>. Only accept if you know who runs it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOffered("")}
              className="min-h-11 rounded-md bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-dark"
            >
              No, keep photos here
            </button>
            <button
              type="button"
              onClick={() => {
                setServerUrl(offered);
                setOffered("");
              }}
              className="min-h-11 rounded-md border border-line px-4 text-sm font-medium hover:bg-ground"
            >
              Use that server
            </button>
          </div>
        </div>
      )}

      {mode === "simulation" && (
        <p className="mt-5 rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm" role="status">
          <span className="font-semibold text-prompt">Simulation.</span> This copy of the site has no trained model, so results are made up.
        </p>
      )}

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
        <div className="lg:sticky lg:top-20">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              accept(e.dataTransfer.files?.[0]);
            }}
            className={`overflow-hidden rounded-2xl border-2 transition-colors ${
              dragging ? "border-accent bg-accent-wash" : imageUrl ? "border-line bg-surface" : "border-dashed border-line bg-surface"
            }`}
          >
            {imageUrl ? (
              <img src={imageUrl} alt="The photo you chose" className="max-h-96 w-full object-contain" />
            ) : (
              <span className="flex flex-col items-center gap-3 px-6 pb-2 pt-10 text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-accent-wash text-accent-dark">
                  <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
                    <circle cx="12" cy="13" r="3.5" />
                  </svg>
                </span>
                <span className="text-sm text-muted">Good light, in focus, with skin showing all round the spot</span>
              </span>
            )}
            {/* Two buttons, because many phones answer a plain file button with the gallery only. */}
            <div className={`flex flex-wrap gap-2 p-4 ${imageUrl ? "border-t border-line" : "pb-8"}`}>
              {(cameraAvailable() || onTouch()) && (
                <button type="button" onClick={() => (cameraAvailable() ? setAiming(true) : cameraApp.current?.click())} className={`min-h-12 flex-1 whitespace-nowrap rounded-lg px-4 font-semibold ${imageUrl ? "border border-line text-accent-dark hover:bg-ground" : "bg-accent text-on-accent hover:bg-accent-dark"}`}>
                  {imageUrl ? "Take another" : "Take a photo"}
                </button>
              )}
              <button type="button" onClick={() => inputRef.current?.click()} className="min-h-12 flex-1 whitespace-nowrap rounded-lg border border-line px-4 font-semibold text-accent-dark hover:bg-ground">
                {imageUrl ? "Choose another" : "Choose a photo"}
              </button>
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Photo of the spot"
            onChange={(e) => {
              accept(e.target.files?.[0]);
              e.target.value = ""; // so choosing the same file again still counts
            }}
          />

          {/* The phone's own camera app, for when the browser can't or may not use the camera. */}
          <input
            ref={cameraApp}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            aria-label="Photo of the spot, from the camera app"
            onChange={(e) => {
              accept(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {aiming && (
            <CameraGuide
              previous={previous ? (previous.photoUrl ?? previous.cropUrl) : null}
              live={mode === "device" && source === "phone"}
              onClose={() => setAiming(false)}
              onCameraApp={() => cameraApp.current?.click()}
              onPhoto={(photo) => {
                setAiming(false);
                accept(photo);
              }}
            />
          )}

          {!imageUrl && !spot && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
              No photo to hand? Try an example:
              {EXAMPLES.map(([url, label]) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => useExample(url)}
                  className="flex min-h-11 items-center gap-2 rounded-full border border-line py-1 pe-4 ps-1.5 font-medium text-ink hover:bg-surface"
                >
                  <img src={url} alt="" className="size-8 rounded-full object-cover" />
                  {label}
                </button>
              ))}
            </div>
          )}

          {previous && !imageUrl && (
            <div className="mt-3 flex items-center gap-3 text-sm text-muted">
              <img src={previous.photoUrl ?? previous.cropUrl} alt="Your last photo of this spot" className="size-20 rounded-lg object-cover" />
              Match your last photo: same distance, same angle, same light. It makes changes easier to see.
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-md border border-urgent/30 bg-urgent-wash px-3 py-2 text-sm text-urgent">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={!file || !mode}
            onClick={analyse}
            className="mt-4 hidden min-h-12 w-full items-center justify-center rounded-lg bg-accent px-6 text-base font-semibold text-on-accent transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted lg:flex"
          >
            Check this photo
          </button>
        </div>

        <div className="flex flex-col gap-5">
          <Card title="Have you noticed anything?" hint="Optional. Growing, changing, bleeding or painful spots need a doctor whatever the photo shows.">
            <SymptomPicker value={symptoms} onChange={setSymptoms} />
          </Card>

          {spot?.region ? (
            <Card title="Where it is">
              <p className="text-sm text-muted">{REGIONS[spot.region]?.label}</p>
            </Card>
          ) : (
            <Card title="Where on the body is it?" hint="Optional. Helps you find this spot again later.">
              <BodyMap value={region} point={point} onChange={(id, at) => { setRegion(id); setPoint(at); }} />
            </Card>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium">What took the photo?</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 ring-1 ring-line">
              {[
                ["phone", "A phone or camera"],
                ["dermatoscope", "A clinic skin magnifier"],
              ].map(([value, label]) => (
                <label
                  key={value}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                    source === value ? "bg-accent-wash text-accent-dark ring-1 ring-accent/40" : "text-muted hover:bg-ground"
                  }`}
                >
                  <input type="radio" name="source" value={value} checked={source === value} onChange={() => setSource(value)} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {!LOCKED && <ServerSettings mode={mode} serverUrl={serverUrl} forceLow={forceLow} onForceLow={setForceLow} />}
        </div>
      </div>

      {file && (
        <div className="sticky bottom-0 -mx-4 mt-6 border-t border-line bg-ground/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
          <button
            type="button"
            disabled={!mode}
            onClick={analyse}
            className="flex min-h-12 w-full items-center justify-center rounded-lg bg-accent px-6 text-base font-semibold text-on-accent hover:bg-accent-dark"
          >
            Check this photo
          </button>
        </div>
      )}
    </Layout>
  );
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function toDataUrl(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(file);
  });
}
