import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 5173/5174 are kept free for the owner's other work.
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
});
