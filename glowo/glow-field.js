const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = value => value * value * (3 - 2 * value);

function glowField(width, height, depth, brightness) {
  const short = Math.min(width, height);
  const reach = short * depth / 100;
  const strength = brightness / 100;
  if (reach <= 0 || strength <= 0) return () => 0;

  // Measure every part of the falloff normal to the same rounded contour.
  // Offset it inward so the brightest part reaches all four frame corners.
  const contourInset = reach * 0.55;
  const radius = reach * 0.48;
  const center = contourInset + radius;

  return (x, y) => {
    const dx = Math.min(x, width - x);
    const dy = Math.min(y, height - y);
    const qx = center - dx, qy = center - dy;
    const distance = Math.min(Math.max(qx, qy), 0)
      + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
    const inset = Math.max(0, contourInset - distance);

    if (inset >= reach) return 0;
    const core = smooth(clamp(1 - inset / (reach * 0.52), 0, 1));
    const bloom = smooth(clamp(1 - inset / reach, 0, 1));
    return (0.32 * core + 0.68 * bloom) * strength;
  };
}

export function glowAlpha(x, y, width, height, depth, brightness) {
  return glowField(width, height, depth, brightness)(x, y);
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
  const alphaAt = glowField(columns, rows, depth, brightness);
  const rgb = Number.parseInt(color.slice(1), 16);
  for (let y = 0, p = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++, p += 4) {
      const alpha = alphaAt(x + 0.5, y + 0.5);
      if (!alpha) continue;
      frame.data[p] = rgb >> 16;
      frame.data[p + 1] = (rgb >> 8) & 255;
      frame.data[p + 2] = rgb & 255;
      frame.data[p + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(frame, 0, 0);
}
