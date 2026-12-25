// The 3D body. Loaded only when shown.
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import bodyUrl from "../assets/body.bin?url";
import { REGIONS } from "../data/bodyRegions.js";
import { unpack } from "../lib/bodyFile.js";
import { middleOf, regionAt } from "../lib/bodyShape.js";

const PLAIN = new Color("#8390a1");
const OVER = new Color("#6fb5ad");
const CHOSEN = new Color("#2dd4bf");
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
  function turnTo(angle) {
    goal = yaw + Math.atan2(Math.sin(angle - yaw), Math.cos(angle - yaw)); // the short way round
    ask();
  }

  const ray = new Raycaster();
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
      if (at) turnTo(REGIONS[region].site === "Trunk" || Math.abs(at[0]) < 0.05 ? (at[2] < 0 ? Math.PI : 0) : (region.startsWith("back_") ? Math.PI + Math.sign(at[0]) * 0.4 : -Math.sign(at[0]) * 0.4));
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      for (const thing of [geometry, material, dotShape, dotPaint]) thing.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
