import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import InsideView from "../components/InsideView.jsx";
import { GROUP } from "../components/KnownCases.jsx";
import Layout from "../components/Layout.jsx";
import { CONDITIONS } from "../data/conditions.js";
import data from "../data/inside.json";
import { RISK_OF_TYPE } from "../lib/triage.js";
import { BASE } from "../lib/base.js";

const PHOTOS = [["melanoma", "Melanoma"], ["mole", "Mole"], ["carcinoma", "Carcinoma"]];
const [edges, second, third, fourth, final] = data.layers;
const n = (v) => v.toLocaleString();
const grid = (l) => `${l.size} by ${l.size}`;

// What each stop says. `name` is what the answer was called.
export const STEPS = [
  { title: "The photo goes in", text: () => "It is cut to a square and shrunk to 224 by 224 dots. That is all the model ever sees." },
  { title: "Outlines and shades", text: () => `The first layer makes ${edges.signals} pictures of its own. Each lights up at something simple, like an edge or a dark patch. Here are 16.` },
  { title: "Fine patterns", text: () => `Now ${second.signals} pictures of ${grid(second)}, each a mix of the ones before. Some pick up the grain of the skin.` },
  { title: "Bigger pieces", text: () => `${third.signals} pictures of ${grid(third)}. Each dot now stands for a larger piece of skin. People can't easily read these any more.` },
  { title: "Fewer dots, more meaning", text: () => `${fourth.signals} pictures of only ${grid(fourth)}. What matters now is which pictures light up, not how they look.` },
  { title: "What decides it", text: (name) => `The last layer has ${n(final.signals)} pictures of ${grid(final)}. These 16 did the most to make it say ${name}.` },
  { title: "Where it looked", text: (name) => `Add up all ${n(final.signals)}, each by how much it counts for ${name}, and you get the heatmap you see on every result.` },
  { title: "The answer", text: (name, top) => `Eight scores that add up to 100%. Highest: ${name}, ${Math.round(top * 100)}%.` },
];

const btn = "min-h-11 whitespace-nowrap rounded-lg px-5 text-sm font-semibold";

export default function Inside() {
  const gap = useRef(null);
  const [photo, setPhoto] = useState("melanoma");
  const [step, setStep] = useState(0);

  const { predicted, scores } = data.photos[photo];
  const list = useMemo(() => Object.entries(scores).map(([type, value]) => ({ type, value, risk: RISK_OF_TYPE[type] })).sort((a, b) => b.value - a.value), [scores]);
  const name = CONDITIONS[predicted].name.toLowerCase();

  const go = (to) => {
    const next = Math.min(STEPS.length - 1, Math.max(0, to));
    setStep(next);
  };

  const last = step === STEPS.length - 1;
  return (
    <Layout full>
      <section
        className="relative isolate overflow-hidden"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(step + 1);
          else if (e.key === "ArrowLeft") go(step - 1);
        }}
      >
        <div aria-hidden="true" className="absolute inset-0 -z-10 max-lg:-translate-y-[20%] lg:translate-x-[17%]" style={{ background: "radial-gradient(closest-side, rgb(18 60 66 / 0.75), rgb(9 24 32 / 0.5) 55%, transparent)" }} />
        <div className="absolute inset-0"><InsideView key={photo} full gapRef={gap} photo={photo} step={step} scores={list} onSwipe={(by) => go(step + by)} /></div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ground via-ground/85 via-65% to-transparent lg:hidden" />

        <div className="pointer-events-none relative mx-auto flex min-h-[calc(100svh-4.375rem)] w-full max-w-6xl flex-col px-5 pb-6 pt-4 sm:px-10 lg:justify-center lg:px-6 lg:py-10">
          <h1 className="text-sm font-semibold text-accent-dark">Inside the model</h1>
          <div ref={gap} className="my-3 min-h-44 flex-1 lg:hidden" />
          <div aria-live="polite" className="lg:mt-3 lg:min-h-72">
            <p className="text-sm text-muted">{step + 1} of {STEPS.length}</p>
            <h2 className="mt-1 max-w-md text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{STEPS[step].title}</h2>
            <p className="mt-3 max-w-md text-ink/80 sm:text-lg">{STEPS[step].text(name, list[0].value)}</p>
            {last && (
              <ol className="mt-3 grid max-w-md lg:max-xl:max-w-sm gap-x-6 gap-y-1 text-xs sm:text-sm">
                {list.map((s) => (
                  <li key={s.type} className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${GROUP[s.risk].dot}`} />
                    <span className="flex-1">{CONDITIONS[s.type].name}</span>
                    <span className="font-mono text-xs">{(s.value * 100).toFixed(1)}%</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="pointer-events-auto mt-5 flex w-fit flex-wrap items-center gap-3">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={`${btn} border border-line bg-ground/70 hover:bg-surface disabled:text-muted disabled:opacity-60`}>Back</button>
            {last ? (
              <Link to="/detect" className={`${btn} inline-flex items-center bg-accent text-on-accent hover:bg-accent-dark`}>Try your own photo</Link>
            ) : (
              <button type="button" onClick={() => go(step + 1)} className={`${btn} bg-accent text-on-accent hover:bg-accent-dark`}>Next</button>
            )}
            <span aria-hidden="true" className={`flex gap-1.5 ps-1 ${last ? "max-sm:hidden" : ""}`}>
              {STEPS.map((x, i) => <span key={x.title} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-accent" : "w-1.5 bg-ink/30"}`} />)}
            </span>
          </div>

          <div className="pointer-events-auto mt-5 flex w-fit flex-wrap gap-2" role="group" aria-label="Example photo">
            {PHOTOS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={photo === id}
                onClick={() => setPhoto(id)}
                className={`flex min-h-11 items-center gap-2 rounded-full border bg-ground/70 py-1 pl-1.5 pr-3 text-sm font-medium sm:pr-4 ${photo === id ? "border-accent/60 text-accent-dark" : "border-line text-ink/80 hover:text-ink"}`}
              >
                <img src={`${BASE}samples/${id}_photo.jpg`} alt="" className="size-8 rounded-full object-cover max-[389px]:hidden" />
                <span className="max-[389px]:ps-2">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="border-t border-line bg-ground">
        <div className="mx-auto max-w-6xl px-5 py-5 sm:px-10 lg:px-6"><p className="max-w-2xl text-sm text-muted">
          Every picture is what the model really made of the photo. In the small ones, bright means a strong signal and dark a weak one; each is
          scaled by itself. The model is EfficientNet-B0, and this shows 5 of its 9 stages. Photos: PAD-UFES-20 (CC BY 4.0), never seen in training.
        </p></div>
      </div>
    </Layout>
  );
}
