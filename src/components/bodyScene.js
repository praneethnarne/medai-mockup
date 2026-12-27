// The 3D body. Loaded only when shown.
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import bodyUrl from "../assets/body.bin?url";
import { REGIONS } from "../data/bodyRegions.js";
import { unpack } from "../lib/bodyFile.js";
import { middleOf, ontoSkin, outward, regionAt } from "../lib/bodyShape.js";

const PLAIN = new Color("#8390a1");
const OVER = new Color("#6fb5ad");
const CHOSEN = new Color("#2dd4bf");
// Care levels as pins. Pale rather than grey for "keep an eye on it", so it shows on the figure.
const PIN = { urgent: "#f97066", prompt: "#fdb022", routine: "#f4f7fa" };
const MIDDLE = 0.875; // half the figure's height

export async function createBody(canvas, { still, onLost }) {
  const mesh = unpack(await (await fetch(bodyUrl)).arrayBuffer(), Object.keys(REGIONS));
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(22, 1, 0.1, 20);
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(-1.6, 2.4, 3);
  const rim = new DirectionalLight(0x5eead4, 2.2);
  rim.position.set(2.6, 1.2, -2.4);
  scene.add(new HemisphereLight(0xdfe8f2, 0x1a2029, 1.1), key, rim);

  const geometry = new BufferGeometry();
  const colours = new Float32Array(mesh.position.length);
  geometry.setAttribute("position", new BufferAttribute(mesh.position, 3));
  geometry.setAttribute("normal", new BufferAttribute(mesh.normal, 3));
  geometry.setAttribute("color", new BufferAttribute(colours, 3));
  geometry.setIndex(new BufferAttribute(mesh.index, 1));
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const figure = new Mesh(geometry, material);
  figure.position.y = -MIDDLE;
  const turner = new Mesh();
  turner.add(figure);
  const dotShape = new SphereGeometry(0.017, 20, 14);
  const dotPaint = new MeshStandardMaterial({ color: "#f97066", emissive: "#f97066", emissiveIntensity: 0.5, roughness: 0.4 });
  const dot = new Mesh(dotShape, dotPaint);
  dot.visible = false;
  figure.add(dot);
  scene.add(turner);

  const pinPaint = Object.fromEntries(Object.entries(PIN).map(([k, c]) => [k, new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45, roughness: 0.4 })]));
  let pins = []; // { id, ball, out }

  let chosen = null;
  let over = null;
  let yaw = -0.35;
  let goal = null; // where a button press is turning it to
  let raf = 0;
  let last = 0;

  function paint() {
    mesh.region.forEach((r, i) => (r === chosen ? CHOSEN : r === over ? OVER : PLAIN).toArray(colours, i * 3));
    geometry.attributes.color.needsUpdate = true;
  }
  function draw() {
    turner.rotation.y = yaw;
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    if (goal !== null) {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      yaw = still ? goal : yaw + (goal - yaw) * Math.min(1, dt * 7);
      if (Math.abs(goal - yaw) < 0.004) {
        yaw = goal;
        goal = null;
        last = 0;
      } else ask();
    }
    draw();
  }
  function ask() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function turnTo(angle, atOnce) {
    if (atOnce) yaw = angle;
    goal = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw)); // the short way round
    ask();
  }

  /** Turn so that a point on the skin faces the viewer. */
  function turnToPoint(at, atOnce) {
    const [x, , z] = outward(at);
    const angle = Math.atan2(x, z);
    const base = Math.abs(angle) > Math.PI / 2 ? Math.sign(angle) * Math.PI : 0;
    turnTo(-(base + Math.min(0.45, Math.max(-0.45, angle - base))), atOnce); // never side-on: hard to read
  }

  const ray = new Raycaster();
  /** The place under a tap, or the nearest one within a fingertip of it. */
  function near(x, y) {
    for (const r of [0, 6, 12, 18])
      for (let i = 0; i < (r ? 8 : 1); i += 1) {
        const found = hit(x + r * Math.cos((i * Math.PI) / 4), y + r * Math.sin((i * Math.PI) / 4));
        if (found) return found;
      }
    return null;
  }
  function hit(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    turner.updateMatrixWorld();
    const [first] = ray.intersectObject(figure, false);
    if (!first) return null;
    const p = figure.worldToLocal(first.point.clone()).toArray();
    return { region: regionAt(p), point: p.map((v) => +v.toFixed(4)) };
  }

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0.1, 4.85);
    camera.lookAt(new Vector3(0, 0, 0));
    camera.updateProjectionMatrix();
    draw(); // straight away: resizing clears the picture
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const lost = (e) => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  paint();
  resize();

  return {
    hit,
    near,
    /** Show saved spots: [{ id, region, point, level }]. */
    setPins(list) {
      for (const p of pins) figure.remove(p.ball);
      const used = {};
      pins = list.flatMap(({ id, region, point, level }) => {
        let at = point ?? middleOf(mesh, region);
        if (!at) return [];
        if (!point) {
          // Same area, chosen by name: spread them out so none is hidden.
          const i = used[region] ?? 0;
          used[region] = i + 1;
          const r = Math.min(0.06, 0.03 * Math.sqrt(i));
          at = ontoSkin([at[0] + r * Math.cos(i * 2.4), at[1] + r * Math.sin(i * 2.4), at[2]]);
        }
        const ball = new Mesh(dotShape, pinPaint[level] ?? pinPaint.routine);
        ball.position.set(...at);
        figure.add(ball);
        return [{ id, ball, at }];
      });
      ask();
    },
    /** The pin nearest a tap, within a finger's width, on the side facing us. */
    pinAt(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      turner.updateMatrixWorld();
      let best = null;
      let least = 24;
      for (const { id, ball, at } of pins) {
        if (new Vector3(...outward(at)).transformDirection(turner.matrixWorld).z < -0.1) continue;
        const v = ball.getWorldPosition(new Vector3()).project(camera);
        const d = Math.hypot(box.left + ((v.x + 1) / 2) * box.width - clientX, box.top + ((1 - v.y) / 2) * box.height - clientY);
        if (d < least) [best, least] = [id, d];
      }
      return best;
    },
    pointOut(id, atOnce) {
      for (const p of pins) p.ball.scale.setScalar(p.id === id ? 1.7 : 1);
      const p = pins.find((x) => x.id === id);
      if (p) turnToPoint(p.at, atOnce);
      ask();
    },
    hover(region) {
      if (region === over) return;
      over = region;
      paint();
      ask();
    },
    choose(region, point) {
      if (region !== chosen) {
        chosen = region;
        paint();
      }
      const at = region ? (point ?? middleOf(mesh, region)) : null;
      dot.visible = Boolean(at);
      if (at) dot.position.set(...at);
      ask();
    },
    turn(by) {
      goal = null;
      yaw += by;
      ask();
    },
    face(back) {
      turnTo(back ? Math.PI : 0);
    },
    /** Turn so a place chosen by name can be seen. */
    show(region) {
      const at = middleOf(mesh, region);
      if (at) turnToPoint(at);
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      for (const thing of [geometry, material, dotShape, dotPaint, ...Object.values(pinPaint)]) thing.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
