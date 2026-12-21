import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createClock } from "../../settings/assets/preview/clock.js";
import { createPlayer } from "../../../alerts/assets/animation/player.js";
import { createSequence } from "../../../alerts/assets/animation/sequence.js";
import { placement, hasMessage, cardGeometry } from "../../../alerts/assets/render/geometry.js";
import { cellTiming, layout, chooseMotion } from "../../../alerts/assets/animation/timeline.js";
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

test("a live event plays once and a replacement restarts the same frame loop", () => {
  const timers = frames();
  const calls = [];
  const player = createPlayer({
    configure(alert, restart) {
      calls.push([alert.profileId, restart]);
      return alert.sequence.duration;
    },
    draw: time => calls.push(time),
    hide: () => calls.push("hide")
  }, timers);
  player.show({ profileId: "follow", sequence: { duration: 13000 } });
  timers.step(20);
  timers.step(90);
  player.show({ profileId: "raid", sequence: { duration: 13000 } });
  timers.step(100);
  timers.step(13099);
  timers.step(13100);
  timers.step(14000);
  assert.deepEqual(calls, [["follow", true], 0, 70, ["raid", true], 0, 12999, "hide"]);
});

test("the top anchor stays fixed and the avatar travels along a straight line as the card narrows", () => {
  for (const [position, anchor] of [["top-left", 0], ["top-center", 0.5], ["top-right", 1]]) {
    for (const padding of [0, 9, 24]) {
      for (const details of ["2", "4"]) {
        const style = { position, padding, details, direction: "bottom", qr: "wave" };
        const frame = ms => layout(ms, style, createSequence(style, true));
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
  const target = layout(4550, style, createSequence(style, true), motion);
  assert.equal(target.qr, "center");
  assert.equal(layout(7000, style, createSequence(style, false), motion).height, 292);
  assert.equal(cellTiming(7000, 3, createSequence(style, false)).opacity, 1);
  assert.equal(cellTiming(7000, 3, createSequence(style, true)).opacity, 0);
  assert.equal(cellTiming(2800, 3, createSequence(style, true)).count, 1);
  assert.ok(cellTiming(1560, 0, createSequence(style, true)).opacity > cellTiming(1560, 3, createSequence(style, true)).opacity);
  assert.deepEqual(layout(4550, style, createSequence(style, true), motion), target);
  assert.equal(layout(13000, style, createSequence(style, true), motion).opacity, 0);
});

test("QR modules match the version 4-Q byte-mode reference with mask 0", () => {
  const matrix = profileMatrix("https://twitch.tv/twitch");
  assert.equal(matrix.length, 33);
  assert.ok(matrix.flat().every(bit => typeof bit === "boolean"));
  const hash = createHash("sha256").update(Buffer.from(matrix.flat())).digest("hex");
  assert.equal(hash, "928c287d233c66192e623fccd8594d6edeae93e188cea6e6f7b7d63fbb8d34a3");
  assert.equal(profileMatrix("a".repeat(47)).length, 37);
  assert.throws(() => profileMatrix("a".repeat(1200)), RangeError);
});

test("a nonempty wide message adds exactly one bottom row before the profile transition", () => {
  for (const details of ["2", "4"]) {
    const style = {
      details, padding: 9, direction: "top", position: "top-left", wide: true, message: "Thanks!"
    };
    const height = details === "2" ? 208 : 292;
    assert.equal(layout(2800, style, createSequence(style, true)).height, height + 84);
    assert.equal(layout(7200, style, createSequence(style, true)).height, 358);
    assert.equal(layout(7200, style, createSequence(style, false)).height, height + 84);
    for (const hidden of [{ ...style, wide: false }, { ...style, message: "  " }]) {
      assert.equal(hasMessage(hidden), false);
      assert.equal(layout(2800, hidden, createSequence(hidden, true)).height, height);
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

test("every subset plays only its selected cards, including a direct Event to QR transition", () => {
  const lengths = [0, 3170, 3860, 4920, 8850, 11250, 11940, 13000];
  for (const [mask, duration] of lengths.entries()) {
    const style = {
      padding: 9, details: "2", direction: "top", position: "top-right",
      "show-event": Boolean(mask & 1), "show-details": Boolean(mask & 2), "show-profile": Boolean(mask & 4),
      "event-width": 522, "event-height": 125, "details-width": 690, "details-height": 330,
      "profile-width": 311, "profile-height": 415
    };
    const plan = createSequence(style, true);
    assert.equal(plan.duration, duration);
    assert.equal(createSequence(style, false).duration, lengths[mask & 3]);
    if (!duration) {
      assert.equal(plan.initial, 0);
      continue;
    }
    const frame = ms => layout(ms, style, plan);
    const size = ms => [frame(ms).width, frame(ms).height];
    const event = [522, 125];
    const details = [690, 330];
    const profile = [311, 415];
    assert.deepEqual(size(0), plan.event ? event : plan.details ? details : profile);
    assert.deepEqual(size(plan.initial), plan.details ? details : plan.event ? event : profile);
    assert.equal(frame(plan.initial).opacity, 1);
    assert.deepEqual(size(plan.exitStart), plan.profile ? profile : plan.details ? details : event);
    assert.equal(frame(duration).opacity, 0);
    for (let ms = 0; ms < duration; ms += 55) {
      const current = frame(ms);
      if (!plan.details) {
        assert.equal(current.opening, 0);
      }
      if (!plan.profile) {
        assert.equal(current.paper, 0);
      }
      assert.ok(Number.isFinite(current.avatarX + current.avatarY));
    }
  }
});

test("explicit card sizes fit the grid, keep QR square and ignore inactive stages when scaling", () => {
  const style = {
    padding: 24, details: "4", wide: true, message: "Thanks!",
    "event-width": 1280, "details-width": 240, "details-height": 150,
    "profile-width": 180, "profile-height": 230, "show-event": false
  };
  const cards = cardGeometry(style);
  const { header, width, rowHeight } = cards.grid;
  assert.equal(width, 190);
  assert.ok(rowHeight > 0);
  assert.equal(48 + header + 18 + 2 * 8 + rowHeight * 3, 150);
  const stages = createSequence(style, true);
  assert.equal(placement(style, 250, 240, cards, stages).scale, 1);
  const { side, top, center } = cards.code;
  assert.ok(side <= 180 - 48 && top + side < 230 - 24);
  assert.equal(center, top + side / 2);
  assert.ok(cardGeometry(style, true).code.center < top);
});

test("the clock pauses when empty and restores a visible frame when cards return", () => {
  const timers = frames();
  let state;
  const full = { duration: 13000, initial: 2800, resetOnDurationChange: true };
  const clock = createClock(full, next => { state = next; }, timers);
  clock.seek(6800);
  clock.configure(full);
  assert.equal(state.time, 6800);
  clock.configure({ ...full, duration: 3170, initial: 1200 });
  assert.equal(state.time, 1200);
  clock.restart();
  clock.configure({ duration: 0, initial: 0 });
  timers.step(300);
  assert.deepEqual(state, { time: 0, playing: false, speed: 1 });
  clock.configure(full);
  assert.deepEqual(state, { time: 2800, playing: false, speed: 1 });
  clock.configure({ duration: 0, initial: 0 });
  clock.configure(full, true);
  assert.deepEqual(state, { time: 0, playing: true, speed: 1 });
});

test("a live event with no cards leaves an in-progress alert playing until its own exit", () => {
  const timers = frames();
  const calls = [];
  const player = createPlayer({
    configure: alert => alert.sequence.duration,
    draw: ms => calls.push(ms),
    hide: () => calls.push("hide")
  }, timers);
  player.show({ sequence: { duration: 3170 } });
  timers.step(50);
  player.show({ sequence: { duration: 0 } });
  timers.step(150);
  timers.step(3220);
  assert.deepEqual(calls, [0, 100, "hide"]);
});

test("long QR destinations use larger level Q codes without truncating UTF-8 data", () => {
  const url = "https://example.com/".padEnd(360, "a");
  const matrix = profileMatrix(url);
  assert.equal(matrix.length, 85);
  const hash = createHash("sha256").update(Buffer.from(matrix.flat())).digest("hex");
  assert.equal(hash, "fbfb27df798a76492fbc5a897ac98dcdbf993ba5addaa98be174e32b74585747");
  assert.equal(profileMatrix("https://example.com/".padEnd(360, "界")).length, 145);
});

test("the 81 px event keeps the panel, badge, avatar and nickname fixed as Details opens", () => {
  const style = {
    padding: 5, details: "2", position: "top-right", direction: "right", qr: "random",
    "event-width": 350, "event-height": 81, "details-width": 350, "details-height": 150
  };
  const cards = cardGeometry(style);
  const plan = createSequence(style, true);
  const motion = chooseMotion();
  const before = layout(plan.detailsStart - 1, style, plan, motion, cards);
  assert.equal(cards.grid.header, 71);
  for (let ms = plan.detailsStart; ms <= plan.detailsStart + 740; ms += 5) {
    const frame = layout(ms, style, plan, motion, cards);
    for (const key of ["panelHeight", "panelTop", "panelWidth", "header", "headerScale", "avatarX", "avatarY"]) {
      assert.equal(frame[key], before[key], key + " at " + ms);
    }
    assert.equal(frame.panelTop + frame.panelHeight / 2, 40.5);
  }
  assert.equal(layout(plan.detailsStart + 740, style, plan, motion, cards).height, 150);
});

test("bursts prepare only the last visible alert and stopping discards pending work", () => {
  const timers = frames();
  const calls = [];
  const player = createPlayer({
    configure(alert) {
      calls.push(alert.profileId);
      return alert.sequence.duration;
    },
    draw: ms => calls.push(ms),
    hide: () => calls.push("hide")
  }, timers);
  const show = (profileId, duration = 3170) => player.show({ profileId, sequence: { duration } });
  show("follow");
  show("raid");
  show("empty", 0);
  assert.deepEqual(calls, []);
  timers.step(50);
  timers.step(70);
  show("bits");
  show("sub");
  timers.step(100);
  show("resub");
  player.stop();
  timers.step(110);
  assert.deepEqual(calls, ["raid", 0, 20, "sub", 0, "hide"]);
});

test("every layout reuse window ends before any visible shell property changes", () => {
  for (let mask = 1; mask < 8; mask++) {
    const style = {
      padding: 5, details: "2", direction: "right", position: "top-right",
      "show-event": Boolean(mask & 1), "show-details": Boolean(mask & 2), "show-profile": Boolean(mask & 4),
      "event-width": 350, "event-height": 81, "details-width": 420, "details-height": 180
    };
    const plan = createSequence(style, true);
    const read = ms => layout(ms, style, plan);
    const visible = ({ qrTime, stableUntil, ...frame }) => frame;
    for (let ms = 0; ms < plan.duration; ms += 73) {
      const first = read(ms);
      if (first.stableUntil > ms) {
        assert.ok(first.stableUntil <= plan.exitStart);
        assert.deepEqual(visible(read(first.stableUntil)), visible(first));
        assert.deepEqual(visible(read((ms + first.stableUntil) / 2)), visible(first));
      }
    }
  }
});
