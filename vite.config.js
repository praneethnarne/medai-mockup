import { createReadStream, existsSync } from "node:fs";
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

export default defineConfig({
  plugins: [react(), tailwindcss(), parityFiles],
  // onnxruntime-web finds its .wasm next to its own files, which pre-bundling would break.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  // 5173/5174 are kept free for the owner's other work.
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
