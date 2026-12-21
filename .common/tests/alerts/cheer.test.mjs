import test from "node:test";
import assert from "node:assert/strict";
import { createCheer } from "../../../alerts/assets/render/cheer.js";

function fixture(preview) {
  const drawn = [];
  const gif = { naturalWidth: 56, removeAttribute() { delete this.src; } };
  const canvas = { width: 1, height: 1, getContext: () => ({ clearRect() {}, drawImage(image) { drawn.push(image.index); } }) };
  const slot = { dataset: {}, querySelector: key => key === "img" ? gif : canvas };
  return { cheer: createCheer(slot, preview), gif, drawn, canvas, view: () => slot.dataset.view };
}

test("live playback loads one selected Twitch GIF, releases it and keeps a local fallback", async () => {
  const { cheer, gif, view } = fixture(false);
  await cheer.prepare(100);
  assert.equal(gif.src, "https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/animated/100/2.gif");
  const stale = gif.onload;
  gif.onload();
  assert.equal(view(), "gif");
  await cheer.prepare(10000);
  stale();
  assert.equal(view(), "symbol");
  assert.match(gif.src, /\/10000\/2.gif$/);
  gif.onerror();
  assert.equal(view(), "symbol");
  cheer.release();
  assert.equal(gif.src, undefined);
});

function mockDecoder(t) {
  const saved = globalThis.ImageDecoder;
  t.after(() => {
    if (saved === undefined) {
      delete globalThis.ImageDecoder;
    } else {
      globalThis.ImageDecoder = saved;
    }
  });
  const closed = [];
  globalThis.ImageDecoder = class {
    tracks = { ready: Promise.resolve(), selectedTrack: { frameCount: 2 } };
    decode({ frameIndex: index }) {
      return { image: { index, duration: 100000, close: () => closed.push(index) } };
    }
    close() { closed.push("decoder"); }
  };
  return closed;
}

test("leaving Bits cancels a pending preview without loading a stale fallback GIF", async t => {
  mockDecoder(t);
  let pending;
  t.mock.method(globalThis, "fetch", (url, { signal }) => new Promise((resolve, reject) => {
    pending = signal;
    signal.addEventListener("abort", () => reject(signal.reason));
  }));
  const { cheer, gif, drawn, view } = fixture(true);
  const loading = cheer.prepare(5000);
  await cheer.prepare(undefined);
  assert.equal(pending.aborted, true);
  await loading;
  assert.equal(view(), "symbol");
  assert.equal(gif.src, undefined);
  assert.deepEqual(drawn, []);
});

test("preview follows the requested GIF time, skips repeated frames and releases the decoder", async t => {
  const closed = mockDecoder(t);
  t.mock.method(globalThis, "fetch", async () => new Response(new Uint8Array([0])));
  const { cheer, drawn, view, canvas } = fixture(true);
  await cheer.prepare(100);
  assert.equal(view(), "frames");
  assert.deepEqual([canvas.width, canvas.height], [56, 56]);
  for (const time of [0, 90, 100, 105, 50, 350, 400]) {
    cheer.draw(time);
  }
  assert.deepEqual(drawn, [0, 1, 0, 1, 0]);
  cheer.release();
  assert.deepEqual(closed, ["decoder", 0, 1]);
  assert.deepEqual([canvas.width, canvas.height], [1, 1]);
  assert.equal(view(), "symbol");
});
