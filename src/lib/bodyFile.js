// The body as a small file (tools/body/build.js writes it), so a phone doesn't have to compute it.
const SCALE = 16000; // positions as whole numbers, about 0.06 mm on a 1.74 m figure

export function pack({ position, normal, index, region }, ids) {
  const n = region.length;
  const out = new ArrayBuffer(8 + n * 6 + index.length * 2 + n * 3 + n);
  new Uint32Array(out, 0, 2).set([n, index.length]);
  new Int16Array(out, 8, n * 3).set(Array.from(position, (v) => Math.round(v * SCALE)));
  new Uint16Array(out, 8 + n * 6, index.length).set(index);
  new Int8Array(out, 8 + n * 6 + index.length * 2, n * 3).set(Array.from(normal, (v) => Math.round(v * 127)));
  new Uint8Array(out, 8 + n * 9 + index.length * 2, n).set(region.map((r) => ids.indexOf(r)));
  return out;
}

export function unpack(buffer, ids) {
  const [n, m] = new Uint32Array(buffer, 0, 2);
  return {
    position: Float32Array.from(new Int16Array(buffer, 8, n * 3), (v) => v / SCALE),
    index: new Uint16Array(buffer, 8 + n * 6, m),
    normal: Float32Array.from(new Int8Array(buffer, 8 + n * 6 + m * 2, n * 3), (v) => v / 127),
    region: Array.from(new Uint8Array(buffer, 8 + n * 9 + m * 2, n), (i) => ids[i]),
  };
}
