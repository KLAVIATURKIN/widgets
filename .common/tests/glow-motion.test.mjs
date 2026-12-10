import test from "node:test";
import assert from "node:assert/strict";
import { glowGeometry } from "../../glowo/glow-field.js";
import { accentAt, createMotionRenderer } from "../../glowo/glow-motion.js";

import { createContour, createLightTransfer, CONTOUR_SAMPLES } from "../../glowo/contour-light.js";

const sweep = { type:"sweep", direction:"clockwise", start:0, speed:0.25, width:20, depth:16 };

test("sweep crosses the top seam continuously and respects direction and start", () => {
  assert.ok(Math.abs(accentAt(sweep, 0.99999, 0) - accentAt(sweep, 0.00001, 0)) < 1e-5);
  assert.equal(accentAt(sweep, 0.25, 1), 1);
  assert.equal(accentAt(sweep, 0.75, 1), 0);
  assert.equal(accentAt({ ...sweep, direction:"counterclockwise" }, 0.75, 1), 1);
  assert.equal(accentAt({ ...sweep, start:180 }, 0.75, 1), 1);
  assert.equal(accentAt(sweep, 0, 4), 0);
  assert.equal(accentAt(sweep, 0.16, 0, true), accentAt(sweep, 0.16, 10, true));
});

test("ripples split in two and fade when they meet; drift has multiple highlights", () => {
  const ripple = { ...sweep, type:"wave" };
  assert.equal(accentAt(ripple, 0.125, 0.5), 1);
  assert.equal(accentAt(ripple, 0.875, 0.5), 1);
  assert.equal(accentAt(ripple, 0.49, 1.96) < 0.02, true);
  assert.equal(accentAt(ripple, 0.5, 2), 0);
  const drift = { ...sweep, type:"drift", width:12, count:3 };
  assert.ok(accentAt(drift, 0, 0) > 0.5);
  assert.ok(accentAt(drift, 1 / 3, 0) > 0.4);
  assert.equal(accentAt(drift, 1 / 3, 0) > accentAt({ ...drift, count:1 }, 1 / 3, 0), true);
});

test("the rounded light path follows the base contour with constant travel speed", () => {
  for (const [width, height] of [[640,360],[360,640],[360,360]]) {
    const geometry = glowGeometry(width, height, 10);
    const contour = createContour(width, height, geometry);
    const inset = geometry.center - geometry.radius;
    const points = [0, 0.25, 0.5, 0.75].map(phase => contour.pointAt(phase));
    const expected = [[width / 2,inset], [width - inset,height / 2], [width / 2,height - inset], [inset,height / 2]];
    for (const [i, { x, y }] of points.entries()) {
      assert.ok(Math.hypot(x - expected[i][0], y - expected[i][1]) < 1e-10);
    }
    const step = 1 / 4096;
    for (let phase = 0; phase < 1; phase += step) {
      const first = contour.pointAt(phase), next = contour.pointAt(phase + step);
      const distance = Math.hypot(first.x - next.x, first.y - next.y);
      assert.ok(Math.abs(distance - contour.length * step) < 0.0002);
      assert.ok(Math.abs(geometry.insetAt(Math.min(first.x, width - first.x), Math.min(first.y, height - first.y)) - inset) < 1e-10);
    }
  }
});

test("a uniform contour source reproduces uniform illumination across corners", () => {
  const width = 128, height = 88;
  const { columns, cells, apply } = createLightTransfer(width, height, glowGeometry(width, height, 10));
  const result = new Float32Array(cells), emission = new Float32Array(CONTOUR_SAMPLES).fill(1);
  apply(emission, result);
  for (let y = 0; y <= 8; y++) {
    for (let x = 0; x < columns; x++) assert.ok(Math.abs(result[y * columns + x] - 1) < 1e-6);
  }
});

test("motion updates pixels along the edge without covering the center", () => {
  let data;
  const canvas = {
    getBoundingClientRect:() => ({ width:160, height:90 }),
    getContext:() => ({
      createImageData:(width, height) => ({ data:new Uint8ClampedArray(width * height * 4) }),
      putImageData:frame => { data = frame.data; }
    })
  };
  const frame = createMotionRenderer(canvas, { color:"#22ff66", depth:10, brightness:62, effects:[sweep] });
  const a = (x, y) => data[(y * canvas.width + x) * 4 + 3];
  frame(0);
  assert.ok(a(80, 0) > 100);
  assert.equal(a(159, 45), 0);
  assert.equal(a(80, 45), 0);
  frame(1);
  assert.equal(a(80, 0), 0);
  assert.ok(a(159, 45) > 100);
  assert.equal(a(80, 45), 0);
});

test("a narrow, deep highlight has no opacity step across the diagonal", () => {
  let data;
  const canvas = {
    getBoundingClientRect:() => ({ width:640, height:360 }),
    getContext:() => ({
      createImageData:(width, height) => ({ data:new Uint8ClampedArray(width * height * 4) }),
      putImageData:frame => { data = frame.data; }
    })
  };
  for (const depth of [8, 20, 35]) {
    for (const width of [2, 12]) {
      const frame = createMotionRenderer(canvas, {
        color:"#63e6b9", depth:10, brightness:100,
        effects:[{ ...sweep, depth, width }]
      });
      const w = canvas.width, h = canvas.height;
      const geometry = glowGeometry(w, h, 10);
      const path = createContour(w, h, geometry);
      const upperRight = (w / 2 - geometry.center + Math.PI * geometry.radius / 4) / path.length;
      const a = (x, y) => data[(y * w + x) * 4 + 3];
      const corners = [
        [upperRight, -1, 1], [0.5 - upperRight, -1, -1],
        [0.5 + upperRight, 1, -1], [1 - upperRight, 1, 1]
      ];
      for (const [phase, sx, sy] of corners) {
        frame(phase / sweep.speed);
        assert.ok(a(sx === 1 ? 2 : w - 3, sy === 1 ? 2 : h - 3) > 25, "The highlight must light the corner");
        for (const shift of [-0.04, -0.02, 0, 0.02, 0.04]) {
          frame((phase + shift) / sweep.speed);
          for (let d = 8; d <= 100; d++) {
            const x = sx === 1 ? d : w - 1 - d, y = sy === 1 ? d : h - 1 - d;
            assert.ok(Math.abs(a(x + sx, y) - a(x, y + sy)) <= 12, `Step at ${x},${y}, depth ${depth}, width ${width}`);
          }
        }
      }
    }
  }
});
