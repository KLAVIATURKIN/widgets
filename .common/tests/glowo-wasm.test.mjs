import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createMotionRenderer } from "../../glowo/assets/render/motion.js";

const binary = await readFile(new URL("../../glowo/assets/render/wasm/glow-kernel.wasm", import.meta.url));
const kernel = new WebAssembly.Module(binary);
const base = { color:"#58b6f2", brightness:80, depth:15, "entrance-origin":"top",
  "entrance-wave-width":30, "entrance-wave-brightness":10 };
const effects = [
  { type:"drift", width:22, speed:0.14, count:3, "highlight-color":"#ffaa64" },
  { type:"wave", width:22, depth:10, speed:0.15, "highlight-color":"#ffda78" },
  { type:"sweep", width:22, depth:30, speed:0.06, "highlight-color":"#5f8ee8" },
  { type:"sweep", width:22, depth:30, speed:0.09, direction:"counterclockwise", "highlight-color":"#9a85da" }
];

function canvas(width, height) {
  const mock = {
    dataset:{},
    getBoundingClientRect:() => ({ width, height }),
    getContext:() => ({
      createImageData:(w,h) => ({ data:new Uint8ClampedArray(w*h*4) }),
      putImageData(frame) { mock.data = frame.data; }
    })
  };
  return mock;
}

test("the WebAssembly kernel has no runtime imports", () => {
  assert.deepEqual(WebAssembly.Module.imports(kernel), []);
  assert.ok(WebAssembly.Module.exports(kernel).some(e => e.name === "render"));
});

test("CPU WebAssembly matches visible JS pixels across frame shapes and layer counts", () => {
  for (const [width, height] of [[160,90], [129,97], [93,163]]) {
    for (const count of [1,2,4]) {
      const canvases = [canvas(width,height), canvas(width,height)];
      const style = { ...base, effects:effects.slice(0,count) };
      const options = { starts:[0.518,0.21,0.66,0.91], waveDuration:0.22/0.26 };
      const drawJS = createMotionRenderer(canvases[0], style, { ...options, executable:false });
      const drawWasm = createMotionRenderer(canvases[1], style, { ...options, executable:kernel });
      for (const t of [0.2,0.8,0.85,1.3,2.4,3.8,7.1,9.7]) {
        drawJS(t);
        drawWasm(t);
        assert.equal(canvases[1].dataset.renderer, t < options.waveDuration ? "js" : "wasm");
        const [js, wasm] = canvases.map(c => c.data);
        for (let i = 0; i < js.length; i += 4) {
          assert.equal(wasm[i+3], js[i+3]);
          if (js[i+3]) for (let c = 0; c < 3; c++) assert.equal(wasm[i+c], js[i+c]);
        }
      }
    }
  }
});

test("an unavailable WebAssembly instance falls back to the original JS drawing path", () => {
  const c = canvas(160,90);
  const draw = createMotionRenderer(c, { ...base, effects }, { executable:{} });
  assert.equal(draw(1), true);
  assert.equal(c.dataset.renderer, "js");
  assert.ok(c.data.some((value, i) => i % 4 === 3 && value > 0));
});
