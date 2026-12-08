const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = value => value * value * (3 - 2 * value);

export function glowAlpha(x, y, width, height, depth, brightness) {
  const short = Math.min(width, height);
  const reach = short * depth / 100;
  const radius = short * 0.046;
  // A single distance to a rounded rectangle blends corners and sides without overlaps.
  const dx = Math.abs(x - width / 2) - (width / 2 - radius);
  const dy = Math.abs(y - height / 2) - (height / 2 - radius);
  const signed = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
  // Soften the join between side gradients deeper inside the frame.
  const blend = reach * 0.8;
  const join = Math.max(0, blend - Math.abs(dx - dy));
  const inside = Math.max(0, -signed);
  const relief = (join * join / (4 * blend)) * smooth(clamp((inside - radius * 0.3) / radius, 0, 1));
  const inward = smooth(clamp(1 - (inside - relief) / reach, 0, 1));
  const corner = smooth(clamp(1 - Math.max(signed, 0) / (radius * 0.4), 0, 1));
  return inward * corner * brightness / 100;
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
