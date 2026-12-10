import { glowFalloff, glowGeometry } from "./glow-field.js";

const QUARTER_TURN = Math.PI / 2;
export const PHASES = 384;
const CELL = 4;
const mix = (a, b, t) => a + (b - a) * t;

function smoothInset(short, geometry) {
  const half = short * 0.5;
  const reference = geometry.center - geometry.radius;
  const ratio = geometry.radius / (half - reference);
  const ceiling = 0.72;
  const rise = reference * (ceiling / ratio - 1);
  const radiusAt = inset => ceiling * inset / (inset + rise) * (half - inset);
  return (fx, fy) => {
    const min = Math.min(fx, fy);
    if (min + radiusAt(min) <= Math.max(fx, fy)) return min;
    // Invert nested rounded arcs instead of switching nearest sides deep
    // inside the corner. Every level has a continuous normal falloff.
    let low = 0, high = min;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) * 0.5, radius = radiusAt(mid), center = mid + radius;
      const x = Math.max(0, center - fx), y = Math.max(0, center - fy);
      if (x * x + y * y > radius * radius) high = mid;
      else low = mid;
    }
    return (low + high) * 0.5;
  };
}

function contour(w, h, geometry) {
  const reach = Math.min(w, h) * 0.35;
  const scale = Math.min(1, reach / (geometry.center * 1.18));
  const center = geometry.center * scale, radius = geometry.radius * scale;
  const inset = center - radius;
  const straight = w / 2 - center, arc = radius * QUARTER_TURN;
  const quarter = straight + arc + h / 2 - center;
  return {
    length:4 * quarter,
    pointAt(phase) {
      const turn = phase * 4, quadrant = Math.floor(turn), part = turn - quadrant;
      const distance = (quadrant % 2 ? 1 - part : part) * quarter;
      let x, y;
      if (distance <= straight) {
        x = w / 2 + distance;
        y = inset;
      } else if (distance < straight + arc) {
        const angle = (distance - straight) / radius;
        x = w - center + radius * Math.sin(angle);
        y = center - radius * Math.cos(angle);
      } else {
        x = w - inset;
        y = center + distance - straight - arc;
      }
      return { x:quadrant >= 2 ? w - x : x, y:quadrant === 1 || quadrant === 2 ? h - y : y };
    }
  };
}

function transport(w, h, geometry, inset, maxReach) {
  const rows = Math.ceil(h / CELL) + 1, cols = Math.ceil(w / CELL) + 1, count = rows * cols;
  const track = contour(w, h, geometry);
  const nodes = Array.from({ length:PHASES }, (_, i) => track.pointAt(i / PHASES));
  const minimum = Math.max(track.length / PHASES * 1.1, geometry.radius * 0.25, 2);
  const offsets = new Uint32Array(count + 1), distances = new Float32Array(PHASES);
  const indices = [], weights = [];
  const cutoff = Math.exp(-8);
  for (let y = 0, index = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, index++) {
      offsets[index] = weights.length;
      const px = x * CELL, py = y * CELL;
      const fx = Math.max(0, Math.min(px, w - px)), fy = Math.max(0, Math.min(py, h - py));
      const u = inset(fx, fy);
      if (u > maxReach + CELL * 2) continue;
      const sigma = minimum + u * 0.64, inverse = 1 / (2 * sigma * sigma);
      let nearest = Infinity;
      for (let j = 0; j < PHASES; j++) {
        const node = nodes[j];
        const distance = (px - node.x) ** 2 + (py - node.y) ** 2;
        distances[j] = distance;
        nearest = Math.min(nearest, distance);
      }
      // Smoothly share the contour signal over nearby samples. Normalization
      // keeps the corner from losing brightness just because the path bends.
      const start = indices.length;
      let total = 0;
      for (let j = 0; j < PHASES; j++) {
        const distance = (distances[j] - nearest) * inverse;
        if (distance >= 8) continue;
        const weight = Math.exp(-distance) - cutoff;
        indices.push(j);
        weights.push(weight);
        total += weight;
      }
      for (let j = start; j < indices.length; j++) weights[j] /= total;
    }
  }
  offsets[count] = weights.length;
  const taps = new Uint16Array(indices), coefficients = new Float32Array(weights);
  return {
    cols, count,
    apply(signal, grid) {
      for (let i = 0; i < count; i++) {
        let value = 0;
        for (let j = offsets[i], end = offsets[i + 1]; j < end; j++) {
          value += coefficients[j] * signal[taps[j]];
        }
        grid[i] = value;
      }
    }
  };
}

export function createLiquidField(width, height, baseDepth, withFlow = true) {
  const short = Math.min(width, height);
  const geometry = glowGeometry(width, height, baseDepth), inset = smoothInset(short, geometry);
  const reach = short * baseDepth / 100;
  const flow = withFlow ? transport(width, height, geometry, inset, short * 0.35) : null;
  const falloff = glowFalloff(1, 1);
  const depth = new Float32Array(width * height), baseline = new Float32Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const fy = Math.min(y + 0.5, height - y - 0.5);
    for (let x = 0; x < width; x++, i++) {
      const fx = Math.min(x + 0.5, width - x - 0.5);
      const baseInset = geometry.insetAt(fx, fy);
      depth[i] = withFlow ? inset(fx, fy) : baseInset;
      baseline[i] = falloff(baseInset / reach);
    }
  }
  if (!withFlow) return { depth, baseline };
  const xMix = new Float32Array(width), yMix = new Float32Array(height);
  for (let x = 0; x < width; x++) xMix[x] = ((x + 0.5) / CELL) % 1;
  for (let y = 0; y < height; y++) yMix[y] = ((y + 0.5) / CELL) % 1;
  return {
    depth, baseline, flow,
    cell(x, y) { return Math.floor((y + 0.5) / CELL) * flow.cols + Math.floor((x + 0.5) / CELL); },
    sample(grid, cell, x, y) {
      const a = mix(grid[cell], grid[cell + 1], xMix[x]);
      const b = mix(grid[cell + flow.cols], grid[cell + flow.cols + 1], xMix[x]);
      return mix(a, b, yMix[y]);
    }
  };
}
