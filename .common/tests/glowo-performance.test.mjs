import test from "node:test";
import assert from "node:assert/strict";
import { createLiquidData, createLiquidField } from "../../glowo/liquid-field.js";
import { createMotionPrep, motionRaster } from "../../glowo/motion-prep.js";
import { createMotionRenderer } from "../../glowo/glow-motion.js";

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
      const { id, width, height, depth } = this.request;
      this.onmessage({ data:{ id, data:createLiquidData(width, height, depth) } });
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
