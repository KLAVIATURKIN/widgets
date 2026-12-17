import test from "node:test";
import assert from "node:assert/strict";
import { paintGlow } from "../../../glowo/assets/render/geometry/glow-field.js";
import { motionLobes, randomizeMotionStarts } from "../../../glowo/assets/effects/highlights.js";
import { createMotionRenderer } from "../../../glowo/assets/render/motion.js";
import { entranceTiming, entranceFrames, fadeOutFrames } from "../../../glowo/assets/animation/timeline.js";
import { createWaveEntrance, createWaveGeometry, waveDimmingMask } from "../../../glowo/assets/animation/wave.js";
import { createLiquidField, PHASES } from "../../../glowo/assets/render/geometry/liquid-field.js";

const sweep = { type:"sweep", direction:"clockwise", speed:0.25, width:26, depth:35 };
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

test("the animation timeline holds at full opacity and fades from the interrupted glow", () => {
  const duration = 3000;
  const { attack, release } = entranceTiming(duration, 1);
  assert.deepEqual([
    ...entranceFrames(0.42, attack, duration),
    ...fadeOutFrames(release, duration)
  ], [
    { opacity: 0.42, offset: 0, easing: "ease-out" },
    { opacity: 1, offset: 220 / duration },
    { opacity: 1, offset: 1 - 440 / duration, easing: "ease-in" },
    { opacity: 0, offset: 1 }
  ]);
});

test("sweep crosses the top seam continuously and respects direction and its sampled phase", () => {
  const phase = (effect, seconds, start) => motionLobes(effect, seconds, start)[0].position;
  assert.equal(phase(sweep, 1), 0.25);
  assert.equal(phase({ ...sweep, direction:"counterclockwise" }, 1), 0.75);
  assert.equal(phase(sweep, 1, 0.5), 0.75);
  assert.ok(phase(sweep, 0.02, 359 / 360) < 0.01);
  assert.deepEqual(motionLobes(sweep, 4), []);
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
      ...base, effects:[{ ...sweep, direction }]
    }, { starts:[forward ? 0 : 0.5] });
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

test("scrubbing back restores the same swell and tint", () => {
  const canvas = fakeCanvas();
  const draw = createMotionRenderer(canvas, { ...base, effects:[{ ...sweep, "highlight-color":"#ff6633" }] });
  draw(0.52);
  const first = canvas.data.slice();
  draw(12);
  assert.notDeepEqual(canvas.data, first);
  draw(0.52);
  // RGB bytes beneath fully transparent pixels are intentionally skipped by the painter.
  assert.ok(canvas.data.every((v, i) => v === first[i] || (i % 4 !== 3 && !first[i | 3])));
});

test("each activation samples a separate phase for Drift, Wave, and Sweep", () => {
  const effects = [{ ...sweep, type:"drift", count:3 }, { ...sweep, type:"wave" }, sweep];
  const samples = [0.125, 0.25, 0.5, 0.25, 0.5, 0.75];
  const a = randomizeMotionStarts(effects, () => samples.shift());
  const b = randomizeMotionStarts(effects, () => samples.shift());
  for (const [i, effect] of effects.entries()) {
    assert.equal(motionLobes(effect, 0, a[i])[0].position, a[i]);
    assert.equal(motionLobes(effect, 0, b[i])[0].position, b[i]);
    assert.ok(!Object.hasOwn(effect, "start"));
  }
});

test("entrance keeps the original default attack and safely scales speed", () => {
  assert.deepEqual(entranceTiming(3000), { attack:220, release:440 });
  assert.deepEqual(entranceTiming(500), { attack:125, release:175 });
  assert.equal(entranceTiming(3000, 0.5).attack, 440);
  assert.equal(entranceTiming(3000, 2).attack, 110);
  assert.ok(entranceTiming(500, 0.1).attack + 175 < 500);
});

test("the wave expands from each configured origin and leaves a fully revealed halo", () => {
  const width = 64, height = 48;
  const origins = [
    ["center",32,24], ["top",32,0], ["right",63,24], ["bottom",32,47], ["left",0,24],
    ["top-left",0,0], ["top-right",63,0], ["bottom-right",63,47], ["bottom-left",0,47]
  ];
  for (const [origin, x, y] of origins) {
    const geometry = createWaveGeometry(width, height, origin, 12);
    const wave = createWaveEntrance(width, height, geometry, 0.062, 22);
    const near = y * width + x;
    const far = (y >= height / 2 ? 0 : height - 1) * width + (x >= width / 2 ? 0 : width - 1);
    assert.equal(wave(0).reveal(near), 0);
    const halfway = ((Math.hypot(x + 0.5 - geometry.x, y + 0.5 - geometry.y) +
      Math.hypot(far % width + 0.5 - geometry.x, Math.floor(far / width) + 0.5 - geometry.y)) / 2 +
      geometry.halfWidth) / (geometry.radius(1) + geometry.halfWidth);
    assert.equal(wave(halfway).reveal(near), 1);
    assert.equal(wave(halfway).reveal(far), 0);
    assert.equal(wave(1).reveal(far), 1);
    assert.equal(wave(1).crest(far), 0);
  }
});

test("the softer ring merges with the halo and disappears without leaving a tint", () => {
  const old = fakeCanvas(), canvas = fakeCanvas();
  paintGlow(old, base);
  const draw = createMotionRenderer(canvas, {
    ...base, effects:[], "entrance-origin":"center", "entrance-wave-brightness":10, "entrance-wave-width":22
  }, { waveDuration:0.22 });
  draw(0);
  assert.equal(canvas.data.some((value, i) => i % 4 === 3 && value > 0), false);
  assert.equal(canvas.pixel(80,0)[3], 0);
  draw(0.078);
  assert.ok(canvas.pixel(111,45)[3] > 0);
  assert.ok(canvas.pixel(111,45)[3] < old.pixel(80,0)[3]);
  draw(0.22);
  for (let i = 3; i < canvas.data.length; i += 4) {
    assert.equal(canvas.data[i], old.data[i]);
    if (canvas.data[i]) assert.deepEqual(canvas.data.slice(i-3,i), old.data.slice(i-3,i));
  }
});

test("side and corner origins extend by 100 CSS pixels at any raster size", () => {
  const top = createWaveGeometry(1920, 1080, "top", 10);
  assert.deepEqual([top.x, top.y], [960, -100]);
  const corner = createWaveGeometry(1920, 1080, "bottom-right", 10);
  assert.ok(Math.abs(Math.hypot(corner.x - 1920, corner.y - 1080) - 100) < 1e-8);
  assert.equal(top.halfWidth, 108 * 0.66);
  const center = createWaveGeometry(1920, 1080, "center", 10);
  assert.deepEqual([center.x, center.y], [960, 540]);
});

test("dimming uses the same circle and clears the mask after the wave", () => {
  const geometry = createWaveGeometry(800, 450, "top", 10);
  const mask = waveDimmingMask(geometry, 0.5);
  assert.match(waveDimmingMask(geometry, 0), /^linear-gradient\(transparent/);
  assert.ok(mask.startsWith("radial-gradient(circle at 400px -100px, "));
  assert.ok(mask.includes(`rgb(0 0 0 / 0.5) ${geometry.radius(0.5)}px`));
  assert.ok(mask.endsWith(`rgb(0 0 0 / 0) ${geometry.radius(0.5) + geometry.halfWidth}px)`));
  assert.equal(waveDimmingMask(geometry, 1), "");
});

test("ring width and brightness affect only the crest, not the circular reveal", () => {
  const geometry = createWaveGeometry(200, 120, "top", 10);
  const narrow = createWaveEntrance(200, 120, geometry, 0.06, 8)(0.5);
  const wide = createWaveEntrance(200, 120, geometry, 0.06, 22)(0.5);
  const brighter = createWaveEntrance(200, 120, geometry, 0.12, 22)(0.5);
  const invisible = createWaveEntrance(200, 120, geometry, 0, 22)(0.5);
  let widened = false;
  for (let i = 0; i < 200 * 120; i++) {
    assert.equal(wide.reveal(i), narrow.reveal(i));
    assert.equal(wide.reveal(i), invisible.reveal(i));
    assert.equal(invisible.crest(i), 0);
    assert.ok(wide.crest(i) <= 0.06);
    assert.equal(brighter.crest(i), 2 * wide.crest(i));
    widened ||= wide.crest(i) > 0.01 && narrow.crest(i) === 0;
  }
  assert.ok(widened);
  assert.ok(Math.abs(entranceTiming(3000, 0.27).attack - 815) < 1);
});
