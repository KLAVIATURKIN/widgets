import { createClock, previewTiming } from "../../settings/assets/preview/clock.js";
import test from "node:test";
import assert from "node:assert/strict";
import { numberVariant } from "../../settings/assets/ui/card/type/number/variants.js";
import { createConnection } from "../../settings/assets/sidebar/connection/streamer-bot.js";
import { describeSettings } from "../../settings/assets/model/schema.js";
import { createPreviewController } from "../../settings/assets/preview/controller.js";

const widgetURL = new URL("http://127.0.0.1:7474/widgets/glowo/index.html");

test("schema validation includes nested fields and one shared connection group", () => {
  const groups = [
    { id: "appearance", fields: [{ id: "title", children: { fields: [{ id: "size" }] } }] }
  ];
  const settings = describeSettings({ groups: [...groups, { id: "connection", fields: [] }] });
  assert.deepEqual(
    settings.groups.map((group) => group.id),
    ["appearance", "connection"]
  );
  assert.ok(settings.fields.some((field) => field.id === "port"));
  const duplicate = { id: "other", fields: [{ id: "size" }] };
  assert.throws(() => describeSettings({ groups: [...groups, duplicate] }), /Duplicate setting IDs/);
});

test("number variants share input behavior without prescribing widget ranges or steps", () => {
  const quantities = [
    ["s", "duration"],
    ["%", "percent"],
    ["laps/s", "speed"],
    ["×", "multiplier"]
  ];
  for (const [unit, name] of quantities) {
    const field = Object.freeze({ unit, slider: true, min: 0.01, step: 0.01 });
    assert.deepEqual(numberVariant(field), { name, scrub: true, commitOnly: false });
    assert.equal(numberVariant({ unit }).scrub, false);
  }
  assert.equal(numberVariant({ unit: "px" }).scrub, true);
  assert.deepEqual(numberVariant({ id: "port" }), { name: "port", scrub: false, commitOnly: true });
});

test("the loading preview coalesces triggers, restores hover and cancels stale playback on reset", () => {
  for (const reset of [false, true]) {
    const posts = [];
    let ready;
    const preview = createPreviewController({
      post: (message) => posts.push(message),
      load(url, callback) {
        assert.equal(url, widgetURL);
        ready = callback;
      }
    });
    const packet = { profileId: "follow" };
    preview.load(widgetURL, (trigger) => preview.configure("?latest", packet, "follow", trigger));
    preview.configure("?first", packet, "follow", true);
    preview.configure("?second", packet, "follow");
    preview.highlight("dimming", "follow");
    if (reset) {
      preview.cancelPending();
    }
    ready();
    assert.deepEqual(
      posts.filter((message) => message.kind === "configure"),
      [
        {
          kind: "configure",
          query: "?latest",
          packet,
          profileId: "follow",
          trigger: !reset
        }
      ]
    );
    assert.deepEqual(posts.at(-1), { kind: "highlight", target: "dimming", profileId: "follow" });
  }
});

test("editing appearance reuses the socket; endpoint, source and page lifecycle reconnect it", () => {
  const values = { host: "127.0.0.1", port: 8080, source: "both" };
  const calls = [];
  const connection = createConnection(
    { protocol: {}, getValue: (id) => values[id] },
    ({ port, source }) => {
      calls.push(port + "/" + source);
      return () => calls.push("close");
    }
  );
  connection.sync();
  values.color = "#123456";
  connection.sync();
  values.port = 9123;
  connection.sync();
  values.source = "action";
  connection.sync();
  connection.stop();
  connection.sync();
  assert.deepEqual(calls, [
    "8080/both",
    "close",
    "9123/both",
    "close",
    "9123/action",
    "close",
    "9123/action"
  ]);
});

test("the shared playhead follows each event duration, pauses on seek and restarts on a trigger", () => {
  const schema = { previewTimeline: { durationSecondsField: "duration", duration: 3000 } };
  const timing = seconds => previewTiming(schema, { values: { duration: seconds } });
  assert.equal(previewTiming({}).duration, 13000);
  assert.equal(timing(0.5).duration, 500);
  let frame;
  const timers = { cancelAnimationFrame() {}, requestAnimationFrame() {} };
  const clock = createClock(timing(3), (snapshot, duration) => {
    frame = { ...snapshot, duration };
  }, timers);
  clock.seek(1500);
  clock.configure(timing(1));
  assert.deepEqual(frame, { time: 500, duration: 1000, playing: false, speed: 1 });
  clock.halfSpeed();
  clock.configure(timing(4), true);
  assert.deepEqual(frame, { time: 0, duration: 4000, playing: true, speed: 0.5 });
  clock.configure(timing(3), false, true);
  assert.deepEqual(frame, { time: 1000, duration: 3000, playing: false, speed: 0.5 });
});
