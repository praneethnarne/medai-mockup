import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";
import CasesMap from "../components/CasesMap.jsx";
import { GROUP, useCases } from "../components/KnownCases.jsx";
import { PinnedBody } from "../components/BodyPins.jsx";
import Relief from "../components/Relief.jsx";
import FooterNote from "../components/FooterNote.jsx";
import DemoBadge from "../components/DemoBadge.jsx";
import { CONDITIONS, TRIAGE } from "../data/conditions.js";
import evaluation from "../data/evaluation.json";
import inside from "../data/inside.json";
import examples from "../data/examples.json";
import useEngine from "../lib/useLive.js";
import { BASE } from "../lib/base.js";

export const EXAMPLES = [
  ["melanoma", "Melanoma", "Phone photo of a dark, uneven spot on skin"],
  ["mole", "Mole", "Phone photo of a small, round, evenly brown mole"],
  ["carcinoma", "Carcinoma", "Phone photo of a pink, shiny sore, with a doctor's pen marks around it"],
];
export const RISK = { malignant: "score for cancer", indeterminate: "score for could become cancer", benign: "score for harmless" };

// Example pins for the figure. The advice for each comes from the results above.
const EXAMPLE_PLACES = [
  ["melanoma", "back_l_upper_arm"],
  ["carcinoma", "face"],
  ["mole", "abdomen"],
].map(([id, region]) => ({ id, region, level: CONDITIONS[examples[id].predicted].triage }));

const { groups, confusion, n } = evaluation.phone;
const cancerRow = confusion[groups.indexOf("malignant")];
const cancers = cancerRow.reduce((a, b) => a + b, 0);
const called = (group) => cancerRow[groups.indexOf(group)];
export const FACTS = [
  [`${called("malignant")} of ${cancers}`, `skin cancers called cancer, in a test on ${n} new phone photos from the same source it learned from.`],
  [`${called("benign")} of ${cancers}`, `skin cancers called harmless in the same test. On photos from other clinics it called ${evaluation.otherClinics.melanomas.harmless} of ${evaluation.otherClinics.melanomas.n} melanomas harmless. It can't replace a doctor.`],
  ["0 uploads", "The model runs in your browser, so your photo stays with you. After your first check it works offline too.", "device"],
];

export const HEADER = [["/cases", "Real cases"], ["/inside", "Inside the model"], ["/about", "How accurate is it?"]];

/** One photo on its way through the model: the photo, a real signal from each stage, the heatmap. */
function Strip({ name }) {
  const tile = "block aspect-square min-w-0 rounded-md bg-cover shadow-[0_12px_30px_rgb(0_0_0/0.6)] sm:rounded-xl [transform:perspective(700px)_rotateY(-32deg)]";
  const stages = inside.layers.length;
  return (
    <Link to="/inside" aria-label="Follow a photo through the model" className="grid grid-cols-7 gap-1.5 py-4 sm:gap-3">
      <span className={tile} style={{ backgroundImage: `url(${BASE}samples/${name}_photo.jpg)` }} />
      {inside.layers.map((l, row) => (
        <span
          key={l.signals}
          className={tile}
          style={{
            backgroundImage: `url(${BASE}samples/${name}_inside.webp)`,
            backgroundSize: `${inside.show * 100}% ${stages * 100}%`,
            backgroundPosition: `${(1 / (inside.show - 1)) * 100}% ${(row / (stages - 1)) * 100}%`,
            imageRendering: "pixelated",
          }}
        />
      ))}
      <span className={tile} style={{ backgroundImage: `url(${BASE}samples/${name}_heat.png), url(${BASE}samples/${name}_photo.jpg)`, backgroundBlendMode: "hard-light" }} />
    </Link>
  );
}

export default function LandingFlat() {
  const { mode } = useEngine();
  const [shown, setShown] = useState("melanoma");
  const cases = useCases();
  const [no3d, setNo3d] = useState(false);
  const onFlat = useCallback(() => setNo3d(true), []);
  const result = examples[shown];
  const condition = CONDITIONS[result.predicted];
  const risk = Object.keys(result.triage).reduce((a, b) => (result.triage[b] > result.triage[a] ? b : a));
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <div className="ms-auto flex items-center gap-2">
            <DemoBadge />
            <nav aria-label="Main" className="hidden md:flex">
              {HEADER.map(([to, label]) => (
                <Link key={to} to={to} className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-muted hover:bg-ground hover:text-ink">{label}</Link>
              ))}
            </nav>
            <Link to="/about" className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-muted hover:bg-ground hover:text-ink md:hidden">How accurate is it?</Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="landing-hero mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-12 sm:px-6 sm:pt-16 md:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="bg-gradient-to-r from-accent-dark to-sky-400 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-6xl">SpotScope</p>
            <h1 className="mt-4 text-3xl font-extrabold leading-[1.1] text-ink sm:text-5xl">
              Worried about a spot on your skin?
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Take a photo. SpotScope tells you what it most likely is, shows why, and says what to do next.{mode === "device" && " The photo never leaves your device."}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/detect"
                className="flex min-h-12 items-center rounded-full bg-accent px-7 text-base font-semibold text-on-accent glow hover:bg-accent-dark"
              >
                Check a spot
              </Link>
              <Link to="/dashboard" className="text-sm font-medium text-accent-dark hover:underline">
                Your scans
              </Link>
            </div>
          </div>

          <figure className="mx-auto w-full max-w-lg">
            <Relief photo={`${BASE}samples/${shown}_photo.jpg`} heat={`${BASE}samples/${shown}_heat.png`} alt={`${EXAMPLES.find(([id]) => id === shown)[2]}, raised where the model looked.`} />
            <figcaption className="mt-4 border-t border-line pt-4">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Example photo">
                {EXAMPLES.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={shown === id}
                    onClick={() => setShown(id)}
                    className={`flex min-h-11 items-center gap-2 rounded-full border py-1 pl-1.5 pr-4 text-sm font-medium ${shown === id ? "border-accent/50 bg-accent-wash text-accent-dark" : "border-line text-muted hover:text-ink"}`}
                  >
                    <img src={`${BASE}samples/${id}_photo.jpg`} alt="" className="size-8 rounded-full object-cover" />
                    {label}
                  </button>
                ))}
              </div>
              <div aria-live="polite">
                <p className="mt-4 text-2xl font-bold">{condition.name}</p>
                <p className="mt-1 text-sm">
                  <span className={`font-semibold ${{ urgent: "text-urgent", prompt: "text-prompt", routine: "text-ink" }[condition.triage]}`}>{TRIAGE[condition.triage].label}</span>
                  <span className="text-muted">, {RISK[risk]} {Math.round(result.triage[risk] * 100)}%</span>
                </p>
              </div>
              <p className="mt-2 text-xs text-muted">Real results on photos the model had never seen, from PAD-UFES-20 (CC BY 4.0).</p>
            </figcaption>
          </figure>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-x-10 gap-y-6 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">See it next to real cases</h2>
              <p className="mt-4 max-w-md text-lg text-muted">Your photo is placed among {cases ? cases.cases.length : "hundreds of"} others with a known diagnosis. The more alike two look to the model, the closer they sit.</p>
              <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                {Object.entries(GROUP).map(([id, g]) => <li key={id} className="flex items-center gap-2"><span aria-hidden="true" className={`size-2.5 rounded-full ${g.dot}`} />{g.label}</li>)}
              </ul>
              <Link to="/cases" className="mt-6 inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Look through them, mistakes included</Link>
            </div>
            {!no3d && <CasesMap data={cases} onFlat={onFlat} controls={false} className="h-96 w-full sm:h-[32rem]" />}
          </div>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-x-10 gap-y-6 px-4 py-14 sm:px-6 md:grid-cols-[1.1fr_1fr]">
            <PinnedBody places={EXAMPLE_PLACES} active={shown} onOpen={setShown} className="h-96 w-full sm:h-[30rem]" />
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Keep track of every spot</h2>
              <p className="mt-4 max-w-md text-lg text-muted">Turn the body and tap the place. In a month, photograph the spot again and slide between the two pictures.</p>
              <p className="mt-4 max-w-md text-muted">A spot that is changing needs a doctor, whatever any app says.</p>
              <Link to="/detect" className="mt-6 inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Check your first spot</Link>
              <p className="mt-2 text-xs text-muted">These three pins are examples.</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">See how it gets there</h2>
            <p className="mt-4 max-w-2xl text-lg text-muted">These are the model's own pictures of one photo, from edges to the part that decided the answer.</p>
            <Strip name={shown} />
            <Link to="/inside" className="mt-2 inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Follow a photo through it</Link>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl border-t border-line px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight">How far you can trust it</h2>
          <dl className="mt-6 grid gap-8 sm:grid-cols-3">
            {FACTS.filter(([, , only]) => !only || only === mode).map(([figure, body]) => (
              <div key={figure} className="flex flex-col">
                <dt className="order-2 mt-1 max-w-xs text-muted">{body}</dt>
                <dd className="text-4xl font-extrabold tracking-tight">{figure}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-wrap gap-x-8">
            <Link to="/about" className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Every test result, weak spots included</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 text-xs leading-relaxed text-muted sm:px-6">
          <FooterNote />
        </div>
      </footer>
    </div>
  );
}
