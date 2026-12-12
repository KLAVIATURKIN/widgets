import { PHASES } from "../geometry/liquid-field.js";

let module;
let load;
let powerTables;
const LANES = 4;
const SEGMENTS = 2048;

export function loadGlowWasm() {
  if (typeof WebAssembly !== "object") return;
  return load ??= (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1200);
    try {
      const response = await fetch(new URL("./glow-kernel.wasm", import.meta.url), { signal:controller.signal });
      if (response.ok) module = await WebAssembly.compile(await response.arrayBuffer());
    } catch {
      // Old Browser Sources and servers without the asset retain the JS path.
    } finally {
      clearTimeout(timeout);
    }
  })();
}

function reachTables() {
  if (powerTables) return powerTables;
  const curve = new Float64Array(SEGMENTS * 4);
  for (let i = 0; i < SEGMENTS; i++) {
    const x0 = 1 + i / SEGMENTS, x1 = x0 + 1 / SEGMENTS;
    const p0 = x0 ** 0.82, p1 = x1 ** 0.82;
    const d0 = 0.82 * p0 / x0 / SEGMENTS, d1 = 0.82 * p1 / x1 / SEGMENTS;
    const delta = p1 - p0;
    curve.set([p0, d0, 3 * delta - 2 * d0 - d1, d0 + d1 - 2 * delta], 4 * i);
  }
  const scale = Float64Array.from({ length:1075 }, (_, i) => 2 ** (0.82 * (i - 1074)));
  return powerTables = { curve, scale };
}

export function createWasmPainter(field, width, height, scene, frame, executable = module) {
  if (!executable || !field.transportData) return;
  try {
    const { memory, __heap_base, render } = new WebAssembly.Instance(executable).exports;
    const { cols, count, offsets, taps, coefficients } = field.transportData;
    const { curve, scale } = reachTables();
    let next = Number(__heap_base.value);
    const reserve = (Type, length) => {
      const size = Type.BYTES_PER_ELEMENT;
      next = Math.ceil(next / size) * size;
      const at = next;
      next += length * size;
      return { Type, at, length };
    };
    const pixels = reserve(Uint8ClampedArray, frame.data.length);
    const depth = reserve(Float32Array, field.depth.length);
    const baseline = reserve(Float32Array, field.baseline.length);
    const rim = reserve(Float64Array, field.rimTint.length);
    const ends = reserve(Uint32Array, offsets.length);
    const indices = reserve(Uint16Array, taps.length);
    const weights = reserve(Float32Array, coefficients.length);
    const signals = reserve(Float64Array, PHASES * LANES);
    const grid = reserve(Float32Array, count * LANES);
    const row = reserve(Float64Array, cols * LANES);
    const layers = reserve(Float64Array, 6 * LANES);
    const style = reserve(Float64Array, scene.length);
    const easing = reserve(Float64Array, curve.length);
    const powers = reserve(Float64Array, scale.length);
    const config = reserve(Uint32Array, 18);
    const pages = Math.ceil((next - memory.buffer.byteLength) / 65536);
    if (pages > 0) memory.grow(pages);
    const view = ({ Type, at, length }) => new Type(memory.buffer, at, length);
    view(config).set([width, height, cols, count, ...[pixels, depth, baseline, rim, ends,
      indices, weights, signals, grid, row, layers, style, easing, powers].map(buffer => buffer.at)]);
    for (const [region, data] of [[depth, field.depth], [baseline, field.baseline], [rim, field.rimTint],
      [ends, offsets], [indices, taps], [weights, coefficients], [style, scene], [easing, curve], [powers, scale]]) {
      view(region).set(data);
    }
    const energy = view(signals), params = view(layers), rgba = view(pixels);
    const direct = typeof ImageData === "function";
    const output = direct ? new ImageData(rgba, width, height) : frame;
    return active => {
      for (let lane = 0; lane < active.length; lane++) {
        const { signal, reach, shallowReach, tint, custom } = active[lane];
        params.set([reach, shallowReach, ...tint, Number(custom)], lane * 6);
        for (let i = 0; i < signal.length; i++) energy[LANES * i + lane] = signal[i];
      }
      render(config.at, active.length);
      if (!direct) output.data.set(rgba);
      return output;
    };
  } catch {
    return undefined;
  }
}
