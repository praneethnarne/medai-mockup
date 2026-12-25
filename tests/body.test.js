// The 3D body must offer exactly the places the flat map does: their ids are saved with scans.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { REGIONS } from "../src/data/bodyRegions.js";
import { pack, unpack } from "../src/lib/bodyFile.js";
import { bodyMesh, distance, middleOf, ontoSkin, regionAt } from "../src/lib/bodyShape.js";

const ids = Object.keys(REGIONS);
const file = readFileSync(new URL("../src/assets/body.bin", import.meta.url));
const made = bodyMesh();
const mesh = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ids);

test("the shipped file is what the code makes (if not: npm run body)", () => {
  assert.ok(file.equals(Buffer.from(pack(made, ids))));
});

test("every place on the flat map can be reached in 3D, and nothing else", () => {
  assert.deepEqual([...new Set(mesh.region)].sort(), [...ids].sort());
});

test("sides are the person's own", () => {
  assert.equal(regionAt(middleOf(mesh, "l_hand")), "l_hand");
  assert.ok(middleOf(mesh, "l_hand")[0] > 0); // faces us, so their left is on our right
  assert.ok(middleOf(mesh, "back_l_hand")[0] > 0);
  assert.ok(middleOf(mesh, "face")[2] > 0 && middleOf(mesh, "upper_back")[2] < 0);
});

test("the surface is closed and faces outward", () => {
  const { position, index } = mesh;
  const edges = new Map();
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const tri = [...index.slice(i, i + 3)];
    assert.ok(tri.every((v) => v >= 0 && v < position.length / 3));
    tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3];
      edges.set(`${a},${b}`, (edges.get(`${a},${b}`) ?? 0) + 1);
    });
    const [a, b, c] = tri.map((v) => position.slice(v * 3, v * 3 + 3));
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  let open = 0;
  for (const [e, n] of edges) if (edges.get(e.split(",").reverse().join(",")) !== n) open += 1;
  assert.equal(open, 0);
  assert.ok(volume > 0.03 && volume < 0.12, `volume ${volume}`);
});

test("a nudged pin lands back on the skin", () => {
  for (const id of ids) {
    const [x, y, z] = middleOf(mesh, id);
    const p = ontoSkin([x + 0.04, y + 0.04, z]);
    assert.ok(Math.abs(distance(p)) < 0.002, `${id} ${distance(p)}`);
    assert.ok(Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 0.12, id);
  }
});

test("points sit on the skin", () => {
  let worst = 0;
  for (let i = 0; i < mesh.position.length; i += 3) worst = Math.max(worst, Math.abs(distance(mesh.position.slice(i, i + 3))));
  assert.ok(worst < 0.004, `worst ${worst}`);
});
