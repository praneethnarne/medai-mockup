import assert from "node:assert/strict";
import { test } from "node:test";
import { placesOf } from "../src/lib/places.js";

const scan = (id, predicted, more = {}) => ({ id, status: "answer", predicted, region: "chest", simulated: false, ...more });

test("the most serious place comes first", () => {
  const out = placesOf([scan("a", "nv"), scan("b", "bcc"), scan("c", "mel")], []);
  assert.deepEqual(out.map((p) => p.level), ["urgent", "prompt", "routine"]);
});

test("a tracked spot shows once, with its newest photo's advice", () => {
  const spots = [{ id: "s", name: "Shoulder", region: "l_upper_arm" }];
  const out = placesOf([scan("new", "mel", { spotId: "s" }), scan("old", "nv", { spotId: "s" })], spots);
  assert.deepEqual(out.map((p) => [p.to, p.name, p.level]), [["/spot/s", "Shoulder", "urgent"]]);
});

test("scans with no place are left out, and a scan whose spot was deleted still shows", () => {
  const out = placesOf([scan("a", "nv", { region: null }), scan("b", "nv", { spotId: "gone" })], []);
  assert.deepEqual(out.map((p) => p.to), ["/result/b"]);
});
