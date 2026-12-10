import test from "node:test";
import assert from "node:assert/strict";
import { glowGeometry } from "../../glowo/glow-field.js";
import { accentAt, createMotionRenderer } from "../../glowo/glow-motion.js";

import { createContourRibbon } from "../../glowo/contour-ribbon.js";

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

function ringPoint(width, height, inset, radius, phase) {
  const corner = inset + radius, arc = Math.PI * radius / 2;
  const halfTop = width / 2 - corner, quarter = halfTop + arc + height / 2 - corner;
  const quadrant = Math.floor(phase * 4);
  const fraction = phase * 4 - quadrant;
  const distance = quarter * (quadrant % 2 ? 1 - fraction : fraction);
  let x, y;
  if (distance <= halfTop) {
    x = width / 2 + distance;
    y = inset;
  } else if (distance < halfTop + arc) {
    const angle = (distance - halfTop) / radius;
    x = width - corner + radius * Math.sin(angle);
    y = corner - radius * Math.cos(angle);
  } else {
    x = width - inset;
    y = corner + distance - halfTop - arc;
  }
  return { x:quadrant >= 2 ? width - x : x, y:quadrant === 1 || quadrant === 2 ? height - y : y };
}

test("all inset curves map to the same clockwise phase without a corner seam", () => {
  for (const [width, height] of [[640,360],[360,640],[360,360]]) {
    for (const depth of [1, 10, 35]) {
      const geometry = glowGeometry(width, height, depth);
      const ribbon = createContourRibbon(width, height, geometry);
      const reference = geometry.center - geometry.radius;
      assert.ok(Math.abs(ribbon.radiusAt(reference) - geometry.radius) < 1e-10);
      let previousCenter = 0;
      for (let d = 0.1; d <= 35; d += 0.6) {
        const inset = Math.min(width, height) * d / 100;
        const radius = ribbon.radiusAt(inset);
        assert.ok(radius > 0 && inset + radius > previousCenter);
        previousCenter = inset + radius;
        const result = {};
        for (let i = 0; i < 128; i++) {
          const phase = i / 128;
          const { x, y } = ringPoint(width, height, inset, radius, phase);
          ribbon.locate(x, y, result);
          const error = Math.abs(result.position - phase);
          assert.ok(Math.min(error, 1 - error) < 0.00005);
          assert.ok(Math.abs(result.inset - inset) < 0.004);
        }
      }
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

test("a single narrow Sweep stays one connected patch as it crosses every corner", () => {
  let data;
  const canvas = {
    getBoundingClientRect:() => ({ width:640, height:360 }),
    getContext:() => ({
      createImageData:(width, height) => ({ data:new Uint8ClampedArray(width * height * 4) }),
      putImageData:frame => { data = frame.data; }
    })
  };
  for (const depth of [8, 20, 35]) {
    const frame = createMotionRenderer(canvas, {
      color:"#63e6b9", depth:10, brightness:100,
      effects:[{ ...sweep, depth, width:2 }]
    });
    const w = canvas.width, h = canvas.height, ribbon = createContourRibbon(w, h, glowGeometry(w, h, 10));
    const corner = ribbon.locate(w - 0.5, 0.5, {}).position;
    for (const phase of [corner, 0.5 - corner, 0.5 + corner, 1 - corner]) {
      for (const shift of [-0.015, -0.006, 0, 0.006, 0.015]) {
        frame((phase + shift) / sweep.speed);
        const live = new Uint8Array(w * h);
        let count = 0, seed;
        for (let i = 0; i < live.length; i++) {
          if (data[i * 4 + 3] < 16) continue;
          live[i] = 1;
          seed = i;
          count++;
        }
        assert.ok(count > 30, "The lobe must remain visible");
        const queue = [seed];
        live[seed] = 0;
        for (let j = 0; j < queue.length; j++) {
          const i = queue[j], x = i % w;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (x + dx < 0 || x + dx >= w) continue;
              const next = i + dx + dy * w;
              if (!live[next]) continue;
              live[next] = 0;
              queue.push(next);
            }
          }
        }
        assert.equal(queue.length, count, `Split lobe at depth ${depth}, phase ${phase + shift}`);
      }
    }
  }
});
