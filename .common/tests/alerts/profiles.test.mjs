import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as alerts from "../../../alerts/events.js";
import { identity } from "../../../alerts/assets/events/identity.js";
import { connect } from "../../runtime/config.js";
import { describeSettings } from "../../settings/assets/model/schema.js";
import { createSettingsState } from "../../settings/assets/model/state.js";
import { createEventController } from "../../settings/assets/sidebar/events/controller.js";
import { createFieldScope } from "../../settings/assets/sidebar/events/profile/field-scope.js";

const widgetURL = new URL("http://127.0.0.1:7474/widgets/alerts/index.html");
const schema = JSON.parse(await readFile(new URL("../../../alerts/settings/settings.json", import.meta.url)));
const settings = { widgetURL, ...describeSettings(schema, alerts) };
const { model, protocol } = settings;

function editor(query = "") {
  return createSettingsState(settings, new URLSearchParams(query));
}

function action(eventName, args) {
  return protocol.normalize({ type: "widgets.alerts", eventName, args }, "both");
}

test("all built-in previews resolve all four cells and match their respective Twitch events", () => {
  const state = editor();
  assert.equal(state.toURL().href, widgetURL.href);
  for (const spec of schema.eventProfiles.builtIn) {
    const profile = state.profileFor(spec.id);
    const sample = model.sample(profile);
    const values = model.resolve(profile, sample);
    for (let i = 1; i <= 4; i++) {
      assert.notEqual(values["value-" + i], "—", spec.label + " cell " + i);
    }
    const packet = protocol.normalize({ event: { source: "Twitch", type: spec.native }, data: {} }, "native");
    assert.equal(model.match(state.getProfiles(), packet), profile);
    assert.equal(model.match(state.getProfiles(), sample), profile);
  }
});

test("inherited color follows the theme until overridden, bound or reset, per event", () => {
  const state = editor();
  const raid = state.profileFor("raid");
  const scope = createFieldScope(raid);
  const fields = model.fields.map(field => scope.scopeField(field));
  const color = fields.find(field => field.valueKey === "color");
  const theme = fields.find(field => field.valueKey === "theme");
  assert.equal(scope.getValue(color.id), "#b895fa");
  scope.setValue(theme, "board");
  assert.equal(scope.getValue(color.id), "#d8ff3b");
  scope.setValue(color, "#123456");
  scope.setValue(theme, "bubble");
  assert.equal(scope.getValue(color.id), "#123456");
  state.setBinding(color, { key: "event.args.tint" });
  assert.equal(model.resolve(raid, action("Raid", { tint: "#abcdef" })).color, "#abcdef");
  assert.equal(model.resolve(raid, action("Raid", { tint: "invalid" })).color, "#123456");
  scope.setValue(color, color.default);
  assert.equal(scope.getValue(color.id), "#ff8299");
  assert.equal(state.toURL().searchParams.has("raid.color"), false);
  assert.equal(state.profileFor("follow").values.color, null);
});

test("custom event preserves literal headings, nested values, cleared bindings and dormant cells", () => {
  const state = editor();
  const profile = model.add(state.getProfiles());
  profile.name = "Golden reward";
  Object.assign(profile.values, {
    details: "4", "title-1": "{channel}", "value-2": "Fixed", "title-4": "Bonus", "value-4": "No bonus"
  });
  model.setBinding(profile, "title-1", { key: "event.args.amount" });
  model.setBinding(profile, "title-1", undefined);
  model.setBinding(profile, "value-2", undefined);
  model.setBinding(profile, "value-4", { key: "event.args.prizes.0.bonus" });
  profile.values.details = "2";
  const url = state.toURL();
  assert.equal(url.searchParams.get("bind.custom-1.value-2"), "");
  assert.equal(url.searchParams.has("bind.custom-1.title-1"), false);
  state.replace(url.searchParams);
  const packet = action("golden REWARD", { amount: 0, message: "ignored", prizes: [{ bonus: false }] });
  const restored = model.match(state.getProfiles(), packet);
  assert.equal(restored.values.details, "2");
  restored.values.details = "4";
  const style = model.resolve(restored, packet);
  assert.equal(style["title-1"], "{channel}");
  assert.equal(style["value-1"], "0");
  assert.equal(style["value-2"], "Fixed");
  assert.equal(style["title-4"], "Bonus");
  assert.equal(style["value-4"], "false");
  assert.equal(model.resolve(restored, action(profile.name, {}))["value-4"], "No bonus");
  assert.equal(state.profileFor("raid").bindings["value-1"].key, "viewers");
});

test("binding a choice accepts only available options and clamps numeric settings", () => {
  const state = editor("bind.sub.details=event.args.count&bind.sub.padding=event.args.pad&bind.sub.theme=event.args.theme");
  const profile = state.profileFor("sub");
  const style = model.resolve(profile, action("Sub", { count: 4, pad: 999, theme: "board" }));
  assert.equal(style.details, "4");
  assert.equal(style.padding, 24);
  assert.equal(style.theme, "board");
  const fallback = model.resolve(profile, action("Sub", { count: 3, pad: "abc", theme: "unknown" }));
  assert.equal(fallback.details, "2");
  assert.equal(fallback.padding, 9);
  assert.equal(fallback.theme, "lilac");
});

test("the shared socket routes native and Action frames without playing disabled events", () => {
  const state = editor("follow.enabled=false");
  const changes = [];
  const events = createEventController(settings, state, {
    inspect() {},
    sync(trigger = false) {
      changes.push([events.selectedId(), trigger]);
    }
  });
  assert.equal(events.selectedId(), "sub");
  events.focus(state.profileFor("raid"));
  let socket;
  class Socket extends EventTarget {
    constructor(url) {
      super();
      assert.equal(url, "ws://127.0.0.1:8080/");
      socket = this;
    }
    send(message) {
      assert.deepEqual(JSON.parse(message).events.Twitch, schema.eventProfiles.builtIn.map(spec => spec.native));
    }
    receive(packet) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(packet) }));
    }
    close() {}
  }
  const stop = connect({ protocol, source: "both", onPacket: events.receive, onStatus() {} }, Socket);
  socket.dispatchEvent(new Event("open"));
  socket.receive({ event: { source: "Twitch", type: "Raid" }, data: {
    raider: { name: "Viewer", login: "viewer_1" }, viewers: 813
  } });
  const packet = events.displayedPacket();
  assert.equal(model.resolve(state.profileFor("raid"), packet)["value-1"], "813");
  assert.equal(identity(state.profileFor("raid"), packet).url, "https://twitch.tv/viewer_1");
  socket.receive({ type: "widgets.alerts", eventName: "Follow", args: {} });
  assert.equal(events.getPacket().eventName, "Follow");
  assert.equal(events.displayedPacket(), packet);
  socket.receive({ type: "widgets.alerts", eventName: "Bits", args: { bits: 5 } });
  stop();
  socket.receive({ type: "widgets.alerts", eventName: "Sub", args: {} });
  assert.deepEqual(changes, [["raid", false], ["raid", true], ["bits", true]]);
  assert.equal(state.toURL().search, "?follow.enabled=false");
});

test("anonymous or unusable accounts have no QR destination", () => {
  const bits = editor().profileFor("bits");
  const anonymous = identity(bits, action("Bits", { isAnonymous: true, login: "test", userId: 7 }));
  assert.equal(anonymous.name, "Anonymous");
  assert.equal(anonymous.url, "");
  assert.equal(anonymous.meta, "");
  assert.equal(identity(bits, action("Bits", { login: "bad/path" })).url, "");
  assert.equal(identity(bits, action("Bits", { displayName: "Nickname" })).url, "");
  assert.equal(identity(bits, action("Bits", { avatarUrl: "file:///test" })).avatar, "");
});

test("only numeric quantities count up, leaving codes and user IDs intact", () => {
  const state = editor("custom-1.name=Bonus&bind.custom-1.value-3=event.args.score");
  const profile = state.profileFor("custom-1");
  const packet = action("Bonus", { amount: 75, message: "00042", score: 850, userId: 1234 });
  assert.deepEqual([...model.counters(profile, packet)], [1, 3]);
  assert.equal(model.resolve(profile, packet)["value-2"], "00042");
});

test("the wide switch and its independent message and visibility bindings survive import", () => {
  const state = editor("raid.details=4");
  const raid = state.profileFor("raid");
  const scope = createFieldScope(raid);
  const fields = model.fields.map(field => scope.scopeField(field));
  const section = fields.find(field => field.valueKey === "show-details");
  const details = section.children.fields.find(field => field.valueKey === "details");
  const wide = details.children.fields.find(field => field.valueKey === "wide");
  const message = wide.children.fields[0];
  const rule = { key: "event.args.chat.text", op: "ifNotEmpty" };
  assert.equal(raid.values.wide, false);
  state.setBinding(wide, rule);
  assert.equal(raid.values.wide, true);
  state.setBinding(message, { key: "event.args.chat.text" });
  scope.setValue(message, "Fallback");
  const url = state.toURL();
  assert.equal(url.searchParams.get("bind.raid.wide"), '["event.args.chat.text","ifNotEmpty"]');
  assert.equal(url.searchParams.get("bind.raid.message"), "event.args.chat.text");
  state.replace(url.searchParams);
  const restored = state.profileFor("raid");
  const resolve = text => model.resolve(restored, action("Raid", { chat: { text } }));
  assert.deepEqual(model.getBinding(restored, "wide"), rule);
  assert.equal(resolve("Hello").message, "Hello");
  assert.equal(resolve("Hello").wide, true);
  for (const empty of [null, undefined, "", "  \n "]) {
    assert.equal(resolve(empty).wide, false);
    assert.equal(resolve(empty).message, "Fallback");
  }
  for (const value of [0, false, 10, "text"]) {
    assert.equal(resolve(value).wide, true);
    assert.equal(resolve(value).message, String(value));
  }
  restored.values.wide = false;
  assert.equal(resolve("Hello").wide, false);
  assert.deepEqual(model.getBinding(restored, "wide"), rule);
  assert.equal(state.profileFor("follow").values.wide, false);
  restored.values.wide = true;
  model.setBinding(restored, "wide", { ...rule, op: "ifEmpty" });
  assert.equal(resolve("").wide, true);
  assert.equal(resolve("ok").wide, false);
  model.setBinding(restored, "wide", undefined);
  assert.equal(state.toURL().searchParams.has("bind.raid.wide"), false);
});

test("profile conditions reject unsafe paths and unsupported operators", () => {
  for (const token of ['["event.__proto__.text","ifEmpty"]', '["message","run"]', '["message","equals"]', 'bad']) {
    const state = editor(new URLSearchParams({ "bind.raid.wide": token }));
    assert.equal(model.getBinding(state.profileFor("raid"), "wide"), undefined);
    assert.equal(state.toURL().searchParams.has("bind.raid.wide"), false);
  }
});

test("position and radius changes stay local to the configured event", () => {
  const state = editor("raid.position=top-right&raid.top-offset=17&raid.side-offset=30&raid.radius=0&bind.raid.radius=event.args.rounding");
  const raid = state.profileFor("raid");
  assert.equal(raid.values.radius, 0);
  assert.equal(model.resolve(raid, action("Raid", { rounding: 80 })).radius, 48);
  assert.equal(state.profileFor("follow").values.radius, 34);
  state.replace(state.toURL().searchParams);
  const values = state.profileFor("raid").values;
  assert.equal(values.position, "top-right");
  assert.equal(values["top-offset"], 17);
  assert.equal(values["side-offset"], 30);
});

test("all three cards share a single nickname, avatar and binding per event, including after import", () => {
  const state = editor("raid.show-event=false");
  const raid = state.profileFor("raid");
  const scope = createFieldScope(raid);
  const fields = model.fields.map(field => scope.scopeField(field));
  const child = (card, key) => fields.find(field => field.valueKey === "show-" + card)
    .children.fields.find(field => field.valueKey === key);
  for (const [key, value] of [["nickname", "Viewer"], ["avatar-url", "https://example.org/avatar.png"]]) {
    const peers = ["event", "details", "profile"].map(card => child(card, key));
    assert.equal(new Set(peers.map(field => field.id)).size, 3);
    scope.setValue(peers[1], value);
    state.setBinding(peers[2], { key: "event.args." + key });
    for (const peer of peers) {
      assert.equal(scope.getValue(peer.id), value);
      assert.equal(model.getBinding(raid, scope.keyFor(peer.id)).key, "event.args." + key);
    }
    assert.equal(state.profileFor("follow").values[key], "");
  }
  const params = state.toURL().searchParams;
  assert.equal(params.has("raid.details-nickname"), false);
  assert.equal(params.has("bind.raid.profile-avatar-url"), false);
  state.replace(params);
  const restored = state.profileFor("raid");
  const packet = action("Raid", { nickname: "Bound", "avatar-url": "https://example.org/bound.png" });
  const result = model.resolveAlert(restored, packet);
  assert.equal(result.sequence.event, false);
  assert.equal(result.user.name, "Bound");
  assert.equal(result.user.avatar, "https://example.org/bound.png");
  const fallback = model.resolveAlert(restored, action("Raid", {})).user;
  assert.equal(fallback.name, "Viewer");
  assert.equal(fallback.avatar, "https://example.org/avatar.png");
});

test("QR link, date, ID and reveal settings work with or without a Twitch login", () => {
  const state = editor(new URLSearchParams({
    "sub.qr": "mosaic", "sub.show-event": "false", "sub.show-details": "false",
    "sub.profile-url": "https://example.org/fallback", "sub.profile-date": "Today", "sub.profile-id": "001",
    "bind.sub.profile-url": "event.args.link", "bind.sub.profile-date": "event.args.date",
    "bind.sub.profile-id": "event.args.id"
  }));
  state.replace(state.toURL().searchParams);
  const sub = state.profileFor("sub");
  const resolve = args => model.resolveAlert(sub, action("Sub", args));
  const result = resolve({ link: "https://example.org/name?a=1&b=2", date: "2025-04-15", id: 0 });
  assert.equal(result.user.url, "https://example.org/name?a=1&b=2");
  assert.equal(result.user.meta, "04.2025  ·  ID 0");
  assert.equal(result.style.qr, "mosaic");
  assert.equal(result.sequence.duration, 8850);
  const fallback = resolve({ link: "  " });
  assert.equal(fallback.user.url, "https://example.org/fallback");
  assert.equal(fallback.user.meta, "Today  ·  ID 001");
  for (const link of ["javascript:alert(1)", "https://user:pass@example.org", "https://example.org/" + "a".repeat(360)]) {
    assert.equal(resolve({ link }).sequence.duration, 0);
  }
  const anonymous = resolve({ isAnonymous: true, login: "viewer" });
  assert.equal(anonymous.sequence.duration, 0);
  assert.equal(anonymous.user.meta, "");
});

test("stage gates and sizes use the same event data for preview and live alerts", () => {
  const state = editor(new URLSearchParams({
    "raid.event-width": "600", "raid.details-height": "480", "raid.profile-height": "510",
    "bind.raid.details-width": "event.args.width",
    "bind.raid.show-details": JSON.stringify(["event.args.message", "ifNotEmpty"])
  }));
  state.replace(state.toURL().searchParams);
  const raid = state.profileFor("raid");
  for (const message of [null, "Hello"]) {
    const packet = action("Raid", { message, login: "viewer", width: 720 });
    const { sequence, style } = model.resolveAlert(raid, packet);
    assert.equal(sequence.duration, message ? 13000 : 11250);
    assert.equal(model.previewTiming(raid, packet).duration, sequence.duration);
    assert.equal(style["event-width"], 600);
    assert.equal(style["event-height"], null);
    assert.equal(style["details-width"], 720);
    assert.equal(style["details-height"], 480);
    assert.equal(style["profile-height"], 510);
  }
  raid.values["show-details"] = false;
  assert.equal(model.previewTiming(raid, action("Raid", { message: "Hello" })).duration, 3170);
  raid.enabled = false;
  assert.equal(model.previewTiming(raid, model.sample(raid)).duration, 0);
});

test("QR date formatting stays with the event and survives sharing the OBS URL", () => {
  const state = editor();
  const follow = state.profileFor("follow");
  const scope = createFieldScope(follow);
  const qr = scope.scopeField(model.fields.find(field => field.id === "show-profile"));
  const date = qr.children.fields.find(field => field.valueKey === "profile-date");
  assert.equal(date.children, undefined);
  assert.equal(date.defaultDateFormat, "MM.YYYY");
  assert.equal(state.toURL().search, "");
  const binding = { key: "event.args.targetPreviousActive", dateFormat: "YYYY-mm-DD HH:ss", timeZone: "UTC" };
  state.setBinding(date, binding);
  const args = { login: "viewer", targetPreviousActive: "2026-12-16T22:17:15.766979+01:00", userId: "001" };
  const packet = action("Follow", args);
  const read = () => model.resolveAlert(state.profileFor("follow"), packet).user.meta;
  assert.equal(read(), "2026-12-16 21:15  ·  ID 001");
  const url = state.toURL();
  assert.equal(url.searchParams.get("bind.follow.profile-date"), "event.args.targetPreviousActive|YYYY-mm-DD HH:ss|UTC");
  assert.equal(url.searchParams.has("follow.profile-date-format"), false);
  assert.equal(url.searchParams.has("follow.profile-time-zone"), false);
  assert.doesNotMatch(url.href, /2026-12-16|viewer/);
  state.replace(url.searchParams);
  assert.equal(read(), "2026-12-16 21:15  ·  ID 001");
  assert.deepEqual(model.getBinding(state.profileFor("follow"), "profile-date"), binding);
  assert.deepEqual(model.getBinding(state.profileFor("raid"), "profile-date"), { key: "event.args.createdAt" });
  assert.deepEqual(packet.data.args, args);
});

test("QR timestamps accept fractional seconds, source offsets, UTC and named time zones", () => {
  const state = editor("bind.follow.profile-date=event.args.createdAt");
  const profile = state.profileFor("follow");
  const render = createdAt => model.resolveAlert(profile, action("Follow", { login: "viewer", createdAt })).user.meta;
  const prior = "2026-12-16T22:17:15.766979+01:00";
  const created = "2023-02-04T18:33:04Z";
  assert.equal(render(prior), "12.2026");
  profile.bindings["profile-date"].dateFormat = "YYYY-MM-DD HH:mm:ss.SSS";
  assert.equal(render(prior), "2026-12-16 22:17:15.766");
  profile.bindings["profile-date"].timeZone = "UTC";
  assert.equal(render(prior), "2026-12-16 21:17:15.766");
  profile.bindings["profile-date"].dateFormat = "DD.MM.YYYY HH:mm:ss";
  profile.bindings["profile-date"].timeZone = "Europe/Warsaw";
  assert.equal(render(created), "04.02.2023 19:33:04");
  assert.equal(render("2023-07-04T18:33:04Z"), "04.07.2023 20:33:04");
  assert.equal(render("2024-12-31T23:00:00Z"), "01.01.2025 00:00:00");
  profile.bindings["profile-date"].timeZone = "+05:30";
  assert.equal(render(created), "05.02.2023 00:03:04");
  profile.bindings["profile-date"].timeZone = "-04:00";
  assert.equal(render("2024-03-01T01:00:00Z"), "29.02.2024 21:00:00");
  assert.equal(render("2024-03-01"), "01.03.2024 00:00:00");
  assert.equal(render("2024-03-01T01:00:00"), "01.03.2024 01:00:00");
  for (const zone of ["No/Such_Zone", "+05:75", "+24:00", ""]) {
    profile.bindings["profile-date"].timeZone = zone;
    assert.equal(render(prior), "16.12.2026 22:17:15");
  }
});

test("QR date format applies to native metadata and typed dates and preserves text fallbacks", () => {
  const state = editor("bind.follow.profile-date=event.args.date");
  const profile = state.profileFor("follow");
  const render = date => model.resolveAlert(profile, action("Follow", { date, login: "viewer" })).user.meta;
  profile.bindings["profile-date"].dateFormat = "DD.MM.YY HH:mm";
  profile.bindings["profile-date"].timeZone = "Europe/Warsaw";
  assert.equal(render("Today"), "Today");
  assert.equal(render("2023-02-29"), "2023-02-29");
  assert.equal(render("2024-02-29T25:00:00Z"), "2024-02-29T25:00:00Z");
  assert.equal(render(undefined), "");
  const native = protocol.normalize({ event: { source: "Twitch", type: "Follow" },
    data: { targetUser: { login: "viewer", createdAt: "2023-02-04T18:33:04Z" } } }, "native");
  assert.equal(model.resolveAlert(profile, native).user.meta, "04.02.23 19:33");
  profile.values["profile-date"] = "2022-10-04T13:02:01Z";
  assert.equal(render("  "), "04.10.22 15:02");
  delete profile.bindings["profile-date"].dateFormat;
  assert.equal(render(null), "10.2022");
  profile.bindings["profile-date"].dateFormat = "";
  profile.values["profile-date"] = "";
  assert.equal(model.resolveAlert(profile, native).user.meta, "2023-02-04T18:33:04Z");
});

test("every QR date defaults to createdAt and clearing it persists for just that event", () => {
  const state = editor();
  const custom = model.add(state.getProfiles());
  for (const profile of state.getProfiles()) {
    assert.deepEqual(model.getBinding(profile, "profile-date"), { key: "event.args.createdAt" });
    const packet = action(profile.name, { login: "viewer", createdAt: "2023-02-04T18:33:04Z", accountCreatedAt: "2019-01-03" });
    assert.equal(model.resolveAlert(profile, packet).user.meta, "02.2023");
  }
  custom.values["profile-date"] = "Today";
  model.setBinding(custom, "profile-date", undefined);
  const url = state.toURL();
  assert.equal(url.searchParams.get("bind.custom-1.profile-date"), "");
  state.replace(url.searchParams);
  const restored = state.profileFor(custom.id);
  assert.equal(model.getBinding(restored, "profile-date"), undefined);
  assert.equal(model.resolveAlert(restored, model.sample(restored)).user.meta, "Today  ·  ID 12874632");
  assert.equal(model.getBinding(state.profileFor("follow"), "profile-date").key, "event.args.createdAt");
});

test("date bindings format each text destination independently and preserve raw input and conditions", () => {
  const state = editor();
  const profile = state.profileFor("follow");
  const key = "event.args.createdAt";
  const timestamp = "2023-02-04T18:33:04Z";
  const packet = action("Follow", { login: "viewer", createdAt: timestamp });
  model.setBinding(profile, "title-1", { key, dateFormat: "YYYY" });
  model.setBinding(profile, "value-1", { key, dateFormat: "DD.MM.YYYY HH:mm", timeZone: "Europe/Warsaw" });
  model.setBinding(profile, "value-2", { key, dateFormat: "HH:mm:ss", timeZone: "+05:30" });
  model.setBinding(profile, "message", { key, dateFormat: "" });
  model.setBinding(profile, "nickname", { key, dateFormat: "HH:mm", timeZone: "UTC" });
  model.setBinding(profile, "profile-date", { key, dateFormat: "YYYY-MM-DD" });
  model.setBinding(profile, "wide", { key, op: "equals", value: timestamp });
  profile.values.wide = true;
  profile.values["value-1"] = "No date";
  const url = state.toURL();
  state.replace(url.searchParams);
  const restored = state.profileFor("follow");
  const { style, user } = model.resolveAlert(restored, packet);
  assert.equal(style["title-1"], "2023");
  assert.equal(style["value-1"], "04.02.2023 19:33");
  assert.equal(style["value-2"], "00:03:04");
  assert.equal(style.wide, true);
  assert.equal(style.message, timestamp);
  assert.equal(user.name, "18:33");
  assert.equal(user.meta, "2023-02-04");
  assert.equal(model.resolve(restored, action("Follow", {}))["value-1"], "No date");
  assert.equal(packet.data.args.createdAt, timestamp);
  model.setBinding(restored, "value-1", { key: "event.args.login" });
  assert.equal(model.resolve(restored, packet)["value-1"], "viewer");
  assert.equal(model.getBinding(restored, "value-1").dateFormat, undefined);
});

test("old QR date URLs migrate to one editable binding and keep the same output", () => {
  const state = editor(new URLSearchParams({
    "bind.follow.profile-date": "event.args.targetPreviousActive",
    "follow.profile-date-format": "YYYY-MM-DD HH:mm:ss", "follow.profile-time-zone": "UTC"
  }));
  const url = state.toURL();
  assert.equal(url.searchParams.get("bind.follow.profile-date"), "event.args.targetPreviousActive|YYYY-MM-DD HH:mm:ss|UTC");
  assert.equal(url.searchParams.has("follow.profile-date-format"), false);
  assert.equal(url.searchParams.has("follow.profile-time-zone"), false);
  state.replace(url.searchParams);
  const profile = state.profileFor("follow");
  assert.equal(model.resolveAlert(profile, model.sample(profile)).user.meta, "2026-12-16 21:17:15  ·  ID 12874632");
  assert.equal(state.toURL().href, url.href);
});

test("typed QR labels in existing links stay fixed while new fallbacks retain createdAt", () => {
  const state = editor(new URLSearchParams({
    "follow.profile-date": "Today",
    "sub.profile-date": "2023-02-04T18:33:04Z",
    "sub.profile-date-format": "YYYY-MM-DD"
  }));
  state.profileFor("raid").values["profile-date"] = "Unknown";
  state.replace(state.toURL().searchParams);
  const render = (id, args) => model.resolve(state.profileFor(id), action(id, args))["profile-date"];
  const args = { createdAt: "2020-03-05T05:23:02Z" };
  assert.equal(render("follow", args), "Today");
  assert.equal(render("sub", args), "2023-02-04");
  assert.equal(render("raid", args), "03.2020");
  assert.equal(render("raid", {}), "Unknown");
});
