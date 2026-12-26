import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import sheet from "../assets/cases.webp";
import { CONDITIONS } from "../data/conditions.js";
import { comparable, compare, cutOut, loadCases } from "../lib/cases.js";
import { RISK_OF_TYPE, answerRisk } from "../lib/triage.js";
import Section from "./Section.jsx";

export const GROUP = {
  malignant: { label: "Cancer", dot: "bg-urgent", many: "cancers", one: "a cancer" },
  indeterminate: { label: "Pre-cancer", dot: "bg-prompt", many: "pre-cancers", one: "a pre-cancer" },
  benign: { label: "Harmless", dot: "bg-accent", many: "harmless", one: "harmless" },
};
const pct = (v) => `${Math.round(v * 100)}%`;

export function useCases() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let here = true;
    loadCases().then((d) => here && setData(d)).catch(() => {}); // without them the page simply has less on it
    return () => (here = false);
  }, []);
  return data;
}

/** The real cases closest to this photo. level: the advice already given, which this never changes. */
export default function KnownCases({ result, level }) {
  const data = useCases();
  if (!comparable(result, data)) return null;
  const risk = answerRisk(result);
  const { ids, same, most, right, show, silent } = compare(result, data, risk, level);
  if (silent) return null;
  const count = `${same === data.k ? `All ${same}` : `${same || "None"} of the ${data.k}`} closest ${same === 1 ? `is ${GROUP[risk].one}` : `are ${GROUP[risk].many}`}`;

  return (
    <Section title="The closest known cases" why={`Out of ${data.cases.length} real photos with a diagnosis, these look most like yours to the model. It never trained on them.`}>
      {show && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {ids.map((i) => {
            const c = data.cases[i];
            const g = GROUP[RISK_OF_TYPE[c.type]];
            return (
              <li key={c.id}>
                <span className="block aspect-square rounded-xl bg-ground" style={cutOut(i, data, sheet)} />
                <span className="mt-2 block text-sm font-medium leading-snug">{CONDITIONS[c.type].name}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><span aria-hidden="true" className={`size-2 rounded-full ${g.dot}`} />{g.label}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className={`text-sm ${show ? "mt-4" : ""} ${most ? "text-muted" : "rounded-xl border border-prompt/30 bg-prompt-wash px-4 py-3"}`}>
        {most ? (
          <>{count}, like the answer. On {data.nTest} other photos it answered, it was right {pct(right)} of the time when most cases agreed.</>
        ) : (
          <>
            <span className="font-semibold text-prompt">{count}, so this answer is less certain.</span>{" "}
            On {data.nTest} other photos it answered, it was right only {pct(right)} of the time when most disagreed.{" "}
            {level === "routine" ? "Show it to a doctor rather than relying on it." : "The advice above still stands."}
          </>
        )}
      </p>
      {show && (
        <Link to={`/cases?scan=${result.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent-dark hover:underline">
          See your photo among all {data.cases.length}
        </Link>
      )}
    </Section>
  );
}
