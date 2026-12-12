import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { settingsGroups } from "../settings/assets/model/schema.js";
import { flatten, ipv4, decode, encode, resolve, readPath, literal, connect, evaluateCondition } from "../runtime/config.js";
import { normalizePacket, protocol, samples } from "../../demo/events.js";

const schema = JSON.parse(await readFile(new URL("../../demo/settings/settings.json", import.meta.url), "utf8"));
const fields = flatten(settingsGroups(schema));
const base = new URL("http://127.0.0.1:7474/widgets/demo/index.html");
const defaults = () => decode(fields,new URLSearchParams());

test("uses a single schema, and defaults export no query", () => {
  assert.equal(new Set(fields.map(f => f.id)).size, fields.length);
  assert.equal(encode(fields, defaults(), base).href, base.href);
  assert.equal(defaults().values.messageSize, 30);
});

test("copies all modified values and bindings, without received payload", () => {
  const values = defaults();
  Object.assign(values.values,{layout:"bare",message:"A & B: {viewerName}",showBadge:false,accent:"#010203",messageColor:"#123456",messageFont:"mono",messageSize:44,width:610,source:"action",port:9080});
  values.bindings.showBadge = {key:"isTest",equals:false};
  const url = encode(fields, values, base);
  assert.equal(url.searchParams.get("showBadge"), "false");
  assert.doesNotMatch(url.href, /Alex|Morgan/);
  assert.deepEqual(decode(fields,url.searchParams),values);
});

test("aliases normalize native and Action payloads; conditions use booleans", () => {
  const state = defaults();
  state.values.message = "Hi {viewerName}! ({event.args.points})";
  state.bindings.showBadge = {key:"isTest",equals:true};
  state.bindings.width = {key:"points"};
  const a = resolve(fields,schema,state,samples.native);
  const b = resolve(fields,schema,state,samples.action);
  assert.equal(a.message,"Hi Alex Rivera! ({event.args.points})");
  assert.equal(b.message,"Hi Morgan Lee! (250)");
  assert.equal(a.showBadge,true);
  assert.equal(b.showBadge,false);
  assert.equal(a.width,500);
  assert.equal(b.width,260);
});

test("validates the URL fields and resolves only safe own-property paths", () => {
  const p = new URLSearchParams("width=99999&accent=invalid&layout=arbitrary&showBadge=false&bind.port=%7Bpoints%7D");
  const { values, bindings } = decode(fields,p);
  assert.equal(values.width,760);
  assert.equal(values.accent,"#4da6ff");
  assert.equal(values.layout,"signal");
  assert.equal(values.showBadge,false);
  assert.equal(bindings.port,undefined);
  assert.equal(readPath({}, "constructor.prototype"),undefined);
  assert.equal(readPath({ args:[{ value:3 }] }, "args.0.value"),3);
  assert.equal(literal(fields.find(f => f.id === "port"),"NaN"),8080);
});

test("native and Action adapters are independently selectable", () => {
  const follow = { event: { source:"Twitch",type:"Follow" },data:{ targetUser:{ name:"Lee" } } };
  const action = { type:"widgets.demo",args:{ viewerName:"Lee",extra:false } };
  assert.equal(normalizePacket(follow, "both").source, "Native");
  assert.equal(normalizePacket(action, "both").source, "Action");
  assert.equal(normalizePacket(follow, "action"),null);
  assert.equal(normalizePacket(action, "native"),null);
  assert.equal(normalizePacket({type:"something.else",args:{} }),null);
});

test("WebSocket subscribes to Follow and delivers both message shapes", () => {
  class TestSocket extends EventTarget {
    static socket;
    constructor(url) { super(); this.url=url; TestSocket.socket=this; }
    send(message) { this.sent=JSON.parse(message); }
    close() { this.closed=true; this.dispatchEvent(new Event("close")); }
  }
  const status=[],packets=[];
  const stop=connect({protocol,host:"192.168.1.25",port:9080,source:"both",onStatus:v=>status.push(v),onPacket:v=>packets.push(v)},TestSocket);
  const ws=TestSocket.socket;
  ws.dispatchEvent(new Event("open"));
  assert.equal(ws.url,"ws://192.168.1.25:9080/");
  assert.deepEqual(ws.sent.events,{Twitch:["Follow"]});
  for (const data of ["invalid", JSON.stringify({event:{source:"Twitch",type:"Follow"}, data:{isTest:true}}),
    JSON.stringify({type:"widgets.demo",args:{viewerName:"Ada"}})]) {
    ws.dispatchEvent(new MessageEvent("message",{data}));
  }
  assert.deepEqual(packets.map(p=>p.source),["Native","Action"]);
  stop();
  assert.equal(ws.closed,true);
  assert.deepEqual(status,["Connecting","Connected"]);
});

test("checkbox conditions use typed comparisons without evaluating expressions", () => {
  for (const [actual,op,expected,result] of [
    ["Alex","equals","Alex",true], ["Alex","equals","alex",false],
    [250,"equals",250,true], [250,"equals","250",false],
    ["Alex","equalsIgnoreCase","ALEX",true], ["Alex","contains","le",true],
    ["Alex","contains","LE",false], ["Alex","containsIgnoreCase","LE",true],
    [true,"isTrue",undefined,true], ["true","isTrue",undefined,false],
    [false,"isFalse",undefined,true], [0,"isFalse",undefined,false],
    ["Alex","alert(1)",null,false]
  ]) assert.equal(evaluateCondition(actual,op,expected),result);
});

test("data conditions round-trip by URL and preserve missing-field fallback", () => {
  const state = defaults();
  state.values.showBadge = false;
  state.bindings.showBadge = { key:"viewerName", op:"containsIgnoreCase", value:"MORGAN" };
  const url = encode(fields,state,base);
  const resumed = decode(fields,url.searchParams);
  assert.deepEqual(resumed, state);
  assert.equal(resolve(fields,schema,resumed,samples.action).showBadge,true);
  assert.equal(resolve(fields,schema,resumed,samples.native).showBadge,false);
  assert.equal(resolve(fields,schema,resumed,undefined).showBadge,false);
  const bad = new URLSearchParams({"bind.showBadge":JSON.stringify(["constructor.name","equals","Object"])});
  assert.equal(decode(fields,bad).bindings.showBadge,undefined);
});

test("each widget shares the same WebSocket endpoint defaults and validates imported IPv4", () => {
  const other = settingsGroups({ groups:[{ id:"example", fields:[] }] });
  assert.equal(flatten(other).find(f=>f.id==="host").default,"127.0.0.1");
  assert.equal(flatten(other).find(f=>f.id==="port").default,8080);
  assert.equal(ipv4("192.168.001.034"),"192.168.1.34");
  assert.equal(ipv4("999.0.0.1"),undefined);
  assert.equal(ipv4("127.0.0.1/other"),undefined);
  const local = decode(fields,new URLSearchParams("host=not-an-ip&port=9090"));
  assert.equal(local.values.host,"127.0.0.1");
  assert.equal(local.values.port,9090);
  const edited = decode(fields,new URLSearchParams("host=192.168.1.25&port=9090"));
  assert.equal(encode(fields,edited,base).searchParams.get("host"),"192.168.1.25");
  assert.deepEqual(decode(fields,encode(fields,edited,base).searchParams),edited);
});


test("the demo can bind any color card without an explicit opt-in", () => {
  const params = new URLSearchParams({
    accent:"#112233", "bind.accent":"{event.args.accent}", "bind.messageColor":"{event.args.text}"
  });
  const state = decode(fields, params);
  const event = normalizePacket({ type:"widgets.demo", args:{ accent:"#AABBCC", text:"blue" } });
  assert.equal(resolve(fields, schema, state, event).accent, "#aabbcc");
  assert.equal(resolve(fields, schema, state, event).messageColor, "#f3f5ef");
  assert.equal(resolve(fields, schema, state, samples.native).accent, "#112233");
  const url = encode(fields, state, "http://127.0.0.1/demo/");
  assert.equal(url.searchParams.get("bind.accent"), "{event.args.accent}");
});
