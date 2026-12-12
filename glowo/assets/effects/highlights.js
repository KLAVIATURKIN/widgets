import { drift } from "./drift.js";
import { sweep } from "./sweep.js";
import { wave } from "./wave.js";
import { TAU, wrap } from "./phase.js";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function randomizeMotionStarts(effects, random = Math.random) {
  return effects.map(() => random());
}

export function motionLobes(effect, seconds, still = false, start = 0) {
  const travel = seconds * effect.speed;
  switch (effect.type) {
    case "drift":
      return drift(effect, travel, still, start);
    case "wave":
      return wave(effect, travel, still, start);
    case "sweep":
      return sweep(effect, travel, still, start);
    default:
      return [];
  }
}

export function fillSwell(signal, lobes, width, time) {
  const swell = width / 200 * (0.98 + 0.10 * Math.sin(TAU * (time * 0.27 + 0.15)));
  const ripple = time * 0.49;
  for (let i = 0; i < signal.length; i++) {
    let unlit = 1;
    for (const lobe of lobes) {
      const p = wrap((i / signal.length - lobe.position) * lobe.direction + 0.5) - 0.5;
      const broad = Math.exp(-0.5 * (p / (swell * (p < 0 ? 0.94 : 0.64))) ** 2);
      const crest = Math.exp(-0.5 * ((p - 0.008) / (swell * 0.29)) ** 2);
      const undulation = 0.82 + 0.18 * Math.cos(TAU * (p / (swell * 0.95) - ripple));
      unlit *= 1 - clamp((0.69 * broad * undulation + 0.25 * crest) * lobe.strength, 0, 1);
    }
    signal[i] = 1 - unlit;
  }
}
