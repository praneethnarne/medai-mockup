const isPage = (res) => (res.headers.get("content-type") ?? "").includes("text/html"); // hosts often answer a missing file with the home page

/**
 * Does this copy of the site ship the model?  yes | no | unknown
 *
 * "no" is what allows made-up results, so it needs the site itself to say the file isn't there.
 * A dropped connection is "unknown". The .json is in git and the .onnx is not, so a fresh clone
 * has one without the other: both are checked.
 */
export async function modelHere(url) {
  const meta = await fetch(`${url}.json`).catch(() => null);
  if (!meta || meta.status >= 500) return "unknown";
  if (!meta.ok || isPage(meta)) return "no";
  const model = await fetch(`${url}.onnx`, { method: "HEAD" }).catch(() => null);
  if (!model || model.status >= 500) return "unknown";
  return model.ok && !isPage(model) ? "yes" : "no";
}
