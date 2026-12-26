// The front page: one swarm of points that you scroll through. Every shape it takes is real data:
// the body the app uses, a real test photo, the model's own heatmap and layer pictures, its real
// score, and the known cases. Sharp solid versions fade in over the points wherever it rests.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, FloatType, Group, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Points, Quaternion, Raycaster, RGBAFormat, Scene,
  ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, WebGLRenderer, CanvasTexture,
} from "three";
import bodyUrl from "../assets/body.bin?url";
import { REGIONS } from "../data/bodyRegions.js";
import { unpack } from "../lib/bodyFile.js";
import { middleOf } from "../lib/bodyShape.js";
import { photos } from "./casesScene.js";
import { BASE, RISE, block, heights } from "./reliefScene.js";

export const STAGES = ["body", "photo", "heat", "layers", "answer", "cases", "lens"];
const [BODY, PHOTO, HEAT, LAYERS, ANSWER, CASES, LENS] = STAGES.keys();
const HUE = { malignant: "#f97066", indeterminate: "#fdb022", benign: "#2dd4bf" };
const DISTANCE = 5;
const TALL = 1.5; // the figure is 1.74 high; this makes it fill the window
const GAP = 1.7; // between two layers of the model
const CLOUD = 1.3;
const DOT = 0.062; // half a case photo, as on the Real cases page

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v) => v * v * v * (v * (v * 6 - 15) + 10);
const ramp = (v, a, b) => clamp((v - a) / (b - a));

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });

function pixels(image, w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (paint) paint(ctx);
  else ctx.drawImage(image, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/** One shape: where each point goes (w is its size) and its colour. put(i) gives [x, y, z, size, r, g, b]. */
function shape(side, put) {
  const at = new Float32Array(side * side * 4);
  const paint = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i += 1) {
    const [x, y, z, size, r, g, b] = put(i);
    at.set([x, y, z, size], i * 4);
    paint.set([r, g, b, 255], i * 4);
  }
  const place = new DataTexture(at, side, side, RGBAFormat, FloatType);
  const colour = new DataTexture(paint, side, side, RGBAFormat);
  place.needsUpdate = true;
  colour.needsUpdate = true;
  return { place, colour, dispose: () => (place.dispose(), colour.dispose()) };
}

const scattered = (side) => shape(side, () => {
  const v = new Vector3().randomDirection().multiplyScalar(1.6 + Math.random() * 2.2);
  return [v.x, v.y, v.z, 0.006, 45, 120, 125];
});

function bodyPoints(side, mesh) {
  // Even over the skin: triangles are chosen by their area.
  const { position: p, normal: n, index } = mesh;
  const total = new Float32Array(index.length / 3);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let sum = 0;
  for (let t = 0; t < total.length; t += 1) {
    a.fromArray(p, index[t * 3] * 3);
    b.fromArray(p, index[t * 3 + 1] * 3).sub(a);
    c.fromArray(p, index[t * 3 + 2] * 3).sub(a);
    sum += b.cross(c).length();
    total[t] = sum;
  }
  return shape(side, () => {
    const want = Math.random() * sum;
    let lo = 0;
    let hi = total.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (total[mid] < want) lo = mid + 1;
      else hi = mid;
    }
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const w = [1 - u - v, u, v];
    const mix = (from, k) => w[0] * from[index[lo * 3] * 3 + k] + w[1] * from[index[lo * 3 + 1] * 3 + k] + w[2] * from[index[lo * 3 + 2] * 3 + k];
    const [x, y, z] = [0, 1, 2].map((k) => mix(p, k) + mix(n, k) * 0.004);
    const light = 0.5 + 0.5 * clamp(mix(n, 1) * 0.5 + 0.5) * (0.7 + Math.random() * 0.5);
    return [x, y - 0.87, z, 0.0046 + Math.random() * 0.0024, 90 * light, 226 * light, 214 * light];
  });
}

function photoPoints(side, photo, heat, high) {
  const px = pixels(photo, side, side);
  const hx = pixels(heat, side, side);
  const S = Math.sqrt(high.length);
  const at = (raised) => (i) => {
    const [cx, cy] = [i % side, Math.floor(i / side)];
    const k = raised ? hx[i * 4 + 3] / 255 * 0.6 : 0;
    const h = high[Math.round((cy / (side - 1)) * (S - 1)) * S + Math.round((cx / (side - 1)) * (S - 1))];
    const rgb = [0, 1, 2].map((c) => px[i * 4 + c] * (1 - k) + hx[i * 4 + c] * k);
    return [(cx / (side - 1)) * 2 - 1, 1 - (cy / (side - 1)) * 2, BASE + (raised ? h * RISE : 0), 2.5 / side, ...rgb];
  };
  return [shape(side, at(false)), shape(side, at(true))];
}

function layerPoints(side, sheet, layers, tile) {
  const w = tile * 16;
  const px = pixels(sheet, w, tile * layers);
  return shape(side, (i) => {
    const row = i % layers;
    const [u, v] = [Math.random() * 4, Math.random() * 4];
    const [cu, cv] = [Math.floor(u), Math.floor(v)];
    const x = Math.floor((cu + cv * 4 + (u - cu)) * tile);
    const y = Math.floor((row + (v - cv)) * tile);
    const o = (y * w + x) * 4;
    const spread = (cell, part) => ((cell + 0.04 + part * 0.92) / 4) * 2 - 1;
    return [spread(cu, u - cu), -spread(cv, v - cv), -row * GAP, 0.011, px[o], px[o + 1], px[o + 2]];
  });
}

function answerPoints(side, words, hue) {
  const [W, H] = [900, 360];
  const px = pixels(null, W, H, (ctx) => {
    ctx.fillStyle = "#fff";
    ctx.font = '800 330px "Plus Jakarta Sans Variable", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(words, W / 2, H / 2 + 14, W - 20);
  });
  const inside = [];
  for (let i = 0; i < W * H; i += 1) if (px[i * 4 + 3] > 128) inside.push(i);
  const c = new Color(hue).convertLinearToSRGB().multiplyScalar(255);
  return shape(side, () => {
    const i = inside[Math.floor(Math.random() * inside.length)];
    const deep = Math.random();
    const light = 0.38 + 0.62 * deep ** 0.6;
    return [((i % W) + Math.random()) / 300 - 1.5, (H / 2 - Math.floor(i / W) - Math.random()) / 300, (deep - 0.5) * 0.36, 0.0095, c.r * light, c.g * light, c.b * light];
  });
}

function casePoints(side, sheet, columns, cases) {
  const rows = Math.ceil(cases.length / columns);
  const cell = 24;
  const px = pixels(sheet, columns * cell, rows * cell);
  return shape(side, (i) => {
    const n = i % cases.length;
    const [r, turn] = [Math.sqrt(Math.random()), Math.random() * Math.PI * 2];
    const [x, y] = [r * Math.cos(turn), r * Math.sin(turn)];
    const cx = (n % columns) * cell + clamp(Math.floor((x * 0.5 + 0.5) * cell), 0, cell - 1);
    const cy = Math.floor(n / columns) * cell + clamp(Math.floor((0.5 - y * 0.5) * cell), 0, cell - 1);
    const o = (cy * columns * cell + cx) * 4;
    const [a, b, c] = cases[n].at;
    return [a + x * DOT, b + y * DOT, c, 0.009, px[o], px[o + 1], px[o + 2]];
  });
}

// The mark of the app: a ring with four ticks, as in the logo.
const lensPoints = (side) => shape(side, (i) => {
  const turn = Math.random() * Math.PI * 2;
  if (i % 9 === 0) {
    const [q, r] = [(Math.floor(Math.random() * 4) * Math.PI) / 2, 1.12 + Math.random() * 0.24];
    return [Math.cos(q) * r + (Math.random() - 0.5) * 0.035, Math.sin(q) * r + (Math.random() - 0.5) * 0.035, (Math.random() - 0.5) * 0.05, 0.007, 94, 234, 212];
  }
  const tube = Math.random() * Math.PI * 2;
  const r = 1.24 + Math.cos(tube) * 0.05;
  const light = 0.45 + 0.55 * Math.max(0, Math.sin(tube + 0.6));
  return [Math.cos(turn) * r, Math.sin(turn) * r, Math.sin(tube) * 0.05, 0.007, 80 * light, 225 * light, 215 * light];
});

const swarmPaint = () => new ShaderMaterial({
  transparent: true,
  uniforms: {
    placeA: { value: null }, placeB: { value: null }, colourA: { value: null }, colourB: { value: null },
    moveA: { value: new Matrix4() }, moveB: { value: new Matrix4() },
    k: { value: 0 }, time: { value: 0 }, px: { value: 1 }, shown: { value: 1 }, wild: { value: 0 },
    pointer: { value: new Vector2(9, 9) }, push: { value: 0 }, aspect: { value: 1 },
  },
  vertexShader: `
    attribute vec2 ref;
    attribute float dice;
    uniform sampler2D placeA, placeB, colourA, colourB;
    uniform mat4 moveA, moveB;
    uniform float k, time, px, wild, push, aspect;
    uniform vec2 pointer;
    varying vec3 vColour;
    void main() {
      vec4 a = texture2D(placeA, ref), b = texture2D(placeB, ref);
      float wait = dice * 0.42;
      float t = smoothstep(wait, wait + 0.58, k);
      vec3 p = mix((moveA * vec4(a.xyz, 1.0)).xyz, (moveB * vec4(b.xyz, 1.0)).xyz, t);
      float loose = sin(t * 3.14159) + wild;
      p += loose * (0.16 + 0.5 * dice) * vec3(sin(dice * 91.0 + time * 0.7 + p.y * 2.2), cos(dice * 57.0 + time * 0.6 + p.x * 2.0), sin(dice * 133.0 + time * 0.5));
      vec4 seen = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * seen;
      vec2 away = (gl_Position.xy / gl_Position.w - pointer) * vec2(aspect, 1.0);
      float near = exp(-dot(away, away) * 38.0) * push;
      gl_Position.xy += normalize(away + 1e-5) / vec2(aspect, 1.0) * near * 0.11 * gl_Position.w;
      gl_PointSize = max(1.0, mix(a.w, b.w, t) * px / max(0.2, -seen.z) * (1.0 + near * 0.8));
      vColour = mix(texture2D(colourA, ref).rgb, texture2D(colourB, ref).rgb, t) * (1.0 + near * 0.7);
    }`,
  fragmentShader: `
    uniform float shown;
    varying vec3 vColour;
    void main() {
      float r = length(gl_PointCoord - 0.5);
      if (r > 0.5) discard;
      gl_FragColor = vec4(vColour, shown * (1.0 - smoothstep(0.34, 0.5, r)));
    }`,
});

// Dark glass with a lit edge, so the figure reads as a solid under its points.
const glass = () => new ShaderMaterial({
  transparent: true,
  uniforms: { shown: { value: 1 } },
  vertexShader: `
    varying vec3 vN, vEye;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelViewMatrix) * normal);
      vEye = normalize(-p.xyz);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform float shown;
    varying vec3 vN, vEye;
    void main() {
      vec3 n = normalize(vN);
      float rim = pow(1.0 - max(0.0, dot(n, normalize(vEye))), 2.2);
      float key = max(0.0, dot(n, normalize(vec3(-0.5, 0.7, 0.6))));
      vec3 c = vec3(0.035, 0.075, 0.095) + key * vec3(0.10, 0.19, 0.21) + rim * vec3(0.22, 0.86, 0.80);
      gl_FragColor = vec4(c, shown);
    }`,
});

// The photo as a block. "rise" lifts it where the model looked; the lens shows that under the cursor.
const skin = (map, heat) => new ShaderMaterial({
  transparent: true,
  uniforms: { map: { value: map }, heat: { value: heat }, rise: { value: 0 }, lens: { value: new Vector2(9, 9) }, open: { value: 0 }, shown: { value: 0 } },
  vertexShader: `
    uniform float rise;
    varying vec2 vUv;
    varying vec3 vN, vAt;
    varying float vShade;
    void main() {
      vUv = uv;
      vShade = color.r;
      vec3 p = position;
      p.z = min(p.z, ${BASE.toFixed(3)}) + max(0.0, p.z - ${BASE.toFixed(3)}) * rise;
      vN = normalize(mat3(modelMatrix) * mix(vec3(0.0, 0.0, 1.0), normal, rise));
      vAt = (modelMatrix * vec4(p, 1.0)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D map, heat;
    uniform float rise, open, shown;
    uniform vec2 lens;
    varying vec2 vUv;
    varying vec3 vN, vAt;
    varying float vShade;
    void main() {
      float d = distance(vUv, lens);
      float in_ = (1.0 - smoothstep(0.158, 0.162, d)) * open;
      vec2 uv = mix(vUv, lens + (vUv - lens) * 0.62, in_);
      vec3 c = texture2D(map, uv).rgb;
      vec4 h = texture2D(heat, uv);
      c = mix(c, h.rgb / max(h.a, 0.001), h.a * 0.62 * max(rise, in_));
      vec3 n = normalize(vN);
      vec3 l = normalize(vec3(-1.6, 2.2, 3.4) - vAt);
      float lit = 0.52 + 0.56 * max(0.0, dot(n, l));
      float shine = pow(max(0.0, dot(n, normalize(l + vec3(0.0, 0.0, 1.0)))), 40.0) * 0.12;
      c = c * mix(1.0, lit, 0.85) * vShade + shine * vShade;
      float ring = smoothstep(0.155, 0.160, d) * (1.0 - smoothstep(0.166, 0.171, d)) * open;
      c = mix(c, vec3(0.37, 0.92, 0.83), ring);
      gl_FragColor = vec4(c, shown);
    }`,
  vertexColors: true,
});

const picture = (image) => {
  const t = new Texture(image);
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

/** Sixteen of the model's own pictures as one panel. */
function layerPanel(sheet, row, tile) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < 16; i += 1) ctx.drawImage(sheet, i * tile + 0.5, row * tile + 0.5, tile - 1, tile - 1, (i % 4) * 256 + 10, Math.floor(i / 4) * 256 + 10, 236, 236);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

/** Everything that depends on which photo is being followed. */
async function follow(side, { photo, heat, sheet, tile, layers, words, group }) {
  const [p, h, s] = await Promise.all([photo, heat, sheet].map(loadImage));
  const high = heights(h);
  const [flat, raised] = photoPoints(side, p, h, high);
  const solid = new Mesh(block(high), skin(picture(p), picture(h)));
  const panels = new Group();
  panels.add(...Array.from({ length: layers }, (_, row) => {
    const m = layerPanel(s, row, tile);
    m.position.z = -row * GAP;
    m.renderOrder = -row;
    return m;
  }));
  return {
    shapes: { [PHOTO]: flat, [HEAT]: raised, [LAYERS]: layerPoints(side, s, layers, tile), [ANSWER]: answerPoints(side, words, HUE[group]) },
    solid,
    panels,
    dispose() {
      Object.values(this.shapes).forEach((x) => x.dispose());
      for (const m of [solid, ...panels.children]) {
        m.geometry.dispose();
        m.material.map?.dispose();
        m.material.uniforms?.map.value.dispose();
        m.material.uniforms?.heat.value.dispose();
        m.material.dispose();
      }
    },
  };
}

/**
 * example: see follow(). start: which pin it belongs to. pins: [{ id, region, group }]. cases: { sheet, columns, list: [{ at, group }] }.
 * onFrame({ pins: { id: { x, y, front } }, layer }) runs after each drawn frame, for the page's own labels.
 */
export async function createJourney(canvas, { example, start: chosen, pins, cases, onFrame, onLost }) {
  const phone = Math.min(window.innerWidth, window.innerHeight) < 640;
  const side = phone ? 160 : 220;
  const [mesh, sheetImage] = await Promise.all([
    fetch(bodyUrl).then((r) => r.arrayBuffer()).then((b) => unpack(b, Object.keys(REGIONS))),
    loadImage(cases.sheet),
    document.fonts?.load('800 100px "Plus Jakarta Sans Variable"').catch(() => {}),
  ]);
  let now = await follow(side, example);
  const map = await new TextureLoader().loadAsync(cases.sheet);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.05, 60);

  const fixed = { [BODY]: bodyPoints(side, mesh), [CASES]: casePoints(side, sheetImage, cases.columns, cases.list), [LENS]: lensPoints(side) };
  const loose = scattered(side);
  const shapeOf = (i) => fixed[i] ?? now.shapes[i];

  const cloud = new BufferGeometry();
  const count = side * side;
  const ref = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) ref.set([((i % side) + 0.5) / side, (Math.floor(i / side) + 0.5) / side], i * 2);
  cloud.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  cloud.setAttribute("ref", new BufferAttribute(ref, 2));
  cloud.setAttribute("dice", new BufferAttribute(Float32Array.from({ length: count }, Math.random), 1));
  const paint = swarmPaint();
  const swarm = new Points(cloud, paint);
  swarm.frustumCulled = false;
  swarm.renderOrder = 5;
  const u = paint.uniforms;

  const figureShape = new BufferGeometry();
  figureShape.setAttribute("position", new BufferAttribute(mesh.position.slice(), 3)); // a copy: the pins are measured on the original
  figureShape.setAttribute("normal", new BufferAttribute(mesh.normal, 3));
  figureShape.setIndex(new BufferAttribute(mesh.index, 1));
  figureShape.translate(0, -0.87, 0);
  const figure = new Mesh(figureShape, glass());
  figure.matrixAutoUpdate = false;

  const ballShape = new SphereGeometry(0.014, 20, 14);
  const haloShape = new SphereGeometry(0.03, 24, 16);
  const marks = pins.map(({ id, region, group }) => {
    const at = middleOf(mesh, region);
    at[1] -= 0.87;
    const ball = new Mesh(ballShape, new MeshBasicMaterial({ color: HUE[group], transparent: true }));
    const halo = new Mesh(haloShape, new MeshBasicMaterial({ color: HUE[group], transparent: true, blending: AdditiveBlending, depthWrite: false }));
    ball.position.set(...at);
    halo.position.set(...at);
    figure.add(ball, halo);
    return { id, at: new Vector3(...at), ball, halo };
  });

  const known = photos(map, [cases.columns, Math.ceil(cases.list.length / cases.columns)], 0, cases.list.map((c) => c.at), cases.list.map((_, i) => i), cases.list.map((c) => c.group));
  known.matrixAutoUpdate = false;
  const looks = known.geometry.attributes.look;
  scene.add(figure, now.solid, now.panels, known, swarm);

  // Where you are: s runs through the stages, fly through the layers of the model.
  let [s, goal, fly, flyGoal] = [0, 0, 0, 0];
  let opening = 0; // 0 to 1 while the points first gather
  let wild = 0; // loosens the swarm while the photo is being changed
  let wildGoal = 0;
  const yaw = STAGES.map(() => 0);
  const pitch = STAGES.map(() => 0);
  let spin = 0;
  let dragging = false;
  const pointer = new Vector2(9, 9);
  const lean = new Vector2();
  let inside = false;
  let visible = true;
  let raf = 0;
  let last = 0;
  let time = 0;
  let gone = false;

  const [q, m1, m2, one, zero] = [new Quaternion(), new Matrix4(), new Matrix4(), new Vector3(1, 1, 1), new Vector3()];
  const turnX = new Vector3(1, 0, 0);
  const turnY = new Vector3(0, 1, 0);
  const build = (out, [x, y, z], rx, ry, scale) => {
    q.setFromAxisAngle(turnX, rx).multiply(new Quaternion().setFromAxisAngle(turnY, ry));
    return out.compose(new Vector3(x, y, z), q, one.clone().multiplyScalar(scale));
  };
  const narrow = () => canvas.clientWidth < 768;

  /** Where stage i's shape stands right now. */
  function stand(i, out) {
    if (i === BODY) {
      // Leaving it means diving into the chosen spot.
      const dive = clamp(s);
      const pin = marks.find((p) => p.id === chosen).at;
      const face = -Math.atan2(pin.x, pin.z);
      const free = yaw[BODY] - 0.3 + Math.sin(time * 0.25) * 0.35;
      const near = free + Math.atan2(Math.sin(face - free), Math.cos(face - free));
      const to = ease(clamp(dive * 2.4));
      build(out, [0, 0, 0], pitch[BODY] * (1 - to), free + (near - free) * to, (narrow() ? 1.28 : TALL) * (1 + 11 * ease(clamp(dive * 1.35)) ** 1.4));
      const at = pin.clone().applyMatrix4(out).multiplyScalar(-to);
      return out.setPosition(at.x, at.y, at.z);
    }
    if (i === PHOTO || i === HEAT) {
      const up = clamp(s - PHOTO);
      const tilt = -0.42 - 0.44 * ease(up);
      q.setFromAxisAngle(turnX, tilt + pitch[i]).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -0.16 - 0.42 * ease(up) + yaw[PHOTO] + yaw[HEAT] + Math.sin(time * 0.3) * 0.1));
      return out.compose(zero, q, one);
    }
    if (i === LAYERS) return build(out, [0, 0, -0.9 + fly * (GAP * 4 + 0.9)], 0, yaw[i] * 0.5 + 0.34 * (1 - fly), 1);
    if (i === ANSWER) return build(out, [0, 0, 0], pitch[i], yaw[i] + Math.sin(time * 0.5) * 0.3, narrow() ? 0.8 : 0.86);
    if (i === CASES) return build(out, [0, 0, 0], 0.2 + pitch[i], yaw[i] + time * 0.07, CLOUD);
    return build(out, [0, 0, 0], lean.y * 0.35, lean.x * 0.45 + Math.sin(time * 0.4) * 0.22, 0.84);
  }

  const OFFSET = [0.2, 0.2, 0.2, 0.19, 0.2, 0.2, 0]; // the shape stands beside the words
  function draw() {
    const from = Math.min(LENS, Math.floor(s));
    const to = Math.min(LENS, from + 1);
    const k = s - from;
    const first = opening < 1;
    const a = first ? loose : shapeOf(from);
    const b = first ? fixed[BODY] : shapeOf(to);
    u.placeA.value = a.place;
    u.colourA.value = a.colour;
    u.placeB.value = b.place;
    u.colourB.value = b.colour;
    stand(first ? BODY : from, m1);
    stand(first ? BODY : to, m2);
    u.moveA.value.copy(m1);
    u.moveB.value.copy(m2);
    u.k.value = first ? opening : k;
    u.time.value = time;
    u.wild.value = wild;

    const near = (i, reach = 0.2) => 1 - ramp(Math.abs(s - i), reach * 0.35, reach);
    const calm = 1 - clamp(wild * 1.6);
    // The figure.
    const seen = (first ? ramp(opening, 0.55, 1) : 1) * (1 - ramp(s, 0.3, 0.62));
    figure.visible = seen > 0.01;
    if (figure.visible) {
      stand(BODY, figure.matrix);
      figure.material.uniforms.shown.value = seen;
      marks.forEach(({ id, ball, halo }, i) => {
        const on = id === chosen;
        const beat = (time * 0.7 + i * 0.33) % 1;
        ball.scale.setScalar(on ? 1.25 : 1);
        ball.material.opacity = seen * (1 - ramp(s, 0.12, 0.3));
        halo.scale.setScalar(0.6 + beat * (on ? 1.9 : 1.2));
        halo.material.opacity = ball.material.opacity * (1 - beat) * 0.6;
      });
    }
    // The photo, flat and then raised.
    const photoSeen = calm * ramp(s, PHOTO - 0.1, PHOTO - 0.01) * (1 - ramp(s, HEAT + 0.03, HEAT + 0.14));
    now.solid.visible = photoSeen > 0.01;
    if (now.solid.visible) {
      now.solid.matrixAutoUpdate = false;
      stand(s < 1.5 ? PHOTO : HEAT, now.solid.matrix);
      const su = now.solid.material.uniforms;
      su.shown.value = photoSeen;
      su.rise.value = ease(clamp(s - PHOTO));
    }
    // The layers, thinning out as you pass through them.
    const layersSeen = calm * near(LAYERS);
    now.panels.visible = layersSeen > 0.01;
    if (now.panels.visible) {
      now.panels.matrixAutoUpdate = false;
      stand(LAYERS, now.panels.matrix);
      now.panels.updateMatrixWorld(true);
      now.panels.children.forEach((p) => {
        const z = new Vector3().setFromMatrixPosition(p.matrixWorld).z;
        p.material.opacity = layersSeen * (1 - ramp(z, 0.35, 1.5)) * (1 - 0.75 * ramp(-z, 0.4, 6));
        p.visible = p.material.opacity > 0.01;
      });
    }
    const casesSeen = near(CASES, 0.3);
    known.visible = casesSeen > 0.01;
    if (known.visible) {
      stand(CASES, known.matrix);
      known.material.uniforms.size.value = DOT * CLOUD * casesSeen;
      known.material.uniforms.haze.value = camera.position.z - 0.7;
    }
    // Between the rests you see the points; at a rest, what they were forming.
    const covered = Math.max(photoSeen, layersSeen, ramp(casesSeen, 0.5, 1));
    u.shown.value = 1 - ramp(covered, 0.55, 1);
    swarm.visible = u.shown.value > 0.01;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const slide = OFFSET[from] + (OFFSET[to] - OFFSET[from]) * ease(clamp(k));
    const middle = ramp(s, CASES, LENS);
    if (narrow()) camera.setViewOffset(w, h, 0, h * (h < 640 ? 0.21 : 0.17) * (1 - middle), w, h);
    else camera.setViewOffset(w, h, -w * slide, 0, w, h);
    camera.position.set(lean.x * 0.35, lean.y * 0.22, DISTANCE * (narrow() ? Math.max(1.42, 0.86 / camera.aspect) * (1 + (clamp(760 / h, 1, 1.35) - 1) * (1 - middle)) : 1));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);

    if (onFrame) {
      const spots = {};
      for (const { id, at } of marks) {
        const p = at.clone().applyMatrix4(figure.matrix);
        const front = new Vector3(at.x, 0, at.z).transformDirection(figure.matrix).z > -0.15;
        p.project(camera);
        spots[id] = { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, front, shown: opening >= 1 ? 1 - ramp(s, 0.02, 0.16) : 0 };
      }
      onFrame({ pins: spots, layer: Math.round(clamp(fly * 4.5, 0, 4)) });
    }
  }

  const ray = new Raycaster();
  function aim() {
    const uniforms = now.solid.material.uniforms;
    const on = inside && s > 0.95 && s < 1.6;
    let hit = null;
    if (on) {
      ray.setFromCamera(pointer, camera);
      now.solid.updateMatrixWorld(true);
      hit = ray.ray.clone().applyMatrix4(now.solid.matrix.clone().invert());
      const t = (BASE - hit.origin.z) / hit.direction.z;
      const at = hit.origin.addScaledVector(hit.direction, t);
      hit = Math.abs(at.x) < 1 && Math.abs(at.y) < 1 ? at : null;
      if (hit) uniforms.lens.value.set((hit.x + 1) / 2, (hit.y + 1) / 2);
    }
    uniforms.open.value += ((hit ? 1 : 0) - uniforms.open.value) * 0.18;
  }

  function frame(at) {
    raf = 0;
    const dt = Math.min(0.05, (at - (last || at)) / 1000);
    last = at;
    time += dt;
    const soft = 1 - Math.exp(-dt * 7);
    s += (goal - s) * soft;
    if (Math.abs(goal - s) < 0.0005) s = goal;
    fly += (flyGoal - fly) * soft;
    if (opening < 1) opening = Math.min(1, opening + dt / 1.9);
    wild += (wildGoal - wild) * (1 - Math.exp(-dt * 9));
    if (!dragging && Math.abs(spin) > 0.0004) {
      yaw[Math.round(s)] += spin;
      spin *= Math.exp(-dt * 3.5);
    }
    // The score must stay readable: it only turns a little, and swings back when you let go.
    yaw[ANSWER] = clamp(yaw[ANSWER] * (dragging ? 1 : Math.exp(-dt * 2)), -0.6, 0.6);
    const calm = 1 - Math.exp(-dt * 4);
    lean.x += ((inside ? pointer.x : 0) - lean.x) * calm;
    lean.y += ((inside ? pointer.y : 0) - lean.y) * calm;
    u.pointer.value.copy(pointer);
    u.push.value += ((inside && !dragging ? (Math.round(s) === ANSWER ? 0.35 : 1) : 0) - u.push.value) * calm;
    aim();
    draw();
    ask();
  }
  function ask() {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function rest() {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(1.5, window.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    u.aspect.value = w / h;
    u.px.value = (h * ratio) / (2 * Math.tan((16 * Math.PI) / 180));
    draw();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const watch = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) ask();
    else rest();
  });
  watch.observe(canvas);
  const hidden = () => (document.hidden ? rest() : ask());
  document.addEventListener("visibilitychange", hidden);
  const lost = (e) => {
    e.preventDefault();
    rest();
    if (!gone) onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize();
  ask();

  const toPointer = (x, y) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
  };

  return {
    /** place: 0 to 6 through the stages. through: 0 to 1 through the layers. */
    go(place, through, atOnce) {
      goal = clamp(place, 0, LENS);
      flyGoal = clamp(through);
      if (atOnce) [s, fly, opening] = [goal, flyGoal, 1];
      ask();
    },
    point(x, y) {
      inside = x !== null;
      if (inside) toPointer(x, y);
    },
    drag(dx, dy) {
      const i = Math.round(s);
      dragging = true;
      spin = dx * 0.006;
      yaw[i] += spin;
      pitch[i] = clamp(pitch[i] + dy * 0.004, -0.5, 0.5);
    },
    drop() {
      dragging = false;
    },
    /** Follow another photo. */
    async change(id, next) {
      chosen = id;
      wildGoal = s > 0.5 ? 1 : 0;
      const wait = new Promise((r) => setTimeout(r, wildGoal ? 420 : 0));
      const [made] = await Promise.all([follow(side, next), wait]);
      if (gone || chosen !== id) return made.dispose();
      scene.remove(now.solid, now.panels);
      now.dispose();
      now = made;
      scene.add(now.solid, now.panels);
      wildGoal = 0;
    },
    /** The front-most case under a tap, or null. */
    pick(x, y) {
      if (Math.abs(s - CASES) > 0.2) return null;
      toPointer(x, y);
      let best = null;
      let front = Infinity;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      cases.list.forEach((c, i) => {
        const p = new Vector3(...c.at).applyMatrix4(known.matrix);
        const deep = p.distanceTo(camera.position);
        p.project(camera);
        const away = Math.hypot(((p.x - pointer.x) / 2) * w, ((p.y - pointer.y) / 2) * h);
        const reach = Math.max(14, ((DOT * CLOUD) / deep) * (h / (2 * Math.tan((16 * Math.PI) / 180))));
        if (away < reach && deep < front) [best, front] = [i, deep];
      });
      looks.array.fill(1);
      if (best !== null) looks.array[best] = 2;
      looks.needsUpdate = true;
      return best;
    },
    dispose() {
      gone = true;
      rest();
      sizes.disconnect();
      watch.disconnect();
      document.removeEventListener("visibilitychange", hidden);
      canvas.removeEventListener("webglcontextlost", lost);
      now.dispose();
      loose.dispose();
      Object.values(fixed).forEach((x) => x.dispose());
      for (const { ball, halo } of marks) {
        ball.material.dispose();
        halo.material.dispose();
      }
      for (const x of [cloud, paint, figureShape, figure.material, ballShape, haloShape, known.geometry, known.material, map]) x.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
