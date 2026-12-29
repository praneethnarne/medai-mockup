import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Layout from "../components/Layout.jsx";
import GradcamPanel from "../components/GradcamPanel.jsx";
import CareGuidance from "../components/CareGuidance.jsx";
import DoctorSummary from "../components/DoctorSummary.jsx";
import KnownCases from "../components/KnownCases.jsx";
import Relief from "../components/Relief.jsx";
import ProbabilityBars from "../components/ProbabilityBars.jsx";
import Section, { More } from "../components/Section.jsx";
import SymptomPicker from "../components/SymptomPicker.jsx";
import { REGIONS } from "../data/bodyRegions.js";
import BODY_EVAL from "../data/bodySiteEval.json";
import { CONDITIONS, DISCLAIMER, TRIAGE } from "../data/conditions.js";
import { FAILED } from "../lib/engine/selfCheck.js";
import { EMERGENCY, GROUPS } from "../data/groups.js";
import { predictOnDevice } from "../lib/onDevice.js";
import { NOT_DELETED, NO_ROOM, deleteScan, originalOf, trackSpot, updateScan, useStore } from "../lib/store.js";
import { UNNAMED } from "../lib/places.js";
import { barFor, careLevel, doubted, isGroupAnswer, middleDisagrees, riskOverridesType, spotCare, statusOf, titleOf, topRisk, versionOf, warningSigns } from "../lib/triage.js";

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const whole = (v) => `${Math.round(v * 100)}%`;
const RISK_WORDS = { malignant: "cancer", indeterminate: "pre-cancer", benign: "harmless" };
const RISK_BAR = { malignant: "bg-urgent", indeterminate: "bg-prompt", benign: "bg-accent" };
const QUALITY_WORDS = { blurry: "blurry", dark: "dark", bright: "very bright" };

const btn = "flex min-h-11 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface";

// The model answers when it is sure enough of the RISK GROUP, not of the single type: that is
// how its threshold was set. So this bar shows the risk-group score, with a tick at the threshold.
function RiskMeter({ result }) {
  const risk = topRisk(result);
  const value = risk ? result.triage[risk] : result.confidence;
  const bar = barFor(result);
  const passed = value >= bar;
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-mono text-2xl font-medium tabular-nums">{!passed && whole(value) === whole(bar) ? `${(Math.floor(value * 1000) / 10).toFixed(1)}%` : whole(value)}</span>
        <span className="text-sm text-muted">{risk ? `score for ${RISK_WORDS[risk]}` : "match score"}</span>
      </p>
      <div className="relative mt-2 h-2.5 rounded-full bg-routine-wash">
        <span
          className={`absolute inset-y-0 left-0 rounded-full ${passed ? RISK_BAR[risk] ?? "bg-accent" : "bg-muted/60"}`}
          style={{ width: `${Math.max(value * 100, 2)}%` }}
        />
        <span aria-hidden="true" className="absolute -top-1 h-4.5 w-0.5 rounded bg-ink" style={{ left: `${bar * 100}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-muted">{bar > (result.threshold ?? 0) ? "It only says harmless" : "It only gives an answer"} above {whole(bar)} (the white mark).</p>
    </div>
  );
}

function RiskMix({ triage }) {
  const parts = [
    ["malignant", "Cancer", "bg-urgent"],
    ["indeterminate", "Pre-cancer", "bg-prompt"],
    ["benign", "Harmless", "bg-accent"],
  ];
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-routine-wash">
        {parts.map(([key, , bar]) => <span key={key} className={bar} style={{ width: `${(triage[key] ?? 0) * 100}%` }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map(([key, label, bar]) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-2.5 rounded-full ${bar}`} />
            <span className="text-muted">{label}</span>
            <span className="font-mono text-xs">{whole(triage[key] ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// With these, a score would lend weight to something that isn't an answer.
const NO_SCORES = ["unfamiliar", "blank"];

function headline(result) {
  const condition = CONDITIONS[result.predicted];
  const status = statusOf(result);
  if (status === "blank")
    return {
      over: "No answer",
      title: "There's nothing to see in this photo",
      text: "It looks blank. Take a photo of the spot in good light, with skin showing all round it.",
    };
  if (status === "unfamiliar")
    return {
      over: "No answer",
      title: "I don't recognise this photo",
      text: "It doesn't look like the skin spots the model learned from. Retake it in good light, with skin showing all round the spot. If you're worried about it, show it to a doctor.",
    };
  if (status === "unsure" && middleDisagrees(result))
    return {
      over: "No answer",
      title: "Not sure enough to say",
      text: "The whole photo looks harmless, but its middle, seen closer, does not. Take another from nearer, so that the spot fills about half the picture, and show the spot to a doctor.",
    };
  if (status === "unsure")
    return {
      over: "No answer",
      title: "Not sure enough to say",
      text: `The score is too low to rely on${condition ? ` (its best guess was ${condition.name.toLowerCase()})` : ""}. That isn't reassurance. Show the spot to a doctor.`,
    };
  const risk = riskOverridesType(result);
  if (risk)
    return {
      over: "Needs checking",
      title: titleOf(result),
      text: `No single type stands out, but together the ${RISK_WORDS[risk]} types score ${whole(result.triage[risk])}. That matters more than the closest single match (${condition.name.toLowerCase()}, ${whole(result.confidence)}).`,
    };
  return { over: "Looks most like", title: condition?.name ?? titleOf(result), clinical: condition?.clinical, text: condition?.plain };
}

function Hero({ result, level }) {
  const h = headline(result);
  const photo = result.photoUrl ?? result.cropUrl ?? result.imageUrl;
  return (
    <section className="result-hero rounded-2xl border border-line bg-surface p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        {photo && <img src={photo} alt="Your photo" className="size-28 shrink-0 rounded-xl object-cover sm:size-36" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted">{h.over}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-4xl">{h.title}</h1>
          {h.clinical && <p className="text-sm text-muted">Doctors call it {lower(h.clinical)}</p>}
          {!NO_SCORES.includes(statusOf(result)) && <p className={`mt-2 text-lg font-semibold ${TONE[level]}`}>{TRIAGE[level].label}</p>}
          <p className="mt-2 max-w-xl text-base text-muted">{h.text}</p>
        </div>
      </div>
      {result.confidence != null && !NO_SCORES.includes(statusOf(result)) && (
        <div className="mt-5 border-t border-line pt-5">
          <RiskMeter result={result} />
        </div>
      )}
    </section>
  );
}

const TONE = { urgent: "text-urgent", prompt: "text-prompt", routine: "text-ink" };

/** An answer with a real heatmap opens on the photo itself, in 3D. The advice is up here too, not only further down. */
function BigHero({ result, level }) {
  const h = headline(result);
  return (
    <section className="result-hero relative grid items-center gap-x-10 gap-y-4 lg:min-h-[calc(100svh-13rem)] lg:grid-cols-[1fr_1.25fr]">
      <div aria-hidden="true" className="absolute -inset-x-6 -inset-y-10 -z-10 lg:left-1/3" style={{ background: "radial-gradient(closest-side, rgb(18 60 66 / 0.7), rgb(9 24 32 / 0.4) 55%, transparent)" }} />
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{h.over}</p>
        <h1 className="mt-1 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl xl:text-6xl">{h.title}</h1>
        {h.clinical && <p className="mt-1 text-sm text-muted">Doctors call it {lower(h.clinical)}</p>}
        <p className={`mt-4 text-xl font-semibold ${TONE[level]}`}>{TRIAGE[level].label}</p>
        <p className="mt-3 max-w-xl text-base text-ink/80">{h.text}</p>
        <div className="mt-6 max-w-md"><RiskMeter result={result} /></div>
      </div>
      <div>
        <Relief photo={result.cropUrl} whole={result.photoUrl} heat={result.heatUrl} alt="Your photo, raised where the model looked." className="aspect-[5/4] lg:aspect-auto lg:h-[min(40rem,64svh)]" />
      </div>
    </section>
  );
}

function GroupGuidance({ group, confidence }) {
  const g = GROUPS[group];
  return (
    <>
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <p className="text-sm font-medium text-muted">Looks most like</p>
        <h1 className="mt-0.5 text-3xl font-bold tracking-tight sm:text-4xl">{g.name}</h1>
        <p className="mt-2 max-w-md text-base text-muted">{g.plain}</p>
        <p className="mt-3 text-sm text-muted">Match score <span className="font-mono text-ink">{whole(confidence)}</span></p>
      </section>
      <Section title="What to do next" why={g.headline}>
        <p className="rounded-xl bg-ground p-4 text-sm">{g.seekCare}</p>
        <div className="mt-3 grid items-start gap-3 sm:grid-cols-2">
          <More label="Get emergency help if">
            <ul className="flex list-disc flex-col gap-1.5 ps-5 text-sm text-muted">{EMERGENCY.map((x) => <li key={x}>{x}</li>)}</ul>
          </More>
          <More label="What you can do now">
            <ul className="flex list-disc flex-col gap-1.5 ps-5 text-sm text-muted">{g.selfCare.map((x) => <li key={x}>{x}</li>)}</ul>
          </More>
        </div>
      </Section>
    </>
  );
}

function careReason(result) {
  const signs = warningSigns(result.symptoms);
  if (signs.length && careLevel(result) === "prompt" && careLevel({ ...result, symptoms: {} }) === "routine")
    return `You said it is ${signs.join(", ").toLowerCase()}. A doctor should look at that, whatever the photo shows.`;
  const risk = riskOverridesType(result);
  if (risk) return `Taken together, the ${RISK_WORDS[risk]} types score highest. A doctor needs to look at it.`;
  if (doubted(result) && careLevel({ ...result, doubtSkin: false, shownAnyway: false, looksLike: null, firstLevel: null, status: "answer" }) === "routine")
    return "The app wasn't sure about this photo, so don't rely on a harmless answer.";
  if (keptFromFirst(result))
    return "With the other setting, the app did not call this photo harmless. It keeps to the more careful advice.";
  return null;
}

/** The advice comes from the first of two checks, not from the answer on screen. */
const keptFromFirst = (r) => careLevel(r) !== careLevel({ ...r, firstLevel: null });

// What a photo sent with the wrong setting looks like: the words, and the setting it should have had.
const WRONG_SETTING = {
  clinic: { looks: "This looks like a photo from a clinic skin magnifier.", was: "a phone photo", ask: "Did it come from one?", again: "Yes, check it as a clinic photo", source: "dermatoscope" },
  phone: { looks: "This looks like an ordinary phone photo.", was: "one from a clinic skin magnifier", ask: "Was it taken with a phone or camera?", again: "Yes, check it as a phone photo", source: "phone" },
};

/** The wrong model answered: say so, and offer the right one. */
function WrongSetting({ result }) {
  const [state, setState] = useState(null); // null | "busy" | "failed"
  const { looks, was, ask, again, source } = WRONG_SETTING[result.looksLike];
  async function recheck() {
    setState("busy");
    try {
      const photo = originalOf(result.id) ?? (await (await fetch(result.photoUrl)).blob());
      const next = await predictOnDevice(photo, { source });
      await updateScan(result.id, { ...next, id: result.id, photoUrl: result.photoUrl, source, shownAnyway: false, rechecked: true, firstLevel: careLevel({ ...result, looksLike: null, symptoms: {} }) });
    } catch (e) {
      setState(e.message === FAILED ? "wrong" : "failed");
    }
  }
  if (result.rechecked)
    return (
      <p className="rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
        <span className="font-semibold text-prompt">Neither setting fits this photo.</span> The app checked it both ways and it looked wrong each time, so don't rely on this result.
      </p>
    );
  return (
    <div className="rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
      <p><span className="font-semibold text-prompt">{looks}</span> It was checked as {was}, and that can make a cancer look harmless.</p>
      <p className="mt-2 font-semibold">{ask}</p>
      <button type="button" disabled={state === "busy"} onClick={recheck} className="mt-2 min-h-11 rounded-lg bg-accent px-5 font-semibold text-on-accent hover:bg-accent-dark disabled:opacity-60">
        {state === "busy" ? "Checking" : again}
      </button>
      {state === "wrong" && <p role="alert" className="mt-2">{FAILED}</p>}
      {state === "failed" && <p role="alert" className="mt-2">That didn't work. The first time, it needs a connection to load the other model.</p>}
    </div>
  );
}

function BodySite({ region }) {
  const site = REGIONS[region]?.site;
  const e = BODY_EVAL.body_site[site];
  if (!e) return null;
  return (
    <p>
      On {e.n} test photos of the {site.toLowerCase()}, it picked the right risk group {whole(e.accuracy)} of the time
      {e.low_support ? ", but that is too few photos to rely on" : ""}.
    </p>
  );
}

export default function Result() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { scans, spots, ready, saveFailed } = useStore();
  const result = scans.find((s) => s.id === id);
  const [confirming, setConfirming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [stuck, setStuck] = useState(false);

  if (!ready) return <Layout />;
  if (!result) {
    return (
      <Layout>
        <h1 className="text-2xl font-bold tracking-tight">This result is gone</h1>
        <p className="mt-2 max-w-prose text-muted">
          Results are deleted when you close the tab, unless you choose to keep them on this device from your history.
        </p>
        <Link to="/detect" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark">
          Check a spot
        </Link>
      </Layout>
    );
  }

  const spot = spots.find((s) => s.id === result.spotId);
  const earlier = spot ? scans.filter((s) => s.spotId === spot.id && s.createdAt < result.createdAt) : [];
  const group = isGroupAnswer(result);
  const level = careLevel(result);
  const nTypes = Object.keys(result.probabilities ?? {}).length;
  const live = result.simulated === false;

  const issues = result.quality?.issues ?? [];
  // The big opening is for answers with nothing to warn about: a caution must be seen without scrolling.
  const caution = result.looksLike || result.doubtSkin || result.shownAnyway || issues.length > 0;
  const big = !group && !caution && statusOf(result) === "answer" && Boolean(result.heatUrl && result.cropUrl);
  const reason = careReason(result);
  const warned = spotCare([result, ...earlier]);
  const worstLevel = warned?.level ?? level; // an earlier warning about this spot still counts

  async function track() {
    const spotId = await trackSpot(result, REGIONS[result.region]?.label ?? UNNAMED);
    navigate(`/spot/${spotId}`);
  }

  return (
    <Layout wide={big}>
      <DoctorSummary result={result} spot={spot} earlier={earlier} warned={warned && warned.from !== result ? warned : null} />
      <div className="print:hidden">
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Link to="/dashboard" className="font-medium text-accent-dark hover:underline">Your scans</Link>
          {spot && <Link to={`/spot/${spot.id}`} className="font-medium text-accent-dark hover:underline">{spot.name}</Link>}
          <span className="text-muted">
            {new Date(result.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </span>
        </div>

        {saveFailed && <p role="alert" className="mb-4 rounded-xl bg-urgent-wash px-4 py-3 text-sm text-urgent">{NO_ROOM}</p>}
        {warned && warned.from !== result && (
          <p className="mb-4 rounded-xl border border-urgent/30 bg-urgent-wash px-4 py-3 text-sm">
            <span className="font-semibold text-urgent">{TRIAGE[warned.level].label}.</span> That was the advice for{" "}
            <Link to={`/result/${warned.from.id}`} className="underline">an earlier photo of this spot</Link>, and a milder answer now doesn't cancel it.
          </p>
        )}
        {!live && (
          <p className="mb-4 rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
            <span className="font-semibold text-prompt">Simulated result.</span> No trained model looked at this photo.
          </p>
        )}

        <div className={big ? "" : "mx-auto max-w-4xl"}>
          {group ? <GroupGuidance group={result.kind.top} confidence={result.kind.confidence} /> : big ? <BigHero result={result} level={level} /> : <Hero result={result} level={level} />}
        </div>

        <div className="mx-auto mt-4 flex max-w-4xl flex-col gap-4">

          {statusOf(result) === "blank" && (
            <div className="flex flex-wrap gap-3">
              <Link to="/detect" className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-semibold text-on-accent hover:bg-accent-dark">Take another photo</Link>
              <button type="button" onClick={() => updateScan(result.id, { shownAnyway: true })} className="min-h-11 rounded-xl border border-line px-5 font-semibold hover:bg-surface">
                Show the result anyway
              </button>
            </div>
          )}
          {WRONG_SETTING[result.looksLike] && statusOf(result) !== "blank" && <WrongSetting key={result.id} result={result} />}
          {(result.doubtSkin || result.shownAnyway) && statusOf(result) !== "blank" && (
            <p className="rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
              <span className="font-semibold text-prompt">Check the photo.</span> The app isn't sure it shows skin. If it does, a clearer one
              with skin showing all round the spot may help. The app makes this mistake more often with darker skin.
            </p>
          )}

          {issues.length > 0 && (
            <p className="rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
              <span className="font-semibold text-prompt">This photo looks {issues.map((q) => QUALITY_WORDS[q]).join(" and ")}.</span>{" "}
              That can change the answer. A clearer one is worth trying.
            </p>
          )}

          {!group && statusOf(result) === "answer" && <CareGuidance code={result.predicted} level={level} reason={reason} />}
          {!group && statusOf(result) !== "answer" && warningSigns(result.symptoms).length > 0 && (
            <p className="rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3 text-sm">
              <span className="font-semibold text-prompt">See a doctor about this.</span> You said it is{" "}
              {warningSigns(result.symptoms).join(", ").toLowerCase()}, and that matters more than the photo.
            </p>
          )}

          {statusOf(result) !== "blank" && (result.heatUrl || result.focus) && (
            <GradcamPanel key={String(big)} photoUrl={result.photoUrl} imageUrl={result.photoUrl ?? result.imageUrl} focus={result.focus} cropUrl={result.cropUrl} heatUrl={result.heatUrl} flatOnly={big} />
          )}

          {!group && statusOf(result) === "answer" && result.place && <KnownCases result={result} level={worstLevel} />}

          {!group && nTypes > 1 && !NO_SCORES.includes(statusOf(result)) && (
            <Section title="How the scores compare" why="These rank the possibilities against each other. They are not your chance of having something.">
              {result.triage && <div className="mb-6"><RiskMix triage={result.triage} /></div>}
              <ProbabilityBars probabilities={result.probabilities} predicted={result.predicted} limit={showAll ? undefined : 3} />
              {nTypes > 3 && (
                <button type="button" onClick={() => setShowAll(!showAll)} className="mt-3 min-h-11 text-sm font-medium text-accent-dark hover:underline">
                  {showAll ? "Show top 3" : `Show all ${nTypes} types`}
                </button>
              )}
            </Section>
          )}

          <Section title="For your records" why="A one-page summary to print or save as a PDF and take to a doctor.">
            <p className="mb-2 text-sm font-medium">What you've noticed</p>
            <SymptomPicker value={result.symptoms} onChange={(symptoms) => updateScan(result.id, { symptoms })} />
            <label className="mt-4 block text-sm font-medium" htmlFor="note">Your note</label>
            <textarea
              id="note"
              rows="2"
              defaultValue={result.note ?? ""}
              onBlur={(e) => updateScan(result.id, { note: e.target.value.trim() })}
              placeholder="When you first saw it, anything it reacted to…"
              className="mt-1.5 w-full rounded-lg border border-line bg-ground px-3 py-2 text-sm placeholder:text-muted"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => window.print()} className="flex min-h-11 items-center rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-dark">
                Print or save as PDF
              </button>
              {spot ? (
                <Link to={`/spot/${spot.id}`} className={btn}>See {spot.name} over time</Link>
              ) : (
                <button type="button" onClick={track} className={btn}>Track this spot over time</button>
              )}
            </div>
          </Section>

          <More label="Technical details">
            <div className="flex flex-col gap-2 text-sm text-muted">
              <p>
                {live ? `Trained model ${result.model}, ${result.onDevice ? "run on this device" : "run on a model server"}` : "Simulation"}
                {result.inferenceMs ? `, ${result.inferenceMs} ms` : ""}. {live && (result.calibrated ? "Calibrated." : "Not calibrated.")}
                {result.selfChecked && " It scored a known picture correctly on this device first."}
              </p>
              {versionOf(result) && <p>{versionOf(result)}. Mention this if you report a problem.</p>}
              {live && result.source !== "dermatoscope" && <BodySite region={result.region} />}
              <p><Link to="/about" className="text-accent-dark underline">How accurate is it?</Link></p>
            </div>
          </More>
        </div>

        <div className="mx-auto mt-6 flex max-w-4xl flex-wrap items-center gap-3">
          <Link to={spot ? `/detect?spot=${spot.id}` : "/detect"} className="flex min-h-12 items-center rounded-lg bg-accent px-6 font-semibold text-on-accent hover:bg-accent-dark">
            Check another photo
          </Link>
          {confirming ? (
            <>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deleteScan(result.id);
                    navigate(spot ? `/spot/${spot.id}` : "/dashboard", { replace: true });
                  } catch {
                    setStuck(true);
                  }
                }}
                className="min-h-11 rounded-lg bg-urgent-wash px-4 text-sm font-semibold text-urgent"
              >
                Delete for good
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={btn}>Keep it</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="min-h-11 px-3 text-sm text-muted hover:text-ink">Delete this scan</button>
          )}
          {stuck && <p role="alert" className="w-full text-sm text-urgent">{NOT_DELETED}</p>}
        </div>
        <p className="mx-auto mt-4 max-w-4xl text-xs text-muted">{DISCLAIMER}</p>
      </div>
    </Layout>
  );
}
