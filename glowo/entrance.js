const ORIGINS = new Map([
  ["center", [0.5, 0.5]], ["top", [0.5, 0]], ["right", [1, 0.5]],
  ["bottom", [0.5, 1]], ["left", [0, 0.5]], ["top-left", [0, 0]],
  ["top-right", [1, 0]], ["bottom-right", [1, 1]], ["bottom-left", [0, 1]]
]);

const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => value * value * (3 - 2 * value);

export function entranceTiming(duration, speed = 1) {
  const release = Math.min(440, duration * 0.35);
  const attack = Math.min(Math.min(220, duration * 0.25) / speed, duration * 0.9 - release);
  return { attack, release };
}

export function createWaveGeometry(width, height, origin, depth) {
  const [u, v] = ORIGINS.get(origin) ?? ORIGINS.get("center");
  const dx = Math.sign(u - 0.5), dy = Math.sign(v - 0.5);
  const offset = 100 / (Math.hypot(dx, dy) || 1);
  const x = u * width + dx * offset, y = v * height + dy * offset;
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const halfWidth = Math.max(2, Math.min(width, height) * depth / 100 * 0.66);
  return {
    x, y, width, height, halfWidth,
    radius:progress => (reach + 2 * halfWidth) * clamp(progress) - halfWidth
  };
}

export function waveDimmingMask(geometry, progress) {
  if (progress >= 1) return "";
  if (progress <= 0) return "linear-gradient(transparent, transparent)";
  const { x, y, halfWidth } = geometry;
  const radius = geometry.radius(progress);
  const stops = [0, 0.25, 0.5, 0.75, 1].map(t =>
    `rgb(0 0 0 / ${1 - smooth(t)}) ${radius + (2 * t - 1) * halfWidth}px`
  );
  return `radial-gradient(circle at ${x}px ${y}px, ${stops.join(", ")})`;
}

export function createWaveEntrance(width, height, geometry, strength, widthPercent) {
  const { x, y, halfWidth } = geometry;
  const ringHalfWidth = Math.max(1, Math.min(geometry.width, geometry.height) * widthPercent / 200);
  const scaleX = geometry.width / width, scaleY = geometry.height / height;
  const distance = new Float32Array(width * height), dx = new Float64Array(width);
  for (let col = 0; col < width; col++) dx[col] = ((col + 0.5) * scaleX - x) ** 2;
  for (let row = 0, i = 0; row < height; row++) {
    const dy = ((row + 0.5) * scaleY - y) ** 2;
    for (let col = 0; col < width; col++, i++) distance[i] = Math.sqrt(dx[col] + dy);
  }
  return progress => {
    const radius = geometry.radius(progress);
    const ringStrength = strength * smooth(clamp(progress * 7)) * smooth(clamp((1 - progress) * 8));
    return {
      reveal(i) {
        return smooth(clamp((radius + halfWidth - distance[i]) / (2 * halfWidth)));
      },
      crest(i) {
        const profile = 1 - smooth(clamp(Math.abs(radius - distance[i]) / ringHalfWidth));
        return ringStrength * profile;
      }
    };
  };
}
