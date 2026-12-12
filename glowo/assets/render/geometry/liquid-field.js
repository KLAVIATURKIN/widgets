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

function transport(w, h, geometry, inset, needed) {
  const maxReach = Math.min(w, h) * 0.35;
  const rows = Math.ceil(h / CELL) + 1, cols = Math.ceil(w / CELL) + 1, count = rows * cols;
  const track = contour(w, h, geometry);
  const nodes = Array.from({ length:PHASES }, (_, i) => track.pointAt(i / PHASES));
  const xDistance = new Float64Array(cols * PHASES), yDistance = new Float64Array(rows * PHASES);
  for (let x = 0; x < cols; x++) {
    for (let j = 0; j < PHASES; j++) xDistance[x * PHASES + j] = (x * CELL - nodes[j].x) ** 2;
  }
  for (let y = 0; y < rows; y++) {
    for (let j = 0; j < PHASES; j++) yDistance[y * PHASES + j] = (y * CELL - nodes[j].y) ** 2;
  }
  const minimum = Math.max(track.length / PHASES * 1.1, geometry.radius * 0.25, 2);
  const offsets = new Uint32Array(count + 1), distances = new Float32Array(PHASES);
  const rowTaps = new Uint16Array(PHASES), rowWeights = new Float64Array(PHASES);
  let taps = new Uint16Array(count * 32), coefficients = new Float32Array(taps.length);
  let used = 0;
  const cutoff = Math.exp(-8);
  for (let y = 0, index = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, index++) {
      offsets[index] = used;
      if (needed && !needed[index]) continue;
      const px = x * CELL, py = y * CELL;
      const fx = Math.max(0, Math.min(px, w - px)), fy = Math.max(0, Math.min(py, h - py));
      const u = inset(fx, fy);
      if (u > maxReach + CELL * 2) continue;
      const sigma = minimum + u * 0.64, inverse = 1 / (2 * sigma * sigma);
      let nearest = Infinity;
      const xOffset = x * PHASES, yOffset = y * PHASES;
      for (let j = 0; j < PHASES; j++) {
        const distance = xDistance[xOffset + j] + yDistance[yOffset + j];
        distances[j] = distance;
        nearest = Math.min(nearest, distance);
      }
      // Smoothly share the contour signal over nearby samples. Normalization
      // keeps the corner from losing brightness just because the path bends.
      let hits = 0, total = 0;
      for (let j = 0; j < PHASES; j++) {
        const distance = (distances[j] - nearest) * inverse;
        if (distance >= 8) continue;
        const weight = Math.exp(-distance) - cutoff;
        rowTaps[hits] = j;
        rowWeights[hits++] = weight;
        total += weight;
      }
      if (used + hits > taps.length) {
        const size = Math.max(used + hits, 2 * taps.length);
        const nextTaps = new Uint16Array(size), nextWeights = new Float32Array(size);
        nextTaps.set(taps);
        nextWeights.set(coefficients);
        taps = nextTaps;
        coefficients = nextWeights;
      }
      taps.set(rowTaps.subarray(0, hits), used);
      for (let j = 0; j < hits; j++) coefficients[used++] = rowWeights[j] / total;
    }
  }
  offsets[count] = used;
  return { cols, count, offsets, taps:taps.slice(0, used), coefficients:coefficients.slice(0, used) };
}

function bindTransport({ cols, count, offsets, taps, coefficients }) {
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
    },
    applyMany(layers) {
      // Keep the original four-way batch hot; process the remaining signals independently.
      const [a, b, c, d] = layers;
      const sa = a.signal, sb = b.signal, sc = c.signal, sd = d?.signal;
      for (let i = 0; i < count; i++) {
        let sumA = 0, sumB = 0, sumC = 0, sumD = 0;
        for (let j = offsets[i], end = offsets[i + 1]; j < end; j++) {
          const tap = taps[j], weight = coefficients[j];
          sumA += weight * sa[tap];
          sumB += weight * sb[tap];
          sumC += weight * sc[tap];
          if (sd) sumD += weight * sd[tap];
        }
        a.grid[i] = sumA;
        b.grid[i] = sumB;
        c.grid[i] = sumC;
        if (d) d.grid[i] = sumD;
      }
      for (let lane = 4; lane < layers.length; lane++) {
        const { signal, grid } = layers[lane];
        this.apply(signal, grid);
      }
    }
  };
}

export function createLiquidData(width, height, baseDepth, withFlow = true, peakDepth) {
  const short = Math.min(width, height);
  const geometry = glowGeometry(width, height, baseDepth), inset = smoothInset(short, geometry);
  const reach = short * baseDepth / 100;
  const falloff = glowFalloff(1, 1);
  const depth = new Float32Array(width * height), baseline = new Float32Array(width * height);
  for (let y = 0; y < Math.ceil(height / 2); y++) {
    const top = y * width, bottom = (height - 1 - y) * width;
    for (let x = 0; x < Math.ceil(width / 2); x++) {
      const fx = x + 0.5, fy = y + 0.5, opposite = width - 1 - x;
      const baseInset = geometry.insetAt(fx, fy);
      depth[top + x] = depth[top + opposite] = depth[bottom + x] = depth[bottom + opposite] =
        withFlow ? inset(fx, fy) : baseInset;
      baseline[top + x] = baseline[top + opposite] = baseline[bottom + x] = baseline[bottom + opposite] =
        falloff(baseInset / reach);
    }
  }
  let needed;
  if (withFlow && peakDepth != null) {
    // Match the compositing cutoff, but keep all four interpolation neighbours
    // of each visible pixel. Cells outside this footprint are never sampled.
    const cols = Math.ceil(width / CELL) + 1;
    const rows = Math.ceil(height / CELL) + 1;
    const peak = short * peakDepth / 100;
    needed = new Uint8Array(cols * rows);
    for (let y = 0, i = 0; y < height; y++) {
      const row = Math.floor(y / CELL) * cols;
      for (let x = 0; x < width; x++, i++) {
        if (depth[i] > peak && !baseline[i]) continue;
        const cell = row + Math.floor(x / CELL);
        needed[cell] = needed[cell + 1] = needed[cell + cols] = needed[cell + cols + 1] = 1;
      }
    }
  }
  const flow = withFlow ? transport(width, height, geometry, inset, needed) : null;
  const rimScale = Math.max(1, reach * 0.62);
  const rimTint = withFlow ? Float64Array.from(depth, inset => 0.31 + 0.14 * falloff(inset / rimScale)) : null;
  return { width, height, depth, baseline, flow, rimTint };
}

export function bindLiquidField({ width, height, depth, baseline, flow:transport, rimTint }) {
  if (!transport) return { depth, baseline };
  const flow = bindTransport(transport);
  const xMix = new Float32Array(width), yMix = new Float32Array(height);
  for (let x = 0; x < width; x++) xMix[x] = ((x + 0.5) / CELL) % 1;
  for (let y = 0; y < height; y++) yMix[y] = ((y + 0.5) / CELL) % 1;
  return {
    depth, baseline, flow, rimTint, transportData:transport,
    cell(x, y) { return Math.floor((y + 0.5) / CELL) * flow.cols + Math.floor((x + 0.5) / CELL); },
    row(grid, line, y) {
      const row = Math.floor(y / CELL) * flow.cols, f = yMix[y];
      for (let x = 0; x < flow.cols; x++) line[x] = mix(grid[row + x], grid[row + x + flow.cols], f);
    },
    sampleRow(line, x) {
      const col = Math.floor(x / CELL);
      return mix(line[col], line[col + 1], xMix[x]);
    },
    sample(grid, cell, x, y) {
      const a = mix(grid[cell], grid[cell + 1], xMix[x]);
      const b = mix(grid[cell + flow.cols], grid[cell + flow.cols + 1], xMix[x]);
      return mix(a, b, yMix[y]);
    }
  };
}

export function createLiquidField(width, height, baseDepth, withFlow = true, peakDepth) {
  return bindLiquidField(createLiquidData(width, height, baseDepth, withFlow, peakDepth));
}
