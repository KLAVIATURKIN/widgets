import test from "node:test";
import assert from "node:assert/strict";
import { glowGeometry } from "../../glowo/glow-field.js";
import { accentAt, roundedPerimeter, createMotionRenderer } from "../../glowo/glow-motion.js";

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

test("rounded perimeter joins straight edges to the arc without a jump", () => {
  for (const [width, height] of [[640,360],[360,640],[360,360]]) {
    const geometry = glowGeometry(width, height, 10);
    const along = roundedPerimeter(width, height, geometry);
    const { center, radius } = geometry;
    assert.equal(along(width / 2, 0), 0);
    assert.equal(along(width / 2, height), 0.5);
    assert.equal(along(width, height / 2), 0.25);
    for (const a of [0, Math.PI / 2]) {
      const px = width - center + radius * Math.sin(a);
      const py = center - radius * Math.cos(a);
      assert.ok(Math.abs(along(px - 0.001, py - 0.001) - along(px + 0.001, py + 0.001)) < 0.00001);
    }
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

test("deep motion stays continuous across all four corner bisectors", () => {
  for (const [width, height] of [[640,360],[360,640],[360,360]]) {
    for (const depth of [1, 10, 20, 35]) {
      const geometry = glowGeometry(width, height, depth);
      const along = roundedPerimeter(width, height, geometry);
      for (let inset = 1; inset <= Math.min(width, height) * 0.35; inset += 1) {
        for (const right of [false, true]) {
          for (const bottom of [false, true]) {
            const x = right ? width - inset : inset;
            const y = bottom ? height - inset : inset;
            assert.ok(Math.abs(along(x + 0.001, y) - along(x - 0.001, y)) < 0.00015);
          }
        }
      }
    }
  }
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
  const frame = createMotionRenderer(canvas, {
    color:"#63e6b9", depth:10, brightness:100,
    effects:[{ ...sweep, depth:35, width:12 }]
  });
  const a = (x, y) => data[(y * canvas.width + x) * 4 + 3];
  for (const seconds of [0.8, 1.2, 1.4, 1.5, 1.6, 1.8, 2.2, 2.4, 2.5, 2.6, 2.8, 3.2, 3.4, 3.5, 3.6, 3.8]) {
    frame(seconds);
    for (const [sx, sy] of [[1,1],[-1,1],[-1,-1],[1,-1]]) {
      for (let d = 38; d <= 110; d++) {
        const x = sx === 1 ? d : 639 - d, y = sy === 1 ? d : 359 - d;
        assert.ok(Math.abs(a(x + sx, y) - a(x, y + sy)) <= 12, `Step at ${x},${y} after ${seconds}s`);
      }
    }
  }
});
