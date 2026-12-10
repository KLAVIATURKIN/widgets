import { glowFalloff, glowGeometry } from "./glow-field.js";
import { createPivotTrack } from "./pivot-track.js";

const TAU = Math.PI * 2;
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

function paintLobe(layer, lobe, width, height, centerFade) {
  const { rootX, rootY, tipX, tipY } = layer.track.frameAt(lobe.position);
  const dx = tipX - rootX, dy = tipY - rootY, length = Math.hypot(dx, dy);
  const ux = dx / length, uy = dy / length;
  const nx = uy * lobe.direction, ny = -ux * lobe.direction;

  // Only visit the rectangle that contains the soft beam, including the
  // part from the inset root to the physical frame edge.
  const outer = Math.min(0, (ux < 0 ? width - rootX : -rootX) * ux + (uy < 0 ? height - rootY : -rootY) * uy);
  const outerX = rootX + ux * outer, outerY = rootY + uy * outer;
  const pad = (layer.width + layer.spread) * Math.max(lobe.head, lobe.tail);
  const x0 = Math.max(0, Math.floor(Math.min(outerX, tipX) - Math.abs(nx) * pad));
  const y0 = Math.max(0, Math.floor(Math.min(outerY, tipY) - Math.abs(ny) * pad));
  const x1 = Math.min(width, Math.ceil(Math.max(outerX, tipX) + Math.abs(nx) * pad));
  const y1 = Math.min(height, Math.ceil(Math.max(outerY, tipY) + Math.abs(ny) * pad));
  const power = lobe.strength * 255;
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = y * width + x0; x < x1; x++, i++) {
      if (!centerFade[i]) continue;
      const offX = x + 0.5 - rootX, offY = y + 0.5 - rootY;
      const t = Math.max(0, (offX * ux + offY * uy) / length);
      if (t >= 1) continue;
      const along = offX * nx + offY * ny;
      const spread = (layer.width + layer.spread * smooth(t)) * (along < 0 ? lobe.tail : lobe.head);
      const edge = Math.abs(along) / spread;
      if (edge >= 1) continue;
      const alpha = Math.round(layer.falloff(t) * smooth(1 - edge) * centerFade[i] * power);
      layer.mask[i] = Math.max(layer.mask[i], alpha);
    }
  }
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
  const centerFade = new Float32Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const fy = Math.min(y + 0.5, height - y - 0.5);
    for (let x = 0; x < width; x++, i++) {
      const distance = Math.min(x + 0.5, width - x - 0.5, fy) / short;
      centerFade[i] = 1 - smooth(clamp((distance - 0.39) / 0.08, 0, 1));
    }
  }
  const layers = style.effects.map(effect => {
    const value = Number.parseInt((effect["highlight-color"] ?? style.color).slice(1), 16);
    const channel = shift => ((value >>> shift) & 255) * 0.62 + 255 * 0.38;
    const track = createPivotTrack(width, height, geometry, short * (effect.depth ?? style.depth) / 100);
    return {
      effect, rgb:[channel(16), channel(8), channel(0)], track,
      width:track.perimeter * effect.width / 200, spread:track.perimeter * 0.012,
      falloff:glowFalloff(1, style.brightness * 0.0092), mask:new Uint8Array(width * height)
    };
  });

  return (seconds, still = false) => {
    for (const layer of layers) {
      layer.mask.fill(0);
      for (const lobe of motionLobes(layer.effect, seconds, still)) {
        paintLobe(layer, lobe, width, height, centerFade);
      }
    }
    const data = frame.data;
    if (layers.length === 1) {
      const { rgb, mask } = layers[0];
      for (let pixel = 0, index = 0; pixel < mask.length; pixel++, index += 4) {
        data[index] = rgb[0];
        data[index + 1] = rgb[1];
        data[index + 2] = rgb[2];
        data[index + 3] = mask[pixel];
      }
    } else {
      for (let pixel = 0, index = 0; pixel < centerFade.length; pixel++, index += 4) {
        let r = 0, g = 0, b = 0, weight = 0, clear = 1;
        for (const { rgb, mask } of layers) {
          const alpha = mask[pixel] / 255;
          if (!alpha) continue;
          r += rgb[0] * alpha;
          g += rgb[1] * alpha;
          b += rgb[2] * alpha;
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
