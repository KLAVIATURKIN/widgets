const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = value => value * value * (3 - 2 * value);

export function glowGeometry(width, height, depth) {
  const reach = Math.min(width, height) * depth / 100;
  // Offset the same rounded contour inward to cover the four frame corners.
  const contourInset = reach * 0.55, radius = reach * 0.48;
  const center = contourInset + radius;
  function insetAt(x, y) {
    const qx = center - x, qy = center - y;
    const distance = Math.min(Math.max(qx, qy), 0)
      + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
    return Math.max(0, contourInset - distance);
  }
  return { center, radius, insetAt };
}

export function glowFalloff(reach, strength) {
  if (reach <= 0 || strength <= 0) return () => 0;
  return inset => {
    if (inset >= reach) return 0;
    const core = smooth(clamp(1 - inset / (reach * 0.52), 0, 1));
    const bloom = smooth(clamp(1 - inset / reach, 0, 1));
    return (0.32 * core + 0.68 * bloom) * strength;
  };
}

function glowField(width, height, depth, brightness) {
  const falloff = glowFalloff(Math.min(width, height) * depth / 100, brightness / 100);
  const { insetAt } = glowGeometry(width, height, depth);
  return (x, y) => falloff(insetAt(Math.min(x, width - x), Math.min(y, height - y)));
}

export function glowAlpha(x, y, width, height, depth, brightness) {
  return glowField(width, height, depth, brightness)(x, y);
}

export function paintGlow(canvas, { color, depth, brightness }, { width, height } = canvas.getBoundingClientRect()) {
  if (!width || !height) return;
  const scale = Math.min(1, 960 / Math.max(width, height), 480 / Math.min(width, height));
  const columns = Math.max(1, Math.round(width * scale)), rows = Math.max(1, Math.round(height * scale));
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { alpha:true });
  if (!ctx) return;
  const frame = ctx.createImageData(columns, rows);
  const alphaAt = glowField(columns, rows, depth, brightness);
  const rgb = Number.parseInt(color.slice(1), 16);
  // The field is symmetric, including the center pixel of odd-sized frames.
  const pixels = new Uint32Array(frame.data.buffer, frame.data.byteOffset, columns * rows);
  const rgba = new Uint32Array(1), channels = new Uint8Array(rgba.buffer);
  channels[0] = rgb >> 16;
  channels[1] = (rgb >> 8) & 255;
  channels[2] = rgb & 255;
  for (let y = 0; y < Math.ceil(rows / 2); y++) {
    const top = y * columns, bottom = (rows - 1 - y) * columns;
    for (let x = 0; x < Math.ceil(columns / 2); x++) {
      const alpha = alphaAt(x + 0.5, y + 0.5);
      if (!alpha) continue;
      channels[3] = Math.round(alpha * 255);
      pixels[top + x] = pixels[top + columns - 1 - x] =
        pixels[bottom + x] = pixels[bottom + columns - 1 - x] = rgba[0];
    }
  }
  ctx.putImageData(frame, 0, 0);
}
