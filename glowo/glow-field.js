const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smooth = value => value * value * (3 - 2 * value);

function glowField(width, height, depth, brightness) {
  const short = Math.min(width, height);
  const reach = short * depth / 100;
  const strength = brightness / 100;
  if (reach <= 0 || strength <= 0) return () => 0;

  // Each opacity contour is an inset rounded rectangle. Its radius grows
  // with the inset, so contours meet the full screen edge without a cutout.
  const radiusRatio = Math.min(1.6, short * 0.46 / reach - 1);
  const centerRatio = 1 + radiusRatio;
  const centerSquared = centerRatio * centerRatio;
  const radiusSquared = radiusRatio * radiusRatio;
  const arcDivisor = 2 * centerSquared - radiusSquared;

  return (x, y) => {
    const dx = Math.min(x, width - x);
    const dy = Math.min(y, height - y);
    let inset = Math.min(dx, dy);

    if (Math.max(dx, dy) < centerRatio * inset) {
      // Solve (dx - center)^2 + (dy - center)^2 = radius^2 for the
      // inset on the quarter arc. At tangency this matches the straight edge.
      const discriminant = radiusSquared * (dx * dx + dy * dy) - centerSquared * (dx - dy) ** 2;
      inset = (centerRatio * (dx + dy) + Math.sqrt(Math.max(0, discriminant))) / arcDivisor;
    }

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
