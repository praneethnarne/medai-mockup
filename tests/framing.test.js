import assert from "node:assert/strict";
import { test } from "node:test";
import { centreSquare, frameHint } from "../src/lib/framing.js";

const S = 224;
const picture = (at) => Uint8ClampedArray.from({ length: S * S * 4 }, (_, i) => (i % 4 === 3 ? 255 : at((i >> 2) % S, (i >> 2) / S | 0)));
const checks = (low, high) => (x, y) => (((x >> 2) + (y >> 2)) % 2 ? high : low);

test("hints name the problem, light before focus", () => {
  assert.match(frameHint(picture(checks(10, 40)), S, S).text, /dark/i);
  assert.match(frameHint(picture(() => 30), S, S).text, /dark/i); // flat and dark: light comes first
  assert.match(frameHint(picture(() => 250), S, S).text, /bright/i);
  assert.match(frameHint(picture(() => 140), S, S).text, /blurry/i);
  assert.equal(frameHint(picture(checks(100, 180)), S, S).ok, true);
});

test("the saved photo is the centred square", () => {
  assert.deepEqual(centreSquare(1920, 1080), { side: 1080, x: 420, y: 0 });
  assert.deepEqual(centreSquare(1080, 1920), { side: 1080, x: 0, y: 420 });
});
