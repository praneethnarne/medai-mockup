import { CONDITIONS, TRIAGE } from "../data/conditions.js";
import Section, { More } from "./Section.jsx";

const tone = {
  urgent: "border-urgent/30 bg-urgent-wash text-urgent",
  prompt: "border-prompt/30 bg-prompt-wash text-prompt",
  routine: "border-line bg-routine-wash text-ink",
};

function List({ items }) {
  return (
    <ul className="flex list-disc flex-col gap-2 ps-4 text-sm leading-relaxed text-muted marker:text-muted/60">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

/** level: the final care level (lib/triage.js). reason: why it is higher than the type alone suggests. */
export default function CareGuidance({ code, level, reason }) {
  const condition = CONDITIONS[code];
  if (!condition) return null;
  const tier = TRIAGE[level];

  return (
    <Section title="What to do next">
      <div className={`rounded-xl border p-4 ${tone[level]}`}>
        <p className="text-base font-semibold">{tier.label}</p>
        <p className="mt-1 text-sm text-ink">{reason ?? tier.note}</p>
        {level === "routine" && <p className="mt-2 text-sm text-ink">It can mistake a melanoma for an ordinary mole. If this spot is new, changing or unlike your others, see a doctor anyway.</p>}
      </div>
      <div className="mt-3 grid items-start gap-3 sm:grid-cols-2">
        {/* Advice for a harmless type would contradict a raised care level, so it is left out. */}
        {level === condition.triage && (
          <More label={level === "routine" ? "Looking after it" : "While you wait"}>
            <List items={condition.selfCare} />
          </More>
        )}
        <More label="Get seen sooner if">
          <List items={condition.redFlags} />
        </More>
      </div>
    </Section>
  );
}
