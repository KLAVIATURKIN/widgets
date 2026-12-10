import { createWaveEntrance, createWaveGeometry } from "./entrance.js";
import { glowFalloff } from "./glow-field.js";
import { createLiquidField, PHASES } from "./liquid-field.js";

const TAU = Math.PI * 2;
const INHERITED_TINT = [232, 253, 255];
const fieldCache = new WeakMap();
const wrap = phase => phase - Math.floor(phase);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const smooth = v => v * v * (3 - 2 * v);
const mix = (a, b, t) => a + (b - a) * t;
const rgb = hex => [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));

export function randomizeMotionStarts(effects, random = Math.random) {
  return effects.map(() => random());
}

export function motionLobes(effect, seconds, still = false, start = 0) {
  const travel = seconds * effect.speed;
  if (effect.type === "sweep") {
    const direction = effect.direction === "counterclockwise" ? -1 : 1;
    const phase = still ? 0.16 : travel;
    if (phase >= 1) return [];
    return [{
      position:wrap(start + direction * phase), direction,
      strength:smooth(Math.min(1, (1 - phase) / 0.2))
    }];
  }
  if (effect.type === "wave") {
    const phase = still ? 0.15 : travel;
    if (phase >= 0.5) return [];
    const strength = smooth(Math.min(1, (0.5 - phase) / 0.19));
    return [1, -1].map(direction => ({ position:wrap(start + direction * phase), direction, strength }));
  }
  if (effect.type === "drift") {
    const phase = still ? 0.12 : travel;
    return Array.from({ length:effect.count }, (_, i) => {
      const rate = 1 + 0.12 * Math.sin(i * 2.4);
      const shimmer = 0.74 + 0.26 * Math.cos(TAU * phase + i * 2.1);
      const position = wrap(start + i / effect.count + phase * rate + 0.02 * Math.sin(TAU * phase + i));
      return { position, direction:1, strength:shimmer * 0.85 };
    });
  }
  return [];
}

function fillSwell(signal, lobes, width, time) {
  const swell = width / 200 * (0.98 + 0.10 * Math.sin(TAU * (time * 0.27 + 0.15)));
  const ripple = time * 0.49;
  for (let i = 0; i < PHASES; i++) {
    let unlit = 1;
    for (const lobe of lobes) {
      const p = wrap((i / PHASES - lobe.position) * lobe.direction + 0.5) - 0.5;
      const broad = Math.exp(-0.5 * (p / (swell * (p < 0 ? 0.94 : 0.64))) ** 2);
      const crest = Math.exp(-0.5 * ((p - 0.008) / (swell * 0.29)) ** 2);
      const undulation = 0.82 + 0.18 * Math.cos(TAU * (p / (swell * 0.95) - ripple));
      unlit *= 1 - clamp((0.69 * broad * undulation + 0.25 * crest) * lobe.strength, 0, 1);
    }
    signal[i] = 1 - unlit;
  }
}

export function createMotionRenderer(canvas, style, { starts = [], waveDuration = 0, waveGeometry } = {}) {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height || (!style.effects.length && !waveDuration) || style.brightness <= 0) return;
  const scale = Math.min(1, 512 / Math.max(box.width, box.height), 288 / Math.min(box.width, box.height));
  const width = canvas.width = Math.max(1, Math.round(box.width * scale));
  const height = canvas.height = Math.max(1, Math.round(box.height * scale));
  const context = canvas.getContext("2d", { alpha:true });
  if (!context) return;

  const withFlow = style.effects.length > 0;
  const key = width + "x" + height + ":" + style.depth + ":" + withFlow;
  const cached = fieldCache.get(canvas);
  const field = cached?.key === key ? cached.field : createLiquidField(width, height, style.depth, withFlow);
  fieldCache.set(canvas, { key, field });
  const { depth, baseline, flow } = field;

  const frame = context.createImageData(width, height), data = frame.data;
  const short = Math.min(width, height), baseReach = short * style.depth / 100;
  const peakReach = Math.max(baseReach, ...style.effects.map(effect => short * (effect.depth ?? style.depth) / 100));
  const extraReach = peakReach - baseReach;
  const baseStrength = style.brightness / 100, baseColor = rgb(style.color);
  const falloff = glowFalloff(1, 1);
  const waveEntrance = waveDuration && createWaveEntrance(width, height,
    waveGeometry ?? createWaveGeometry(box.width, box.height, style["entrance-origin"], style.depth),
    baseStrength * style["entrance-wave-brightness"] / 100, style["entrance-wave-width"]);
  const layers = style.effects.map((effect, index) => {
    const custom = Boolean(effect["highlight-color"] && effect["highlight-color"] !== style.color);
    const reach = short * (effect.depth ?? style.depth) / 100;
    return {
      effect, start:starts[index], custom, tint:custom ? rgb(effect["highlight-color"]).map(channel => mix(channel, 255, 0.24)) : INHERITED_TINT,
      reach:extraReach ? Math.max(0, reach - baseReach) / extraReach : 0,
      shallow:reach < baseReach ? reach : 0,
      signal:new Float32Array(PHASES), grid:new Float32Array(flow.count)
    };
  });

  function paintBase() {
    for (let i = 0, p = 0; i < depth.length; i++, p += 4) {
      data[p] = baseColor[0];
      data[p + 1] = baseColor[1];
      data[p + 2] = baseColor[2];
      data[p + 3] = Math.round(255 * baseline[i] * baseStrength);
    }
    context.putImageData(frame, 0, 0);
  }

  return (seconds, still = false) => {
    const time = still ? 0 : seconds;
    const active = layers.filter(layer => {
      const lobes = motionLobes(layer.effect, time, still, layer.start);
      if (!lobes.length) return false;
      fillSwell(layer.signal, lobes, layer.effect.width, time);
      flow.apply(layer.signal, layer.grid);
      return true;
    });
    const entrance = waveEntrance && !still && time < waveDuration ? waveEntrance(time / waveDuration) : null;
    if (!active.length && !entrance) { paintBase(); return; }

    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const inset = depth[i], p = i * 4;
        if (!entrance && inset > peakReach && !baseline[i]) {
          data[p + 3] = 0;
          continue;
        }
        const cell = active.length ? field.cell(x, y) : 0;
        let unlit = 1, unstretched = 1, weight = 0, customWeight = 0, r = 0, g = 0, b = 0;
        for (const layer of active) {
          let energy = clamp(field.sample(layer.grid, cell, x, y), 0, 1);
          if (layer.shallow) {
            // A shallow effect tints only the outer glow, without shrinking
            // the wider base that remains visible behind it.
            energy *= 1 - smooth(clamp((inset / layer.shallow - 0.58) / 0.42, 0, 1));
          }
          if (!energy) continue;
          unlit *= 1 - energy;
          unstretched *= 1 - layer.reach * Math.pow(energy, 0.82);
          weight += energy;
          if (layer.custom) customWeight += energy;
          r += energy * layer.tint[0];
          g += energy * layer.tint[1];
          b += energy * layer.tint[2];
        }

        // All effects reshape and tint one halo. Its base opacity is a floor,
        // so their overlap and the inward corner blend cannot cut dark gaps.
        const wave = 1 - unlit, base = baseline[i] * baseStrength;
        const expanded = baseReach + extraReach * (1 - unstretched);
        const strength = baseStrength + (1 - baseStrength) * wave * 0.83;
        const radial = falloff(inset / expanded) * strength;
        let halo = mix(base, Math.max(base, radial), smooth(clamp(wave * 5, 0, 1)));
        let crest = 0;
        if (entrance) {
          halo *= entrance.reveal(i);
          crest = entrance.crest(i) * (1 - halo);
        }
        const alpha = halo + crest;
        data[p + 3] = Math.round(255 * alpha);
        const tint = weight ? wave * (0.31 + 0.14 * falloff(inset / Math.max(1, baseReach * 0.62)) + 0.24 * customWeight / weight) : 0;
        // The crest contributes to the same pixel as the halo, without a second
        // overlay or a hard edge where their colors meet.
        const blendedTint = crest ? tint * halo / alpha : tint;
        data[p] = blendedTint ? mix(baseColor[0], r / weight, blendedTint) : baseColor[0];
        data[p + 1] = blendedTint ? mix(baseColor[1], g / weight, blendedTint) : baseColor[1];
        data[p + 2] = blendedTint ? mix(baseColor[2], b / weight, blendedTint) : baseColor[2];
      }
    }
    context.putImageData(frame, 0, 0);
  };
}
