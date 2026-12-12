import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as glowo from "../../../glowo/assets/events/profiles.js";
import { createEventController } from "../../settings/assets/sidebar/events/controller.js";
import { createFieldScope } from "../../settings/assets/sidebar/events/profile/field-scope.js";
import { importParams } from "../../settings/assets/model/resources.js";
import { describeSettings } from "../../settings/assets/model/schema.js";
import { createSettingsState } from "../../settings/assets/model/state.js";

const widgetURL = new URL("http://127.0.0.1:7474/widgets/glowo/index.html");
const schema = JSON.parse(
  await readFile(new URL("../../../glowo/settings/settings.json", import.meta.url), "utf8")
);

function editor(query = "") {
  const settings = { widgetURL, ...describeSettings(schema, glowo) };
  const state = createSettingsState(settings, new URLSearchParams(query));
  return { settings, state };
}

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
