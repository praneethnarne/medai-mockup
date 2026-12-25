import assert from "node:assert/strict";
import { test } from "node:test";
import { placeName, placesOf } from "../src/lib/places.js";

const scan = (id, predicted, more = {}) => ({ id, status: "answer", predicted, region: "chest", simulated: false, ...more });

test("the most serious place comes first", () => {
  const out = placesOf([scan("a", "nv"), scan("b", "bcc"), scan("c", "mel")], []);
  assert.deepEqual(out.map((p) => p.level), ["urgent", "prompt", "routine"]);
});

test("a tracked spot shows once", () => {
  const spots = [{ id: "s", name: "Shoulder", region: "l_upper_arm" }];
  const out = placesOf([scan("new", "mel", { spotId: "s" }), scan("old", "nv", { spotId: "s" })], spots);
  assert.deepEqual(out.map((p) => [p.to, p.name, p.level]), [["/spot/s", "Shoulder", "urgent"]]);
});

test("a milder newer photo doesn't cancel an earlier warning, but a clear one settles an unclear one", () => {
  const spots = [{ id: "s", name: "Shoulder", region: "l_upper_arm" }];
  const level = (...scans) => placesOf(scans.map((s, i) => ({ ...s, id: String(i), spotId: "s" })), spots)[0]?.level;
  assert.equal(level(scan("", "nv"), scan("", "mel")), "urgent");
  assert.equal(level(scan("", "mel"), scan("", "nv")), "urgent");
  assert.equal(level(scan("", "nv"), scan("", "nv", { status: "unsure" })), "routine");
  assert.equal(level(scan("", "nv", { status: "unsure" }), scan("", "nv")), "prompt");
  assert.equal(level(scan("", "nv", { status: "blank" }), scan("", "mel")), "urgent");
  assert.equal(level(scan("", "nv", { status: "blank" })), undefined);
});

test("simulated results say so", () => {
  assert.equal(placesOf([scan("a", "nv", { simulated: true })], [])[0].simulated, true);
  assert.equal(placesOf([scan("a", "nv")], [])[0].simulated, false);
});

test("scans with no place are left out, and a scan whose spot was deleted still shows", () => {
  const out = placesOf([scan("a", "nv", { region: null }), scan("b", "nv", { spotId: "gone" })], []);
  assert.deepEqual(out.map((p) => p.to), ["/result/b"]);
});

test("a spot takes the name of its new place, unless you named it yourself", () => {
  assert.equal(placeName({ name: "Skin spot", region: null }, "chest"), "Chest");
  assert.equal(placeName({ name: "Chest", region: "chest" }, "abdomen"), "Abdomen");
  assert.equal(placeName({ name: "The itchy one", region: "chest" }, "abdomen"), "The itchy one");
});
