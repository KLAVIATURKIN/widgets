import { smooth, wrap } from "./phase.js";

export function sweep(effect, travel, still, start) {
  const direction = effect.direction === "counterclockwise" ? -1 : 1;
  const phase = still ? 0.16 : travel;
  if (phase >= 1) return [];
  return [{
    position:wrap(start + direction * phase), direction,
    strength:smooth(Math.min(1, (1 - phase) / 0.2))
  }];
}
