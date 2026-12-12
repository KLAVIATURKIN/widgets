import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as glowo from "../../glowo/assets/events/profiles.js";
import { numberVariant } from "../settings/assets/ui/card/type/number/variants.js";
import { createConnection } from "../settings/assets/sidebar/connection/streamer-bot.js";
import { createEventController } from "../settings/assets/sidebar/events/controller.js";
import { createFieldScope } from "../settings/assets/sidebar/events/profile/field-scope.js";
import { importParams } from "../settings/assets/model/resources.js";
import { describeSettings } from "../settings/assets/model/schema.js";
import { createSettingsState } from "../settings/assets/model/state.js";
import { createPreviewController } from "../settings/assets/preview/controller.js";

const widgetURL = new URL("http://127.0.0.1:7474/widgets/glowo/index.html");
const schema = JSON.parse(
  await readFile(new URL("../../glowo/settings/settings.json", import.meta.url), "utf8")
);

function editor(query = "") {
  const settings = { widgetURL, ...describeSettings(schema, glowo) };
  const state = createSettingsState(settings, new URLSearchParams(query));
  return { settings, state };
}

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

test("an effect inherits its own profile color and keeps overrides and bindings through import", () => {
  const { settings, state } = editor("follow.color=%2300ffa2&follow.effect.1.type=sweep");
  const follow = state.profileFor("follow");
  const scope = createFieldScope(follow);
  const list = settings.model.effectList;
  const color = list.variants.sweep.find((field) => field.id === "highlight-color");
  const field = scope.scopeField(color, (key) => list.keyFor(0, key), follow.effects[0]);
  assert.equal(scope.getValue(field.id), "#00ffa2");
  assert.ok(scope.isInherited(field));
  scope.setValue(field, "#112233");
  state.setBinding(field, { key: "event.args.color" });
  assert.equal(follow.values.color, "#00ffa2");
  assert.equal(scope.getValue(field.id), "#112233");
  assert.equal(scope.isInherited(field), false);

  const url = state.toURL();
  assert.equal(url.searchParams.get("follow.effect.1.highlight-color"), "#112233");
  assert.equal(url.searchParams.get("bind.follow.effect.1.highlight-color"), "event.args.color");
  state.replace(new URLSearchParams());
  assert.equal(state.toURL().href, widgetURL.href);
  state.replace(importParams("https://example.com/overlay/glowo/" + url.search, widgetURL));
  assert.equal(state.toURL().href, url.href);
  assert.throws(() => importParams("../demo/index.html", widgetURL), /Wrong widget/);
  assert.throws(() => importParams("file:///glowo/index.html", widgetURL), /Wrong widget/);
});

test("disabled events reach the inspector but only enabled events replace the preview", () => {
  const { settings, state } = editor("raid.enabled=false&custom-1.name=Bonus");
  const received = [];
  const triggers = [];
  let cancelled = 0;
  const events = createEventController(settings, state, {
    inspect: (packet) => received.push(packet),
    sync: (play) => triggers.push(play),
    cancelPending: () => cancelled++
  });
  const first = events.displayedPacket();
  const packet = { profileId: "raid" };
  events.receive(packet);
  assert.equal(received[0], packet);
  assert.equal(events.getPacket(), packet);
  assert.equal(events.displayedPacket(), first);
  events.play("raid");
  assert.deepEqual(triggers, []);
  events.play("sub");
  assert.equal(events.selectedId(), "sub");
  events.receive({ eventName: "Bonus" });
  assert.equal(events.selectedId(), "custom-1");
  assert.deepEqual(triggers, [true, true]);
  events.remove(state.profileFor("custom-1"));
  assert.equal(events.selectedId(), "follow");
  assert.equal(cancelled, 1);
});

test("the loading preview coalesces triggers, restores hover and cancels stale playback on mode change", () => {
  for (const switchMode of [false, true]) {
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
    if (switchMode) {
      preview.changeMode("dynamic");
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
          mode: switchMode ? "dynamic" : "static",
          trigger: !switchMode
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
