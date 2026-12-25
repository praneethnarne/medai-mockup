import { useEffect, useState } from "react";
import { getMode, getServerUrl } from "./predict.js";

// Where results come from right now, kept in sync when the server address changes.
export default function useEngine() {
  const [engine, setEngine] = useState({ mode: getServerUrl() ? "server" : null, serverUrl: getServerUrl() });
  useEffect(() => {
    let alive = true;
    const update = async () => {
      const mode = await getMode();
      if (alive) setEngine({ mode, serverUrl: getServerUrl() });
    };
    update();
    window.addEventListener("medai-api-changed", update);
    window.addEventListener("storage", update);
    return () => {
      alive = false;
      window.removeEventListener("medai-api-changed", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return engine;
}
