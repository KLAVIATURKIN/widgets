import { smooth, wrap } from "./phase.js";

export function wave(effect, travel, still, start) {
  const phase = still ? 0.15 : travel;
  if (phase >= 0.5) return [];
  const strength = smooth(Math.min(1, (0.5 - phase) / 0.19));
  return [1, -1].map(direction => ({ position:wrap(start + direction * phase), direction, strength }));
}
