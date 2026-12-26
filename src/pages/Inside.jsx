import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import InsideView from "../components/InsideView.jsx";
import { GROUP } from "../components/KnownCases.jsx";
import Layout from "../components/Layout.jsx";
import { CONDITIONS } from "../data/conditions.js";
import data from "../data/inside.json";
import { RISK_OF_TYPE } from "../lib/triage.js";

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
  const [photo, setPhoto] = useState("melanoma");
  const [step, setStep] = useState(0);

  const { predicted, scores } = data.photos[photo];
  const list = useMemo(() => Object.entries(scores).map(([type, value]) => ({ type, value, risk: RISK_OF_TYPE[type] })).sort((a, b) => b.value - a.value), [scores]);
  const name = CONDITIONS[predicted].name.toLowerCase();

  const go = (to) => {
    const next = Math.min(STEPS.length - 1, Math.max(0, to));
    setStep(next);
  };

  return (
    <Layout wide>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Inside the model</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">Follow one photo from the camera to the answer. Every picture is what the model really made of it.</p>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Example photo">
        {PHOTOS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={photo === id}
            onClick={() => setPhoto(id)}
            className={`flex min-h-11 items-center gap-2 rounded-full border py-1 pl-1.5 pr-4 text-sm font-medium ${photo === id ? "border-accent/50 bg-accent-wash text-accent-dark" : "border-line text-muted hover:text-ink"}`}
          >
            <img src={`/samples/${id}_photo.jpg`} alt="" className="size-8 rounded-full object-cover" />
            {label}
          </button>
        ))}
      </div>

      <div
        className="mt-5 overflow-hidden rounded-2xl border border-line bg-ground lg:grid lg:grid-cols-[1fr_21rem]"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(step + 1);
          else if (e.key === "ArrowLeft") go(step - 1);
        }}
      >
        <div className="relative h-[min(24rem,42vh)] sm:h-[min(32rem,58vh)]">
          <InsideView key={photo} photo={photo} step={step} scores={list} onSwipe={(by) => go(step + by)} />
        </div>

        <div className="flex flex-col border-t border-line bg-surface p-5 sm:p-6 lg:border-l lg:border-t-0">
          <div aria-live="polite" className="min-h-36 sm:min-h-28">
            <p className="text-sm text-muted">{step + 1} of {STEPS.length}</p>
            <h2 className="mt-1 text-2xl font-bold">{STEPS[step].title}</h2>
            <p className="mt-2 max-w-2xl text-muted">{STEPS[step].text(name, list[0].value)}</p>
          </div>
          {step === STEPS.length - 1 && (
            <ol className="mt-4 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-1">
              {list.map((s) => (
                <li key={s.type} className="flex items-center gap-2">
                  <span aria-hidden="true" className={`size-2.5 rounded-full ${GROUP[s.risk].dot}`} />
                  <span className="flex-1">{CONDITIONS[s.type].name}</span>
                  <span className="font-mono text-xs">{(s.value * 100).toFixed(1)}%</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-auto flex items-center gap-3 pt-4">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={`${btn} border border-line hover:bg-ground disabled:text-muted disabled:opacity-60`}>Back</button>
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={() => go(step + 1)} className={`${btn} bg-accent text-on-accent hover:bg-accent-dark`}>Next</button>
            ) : (
              <Link to="/detect" className={`${btn} inline-flex items-center bg-accent text-on-accent hover:bg-accent-dark`}>Try your own photo</Link>
            )}
          </div>
        </div>
      </div>

      <p className="mt-4 max-w-2xl text-sm text-muted">
        In the small pictures, bright means a strong signal and dark a weak one; each is scaled by itself. The model is EfficientNet-B0, and this
        shows 5 of its 9 stages. Photos: PAD-UFES-20 (CC BY 4.0), never seen in training.
      </p>
    </Layout>
  );
}
