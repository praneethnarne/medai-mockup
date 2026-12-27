import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import sheet from "../assets/cases.webp";
import CasesMap from "../components/CasesMap.jsx";
import { GROUP, useCases } from "../components/KnownCases.jsx";
import Layout from "../components/Layout.jsx";
import TriageBadge from "../components/TriageBadge.jsx";
import { CONDITIONS } from "../data/conditions.js";
import { comparable, compare, cutOut, gotWrong, onMap, saidOf } from "../lib/cases.js";
import { useStore } from "../lib/store.js";
import { RISK_OF_TYPE, answerRisk, spotCare, statusOf, titleOf } from "../lib/triage.js";

const groupOf = (c) => RISK_OF_TYPE[c.type];
const FILTERS = [
  ["all", "All", () => true],
  ["malignant", "Cancer", (c) => groupOf(c) === "malignant"],
  ["indeterminate", "Pre-cancer", (c) => groupOf(c) === "indeterminate"],
  ["benign", "Harmless", (c) => groupOf(c) === "benign"],
  ["wrong", "It got these wrong", gotWrong],
];
const chip = (on) => `flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium ${on ? "border-accent/50 bg-accent-wash text-accent-dark" : "border-line text-muted hover:text-ink"}`;

function Case({ i, data, onStep, onClose }) {
  const c = data.cases[i];
  const g = GROUP[groupOf(c)];
  const said = saidOf(c, data);
  const wrong = gotWrong(c, data);
  return (
    <div>
      <div className={`flex gap-4 ${onClose ? "" : "lg:block"}`}>
        <span className={`block aspect-square shrink-0 self-start rounded-xl bg-ground ${onClose ? "w-24 sm:w-28" : "w-32 lg:w-full lg:max-w-56"}`} style={cutOut(i, data, sheet)} />
        <div className={`min-w-0 ${onClose ? "" : "lg:mt-4"}`}>
          <h2 className="text-lg font-semibold leading-snug">{CONDITIONS[c.type].name}</h2>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted"><span aria-hidden="true" className={`size-2.5 rounded-full ${g.dot}`} />{g.label}</p>
          <p className="mt-2 text-sm text-muted">{c.biopsy ? "Confirmed by biopsy." : "Diagnosed by doctors, no biopsy."}</p>
          <p className="mt-2 text-sm">
            {said ? (
              <>The model said <span className={wrong ? "font-semibold text-prompt" : "font-semibold"}>{GROUP[said].label.toLowerCase()}, {Math.round(c.score * 100)}%</span>.{wrong && " That was wrong."}</>
            ) : (
              <>The model <span className="font-semibold">wasn't sure enough to say</span>. Its best guess was {GROUP[c.said].label.toLowerCase()}, {Math.round(c.score * 100)}%.</>
            )}
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={() => onStep(-1)} className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground">Previous</button>
        <button type="button" onClick={() => onStep(1)} className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground">Next</button>
        {onClose && <button type="button" onClick={onClose} className="ms-auto min-h-11 px-3 text-sm font-medium text-muted hover:text-ink">Close</button>}
      </div>
    </div>
  );
}

export default function Cases() {
  const data = useCases();
  const [params] = useSearchParams();
  const { scans } = useStore();
  const [choice, setFilter] = useState(null);
  const [picked, setPicked] = useState(null);
  const [grid, setGrid] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const gap = useRef(null);
  const card = useRef(null);
  const onFlat = useCallback(() => { setNo3d(true); setGrid(true); }, []);

  const scan = scans.find((s) => s.id === params.get("scan"));
  const care = scan && spotCare(scan.spotId ? scans.filter((s) => s.spotId === scan.spotId) : [scan])?.level;
  const you = useMemo(() => {
    if (!comparable(scan, data) || statusOf(scan) !== "answer") return null;
    const { ids, show, most } = compare(scan, data, answerRisk(scan), care);
    return show ? { at: onMap(scan.place.at, data), photo: scan.photoUrl ?? scan.cropUrl, near: ids, most } : null;
  }, [scan?.id, data, care]); // by id: a save in another tab reloads every scan, and the map shouldn't restart for that
  // On a short phone the card opens past the edge. With your own photo the page stays put: your advice must not scroll away.
  useEffect(() => { if (!you) card.current?.scrollIntoView({ block: "nearest" }); }, [picked, you]);
  const filter = choice === "near" && !you ? "all" : (choice ?? (you ? "near" : "all"));
  const shown = useMemo(() => {
    if (!data) return [];
    if (filter === "near") return you.near;
    const test = FILTERS.find(([id]) => id === filter)[2];
    return data.cases.flatMap((c, i) => (test(c, data) ? [i] : []));
  }, [data, filter, you]);
  const looks = useMemo(() => {
    const on = new Set(shown);
    return data?.cases.map((_, i) => (i === picked ? 2 : on.has(i) ? 1 : 0));
  }, [data, shown, picked]);

  const step = (by) => {
    const at = shown.indexOf(picked);
    setPicked(shown[(at + by + shown.length) % shown.length]);
  };

  const full = !grid;
  const heading = (
    <>
      <h1 className={full ? "text-3xl font-extrabold leading-[1.05] tracking-tight max-w-lg sm:text-5xl" : "text-3xl font-bold tracking-tight sm:text-4xl"}>{you ? "Your photo among real cases" : "Real cases, sorted by the model"}</h1>
      <p className={full ? `mt-3 max-w-md text-sm text-ink/80 sm:text-base ${picked != null ? "max-lg:hidden" : ""}` : "mt-3 max-w-2xl text-lg text-muted"}>
        {data ? data.cases.length : "Hundreds of"} photos with a known diagnosis. The more alike two look to the model, the closer they sit.
        {you && " Yours has the white ring, with lines to its closest matches."}
      </p>
      {you && (
        <p className="pointer-events-auto mt-3 flex max-w-xl flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Link to={`/result/${scan.id}`} className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Your result: {titleOf(scan)}</Link>
          <TriageBadge triage={care} size="sm" />
          {you.most || care !== "routine" ? (
            <span className="text-muted">These cases don't change that advice.</span>
          ) : (
            <span className="font-medium text-prompt">Most of these disagree with it. Show the spot to a doctor rather than relying on the result.</span>
          )}
        </p>
      )}
    </>
  );
  const filters = (
    <div className={`flex gap-2 ${full ? "max-lg:-mx-5 max-lg:overflow-x-auto max-lg:px-5 max-lg:pb-1 lg:max-w-md lg:flex-wrap" : "flex-wrap"}`} role="group" aria-label="Which cases">
      {[...(you ? [["near", "Closest to yours"]] : []), ...FILTERS].map(([id, label]) => (
        <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setFilter(id); setPicked(null); }} className={`${chip(filter === id)} shrink-0 ${full ? "bg-ground/70 backdrop-blur" : ""}`}>
          {GROUP[id] && <span aria-hidden="true" className={`size-2.5 rounded-full ${GROUP[id].dot}`} />}
          {label}
        </button>
      ))}
    </div>
  );
  const toggle = !no3d && <button type="button" onClick={() => setGrid(!grid)} className="min-h-11 text-sm font-medium text-accent-dark hover:underline">{grid ? "Show in 3D" : "Show as a grid"}</button>;
  const hint = (
    <>
      <p className="font-semibold">{grid ? "Choose a photo" : "Drag to turn it, tap a photo"}</p>
      <p className={`mt-1 text-sm text-muted ${full ? "max-sm:hidden" : ""}`}>You'll see what it really was, and what the model said.</p>
    </>
  );
  const first = shown.length > 0 && <button type="button" onClick={() => setPicked(shown[0])} className="min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground">Go through them one by one</button>;
  const source = (
    <p className="max-w-2xl text-sm text-muted">
      The model never trained on these. They come from PAD-UFES-20, Federal University of Espírito Santo (CC BY 4.0), cut to small squares.
      Photos showing an eye, nose or mouth were left out.
    </p>
  );

  if (full)
    return (
      <Layout full>
        <section className="relative isolate overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 -z-10 lg:translate-x-[17%]" style={{ background: "radial-gradient(closest-side, rgb(18 60 66 / 0.75), rgb(9 24 32 / 0.5) 55%, transparent)" }} />
          <div className="absolute inset-0">
            {/* The key gives a fresh canvas if your photo arrives after the map: a released one can't be reused. */}
            <CasesMap key={you ? `${scan.id} ${care}` : "all"} full gapRef={gap} data={data} looks={looks} you={you} picked={picked} onPick={setPicked} onFlat={onFlat} nameOf={(i) => `${CONDITIONS[data.cases[i].type].name}, ${GROUP[groupOf(data.cases[i])].label.toLowerCase()}`} className="size-full" />
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[54%] bg-gradient-to-r from-ground via-ground/90 via-75% to-transparent max-lg:hidden" />
          <div className="pointer-events-none relative mx-auto flex min-h-[calc(100svh-4.375rem)] w-full max-w-6xl flex-col px-5 py-6 sm:px-10 lg:justify-center lg:px-6 lg:py-10">
            <div className="relative isolate">
              <div aria-hidden="true" className="absolute -inset-x-10 -bottom-12 -top-6 -z-10 bg-gradient-to-b from-ground via-ground/85 via-70% to-transparent lg:hidden" />
              {heading}
              <div className="pointer-events-auto mt-4 lg:mt-6 lg:w-fit">{filters}</div>
            </div>
            <div ref={gap} className="relative my-2 min-h-44 flex-1 lg:hidden" />
            <div className="lg:pt-6" aria-live="polite">
              {picked != null && data ? (
                <div ref={card} className="pointer-events-auto max-w-md scroll-mb-4 rounded-2xl border border-line bg-surface/90 p-4 backdrop-blur">
                  <Case i={picked} data={data} onStep={step} onClose={() => setPicked(null)} />
                </div>
              ) : (
                <div className="relative isolate w-fit">
                  <div aria-hidden="true" className="absolute -inset-x-10 -bottom-6 -top-8 -z-10 bg-gradient-to-t from-ground via-ground/85 via-75% to-transparent lg:hidden" />
                  {hint}
                  <div className="pointer-events-auto mt-3 flex w-fit flex-wrap items-center gap-x-5 gap-y-1">{first}{toggle}</div>
                </div>
              )}
            </div>
          </div>
        </section>
        <div className="border-t border-line bg-ground"><div className="mx-auto max-w-6xl px-5 py-5 sm:px-10 lg:px-6">{source}</div></div>
      </Layout>
    );

  return (
    <Layout wide>
      {heading}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {filters}
        <span className="ms-auto px-2">{toggle}</span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_17rem]">
        <ul className="grid max-h-[min(38rem,70vh)] grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] content-start gap-2 overflow-y-auto rounded-2xl border border-line p-3">
          {shown.map((i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={picked === i}
                aria-label={`${CONDITIONS[data.cases[i].type].name}, case ${i + 1}`}
                onClick={() => setPicked(i)}
                className={`block aspect-square w-full rounded-lg ${picked === i ? "ring-2 ring-accent" : ""}`}
                style={cutOut(i, data, sheet)}
              />
            </li>
          ))}
        </ul>
        <aside className="rounded-2xl border border-line bg-surface p-5" aria-live="polite">
          {picked != null && data ? (
            <Case i={picked} data={data} onStep={step} />
          ) : (
            <>
              {hint}
              <div className="mt-4">{first}</div>
              <p className="mt-4 text-sm text-muted">{shown.length} shown</p>
            </>
          )}
        </aside>
      </div>
      <div className="mt-4">{source}</div>
    </Layout>
  );
}
