import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Development only: serves the photos for tools/parity when PARITY_DIR points at them.
const parityFiles = {
  name: "parity-files",
  configureServer(server) {
    const dir = process.env.PARITY_DIR;
    if (!dir) return;
    server.middlewares.use("/parity-files", (req, res) => {
      const file = join(dir, basename(decodeURIComponent(req.url.split("?")[0])));
      if (!existsSync(file)) return res.writeHead(404).end();
      createReadStream(file).pipe(res);
    });
  },
};

// The folder the site lives in. GitHub Pages: SITE_BASE=/medai-mockup/ npm run build
const BASE = process.env.SITE_BASE ?? "/";

// The published site is locked: no model server can be connected.
const LOCKED = process.env.VITE_LOCKED === "1";

const git = (args) => {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return ""; // not a git checkout
  }
};
const BUILD = git("rev-parse --short HEAD") ? git("rev-parse --short HEAD") + (git("status --porcelain -uno") ? "-changed" : "") : "unknown";

// What the browser lets the page do, whatever code ends up in it. In a locked build it can only talk to
// its own address: no requests, pictures or beacons to others. It does not cover opening another page, or
// public/sw.js, which has no policy of its own on GitHub Pages. (frame-ancestors would belong here too, but it only works as a server header, which
// GitHub Pages can't send.)
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self' blob: data:${LOCKED ? "" : " http: https: ws: wss:"}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const release = {
  name: "release",
  apply: "build",
  transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLICY }, injectTo: "head-prepend" }],
  closeBundle() {
    const models = Object.fromEntries(readdirSync("public/models").filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(join("public/models", f), "utf8"))).map((m) => [m.run, m.version]));
    writeFileSync("dist/version.json", JSON.stringify({ site: BUILD, committed: git("log -1 --format=%cI"), models }, null, 1) + "\n");
  },
};

// Gives public/sw.js the list of built files to keep for offline use, and a version that changes
// whenever any of them does.
const offlineFiles = {
  name: "offline-files",
  apply: "build",
  closeBundle() {
    const list = (dir, keep = () => true) =>
      existsSync(join("dist", dir)) ? readdirSync(join("dist", dir)).filter(keep).map((f) => `${dir}/${f}`) : [];
    const files = ["", "icon.svg", ...list("assets"), ...list("samples"), ...list("models", (f) => f.endsWith(".json"))];
    const hash = createHash("sha256");
    for (const f of files) hash.update(readFileSync(join("dist", f || "index.html")));
    const sw = readFileSync("dist/sw.js", "utf8")
      .replace("__VERSION__", hash.digest("hex").slice(0, 10))
      .replace('["__FILES__"]', JSON.stringify(files.map((f) => BASE + f)));
    writeFileSync("dist/sw.js", sw);
  },
};

// GitHub Pages has no "send everything to index.html" rule: each page needs a file of its own, and
// 404.html catches the rest (one result, one spot). .nojekyll makes it serve the files untouched.
const pagesFiles = {
  name: "github-pages-files",
  apply: "build",
  closeBundle() {
    if (BASE === "/") return;
    for (const page of ["dashboard", "detect", "cases", "inside", "present", "about", "404"]) copyFileSync("dist/index.html", `dist/${page}.html`);
    writeFileSync("dist/.nojekyll", "");
  },
};

export default defineConfig({
  base: BASE,
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [react(), tailwindcss(), parityFiles, release, offlineFiles, pagesFiles],
  // onnxruntime-web finds its .wasm next to its own files, which pre-bundling would break.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  // 5173/5174 are kept free for the owner's other work.
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
