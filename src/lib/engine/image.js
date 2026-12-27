// Image preparation that matches the Python side (Pillow + torchvision) step for step, so the
// model sees the same pixels in the browser as it did when it was tested. A browser's own
// canvas scaling is close but not equal, and on borderline photos that changes the answer.

const PRECISION = 22; // Pillow's fixed-point bits for 8-bit images

// Which input pixels, and how much of each, make up output pixels [from, to).
function weights(inSize, outSize, from, to) {
  const scale = inSize / outSize;
  const filterScale = Math.max(scale, 1);
  const rows = [];
  for (let xx = from; xx < to; xx += 1) {
    const centre = (xx + 0.5) * scale;
    const lo = Math.max(Math.trunc(centre - filterScale + 0.5), 0);
    const hi = Math.min(Math.trunc(centre + filterScale + 0.5), inSize);
    const w = new Float64Array(hi - lo);
    let total = 0;
    for (let x = lo; x < hi; x += 1) {
      const d = Math.abs((x - centre + 0.5) / filterScale);
      w[x - lo] = d < 1 ? 1 - d : 0;
      total += w[x - lo];
    }
    const fixed = new Int32Array(w.length);
    for (let i = 0; i < w.length; i += 1) {
      fixed[i] = Math.trunc(0.5 + (w[i] / total) * 2 ** PRECISION);
    }
    rows.push({ lo, fixed });
  }
  return rows;
}

const HALF = 2 ** (PRECISION - 1);
const toByte = (sum) => Math.min(255, Math.max(0, Math.floor(sum / 2 ** PRECISION)));

/**
 * Pillow's antialiased bilinear resize, computing only the requested window of the output.
 * src: interleaved bytes, `channels` per pixel. Returns `keep` channels per pixel.
 */
export function resizeWindow(src, width, height, channels, outW, outH, win, keep = channels) {
  const { x, y, w, h } = win;
  const cols = weights(width, outW, x, x + w);
  const rows = weights(height, outH, y, y + h);
  const top = rows[0].lo;
  const bottom = Math.max(...rows.map((r) => r.lo + r.fixed.length));

  let mid;
  if (outW === width) {
    mid = new Uint8Array((bottom - top) * w * keep);
    for (let r = top; r < bottom; r += 1)
      for (let c = 0; c < w; c += 1)
        for (let k = 0; k < keep; k += 1)
          mid[((r - top) * w + c) * keep + k] = src[(r * width + c + x) * channels + k];
  } else {
    mid = new Uint8Array((bottom - top) * w * keep);
    for (let r = top; r < bottom; r += 1) {
      for (let c = 0; c < w; c += 1) {
        const { lo, fixed } = cols[c];
        for (let k = 0; k < keep; k += 1) {
          let sum = HALF;
          let at = (r * width + lo) * channels + k;
          for (let i = 0; i < fixed.length; i += 1, at += channels) sum += src[at] * fixed[i];
          mid[((r - top) * w + c) * keep + k] = toByte(sum);
        }
      }
    }
  }

  const out = new Uint8Array(w * h * keep);
  for (let r = 0; r < h; r += 1) {
    const { lo, fixed } = rows[r];
    for (let c = 0; c < w; c += 1) {
      for (let k = 0; k < keep; k += 1) {
        const o = (r * w + c) * keep + k;
        if (outH === height) {
          out[o] = mid[((r + y - top) * w + c) * keep + k];
          continue;
        }
        let sum = HALF;
        let at = ((lo - top) * w + c) * keep + k;
        for (let i = 0; i < fixed.length; i += 1, at += w * keep) sum += mid[at] * fixed[i];
        out[o] = toByte(sum);
      }
    }
  }
  return out;
}

// Python rounds halves to the even neighbour; the centre crop depends on it.
function pyRound(v) {
  const f = Math.floor(v);
  if (v - f !== 0.5) return Math.round(v);
  return f % 2 === 0 ? f : f + 1;
}

/** torchvision Resize(short side) + CenterCrop(size). Returns size*size*3 RGB bytes. */
export function resizeAndCrop(rgba, width, height, resize, size) {
  const outW = width <= height ? resize : Math.trunc((resize * width) / height);
  const outH = width <= height ? Math.trunc((resize * height) / width) : resize;
  const x = pyRound((outW - size) / 2);
  const y = pyRound((outH - size) / 2);
  return resizeWindow(rgba, width, height, 4, outW, outH, { x, y, w: size, h: size }, 3);
}

/** RGB bytes -> normalised 1x3xHxW float tensor data. */
export function toTensor(rgb, size, mean, std) {
  const n = size * size;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1)
    for (let c = 0; c < 3; c += 1) out[c * n + i] = (rgb[i * 3 + c] / 255 - mean[c]) / std[c];
  return out;
}

// Limits from medai results/eval/pad_ft_effb0_phoneaug__pad_ufes_20_test__quality_gate_wide.json:
// set on clean validation photos; 2.7% of good test photos trip them.
const QUALITY = { sharpnessMin: 8.6416, lumaMin: 84.6457, lumaMax: 198.1111 };

/** Same three measurements as backend/src/eval/quality_gate.py. */
export function photoQuality(rgba, width, height) {
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i += 1)
    grey[i] = (rgba[i * 4] * 19595 + rgba[i * 4 + 1] * 38470 + rgba[i * 4 + 2] * 7471 + 32768) >> 16;
  const S = 224;
  const g = resizeWindow(grey, width, height, 1, S, S, { x: 0, y: 0, w: S, h: S });
  let sum = 0;
  for (const v of g) sum += v;
  const luma = sum / g.length;
  let m = 0;
  let sq = 0;
  let n = 0;
  for (let y = 1; y < S - 1; y += 1) {
    for (let x = 1; x < S - 1; x += 1) {
      const i = y * S + x;
      const lap = 4 * g[i] - g[i - S] - g[i + S] - g[i - 1] - g[i + 1];
      n += 1;
      const d = lap - m;
      m += d / n;
      sq += d * (lap - m);
    }
  }
  const sharpness = sq / n;
  const issues = [];
  if (sharpness < QUALITY.sharpnessMin) issues.push("blurry");
  if (luma < QUALITY.lumaMin) issues.push("dark");
  if (luma > QUALITY.lumaMax) issues.push("bright");
  return { sharpness, luma, issues };
}

/** Attention map (0..1) -> RGBA bytes, same colours as heat_layer() in demo/inference.py. */
export function heatPixels(cam) {
  const out = new Uint8ClampedArray(cam.length * 4);
  const ramp = (c, k) => Math.min(1, Math.max(0, 1.5 - Math.abs(4 * c - k)));
  for (let i = 0; i < cam.length; i += 1) {
    const c = Math.min(1, Math.max(0, cam[i]));
    out[i * 4] = Math.trunc(ramp(c, 3) * 255);
    out[i * 4 + 1] = Math.trunc(ramp(c, 2) * 255);
    out[i * 4 + 2] = Math.trunc(ramp(c, 1) * 255);
    out[i * 4 + 3] = Math.trunc(c ** 0.7 * 255);
  }
  return out;
}

/** Spread (standard deviation) of grey levels in an RGB image. Near zero for a blank picture. */
export function greyDetail(rgb) {
  const n = rgb.length / 3;
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const g = 0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2];
    sum += g;
    squares += g * g;
  }
  return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2));
}
