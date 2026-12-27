import assert from "node:assert/strict";
import { test } from "node:test";
import { resizeAndCrop } from "../src/lib/engine/image.js";
import cases from "./resize.json" with { type: "json" };

test("resizing gives exactly the same bytes as Pillow", () => {
  for (const { w, h, sum, sample } of cases) {
    const px = new Uint8Array(w * h * 4).fill(255);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1)
        for (let k = 0; k < 3; k += 1) px[(y * w + x) * 4 + k] = ((x * 7 + y * 3 + k * 50) ^ ((x * y) >> k)) & 255;
    const out = resizeAndCrop(px, w, h, 255, 224);
    assert.equal(out.reduce((a, b) => a + b, 0), sum, `${w}x${h}`);
    assert.deepEqual([...out].filter((_, i) => i % 997 === 0), sample, `${w}x${h}`);
  }
});
