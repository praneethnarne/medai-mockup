// A name used without being imported builds fine and then crashes the page. Catch it here.
// (Babel comes with the React plugin for Vite.)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const { parse } = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const src = new URL("../src/", import.meta.url);

test("every name used in src/ is defined or belongs to the browser", () => {
  const browser = new Set(["__BUILD__", "caches", "Cache", "OffscreenCanvas", "Worker", "self", "window", "document", "navigator", "localStorage", "sessionStorage", "indexedDB", "BroadcastChannel", "createImageBitmap", "requestAnimationFrame", "cancelAnimationFrame", "ResizeObserver", "IntersectionObserver", "FileReader", "Image", "IDBKeyRange", "history", "location", "matchMedia", "ImageData", "HTMLElement", "File"]);
  const bad = [];
  for (const file of readdirSync(src, { recursive: true }).filter((f) => /\.jsx?$/.test(f))) {
    const ast = parse(readFileSync(new URL(file, src), "utf8"), { sourceType: "module", plugins: ["jsx"] });
    traverse(ast, {
      Program(path) {
        for (const name of Object.keys(path.scope.globals)) if (!(name in globalThis) && !browser.has(name) && name !== "undefined") bad.push(`${file}: ${name}`);
      },
    });
    traverse.cache.clear();
  }
  assert.deepEqual(bad, []);
});
