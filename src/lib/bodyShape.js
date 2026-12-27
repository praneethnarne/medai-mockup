// A plain figure, shaped here from simple rounded parts: no downloaded model, nothing to license.
// y is up (0 = floor, 1.74 = top of head) and it faces +z, so its left side is at +x.

const { min, max, hypot, abs } = Math;
const clamp = (v, a, b) => min(b, max(a, v));

/** Distance to a limb that narrows from radius ra at a to rb at b. */
function limb(p, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}
/** Approximate distance to an egg shape. */
function egg(p, c, r) {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const k0 = hypot(x / r[0], y / r[1], z / r[2]);
  const k1 = hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1;
}
/** Join two shapes with a soft seam of width k. */
function join(a, b, k) {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}

const head = (p) => {
  let d = egg(p, [0, 1.625, -0.008], [0.074, 0.108, 0.094]);
  d = join(d, egg(p, [0, 1.562, 0.022], [0.052, 0.062, 0.062]), 0.05);
  d = join(d, egg(p, [0, 1.595, 0.088], [0.012, 0.022, 0.014]), 0.02); // nose
  return join(d, egg([abs(p[0]), p[1], p[2]], [0.074, 1.6, -0.008], [0.01, 0.028, 0.017]), 0.012); // ears
};
const neck = (p) => limb(p, [0, 1.4, -0.022], [0, 1.56, -0.012], 0.056, 0.049);
const torso = (p) => {
  const q = [abs(p[0]), p[1], p[2]];
  let d = egg(p, [0, 1.27, -0.006], [0.158, 0.17, 0.104]);
  d = join(d, limb(q, [0.02, 1.425, -0.024], [0.158, 1.378, -0.018], 0.046, 0.055), 0.07); // shoulders
  d = join(d, egg(q, [0.066, 1.275, 0.056], [0.07, 0.058, 0.044]), 0.05); // chest
  d = join(d, egg(p, [0, 1.09, 0], [0.128, 0.17, 0.09]), 0.08);
  d = join(d, egg(p, [0, 0.95, -0.002], [0.156, 0.14, 0.102]), 0.11);
  return join(d, egg(q, [0.07, 0.9, -0.05], [0.074, 0.08, 0.068]), 0.05); // seat
};
const SHOULDER = [0.19, 1.372, -0.018], ELBOW = [0.262, 1.108, -0.022], WRIST = [0.318, 0.872, 0.018];
const HIP = [0.088, 0.88, 0], KNEE = [0.1, 0.49, 0.006], ANKLE = [0.106, 0.085, -0.018];
const upperArm = (q) => limb(q, SHOULDER, ELBOW, 0.056, 0.039);
const forearm = (q) => join(limb(q, ELBOW, WRIST, 0.039, 0.025), egg(q, [0.276, 1.045, -0.014], [0.042, 0.075, 0.042]), 0.04);
const hand = (q) => {
  let d = limb(q, [0.324, 0.845, 0.022], [0.338, 0.79, 0.032], 0.024, 0.028);
  d = join(d, limb(q, [0.342, 0.765, 0.036], [0.348, 0.705, 0.044], 0.022, 0.014), 0.03);
  return join(d, limb(q, [0.325, 0.815, 0.045], [0.322, 0.757, 0.072], 0.013, 0.01), 0.018); // thumb
};
const thigh = (q) => limb(q, HIP, KNEE, 0.082, 0.05);
const lowerLeg = (q) => join(limb(q, KNEE, ANKLE, 0.05, 0.032), egg(q, [0.104, 0.36, -0.026], [0.049, 0.115, 0.05]), 0.05);
const foot = (q) => max(join(limb(q, [0.107, 0.04, -0.035], [0.12, 0.022, 0.1], 0.036, 0.03), limb(q, [0.106, 0.09, -0.02], [0.113, 0.035, 0.04], 0.032, 0.03), 0.03), -q[1]);

/** Distance to the skin: below zero inside. */
export function distance(p) {
  const q = [abs(p[0]), p[1], p[2]];
  let d = torso(p);
  d = join(d, neck(p), 0.05);
  d = join(d, head(p), 0.025);
  d = join(d, upperArm(q), 0.035);
  d = join(d, thigh(q), 0.04);
  // Elbows and knees: both halves end in the same ball, so no seam to soften.
  d = min(d, join(forearm(q), hand(q), 0.02));
  const leg = join(lowerLeg(q), foot(q), 0.03);
  return min(d, leg);
}

/** Outward direction at a point on the skin. */
export function outward(p, e = 0.002) {
  const n = [0, 1, 2].map((i) => {
    const a = [...p], b = [...p];
    a[i] += e;
    b[i] -= e;
    return distance(a) - distance(b);
  });
  const l = hypot(...n) || 1;
  return n.map((v) => v / l);
}

/** The nearest point on the skin. */
export function ontoSkin(p) {
  let at = p;
  for (let i = 0; i < 6; i += 1) {
    const d = distance(at), n = outward(at);
    at = at.map((v, k) => v - n[k] * d);
  }
  return at;
}

/** Which named place (data/bodyRegions.js) a point on the skin belongs to. */
export function regionAt(p, n = outward(p)) {
  const q = [abs(p[0]), p[1], p[2]];
  const back = n[2] < 0;
  if (p[1] > 1.53 || (p[1] > 1.5 && q[0] < 0.06 && head(p) < neck(p))) {
    if (back || p[2] < -0.02) return "back_scalp";
    return p[1] > 1.668 ? "scalp" : "face";
  }
  if (p[1] > 1.435 && q[0] < 0.075) return back ? "back_neck" : "neck";
  const side = p[0] > 0 ? "l" : "r";
  const parts = [["upper_arm", upperArm(q)], ["forearm", forearm(q)], ["hand", hand(q)], ["thigh", thigh(q)], ["lower_leg", lowerLeg(q)], ["foot", foot(q)]];
  // Small head start for the trunk so the tops of the limbs don't creep into it.
  let best = null, least = torso(p) - 0.004;
  for (const [name, d] of parts) if (d < least) [best, least] = [name, d];
  if (best === "thigh" && p[1] > 0.86) best = null;
  if (!best) return p[1] > 1.14 ? (back ? "upper_back" : "chest") : back ? "lower_back" : "abdomen";
  return `${back ? "back_" : ""}${side}_${best}`;
}

/** Skin as triangles ("surface nets": one corner per grid cell the skin passes through). */
export function bodyMesh(step = 0.0125) {
  const lo = [-0.4, -0.03, -0.16], hi = [0.4, 1.77, 0.18];
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1);
  const at = (x, y, z) => x + n[0] * (y + n[1] * z);
  const field = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z += 1)
    for (let y = 0; y < n[1]; y += 1)
      for (let x = 0; x < n[0]; x += 1) field[at(x, y, z)] = distance([lo[0] + x * step, lo[1] + y * step, lo[2] + z * step]);

  const corner = new Int32Array(field.length).fill(-1);
  const position = [], index = [];
  for (let z = 0; z < n[2] - 1; z += 1)
    for (let y = 0; y < n[1] - 1; y += 1)
      for (let x = 0; x < n[0] - 1; x += 1) {
        const sum = [0, 0, 0];
        let crossings = 0;
        for (let e = 0; e < 12; e += 1) {
          const axis = e >> 2, u = e & 1, v = (e >> 1) & 1;
          const a = [x, y, z];
          a[(axis + 1) % 3] += u;
          a[(axis + 2) % 3] += v;
          const b = [...a];
          b[axis] += 1;
          const fa = field[at(...a)], fb = field[at(...b)];
          if (fa < 0 === fb < 0) continue;
          const t = fa / (fa - fb);
          crossings += 1;
          for (let i = 0; i < 3; i += 1) sum[i] += a[i] + (b[i] - a[i]) * t;
        }
        if (!crossings) continue;
        let p = sum.map((s, i) => lo[i] + (s / crossings) * step);
        const d = distance(p), o = outward(p);
        p = p.map((v, i) => v - o[i] * d); // settle exactly onto the skin
        corner[at(x, y, z)] = position.length / 3;
        position.push(...p);
      }
  for (let z = 1; z < n[2] - 1; z += 1)
    for (let y = 1; y < n[1] - 1; y += 1)
      for (let x = 1; x < n[0] - 1; x += 1) {
        const here = field[at(x, y, z)] < 0;
        for (let axis = 0; axis < 3; axis += 1) {
          const next = [x, y, z];
          next[axis] += 1;
          if (here === field[at(...next)] < 0) continue;
          const c = (u, v) => {
            const g = [x, y, z];
            g[(axis + 1) % 3] -= u;
            g[(axis + 2) % 3] -= v;
            return corner[at(...g)];
          };
          const [a, b, d, e] = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)];
          if (here) index.push(a, b, d, a, d, e);
          else index.push(a, d, b, a, e, d);
        }
      }
  const normal = [], region = [];
  for (let i = 0; i < position.length; i += 3) {
    const p = position.slice(i, i + 3), o = outward(p);
    normal.push(...o);
    region.push(regionAt(p, o));
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), index: new Uint32Array(index), region };
}

/** A sensible marker position when only the place's name is known. */
export function middleOf(mesh, id) {
  const own = [];
  mesh.region.forEach((r, i) => r === id && own.push([...mesh.position.slice(i * 3, i * 3 + 3)]));
  if (!own.length) return null;
  const mid = [0, 1, 2].map((k) => own.reduce((s, p) => s + p[k], 0) / own.length);
  return own.reduce((a, p) => (hypot(...p.map((v, k) => v - mid[k])) < hypot(...a.map((v, k) => v - mid[k])) ? p : a));
}
