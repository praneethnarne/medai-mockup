import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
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

// Gives public/sw.js the list of built files to keep for offline use, and a version that changes
// whenever any of them does.
const offlineFiles = {
  name: "offline-files",
  apply: "build",
  closeBundle() {
    const list = (dir, keep = () => true) =>
      existsSync(join("dist", dir)) ? readdirSync(join("dist", dir)).filter(keep).map((f) => `/${dir}/${f}`) : [];
    const files = ["/", "/icon.svg", ...list("assets"), ...list("samples"), ...list("models", (f) => f.endsWith(".json"))];
    const hash = createHash("sha256");
    for (const f of files) hash.update(readFileSync(join("dist", f === "/" ? "index.html" : f)));
    const sw = readFileSync("dist/sw.js", "utf8")
      .replace("__VERSION__", hash.digest("hex").slice(0, 10))
      .replace('["__FILES__"]', JSON.stringify(files));
    writeFileSync("dist/sw.js", sw);
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), parityFiles, offlineFiles],
  // onnxruntime-web finds its .wasm next to its own files, which pre-bundling would break.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  // 5173/5174 are kept free for the owner's other work.
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
