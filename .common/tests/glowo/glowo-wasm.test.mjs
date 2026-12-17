import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPlayback } from "../../../glowo/assets/animation/playback.js";
import { createMotionRenderer } from "../../../glowo/assets/render/motion.js";

const binary = await readFile(new URL("../../../glowo/assets/render/wasm/glow-kernel.wasm", import.meta.url));
const kernel = new WebAssembly.Module(binary);
const base = { color:"#58b6f2", brightness:80, depth:15, "entrance-origin":"top",
  "entrance-wave-width":30, "entrance-wave-brightness":10 };
const schema = JSON.parse(
  await readFile(new URL("../../../glowo/settings/settings.json", import.meta.url), "utf8")
);
const limit = schema.eventProfiles.effectList.maxItems;
const effects = [
  { type:"drift", width:22, speed:0.14, count:3, "highlight-color":"#ffaa64" },
  { type:"wave", width:22, depth:10, speed:0.15, "highlight-color":"#ffda78" },
  { type:"sweep", width:22, depth:30, speed:0.06, "highlight-color":"#5f8ee8" },
  { type:"sweep", width:22, depth:30, speed:0.09, direction:"counterclockwise", "highlight-color":"#9a85da" },
  { type:"sweep", width:26, depth:29, speed:0.08, "highlight-color":"#ff22dd" }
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
  const exported = WebAssembly.Module.exports(kernel).map(e => e.name);
  assert.ok(exported.includes("render"));
  assert.ok(exported.includes("renderWave"));
  const { layerStride } = new WebAssembly.Instance(kernel).exports;
  assert.equal(effects.length, limit);
  assert.ok(layerStride(limit) >= limit);
});

test("CPU WebAssembly matches visible JS pixels across frame shapes and layer counts", () => {
  for (const [width, height] of [[160,90], [129,97], [93,163]]) {
    for (let count = 1; count <= limit; count++) {
      const canvases = [canvas(width,height), canvas(width,height)];
      const style = { ...base, effects:effects.slice(0,count) };
      const options = { starts:[0.518,0.21,0.66,0.91,0.04], waveDuration:0.22/0.26 };
      const drawJS = createMotionRenderer(canvases[0], style, { ...options, executable:false });
      const drawWasm = createMotionRenderer(canvases[1], style, { ...options, executable:kernel });
      for (const t of [0.001,0.2,0.45,0.8,options.waveDuration,0.85,1.3,2.4,3.8,7.1,9.7]) {
        drawJS(t);
        drawWasm(t);
        assert.equal(canvases[1].dataset.renderer, "wasm");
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

test("reusing geometry does not retain the last event's color, wave origin or direction", () => {
  const target = canvas(160, 90);
  const variants = [
    { ...base, effects },
    { ...base, color:"#ef4371", "entrance-origin":"bottom-left", effects:[effects[3]] }
  ];
  const playback = variants.map(style => {
    const reference = canvas(160, 90);
    const options = { starts:[0.1,0.3,0.5,0.7], waveDuration:0.9 };
    const optimized = createMotionRenderer(target, style, { ...options, executable:kernel });
    const fallback = createMotionRenderer(reference, style, { ...options, executable:false });
    return time => {
      optimized(time);
      fallback(time);
      assert.equal(target.dataset.renderer, "wasm");
      for (let i = 0; i < reference.data.length; i += 4) {
        assert.equal(target.data[i + 3], reference.data[i + 3]);
        if (reference.data[i + 3]) {
          for (let c = 0; c < 3; c++) assert.equal(target.data[i + c], reference.data[i + c]);
        }
      }
    };
  });
  for (const time of [0.24, 0.63, 1.2]) {
    playback[0](time);
    playback[1](time);
    playback[0](time);
  }
});

test("Wave without effects and Wave with an incompatible kernel still render in JS", () => {
  const oldModule = new WebAssembly.Module(Uint8Array.of(0,97,115,109,1,0,0,0));
  for (const [layers, executable] of [[[], kernel], [effects, oldModule]]) {
    const target = canvas(160, 90);
    const style = { ...base, effects:layers };
    const draw = createMotionRenderer(target, style, { waveDuration:0.9, executable });
    assert.equal(draw(0.4), true);
    assert.equal(target.dataset.renderer, "js");
    assert.ok(target.data.some((value, i) => i % 4 === 3 && value > 0));
    assert.equal(draw(1), layers.length > 0);
  }
});

test("Wave dimming restores the solid fill on both completion and interruption", () => {
  const original = globalThis.requestAnimationFrame;
  const cancel = globalThis.cancelAnimationFrame;
  let tick;
  globalThis.requestAnimationFrame = callback => { tick = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { tick = undefined; };
  try {
    const stage = { motion:canvas(160, 90), dimming:{ style:{} } };
    const playback = createPlayback(stage);
    const style = { ...base, "dimming-color":"#336699", duration:5, effects:[] };
    for (const interrupted of [false, true]) {
      playback.play(style, { width:160, height:90 }, { waveDuration:1, starts:[] });
      tick(performance.now() + 400);
      assert.equal(stage.dimming.style.backgroundColor, "transparent");
      assert.match(stage.dimming.style.backgroundImage, /rgb\(51 102 153 \/ 0.5\)/);
      if (interrupted) playback.stop();
      else tick(performance.now() + 1100);
      assert.equal(stage.dimming.style.backgroundImage, "");
      assert.equal(stage.dimming.style.backgroundColor, "#336699");
      assert.equal(stage.dimming.style.willChange, "");
      assert.equal(tick, undefined);
    }
  } finally {
    if (original) globalThis.requestAnimationFrame = original;
    else delete globalThis.requestAnimationFrame;
    if (cancel) globalThis.cancelAnimationFrame = cancel;
    else delete globalThis.cancelAnimationFrame;
  }
});

test("the last effect changes visible pixels on Wave and hold, even after reusing a smaller field", () => {
  for (const executable of [false, kernel]) {
    const target = canvas(160, 90);
    const options = { starts: [0.518, 0.21, 0.66, 0.91, 0.04], waveDuration: 0.9, executable };
    function draw(count, time) {
      const style = { ...base, effects: effects.slice(0, count) };
      const render = createMotionRenderer(target, style, options);
      render(time);
      assert.equal(target.dataset.renderer, executable ? "wasm" : "js");
      return target.data.slice();
    }
    for (const time of [0.54, 1.2]) {
      const before = draw(limit - 1, time);
      const after = draw(limit, time);
      assert.ok(after.some((v, i) => i % 4 === 3 && v !== before[i]));
      assert.deepEqual(draw(limit - 1, time), before);
    }
  }
});

test("editor time drives the Wave and dimming mask in both directions without a live frame loop", () => {
  const stage = { motion: canvas(160, 90), dimming: { style: {} } };
  const playback = createPlayback(stage);
  const style = { ...base, "dimming-color": "#336699", duration: 5, effects: [] };
  playback.play(style, { width: 160, height: 90 }, { waveDuration: 1, starts: [], preview: true, time: 400 });
  const first = stage.motion.data.slice();
  const mask = stage.dimming.style.backgroundImage;
  assert.match(mask, /radial-gradient/);
  playback.seek(2000);
  assert.equal(stage.motion.hidden, true);
  assert.equal(stage.dimming.style.backgroundImage, "");
  playback.seek(0);
  assert.equal(stage.motion.hidden, false);
  assert.equal(stage.motion.data.some(value => value > 0), false);
  playback.seek(400);
  assert.equal(stage.dimming.style.backgroundImage, mask);
  assert.ok(stage.motion.data.every((v, i) => v === first[i]));
});
