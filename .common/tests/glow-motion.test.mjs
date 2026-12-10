import test from "node:test";
import assert from "node:assert/strict";
import { glowGeometry } from "../../glowo/glow-field.js";
import { motionLobes, createMotionRenderer } from "../../glowo/glow-motion.js";
import { createPivotTrack } from "../../glowo/pivot-track.js";

const sweep = { type:"sweep", direction:"clockwise", start:0, speed:0.25, width:20, depth:16 };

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

test("the inner tip holds at each corner while the root follows the arc", () => {
  for (const [width, height] of [[640,360],[360,640],[360,360]]) {
    for (const baseDepth of [1, 10, 35]) {
      const geometry = glowGeometry(width, height, baseDepth);
      for (const depth of [1, 8, 35]) {
        const reach = Math.min(width, height) * depth / 100;
        const scale = Math.min(1, reach / (geometry.center * 1.18));
        const center = geometry.center * scale, radius = geometry.radius * scale;
        const track = createPivotTrack(width, height, geometry, reach);
        const firstTangent = (width / 2 - center) / track.perimeter;
        const arc = radius * Math.PI / (2 * track.perimeter);
        const phases = [firstTangent, 0.5 - firstTangent - arc, 0.5 + firstTangent, 1 - firstTangent - arc];
        const expected = [[width - reach, reach], [width - reach, height - reach],
          [reach, height - reach], [reach, reach]];
        for (const [i, phase] of phases.entries()) {
          const points = [0.05, 0.5, 0.95].map(part => track.frameAt(phase + arc * part));
          for (const point of points) {
            assert.ok(Math.hypot(point.tipX - expected[i][0], point.tipY - expected[i][1]) < 1e-10);
            assert.ok(Math.hypot(point.rootX - point.tipX, point.rootY - point.tipY) > 0);
          }
          assert.ok(Math.hypot(points[0].rootX - points[2].rootX, points[0].rootY - points[2].rootY) > radius);
        }
        const { rootX, rootY, tipX, tipY } = track.frameAt(0);
        assert.equal(rootX, width / 2);
        assert.equal(tipX, width / 2);
        assert.ok(tipY > rootY);
        for (let phase = 0; phase <= 1; phase += 1 / 512) {
          const a = track.frameAt(phase), b = track.frameAt(phase + 1e-5);
          assert.ok(Math.hypot(a.rootX - b.rootX, a.rootY - b.rootY) <= track.perimeter * 0.000011);
          assert.ok(Math.hypot(a.tipX - b.tipX, a.tipY - b.tipY) <= track.perimeter * 0.000011);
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
    const w = canvas.width, h = canvas.height, geometry = glowGeometry(w, h, 10);
    const reach = Math.min(w, h) * depth / 100;
    const track = createPivotTrack(w, h, geometry, reach);
    const scale = Math.min(1, reach / (geometry.center * 1.18));
    const corner = (w / 2 - geometry.center * scale + geometry.radius * scale * Math.PI / 4) / track.perimeter;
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
