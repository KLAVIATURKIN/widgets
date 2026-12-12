import { TAU, wrap } from "./phase.js";

export function drift(effect, travel, still, start) {
  const phase = still ? 0.12 : travel;
  return Array.from({ length:effect.count }, (_, i) => {
    const rate = 1 + 0.12 * Math.sin(i * 2.4);
    const shimmer = 0.74 + 0.26 * Math.cos(TAU * phase + i * 2.1);
    const position = wrap(start + i / effect.count + phase * rate + 0.02 * Math.sin(TAU * phase + i));
    return { position, direction:1, strength:shimmer * 0.85 };
  });
}
