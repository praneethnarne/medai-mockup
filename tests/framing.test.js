import assert from "node:assert/strict";
import { test } from "node:test";
import { frameHint, framing } from "../src/lib/framing.js";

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

test("the photo is cut to the circle, whatever the camera's shape", () => {
  for (const [w, h] of [[1920, 1440], [1440, 1920], [1280, 720], [640, 480], [320, 240]]) {
    const { side, x, y, zoom, circle } = framing(w, h);
    const whole = Math.min(w, h);
    assert.ok(Math.abs((whole / zoom) * circle - side) < 1e-6); // the circle on the screen holds exactly what is kept
    assert.ok(circle <= 1 && zoom >= 1);
    assert.ok(Math.abs(x + side / 2 - w / 2) <= 0.5 && Math.abs(y + side / 2 - h / 2) <= 0.5);
    assert.ok(side >= Math.min(448, whole)); // enough pixels, however small the camera
  }
  assert.equal(framing(1920, 1440).side, 835);
});
