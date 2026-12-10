const QUARTER_TURN = Math.PI / 2;

export function createContour(width, height, { center, radius }) {
  const horizontal = width / 2 - center;
  const vertical = height / 2 - center;
  const arc = radius * QUARTER_TURN;
  const quarter = horizontal + arc + vertical;
  return {
    length:4 * quarter,
    pointAt(position) {
      const wrapped = 4 * (position - Math.floor(position));
      const quadrant = Math.floor(wrapped);
      const fraction = wrapped - quadrant;
      const distance = quarter * (quadrant % 2 ? 1 - fraction : fraction);
      let x, y;
      if (distance <= horizontal) {
        x = width / 2 + distance;
        y = center - radius;
      } else if (distance < horizontal + arc) {
        const angle = (distance - horizontal) / radius;
        x = width - center + radius * Math.sin(angle);
        y = center - radius * Math.cos(angle);
      } else {
        x = width - center + radius;
        y = center + distance - horizontal - arc;
      }
      return {
        x:quadrant >= 2 ? width - x : x,
        y:quadrant === 1 || quadrant === 2 ? height - y : y
      };
    }
  };
}

export const CONTOUR_SAMPLES = 384;
export const LIGHT_SPACING = 4;

export function createLightTransfer(width, height, geometry) {
  const contour = createContour(width, height, geometry);
  const samples = Array.from({ length:CONTOUR_SAMPLES }, (_, i) => contour.pointAt(i / CONTOUR_SAMPLES));
  const short = Math.min(width, height);
  const columns = Math.ceil(width / LIGHT_SPACING) + 1;
  const rows = Math.ceil(height / LIGHT_SPACING) + 1;
  const cells = columns * rows;
  const offsets = new Uint32Array(cells + 1);
  const distances = new Float32Array(samples.length);
  const indices = [], weights = [];
  const minSigma = Math.max(contour.length / samples.length, geometry.radius * 0.21, 2);

  for (let j = 0, index = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++, index++) {
      offsets[index] = indices.length;
      const x = i * LIGHT_SPACING, y = j * LIGHT_SPACING;
      const fx = Math.max(0, Math.min(x, width - x)), fy = Math.max(0, Math.min(y, height - y));
      if (Math.min(fx, fy) > short * 0.37 + LIGHT_SPACING) continue;

      // Spread the same contour light farther inward, without assigning a
      // pixel to any one edge. The softened minimum keeps the spread smooth
      // even where two sides are equally close.
      const softness = short * 0.13;
      const interior = Math.max(0, (fx + fy - Math.hypot(fx - fy, softness)) * 0.5);
      const sigma = minSigma + 0.7 * interior;
      const variance = 2 * sigma * sigma;
      let nearest = Infinity;
      for (let k = 0; k < samples.length; k++) {
        const sample = samples[k];
        const distance = (x - sample.x) ** 2 + (y - sample.y) ** 2;
        distances[k] = distance;
        nearest = Math.min(nearest, distance);
      }
      // Subtracting the nearest distance only rescales all weights equally.
      // Normalize so attenuation comes from the same falloff as the base glow.
      const cutoff = Math.exp(-7);
      let sum = 0;
      const start = indices.length;
      for (let k = 0; k < samples.length; k++) {
        const delta = (distances[k] - nearest) / variance;
        if (delta >= 7) continue;
        const weight = Math.exp(-delta) - cutoff;
        indices.push(k);
        weights.push(weight);
        sum += weight;
      }
      for (let k = start; k < weights.length; k++) weights[k] /= sum;
    }
  }
  offsets[cells] = indices.length;
  const taps = new Uint16Array(indices), coefficients = new Float32Array(weights);
  return {
    columns, cells,
    apply(emission, light) {
      for (let i = 0; i < cells; i++) {
        let total = 0;
        for (let j = offsets[i], end = offsets[i + 1]; j < end; j++) {
          total += emission[taps[j]] * coefficients[j];
        }
        light[i] = total;
      }
    }
  };
}
