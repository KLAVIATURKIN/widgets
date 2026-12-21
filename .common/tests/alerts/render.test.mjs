import test from "node:test";
import assert from "node:assert/strict";
import { createSequence } from "../../../alerts/assets/animation/sequence.js";
import { layout } from "../../../alerts/assets/animation/timeline.js";
import { applyPalette } from "../../../alerts/assets/render/palette.js";
import { createLights } from "../../../alerts/assets/render/lights.js";
import { createQR } from "../../../alerts/assets/render/qr.js";
import { createSymbol } from "../../../alerts/assets/render/symbol.js";

const shell = { style: { setProperty() {} }, classList: { toggle() {} } };

test("all event icons seek deterministically and skip redraws when paused", t => {
  const original = globalThis.Path2D;
  globalThis.Path2D = class {};
  t.after(() => {
    if (original === undefined) {
      delete globalThis.Path2D;
    } else {
      globalThis.Path2D = original;
    }
  });
  const calls = [];
  const context = new Proxy({}, { get: (_, method) => (...args) => calls.push([method, ...args]) });
  const canvas = { width: 1, height: 1, getContext: () => context };
  const { draw, release } = createSymbol(canvas);
  const colors = { badge: "#111", pill: "#ddd" };
  for (const id of ["follow", "sub", "resub", "raid", "gift", "gift-bomb", "bits"]) {
    function frame(ms) {
      draw(id, ms, colors);
      return calls.splice(0);
    }
    const first = frame(600);
    assert.ok(first.length > 0);
    assert.deepEqual(frame(600), []);
    assert.notDeepEqual(frame(900), first);
    assert.deepEqual(frame(600), first);
    assert.deepEqual([canvas.width, canvas.height], [90, 90]);
    release();
    assert.deepEqual([canvas.width, canvas.height], [1, 1]);
    assert.deepEqual(frame(600), first);
  }
  draw("follow", 1130, colors);
  calls.length = 0;
  draw("follow", 1400, colors);
  assert.deepEqual(calls, []);
});

test("the nickname blends every stop with the QR paper and keeps the same colors on night glass", () => {
  for (const theme of ["lilac", "board", "porcelain", "bubble"]) {
    for (const material of ["original", "night"]) {
      const style = { theme, material, padding: 9, direction: "top", position: "top-left", details: "2" };
      const { nickname } = applyPalette(shell, style, "#b895fa");
      const changes = material === "original" && theme !== "porcelain";
      assert.equal(nickname.split("var(--blend)").length - 1, changes ? 7 : 0);
      for (const details of [true, false]) {
        style["show-details"] = details;
        const plan = createSequence(style, true);
        const blend = offset => layout(plan.profileStart + offset, style, plan).paper;
        let previous = 0;
        for (let i = 0; i < 60; i++) {
          const value = blend(1000 * i / 60);
          assert.ok(value >= previous && value - previous < 0.035);
          previous = value;
        }
        assert.equal(previous, 1);
        assert.equal(blend(525), 0.5);
        assert.equal(blend(0), 0);
      }
    }
  }
});

function rimFixture() {
  let allocations = 0;
  let bytes = 0;
  const surfaces = Array.from({ length: 8 }, () => {
    const canvas = { width: 1, height: 1, style: {} };
    const context = {
      createImageData(width, height) {
        allocations++;
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image, x, y, left = 0, top = 0, width = image.width, height = image.height) {
        assert.ok(left >= 0 && top >= 0);
        assert.ok(left + width <= canvas.width && top + height <= canvas.height);
        bytes += width * height * 4;
        const length = canvas.width * canvas.height * 4;
        if (canvas.sample?.length !== length) {
          canvas.sample = new Uint8ClampedArray(length);
        }
        for (let row = top; row < top + height; row++) {
          const start = (row * image.width + left) * 4;
          canvas.sample.set(image.data.subarray(start, start + width * 4), start);
        }
      },
      clearRect() {
        canvas.sample = undefined;
      }
    };
    canvas.getContext = () => context;
    return canvas;
  });
  const lights = createLights({
    style: shell.style,
    querySelectorAll: selector => selector === ".strip" ? surfaces.slice(0, 4) : surfaces.slice(4)
  });
  return { lights, surfaces, allocated: () => allocations, uploaded: () => bytes };
}

test("edge lights reuse narrow buffers across resizes and discard idle backing stores", () => {
  const { lights, surfaces, allocated, uploaded } = rimFixture();
  lights.prepare({ radius: 48, rim: "2" }, [85, 32, 172], 1280);
  for (let i = 0; i < 80; i++) {
    const before = uploaded();
    lights.draw(i * 16, 1280 - i * 10, 800 - i * 5);
    assert.ok(uploaded() - before < 300000);
    assert.equal(allocated(), 2);
    for (const index of [0, 1, 4, 5]) {
      assert.deepEqual(surfaces[index].sample, surfaces[index + 2].sample);
    }
  }
  assert.ok(uploaded() > 0);
  lights.release();
  assert.ok(surfaces.every(canvas => canvas.width === 1 && canvas.height === 1));
  const idle = uploaded();
  lights.prepare({ rim: "0" }, [], 1280);
  lights.draw(100, 500, 300);
  assert.equal(uploaded(), idle);
});

test("one light can be scrubbed backwards past a dark edge, including with square corners", () => {
  for (const radius of [0, 34]) {
    const { lights, surfaces } = rimFixture();
    lights.prepare({ radius, rim: "1" }, [120, 35, 155], 474);
    lights.draw(0, 474, 208);
    const first = surfaces[0].sample;
    assert.ok(first.some(channel => channel > 0));
    lights.draw(2950, 474, 208);
    assert.equal(surfaces[0].sample, undefined);
    lights.draw(0, 474, 208);
    assert.deepEqual(surfaces[0].sample, first);
  }
});

test("QR work is cancellable, batched and independent of seek direction", t => {
  const previous = [globalThis.requestIdleCallback, globalThis.cancelIdleCallback];
  t.after(() => {
    [globalThis.requestIdleCallback, globalThis.cancelIdleCallback] = previous;
  });
  const pending = new Map();
  let id = 0;
  globalThis.requestIdleCallback = fn => {
    pending.set(++id, fn);
    return id;
  };
  globalThis.cancelIdleCallback = key => pending.delete(key);
  let fills = 0;
  let shapes = 0;
  const context = {
    createLinearGradient: () => ({ addColorStop() {} }),
    setTransform() {}, beginPath() {}, fillRect() {},
    fill() { fills++; },
    roundRect(x, y, width, height, radius) {
      assert.equal(width, height);
      if (width <= 0.94 && radius === width / 2) {
        shapes++;
      }
    }
  };
  const canvas = { width: 1, height: 1, getContext: () => context };
  const qr = createQR(canvas);
  const url = "https://example.org/".padEnd(360, "a");
  for (const mode of ["wave", "diagonal", "mosaic", "center"]) {
    assert.equal(qr.prepare(url, mode), true);
    assert.equal(pending.size, 1);
    qr.draw(1, mode, {});
    assert.equal(pending.size, 0);
    assert.ok(canvas.width > 1 && canvas.width === canvas.height);
    assert.equal(fills, 4);
    const completed = shapes;
    assert.ok(completed > 1000);
    qr.draw(1, mode, {});
    assert.equal(fills, 4);
    qr.draw(0.5, mode, {});
    assert.ok(fills <= 9);
    fills = shapes = 0;
    qr.draw(1, mode, {});
    assert.equal(shapes, completed);
    qr.release();
    assert.equal(canvas.width, 1);
    fills = shapes = 0;
  }
  assert.equal(qr.prepare("https://twitch.tv/twitch", "wave"), false);
  assert.equal(pending.size, 1);
  qr.release();
  assert.equal(pending.size, 0);
});

test("partial rim updates leave the same visible pixels as a fresh draw after seeks and mode changes", () => {
  const running = rimFixture();
  let time = 0;
  for (const rim of ["2", "1", "2"]) {
    const prepare = lights => lights.prepare({ radius: 20, rim }, [98, 125, 176], 350);
    prepare(running.lights);
    for (const [width, height] of [[350, 81], [350, 150], [200, 300], [276.75, 186.25], [350, 81]]) {
      time = (time + 735.25) % 3100;
      const fresh = rimFixture();
      prepare(fresh.lights);
      fresh.lights.draw(time, width, height);
      running.lights.draw(time, width, height);
      for (let i = 0; i < running.surfaces.length; i++) {
        const a = running.surfaces[i];
        const b = fresh.surfaces[i];
        for (let j = 0; j < a.width * a.height * 4; j += 4) {
          const alpha = a.sample?.[j + 3] ?? 0;
          assert.equal(alpha, b.sample?.[j + 3] ?? 0);
          if (alpha) {
            assert.equal(a.sample[j], b.sample[j]);
            assert.equal(a.sample[j + 1], b.sample[j + 1]);
            assert.equal(a.sample[j + 2], b.sample[j + 2]);
          }
        }
      }
    }
  }
});
