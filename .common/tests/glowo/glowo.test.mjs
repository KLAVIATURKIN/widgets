import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { bindingAllowed, connect } from "../../runtime/config.js";
import { createEventProfiles } from "../../../glowo/assets/events/profiles.js";
import { glowAlpha } from "../../../glowo/assets/render/geometry/glow-field.js";

const schema = JSON.parse(await readFile(new URL("../../../glowo/settings/settings.json", import.meta.url), "utf8"));
const model = createEventProfiles(schema);

test("glowo keeps its runtime assets beside the two entry files and the existing settings folder", async () => {
  const folder = new URL("../../../glowo/", import.meta.url);
  assert.deepEqual((await readdir(folder)).sort(), ["assets", "index.html", "index.js", "settings"]);
  const html = await readFile(new URL("index.html", folder), "utf8");
  const stylesheet = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  assert.equal(stylesheet, "assets/styles/widget.css");
  await readFile(new URL(stylesheet, folder), "utf8");
});

test("glowo profiles default to four enabled events without URL settings", () => {
  const params = new URLSearchParams();
  const profiles = model.read(params);
  assert.deepEqual(profiles.map(profile => profile.name), ["Follow", "Sub", "ReSub", "Raid"]);
  assert.ok(profiles.every(profile => profile.enabled));
  model.write(params, profiles);
  assert.equal(params.toString(), "");
});

test("numeric effect fields use the shared scrub control and their own units", () => {
  const numeric = model.fields.filter(field => field.format === "number");
  assert.deepEqual(numeric.map(({ id, slider, unit, step }) => ({ id, slider, unit, step })), [
    { id:"duration", slider:true, unit:"s", step:0.1 },
    { id:"brightness", slider:true, unit:"%", step:1 },
    { id:"depth", slider:true, unit:"%", step:1 }
  ]);
});

test("dimming defaults to black at 15 percent and persists independently per event", () => {
  const values = new URLSearchParams();
  const profiles = model.read(values);
  const custom = model.add(profiles);
  for (const profile of profiles) {
    assert.equal(profile.values.dimming, true);
    assert.equal(profile.values["dimming-opacity"], 15);
    assert.equal(profile.values["dimming-color"], "#000000");
  }

  const raid = profiles.find(profile => profile.id === "raid");
  raid.values.dimming = false;
  raid.values["dimming-opacity"] = 25;
  raid.values["dimming-color"] = "#112233";
  custom.values["dimming-opacity"] = 0;
  model.write(values, profiles);
  assert.equal(values.get("raid.dimming"), "false");
  assert.equal(values.get("raid.dimming-opacity"), "25");
  assert.equal(values.get("raid.dimming-color"), "#112233");
  assert.equal(values.get(custom.id + ".dimming-opacity"), "0");
  assert.equal(values.has("follow.dimming"), false);
  assert.deepEqual(model.read(new URLSearchParams(values.toString())), profiles);

  const reset = model.read(new URLSearchParams());
  model.write(values, reset);
  assert.equal(values.toString(), "");
});

test("dimming imports validate opacity and color without changing glow bindings", () => {
  const params = new URLSearchParams({
    "raid.dimming-opacity":"200", "raid.dimming-color":"red",
    "bind.raid.color":"event.args.color"
  });
  const raid = model.read(params).find(profile => profile.id === "raid");
  const style = model.resolve(raid, model.sample(raid));
  assert.equal(style.dimming, true);
  assert.equal(style["dimming-opacity"], 100);
  assert.equal(style["dimming-color"], "#000000");
  assert.equal(style.color, "#7fc8ff");
});

test("profile names, active switches, values and bindings survive URL round trips", () => {
  const profiles = model.read(new URLSearchParams());
  profiles[0].enabled = false;
  profiles[1].values.brightness = 77;
  const custom = model.add(profiles);
  assert.equal(model.nameAvailable("raid", profiles, custom.id), false);
  assert.equal(model.nameAvailable("  ", profiles, custom.id), false);
  custom.name = "Golden Reward";
  custom.values.color = "#aa7744";
  model.setBinding(custom, "color", { key:"event.args.color" });
  const params = new URLSearchParams("host=127.0.0.2");
  model.write(params, profiles);
  assert.equal(params.get("host"), "127.0.0.2");
  assert.deepEqual(model.read(params), profiles);
  assert.equal(model.match(profiles, { eventName:" golden reward " }), custom);
});

test("flat URLs show each changed setting; legacy links migrate without data loss", () => {
  const params = new URLSearchParams("host=127.0.0.2");
  params.set("eventProfiles", JSON.stringify([
    { id:"raid", enabled:false, values:{ color:"#ffd28c", depth:18 }, bindColor:"event.args.color" },
    { id:"custom-4", name:"A+B #4 & guests", values:{ duration:1.2 } }
  ]));
  const profiles = model.read(params);
  model.write(params, profiles);
  assert.equal(params.has("eventProfiles"), false);
  assert.equal(params.get("raid.enabled"), "false");
  assert.equal(params.get("raid.color"), "#ffd28c");
  assert.equal(params.get("raid.depth"), "18");
  assert.equal(params.get("bind.raid.color"), "event.args.color");
  assert.equal(params.get("custom-4.name"), "A+B #4 & guests");
  assert.equal(params.get("custom-4.duration"), "1.2");
  assert.equal(params.get("host"), "127.0.0.2");
  assert.equal(params.has("follow.duration"), false);
  assert.deepEqual(model.read(new URLSearchParams(params.toString())), profiles);

  profiles.pop();
  model.write(params, profiles);
  assert.equal(params.has("custom-4.name"), false);
  assert.equal(params.has("custom-4.duration"), false);
});

test("flat imports respect explicit precedence, limits, and safe paths", () => {
  const params = new URLSearchParams({
    eventProfiles:JSON.stringify([{ id:"raid", values:{ depth:18 }, enabled:false }]),
    "raid.depth":"1000", "raid.enabled":"true", "raid.color":"red", "bind.raid.color":"event.constructor",
    "custom-1.name":"Raid", "custom-2.name":"Golden Reward", "custom-3.name":"golden reward",
    "custom-2.duration":"-2", "custom-4.brightness":"12"
  });
  const result = model.read(params);
  assert.equal(result.length, 5);
  assert.equal(result[3].enabled, true);
  assert.equal(result[3].values.depth, 35);
  assert.equal(result[3].values.color, "#69a3ff");
  assert.equal(model.getBinding(result[3], "color"), undefined);
  assert.equal(result[4].values.duration, 0.5);
  assert.equal(result[4].name, "Golden Reward");
});

test("invalid imported profiles are skipped and unsafe bindings and settings fall back", () => {
  const params = new URLSearchParams();
  params.set("eventProfiles", JSON.stringify([
    { id:"follow", values:{ brightness:100000, duration:"infinite", color:"red" }, bindColor:"event.args.constructor" },
    { id:"custom-1", name:"Raid" },
    { id:"custom-2", name:"My Event", enabled:false },
    { id:"custom-3", name:"my event" },
    { id:"invalid", name:"Another" }
  ]));
  const profiles = model.read(params);
  assert.equal(profiles.length, 5);
  assert.equal(profiles[0].values.brightness, 100);
  assert.equal(profiles[0].values.duration, 3);
  assert.equal(profiles[0].values.color, "#63e6b9");
  assert.equal(model.getBinding(profiles[0], "color"), undefined);
  assert.equal(profiles.at(-1).name, "My Event");
  assert.equal(profiles.at(-1).enabled, false);
  assert.equal(model.read(new URLSearchParams("eventProfiles=bad")).length, 4);
  while (model.add(profiles)) {}
  assert.equal(profiles.length, 4 + model.maxCustom);
});

test("native and Action formats route to their profiles and honor source mode", () => {
  const profiles = model.read(new URLSearchParams());
  for (const name of ["Follow", "Sub", "ReSub", "Raid"]) {
    const native = { event:{ source:"Twitch", type:name }, data:{} };
    assert.equal(model.match(profiles, model.protocol.normalize(native, "native")).name, name);
    assert.equal(model.protocol.normalize(native, "action"), null);
  }
  assert.equal(model.protocol.normalize({ event:{ source:"Twitch", type:"RaidSend" }, data:{} }, "both"), null);
  const action = { type:"widgets.glowo", eventName:"raid", args:{ color:"#AABBCC" } };
  assert.equal(model.match(profiles, model.protocol.normalize(action, "action")).name, "Raid");
  assert.equal(model.protocol.normalize(action, "native"), null);
  assert.equal(model.protocol.normalize({ ...action, args:[] }, "both"), null);
  assert.equal(model.protocol.normalize({ ...action, type:"widgets.demo" }, "both"), null);
});

test("color bindings accept hex by default and retain fallback", () => {
  assert.equal(bindingAllowed({ type:"color" }, "#aaccee"), true);
  assert.equal(bindingAllowed({ type:"color", variable:false }, "#aaccee"), false);
  assert.equal(bindingAllowed({ type:"color", variable:true }, "#aaccee"), true);
  assert.equal(bindingAllowed({ type:"color", variable:true }, "pink"), false);
  const profiles = model.read(new URLSearchParams());
  const profile = profiles[0];
  model.setBinding(profile, "color", { key:"event.args.color" });
  const packet = color => model.protocol.normalize({ type:"widgets.glowo", eventName:"Follow", args:{ color } });
  assert.equal(model.resolve(profile, packet("#A1B2C3")).color, "#a1b2c3");
  assert.equal(model.resolve(profile, packet("red")).color, profile.values.color);
  assert.equal(model.resolve(profile, undefined).color, profile.values.color);
});

test("glow and dimming bindings round-trip and fall back independently", () => {
  const params = new URLSearchParams("raid.color=%23aabbcc&raid.dimming-color=%23112233");
  const profiles = model.read(params), raid = profiles.find(profile => profile.id === "raid");
  model.setBinding(raid, "color", { key:"event.args.glowColor" });
  model.setBinding(raid, "dimming-color", { key:"event.args.shade" });
  model.setBinding(raid, "depth", { key:"event.args.depth" });
  model.write(params, profiles);
  assert.equal(params.get("bind.raid.color"), "event.args.glowColor");
  assert.equal(params.get("bind.raid.dimming-color"), "event.args.shade");
  assert.equal(params.has("bind.raid.depth"), false);
  assert.deepEqual(model.read(params), profiles);

  const first = model.protocol.normalize({
    type:"widgets.glowo", eventName:"Raid", args:{ glowColor:"#FFEEDD", shade:"red" }
  });
  const second = model.protocol.normalize({
    type:"widgets.glowo", eventName:"Raid", args:{ shade:"#33DD77" }
  });
  assert.equal(model.resolve(raid, first).color, "#ffeedd");
  assert.equal(model.resolve(raid, first)["dimming-color"], "#112233");
  assert.equal(model.resolve(raid, second).color, "#aabbcc");
  assert.equal(model.resolve(raid, second)["dimming-color"], "#33dd77");

  model.setBinding(raid, "dimming-color", undefined);
  model.write(params, profiles);
  assert.equal(params.has("bind.raid.dimming-color"), false);
  assert.equal(params.get("bind.raid.color"), "event.args.glowColor");
});

test("glowo WebSocket subscribes to its four native events and custom broadcasts in Both mode", () => {
  let socket;
  class MockSocket extends EventTarget {
    constructor(url) { super(); this.url = url; socket = this; }
    send(data) { this.subscription = JSON.parse(data); }
    close() {}
  }
  const received = [];
  const stop = connect({ source:"both", protocol:model.protocol, onStatus() {}, onPacket:packet => received.push(packet) }, MockSocket);
  socket.dispatchEvent(new Event("open"));
  assert.equal(socket.url, "ws://127.0.0.1:8080/");
  assert.deepEqual(socket.subscription.events, { Twitch:["Follow", "Sub", "ReSub", "Raid"], General:["Custom"] });
  socket.dispatchEvent(new MessageEvent("message", { data:JSON.stringify({ type:"widgets.glowo", eventName:"Raid", args:{} }) }));
  assert.equal(received[0].eventName, "Raid");
  stop();
});

test("the glow softens inward, rounds its corners and scales with the short side", () => {
  const edge = glowAlpha(0, 270, 960, 540, 10, 62);
  assert.equal(edge, 0.62);
  assert.ok(glowAlpha(30, 270, 960, 540, 10, 62) < edge);
  assert.ok(glowAlpha(30, 270, 960, 540, 20, 62) > glowAlpha(30, 270, 960, 540, 10, 62));
  assert.equal(glowAlpha(480, 270, 960, 540, 35, 100), 0);
  assert.equal(glowAlpha(30, 270, 960, 540, 10, 62), glowAlpha(60, 540, 1920, 1080, 10, 62));
});

test("the glow fills every corner without a gap or a black seam", () => {
  for (const [width, height] of [[960, 540], [540, 960], [540, 540]]) {
    for (const depth of [1, 10, 35]) {
      const at = (x, y) => glowAlpha(x, y, width, height, depth, 62);
      assert.equal(at(0, 0), 0.62);
      assert.equal(at(width, 0), at(0, 0));
      assert.equal(at(width, height), at(0, 0));
      assert.equal(at(0, height), at(0, 0));
      for (let x = 1; x <= 30; x++) assert.equal(at(x, 0), at(0, 0));
      assert.equal(at(width / 2, height / 2), 0);
    }
  }
});

test("the falloff at each rounded corner matches the straight edges", () => {
  for (const [width, height] of [[960, 540], [540, 960], [540, 540]]) {
    for (const depth of [1, 10, 20, 35]) {
      const reach = Math.min(width, height) * depth / 100;
      const center = 1.03 * reach;
      const at = (x, y) => glowAlpha(x, y, width, height, depth, 62);

      for (const fraction of [0.18, 0.35, 0.55, 0.7, 0.9]) {
        const offset = fraction * reach;
        const radius = center - offset;
        const edge = at(width / 2, offset);
        for (let degrees = 0; degrees <= 90; degrees += 5) {
          const angle = degrees * Math.PI / 180;
          const x = center - radius * Math.cos(angle);
          const y = center - radius * Math.sin(angle);
          for (const cx of [x, width - x]) {
            for (const cy of [y, height - y]) {
              assert.ok(Math.abs(at(cx, cy) - edge) < 1e-12);
            }
          }
        }
      }
    }
  }
});

test("effect cards round-trip in order via readable parameters, with independent bindings", () => {
  const params = new URLSearchParams("host=127.0.0.2&follow.color=%230a1928");
  const profiles = model.read(params), follow = profiles[0], raid = profiles[3];
  assert.equal(follow.values["glow-type"], "soft");
  assert.deepEqual(follow.effects, []);
  assert.ok(model.effectList.add(follow.effects));
  follow.effects[0].values.direction = "counterclockwise";
  assert.ok(model.effectList.add(follow.effects));
  model.effectList.changeType(follow.effects, 1, "drift");
  const drift = follow.effects[1];
  drift.values.count = 5;
  drift.values["highlight-color"] = "#ffffff";
  model.setBinding(follow, "effect.2.highlight-color", { key:"event.args.color" });
  assert.equal(model.resolve(follow, model.sample(follow)).effects[1]["highlight-color"], "#7fc8ff");
  assert.equal(model.resolve(follow).effects[1]["highlight-color"], "#ffffff");
  assert.ok(model.effectList.add(raid.effects));
  model.effectList.changeType(raid.effects, 0, "wave");
  model.write(params, profiles);
  assert.equal(params.get("follow.effect.1.type"), "sweep");
  assert.equal(params.get("follow.effect.1.direction"), "counterclockwise");
  assert.equal(params.get("follow.effect.2.count"), "5");
  assert.equal(params.get("bind.follow.effect.2.highlight-color"), "event.args.color");
  assert.equal(params.get("raid.effect.1.type"), "wave");
  assert.equal(params.get("follow.color"), "#0a1928");
  assert.equal(params.get("host"), "127.0.0.2");
  assert.deepEqual(model.read(new URLSearchParams(params.toString())), profiles);

  follow.effects.shift();
  model.write(params, profiles);
  assert.equal(params.get("follow.effect.1.type"), "drift");
  assert.equal(params.get("bind.follow.effect.1.highlight-color"), "event.args.color");
  assert.equal([...params.keys()].some(key => key.includes("follow.effect.2.")), false);
});

test("effect imports clamp numbers, ignore inapplicable settings, and default to clockwise", () => {
  const [follow] = model.read(new URLSearchParams({
    "follow.glow-type":"unknown", "follow.effect.1.type":"pixel",
    "follow.effect.2.type":"sweep", "follow.effect.2.direction":"invalid",
    "follow.effect.2.depth":"-2", "follow.effect.2.start":"800",
    "bind.follow.effect.2.highlight-color":"event.constructor",
    "follow.effect.4.type":"wave", "follow.effect.4.width":"100",
    "follow.effect.4.speed":"not-a-number", "follow.effect.6.type":"sweep"
  }));
  assert.equal(follow.values["glow-type"], "soft");
  assert.deepEqual(follow.effects.map(item => item.type), ["sweep", "wave"]);
  assert.deepEqual(follow.effects[0].values, { width:22, depth:1, speed:0.35, direction:"clockwise", "highlight-color":null });
  assert.deepEqual(follow.effects[1].values, { width:45, depth:14, speed:0.4, "highlight-color":null });
  assert.equal(model.getBinding(follow, "effect.1.highlight-color"), undefined);
  while (model.effectList.add(follow.effects)) {}
  assert.equal(follow.effects.length, model.effectList.maxItems);
});

test("old effect URLs migrate and only active legacy custom colors are imported", () => {
  const params = new URLSearchParams({
    "follow.glow-type":"soft-glow", "follow.effect.1.type":"ripple", "follow.effect.1.speed":"0.02",
    "follow.effect.2.type":"drift", "follow.effect.2.custom-color":"true",
    "bind.follow.effect.2.color":"event.args.color",
    "follow.effect.3.type":"drift", "follow.effect.3.color":"#118844", "follow.effect.3.speed":"0",
    "bind.follow.effect.3.color":"event.args.color"
  });
  const profiles = model.read(params), follow = profiles[0];
  assert.equal(follow.values["glow-type"], "soft");
  assert.equal(follow.effects[0].type, "wave");
  assert.equal(follow.effects[0].values.speed, 0.02);
  assert.equal(follow.effects[1].values["highlight-color"], "#ffffff");
  assert.equal(follow.effects[2].values["highlight-color"], null);
  assert.equal(follow.effects[2].values.speed, 0.01);
  assert.equal(model.resolve(follow, model.sample(follow)).effects[1]["highlight-color"], "#7fc8ff");
  assert.equal(model.resolve(follow, model.sample(follow)).effects[2]["highlight-color"], null);
  model.write(params, profiles);
  assert.equal(params.get("follow.effect.1.type"), "wave");
  assert.equal(params.get("follow.effect.2.highlight-color"), "#ffffff");
  assert.equal(params.get("bind.follow.effect.2.highlight-color"), "event.args.color");
  assert.equal(params.has("follow.effect.2.custom-color"), false);
  assert.equal(params.has("follow.effect.3.highlight-color"), false);
  assert.equal(params.has("bind.follow.effect.3.color"), false);
});

test("every motion layer can inherit, override, or bind its highlight color", () => {
  const params = new URLSearchParams({
    "follow.color":"#112233", "follow.effect.1.type":"wave", "follow.effect.2.type":"sweep",
    "follow.effect.3.type":"drift", "follow.effect.3.highlight-color":"#ff6633"
  });
  const profiles = model.read(params), follow = profiles[0];
  const colors = packet => model.resolve(follow, packet).effects.map(layer => layer["highlight-color"]);
  assert.deepEqual(colors(), [null, null, "#ff6633"]);
  model.setBinding(follow, "effect.1.highlight-color", { key:"event.args.color" });
  follow.effects[1].values["highlight-color"] = "#00ff44";
  assert.deepEqual(colors(model.sample(follow)), ["#7fc8ff", "#00ff44", "#ff6633"]);
  const invalid = model.protocol.normalize({ type:"widgets.glowo", eventName:"Follow", args:{ color:"blue" } });
  assert.deepEqual(colors(invalid), [null, "#00ff44", "#ff6633"]);
  model.write(params, profiles);
  assert.deepEqual(model.read(params), profiles);
  model.effectList.changeType(follow.effects, 0, "sweep");
  assert.deepEqual(colors(model.sample(follow)), ["#7fc8ff", "#00ff44", "#ff6633"]);
});

test("entrance choices round-trip per event and old motion starts are dropped", () => {
  const params = new URLSearchParams({
    "follow.entrance":"wave", "follow.entrance-speed":"0.5", "follow.entrance-origin":"bottom-right",
    "follow.effect.1.type":"wave", "follow.effect.1.start":"90", "follow.effect.2.type":"sweep",
    "follow.effect.2.start":"180", "raid.entrance-origin":"unknown"
  });
  const profiles = model.read(params);
  const follow = model.resolve(profiles[0]);
  assert.equal(follow.entrance, "wave");
  assert.equal(follow["entrance-wave-speed"], 0.5);
  assert.equal(follow["entrance-origin"], "bottom-right");
  assert.ok(follow.effects.every(effect => !Object.hasOwn(effect, "start")));
  const raid = model.resolve(profiles.find(profile => profile.id === "raid"));
  assert.equal(raid.entrance, "fade");
  assert.equal(raid["entrance-origin"], "center");
  assert.equal(raid["entrance-fade-speed"], 1);
  assert.equal(raid["entrance-wave-speed"], 0.27);
  assert.equal(raid["entrance-wave-width"], 22);
  assert.equal(raid["entrance-wave-brightness"], 10);
  model.write(params, profiles);
  assert.equal(params.get("follow.entrance-origin"), "bottom-right");
  assert.equal(params.get("follow.entrance-wave-speed"), "0.5");
  assert.equal(params.has("raid.entrance-origin"), false);
  assert.equal(params.has("follow.entrance-speed"), false);
  assert.equal([...params.keys()].some(key => key.endsWith(".start")), false);
});

test("entrance controls round-trip independently and legacy Fade speed migrates", () => {
  const params = new URLSearchParams({
    "follow.entrance":"wave", "follow.entrance-speed":"0.4", "follow.entrance-wave-speed":"0.0001",
    "follow.entrance-fade-speed":"1.33", "follow.entrance-wave-width":"31", "follow.entrance-wave-brightness":"0",
    "raid.entrance-speed":"1.5"
  });
  const profiles = model.read(params), follow = model.resolve(profiles[0]);
  assert.equal(follow["entrance-wave-speed"], 0.01);
  assert.equal(follow["entrance-fade-speed"], 1.33);
  assert.equal(follow["entrance-wave-width"], 31);
  assert.equal(follow["entrance-wave-brightness"], 0);
  assert.equal(model.resolve(profiles.find(profile => profile.id === "raid"))["entrance-fade-speed"], 1.5);
  model.write(params, profiles);
  assert.equal(params.has("raid.entrance-speed"), false);
  assert.equal(params.get("raid.entrance-fade-speed"), "1.5");
  assert.deepEqual(model.resolve(model.read(params)[0]), follow);
});

test("the widget schema limits each effect list independently, including imports and bindings", () => {
  const max = schema.eventProfiles.effectList.maxItems;
  assert.equal(max, 5);
  for (const limit of [2, max]) {
    const local = structuredClone(schema);
    local.eventProfiles.effectList.maxItems = limit;
    const profiles = createEventProfiles(local);
    const params = new URLSearchParams("custom-1.name=Bonus");
    for (const id of ["follow", "custom-1"]) {
      for (let i = 1; i <= limit + 1; i++) {
        params.set(id + ".effect." + i + ".type", "sweep");
      }
      params.set("bind." + id + ".effect." + limit + ".highlight-color", "event.args.color");
    }

    const loaded = profiles.read(params);
    for (const id of ["follow", "custom-1"]) {
      const profile = loaded.find((entry) => entry.id === id);
      assert.equal(profile.effects.length, limit);
      assert.equal(profiles.effectList.add(profile.effects), false);
      const style = profiles.resolve(profile, profiles.sample(profile));
      assert.equal(style.effects.at(-1)["highlight-color"], "#7fc8ff");
    }
    profiles.write(params, loaded);
    for (const id of ["follow", "custom-1"]) {
      assert.equal(params.get(id + ".effect." + limit + ".type"), "sweep");
      assert.equal(params.has(id + ".effect." + (limit + 1) + ".type"), false);
    }
    const [follow] = profiles.read(params);
    follow.effects.pop();
    assert.equal(profiles.effectList.add(follow.effects), true);
    assert.equal(profiles.effectList.add(follow.effects), false);
  }
});
