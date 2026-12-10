import { glowFalloff, glowGeometry } from "./glow-field.js";
import { createPivotField } from "./pivot-track.js";

const TAU = Math.PI * 2;
const BINS = 2048, DEPTH_STEPS = 6, STRIDE = BINS + 1;
const fieldCache = new WeakMap();
const wrap = phase => phase - Math.floor(phase);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const smooth = v => v * v * (3 - 2 * v);

export function motionLobes(effect, seconds, still = false) {
  const start = (effect.start ?? 0) / 360;
  const travel = seconds * effect.speed;
  if (effect.type === "sweep") {
    const direction = effect.direction === "counterclockwise" ? -1 : 1;
    const phase = still ? 0.16 : travel;
    if (phase >= 1) return [];
    return [{
      position:wrap(start + direction * phase), direction, head:0.7, tail:0.7 * 1.8,
      strength:smooth(Math.min(1, (1 - phase) / 0.2))
    }];
  }
  if (effect.type === "wave") {
    const phase = still ? 0.15 : travel;
    if (phase >= 0.5) return [];
    const strength = smooth(Math.min(1, (0.5 - phase) / 0.19));
    return [1, -1].map(direction => ({ position:wrap(start + direction * phase), direction, head:1, tail:1, strength }));
  }
  if (effect.type === "drift") {
    const phase = still ? 0.12 : travel;
    return Array.from({ length:effect.count }, (_, i) => {
      const rate = 1 + 0.12 * Math.sin(i * 2.4);
      const shimmer = 0.74 + 0.26 * Math.cos(TAU * phase + i * 2.1);
      const position = wrap(i / effect.count + phase * rate + 0.02 * Math.sin(TAU * phase + i));
      return { position, direction:1, head:1, tail:1, strength:shimmer * 0.85 };
    });
  }
  return [];
}

function buildField(width, height, geometry, reach) {
  const field = createPivotField(width, height, geometry, reach);
  const pixels = width * height;
  const phase = new Float32Array(pixels), depth = new Float32Array(pixels), mask = new Uint8Array(pixels);
  const falloff = glowFalloff(1, 1);
  const sample = {};
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      field(x + 0.5, y + 0.5, sample);
      if (sample.depth >= 1) continue;
      mask[i] = Math.round(falloff(sample.depth) * 255);
      phase[i] = wrap(sample.phase) * BINS;
      depth[i] = sample.depth * DEPTH_STEPS;
    }
  }
  return { phase, depth, mask };
}

function fillProfile(table, effect, lobes) {
  // A single intensity profile moves along the field. Its front and tail
  // cross the turn at different times; no rigid rotation or overlapping
  // copies of the lobe are needed.
  table.fill(0);
  for (const lobe of lobes) {
    for (let step = 0; step <= DEPTH_STEPS; step++) {
      const width = effect.width / 200 + 0.012 * smooth(step / DEPTH_STEPS);
      const offset = step * STRIDE;
      for (let bin = 0; bin < BINS; bin++) {
        const along = wrap((bin / BINS - lobe.position) * lobe.direction + 0.5) - 0.5;
        const edge = Math.abs(along) / (width * (along < 0 ? lobe.tail : lobe.head));
        if (edge < 1) table[offset + bin] = Math.max(table[offset + bin], smooth(1 - edge) * lobe.strength);
      }
      table[offset + BINS] = table[offset];
    }
  }
}

function alphaAt(layer, pixel) {
  const { phase, depth, mask } = layer.field;
  if (!mask[pixel]) return 0;
  const u = phase[pixel], v = depth[pixel];
  const bin = Math.min(BINS - 1, Math.floor(u)), step = Math.min(DEPTH_STEPS - 1, Math.floor(v));
  const du = u - bin, dv = v - step;
  const offset = step * STRIDE + bin, next = offset + STRIDE;
  const { profile } = layer;
  const a = profile[offset] + (profile[offset + 1] - profile[offset]) * du;
  const b = profile[next] + (profile[next + 1] - profile[next]) * du;
  return (a + (b - a) * dv) * mask[pixel] * layer.brightness;
}

export function createMotionRenderer(canvas, style) {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height || !style.effects.length || style.brightness <= 0) return;
  const scale = Math.min(1, 512 / Math.max(box.width, box.height), 288 / Math.min(box.width, box.height));
  const width = canvas.width = Math.max(1, Math.round(box.width * scale));
  const height = canvas.height = Math.max(1, Math.round(box.height * scale));
  const context = canvas.getContext("2d", { alpha:true });
  if (!context) return;

  const short = Math.min(width, height);
  const geometry = glowGeometry(width, height, style.depth);
  const frame = context.createImageData(width, height);
  const key = width + "x" + height + ":" + style.depth;
  const previous = fieldCache.get(canvas);
  const fields = new Map();
  const layers = style.effects.map(effect => {
    const value = Number.parseInt((effect["highlight-color"] ?? style.color).slice(1), 16);
    const channel = shift => ((value >>> shift) & 255) * 0.62 + 255 * 0.38;
    const depth = effect.depth ?? style.depth;
    const cached = fields.get(depth) ?? (previous?.key === key ? previous.fields.get(depth) : undefined);
    const field = cached ?? buildField(width, height, geometry, short * depth / 100);
    fields.set(depth, field);
    return {
      effect, rgb:[channel(16), channel(8), channel(0)], field,
      profile:new Float32Array(STRIDE * (DEPTH_STEPS + 1)), brightness:style.brightness * 0.0092 / 255
    };
  });
  fieldCache.set(canvas, { key, fields });

  return (seconds, still = false) => {
    const active = layers.filter(layer => {
      const lobes = motionLobes(layer.effect, seconds, still);
      if (!lobes.length) return false;
      fillProfile(layer.profile, layer.effect, lobes);
      return true;
    });
    const data = frame.data;
    if (active.length === 1) {
      const layer = active[0];
      const { rgb } = layer;
      for (let pixel = 0, index = 0; index < data.length; pixel++, index += 4) {
        const alpha = alphaAt(layer, pixel);
        data[index + 3] = Math.round(alpha * 255);
        if (!alpha) continue;
        data[index] = rgb[0];
        data[index + 1] = rgb[1];
        data[index + 2] = rgb[2];
      }
    } else {
      for (let pixel = 0, index = 0; index < data.length; pixel++, index += 4) {
        let r = 0, g = 0, b = 0, weight = 0, clear = 1;
        for (const layer of active) {
          const alpha = alphaAt(layer, pixel);
          if (!alpha) continue;
          r += layer.rgb[0] * alpha;
          g += layer.rgb[1] * alpha;
          b += layer.rgb[2] * alpha;
          weight += alpha;
          clear *= 1 - alpha;
        }
        data[index + 3] = Math.round((1 - clear) * 255);
        if (!weight) continue;
        data[index] = r / weight;
        data[index + 1] = g / weight;
        data[index + 2] = b / weight;
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
