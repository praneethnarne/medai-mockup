// A photo's way through the model, as panels you step along. Loaded only when shown.
import {
  BoxGeometry, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer,
} from "three";
import gapView from "../lib/gapView.js";

const SIDE = 1024; // pixels across a panel
const BAR = { malignant: "#f97066", indeterminate: "#fdb022", benign: "#2dd4bf" };

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });

function panel(paint) {
  const c = document.createElement("canvas");
  c.width = SIDE;
  c.height = SIDE;
  paint(c.getContext("2d"));
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map: texture, transparent: true }));
}

/** Sixteen small pictures, four by four, from one row of the sheet. */
const sixteen = (sheet, row, tile) => panel((ctx) => {
  ctx.imageSmoothingEnabled = false; // the coarse squares are the point
  const gap = 20;
  const w = (SIDE - gap * 3) / 4;
  for (let i = 0; i < 16; i += 1)
    ctx.drawImage(sheet, i * tile + 0.5, row * tile + 0.5, tile - 1, tile - 1, (i % 4) * (w + gap), Math.floor(i / 4) * (w + gap), w, w);
});

function bars(scores) {
  const group = new Group();
  const w = 2 / scores.length;
  scores.forEach(({ value, risk }, i) => {
    const h = Math.max(0.025, value * 1.8);
    const bar = new Mesh(new BoxGeometry(w * 0.68, h, w * 0.68), new MeshStandardMaterial({ color: BAR[risk], roughness: 0.5, transparent: true }));
    bar.position.set(-1 + w * (i + 0.5), -0.95 + h / 2, 0);
    group.add(bar);
  });
  return group;
}

/**
 * full: the scene is the whole window. The panels stand one behind another and you fly through them,
 * beside the words or in `gap` on a phone.
 * photo, heat, sheet: image addresses. layers: how many rows of the sheet to use.
 * scores: [{ value, risk }] in the order the page lists them.
 */
export async function createInside(canvas, { photo, heat, sheet, tile, layers, scores, step, still, full = false, gap, onLost }) {
  const [photoImg, heatImg, sheetImg] = await Promise.all([photo, heat, sheet].map(loadImage));
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-2, 3, 4);
  scene.add(new HemisphereLight(0xffffff, 0x46515f, 1.6), sun);

  const panels = [
    panel((ctx) => ctx.drawImage(photoImg, 0, 0, SIDE, SIDE)),
    ...Array.from({ length: layers }, (_, row) => sixteen(sheetImg, row, tile)),
    panel((ctx) => {
      ctx.drawImage(photoImg, 0, 0, SIDE, SIDE);
      ctx.globalAlpha = 0.65;
      ctx.drawImage(heatImg, 0, 0, SIDE, SIDE);
    }),
    bars(scores),
  ];
  scene.add(...panels);
  for (const p of panels) if (p.isMesh) renderer.initTexture(p.material.map); // now, so no step has to wait for it
  const paints = panels.map((p) => (p.isMesh ? [p.material] : p.children.map((c) => c.material)));
  const base = paints.map((list) => list.map((m) => (m.isMeshStandardMaterial ? m.color.clone() : new Color(1, 1, 1))));

  const inGap = gapView(canvas, camera, gap, 1.12, 8);
  let at = step;
  let goal = step;
  let lean = 0; // how far a drag has turned the panel in front
  let raf = 0;
  let last = 0;

  // The panel at the current step faces you; the others stand at an angle on either side.
  function place() {
    if (full) return corridor();
    panels.forEach((p, i) => {
      const d = i - at;
      const near = Math.min(1, Math.abs(d));
      const side = Math.sign(d);
      p.position.set(side * (near * 1.85 + Math.max(0, Math.abs(d) - 1) * 0.62), 0, -near * 1.5 - Math.max(0, Math.abs(d) - 1) * 0.35);
      p.rotation.y = -side * near * 1.05 + lean * (1 - near) + (i === panels.length - 1 ? 0.35 * (1 - near) : 0);
      const light = 1 - 0.55 * near - 0.1 * Math.min(3, Math.max(0, Math.abs(d) - 1));
      paints[i].forEach((m, k) => m.color.copy(base[i][k]).multiplyScalar(light));
      p.renderOrder = -Math.abs(d);
    });
    renderer.render(scene, camera);
  }
  let [looseX, looseY, gazeX, gazeY] = [0, 0, 0, 0]; // the pointer, and how far the view has followed it
  function corridor() {
    const sum = panels.length - 1;
    const beside = canvas.clientWidth >= 1024;
    panels.forEach((p, i) => {
      const d = i - at; // ahead is above zero, passed is below
      const ahead = Math.max(0, d);
      p.position.set(ahead * (beside ? 0.95 : 0.34), ahead * (beside ? 0.16 : 0.1), d > 0 ? -d * 1.9 : -d * 3);
      const front = 1 - Math.min(1, Math.abs(d));
      p.rotation.y = -0.32 + lean * front + gazeX * 0.22 + (i === sum ? 0.5 * front : 0);
      p.rotation.x = -gazeY * 0.14 + (i === sum ? 0.16 * front : 0);
      const seen = d < 0 ? Math.max(0, 1 + d * 1.7) : Math.max(0, 1 - ahead * 0.21);
      p.visible = seen > 0.01;
      const light = 1 - 0.5 * Math.min(1, ahead);
      paints[i].forEach((m, k) => {
        m.opacity = seen;
        m.color.copy(base[i][k]).multiplyScalar(light);
      });
      p.renderOrder = -d;
    });
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    at += (goal - at) * (still ? 1 : Math.min(1, dt * 6));
    if (Math.abs(goal - at) < 0.002) at = goal;
    const follow = still ? 1 : Math.min(1, dt * 5);
    gazeX += (looseX - gazeX) * follow;
    gazeY += (looseY - gazeY) * follow;
    const settled = Math.abs(looseX - gazeX) + Math.abs(looseY - gazeY) < 0.002;
    const moving = inGap.step(still ? 1 : Math.min(1, dt * 7));
    place();
    if (at !== goal || !settled || moving) ask();
    else last = 0;
  }
  function ask() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The front panel always fits, with some of its neighbours showing.
    camera.position.set(0, 0.12, 1.22 / Math.tan((15 * Math.PI) / 180) / Math.min(1, (w / h) * 0.95));
    if (full) {
      camera.fov = 30;
      camera.position.set(0, 0, 1.42 / Math.tan((15 * Math.PI) / 180) / Math.min(1, (w / h) * 0.62));
      camera.setViewOffset(w, h, -w * 0.17, 0, w, h);
      if (inGap.measure()) camera.position.z = 8;
    }
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    place();
    if (full) ask();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  if (gap) sizes.observe(gap);
  const lost = (e) => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize();

  return {
    go(to) {
      goal = to;
      lean = 0;
      ask();
    },
    /** Where the pointer is, from -1 to 1 each way. */
    look(x, y) {
      if (still) return;
      [looseX, looseY] = [x, y];
      ask();
    },
    turn(by) {
      lean = Math.max(-0.9, Math.min(0.9, lean + by));
      ask();
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
