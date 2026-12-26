import { useCallback, useMemo, useState } from "react";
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

function Case({ i, data, onStep }) {
  const c = data.cases[i];
  const g = GROUP[groupOf(c)];
  const said = saidOf(c, data);
  const wrong = gotWrong(c, data);
  return (
    <div>
      <div className="flex gap-4 lg:block">
        <span className="block aspect-square w-32 shrink-0 rounded-xl bg-ground lg:w-full lg:max-w-56" style={cutOut(i, data, sheet)} />
        <div className="min-w-0 lg:mt-4">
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
  const onFlat = useCallback(() => { setNo3d(true); setGrid(true); }, []);

  const scan = scans.find((s) => s.id === params.get("scan"));
  const care = scan && spotCare(scan.spotId ? scans.filter((s) => s.spotId === scan.spotId) : [scan])?.level;
  const you = useMemo(() => {
    if (!comparable(scan, data) || statusOf(scan) !== "answer") return null;
    const { ids, show, most } = compare(scan, data, answerRisk(scan), care);
    return show ? { at: onMap(scan.place.at, data), photo: scan.photoUrl ?? scan.cropUrl, near: ids, most } : null;
  }, [scan?.id, data, care]); // by id: a save in another tab reloads every scan, and the map shouldn't restart for that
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

  return (
    <Layout wide>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{you ? "Your photo among real cases" : "Real cases, sorted by the model"}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        {data ? data.cases.length : "Hundreds of"} photos with a known diagnosis. The more alike two look to the model, the closer they sit.
        {you && " Yours has the white ring, with lines to its closest matches."}
      </p>

      {you && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Link to={`/result/${scan.id}`} className="inline-flex min-h-11 items-center font-medium text-accent-dark hover:underline">Your result: {titleOf(scan)}</Link>
          <TriageBadge triage={care} size="sm" />
          {you.most || care !== "routine" ? (
            <span className="text-muted">These cases don't change that advice.</span>
          ) : (
            <span className="font-medium text-prompt">Most of these disagree with it. Show the spot to a doctor rather than relying on the result.</span>
          )}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Which cases">
          {[...(you ? [["near", "Closest to yours"]] : []), ...FILTERS].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setFilter(id); setPicked(null); }} className={chip(filter === id)}>
              {GROUP[id] && <span aria-hidden="true" className={`size-2.5 rounded-full ${GROUP[id].dot}`} />}
              {label}
            </button>
          ))}
        </div>
        {!no3d && <button type="button" onClick={() => setGrid(!grid)} className="ms-auto min-h-11 px-2 text-sm font-medium text-accent-dark hover:underline">{grid ? "Show in 3D" : "Show as a grid"}</button>}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_17rem]">
        {grid ? (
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
        ) : (
          // The key gives a fresh canvas if your photo arrives after the map: a released one can't be reused.
          <CasesMap key={you ? `${scan.id} ${care}` : "all"} data={data} looks={looks} you={you} onPick={setPicked} onFlat={onFlat} className="h-[min(26rem,65vh)] rounded-2xl border border-line sm:h-[min(38rem,70vh)]" />
        )}
        <aside className="rounded-2xl border border-line bg-surface p-5" aria-live="polite">
          {picked != null && data ? (
            <Case i={picked} data={data} onStep={step} />
          ) : (
            <>
              <p className="font-semibold">{grid ? "Choose a photo" : "Drag to turn it, tap a photo"}</p>
              <p className="mt-1 text-sm text-muted">You'll see what it really was, and what the model said.</p>
              {shown.length > 0 && <button type="button" onClick={() => setPicked(shown[0])} className="mt-4 min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-ground">Go through them one by one</button>}
              <p className="mt-4 text-sm text-muted">{shown.length} shown</p>
            </>
          )}
        </aside>
      </div>

      <p className="mt-4 max-w-2xl text-sm text-muted">
        The model never trained on these. They come from PAD-UFES-20, Federal University of Espírito Santo (CC BY 4.0), cut to small squares.
        Photos showing an eye, nose or mouth were left out.
      </p>
    </Layout>
  );
}
