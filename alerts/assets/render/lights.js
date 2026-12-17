const SCALE = 2;
const STROKE = 2.6;

// Store the coverage and distance around a single quarter circle. The radius
// stays fixed while the straight sides resize between alert stages.
function cornerSamples(radius) {
  const side = radius * SCALE;
  const samples = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = radius - (x + 0.5) / SCALE;
      const dy = radius - (y + 0.5) / SCALE;
      const r = Math.max(0, radius - STROKE / 2);
      const distance = Math.abs(Math.hypot(dx, dy) - r);
      const alpha = Math.min(1, 0.5 + (STROKE / 2 - distance) * SCALE);
      if (alpha > 0) {
        samples.push([x, y, r * Math.atan2(dx, dy), 255 * alpha]);
      }
    }
  }
  return samples;
}

function makeBand(context, radius, samples) {
  const { width, height } = context.canvas;
  const image = context.createImageData(width, height);
  const quarter = Math.PI * Math.max(0, radius - STROKE / 2) / 2;
  const horizontal = width / SCALE - 2 * radius;
  const vertical = height / SCALE - 2 * radius;
  const half = horizontal + vertical + 2 * quarter;
  const perimeter = 2 * half;
  const side = radius * SCALE;
  const depth = Math.ceil(STROKE * SCALE);
  const size = 2 * depth * (width + height - 4 * side) + 4 * samples.length;
  const indices = new Uint32Array(size);
  const lengths = new Float32Array(size);
  const coverage = new Float32Array(size);
  let index = 0;

  function pixel(x, y, distance, alpha) {
    indices[index] = 4 * (y * width + x);
    lengths[index] = distance;
    coverage[index++] = alpha;
  }

  for (const [x, y, distance, alpha] of samples) {
    pixel(x, y, perimeter - distance, alpha);
    pixel(width - 1 - x, y, horizontal + distance, alpha);
    pixel(width - 1 - x, height - 1 - y, half - distance, alpha);
    pixel(x, height - 1 - y, half + horizontal + distance, alpha);
  }
  for (let d = 0; d < depth; d++) {
    const alpha = 255 * Math.min(1, STROKE * SCALE - d);
    for (let x = side; x < width - side; x++) {
      const distance = (x + 0.5 - side) / SCALE;
      pixel(x, d, distance, alpha);
      pixel(x, height - 1 - d, half + horizontal - distance, alpha);
    }
    for (let y = side; y < height - side; y++) {
      const distance = (y + 0.5 - side) / SCALE;
      pixel(width - 1 - d, y, horizontal + quarter + distance, alpha);
      pixel(d, y, perimeter - quarter - distance, alpha);
    }
  }
  return { image, indices, lengths, coverage, perimeter };
}

// A single, continuous falloff with a short white core and long colored tails.
function makeFade(edge) {
  const table = new Float32Array(4096 * 4);
  for (let i = 0; i < 4096; i++) {
    const x = i / 4096;
    const fade = (1 - x) ** 2 * (1 + 2 * x);
    const hot = Math.exp(-155 * x * x);
    for (let channel = 0; channel < 3; channel++) {
      table[4 * i + channel] = edge[channel] * (1 - hot) + 255 * hot;
    }
    table[4 * i + 3] = 0.82 * fade * fade + 0.18 * hot;
  }
  return table;
}

export function createLights(canvas) {
  const context = canvas.getContext("2d");
  let radius, selectedRadius, samples, band, fade, count;

  function prepare(style, edge) {
    count = Number(style.rim);
    canvas.hidden = count === 0;
    if (count > 0) {
      fade = makeFade(edge);
      selectedRadius = style.radius;
    }
  }

  function draw(ms, width, height) {
    if (!count) {
      return;
    }
    // Match CSS radius clamping on very short or narrow cards.
    const nextRadius = Math.min(selectedRadius, Math.floor(Math.min(width, height) / 2));
    if (nextRadius !== radius) {
      radius = nextRadius;
      samples = cornerSamples(radius);
      band = null;
    }
    const w = Math.round(width * SCALE);
    const h = Math.round(height * SCALE);
    if (!band || canvas.width !== w || canvas.height !== h) {
      if (canvas.width !== w) {
        canvas.width = w;
      }
      if (canvas.height !== h) {
        canvas.height = h;
      }
      band = makeBand(context, radius, samples);
    }

    const { image, indices, lengths, coverage, perimeter } = band;
    const pixels = image.data;
    const lap = perimeter / count;
    const center = (0.085 + ms / 5900) * perimeter;
    const factor = 8192 / width;
    for (let i = 0; i < indices.length; i++) {
      const dst = indices[i];
      const delta = lengths[i] - center;
      const distance = Math.abs(delta - lap * Math.round(delta / lap)) * factor;
      if (distance >= 4096) {
        pixels[dst + 3] = 0;
        continue;
      }
      const j = Math.floor(distance) * 4;
      pixels[dst] = fade[j];
      pixels[dst + 1] = fade[j + 1];
      pixels[dst + 2] = fade[j + 2];
      pixels[dst + 3] = coverage[i] * fade[j + 3];
    }
    context.putImageData(image, 0, 0);
  }
  return { prepare, draw };
}
