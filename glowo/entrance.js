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

export function createWaveEntrance(width, height, origin, baseReach, strength) {
  const [u, v] = ORIGINS.get(origin) ?? ORIGINS.get("center");
  const x = u * width, y = v * height;
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const halfWidth = Math.max(1.5, baseReach * 0.42);
  const distance = new Float32Array(width * height);
  for (let row = 0, i = 0; row < height; row++) {
    for (let col = 0; col < width; col++, i++) distance[i] = Math.hypot(col + 0.5 - x, row + 0.5 - y);
  }
  return progress => {
    const radius = (reach + 2 * halfWidth) * progress - halfWidth;
    const ringStrength = strength * 0.45 * smooth(clamp(progress * 7));
    return {
      reveal(i) {
        return smooth(clamp((radius + halfWidth - distance[i]) / (2 * halfWidth)));
      },
      crest(i) {
        const profile = 1 - smooth(clamp(Math.abs(radius - distance[i]) / halfWidth));
        return ringStrength * profile * profile;
      }
    };
  };
}
