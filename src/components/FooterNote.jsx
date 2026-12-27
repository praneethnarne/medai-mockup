import { DISCLAIMER } from "../data/conditions.js";
import useEngine from "../lib/useLive.js";

export default function FooterNote() {
  const { mode } = useEngine();
  return (
    <>
      {DISCLAIMER} A final-year project at MLR Institute of Technology.
      {mode === "simulation" && " This copy has no trained model, so its results are simulated."}
    </>
  );
}
