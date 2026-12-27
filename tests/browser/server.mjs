// Serves a built site the way GitHub Pages does: page files without .html, 404.html for the rest.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

/** Another site, which would gladly take a photo. hits() is how many requests reached it. */
export function elsewhere() {
  let hits = 0;
  const server = http.createServer((req, res) => {
    hits += 1;
    res.writeHead(200, { "access-control-allow-origin": "*", "access-control-allow-headers": "*" });
    res.end("thanks");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ url: `http://localhost:${server.address().port}/`, hits: () => hits, stop: () => server.close() })));
}

/** change(path, bytes) may return other bytes, to imitate a damaged site. */
export function serve(dir, base, change = (_, bytes) => bytes) {
  const root = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const at = decodeURIComponent(req.url.split("?")[0]);
    let file = at.startsWith(base) ? path.join(root, at.slice(base.length)) : "";
    if (at === base) file = path.join(root, "index.html");
    if (file && !fs.existsSync(file) && fs.existsSync(`${file}.html`)) file += ".html";
    const found = file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found) file = path.join(root, "404.html");
    const bytes = change(at, fs.readFileSync(file));
    res.writeHead(found ? 200 : 404, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "content-length": bytes.length, "cache-control": "max-age=600" });
    res.end(req.method === "HEAD" ? undefined : bytes);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({
      origin: `http://localhost:${server.address().port}`,
      stop: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
    }));
  });
}
