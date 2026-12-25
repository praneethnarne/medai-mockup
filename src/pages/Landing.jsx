import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";
import CompareSlider from "../components/CompareSlider.jsx";
import FooterNote from "../components/FooterNote.jsx";
import DemoBadge from "../components/DemoBadge.jsx";
import { CONDITIONS, TRIAGE } from "../data/conditions.js";
import example from "../data/heroExample.json";
import useEngine from "../lib/useLive.js";

const icon = {
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  route: (
    <>
      <path d="M5 19V9a4 4 0 014-4h6" strokeLinecap="round" />
      <path d="M13 2l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="5" cy="19" r="1.8" />
    </>
  ),
};

const steps = [
  ["camera", "Take a photo", "Any clear phone photo of one spot."],
  ["eye", "See the answer — and why", "The likely type, plus a heatmap of where it looked."],
  ["route", "Know what to do", "One clear next step, from “keep an eye on it” to “see a doctor now”."],
];

const trust = [
  ["Built for phone photos", "Trained and tested on real smartphone images, not only clinic scans."],
  ["Shows its reasoning", "Every answer comes with the part of the photo that drove it."],
  ["Says when it's unsure", "When the score is too low, it sends you to a doctor instead of guessing."],
  ["Private by design", "The model runs in your browser, so your photo is never uploaded.", "device"],
];

function Icon({ name }) {
  return (
    <span className="flex size-11 items-center justify-center rounded-xl bg-accent-wash text-accent-dark">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        {icon[name]}
      </svg>
    </span>
  );
}

export default function Landing() {
  const { mode } = useEngine();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <div className="ms-auto flex items-center gap-2">
            <DemoBadge />
            <Link
              to="/about"
              className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-muted hover:bg-ground hover:text-ink"
            >
              How accurate is it?
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="landing-hero mx-auto grid w-full max-w-5xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 md:grid-cols-[1.15fr_1fr]">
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

          <figure className="mx-auto w-full max-w-md">
            <div className="overflow-hidden rounded-3xl border border-line bg-surface p-3">
              <CompareSlider
                before="/samples/hero_photo.jpg"
                after="/samples/hero_heat.jpg"
                beforeLabel="The photo"
                afterLabel="What it looked at"
                beforeAlt="Phone photo of a dark, uneven spot on skin"
                afterAlt="The same photo with a heatmap, red over the spot"
                sliderLabel="Slide between the photo and the heatmap"
              />
              <div className="px-2 pb-2 pt-4">
                <p className="text-sm text-muted">Looks most like</p>
                <p className="text-2xl font-bold">{CONDITIONS[example.predicted].name}</p>
                <p className="mt-2 text-sm">
                  <span className="font-semibold text-urgent">{TRIAGE[CONDITIONS[example.predicted].triage].label}</span>
                  <span className="text-muted">, score for cancer {Math.round(example.triage.malignant * 100)}%</span>
                </p>
              </div>
            </div>
            <figcaption className="mt-3 text-center text-xs text-muted">A real result on a photo the model had never seen.</figcaption>
          </figure>
        </section>

        <section className="border-y border-line bg-surface">
          <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted">How it works</h2>
            <ol className="mt-6 grid gap-8 sm:grid-cols-3">
              {steps.map(([ic, title, body], i) => (
                <li key={title}>
                  <Icon name={ic} />
                  <p className="mt-4 font-mono text-xs text-muted">Step {i + 1}</p>
                  <h3 className="mt-1 text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight">What it looks for</h2>
          <p className="mt-2 text-muted">Most spots are harmless. A few are not.</p>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6">
            {[
              ["/samples/arm_nevus.jpg", "Usually harmless", "Round, one even colour, smooth edge.", "bg-accent"],
              ["/samples/arm_melanoma.jpg", "Get it checked", "Lopsided, several colours, ragged edge.", "bg-urgent"],
            ].map(([src, title, body, dot]) => (
              <figure key={src} className="m-0">
                <img
                  src={src}
                  alt={`${title}: ${body}`}
                  className="block aspect-square w-full rounded-2xl border border-line object-cover"
                />
                <figcaption className="mt-3">
                  <span className="flex items-center gap-2 font-semibold">
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${dot}`} />
                    {title}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{body}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Illustrations.</p>
        </section>

        <section className="border-t border-line bg-surface">
          <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
            {trust.filter(([, , only]) => !only || only === mode).map(([title, body]) => (
              <div key={title}>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 text-xs leading-relaxed text-muted sm:px-6">
          <FooterNote />
        </div>
      </footer>
    </div>
  );
}
