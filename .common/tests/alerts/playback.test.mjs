import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createClock } from "../../settings/assets/preview/clock.js";
import { createPlayer } from "../../../alerts/assets/animation/player.js";
import { cellTiming, layout, chooseMotion, placement, hasMessage } from "../../../alerts/assets/animation/timeline.js";
import { profileMatrix } from "../../../alerts/assets/render/qr-matrix.js";

function frames() {
  let callback;
  return {
    requestAnimationFrame(next) {
      assert.equal(callback, undefined, "only one frame should be pending");
      callback = next;
      return next;
    },
    cancelAnimationFrame(id) {
      if (callback === id) {
        callback = undefined;
      }
    },
    step(now) {
      const current = callback;
      callback = undefined;
      current?.(now);
    }
  };
}

test("the paused initial frame, scrubbing, resume, replay, half speed and wrap use one clock", () => {
  const timers = frames();
  let state;
  const clock = createClock({ duration: 13000, initial: 2800 }, next => { state = next; }, timers);
  clock.publish();
  assert.deepEqual(state, { time: 2800, playing: false, speed: 1 });
  clock.toggle();
  timers.step(50);
  timers.step(150);
  assert.equal(state.time, 2900);
  clock.seek(5200);
  timers.step(9000);
  assert.equal(state.time, 5200);
  assert.equal(state.playing, false);
  clock.halfSpeed();
  clock.toggle();
  timers.step(9500);
  timers.step(10000);
  assert.equal(state.time, 5450);
  clock.restart();
  assert.deepEqual(state, { time: 0, playing: true, speed: 0.5 });
  timers.step(10100);
  timers.step(36200);
  assert.equal(state.time, 50);
  clock.toggle();
  timers.step(36400);
  assert.equal(state.time, 50);
  clock.seek(-1);
  assert.equal(state.time, 0);
  clock.seek(14000);
  assert.equal(state.time, 13000);
});

test("a live event plays once and a replacement cancels the previous frame", () => {
  const timers = frames();
  const calls = [];
  const player = createPlayer({
    configure: (profile, packet, restart) => calls.push([profile, packet, restart]),
    draw: time => calls.push(time),
    hide: () => calls.push("hide")
  }, 13000, timers);
  player.show("follow", 1);
  timers.step(20);
  timers.step(90);
  player.show("raid", 2);
  timers.step(100);
  timers.step(13099);
  timers.step(13100);
  timers.step(14000);
  assert.deepEqual(calls, [["follow", 1, true], 0, 70, ["raid", 2, true], 0, 12999, "hide"]);
});

test("the top anchor stays fixed and the avatar travels along a straight line as the card narrows", () => {
  for (const [position, anchor] of [["top-left", 0], ["top-center", 0.5], ["top-right", 1]]) {
    for (const padding of [0, 9, 24]) {
      for (const details of ["2", "4"]) {
        const style = { position, padding, details, direction: "bottom", qr: "wave" };
        const frame = ms => layout(ms, style, true);
        const start = frame(2800);
        const end = frame(6300);
        assert.equal(start.width, 456 + padding * 2);
        assert.equal(start.height, (details === "4" ? 274 : 190) + padding * 2);
        assert.equal(end.width, 222 + padding * 2);
        assert.equal(end.height, 340 + padding * 2);
        assert.equal(end.avatarX, end.width / 2);
        const screenX = item => item.avatarX - anchor * item.width;
        for (let ms = 4080; ms <= 5310; ms += 23) {
          const item = frame(ms);
          assert.equal(Math.abs(item.dx) + Math.abs(item.dy), 0);
          const fraction = (item.avatarY - start.avatarY) / (end.avatarY - start.avatarY);
          const expected = screenX(start) + (screenX(end) - screenX(start)) * fraction;
          assert.ok(Math.abs(screenX(item) - expected) < 1e-8);
        }
      }
    }
  }
});

test("seeking is deterministic and missing profiles keep their expanded details", () => {
  const style = { padding: 9, details: "4", position: "top-right", direction: "random", qr: "random" };
  const motion = chooseMotion(() => 0.6);
  const target = layout(4550, style, true, motion);
  assert.equal(target.qr, "center");
  assert.equal(layout(7000, style, false, motion).height, 292);
  assert.equal(cellTiming(7000, 3, false).opacity, 1);
  assert.equal(cellTiming(7000, 3, true).opacity, 0);
  assert.equal(cellTiming(2800, 3, true).count, 1);
  assert.ok(cellTiming(1560, 0, true).opacity > cellTiming(1560, 3, true).opacity);
  assert.deepEqual(layout(4550, style, true, motion), target);
  assert.equal(layout(13000, style, true, motion).opacity, 0);
});

test("QR modules match the version 4-Q byte-mode reference with mask 0", () => {
  const matrix = profileMatrix("https://twitch.tv/twitch");
  assert.equal(matrix.length, 33);
  assert.ok(matrix.flat().every(bit => typeof bit === "boolean"));
  const hash = createHash("sha256").update(Buffer.from(matrix.flat())).digest("hex");
  assert.equal(hash, "928c287d233c66192e623fccd8594d6edeae93e188cea6e6f7b7d63fbb8d34a3");
  assert.throws(() => profileMatrix("a".repeat(47)), RangeError);
});

test("a nonempty wide message adds exactly one bottom row before the profile transition", () => {
  for (const details of ["2", "4"]) {
    const style = {
      details, padding: 9, direction: "top", position: "top-left", wide: true, message: "Thanks!"
    };
    const height = details === "2" ? 208 : 292;
    assert.equal(layout(2800, style, true).height, height + 84);
    assert.equal(layout(7200, style, true).height, 358);
    assert.equal(layout(7200, style, false).height, height + 84);
    for (const hidden of [{ ...style, wide: false }, { ...style, message: "  " }]) {
      assert.equal(hasMessage(hidden), false);
      assert.equal(layout(2800, hidden, true).height, height);
    }
  }
});

test("center ignores stored side offsets and the maximum layout fits a small source", () => {
  const style = {
    details: "4", wide: true, message: "Hello", padding: 9, "top-offset": 20, "side-offset": 46
  };
  for (const position of ["top-center", "top-left", "top-right"]) {
    const current = { ...style, position };
    const side = position === "top-center" ? 0 : 46;
    assert.deepEqual(placement(current, 1920, 1080), { scale: 1, top: 20, side });
    const small = placement(current, 320, 180);
    assert.ok(small.top + 376 * small.scale <= 180);
    assert.ok(small.side + 474 * small.scale <= 320);
  }
});
