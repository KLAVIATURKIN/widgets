import test from "node:test";
import assert from "node:assert/strict";
import { paintGlow } from "../../glowo/glow-field.js";
import { motionLobes, createMotionRenderer } from "../../glowo/glow-motion.js";
import { createLiquidField, PHASES } from "../../glowo/liquid-field.js";

const sweep = { type:"sweep", direction:"clockwise", start:0, speed:0.25, width:26, depth:35 };
const base = { color:"#49a7e8", depth:10, brightness:62 };

function fakeCanvas(width = 160, height = 90) {
  return {
    getBoundingClientRect:() => ({ width, height }),
    getContext() {
      return {
        createImageData:(w, h) => ({ data:new Uint8ClampedArray(w * h * 4) }),
        putImageData:frame => { this.data = frame.data; }
      };
    },
    pixel(x,y) { return [...this.data.slice((y*this.width+x)*4,(y*this.width+x)*4+4)]; }
  };
}

test("sweep crosses the top seam continuously and respects direction and start", () => {
  const phase = (effect, seconds, still) => motionLobes(effect, seconds, still)[0].position;
  assert.equal(phase(sweep, 1), 0.25);
  assert.equal(phase({ ...sweep, direction:"counterclockwise" }, 1), 0.75);
  assert.equal(phase({ ...sweep, start:180 }, 1), 0.75);
  assert.ok(phase({ ...sweep, start:359 }, 0.02) < 0.01);
  assert.deepEqual(motionLobes(sweep, 4), []);
  assert.equal(phase(sweep, 0, true), phase(sweep, 10, true));
});

test("waves split in two and fade when they meet; drift has the selected count", () => {
  const wave = { ...sweep, type:"wave" };
  assert.deepEqual(motionLobes(wave, 0.5).map(lobe => lobe.position), [0.125, 0.875]);
  assert.ok(motionLobes(wave, 1.96)[0].strength < 0.02);
  assert.deepEqual(motionLobes(wave, 2), []);
  const drift = { ...sweep, type:"drift", width:12, count:3 };
  assert.equal(motionLobes(drift, 0).length, 3);
  assert.notDeepEqual(motionLobes(drift, 0), motionLobes(drift, 0.2));
});

test("a uniform contour signal stays uniform through all four corners", () => {
  for (const [width, height] of [[160,90], [90,160]]) {
    const field = createLiquidField(width, height, 10);
    const grid = new Float32Array(field.flow.count);
    field.flow.apply(new Float32Array(PHASES).fill(1), grid);
    for (const y of [10,height-11]) {
      for (const x of [10,width-11]) {
        assert.ok(Math.abs(field.sample(grid, field.cell(x,y), x,y) - 1) < 1e-6);
      }
    }
  }
});

test("a swell never dims the base halo, and returns to the original after one pass", () => {
  const old = fakeCanvas(), canvas = fakeCanvas();
  paintGlow(old, base);
  assert.equal(createMotionRenderer(canvas, { ...base, effects:[] }), undefined);
  const draw = createMotionRenderer(canvas, { ...base, effects:[sweep] });
  let pushes = 0;
  for (let t = 0; t < 4; t += 0.15) {
    draw(t);
    for (let i = 3; i < canvas.data.length; i += 4) {
      assert.ok(canvas.data[i] >= old.data[i] - 1, "An effect must not cut a dark gap into the halo");
      if (canvas.data[i] > old.data[i] + 5) pushes++;
    }
    assert.equal(canvas.pixel(80,45)[3], 0);
  }
  assert.ok(pushes > 300);
  draw(4);
  for (let i = 3; i < canvas.data.length; i += 4) {
    assert.equal(canvas.data[i], old.data[i]);
    if (canvas.data[i]) assert.deepEqual(canvas.data.slice(i-3,i), old.data.slice(i-3,i));
  }
});

test("the moving color blends with the base and with another effect", () => {
  function frame(colors) {
    const canvas = fakeCanvas();
    const effects = colors.map(color => ({ ...sweep, "highlight-color":color }));
    createMotionRenderer(canvas, { ...base, effects })(0);
    return canvas;
  }
  const inherited = frame([null]), red = frame(["#ff0000"]), both = frame(["#ff0000","#20ff20"]);
  const a = inherited.pixel(80,1), b = red.pixel(80,1), c = both.pixel(80,1);
  assert.ok(b[0] > a[0] && b[2] < a[2], "Red must visibly tint the blue halo");
  assert.ok(c[1] > b[1] && c[0] < b[0], "Coincident effects must mix their colors");
  assert.deepEqual(both.pixel(80,89), inherited.pixel(80,89), "The distant edge keeps its base hue");
});

test("the swell moves progressively around a corner in both directions", () => {
  const canvas = fakeCanvas(512,288);
  for (const direction of ["clockwise","counterclockwise"]) {
    const forward = direction === "clockwise";
    const draw = createMotionRenderer(canvas, {
      ...base, effects:[{ ...sweep, direction, start:forward ? 0 : 180 }]
    });
    const first = [Infinity, Infinity, Infinity];
    const probes = [[507,240],[507,283],[447,283]];
    for (let i = 0; i < 80; i++) {
      const t = i / 40;
      draw(t);
      probes.forEach(([x,y], p) => {
        if (canvas.pixel(x,y)[3] > 170 && first[p] === Infinity) first[p] = t;
      });
    }
    const order = forward ? first : first.toReversed();
    assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2] && Number.isFinite(order[2]), order.join(', '));
  }
});

test("static preview freezes the swell and its tint", () => {
  const canvas = fakeCanvas();
  const draw = createMotionRenderer(canvas, { ...base, effects:[{ ...sweep, "highlight-color":"#ff6633" }] });
  draw(0, true);
  const first = canvas.data.slice();
  draw(12, true);
  assert.deepEqual(canvas.data, first);
});
