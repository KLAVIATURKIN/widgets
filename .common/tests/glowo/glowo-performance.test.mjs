import test from "node:test";
import assert from "node:assert/strict";
import { createLiquidData, createLiquidField, PHASES } from "../../../glowo/assets/render/geometry/liquid-field.js";
import { createMotionPrep, motionRaster } from "../../../glowo/assets/render/geometry/motion-prep.js";
import { createMotionRenderer } from "../../../glowo/assets/render/motion.js";

const box = { width:160, height:90 };

function testWorker() {
  const started = [];
  class WorkerMock {
    constructor(url, options) {
      this.url = url;
      this.options = options;
      started.push(this);
    }
    postMessage(data) { this.request = data; }
    terminate() { this.terminated = true; }
    reply() {
      const { id, width, height, depth, peakDepth } = this.request;
      this.onmessage({ data:{ id, data:createLiquidData(width, height, depth, true, peakDepth) } });
    }
  }
  return { WorkerMock, started };
}

test("worker requests are shared; prepared geometry matches the synchronous renderer", async () => {
  const { WorkerMock, started } = testWorker();
  const prep = createMotionPrep(WorkerMock);
  const pending = prep.prepare(box, 10);
  assert.equal(prep.prepare(box, 10), pending);
  const [worker] = started;
  assert.equal(worker.options.type, "module");
  assert.ok(worker.url.pathname.endsWith("/motion-geometry-worker.js"));
  worker.reply();
  const prepared = await pending;
  assert.equal(prep.prepare(box, 10), prepared);
  assert.equal(worker.terminated, true);
  assert.deepEqual(prepared.field.baseline, createLiquidField(box.width, box.height, 10).baseline);
  assert.deepEqual(motionRaster(3840, 2160), { width:512, height:288 });
  prep.close();
});

test("replaced or unavailable geometry jobs release their worker and fall back safely", async () => {
  const { WorkerMock, started } = testWorker();
  const prep = createMotionPrep(WorkerMock);
  const old = prep.prepare(box, 10);
  const next = prep.prepare(box, 11);
  assert.equal(await old, undefined);
  assert.equal(started[0].terminated, true);
  started[0].onerror();
  started[1].onerror();
  assert.equal(await next, undefined);
  assert.equal(started[1].terminated, true);
  assert.equal(prep.prepare(box, 12), undefined);
  prep.close();
});

test("a completed sweep writes the still halo once and requests no further pixel work", () => {
  let writes = 0;
  const canvas = {
    getBoundingClientRect:() => box,
    getContext:() => ({
      createImageData:(w,h) => ({ data:new Uint8ClampedArray(w*h*4) }),
      putImageData() { writes++; }
    })
  };
  const render = createMotionRenderer(canvas, { color:"#49a7e8", depth:10, brightness:62,
    effects:[{ type:"sweep", speed:1, width:12, depth:24 }]
  });
  assert.equal(render(0.5), true);
  assert.equal(render(1), false);
  assert.equal(render(1.5), false);
  assert.equal(writes, 2);
});

test("clipped transport preserves every interpolation sample used by visible glow", () => {
  for (const [width, height] of [[160,90], [129,97], [93,163]]) {
    for (const [baseDepth, peakDepth] of [[15,30], [10,10], [35,35]]) {
      const conservative = createLiquidData(width, height, baseDepth);
      const clipped = createLiquidData(width, height, baseDepth, true, peakDepth);
      assert.ok(clipped.flow.taps.length < conservative.flow.taps.length);
      const a = createLiquidField(width, height, baseDepth), b = createLiquidField(width, height, baseDepth, true, peakDepth);
      const signal = Float32Array.from({ length:PHASES }, (_, i) => (1 + Math.cos(i * 0.1)) / 2);
      const gridA = new Float32Array(a.flow.count), gridB = new Float32Array(b.flow.count);
      a.flow.apply(signal, gridA);
      b.flow.apply(signal, gridB);
      const peak = Math.min(width, height) * peakDepth / 100;
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
          if (a.depth[i] > peak && !a.baseline[i]) continue;
          const cell = a.cell(x, y);
          assert.equal(b.sample(gridB, cell, x, y), a.sample(gridA, cell, x, y));
        }
      }
    }
  }
});

test("geometry caching distinguishes layers with different reach at the same base depth", async () => {
  const { WorkerMock, started } = testWorker();
  const prep = createMotionPrep(WorkerMock);
  const shallow = prep.prepare(box, 15, 20);
  started[0].reply();
  const deep = prep.prepare(box, 15, 30);
  started[1].reply();
  assert.notEqual((await shallow).key, (await deep).key);
  assert.equal(prep.prepare(box, 15, 20), await shallow);
  assert.equal(prep.prepare(box, 15, 30), await deep);
  prep.close();
});
