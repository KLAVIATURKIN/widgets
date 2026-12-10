import { glowGeometry } from "./glow-field.js";

const TAU = Math.PI * 2;
const QUARTER = TAU / 4;
const BINS = 1024;
const wrap = v => v - Math.floor(v);
const smooth = v => v * v * (3 - 2 * v);

export function roundedPerimeter(width, height, { center, radius }) {
  const halfTop = width / 2 - center, halfSide = height / 2 - center;
  const arc = radius * QUARTER;
  const length = 4 * (halfTop + halfSide + arc);
  return (x, y) => {
    const fx = Math.min(x, width - x), fy = Math.min(y, height - y);
    let distance;
    if (fx < center && fy < center) {
      // Project onto the same arc used by the base halo.
      const theta = Math.atan2(center - fx, center - fy);
      distance = halfTop + radius * theta;
    } else if (fx < fy) {
      distance = halfTop + arc + fy - center;
    } else {
      distance = width / 2 - fx;
    }
    const sign = (x < width / 2) === (y < height / 2) ? -1 : 1;
    return wrap((y < height / 2 ? 0 : 0.5) + sign * distance / length);
  };
}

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
  if (effect.type === "ripple") {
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
  const scale = Math.min(1, 640 / Math.max(box.width, box.height), 360 / Math.min(box.width, box.height));
  const width = canvas.width = Math.max(1, Math.round(box.width * scale));
  const height = canvas.height = Math.max(1, Math.round(box.height * scale));
  const context = canvas.getContext("2d", { alpha:true });
  if (!context) return;

  const short = Math.min(width, height);
  const geometry = glowGeometry(width, height, style.depth);
  const along = roundedPerimeter(width, height, geometry);
  const frame = context.createImageData(width, height);
  const layers = style.effects.map(effect => {
    const value = Number.parseInt((effect["custom-color"] ? effect.color : style.color).slice(1), 16);
    const channel = shift => Math.round(((value >>> shift) & 255) * 0.62 + 255 * 0.38);
    return {
      effect, rgb:[channel(16), channel(8), channel(0)],
      reach:short * (effect.depth ?? style.depth) / 100,
      edge:new Float32Array(BINS), cross:new Uint8Array(width * height)
    };
  });
  const points = new Uint32Array(width * height), bins = new Uint16Array(width * height);
  let length = 0;
  const maxDepth = Math.max(...layers.map(layer => layer.reach));
  for (let y = 0, index = 0; y < height; y++) {
    for (let x = 0; x < width; x++, index++) {
      const px = x + 0.5, py = y + 0.5;
      const inset = geometry.insetAt(Math.min(px, width - px), Math.min(py, height - py));
      if (inset >= maxDepth) continue;
      for (const layer of layers) {
        const normal = Math.max(0, 1 - inset / layer.reach);
        layer.cross[length] = Math.round(smooth(normal) * 255);
      }
      points[length] = index * 4;
      bins[length++] = Math.round(along(px, py) * BINS) % BINS;
    }
  }

  return (seconds, still = false) => {
    for (const layer of layers) {
      for (let bin = 0; bin < BINS; bin++) {
        layer.edge[bin] = accentAt(layer.effect, bin / BINS, seconds, still) * style.brightness * 0.0092;
      }
    }
    const data = frame.data;
    for (let i = 0; i < length; i++) {
      const bin = bins[i], index = points[i];
      let r = 0, g = 0, b = 0, weight = 0, clear = 1;
      for (const { rgb, edge, cross } of layers) {
        const alpha = edge[bin] * cross[i] / 255;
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
