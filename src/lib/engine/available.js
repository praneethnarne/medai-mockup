const isPage = (res) => (res.headers.get("content-type") ?? "").includes("text/html"); // hosts often answer a missing file with the home page

const gone = (res) => res.status === 404 || res.status === 410 || (res.ok && isPage(res));

/**
 * Does this copy of the site ship the model?  yes | no | unknown
 *
 * "no" is what allows made-up results, so it needs the site itself to say the file isn't there.
 * A dropped connection, or a host that refuses to say (403, 405, 429), is "unknown". The .json is in git and the .onnx is not, so a fresh clone
 * has one without the other: both are checked.
 */
export async function modelHere(url, kept = async () => false) {
  if (await kept().catch(() => false)) return "yes"; // on this device already: no need to ask anyone
  const soon = () => ({ signal: AbortSignal.timeout?.(4000) }); // a network that never answers is "unknown"
  const meta = await fetch(`${url}.json`, soon()).catch(() => null);
  if (!meta) return "unknown";
  if (gone(meta)) return "no";
  if (!meta.ok) return "unknown";
  const model = await fetch(`${url}.onnx`, { method: "HEAD", ...soon() }).catch(() => null);
  if (!model) return "unknown";
  if (gone(model)) return "no";
  return model.ok ? "yes" : "unknown";
}
