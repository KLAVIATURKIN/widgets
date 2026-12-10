import { glowFalloff, glowGeometry } from "./glow-field.js";
import { createContourRibbon } from "./contour-ribbon.js";

const TAU = Math.PI * 2;
const BINS = 2048, DEPTH_STEPS = 6, STRIDE = BINS + 1;
const ribbonCache = new WeakMap();
const wrap = v => v - Math.floor(v);
const smooth = v => v * v * (3 - 2 * v);

function lobe(position, head, halfWidth, tailScale = 1) {
  const delta = wrap(position - head + 0.5) - 0.5;
  const falloff = Math.abs(delta) / (halfWidth * (delta < 0 ? tailScale : 1));
  return falloff >= 1 ? 0 : smooth(1 - falloff);
}

export function accentAt(effect, position, seconds, still = false, inset = 0) {
  // Soften the sides farther into the frame without adding a second lobe.
  const width = (effect.width + 9 * smooth(inset)) / 200;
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
  let cache = ribbonCache.get(canvas);
  if (cache?.key !== key) {
    const ribbon = createContourRibbon(width, height, glowGeometry(width, height, style.depth));
    const insets = new Float32Array(width * height), phases = new Float32Array(width * height);
    const sample = {};
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        ribbon.locate(x + 0.5, y + 0.5, sample);
        insets[i] = sample.inset;
        phases[i] = sample.position * BINS;
      }
    }
    cache = { key, insets, phases };
    ribbonCache.set(canvas, cache);
  }
  const { insets, phases } = cache;
  const layers = style.effects.map(effect => {
    const value = Number.parseInt((effect["highlight-color"] ?? style.color).slice(1), 16);
    const channel = shift => Math.round(((value >>> shift) & 255) * 0.62 + 255 * 0.38);
    const reach = Math.min(width, height) * (effect.depth ?? style.depth) / 100;
    return {
      effect, rgb:[channel(16), channel(8), channel(0)],
      falloff:glowFalloff(reach, style.brightness * 0.0092),
      reach, emission:new Float32Array(STRIDE * (DEPTH_STEPS + 1)), mask:new Uint8Array(width * height)
    };
  });

  // One phase and one radial falloff per pixel. A lobe is a single interval
  // around each rounded curve; there are no separate sources to overlap.
  const pixels = new Uint32Array(width * height);
  let length = 0;
  for (let index = 0; index < insets.length; index++) {
    let visible = false;
    for (const layer of layers) {
      const alpha = Math.round(layer.falloff(insets[index]) * 255);
      layer.mask[length] = alpha;
      visible ||= alpha > 0;
    }
    if (visible) pixels[length++] = index;
  }

  return (seconds, still = false) => {
    for (const layer of layers) {
      for (let depth = 0; depth <= DEPTH_STEPS; depth++) {
        const offset = depth * STRIDE;
        for (let bin = 0; bin < BINS; bin++) {
          layer.emission[offset + bin] = accentAt(layer.effect, bin / BINS, seconds, still, depth / DEPTH_STEPS);
        }
        layer.emission[offset + BINS] = layer.emission[offset];
      }
    }
    const data = frame.data;
    for (let i = 0; i < length; i++) {
      const pixel = pixels[i], index = pixel * 4;
      const phase = phases[pixel], bin = Math.min(BINS - 1, Math.floor(phase));
      const mix = phase - bin;
      let r = 0, g = 0, b = 0, weight = 0, clear = 1;
      for (const { rgb, emission, mask, reach } of layers) {
        if (!mask[i]) continue;
        const depth = insets[pixel] / reach * DEPTH_STEPS;
        const step = Math.floor(depth), offset = step * STRIDE + bin;
        const near = emission[offset] + (emission[offset + 1] - emission[offset]) * mix;
        const far = emission[offset + STRIDE] + (emission[offset + STRIDE + 1] - emission[offset + STRIDE]) * mix;
        const alpha = (near + (far - near) * (depth - step)) * mask[i] / 255;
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
