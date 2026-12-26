// The photo as a block of surface that rises where the model looked. Loaded only when shown.
// Height and colour both come from the real Grad-CAM values; nothing here is decorative data.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, DirectionalLight, HemisphereLight, Mesh,
  MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer,
} from "three";

const N = 128; // squares along each side
export const BASE = 0.16; // thickness of the block where the model did not look
export const RISE = 0.62; // extra height where it looked most
const TEXTURE = 512;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });

/** Attention 0..1 on an (N+1)x(N+1) grid. heatPixels() stores it as alpha = value^0.7. */
export function heights(heat) {
  const S = N + 1;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(heat, 0, 0, S, S);
  const px = ctx.getImageData(0, 0, S, S).data;
  return Float32Array.from({ length: S * S }, (_, i) => (px[i * 4 + 3] / 255) ** (1 / 0.7));
}

export function block(h) {
  const S = N + 1;
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const add = (x, y, z, shade) => {
    pos.push((x / N) * 2 - 1, 1 - (y / N) * 2, z);
    uv.push(x / N, 1 - y / N);
    col.push(shade, shade, shade);
    return pos.length / 3 - 1;
  };
  const top = (x, y) => BASE + h[y * S + x] * RISE;
  for (let y = 0; y < S; y += 1) for (let x = 0; x < S; x += 1) add(x, y, top(x, y), 1);
  for (let y = 0; y < N; y += 1)
    for (let x = 0; x < N; x += 1) {
      const a = y * S + x;
      idx.push(a, a + S, a + 1, a + 1, a + S, a + S + 1);
    }
  // Four walls that carry the edge of the photo down, darkening. Own vertices, so edges stay crisp.
  const wall = (at) => {
    for (let i = 0; i < N; i += 1) {
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + 1);
      const a = add(x0, y0, top(x0, y0), 0.7);
      const b = add(x1, y1, top(x1, y1), 0.7);
      const c = add(x0, y0, 0, 0.12);
      const d = add(x1, y1, 0, 0.12);
      idx.push(a, c, b, b, c, d);
    }
  };
  wall((i) => [i, N]);
  wall((i) => [N, N - i]);
  wall((i) => [N - i, 0]);
  wall((i) => [0, i]);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** @returns {Promise<{ setAmount(v:number):void, turn(dx:number, dy:number):void, dispose():void }>} */
export async function createRelief(canvas, { photo, heat, still, centre = 1, onLost }) {
  const [photoImg, heatImg] = await Promise.all([loadImage(photo), loadImage(heat)]);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 20);
  const sun = new DirectionalLight(0xffffff, 2.1);
  sun.position.set(-2.5, 2.5, 3.5);
  const rim = new DirectionalLight(0x5eead4, 0.8);
  rim.position.set(3, -1, 1.2);
  scene.add(new HemisphereLight(0xffffff, 0x46515f, 1.5), sun, rim);

  const paint = document.createElement("canvas");
  paint.width = TEXTURE;
  paint.height = TEXTURE;
  const ctx = paint.getContext("2d");
  const texture = new CanvasTexture(paint);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = block(heights(heatImg));
  const material = new MeshStandardMaterial({ map: texture, vertexColors: true, roughness: 0.78 });
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);

  let amount = -1;
  let shown = still ? 1 : 0;
  let target = 1;
  let yaw = -0.5;
  let pitch = -0.86;
  let touched = still;
  let visible = true;
  let raf = 0;
  let last = 0;
  let swayed = 0;

  function apply(v) {
    if (Math.abs(v - amount) < 0.002) return;
    amount = v;
    ctx.globalAlpha = 1;
    const side = Math.min(photoImg.width, photoImg.height) * centre; // the square the model saw
    ctx.drawImage(photoImg, (photoImg.width - side) / 2, (photoImg.height - side) / 2, side, side, 0, 0, TEXTURE, TEXTURE);
    ctx.globalAlpha = 0.6 * v;
    ctx.drawImage(heatImg, 0, 0, TEXTURE, TEXTURE);
    texture.needsUpdate = true;
    mesh.scale.z = 0.35 + 0.65 * v;
  }
  function draw() {
    const sway = touched ? 0 : Math.sin(swayed * 0.7) * 0.28;
    mesh.rotation.set(pitch, 0, yaw + sway);
    camera.position.set(0, 0.12, 5.0);
    camera.lookAt(0, 0.12, 0);
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (!touched) swayed += dt;
    shown += (target - shown) * Math.min(1, dt * 4);
    if (Math.abs(target - shown) < 0.003) shown = target;
    apply(shown);
    draw();
    // Sway for two full turns to show it is 3D, then rest: no battery spent on a still picture.
    if (!touched && swayed > (4 * Math.PI) / 0.7) {
      touched = true;
    }
    if (!touched || shown !== target) ask();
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
    camera.updateProjectionMatrix();
    if (amount >= 0) draw();
    ask();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) ask();
    else {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    }
  });
  seen.observe(canvas);
  const lost = (e) => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);

  apply(shown);
  resize();

  return {
    setAmount(v) {
      target = v;
      if (still) shown = v;
      ask();
    },
    turn(dx, dy) {
      if (!touched) yaw += Math.sin(swayed * 0.7) * 0.28; // carry on from where it is
      touched = true;
      yaw += dx;
      pitch = Math.min(-0.25, Math.max(-1.35, pitch + dy));
      ask();
    },
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      seen.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
