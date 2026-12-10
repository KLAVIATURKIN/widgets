import { glowField, glowGeometry } from "./glow-field.js";
import { CONTOUR_SAMPLES, LIGHT_SPACING, createLightTransfer } from "./contour-light.js";

const TAU = Math.PI * 2;
const transferCache = new WeakMap();
const wrap = v => v - Math.floor(v);
const smooth = v => v * v * (3 - 2 * v);

function lobe(position, head, halfWidth, tailScale = 1) {
  const delta = wrap(position - head + 0.5) - 0.5;
  const falloff = Math.abs(delta) / (halfWidth * (delta < 0 ? tailScale : 1));
  return falloff >= 1 ? 0 : smooth(1 - falloff);
}

export function accentAt(effect, position, seconds, still = false) {
  const width = effect.width / 200;
  const start = (effect.start ?? 0) / 360;
  const travel = seconds * effect.speed;
  if (effect.type === "sweep") {
    const direction = effect.direction === "counterclockwise" ? -1 : 1;
    const phase = still ? 0.16 : travel;
    if (phase >= 1) return 0;
    const end = smooth(Math.min(1, (1 - phase) / 0.2));
    return lobe(position * direction, start * direction + phase, width * 0.7, 1.8) * end;
  }
  if (effect.type === "wave") {
    const phase = still ? 0.15 : travel;
    if (phase >= 0.5) return 0;
    const end = smooth(Math.min(1, (0.5 - phase) / 0.19));
    return Math.max(lobe(position, start + phase, width), lobe(position, start - phase, width)) * end;
  }
  if (effect.type === "drift") {
    let light = 0;
    const phase = still ? 0.12 : travel;
    for (let i = 0; i < effect.count; i++) {
      const rate = 1 + 0.12 * Math.sin(i * 2.4);
      const shimmer = 0.74 + 0.26 * Math.cos(TAU * phase + i * 2.1);
      const head = i / effect.count + phase * rate + 0.02 * Math.sin(TAU * phase + i);
      light = Math.max(light, lobe(position, head, width) * shimmer);
    }
    return light * 0.85;
  }
  return 0;
}

export function createMotionRenderer(canvas, style) {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height || !style.effects.length || style.brightness <= 0) return;
  const scale = Math.min(1, 512 / Math.max(box.width, box.height), 288 / Math.min(box.width, box.height));
  const width = canvas.width = Math.max(1, Math.round(box.width * scale));
  const height = canvas.height = Math.max(1, Math.round(box.height * scale));
  const context = canvas.getContext("2d", { alpha:true });
  if (!context) return;

  const frame = context.createImageData(width, height);
  const key = width + "x" + height + ":" + style.depth;
  let cache = transferCache.get(canvas);
  if (cache?.key !== key) {
    cache = { key, transfer:createLightTransfer(width, height, glowGeometry(width, height, style.depth)) };
    transferCache.set(canvas, cache);
  }
  const transfer = cache.transfer;
  const layers = style.effects.map(effect => {
    const value = Number.parseInt((effect["highlight-color"] ?? style.color).slice(1), 16);
    const channel = shift => Math.round(((value >>> shift) & 255) * 0.62 + 255 * 0.38);
    return {
      effect, rgb:[channel(16), channel(8), channel(0)],
      falloff:glowField(width, height, effect.depth ?? style.depth, style.brightness * 0.92),
      emission:new Float32Array(CONTOUR_SAMPLES), light:new Float32Array(transfer.cells),
      mask:new Uint8Array(width * height)
    };
  });

  const pixels = new Uint32Array(width * height), cells = new Uint32Array(width * height);
  const xMix = new Float32Array(width), yMix = new Float32Array(height);
  for (let x = 0; x < width; x++) xMix[x] = wrap((x + 0.5) / LIGHT_SPACING);
  for (let y = 0; y < height; y++) yMix[y] = wrap((y + 0.5) / LIGHT_SPACING);
  let length = 0;
  for (let y = 0, index = 0; y < height; y++) {
    const row = Math.floor((y + 0.5) / LIGHT_SPACING) * transfer.columns;
    for (let x = 0; x < width; x++, index++) {
      let visible = false;
      for (const layer of layers) {
        const alpha = Math.round(layer.falloff(x + 0.5, y + 0.5) * 255);
        layer.mask[length] = alpha;
        visible ||= alpha > 0;
      }
      if (!visible) continue;
      pixels[length] = index;
      cells[length++] = row + Math.floor((x + 0.5) / LIGHT_SPACING);
    }
  }

  return (seconds, still = false) => {
    for (const layer of layers) {
      for (let bin = 0; bin < CONTOUR_SAMPLES; bin++) {
        layer.emission[bin] = accentAt(layer.effect, bin / CONTOUR_SAMPLES, seconds, still);
      }
      transfer.apply(layer.emission, layer.light);
    }
    const data = frame.data, cols = transfer.columns;
    for (let i = 0; i < length; i++) {
      const pixel = pixels[i], cell = cells[i], index = pixel * 4;
      const x = xMix[pixel % width], y = yMix[Math.floor(pixel / width)];
      let r = 0, g = 0, b = 0, weight = 0, clear = 1;
      for (const { rgb, light, mask } of layers) {
        if (!mask[i]) continue;
        const top = light[cell] + (light[cell + 1] - light[cell]) * x;
        const bottom = light[cell + cols] + (light[cell + cols + 1] - light[cell + cols]) * x;
        const alpha = (top + (bottom - top) * y) * mask[i] / 255;
        if (!alpha) continue;
        r += rgb[0] * alpha;
        g += rgb[1] * alpha;
        b += rgb[2] * alpha;
        weight += alpha;
        clear *= 1 - alpha;
      }
      data[index + 3] = Math.round((1 - clear) * 255);
      if (weight) {
        data[index] = r / weight;
        data[index + 1] = g / weight;
        data[index + 2] = b / weight;
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
