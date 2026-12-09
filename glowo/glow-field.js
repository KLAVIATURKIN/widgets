const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = value => value * value * (3 - 2 * value);

export function glowAlpha(x, y, width, height, depth, brightness) {
  const short = Math.min(width, height);
  const reach = short * depth / 100;
  const dx = Math.min(x, width - x);
  const dy = Math.min(y, height - y);
  const edge = Math.min(dx, dy);

  // The side gradients merge into a rounded inner contour instead of clipping the outer corner.
  const overlap = smooth(clamp(1 - Math.abs(dx - dy) / reach, 0, 1));
  const cornerWeight = smooth(clamp(1 - edge / (short * 0.42), 0, 1));
  const inward = edge * (1 - 0.32 * overlap * cornerWeight);
  const core = smooth(clamp(1 - inward / (reach * 0.52), 0, 1));
  const bloom = smooth(clamp(1 - inward / reach, 0, 1));
  // Round the corner with a gentle falloff, but keep the pixel at the tip lit.
  const tip = smooth(clamp(1 - Math.hypot(dx, dy) / (short * 0.046), 0, 1));
  return (0.32 * core + 0.68 * bloom) * (1 - 0.16 * tip) * brightness / 100;
}

export function paintGlow(canvas, { color, depth, brightness }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = Math.min(1, 960 / Math.max(width, height), 480 / Math.min(width, height));
  const columns = Math.max(1, Math.round(width * scale)), rows = Math.max(1, Math.round(height * scale));
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { alpha:true });
  if (!ctx) return;
  const frame = ctx.createImageData(columns, rows);
  const rgb = Number.parseInt(color.slice(1), 16);
  for (let y = 0, p = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++, p += 4) {
      const alpha = glowAlpha(x + 0.5, y + 0.5, columns, rows, depth, brightness);
      if (!alpha) continue;
      frame.data[p] = rgb >> 16;
      frame.data[p + 1] = (rgb >> 8) & 255;
      frame.data[p + 2] = rgb & 255;
      frame.data[p + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(frame, 0, 0);
}
