import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import sheet from "../assets/cases.webp";
import CasesMap from "../components/CasesMap.jsx";
import { Bar, Dots, GROUPS, SKIN } from "../components/Figures.jsx";
import InsideView from "../components/InsideView.jsx";
import { GROUP, useCases } from "../components/KnownCases.jsx";
import Relief from "../components/Relief.jsx";
import { CONDITIONS, TRIAGE } from "../data/conditions.js";
import e from "../data/evaluation.json";
import inside from "../data/inside.json";
import { cutOut, gotWrong } from "../lib/cases.js";
import { onDeviceAvailable, predictOnDevice, preloadModel } from "../lib/onDevice.js";
import { HARMLESS_BAR, RISK_OF_TYPE, barFor, statusOf } from "../lib/triage.js";
import useEngine from "../lib/useLive.js";
import { STEPS } from "./Inside.jsx";
import { BASE } from "../lib/base.js";

const p = e.phone;
const pct = (v) => `${Math.round(v * 100)}%`;
const cancerRow = p.confusion[p.groups.indexOf("malignant")];
const cancers = cancerRow.reduce((a, b) => a + b, 0);
const called = (g) => cancerRow[p.groups.indexOf(g)];
const melanoma = e.cancerTypes.find((t) => t.type === "melanoma");

const H = "text-balance text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl xl:text-6xl";
const P = "max-w-2xl text-xl text-muted sm:text-2xl";
const two = "grid w-full items-center gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-14";

function Opening() {
  const { mode } = useEngine();
  return (
    <div className={two}>
      <div>
        <p className="bg-gradient-to-r from-accent-dark to-sky-400 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent sm:text-8xl">SpotScope</p>
        <h1 className={`mt-6 ${H}`}>A first check for a worrying skin spot</h1>
        <p className={`mt-6 ${P}`}>{mode === "device" ? "It runs on your own device. The photo never leaves it." : "It says what the spot most likely is, and what to do next."}</p>
      </div>
      <Relief photo={`${BASE}samples/melanoma_photo.jpg`} heat={`${BASE}samples/melanoma_heat.png`} alt="A dark, uneven spot, raised where the model looked." />
    </div>
  );
}

const QUIZ = [["mole", "Ordinary mole", "benign"], ["melanoma", "Melanoma", "malignant"], ["carcinoma", "Basal cell carcinoma", "malignant"]];
function Quiz({ part }) {
  return (
    <div className="w-full">
      <h1 className={H}>{part ? "Two of them" : "Which of these is cancer?"}</h1>
      <ul className="mt-10 grid grid-cols-3 gap-4 sm:gap-8">
        {QUIZ.map(([id, name, risk]) => (
          <li key={id}>
            <img src={`${BASE}samples/${id}_photo.jpg`} alt={part ? name : "A skin spot"} className={`aspect-square max-h-[50vh] w-full rounded-2xl object-cover ${part ? `ring-4 ${risk === "malignant" ? "ring-urgent" : "ring-accent"}` : ""}`} />
            <p className={`mt-4 text-lg font-semibold sm:text-2xl ${part ? "" : "invisible"}`}>{name}<span className="block text-base font-normal text-muted sm:text-lg">{GROUPS[risk][0]}</span></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The real model, run in front of the audience on the photo they just saw. */
function Live({ part }) {
  const [state, setState] = useState({ is: "waiting" });
  useEffect(() => {
    if (!part) return setState({ is: "waiting" });
    let here = true;
    setState({ is: "running" });
    (async () => {
      if (!(await onDeviceAvailable())) throw new Error("This copy of the site has no model to run.");
      const photo = await (await fetch(`${BASE}samples/example_melanoma.jpg`)).blob();
      return predictOnDevice(new File([photo], "photo.jpg", { type: photo.type }));
    })().then((result) => here && setState({ is: "done", result }), (err) => here && setState({ is: "failed", why: err.message }));
    return () => (here = false);
  }, [part]);
  const r = state.result;
  const sure = Boolean(r) && statusOf(r) === "answer";
  const c = sure && CONDITIONS[r.predicted];
  return (
    <div className={two}>
      <div className={`relative mx-auto w-full max-w-[56vh] overflow-hidden rounded-3xl ${state.is === "running" ? "scan" : ""}`}>
        <img src={`${BASE}samples/melanoma_photo.jpg`} alt="A dark, uneven spot" className="block aspect-square w-full object-cover" />
      </div>
      <div aria-live="polite">
        <h1 className={H}>{r ? (sure ? c.name : "It isn't sure") : "Now the model's turn"}</h1>
        {state.is === "waiting" && <p className={`mt-6 ${P}`}>Live, on this computer. Nothing is sent anywhere.</p>}
        {state.is === "running" && <p className={`mt-6 ${P}`}>Checking</p>}
        {state.is === "failed" && <p className={`mt-6 ${P}`}>It couldn't run here. {state.why}</p>}
        {r && (
          <>
            {sure && <p className="mt-6 text-3xl font-bold text-urgent">{TRIAGE[c.triage].label}</p>}
            {r.triage && <p className={`mt-4 ${P}`}>Score for cancer {pct(r.triage.malignant)}. It only answers above {pct(barFor(r))}.</p>}
            {Number.isFinite(r.inferenceMs) && <p className={`mt-4 ${P}`}>It took {(r.inferenceMs / 1000).toFixed(2)} seconds, on this computer.</p>}
          </>
        )}
      </div>
    </div>
  );
}

const PHOTO = inside.photos.melanoma;
const SCORES = Object.entries(PHOTO.scores).map(([type, value]) => ({ type, value, risk: RISK_OF_TYPE[type] })).sort((a, b) => b.value - a.value);
function Steps({ part, move }) {
  return (
    <div className="grid w-full items-center gap-6 lg:grid-cols-[1.7fr_1fr] lg:gap-12">
      <div className="relative h-[42vh] lg:h-[68vh]"><InsideView photo="melanoma" step={part} scores={SCORES} onSwipe={move} /></div>
      <div aria-live="polite">
        <p className="text-lg text-muted">Inside the model, {part + 1} of {STEPS.length}</p>
        <h1 className="mt-2 text-balance text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">{STEPS[part].title}</h1>
        <p className="mt-5 text-xl text-muted sm:text-2xl">{STEPS[part].text(CONDITIONS[PHOTO.predicted].name.toLowerCase(), SCORES[0].value)}</p>
      </div>
    </div>
  );
}

const VIEWS = [
  { title: "Real cases, sorted by the model", text: (d) => `${d.cases.length} photos with a known diagnosis. The more alike two look to the model, the closer they sit.`, test: () => true },
  { title: "Cancers gather together", text: () => "It was never trained on these photos. It places them by how they look to it.", test: (c) => RISK_OF_TYPE[c.type] === "malignant" },
  { title: "And these it got wrong", text: (d) => `${d.cases.filter((c) => gotWrong(c, d)).length} of them. Showing the mistakes is part of the point.`, test: gotWrong },
];
function RealCases({ part }) {
  const data = useCases();
  const [flat, setFlat] = useState(false);
  const onFlat = useCallback(() => setFlat(true), []);
  const { title, text, test } = VIEWS[part];
  const looks = useMemo(() => data?.cases.map((c) => (test(c, data) ? 1 : 0)), [data, test]);
  return (
    <div className={two}>
      <div aria-live="polite">
        <h1 className={H}>{title}</h1>
        <p className={`mt-6 ${P}`}>{data && text(data)}</p>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-lg text-muted">
          {Object.entries(GROUP).map(([id, g]) => <li key={id} className="flex items-center gap-2"><span aria-hidden="true" className={`size-3 rounded-full ${g.dot}`} />{g.label}</li>)}
        </ul>
      </div>
      {flat ? (
        <div className="grid grid-cols-10 gap-1">{looks?.flatMap((on, i) => (on ? [<span key={i} className="aspect-square rounded" style={cutOut(i, data, sheet)} />] : [])).slice(0, 80)}</div>
      ) : <CasesMap data={data} looks={looks} onFlat={onFlat} controls={false} className="h-[45vh] w-full lg:h-[72vh]" />}
    </div>
  );
}

function Results() {
  return (
    <div className="grid w-full items-center gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-16">
      <div>
        <h1 className={H}>{called("malignant")} of {cancers} cancers caught</h1>
        <p className={`mt-6 ${P}`}>On {p.n} new phone photos from the same source it learned from, it named the right risk group {pct(p.accuracy)} of the time.</p>
        <p className="mt-6 text-2xl font-bold text-ink sm:text-3xl">It called {called("benign")} cancers harmless.</p>
        <p className={`mt-2 ${P}`}>That is why it can't replace a doctor.</p>
      </div>
      <div className="flex flex-col gap-6">
        {["malignant", "indeterminate", "benign"].map((g) => <Dots key={g} truth={g} big />)}
      </div>
    </div>
  );
}

function Weak() {
  return (
    <div className="w-full">
      <h1 className={H}>Where it falls short</h1>
      <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="text-2xl font-bold sm:text-3xl">It misses more on darker skin</h2>
          <div className="mt-6 flex flex-col gap-5">{e.skinTone.map((s) => <Bar key={s.group} label={SKIN[s.group]} value={s.malignantRecall} big note={`Of ${s.nMalignant} cancers, share flagged`} />)}</div>
          <p className="mt-4 text-lg text-muted">Measured on photos from online atlases, which are harder.</p>
        </div>
        <div className="flex flex-col gap-8">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">It can miss a melanoma</h2>
            <p className="mt-3 text-xl text-muted">It flagged {melanoma.flagged} of {melanoma.n} in the test, but five models trained the same way called {e.melanomaFolds.calledHarmless} of {e.melanomaFolds.n} harmless. On photos from other clinics it called {e.otherClinics.melanomas.harmless} of {e.otherClinics.melanomas.n} melanomas harmless. Nearly all those spots had been biopsied, so they are harder.</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">A second photo can change the answer</h2>
            <p className="mt-3 text-xl text-muted">{pct(e.retake.changed)} of slightly altered copies got another answer. {e.retake.swapped} of {e.retake.retakes.toLocaleString()} went between harmless and cancer.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const RULES = [
  ["Not sure? It says so.", `Below ${pct(p.threshold)} it gives no answer and sends you to a doctor. To say harmless it needs ${pct(HARMLESS_BAR)}.`],
  ["Symptoms beat the photo.", "Bleeding, growing, changing or painful always means see a doctor."],
  ["A warning stays.", "A milder new photo never cancels an earlier warning."],
];
function Safety() {
  return (
    <div className="w-full">
      <h1 className={H}>When signals disagree, the cautious one wins</h1>
      <ol className="mt-12 grid gap-8 lg:grid-cols-3 lg:gap-12">
        {RULES.map(([title, text]) => <li key={title}><h2 className="text-2xl font-bold sm:text-3xl">{title}</h2><p className="mt-3 text-xl text-muted">{text}</p></li>)}
      </ol>
      <p className={`mt-12 ${P}`}>With those referrals counted, {pct(p.malignantCaughtOrReferred)} of the test cancers were flagged or sent to a doctor.</p>
    </div>
  );
}

function Closing() {
  return (
    <div className={two}>
      <div>
        <h1 className={H}>Try it on your own skin</h1>
        <p className={`mt-6 ${P}`}>It is a first check, not a diagnosis.</p>
        <div className="mt-10 flex flex-wrap items-center gap-6">
          <Link to="/detect" className="flex min-h-14 items-center rounded-full bg-accent px-8 text-xl font-semibold text-on-accent glow hover:bg-accent-dark">Check a spot</Link>
          <Link to="/about" className="flex min-h-11 items-center text-lg font-medium text-accent-dark hover:underline">Every test result</Link>
        </div>
        <p className="mt-10 text-sm text-muted">Photos: PAD-UFES-20 (CC BY 4.0), never seen in training.</p>
      </div>
      <Relief photo={`${BASE}samples/mole_photo.jpg`} heat={`${BASE}samples/mole_heat.png`} alt="An ordinary mole, raised where the model looked." />
    </div>
  );
}

// parts: how many times "next" stays on the slide before moving on.
const SLIDES = [
  { id: "opening", Slide: Opening }, { id: "quiz", Slide: Quiz, parts: 2 }, { id: "live", Slide: Live, parts: 2 },
  { id: "inside", Slide: Steps, parts: STEPS.length }, { id: "cases", Slide: RealCases, parts: VIEWS.length },
  { id: "results", Slide: Results }, { id: "safety", Slide: Safety }, { id: "weak", Slide: Weak }, { id: "closing", Slide: Closing },
];
const STOPS = SLIDES.flatMap(({ parts = 1 }, slide) => Array.from({ length: parts }, (_, part) => ({ slide, part })));

const stopFrom = (hash) => {
  const n = Number(hash.slice(1));
  return Number.isInteger(n) && n >= 1 && n <= STOPS.length ? n - 1 : 0;
};

const NEXT = ["ArrowRight", "PageDown", " "];
const BACK = ["ArrowLeft", "PageUp"];
const btn = "min-h-11 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface hover:text-ink disabled:opacity-40";

/** The project as a talk. Arrow keys, space or a clicker move it on. */
export default function Present() {
  // The place in the talk is in the address, so a reload or coming back from a demo keeps it.
  const { hash } = useLocation();
  const navigate = useNavigate();
  const at = stopFrom(hash);
  const here = useRef(at);
  here.current = at;
  const main = useRef(null);
  const move = useCallback((by) => {
    const to = Math.min(STOPS.length - 1, Math.max(0, here.current + by));
    here.current = to; // two quick presses count as two
    navigate(`#${to + 1}`, { replace: true });
  }, [navigate]);
  const { slide, part } = STOPS[at];
  const { id, Slide } = SLIDES[slide];

  useEffect(() => { preloadModel().catch(() => {}); }, []); // so the live slide doesn't wait for the download
  useEffect(() => { main.current?.scrollTo(0, 0); }, [slide]);
  const full = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const key = (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === " " && ev.target.closest?.("a, button, input")) return; // space presses what has the focus
      if (ev.target.matches?.("input")) return;
      const by = NEXT.includes(ev.key) ? 1 : BACK.includes(ev.key) ? -1 : 0;
      if (by) { ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat) move(by); }
      else if (ev.key.toLowerCase() === "f") full();
    };
    window.addEventListener("keydown", key, true); // first, so a focused 3D view doesn't keep the arrows
    return () => window.removeEventListener("keydown", key, true);
  }, [move, full]);
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen(); }, []);

  return (
    // A mouse click leaves the focus on a button, and space would then press it again.
    <div className="flex h-dvh flex-col bg-ground" onClick={(ev) => ev.detail > 0 && document.activeElement?.matches("button") && document.activeElement.blur()}>
      <main
        ref={main}
        // After the slider is dragged with a mouse, the arrow keys go back to moving the talk.
        onPointerUp={() => document.activeElement?.matches("input") && document.activeElement.blur()}
        className="flex-1 overflow-y-auto [&_canvas]:outline-none"
      >
        <div className="mx-auto flex min-h-full w-full max-w-[100rem] items-center px-6 py-8 sm:px-12"><Slide key={id} part={part} move={move} /></div>
      </main>
      <nav aria-label="Slides" className="flex items-center gap-1 px-4 pb-3 sm:px-10">
        <Link to="/" className={`${btn} inline-flex items-center`}>Leave</Link>
        <button type="button" onClick={full} className={`${btn} hidden sm:block`}>Full screen</button>
        <span className="ms-auto px-3 text-sm text-muted" aria-live="polite">{slide + 1} of {SLIDES.length}</span>
        <button type="button" onClick={() => move(-1)} disabled={at === 0} className={btn}>Back</button>
        <button type="button" onClick={() => move(1)} disabled={at === STOPS.length - 1} className={btn}>Next</button>
      </nav>
    </div>
  );
}
