import { bindLiquidField } from "./liquid-field.js";

const MAX_FIELDS = 2;

export function motionRaster(width, height) {
  const scale = Math.min(1, 512 / Math.max(width, height), 288 / Math.min(width, height));
  return { width:Math.max(1, Math.round(width * scale)), height:Math.max(1, Math.round(height * scale)) };
}

export function peakMotionDepth(style) {
  return Math.max(style.depth, ...style.effects.map(effect => effect.depth ?? style.depth));
}

export const motionKey = (width, height, depth, withFlow, peakDepth) =>
  width + "x" + height + ":" + depth + ":" + (withFlow ? peakDepth : "base");

export function createMotionPrep(WorkerClass = globalThis.Worker) {
  let worker, disabled = false, nextId = 0;
  let active;
  const fields = new Map();

  function finish(data) {
    worker?.terminate();
    worker = undefined;
    if (!active) return;
    const { key, resolve, timer } = active;
    clearTimeout(timer);
    active = undefined;
    let prepared;
    if (data) {
      prepared = { key, width:data.width, height:data.height, field:bindLiquidField(data) };
      fields.set(key, prepared);
      if (fields.size > MAX_FIELDS) fields.delete(fields.keys().next().value);
    }
    resolve(prepared);
  }

  function prepare(box, depth, peakDepth = 35) {
    if (disabled || !box.width || !box.height || typeof WorkerClass !== "function") return;
    const { width, height } = motionRaster(box.width, box.height);
    const key = motionKey(width, height, depth, true, peakDepth);
    if (fields.has(key)) {
      const prepared = fields.get(key);
      fields.delete(key);
      fields.set(key, prepared);
      return prepared;
    }
    if (active?.key === key) return active.promise;
    // The latest requested geometry wins; don't queue work for an event that
    // has already been replaced. Keep no background render loop.
    if (active) finish();
    try {
      if (!worker) {
        const currentWorker = worker = new WorkerClass(new URL("./motion-geometry-worker.js", import.meta.url), { type:"module" });
        currentWorker.onmessage = ({ data:{ id, data } }) => {
          if (active?.id === id) finish(data);
        };
        currentWorker.onerror = () => {
          if (worker !== currentWorker) return;
          disabled = true;
          finish();
        };
      }
      const id = ++nextId;
      let resolve;
      const promise = new Promise(done => { resolve = done; });
      const timer = setTimeout(() => { disabled = true; finish(); }, 1200);
      active = { key, id, resolve, promise, timer };
      worker.postMessage({ id, width, height, depth, peakDepth });
      return promise;
    } catch {
      disabled = true;
      finish();
    }
  }

  return { prepare, close() { finish(); fields.clear(); } };
}
