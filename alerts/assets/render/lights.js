const STROKE = 2.6;
const DEPTH = 3;
const STEPS = 1024;

// Sample both sides of the short white core and long colored tails once.
// Entry STEPS is transparent, including the gaps between two lights.
function makeFade(edge) {
  const rgba = new Uint8ClampedArray((STEPS + 1) * 4);
  for (let i = 0; i < STEPS; i++) {
    const x = i / STEPS;
    const fade = (1 - x) ** 2 * (1 + 2 * x);
    const hot = Math.exp(-155 * x * x);
    for (let channel = 0; channel < 3; channel++) {
      rgba[i * 4 + channel] = edge[channel] * (1 - hot) + 255 * hot;
    }
    rgba[i * 4 + 3] = 255 * (0.82 * fade * fade + 0.18 * hot);
  }
  return { rgba, pixels: new Uint32Array(rgba.buffer) };
}

// The two straight runs and the two bends in a half lap share a distance
// coordinate. Only the thin strips and corner arcs ever need a pixel buffer.
function makeCorner(context, radius) {
  const side = radius * 2;
  const r = Math.max(0, radius - STROKE / 2);
  const samples = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = radius - (x + 0.5) / 2;
      const dy = radius - (y + 0.5) / 2;
      const distance = Math.abs(Math.hypot(dx, dy) - r);
      const alpha = Math.min(1, 0.5 + (STROKE / 2 - distance) * 2);
      if (alpha > 0) {
        samples.push({ index: y * side + x, distance: r * Math.atan2(dx, dy), alpha });
      }
    }
  }
  const image = side ? context.createImageData(side, side) : null;
  const pixels = image && new Uint32Array(image.data.buffer);
  return { radius, samples, length: Math.PI * r / 2, image, pixels };
}

function resize(canvas, width, height) {
  if (canvas.width !== width) {
    canvas.width = width;
  }
  if (canvas.height !== height) {
    canvas.height = height;
  }
}

export function createLights(rim) {
  const corners = Array.from(rim.querySelectorAll(".bend"));
  const strips = Array.from(rim.querySelectorAll(".strip"));
  let count, radius, fade, corner, line, pixels;
  let center, lap, factor;
  let bends, sides;
  const empty = new Set();

  function release() {
    if (line) {
      for (const canvas of [...corners, ...strips]) {
        resize(canvas, 1, 1);
      }
    }
    empty.clear();
    count = 0;
    line = pixels = fade = corner = undefined;
  }

  function prepare(style, edge, extent) {
    count = Number(style.rim);
    rim.hidden = !count;
    if (!count) {
      release();
      return;
    }
    sides ??= strips.map(canvas => canvas.getContext("2d"));
    bends ??= corners.map(canvas => canvas.getContext("2d"));
    radius = style.radius;
    fade = makeFade(edge);
    // Clip the unused end in CSS as the card changes size. The backing
    // stores stay fixed for the entire animation, even during expansion.
    const length = Math.ceil(extent) * 2;
    if (line?.width !== length) {
      line = sides[0].createImageData(length, DEPTH);
      pixels = new Uint32Array(line.data.buffer);
      for (const canvas of strips) {
        resize(canvas, length, DEPTH);
        canvas.style.width = length / 2 + "px";
      }
    }
  }

  function distanceToLight(position) {
    const delta = position - center;
    return Math.abs(delta - lap * Math.round(delta / lap));
  }

  function colorAt(position) {
    return Math.min(STEPS, Math.round(distanceToLight(position) * factor));
  }

  // Opposite edges have identical pixels when two lights are enabled.
  // Clear a dark part once, then leave it alone until a tail reaches it.
  function paint(contexts, index, image, width, blank) {
    for (let i = index; i < 4; i += 4 / count) {
      const context = contexts[i];
      if (blank) {
        if (!empty.has(context)) {
          context.clearRect(0, 0, image.width, image.height);
          empty.add(context);
        }
      } else {
        empty.delete(context);
        context.putImageData(image, 0, 0, 0, 0, width, image.height);
      }
    }
  }

  function drawCorner(index, start, sign) {
    if (!corner.image) {
      return;
    }
    const { image, pixels, samples } = corner;
    if (distanceToLight(start + sign * corner.length / 2) >= STEPS / factor + corner.length / 2) {
      paint(bends, index, image, image.width, true);
      return;
    }
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      const color = colorAt(start + sign * sample.distance);
      pixels[sample.index] = fade.pixels[color];
      image.data[4 * sample.index + 3] *= sample.alpha;
    }
    paint(bends, index, image, image.width, false);
  }

  function drawStrip(index, start, size) {
    const end = Math.ceil(size * 2);
    if (!end) {
      return;
    }
    if (distanceToLight(start + size / 2) >= STEPS / factor + size / 2) {
      paint(sides, index, line, end, true);
      return;
    }
    const stride = line.width;
    for (let x = 0; x < end; x++) {
      const color = colorAt(start + (x + 0.5) / 2);
      const pixel = fade.pixels[color];
      pixels[x] = pixels[stride + x] = pixels[2 * stride + x] = pixel;
      line.data[4 * (2 * stride + x) + 3] = fade.rgba[4 * color + 3] * (STROKE - 2);
    }
    paint(sides, index, line, end, false);
  }

  function draw(ms, width, height) {
    if (!count) {
      return;
    }
    const r = Math.min(radius, Math.floor(Math.min(width, height) / 2));
    if (corner?.radius !== r) {
      rim.style.setProperty("--bend", r + "px");
      corner = makeCorner(bends[0], r);
      for (const canvas of corners) {
        resize(canvas, 2 * r || 1, 2 * r || 1);
      }
    }
    const horizontal = width - 2 * r;
    const vertical = height - 2 * r;
    const half = horizontal + vertical + 2 * corner.length;
    lap = 2 * half / count;
    center = (0.085 + ms / 5900) * 2 * half;
    factor = 2 * STEPS / width;
    for (let i = 0; i < 4 / count; i += 2) {
      const start = i === 0 ? 0 : half;
      drawCorner(i, start, -1);
      drawStrip(i, start, horizontal);
      drawCorner(i + 1, start + horizontal, 1);
      drawStrip(i + 1, start + horizontal + corner.length, vertical);
    }
  }

  return { prepare, draw, release };
}
