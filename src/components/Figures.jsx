import e from "../data/evaluation.json";

const p = e.phone;
const pct = (v) => `${Math.round(v * 100)}%`;

export const GROUPS = { benign: ["Harmless", "bg-accent"], indeterminate: ["Pre-cancer", "bg-prompt"], malignant: ["Cancer", "bg-urgent"] };

// One dot per test photo, coloured by what the model called it.
export function Dots({ truth, big = false }) {
  const row = p.confusion[p.groups.indexOf(truth)];
  const total = row.reduce((a, b) => a + b, 0);
  const order = [truth, ...["malignant", "indeterminate", "benign"].filter((g) => g !== truth)];
  const count = (g) => row[p.groups.indexOf(g)];
  const title = { malignant: `${total} photos of skin cancer`, indeterminate: `${total} photos of pre-cancer`, benign: `${total} photos of harmless spots` }[truth];
  return (
    <figure>
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      <div aria-hidden="true" className="mt-2 flex flex-wrap gap-1">
        {order.flatMap((g) => Array.from({ length: count(g) }, (_, i) => (
          <span key={`${g}${i}`} className={`${big ? "size-3.5" : "size-2.5"} rounded-full ${GROUPS[g][1]}`} />
        )))}
      </div>
      <p className="mt-2 text-sm text-muted">
        {order.map((g, i) => (
          <span key={g}>
            {i > 0 && ", "}
            <b className="font-semibold text-ink">{count(g)}</b> called {GROUPS[g][0].toLowerCase()}
          </span>
        ))}
      </p>
    </figure>
  );
}

export function Bar({ label, value, note, big = false }) {
  return (
    <div>
      <div className={`flex items-baseline justify-between gap-4 ${big ? "text-lg" : "text-sm"}`}>
        <span>{label}</span>
        <span className="font-mono">{pct(value)}</span>
      </div>
      <div className={`mt-1.5 ${big ? "h-3" : "h-2"} rounded-full bg-routine-wash`}><span className="block h-full rounded-full bg-accent" style={{ width: pct(value) }} /></div>
      {note && <p className={`mt-1 ${big ? "text-base" : "text-xs"} text-muted`}>{note}</p>}
    </div>
  );
}

export const SKIN = { "I-II": "Lighter skin (types I to II)", "III-IV": "Medium skin (types III to IV)", "V-VI": "Darker skin (types V to VI)" };
