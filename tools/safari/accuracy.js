const { predictOnDevice } = await import("/src/lib/onDevice.js");
const rows = (await (await fetch("/parity-files/reference.json")).json()).filter((r) => r.kind === "phone test photo");
const out = {};
for (const r of rows) {
  const blob = await (await fetch(`/parity-files/${r.file}`)).blob();
  const got = await predictOnDevice(new File([blob], r.file, { type: blob.type }), { source: "phone" });
  out[r.file] = { triage: got.triage, python: r.probs };
}
return JSON.stringify(out);
// SHOT accuracy
