import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { connect } from "../../runtime/config.js";
import { describeSettings } from "../../settings/assets/model/schema.js";
import { createSettingsState } from "../../settings/assets/model/state.js";
import { createEventController } from "../../settings/assets/sidebar/events/controller.js";
import * as alerts from "../../../alerts/events.js";
import * as glowo from "../../../glowo/assets/events/profiles.js";

function openSocket(protocol, source, onPacket) {
  let socket;
  const requests = [];
  class Socket extends EventTarget {
    constructor() {
      super();
      socket = this;
    }
    send(text) {
      requests.push(JSON.parse(text));
    }
    receive(frame) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(frame) }));
    }
    close() {}
  }
  const stop = connect({ protocol, source, onPacket, onStatus() {} }, Socket);
  socket.dispatchEvent(new Event("open"));
  return { socket, requests, stop };
}

function custom(data) {
  return { event: { source: "General", type: "Custom" }, data };
}

const native = { event: { source: "Twitch", type: "Follow" }, data: { isTest: true } };
const args = {
  __source: 101, isTest: true, triggerName: "Follow", user: "Viewer", userName: "viewer",
  userId: "0012", isSubscribed: false, "broadcasterChannel.title": "Тест", color: "#FFEEDD"
};

for (const [widget, adapter] of Object.entries({ alerts, glowo })) {
  const root = new URL("../../../" + widget + "/", import.meta.url);
  const schema = JSON.parse(await readFile(new URL("settings/settings.json", root), "utf8"));
  const settings = { ...describeSettings(schema, adapter), widgetURL: new URL("index.html", root) };
  const { model, protocol } = settings;
  const follow = { type: "widgets." + widget, eventName: "Follow", args };
  const twitch = schema.eventProfiles.builtIn.map(profile => profile.native);

  test(widget + " subscribes only to the selected sources and filters unsolicited frames", () => {
    for (const [source, events, expected] of [
      ["action", { General: ["Custom"] }, ["Action"]],
      ["both", { Twitch: twitch, General: ["Custom"] }, ["Native", "Action"]],
      ["native", { Twitch: twitch }, ["Native"]]
    ]) {
      const received = [];
      const { socket, requests, stop } = openSocket(protocol, source, packet => received.push(packet.source));
      assert.deepEqual(requests, [{ request: "Subscribe", id: follow.type, events }]);
      socket.receive(native);
      socket.receive(custom({ data: JSON.stringify(follow) }));
      stop();
      socket.receive(custom(follow));
      assert.deepEqual(received, expected);
    }
  });

  test(widget + " routes broadcast strings, JSON and direct packets to the same inspector and profile", () => {
    const state = createSettingsState(settings, new URLSearchParams("source=action&bind.follow.color=event.args.color"));
    const inspected = [];
    const triggered = [];
    const controller = createEventController(settings, state, {
      inspect: packet => inspected.push(packet.data),
      sync(trigger) {
        if (trigger) {
          triggered.push(controller.selectedId());
        }
      }
    });
    const { socket, stop } = openSocket(protocol, "action", controller.receive);
    const frames = [custom({ data: JSON.stringify(follow) }), custom(JSON.stringify(follow)), custom(follow), follow];
    for (const frame of frames) {
      socket.receive(frame);
    }
    stop();
    assert.deepEqual(inspected, frames.map(() => follow));
    assert.deepEqual(triggered, frames.map(() => "follow"));
    const packet = controller.displayedPacket();
    const profile = model.match(state.getProfiles(), packet);
    assert.equal(model.resolve(profile, packet).color, "#ffeedd");
    if (widget === "alerts") {
      const { user } = model.resolveAlert(profile, packet);
      assert.equal(user.name, args.user);
      assert.equal(user.url, "https://twitch.tv/viewer");
    }
  });

  test(widget + " ignores unrelated custom events, invalid JSON and nested native events", () => {
    const received = [];
    const { socket, stop } = openSocket(protocol, "both", packet => received.push(packet));
    const other = widget === "alerts" ? "widgets.glowo" : "widgets.alerts";
    for (const data of [null, [], 42, "plain text", { data: "{" }, { data: "null" }, native,
      custom(follow), { ...follow, type: other }, { ...follow, args: [] }]) {
      socket.receive(custom(data));
    }
    socket.receive({ event: { source: "General", type: "Other" }, data: follow });
    socket.receive({ event: { source: "Other", type: "Custom" }, data: follow });
    socket.receive(custom({ data: JSON.stringify({ ...follow, args: { text: "a".repeat(65536) } }) }));
    socket.receive(custom(follow));
    stop();
    assert.deepEqual(received.map(packet => packet.data), [follow]);
  });
}
