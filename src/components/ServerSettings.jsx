import { useEffect, useState } from "react";
import { checkServer, setServerUrl } from "../lib/predict.js";
import { More } from "./Section.jsx";

const DEFAULT_SERVER = "http://127.0.0.1:7860";

// For the project team: point the site at a model server instead of the built-in model.
export default function ServerSettings({ mode, serverUrl, forceLow, onForceLow }) {
  const [draft, setDraft] = useState(serverUrl || DEFAULT_SERVER);
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!serverUrl) return setState(null);
    let alive = true;
    setDraft(serverUrl);
    setState("checking");
    checkServer(serverUrl).then((ok) => alive && setState(ok ? "ok" : "down"));
    return () => {
      alive = false;
    };
  }, [serverUrl]);

  return (
    <More label="Advanced: use a model server">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setServerUrl(draft.trim() || DEFAULT_SERVER);
        }}
      >
        <input
          type="text"
          inputMode="url"
          autoCapitalize="off"
          spellCheck={false}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Model server address"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-ground px-3 font-mono text-sm"
        />
        <button type="submit" className="min-h-11 rounded-md border border-line px-4 text-sm font-medium hover:bg-ground">
          Connect
        </button>
      </form>
      {serverUrl && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm" role="status">
          <span className={state === "down" ? "text-urgent" : "text-muted"}>
            {{ checking: "Checking…", ok: "Connected.", down: "Not reachable." }[state]}
          </span>
          <button type="button" onClick={() => setServerUrl("")} className="min-h-11 text-accent-dark underline">
            Disconnect
          </button>
        </div>
      )}
      {mode === "simulation" && (
        <label className="mt-2 flex min-h-11 items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={forceLow} onChange={(e) => onForceLow(e.target.checked)} className="size-4 accent-[#2dd4bf]" />
          Simulation: show an unsure result
        </label>
      )}
    </More>
  );
}
