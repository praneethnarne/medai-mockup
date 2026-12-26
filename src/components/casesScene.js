// Real cases as small round photos in space: alike to the model means close together. Loaded only
// when shown. Every photo is one square of a single sheet, so all of them are drawn in one go.
import {
  BufferGeometry, Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, LineBasicMaterial,
  LineSegments, LinearMipmapLinearFilter, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace,
  TextureLoader, Vector2, Vector3, WebGLRenderer, Group,
} from "three";

const RING = { malignant: "#f97066", indeterminate: "#fdb022", benign: "#2dd4bf", you: "#ffffff" };
const GROUND = new Color("#05070a");
const SIZE = 0.062; // half a photo's width; the cloud is about 2 across
const NEAR = 2;
const FAR = 7;

const vertexShader = `
  attribute vec3 at;
  attribute float cell;
  attribute vec3 ring;
  attribute float look; // 0 faded, 1 normal, 2 picked
  uniform vec2 grid;
  uniform float size;
  varying vec2 vUv;
  varying vec2 vCorner;
  varying vec3 vRing;
  varying float vLook;
  varying float vDepth;
  void main() {
    vec4 p = modelViewMatrix * vec4(at, 1.0);
    vDepth = -p.z;
    float k = look < 0.5 ? 0.34 : look > 1.5 ? 1.9 : 1.0;
    p.xy += position.xy * size * k;
    if (look > 1.5) p.z += 0.12;
    gl_Position = projectionMatrix * p;
    vCorner = uv * 2.0 - 1.0;
    vec2 inside = (uv - 0.5) * 0.98 + 0.5;
    vUv = vec2((mod(cell, grid.x) + inside.x) / grid.x, 1.0 - (floor(cell / grid.x) + 1.0 - inside.y) / grid.y);
    vRing = ring;
    vLook = look;
  }`;
const fragmentShader = `
  uniform sampler2D map;
  uniform vec2 crop;
  uniform vec3 ground;
  uniform float haze; // how far away photos start to fade
  varying vec2 vUv;
  varying vec2 vCorner;
  varying vec3 vRing;
  varying float vLook;
  varying float vDepth;
  void main() {
    float r = length(vCorner);
    float soft = fwidth(r);
    float edge = 1.0 - smoothstep(1.0 - soft, 1.0, r);
    if (edge < 0.02) discard;
    vec3 c = mix(texture2D(map, (vUv - 0.5) * crop + 0.5).rgb, vRing, smoothstep(0.84 - soft, 0.84, r));
    c = mix(c, ground, vLook < 0.5 ? 0.78 : vLook > 1.5 ? 0.0 : clamp((vDepth - haze) * 0.3, 0.0, 0.62));
    gl_FragColor = vec4(c, edge);
    #include <colorspace_fragment>
  }`;

export function photos(map, grid, size, places, cells, rings) {
  const plane = new PlaneGeometry(2, 2);
  const g = new InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute("position", plane.attributes.position);
  g.setAttribute("uv", plane.attributes.uv);
  g.setAttribute("at", new InstancedBufferAttribute(new Float32Array(places.flat()), 3));
  g.setAttribute("cell", new InstancedBufferAttribute(new Float32Array(cells), 1));
  g.setAttribute("ring", new InstancedBufferAttribute(new Float32Array(rings.flatMap((r) => new Color(RING[r]).toArray())), 3));
  g.setAttribute("look", new InstancedBufferAttribute(new Float32Array(places.length).fill(1), 1));
  g.instanceCount = places.length;
  const m = new ShaderMaterial({
    vertexShader, fragmentShader, alphaToCoverage: true,
    uniforms: { map: { value: map }, grid: { value: new Vector2(...grid) }, size: { value: size }, ground: { value: GROUND }, haze: { value: 2.6 }, crop: { value: new Vector2(1, 1) } },
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * cases: [{ at, group }] in the order of the sheet. you: { at, photo, near: [positions] } or null.
 */
export async function createCases(canvas, { sheet, columns, cases, you, still, onLost }) {
  const loader = new TextureLoader();
  const [map, mine] = await Promise.all([loader.loadAsync(sheet), you && loader.loadAsync(you.photo)]);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  for (const t of [map, mine].filter(Boolean)) {
    t.colorSpace = SRGBColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 4;
  }
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 20);
  const world = new Group();
  scene.add(world);
  const cloud = photos(map, [columns, Math.ceil(cases.length / columns)], SIZE, cases.map((c) => c.at), cases.map((_, i) => i), cases.map((c) => c.group));
  world.add(cloud);
  const looks = cloud.geometry.attributes.look;
  const things = [cloud];

  let yaw = 0.5;
  let pitch = 0.25;
  let distance = 3.4;
  if (you) {
    const { width, height } = mine.image; // the middle square, without squeezing the photo
    const side = Math.min(width, height);
    const me = photos(mine, [1, 1], SIZE * 1.9, [you.at], [0], ["you"]);
    me.material.uniforms.crop.value.set(side / width, side / height);
    const lines = new LineSegments(
      new BufferGeometry().setAttribute("position", new Float32BufferAttribute(you.near.flatMap((i) => [...you.at, ...cases[i].at]), 3)),
      new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
    );
    world.add(lines, me);
    things.push(me, lines);
    const [x, y, z] = you.at; // start with your photo in the middle, facing you
    yaw = -Math.atan2(x, z);
    pitch = Math.atan2(y, Math.hypot(x, z));
  }

  let goal = distance;
  let touched = still;
  let visible = true;
  let raf = 0;
  let last = 0;

  function draw() {
    world.rotation.set(pitch, yaw, 0, "XYZ");
    camera.position.set(0, 0, distance);
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (!touched) yaw += dt * 0.12;
    distance += (goal - distance) * (still ? 1 : Math.min(1, dt * 7));
    if (Math.abs(goal - distance) < 0.003) distance = goal;
    draw();
    if (!touched || distance !== goal) ask();
    else last = 0;
  }
  function ask() {
    if (!raf && visible) raf = requestAnimationFrame(frame);
  }
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 2 * Math.atan(Math.tan((18 * Math.PI) / 180) * 1.12 * (h / w)) * (180 / Math.PI) : 36; // all of it fits across a phone
    camera.updateProjectionMatrix();
    draw();
    ask();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) return ask();
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  });
  seen.observe(canvas);
  const lost = (e) => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize();

  return {
    turn(dx, dy) {
      touched = true;
      yaw += dx;
      pitch = Math.min(1.4, Math.max(-1.4, pitch + dy));
      ask();
    },
    zoom(by) {
      touched = true;
      goal = Math.min(FAR, Math.max(NEAR, goal * by));
      ask();
    },
    /** looks: for each case 0 faded, 1 normal, 2 picked. */
    show(list) {
      looks.array.set(list);
      looks.needsUpdate = true;
      ask();
    },
    /** The front-most case under a tap that isn't faded, or null. */
    pick(clientX, clientY) {
      touched = true;
      const box = canvas.getBoundingClientRect();
      world.updateMatrixWorld();
      const right = new Vector3();
      let best = null;
      let front = Infinity;
      cases.forEach((c, i) => {
        if (looks.array[i] === 0) return;
        const p = world.localToWorld(new Vector3(...c.at));
        const depth = distance - p.z;
        if (depth < 0.1) return;
        right.copy(p).setX(p.x + SIZE * (looks.array[i] === 2 ? 1.9 : 1)).project(camera);
        p.project(camera);
        const x = box.left + ((p.x + 1) / 2) * box.width;
        const y = box.top + ((1 - p.y) / 2) * box.height;
        const radius = Math.max(12, ((right.x - p.x) / 2) * box.width);
        if (Math.hypot(x - clientX, y - clientY) <= radius && depth < front) [best, front] = [i, depth];
      });
      return best;
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      seen.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      for (const t of things) {
        t.geometry.dispose();
        t.material.dispose();
      }
      map.dispose();
      mine?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
