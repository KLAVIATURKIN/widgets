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
  const ripple = { ...sweep, type:"ripple" };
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
