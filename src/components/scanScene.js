// Shown while the model works: your own photo as a sheet of points, with a scan passing over it.
// The lift only marks where the scan line is. It says nothing about the photo, which has no answer yet.
import { BufferAttribute, BufferGeometry, PerspectiveCamera, Points, Scene, ShaderMaterial, WebGLRenderer } from "three";

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });

export async function createScan(canvas, { photo, onLost }) {
  const img = await loadImage(photo);
  const side = window.innerWidth < 640 ? 150 : 230;
  const c = document.createElement("canvas");
  c.width = side;
  c.height = side;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const square = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - square) / 2, (img.naturalHeight - square) / 2, square, square, 0, 0, side, side);
  const px = ctx.getImageData(0, 0, side, side).data;

  const n = side * side;
  const at = new Float32Array(n * 3);
  const colour = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    at.set([((i % side) / (side - 1)) * 2 - 1, 1 - (Math.floor(i / side) / (side - 1)) * 2, Math.random()], i * 3);
    colour.set([px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255], i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(at, 3));
  geometry.setAttribute("tint", new BufferAttribute(colour, 3));
  const material = new ShaderMaterial({
    transparent: true,
    uniforms: { time: { value: 0 }, px: { value: 1 } },
    vertexShader: `
      attribute vec3 tint;
      uniform float time, px;
      varying vec3 vColour;
      void main() {
        float dice = position.z;
        float gather = 1.0 - pow(1.0 - clamp(time / 0.9 - dice * 0.35, 0.0, 1.0), 3.0);
        float line = 1.15 - 2.3 * abs(fract(time * 0.32) * 2.0 - 1.0);
        float d = position.y - line;
        float lift = exp(-d * d * 55.0);
        vec3 p = vec3(position.xy, lift * (0.10 + 0.16 * dice));
        p = mix(p + vec3(sin(dice * 91.0) * 1.6, cos(dice * 57.0) * 1.6, 1.0 + dice * 2.2), p, gather);
        vec4 seen = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = max(1.0, (${(2.3 / side).toFixed(5)} + lift * 0.004) * px / max(0.2, -seen.z));
        vColour = mix(tint, vec3(0.37, 0.92, 0.83), lift * 0.75);
      }`,
    fragmentShader: `
      varying vec3 vColour;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(vColour, 1.0 - smoothstep(0.36, 0.5, r));
      }`,
  });
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 30);
  const sheet = new Points(geometry, material);
  sheet.frustumCulled = false;
  scene.add(sheet);

  let raf = 0;
  let last = 0;
  let time = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    time += Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    material.uniforms.time.value = time;
    sheet.rotation.set(-0.62, 0, -0.35 + Math.sin(time * 0.5) * 0.16);
    renderer.render(scene, camera);
  }
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(1.5, window.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = 5.4 * Math.max(1, 0.86 / camera.aspect);
    camera.setViewOffset(w, h, 0, h * 0.11, w, h); // room for the words below
    material.uniforms.px.value = (h * ratio) / (2 * Math.tan((16 * Math.PI) / 180));
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const lost = (e) => {
    e.preventDefault();
    onLost?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize();
  raf = requestAnimationFrame(frame);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
