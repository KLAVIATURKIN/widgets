import { PHASES } from "../geometry/liquid-field.js";

let module;
let load;
let powerTables;
const SEGMENTS = 2048;
const painters = new WeakMap();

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

// Upload the likely event's geometry during startup, not on its first frame.
export function warmGlowWasm(prepared, layerCount) {
  if (prepared) {
    getKernel(prepared.field, prepared.width, prepared.height, layerCount, module);
  }
}

export function createWasmPainter(field, width, height, scene, frame, layerCount, executable = module) {
  const draw = getKernel(field, width, height, layerCount, executable);
  if (draw) return (active, wave) => draw(scene, frame, active, wave);
}

function getKernel(field, width, height, layerCount, executable) {
  if (!executable || !field.transportData) return;
  try {
    // A prepared field is immutable and shared across alerts. Only the scene
    // and effect signals change; keep the large geometry buffers in WASM.
    let cached = painters.get(field);
    // Geometry can match across profiles with different numbers of effects.
    if (cached?.executable !== executable || cached.capacity < layerCount) {
      cached = createKernel(field, width, height, layerCount, executable);
      painters.set(field, cached);
    }
    return cached.draw;
  } catch {
    return undefined;
  }
}

function createKernel(field, width, height, layerCount, executable) {
  const { memory, __heap_base, render, renderWave, layerStride } = new WebAssembly.Instance(executable).exports;
  // A stale four-lane binary cannot describe its layout. Fall back before allocating buffers.
  if (typeof renderWave !== "function" || typeof layerStride !== "function") {
    throw new Error("Incompatible glow kernel");
  }
  const capacity = layerStride(layerCount);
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
  const pixels = reserve(Uint8ClampedArray, width * height * 4);
  const distances = reserve(Float32Array, width * height);
  const depth = reserve(Float32Array, field.depth.length);
  const baseline = reserve(Float32Array, field.baseline.length);
  const rim = reserve(Float64Array, field.rimTint.length);
  const ends = reserve(Uint32Array, offsets.length);
  const indices = reserve(Uint16Array, taps.length);
  const weights = reserve(Float32Array, coefficients.length);
  const signals = reserve(Float64Array, PHASES * capacity);
  const grid = reserve(Float32Array, count * capacity);
  const row = reserve(Float64Array, cols * capacity);
  const layers = reserve(Float64Array, 6 * capacity);
  const style = reserve(Float64Array, 7);
  const easing = reserve(Float64Array, curve.length);
  const powers = reserve(Float64Array, scale.length);
  const config = reserve(Uint32Array, 18);
  const pages = Math.ceil((next - memory.buffer.byteLength) / 65536);
  if (pages > 0) memory.grow(pages);
  const view = ({ Type, at, length }) => new Type(memory.buffer, at, length);
  view(config).set([width, height, cols, count, ...[pixels, depth, baseline, rim, ends,
    indices, weights, signals, grid, row, layers, style, easing, powers].map(buffer => buffer.at)]);
  for (const [region, data] of [[depth, field.depth], [baseline, field.baseline], [rim, field.rimTint],
    [ends, offsets], [indices, taps], [weights, coefficients], [easing, curve], [powers, scale]]) {
    view(region).set(data);
  }
  const energy = view(signals), params = view(layers), rgba = view(pixels);
  const output = typeof ImageData === "function" ? new ImageData(rgba, width, height) : null;
  const sceneParams = view(style);
  const distanceMap = view(distances);
  let lastDistance;
  function draw(scene, frame, active, wave) {
    // Pack only active signals: Wave or Sweep can finish while other effects keep playing.
    const stride = layerStride(active.length);
    sceneParams.set(scene);
    for (let lane = 0; lane < active.length; lane++) {
      const { signal, reach, shallowReach, tint, custom } = active[lane];
      params.set([reach, shallowReach, ...tint, Number(custom)], lane * 6);
      for (let i = 0; i < signal.length; i++) energy[stride * i + lane] = signal[i];
    }
    if (wave) {
      if (lastDistance !== wave.distance) {
        distanceMap.set(wave.distance);
        lastDistance = wave.distance;
      }
      renderWave(config.at, active.length, distances.at, wave.radius, wave.halfWidth,
        wave.ringHalfWidth, wave.ringStrength);
    } else {
      render(config.at, active.length);
    }
    if (!output) frame.data.set(rgba);
    return output ?? frame;
  }

  return { executable, capacity, draw };
}
