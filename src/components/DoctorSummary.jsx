import { REGIONS } from "../data/bodyRegions.js";
import { DISCLAIMER, TRIAGE, clinicalName } from "../data/conditions.js";
import { SYMPTOMS, barFor, careLevel, isGroupAnswer, middleDisagrees, statusOf, titleOf, versionOf } from "../lib/triage.js";
import evaluation from "../data/evaluation.json";

const pct = (v) => `${Math.round(v * 100)}%`;
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });

// One printed page to take to an appointment. Only appears when printing or saving as PDF.
export default function DoctorSummary({ result, spot, earlier = [], warned = null }) {
  const noticed = SYMPTOMS.filter((s) => result.symptoms?.[s.key]).map((s) => s.label);
  const photo = result.photoUrl ?? result.cropUrl ?? result.imageUrl;
  const e = evaluation.phone;
  const types = Object.entries(result.probabilities ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <article className="hidden text-[11pt] leading-snug text-black print:block">
      <header className="flex items-end justify-between border-b border-black pb-2">
        <div>
          <h1 className="text-[18pt] font-bold">Skin spot summary</h1>
          <p>For a doctor's appointment. Made with SpotScope, a student research project.</p>
        </div>
        <p className="text-right">{when(result.createdAt)}</p>
      </header>
      {result.simulated !== false && <p className="mt-2 border border-black p-2 font-bold">SIMULATED RESULT: not from a real model.</p>}

      <div className="mt-4 grid grid-cols-2 gap-4">
        {photo && <figure><img src={photo} alt="" className="h-64 w-full object-contain" /><figcaption>Photo</figcaption></figure>}
        {result.heatUrl && (
          <figure>
            <div className="relative mx-auto size-64">
              <img src={result.cropUrl} alt="" className="absolute inset-0 size-full" />
              <img src={result.heatUrl} alt="" className="absolute inset-0 size-full opacity-60" />
            </div>
            <figcaption>What influenced the model (red = most)</figcaption>
          </figure>
        )}
      </div>

      <h2 className="mt-4 text-[13pt] font-bold">From the patient</h2>
      <p>Where: {REGIONS[result.region]?.label ?? "not given"}{spot && ` (tracked as "${spot.name}")`}</p>
      <p>Noticed: {noticed.length ? noticed.join(", ").toLowerCase() : "nothing recorded"}</p>
      {result.note && <p className="whitespace-pre-wrap">Note: {result.note}</p>}

      <h2 className="mt-4 text-[13pt] font-bold">From the model</h2>
      {statusOf(result) === "blank" ? (
        <p>No result: the photo looked blank to the app.</p>
      ) : (
        <p>Result: {titleOf(result)}. Advice shown to the patient: {TRIAGE[careLevel(result)].label.toLowerCase()}.</p>
      )}
      {warned && (
        <p className="font-bold">
          An earlier photo of this spot ({new Date(warned.from.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}: {titleOf(warned.from)}) led to:{" "}
          {TRIAGE[warned.level].label.toLowerCase()}. The app keeps to that advice.
        </p>
      )}
      {statusOf(result) === "unsure" && middleDisagrees(result) && <p>The whole photo looked harmless to the model, but its middle, checked again as if from nearer, did not. So the app gave no answer.</p>}
      {(result.doubtSkin || result.shownAnyway) && <p>The app was not sure this photo shows skin, so its result is less reliable.</p>}
      {result.rechecked && careLevel(result) !== careLevel({ ...result, firstLevel: null }) && <p>Checked first with the other photo setting, it led to this advice. The second answer was milder, and the app keeps to the more careful one.</p>}
      {result.looksLike && result.rechecked && <p>The photo was checked as a phone photo and as a clinic skin magnifier photo, and fitted neither, so its result is less reliable.</p>}
      {result.looksLike === "clinic" && !result.rechecked && <p>This looks like a photo from a clinic skin magnifier, but it was checked as a phone photo, so its result is less reliable.</p>}
      {result.looksLike === "phone" && !result.rechecked && <p>This looks like a phone photo, but it was checked as one from a clinic skin magnifier, so its result is less reliable.</p>}
      {statusOf(result) !== "blank" && result.triage && (
        <p>
          Risk group: cancer {pct(result.triage.malignant ?? 0)}, pre-cancer {pct(result.triage.indeterminate ?? 0)}, harmless{" "}
          {pct(result.triage.benign ?? 0)}. This answer needs at least {pct(barFor(result))}.
        </p>
      )}
      {statusOf(result) !== "blank" && !isGroupAnswer(result) && types.length > 1 && (
        <p>Types: {types.map(([c, v]) => `${clinicalName(c)} ${pct(v)}`).join(", ")}</p>
      )}

      {earlier.length > 0 && (
        <>
          <h2 className="mt-4 text-[13pt] font-bold">Earlier photos of this spot</h2>
          <div className="flex gap-3">
            {earlier.slice(0, 4).map((s) => (
              <figure key={s.id}>
                <img src={s.photoUrl ?? s.cropUrl} alt="" className="size-32 object-cover" />
                <figcaption>{new Date(s.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}{statusOf(s) !== "blank" && `: ${titleOf(s)}, ${TRIAGE[careLevel(s)].short.toLowerCase()}`}</figcaption>
              </figure>
            ))}
          </div>
        </>
      )}

      <footer className="mt-5 border-t border-black pt-2 text-[9pt]">
        <p>{DISCLAIMER}</p>
        {versionOf(result) && <p>{versionOf(result)}.</p>}
        {result.source !== "dermatoscope" && result.simulated === false && (
          <p>
            Tested on {e.n} phone photos it had not seen: right risk group {pct(e.accuracy)} of the time; flagged{" "}
            {pct(e.malignantRecall)} of cancers as cancer. Less reliable on darker skin. Model: {result.model}.
          </p>
        )}
      </footer>
    </article>
  );
}
