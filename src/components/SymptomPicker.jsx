import { SYMPTOMS } from "../lib/triage.js";

export default function SymptomPicker({ value = {}, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {SYMPTOMS.map(({ key, label }) => (
        <label
          key={key}
          className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
            value[key] ? "border-accent/50 bg-accent-wash text-accent-dark" : "border-line text-muted hover:text-ink"
          }`}
        >
          <input
            type="checkbox"
            className="sr-only"
            checked={Boolean(value[key])}
            onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
    </div>
  );
}
