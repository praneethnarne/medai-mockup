import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import sheet from "../assets/cases.webp";
import DemoBadge from "../components/DemoBadge.jsx";
import FooterNote from "../components/FooterNote.jsx";
import { GROUP, useCases } from "../components/KnownCases.jsx";
import Logo from "../components/Logo.jsx";
import { CONDITIONS, TRIAGE } from "../data/conditions.js";
import examples from "../data/examples.json";
import inside from "../data/inside.json";
import { cutOut, gotWrong, saidOf } from "../lib/cases.js";
import { RISK_OF_TYPE } from "../lib/triage.js";
import useEngine from "../lib/useLive.js";
import { STEPS } from "./Inside.jsx";
import LandingFlat, { EXAMPLES, FACTS, HEADER, RISK } from "./LandingFlat.jsx";
import { BASE } from "../lib/base.js";

// Where the three example photos sit on the figure. Only an example: the dataset gives no exact place.
const PLACES = { carcinoma: "face", melanoma: "l_upper_arm", mole: "abdomen" };
const STOPS = ["Start", "The photo", "Where it looked", "Inside the model", "The answer", "Real cases", "Your turn"];
const [, , , LAYERS, , CASES, LAST] = STOPS.keys();
const LONG = [1.25, 1.6, 1.6, 4.2, 1.6, 1.9, 1.15]; // how long each part stays, in windows
const TONE = { urgent: "text-urgent", prompt: "text-prompt", routine: "text-ink" };
const COLOUR = { malignant: "text-urgent", indeterminate: "text-prompt", benign: "text-accent-dark" };

const strongest = (id) => Object.entries(examples[id].triage).reduce((a, b) => (b[1] > a[1] ? b : a));
const files = (id) => {
  const [group, score] = strongest(id);
  return {
    photo: `${BASE}samples/${id}_photo.jpg`, heat: `${BASE}samples/${id}_heat.png`, sheet: `${BASE}samples/${id}_inside.webp`,
    tile: inside.tile, layers: inside.layers.length, words: `${Math.round(score * 100)}%`, group,
  };
};

const cta = "pointer-events-auto flex min-h-12 items-center rounded-full bg-accent px-7 text-base font-semibold text-on-accent glow hover:bg-accent-dark";
const title = "[@media(max-height:640px)]:max-md:text-2xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl xl:text-6xl";
const words = "[@media(max-height:640px)]:max-md:mt-2 [@media(max-height:640px)]:max-md:text-sm mt-4 max-w-md text-base text-ink/80 sm:text-lg";

function Stop({ i, sectionRef, children, middle }) {
  return (
    <section ref={sectionRef} aria-label={STOPS[i]} style={{ height: `${LONG[i] * 100}svh` }} className="pointer-events-none relative">
      <div className={`sticky top-0 flex h-svh flex-col px-5 sm:px-10 lg:px-16 ${middle ? "items-center justify-center text-center" : "justify-end pb-10 md:justify-center md:pb-0"}`}>
        <div data-words className={middle ? "max-w-xl" : "max-w-xl md:w-[40%]"}>{children}</div>
      </div>
    </section>
  );
}

function Photos({ shown, onPick }) {
  return (
    <div className="pointer-events-auto mt-5 flex flex-wrap gap-2" role="group" aria-label="Example photo">
      {EXAMPLES.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={shown === id}
          onClick={() => onPick(id)}
          className={`flex min-h-11 items-center gap-2 rounded-full border py-1 pl-1.5 pr-4 text-sm font-medium backdrop-blur ${shown === id ? "border-accent/60 bg-accent-wash/80 text-accent-dark" : "border-line bg-ground/60 text-ink/80 hover:text-ink"}`}
        >
          <img src={`${BASE}samples/${id}_photo.jpg`} alt="" className="size-8 rounded-full object-cover" />
          {label}
        </button>
      ))}
    </div>
  );
}

function CaseCard({ i, data }) {
  const c = data.cases[i];
  const g = GROUP[RISK_OF_TYPE[c.type]];
  const said = saidOf(c, data);
  return (
    <div className="mt-5 flex max-w-sm items-center gap-4 rounded-2xl border border-line bg-surface/85 p-3 backdrop-blur">
      <span className="block size-20 shrink-0 rounded-xl" style={cutOut(i, data, sheet)} />
      <div className="min-w-0 text-sm">
        <p className="text-base font-semibold">{CONDITIONS[c.type].name}</p>
        <p className="mt-0.5 flex items-center gap-2 text-muted"><span aria-hidden="true" className={`size-2.5 rounded-full ${g.dot}`} />{g.label}</p>
        <p className="mt-1 text-muted">
          {said ? `The model said ${GROUP[said].label.toLowerCase()}, ${Math.round(c.score * 100)}%.` : "The model wasn't sure enough to say."}
          {gotWrong(c, data) && <span className="font-semibold text-prompt"> That was wrong.</span>}
        </p>
      </div>
    </div>
  );
}

/** The front page as one 3D scene you scroll through. Without 3D, or with reduced motion, the flat page. */
export default function Landing() {
  const [flat, setFlat] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const goFlat = useCallback(() => setFlat(true), []);
  return flat ? <LandingFlat /> : <Journey onFlat={goFlat} />;
}

function Journey({ onFlat }) {
  const { mode } = useEngine();
  const data = useCases();
  const canvas = useRef(null);
  const scene = useRef(null);
  const sections = useRef([]);
  const labels = useRef({});
  const press = useRef(null);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState("melanoma");
  const first = useRef(shown);
  const [stop, setStop] = useState(0);
  const [layer, setLayer] = useState(0);
  const [ownButton, setOwnButton] = useState(true); // the words on screen have their own "Check a spot"
  const [picked, setPicked] = useState(null);

  // Where the page is scrolled to: still while a part's words are up, moving between two parts.
  const follow = useCallback((atOnce) => {
    const list = sections.current;
    const y = window.scrollY;
    const pane = list[0].firstElementChild.offsetHeight;
    let place = 0;
    list.forEach((el, i) => {
      if (i && y > el.offsetTop - pane) place = i - 1 + Math.min(1, (y - el.offsetTop + pane) / pane);
    });
    const deep = list[LAYERS];
    const through = (y - deep.offsetTop) / (deep.offsetHeight - pane);
    list.forEach((el, i) => {
      const away = Math.max(0, Math.abs(place - i) - 0.08) * 2.6;
      const box = el.querySelector("[data-words]");
      box.style.opacity = Math.max(0, 1 - away);
      box.toggleAttribute("data-off", away >= 1); // can't be pressed, but screen readers still read it
    });
    setStop(Math.round(place));
    setOwnButton(place < 0.12 || place > LAST - 0.12);
    scene.current?.go(place, through, atOnce);
  }, []);

  useEffect(() => {
    const onScroll = () => follow(false);
    follow(true);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [follow]);

  useEffect(() => {
    if (!data) return;
    let alive = true;
    const fail = () => alive && onFlat();
    import("../components/journeyScene.js")
      .then(({ createJourney }) => alive && createJourney(canvas.current, {
        example: files(first.current),
        start: first.current,
        pins: Object.entries(PLACES).map(([id, region]) => ({ id, region, group: strongest(id)[0] })),
        cases: { sheet, columns: data.columns, list: data.cases.map((c) => ({ at: c.at, group: RISK_OF_TYPE[c.type] })) },
        onLost: fail,
        onFrame({ pins, layer: l }) {
          setLayer(l);
          for (const [id, p] of Object.entries(pins)) {
            const el = labels.current[id];
            if (!el) continue;
            const on = p.shown * (p.front ? 1 : 0.15);
            const button = el.firstElementChild;
            const spare = el.parentElement.clientWidth - 4 - (p.x + button.offsetLeft + button.offsetWidth);
            el.style.transform = `translate(${p.x + Math.min(0, spare)}px, ${p.y}px)`; // never past the edge of the screen
            el.style.opacity = on;
            el.style.visibility = on > 0.05 ? "visible" : "hidden";
          }
        },
      }))
      .then((s) => {
        if (!s) return;
        if (!alive) return s.dispose();
        scene.current = s;
        if (window.scrollY > 40) follow(true); // came back to the middle of the page
        setReady(true);
      })
      .catch(fail);
    return () => {
      alive = false;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [data, onFlat, follow]);

  const jump = (i) => window.scrollTo({ top: sections.current[i].offsetTop + (i === LAYERS ? 8 : 0), behavior: "smooth" });
  const show = (id) => {
    if (id === shown) return;
    setShown(id);
    scene.current?.change(id, files(id)).catch(onFlat);
  };

  const [group, score] = strongest(shown);
  const condition = CONDITIONS[examples[shown].predicted];
  const step = STEPS[layer + 1];
  const at = (i) => (el) => (sections.current[i] = el);

  return (
    <div>
      <header className="fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-ground via-ground/70 to-transparent pb-6">
        <div className="flex items-center gap-3 px-5 py-3 sm:px-10 lg:px-16">
          <Logo />
          <div className="ms-auto flex items-center gap-2">
            <DemoBadge className="max-lg:hidden" />
            <nav aria-label="Main" className="hidden md:flex">
              {HEADER.map(([to, label]) => (
                <Link key={to} to={to} className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-ink/75 hover:text-ink">{label}</Link>
              ))}
            </nav>
            <Link
              to="/detect"
              tabIndex={ownButton ? -1 : 0}
              className={`flex min-h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark ${ownButton ? "invisible" : ""}`}
            >
              Check a spot
            </Link>
          </div>
        </div>
      </header>

      <nav aria-label="Parts of this page" className="fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end md:flex">
        {STOPS.map((label, i) => (
          <button key={label} type="button" onClick={() => jump(i)} aria-current={stop === i ? "step" : undefined} className="group flex min-h-9 items-center gap-3 px-2 text-xs font-medium">
            <span className={`transition-opacity rounded-full bg-ground/80 px-2 py-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 ${stop === i ? "text-accent-dark" : "text-ink"}`}>{label}</span>
            <span aria-hidden="true" className={`rounded-full transition-all ${stop === i ? "h-6 w-1.5 bg-accent" : "size-1.5 bg-ink/40 group-hover:bg-ink"}`} />
          </button>
        ))}
      </nav>

      <main>
        <div className="relative">
          <div className="sticky top-0 -mb-[100lvh] h-lvh overflow-hidden">
            <div aria-hidden="true" className={`absolute inset-0 transition-transform duration-1000 ${stop === LAST ? "" : "max-md:-translate-y-[17%] md:translate-x-[20%]"}`} style={{ background: "radial-gradient(closest-side, rgb(18 60 66 / 0.75), rgb(9 24 32 / 0.5) 55%, transparent)" }} />
            <canvas
              ref={canvas}
              aria-hidden="true"
              className={`absolute inset-0 size-full touch-pan-y select-none transition-opacity duration-700 ${ready ? "" : "opacity-0"} cursor-grab active:cursor-grabbing`}
              onPointerDown={(e) => {
                press.current = { x: e.clientX, y: e.clientY, far: 0 };
                e.currentTarget.setPointerCapture(e.pointerId);
                scene.current?.point(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                scene.current?.point(e.clientX, e.clientY);
                const p = press.current;
                if (!p) return;
                const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
                Object.assign(p, { x: e.clientX, y: e.clientY, far: p.far + Math.hypot(dx, dy) });
                if (p.far > 6) scene.current?.drag(dx, dy);
              }}
              onPointerUp={(e) => {
                const p = press.current;
                press.current = null;
                scene.current?.drop();
                if (p && p.far <= 6 && stop === CASES) setPicked(scene.current?.pick(e.clientX, e.clientY) ?? null);
              }}
              onPointerCancel={() => {
                press.current = null;
                scene.current?.drop();
                scene.current?.point(null);
              }}
              onPointerLeave={(e) => e.pointerType === "mouse" && scene.current?.point(null)}
            />
            <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ground via-ground/80 via-60% to-transparent transition-opacity duration-500 md:hidden ${stop === LAST ? "opacity-0" : ""}`} />
            {EXAMPLES.map(([id, label]) => (
              <div key={id} ref={(el) => (labels.current[id] = el)} className="absolute left-0 top-0" style={{ visibility: "hidden" }}>
                <button
                  type="button"
                  onClick={() => {
                    show(id);
                    jump(1);
                  }}
                  className="absolute left-4 top-0 flex min-h-11 w-max -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-ground/70 py-1 pl-1 pr-4 text-sm max-md:left-3 max-md:gap-1.5 max-md:pr-3 [@media(max-height:640px)]:max-md:min-h-8 [@media(max-height:640px)]:max-md:py-0.5 font-medium backdrop-blur hover:border-accent/60 hover:text-accent-dark"
                >
                  <img src={`${BASE}samples/${id}_photo.jpg`} alt="" className="size-8 rounded-full object-cover max-md:size-6" />
                  {label}
                </button>
              </div>
            ))}
          </div>

          <Stop i={0} sectionRef={at(0)}>
            <p className="text-lg font-bold text-accent-dark">SpotScope</p>
            <h1 className={`mt-2 ${title}`}>Worried about a spot on your skin?</h1>
            <p className={words}>
              Take a photo. SpotScope tells you what it most likely is, shows why, and says what to do next.{mode === "device" && " The photo never leaves your device."}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <Link to="/detect" className={cta}>Check a spot</Link>
              <Link to="/dashboard" className="pointer-events-auto flex min-h-11 items-center text-sm font-medium text-accent-dark hover:underline">Your scans</Link>
            </div>
            <p className="mt-6 text-sm text-muted [@media(max-height:640px)]:max-md:hidden">Or pick an example spot and follow it through the model.</p>
          </Stop>

          <Stop i={1} sectionRef={at(1)}>
            <h2 className={title}>One photo goes in</h2>
            <p className={words}>A real phone photo the model had never seen. Move over it, or tap it, to see through the model's eyes.</p>
            <Photos shown={shown} onPick={show} />
            <p className="mt-4 text-xs text-muted">Photos from PAD-UFES-20 (CC BY 4.0).</p>
          </Stop>

          <Stop i={2} sectionRef={at(2)}>
            <h2 className={title}>It rises where the model looked</h2>
            <p className={words}>The higher and warmer the skin, the more that part counted towards the answer. Drag to turn it.</p>
            <Photos shown={shown} onPick={show} />
          </Stop>

          <Stop i={3} sectionRef={at(3)}>
            <p className="text-sm font-semibold text-accent-dark">Layer {layer + 1} of {inside.layers.length} shown</p>
            <h2 className={`mt-2 ${title}`}>{step.title}</h2>
            <p className={`${words} md:min-h-28`}>{step.text(condition.name.toLowerCase())}</p>
            <Link to="/inside" className="pointer-events-auto mt-3 inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Go through it slowly</Link>
          </Stop>

          <Stop i={4} sectionRef={at(4)}>
            <div aria-live="polite">
              <h2 className={title}>{condition.name}</h2>
              <p className={`mt-4 text-xl font-semibold ${TONE[condition.triage]}`}>{TRIAGE[condition.triage].label}</p>
              <p className={words}><span className={`font-semibold ${COLOUR[group]}`}>{Math.round(score * 100)}%</span> is its {RISK[group]}. It is not a diagnosis: only a doctor can give you that.</p>
            </div>
            <Photos shown={shown} onPick={show} />
          </Stop>

          <Stop i={5} sectionRef={at(5)}>
            <h2 className={title}>Next to {data ? data.cases.length : "hundreds of"} real cases</h2>
            <p className={words}>Each has a known diagnosis. The more alike two look to the model, the closer they sit. Tap one to see what it was.</p>
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink/80">
              {Object.entries(GROUP).map(([id, g]) => <li key={id} className="flex items-center gap-2"><span aria-hidden="true" className={`size-2.5 rounded-full ${g.dot}`} />{g.label}</li>)}
            </ul>
            <div aria-live="polite">{picked !== null && data && <CaseCard i={picked} data={data} />}</div>
            <Link to="/cases" className="pointer-events-auto mt-3 inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Look through them, mistakes included</Link>
          </Stop>

          <Stop i={6} sectionRef={at(6)} middle>
            <h2 className={title}>Now yours</h2>
            <p className="mx-auto mt-3 max-w-60 text-ink/80 sm:max-w-xs">One clear photo is enough to start.</p>
            <div className="mt-6 flex justify-center"><Link to="/detect" className={cta}>Check a spot</Link></div>
          </Stop>
        </div>

        <section className="relative border-t border-line bg-ground">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-10">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">How far you can trust it</h2>
            <dl className="mt-8 grid gap-8 sm:grid-cols-3">
              {FACTS.filter(([, , only]) => !only || only === mode).map(([figure, body]) => (
                <div key={figure} className="flex flex-col">
                  <dt className="order-2 mt-1 max-w-xs text-muted">{body}</dt>
                  <dd className="text-4xl font-extrabold tracking-tight sm:text-5xl">{figure}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-14 text-2xl font-bold tracking-tight">Keep track of every spot</h2>
            <p className="mt-2 max-w-2xl text-lg text-ink/80">Mark it on the 3D body. In a month, photograph it again and slide between the two pictures.</p>
            <p className="mt-3 max-w-2xl text-lg">A spot that is changing needs a doctor, whatever any app says.</p>
            <div className="mt-3 flex flex-wrap gap-x-8">
              <Link to="/about" className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Every test result, weak spots included</Link>
              <Link to="/dashboard" className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Your scans</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-5 py-6 text-xs leading-relaxed text-muted sm:px-10"><FooterNote /></div>
      </footer>
    </div>
  );
}
